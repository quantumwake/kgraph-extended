/**
 * grid — nodes in rows and columns, row-major in input order (or `sort`).
 * Each column is as wide as its widest node and each row as tall as its
 * tallest, so mixed sizes pack without overlap; nodes are centred in their
 * cells, `cellGap` apart. Edges are ignored.
 */
import type { GraphLayout, LayoutEdge, LayoutFunction, LayoutNode, LayoutOptions } from '@quantumwake/kgraph';
import { emptyLayout, finish, gridCentres, prepare } from './shared';

export interface GridLayoutOptions extends LayoutOptions {
    /** Columns (default ceil(sqrt(n))). */
    columns?: number;
    /** Space between cells (default 32). */
    cellGap?: number;
    /** Fill order (default: input order). */
    sort?: (a: LayoutNode, b: LayoutNode) => number;
}

export const gridLayout: LayoutFunction<GridLayoutOptions> = (
    nodes: LayoutNode[],
    edges: LayoutEdge[],
    options: GridLayoutOptions = {},
): GraphLayout => {
    const g = prepare(nodes, edges);
    const n = g.nodes.length;
    if (n === 0) return emptyLayout();
    const sort = options.sort;
    const order = g.nodes.map((_, i) => i);
    if (sort) order.sort((a, b) => sort(g.nodes[a], g.nodes[b]));
    const columns = options.columns !== undefined && options.columns >= 1 ? options.columns : Math.ceil(Math.sqrt(n));
    const grid = gridCentres(order.map((v) => g.nodes[v]), columns, Math.max(0, options.cellGap ?? 32));
    const cx = new Float64Array(n);
    const cy = new Float64Array(n);
    order.forEach((v, k) => {
        cx[v] = grid.x[k];
        cy[v] = grid.y[k];
    });
    return finish(g.nodes, cx, cy, options.origin);
};
