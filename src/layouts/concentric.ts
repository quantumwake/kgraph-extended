/**
 * concentric — nodes on rings by a metric, highest at the centre.
 *
 *   1. metric   `metric(id)`, default the node's degree (unique edges,
 *               self-loops ignored)
 *   2. rings    nodes sorted by metric, high to low (ties keep input
 *               order); a new ring starts once the metric has dropped by
 *               `levelWidth` from the first node of the current ring
 *               (default: a quarter of the metric's range, so ≤ 5 rings;
 *               `levelWidth <= 0` gives one ring per distinct value)
 *   3. place    a ring of one node at the very centre sits at the origin;
 *               otherwise nodes are spaced evenly from `startAngle`. Each
 *               ring lies ≥ `ringGap` outside the previous one, clear of
 *               it, and is grown until its nodes keep `nodeGap`
 */
import type { GraphLayout, LayoutEdge, LayoutFunction, LayoutNode, LayoutOptions } from '@quantumwake/kgraph';
import { boundingRadius, emptyLayout, finish, fitRadius, prepare, toRadians } from './shared';

export interface ConcentricLayoutOptions extends LayoutOptions {
    /** Ranks nodes; higher sits nearer the centre (default: degree). */
    metric?: (id: string) => number;
    /** Metric span per ring (default: (max - min) / 4). */
    levelWidth?: number;
    /** Minimum distance between consecutive rings (default 120). */
    ringGap?: number;
    /** Minimum clear space between nodes (default 24). */
    nodeGap?: number;
    /** Angle of each ring's first node, in degrees clockwise from +x (default -90: top). */
    startAngle?: number;
}

export const concentricLayout: LayoutFunction<ConcentricLayoutOptions> = (
    nodes: LayoutNode[],
    edges: LayoutEdge[],
    options: ConcentricLayoutOptions = {},
): GraphLayout => {
    const g = prepare(nodes, edges);
    const n = g.nodes.length;
    if (n === 0) return emptyLayout();
    const gap = options.nodeGap ?? 24;
    const ringGap = options.ringGap ?? 120;
    const start = toRadians(options.startAngle ?? -90);
    const metric = options.metric;
    const value = g.nodes.map((v, i) => {
        const m = metric ? metric(v.id) : g.out[i].length + g.in[i].length;
        return Number.isFinite(m) ? m : 0;
    });
    const order = g.nodes.map((_, i) => i).sort((a, b) => value[b] - value[a]);
    const max = value[order[0]];
    const min = value[order[n - 1]];
    const width = options.levelWidth ?? (max - min) / 4;

    const rings: number[][] = [];
    for (const v of order) {
        const ring = rings[rings.length - 1];
        const head = ring ? value[ring[0]] : NaN;
        const fresh = !ring || (width > 0 ? head - value[v] >= width : head !== value[v]);
        if (fresh) rings.push([v]);
        else ring.push(v);
    }

    const cx = new Float64Array(n);
    const cy = new Float64Array(n);
    let prevR = 0;
    let prevMax = 0;
    rings.forEach((ring, k) => {
        const radii = ring.map((v) => boundingRadius(g.nodes[v]));
        const maxR = radii.reduce((a, b) => Math.max(a, b), 0);
        if (k === 0 && ring.length === 1) {
            prevMax = maxR;
            return; // the centre: (0, 0)
        }
        const angles = ring.map((_, j) => start + (2 * Math.PI * j) / ring.length);
        const floor = k === 0 ? 0 : prevR + Math.max(ringGap, prevMax + maxR + gap);
        const r = fitRadius(angles, radii, gap, floor);
        ring.forEach((v, j) => {
            cx[v] = r * Math.cos(angles[j]);
            cy[v] = r * Math.sin(angles[j]);
        });
        prevR = r;
        prevMax = maxR;
    });
    return finish(g.nodes, cx, cy, options.origin);
};
