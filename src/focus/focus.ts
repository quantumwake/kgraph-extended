import type { KGraphEdge, KGraphNode } from '@quantumwake/kgraph';
import { lineage, neighbors } from '../graph/algorithms';

/**
 * focus — fade everything but what matters to a node: its neighbours, what
 * it depends on (upstream), what depends on it (downstream), or both
 * (lineage). Focused nodes and edges get `data.focus` ('self' | 'upstream'
 * | 'downstream' | 'neighbor') so a node component can colour them; the
 * rest fade via `style.opacity` (with a transition).
 *
 * Direction follows the edges: an edge source → target makes the source
 * upstream of the target.
 */
export type FocusMode = 'neighbors' | 'upstream' | 'downstream' | 'lineage';
export type FocusRole = 'self' | 'upstream' | 'downstream' | 'neighbor';

export interface FocusOptions {
    mode?: FocusMode;
    /** Opacity of what is out of focus (default 0.12). */
    dim?: number;
    /** Mark focused edges `animated` (default true). */
    animate?: boolean;
    /** Fade duration in ms (default 180). */
    duration?: number;
    /** Never fade these (e.g. group frames). */
    keep?: (node: KGraphNode) => boolean;
}

export function focusGraph(
    nodes: KGraphNode[],
    edges: KGraphEdge[],
    focus: string | string[] | null | undefined,
    options: FocusOptions = {},
): { nodes: KGraphNode[]; edges: KGraphEdge[] } {
    const ids = focus == null ? [] : Array.isArray(focus) ? focus : [focus];
    const { mode = 'lineage', dim = 0.12, animate = true, duration = 180, keep } = options;
    const transition = `opacity ${duration}ms ease`;
    if (ids.length === 0) {
        // Keep the transition on so un-focusing fades back in.
        return {
            nodes: nodes.map((n) => (n.style?.transition ? n : { ...n, style: { ...n.style, transition } })),
            edges,
        };
    }

    const role = new Map<string, FocusRole>();
    const edgeRole = new Map<string, FocusRole>();
    for (const id of ids) {
        if (mode === 'neighbors') {
            for (const n of neighbors(id, edges)) if (!role.has(n)) role.set(n, 'neighbor');
            for (const e of edges) if (e.source === id || e.target === id) edgeRole.set(e.id, e.source === id ? 'downstream' : 'upstream');
            continue;
        }
        const l = lineage(id, edges);
        if (mode !== 'downstream') for (const n of l.upstream) if (!role.has(n)) role.set(n, 'upstream');
        if (mode !== 'upstream') for (const n of l.downstream) if (!role.has(n)) role.set(n, 'downstream');
        for (const e of edges) {
            if (!l.edges.has(e.id)) continue;
            const up = l.upstream.has(e.source) || e.target === id;
            if ((up && mode === 'downstream') || (!up && mode === 'upstream')) continue;
            edgeRole.set(e.id, up ? 'upstream' : 'downstream');
        }
    }
    for (const id of ids) role.set(id, 'self');

    return {
        nodes: nodes.map((n) => {
            const r = role.get(n.id);
            const keepIt = keep?.(n);
            return {
                ...n,
                data: { ...n.data, focus: r },
                style: { ...n.style, transition, opacity: r || keepIt ? n.style?.opacity : dim },
            };
        }),
        edges: edges.map((e) => {
            const r = edgeRole.get(e.id);
            return {
                ...e,
                data: { ...e.data, focus: r },
                animated: r && animate ? true : e.animated,
                style: { ...e.style, transition, opacity: r ? e.style?.opacity : dim },
            };
        }),
    };
}
