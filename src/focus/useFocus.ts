import { useCallback, useMemo, useState } from 'react';
import type { KGraphEdge, KGraphNode } from '@quantumwake/kgraph';
import { focusGraph, type FocusOptions } from './focus';

/**
 * useFocus — hover a node to light up its lineage; click to pin the focus
 * (click it again, or the pane, to let go). Spread `handlers` onto the
 * canvas and render the returned `nodes` / `edges`.
 */
export interface UseFocus {
    nodes: KGraphNode[];
    edges: KGraphEdge[];
    /** What is in focus right now (pinned beats hovered). */
    focus: string | null;
    pinned: string | null;
    pin: (id: string | null) => void;
    handlers: {
        onNodeMouseEnter: (e: React.MouseEvent, node: KGraphNode) => void;
        onNodeMouseLeave: (e: React.MouseEvent, node: KGraphNode) => void;
        onNodeClick: (e: React.MouseEvent, node: KGraphNode) => void;
        onPaneClick: () => void;
    };
}

export interface UseFocusOptions extends FocusOptions {
    /** Nodes that never take focus (e.g. group frames). */
    ignore?: (node: KGraphNode) => boolean;
    /** Hover alone focuses (default true). */
    hover?: boolean;
}

export function useFocus(nodes: KGraphNode[], edges: KGraphEdge[], options: UseFocusOptions = {}): UseFocus {
    const { ignore, hover: onHover = true, mode, dim, animate, duration, keep, compound, colors } = options;
    const [hovered, setHovered] = useState<string | null>(null);
    const [pinned, setPinned] = useState<string | null>(null);
    const focus = pinned ?? hovered;

    const view = useMemo(
        () => focusGraph(nodes, edges, focus, { mode, dim, animate, duration, keep, compound, colors }),
        [nodes, edges, focus, mode, dim, animate, duration, keep, compound, colors],
    );

    const pin = useCallback((id: string | null) => setPinned(id), []);
    const handlers = useMemo(() => ({
        onNodeMouseEnter: (_: React.MouseEvent, node: KGraphNode) => {
            if (onHover && !ignore?.(node)) setHovered(node.id);
        },
        onNodeMouseLeave: (_: React.MouseEvent, node: KGraphNode) => setHovered((h) => (h === node.id ? null : h)),
        onNodeClick: (_: React.MouseEvent, node: KGraphNode) => {
            if (!ignore?.(node)) setPinned((p) => (p === node.id ? null : node.id));
        },
        onPaneClick: () => setPinned(null),
    }), [onHover, ignore]);

    return { ...view, focus, pinned, pin, handlers };
}
