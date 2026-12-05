import type { KGraphEdge, KGraphNode } from '@quantumwake/kgraph';

/**
 * collapse — a view of a nested graph (`parentId`) with some groups folded.
 *
 * A collapsed group hides every descendant. An edge with an end inside a
 * collapsed group is drawn to that group instead (its outermost collapsed
 * ancestor); edges that end up between the same two nodes are merged into
 * one, which carries how many it stands for. Edges wholly inside a
 * collapsed group disappear with it.
 *
 * The result is derived, never stored: hidden members keep their positions,
 * so expanding puts them back where they were.
 */
export interface CollapsedData {
    /** This group is folded. */
    collapsed?: boolean;
    /** Nodes inside this group, at any depth. */
    descendantCount?: number;
}

export interface MergedEdgeData {
    /** How many original edges this one stands for. */
    count: number;
    /** Their ids. */
    members: string[];
}

export interface CollapseOptions {
    /** Edge fields for a merged edge (default: the first member's, minus its pivots). */
    mergedEdge?: (members: KGraphEdge[], source: string, target: string) => Partial<KGraphEdge>;
}

export const MERGED_EDGE_PREFIX = 'merged:';

export function collapseGraph(
    nodes: KGraphNode[],
    edges: KGraphEdge[],
    collapsed: Iterable<string>,
    options: CollapseOptions = {},
): { nodes: KGraphNode[]; edges: KGraphEdge[] } {
    const byId = new Map(nodes.map((n) => [n.id, n]));
    const folded = new Set([...collapsed].filter((id) => byId.has(id)));
    const children = new Map<string, string[]>();
    for (const n of nodes) if (n.parentId && byId.has(n.parentId)) children.set(n.parentId, [...(children.get(n.parentId) ?? []), n.id]);

    const count = new Map<string, number>();
    const countOf = (id: string, seen = new Set<string>()): number => {
        if (count.has(id)) return count.get(id)!;
        seen.add(id);
        let c = 0;
        for (const k of children.get(id) ?? []) if (!seen.has(k)) c += 1 + countOf(k, seen);
        count.set(id, c);
        return c;
    };

    /** The outermost collapsed ancestor of `id`, or `id` itself when nothing above it is folded. */
    const shownAs = (id: string): string => {
        let shown = id;
        const seen = new Set<string>();
        for (let cur = byId.get(id)?.parentId; cur && byId.has(cur) && !seen.has(cur); cur = byId.get(cur)?.parentId) {
            seen.add(cur);
            if (folded.has(cur)) shown = cur;
        }
        return shown;
    };

    const outNodes = nodes.map((n) => {
        const kids = children.get(n.id);
        const hidden = shownAs(n.id) !== n.id;
        if (!kids && !hidden) return n;
        const data = kids ? { ...n.data, collapsed: folded.has(n.id), descendantCount: countOf(n.id) } : n.data;
        return { ...n, data, hidden: hidden || n.hidden };
    });

    if (folded.size === 0) return { nodes: outNodes, edges };

    const outEdges: KGraphEdge[] = [];
    const merged = new Map<string, KGraphEdge[]>();
    for (const e of edges) {
        const s = shownAs(e.source);
        const t = shownAs(e.target);
        if (s === e.source && t === e.target) {
            outEdges.push(e);
            continue;
        }
        if (s === t) continue;
        const key = `${s}\u0000${t}`;
        merged.set(key, [...(merged.get(key) ?? []), e]);
    }
    for (const [key, members] of merged) {
        const [source, target] = key.split('\u0000');
        const first = members[0];
        const { waypoints: _w, sourceHandle: _sh, targetHandle: _th, selected: _s, ...base } = first;
        outEdges.push({
            ...base,
            anchor: first.anchor ?? 'floating',
            ...options.mergedEdge?.(members, source, target),
            id: `${MERGED_EDGE_PREFIX}${source}->${target}`,
            source,
            target,
            data: { ...first.data, count: members.length, members: members.map((m) => m.id) } satisfies Record<string, unknown> & MergedEdgeData,
        });
    }
    return { nodes: outNodes, edges: outEdges };
}
