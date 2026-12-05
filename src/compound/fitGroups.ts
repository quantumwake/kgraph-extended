import type { KGraphNode, Rect } from '@quantumwake/kgraph';

/**
 * fitGroups — keep every group wrapped around its members. A group's frame
 * is derived from its children (padding all round, a title strip on top),
 * deepest groups first, so dragging a member grows its group and dragging
 * a group (which drags its members) moves the frame with them.
 *
 * A collapsed group sits at the top-left of where its frame would be and
 * keeps its own (measured) chip size. A group with no measured member yet
 * is left as it is. Defaults match kgraph's `layoutCompound`.
 */
export interface FitGroupsOptions {
    /** Space between a frame and its members (default 20). */
    padding?: number;
    /** Title strip on top of a frame (default 32). */
    header?: number;
    /** Smallest frame width (default 0, like `layoutCompound`). */
    minWidth?: number;
}

export function fitGroups(nodes: KGraphNode[], options: FitGroupsOptions = {}): KGraphNode[] {
    const { padding = 20, header = 32, minWidth = 0 } = options;
    const byId = new Map(nodes.map((n) => [n.id, n]));
    const children = new Map<string, KGraphNode[]>();
    for (const n of nodes) if (n.parentId && byId.has(n.parentId)) children.set(n.parentId, [...(children.get(n.parentId) ?? []), n]);
    if (children.size === 0) return nodes;

    const rectOf = (n: KGraphNode): Rect | null =>
        n.width && n.height ? { x: n.position.x, y: n.position.y, width: n.width, height: n.height } : null;
    const bounds = (rects: Rect[]): Rect | null => {
        if (rects.length === 0) return null;
        const x = Math.min(...rects.map((r) => r.x));
        const y = Math.min(...rects.map((r) => r.y));
        return {
            x, y,
            width: Math.max(...rects.map((r) => r.x + r.width)) - x,
            height: Math.max(...rects.map((r) => r.y + r.height)) - y,
        };
    };
    const frameAround = (b: Rect): Rect => {
        const width = Math.max(minWidth, b.width + 2 * padding);
        return { x: b.x - padding - (width - b.width - 2 * padding) / 2, y: b.y - padding - header, width, height: b.height + 2 * padding + header };
    };

    // full: the frame around every member, hidden or not (where a collapsed group sits).
    // shown: the rect the group occupies on screen.
    const full = new Map<string, Rect | null>();
    const shown = new Map<string, Rect | null>();
    const visiting = new Set<string>();
    const fit = (g: KGraphNode): void => {
        if (shown.has(g.id) || visiting.has(g.id)) return;
        visiting.add(g.id);
        const kids = children.get(g.id) ?? [];
        for (const k of kids) if (children.has(k.id)) fit(k);
        const allRects = kids.map((k) => (children.has(k.id) ? full.get(k.id) ?? null : rectOf(k))).filter((r): r is Rect => !!r);
        const f = bounds(allRects);
        full.set(g.id, f && frameAround(f));
        if (g.data?.collapsed) {
            const at = f ? frameAround(f) : null;
            shown.set(g.id, at && { x: at.x, y: at.y, width: g.width ?? 0, height: g.height ?? 0 });
        } else {
            const visible = kids.filter((k) => !k.hidden)
                .map((k) => (children.has(k.id) ? shown.get(k.id) ?? null : rectOf(k)))
                .filter((r): r is Rect => !!r);
            const b = bounds(visible);
            shown.set(g.id, b && frameAround(b));
        }
        visiting.delete(g.id);
    };
    for (const n of nodes) if (children.has(n.id)) fit(n);

    return nodes.map((n) => {
        const r = shown.get(n.id);
        if (!r) return n;
        const collapsed = !!n.data?.collapsed;
        return {
            ...n,
            position: { x: r.x, y: r.y },
            ...(collapsed ? {} : { width: r.width, height: r.height }),
        };
    });
}
