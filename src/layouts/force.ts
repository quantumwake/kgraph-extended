/**
 * force — a static force-directed layout: runs a `ForceSimulation` from a
 * seeded phyllotaxis start for `iterations` ticks (alpha cooled so it
 * reaches `alphaMin` on the last one), then separates any rects that still
 * overlap, and frames the result at `origin`.
 *
 * Good for undirected or loosely structured graphs (dependency webs,
 * networks); deterministic for a given input and `seed`. Disconnected
 * parts are held together by gravity.
 */
import type { GraphLayout, LayoutEdge, LayoutFunction, LayoutNode, LayoutOptions } from '@quantumwake/kgraph';
import { emptyLayout, finish, prepare } from './shared';
import { ForceSimulation } from './simulation';
import type { ForceOptions } from './simulation';

export interface ForceLayoutOptions extends LayoutOptions, Omit<ForceOptions, 'alpha' | 'alphaTarget'> {
    /** Ticks to run (default 300). */
    iterations?: number;
}

export const forceLayout: LayoutFunction<ForceLayoutOptions> = (
    nodes: LayoutNode[],
    edges: LayoutEdge[],
    options: ForceLayoutOptions = {},
): GraphLayout => {
    const g = prepare(nodes, edges);
    if (g.nodes.length === 0) return emptyLayout();
    const iterations = Math.max(0, Math.floor(options.iterations ?? 300));
    const alphaMin = options.alphaMin ?? 0.001;
    const sim = new ForceSimulation(
        g.nodes,
        g.edges.map(([s, t]) => ({ source: g.nodes[s].id, target: g.nodes[t].id })),
        {
            ...options,
            center: { x: 0, y: 0 },
            alphaMin,
            alphaDecay: options.alphaDecay ?? 1 - Math.pow(alphaMin, 1 / Math.max(1, iterations)),
        },
    );
    sim.tick(iterations);
    sim.resolveOverlaps(500);
    const pos = sim.positions();
    return finish(
        g.nodes,
        g.nodes.map((n) => pos[n.id].x + n.width / 2),
        g.nodes.map((n) => pos[n.id].y + n.height / 2),
        options.origin,
    );
};
