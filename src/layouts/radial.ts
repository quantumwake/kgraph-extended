/**
 * radial — rings around a root, one ring per BFS depth.
 *
 *   1. root       per connected component: `root` if it is in there, else
 *                 the source (in-degree 0) with the most out-edges, else
 *                 the node with the most out-edges
 *   2. tree       BFS over edges in both directions gives each node its
 *                 depth; its parent is a neighbour one ring in, preferring
 *                 one with an edge parent → node (so arrows point outward)
 *   3. angles     each subtree gets a wedge of the `sweep` proportional to
 *                 its leaf count; a node sits in the middle of its wedge
 *   4. radii      ring d sits ≥ `ringGap` beyond ring d-1, far enough out
 *                 that nodes (bounded by circles) clear the previous ring,
 *                 and grown until neighbours on the ring keep `nodeGap`
 *
 * Components sit side by side (top-aligned, `componentGap` apart);
 * isolated nodes are gathered into a grid below them. Extra edges (not in
 * the BFS tree) don't affect placement.
 */
import type { GraphLayout, LayoutEdge, LayoutFunction, LayoutNode, LayoutOptions } from '@quantumwake/kgraph';
import { boundingRadius, components, emptyLayout, finish, fitRadius, gridCentres, prepare, toRadians } from './shared';
import type { Prepared } from './shared';

export interface RadialLayoutOptions extends LayoutOptions {
    /** Node at the centre (default: per component, the source with the highest out-degree). */
    root?: string;
    /** Minimum distance between consecutive rings (default 140). */
    ringGap?: number;
    /** Arc the rings span, in degrees (default 360). */
    sweep?: number;
    /** Where the sweep starts, in degrees, clockwise from +x (default -90: straight up). */
    startAngle?: number;
    /** Minimum clear space between nodes (default 24). */
    nodeGap?: number;
}

interface Radial {
    members: number[];
    x: Map<number, number>;
    y: Map<number, number>;
    x0: number;
    y0: number;
    x1: number;
    y1: number;
}

function pickRoot(g: Prepared, members: number[], wanted: number | undefined): number {
    if (wanted !== undefined && members.includes(wanted)) return wanted;
    let best = -1;
    let bestScore = -Infinity;
    for (const v of members) {
        // Sources first, then by out-degree; ties keep input order.
        const score = (g.in[v].length === 0 ? 1e9 : 0) + g.out[v].length;
        if (score > bestScore) {
            best = v;
            bestScore = score;
        }
    }
    return best;
}

