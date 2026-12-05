import { useCallback, useMemo, useState } from 'react';
import type { KGraphEdge, KGraphNode } from '@quantumwake/kgraph';
import { collapseGraph, type CollapseOptions } from './collapse';
import { fitGroups, type FitGroupsOptions } from './fitGroups';

/**
 * useCompoundView — the host's nested graph as the canvas should draw it:
 * collapsed groups folded (members hidden, edges merged onto the group),
 * every group framed around its members, and each group given
 * `data.onToggle` so its frame can fold and unfold itself.
 *
 * Groups' wrappers are click-through (`pointerEvents: 'none'`), so edges and
 * members under a frame stay reachable; `GroupFrame` re-enables its title bar.
 */
export interface CompoundViewOptions extends FitGroupsOptions, CollapseOptions {
    /** Groups folded at first (default none). */
    initiallyCollapsed?: Iterable<string>;
}

export interface CompoundView {
    nodes: KGraphNode[];
    edges: KGraphEdge[];
    collapsed: ReadonlySet<string>;
    toggle: (id: string) => void;
    setCollapsed: (ids: Iterable<string>) => void;
    /** Fold every group (or only those at `depth` and deeper; top level is 0). */
    collapseAll: (depth?: number) => void;
    expandAll: () => void;
}

export function useCompoundView(nodes: KGraphNode[], edges: KGraphEdge[], options: CompoundViewOptions = {}): CompoundView {
    const { initiallyCollapsed, padding, header, minWidth, mergedEdge } = options;
    const [collapsed, setState] = useState<ReadonlySet<string>>(() => new Set(initiallyCollapsed ?? []));

    const toggle = useCallback((id: string) => setState((prev) => {
        const next = new Set(prev);
        if (next.has(id)) next.delete(id);
        else next.add(id);
        return next;
    }), []);
    const setCollapsed = useCallback((ids: Iterable<string>) => setState(new Set(ids)), []);

    const groups = useMemo(() => {
        const parents = new Set(nodes.map((n) => n.parentId).filter((p): p is string => !!p));
        const byId = new Map(nodes.map((n) => [n.id, n]));
        const depth = (id: string) => {
            let d = 0;
            for (let p = byId.get(id)?.parentId; p && d < nodes.length; p = byId.get(p)?.parentId) d++;
            return d;
        };
        return nodes.filter((n) => parents.has(n.id)).map((n) => ({ id: n.id, depth: depth(n.id) }));
    }, [nodes]);
    const collapseAll = useCallback((depth = 0) => setState(new Set(groups.filter((g) => g.depth >= depth).map((g) => g.id))), [groups]);
    const expandAll = useCallback(() => setState(new Set()), []);

    const view = useMemo(() => {
        const folded = collapseGraph(nodes, edges, collapsed, { mergedEdge });
        const framed = fitGroups(folded.nodes, { padding, header, minWidth }).map((n) => n.data?.descendantCount === undefined ? n : {
            ...n,
            data: { ...n.data, onToggle: () => toggle(n.id) },
            style: { pointerEvents: 'none' as const, ...n.style },
        });
        return { nodes: framed, edges: folded.edges };
    }, [nodes, edges, collapsed, mergedEdge, padding, header, minWidth, toggle]);

    return { ...view, collapsed, toggle, setCollapsed, collapseAll, expandAll };
}
