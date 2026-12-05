/**
 * circle — every node on one circle.
 *
 *   1. order    `sort` if given; otherwise a depth-first walk of each
 *               connected component (edges undirected), so neighbours land
 *               next to each other and edges stay short along the rim
 *   2. angles   each node claims an arc proportional to its size (its
 *               bounding circle) plus `nodeGap`, starting at `startAngle`
 *   3. radius   the smallest radius (at least `radius`) at which no two
 *               nodes' bounding circles come closer than `nodeGap`
 *
 * A single node sits at the centre.
 */
import type { GraphLayout, LayoutEdge, LayoutFunction, LayoutNode, LayoutOptions } from '@quantumwake/kgraph';
import { boundingRadius, components, emptyLayout, finish, fitRadius, prepare, toRadians } from './shared';
import type { Prepared } from './shared';

export interface CircleLayoutOptions extends LayoutOptions {
    /** Angle of the first node, in degrees clockwise from +x (default -90: top). */
    startAngle?: number;
    /** Minimum radius; it grows when the nodes need more room (default 0). */
    radius?: number;
    /** Minimum clear space between neighbours (default 24). */
    nodeGap?: number;
    /** Order around the circle (default: depth-first within components). */
    sort?: (a: LayoutNode, b: LayoutNode) => number;
}

/** Depth-first preorder of every component, neighbours in edge order. */
export function traversalOrder(g: Prepared): number[] {
    const seen = new Uint8Array(g.nodes.length);
    const order: number[] = [];
    for (const comp of components(g.both)) {
        const stack = [comp[0]];
        while (stack.length) {
            const v = stack.pop()!;
            if (seen[v]) continue;
            seen[v] = 1;
            order.push(v);
            const next = g.both[v];
            for (let k = next.length - 1; k >= 0; k--) if (!seen[next[k]]) stack.push(next[k]);
        }
    }
    return order;
}

/**
 * Angles (radians) for nodes around a full circle, each claiming an arc in
 * proportion to `radii[i] * 2 + gap`.
 */
export function proportionalAngles(radii: readonly number[], gap: number, start: number): number[] {
    const share = radii.map((r) => 2 * r + gap);
    const total = share.reduce((a, b) => a + b, 0);
    const angles: number[] = [];
    let acc = 0;
    for (const s of share) {
        angles.push(start + (total > 0 ? (2 * Math.PI * (acc + s / 2)) / total : (2 * Math.PI * angles.length) / share.length));
        acc += s;
    }
    return angles;
}

export const circleLayout: LayoutFunction<CircleLayoutOptions> = (
    nodes: LayoutNode[],
    edges: LayoutEdge[],
    options: CircleLayoutOptions = {},
): GraphLayout => {
    const g = prepare(nodes, edges);
    const n = g.nodes.length;
    if (n === 0) return emptyLayout();
    const gap = options.nodeGap ?? 24;
    const sort = options.sort;
    const order = sort
        ? g.nodes.map((_, i) => i).sort((a, b) => sort(g.nodes[a], g.nodes[b]))
        : traversalOrder(g);
    const radii = order.map((v) => boundingRadius(g.nodes[v]));
    const angles = proportionalAngles(radii, gap, toRadians(options.startAngle ?? -90));
    const r = n === 1 ? 0 : fitRadius(angles, radii, gap, Math.max(0, options.radius ?? 0));
    const cx = new Float64Array(n);
    const cy = new Float64Array(n);
    order.forEach((v, k) => {
        cx[v] = r * Math.cos(angles[k]);
        cy[v] = r * Math.sin(angles[k]);
    });
    return finish(g.nodes, cx, cy, options.origin);
};
