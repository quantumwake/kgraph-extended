/**
 * grid — nodes in rows and columns, row-major in input order (or `sort`).
 * Each column is as wide as its widest node and each row as tall as its
 * tallest, so mixed sizes pack without overlap; nodes are centred in their
 * cells, `cellGap` apart. Edges are ignored.
 */
import type { GraphLayout, LayoutEdge, LayoutFunction, LayoutNode, LayoutOptions } from '@quantumwake/kgraph';
import { emptyLayout, finish, gridCentres, prepare } from './shared';

export interface GridLayoutOptions extends LayoutOptions {
    /** Columns (default ceil(sqrt(n)), or the count that best fits `aspect`). */
    columns?: number;
    /**
     * Width ÷ height the grid should come close to, such as the viewport's.
     * Picks the column count whose laid-out grid is nearest to it, so wide
     * nodes on a wide screen are not packed into a tall square. Ignored
     * when `columns` is set.
     */
    aspect?: number;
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
    const boxes = order.map((v) => g.nodes[v]);
    const gap = Math.max(0, options.cellGap ?? 32);
    const columns = options.columns !== undefined && options.columns >= 1
        ? options.columns
        : options.aspect !== undefined && options.aspect > 0 && Number.isFinite(options.aspect)
            ? bestColumns(boxes, gap, options.aspect)
            : Math.ceil(Math.sqrt(n));
    const grid = gridCentres(boxes, columns, gap);
    const cx = new Float64Array(n);
    const cy = new Float64Array(n);
    order.forEach((v, k) => {
        cx[v] = grid.x[k];
        cy[v] = grid.y[k];
    });
    return finish(g.nodes, cx, cy, options.origin);
};

/** The column count whose grid's width ÷ height is nearest `aspect` (on a log scale; fewer columns win a tie). */
function bestColumns(boxes: readonly LayoutNode[], gap: number, aspect: number): number {
    let best = 1;
    let bestScore = Infinity;
    for (let c = 1; c <= boxes.length; c++) {
        const { width, height } = gridCentres(boxes, c, gap);
        if (width <= 0 || height <= 0) continue;
        const score = Math.abs(Math.log(width / height / aspect));
        if (score < bestScore - 1e-9) {
            best = c;
            bestScore = score;
        }
    }
    return best;
}