function layoutComponent(g: Prepared, members: number[], root: number, opts: Required<Pick<RadialLayoutOptions, 'ringGap' | 'sweep' | 'startAngle' | 'nodeGap'>>): Radial {
    // BFS depths, edges undirected.
    const depth = new Map<number, number>([[root, 0]]);
    const order = [root];
    for (let i = 0; i < order.length; i++) {
        for (const w of g.both[order[i]]) {
            if (depth.has(w)) continue;
            depth.set(w, depth.get(order[i])! + 1);
            order.push(w);
        }
    }
    // Parent: a neighbour one ring in, preferring parent → child; first in BFS order otherwise.
    const rank = new Map(order.map((v, i) => [v, i]));
    const children = new Map<number, number[]>(order.map((v) => [v, []]));
    for (const v of order) {
        if (v === root) continue;
        const d = depth.get(v)!;
        const inner = g.both[v].filter((u) => depth.get(u) === d - 1).sort((a, b) => rank.get(a)! - rank.get(b)!);
        const parent = inner.find((u) => g.out[u].includes(v)) ?? inner[0];
        children.get(parent)!.push(v);
    }
    for (const list of children.values()) list.sort((a, b) => rank.get(a)! - rank.get(b)!);

    // Leaf counts, bottom-up (reverse BFS order visits children first).
    const leaves = new Map<number, number>();
    for (let i = order.length - 1; i >= 0; i--) {
        const kids = children.get(order[i])!;
        leaves.set(order[i], kids.length ? kids.reduce((sum, k) => sum + leaves.get(k)!, 0) : 1);
    }

    // Wedges, top-down.
    const sweep = toRadians(opts.sweep);
    const angle = new Map<number, number>();
    const wedge = new Map<number, [number, number]>([[root, [toRadians(opts.startAngle), sweep]]]);
    for (const v of order) {
        const [start, span] = wedge.get(v)!;
        angle.set(v, start + span / 2);
        let at = start;
        const total = leaves.get(v)!;
        for (const k of children.get(v)!) {
            const share = (span * leaves.get(k)!) / total;
            wedge.set(k, [at, share]);
            at += share;
        }
    }

    // Ring radii.
    const rings: number[][] = [];
    for (const v of order) {
        const d = depth.get(v)!;
        while (rings.length <= d) rings.push([]);
        rings[d].push(v);
    }
    const radiusOf = (v: number) => boundingRadius(g.nodes[v]);
    const ringR = [0];
    let prevMax = radiusOf(root);
    for (let d = 1; d < rings.length; d++) {
        const radii = rings[d].map(radiusOf);
        const maxR = radii.reduce((a, b) => Math.max(a, b), 0);
        const min = ringR[d - 1] + Math.max(opts.ringGap, prevMax + maxR + opts.nodeGap);
        ringR.push(fitRadius(rings[d].map((v) => angle.get(v)!), radii, opts.nodeGap, min));
        prevMax = maxR;
    }

    const x = new Map<number, number>();
    const y = new Map<number, number>();
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const v of order) {
        const r = ringR[depth.get(v)!];
        const a = angle.get(v)!;
        const cx = r === 0 ? 0 : r * Math.cos(a);
        const cy = r === 0 ? 0 : r * Math.sin(a);
        x.set(v, cx);
        y.set(v, cy);
        const n = g.nodes[v];
        x0 = Math.min(x0, cx - n.width / 2);
        y0 = Math.min(y0, cy - n.height / 2);
        x1 = Math.max(x1, cx + n.width / 2);
        y1 = Math.max(y1, cy + n.height / 2);
    }
    return { members, x, y, x0, y0, x1, y1 };
}

export const radialLayout: LayoutFunction<RadialLayoutOptions> = (
    nodes: LayoutNode[],
    edges: LayoutEdge[],
    options: RadialLayoutOptions = {},
): GraphLayout => {
    const g = prepare(nodes, edges);
    const n = g.nodes.length;
    if (n === 0) return emptyLayout();
    const opts = {
        ringGap: options.ringGap ?? 140,
        sweep: Math.min(360, Math.max(0, options.sweep ?? 360)),
        startAngle: options.startAngle ?? -90,
        nodeGap: options.nodeGap ?? 24,
    };
    const componentGap = options.componentGap ?? 80;
    const wanted = options.root === undefined ? undefined : g.index.get(options.root);

    const cx = new Float64Array(n);
    const cy = new Float64Array(n);
    const isolated: number[] = [];
    let cursor = 0;
    let bottom = 0;
    let placedAny = false;
    for (const members of components(g.both)) {
        if (members.length === 1) {
            isolated.push(members[0]);
            continue;
        }
        const part = layoutComponent(g, members, pickRoot(g, members, wanted), opts);
        for (const v of members) {
            cx[v] = part.x.get(v)! - part.x0 + cursor;
            cy[v] = part.y.get(v)! - part.y0;
        }
        cursor += part.x1 - part.x0 + componentGap;
        bottom = Math.max(bottom, part.y1 - part.y0);
        placedAny = true;
    }
    if (isolated.length) {
        const grid = gridCentres(isolated.map((v) => g.nodes[v]), Math.ceil(Math.sqrt(isolated.length)), opts.nodeGap);
        const top = placedAny ? bottom + componentGap : 0;
        isolated.forEach((v, k) => {
            cx[v] = grid.x[k];
            cy[v] = top + grid.y[k];
        });
    }
    return finish(g.nodes, cx, cy, options.origin);
};
