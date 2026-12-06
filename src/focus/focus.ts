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
 *
 * In a nested graph (`parentId`), `compound: true` makes a group stand for
 * what it holds: focusing a group focuses it and every node inside it
 * (all `'self'`), so its lineage is the lineage of its members. A member
 * depends on what its groups depend on (an edge into a group reaches
 * inside it), and the groups that contain a focused node stay lit as
 * context.
 *
 * `colors` sets a colour per role. Every focused node and edge then carries
 * it as `data.focusColor` (AnimatedEdge strokes with it), so a host can
 * match the trace to its theme, a light one included.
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
    /**
     * Nested graphs: a focused group also focuses every node inside it, and
     * the groups around a focused node are not faded (default false).
     */
    compound?: boolean;
    /** A colour per role, written to `data.focusColor` on focused nodes and edges. */
    colors?: Partial<Record<FocusRole, string>>;
}

/** Every node inside `id`, at any depth (by `parentId`). */
function descendantsOf(id: string, children: Map<string, string[]>): string[] {
    const out: string[] = [];
    const seen = new Set<string>([id]);
    const stack = [...(children.get(id) ?? [])];
    while (stack.length) {
        const k = stack.pop()!;
        if (seen.has(k)) continue;
        seen.add(k);
        out.push(k);
        stack.push(...(children.get(k) ?? []));
    }
    return out;
}

export function focusGraph(
    nodes: KGraphNode[],
    edges: KGraphEdge[],
    focus: string | string[] | null | undefined,
    options: FocusOptions = {},
): { nodes: KGraphNode[]; edges: KGraphEdge[] } {
    const roots = focus == null ? [] : Array.isArray(focus) ? focus : [focus];
    const { mode = 'lineage', dim = 0.12, animate = true, duration = 180, keep, compound = false, colors } = options;
    const transition = `opacity ${duration}ms ease`;
    // compound: a group stands for itself and everything inside it.
    const parentOf = new Map(nodes.filter((n) => n.parentId).map((n) => [n.id, n.parentId!]));
    const children = new Map<string, string[]>();
    if (compound) for (const [k, p] of parentOf) children.set(p, [...(children.get(p) ?? []), k]);
    const ids = compound ? [...new Set(roots.flatMap((id) => [id, ...descendantsOf(id, children)]))] : roots;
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
    if (compound && mode !== 'downstream' && mode !== 'neighbors') {
        // What a group depends on, its members depend on too: an edge into
        // a group reaches everything inside it.
        const ancestors = new Set<string>();
        for (const id of ids) for (let p = parentOf.get(id); p && !ancestors.has(p); p = parentOf.get(p)) ancestors.add(p);
        for (const a of ancestors) {
            const l = lineage(a, edges);
            for (const n of l.upstream) if (!role.has(n)) role.set(n, 'upstream');
            for (const e of edges) {
                if (l.edges.has(e.id) && (l.upstream.has(e.source) || e.target === a) && !edgeRole.has(e.id)) edgeRole.set(e.id, 'upstream');
            }
        }
    }
    for (const id of ids) role.set(id, 'self');
    if (compound) {
        // An edge wholly inside the focus is part of it, whichever way it runs.
        const inFocus = new Set(ids);
        for (const e of edges) if (inFocus.has(e.source) && inFocus.has(e.target)) edgeRole.set(e.id, 'self');
    }

    // compound: the groups around anything lit stay lit, as context.
    const context = new Set<string>();
    if (compound) {
        for (const id of role.keys()) {
            for (let p = parentOf.get(id); p && !context.has(p); p = parentOf.get(p)) context.add(p);
        }
    }
    const colorOf = (r: FocusRole | undefined) => (r && colors?.[r]) || undefined;

    return {
        nodes: nodes.map((n) => {
            const r = role.get(n.id);
            const keepIt = keep?.(n) || context.has(n.id);
            return {
                ...n,
                data: { ...n.data, focus: r, focusColor: colorOf(r) },
                style: { ...n.style, transition, opacity: r || keepIt ? n.style?.opacity : dim },
            };
        }),
        edges: edges.map((e) => {
            const r = edgeRole.get(e.id);
            return {
                ...e,
                data: { ...e.data, focus: r, focusColor: colorOf(r) },
                animated: r && animate ? true : e.animated,
                style: { ...e.style, transition, opacity: r ? e.style?.opacity : dim },
            };
        }),
    };
}
