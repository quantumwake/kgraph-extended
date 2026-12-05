/**
 * tree — a tidy tree (Reingold–Tilford, in Walker's form with Buchheim et
 * al.'s linear-time fixes), generalised to nodes of different sizes.
 *
 *   1. forest     roots are `root` (one id or several), else every node
 *                 with no in-edges, in input order; a BFS along out-edges
 *                 from each root in turn claims the nodes it reaches (a
 *                 node reached twice stays with its first parent). Nodes
 *                 left over (cycles) seed further trees. Extra edges are
 *                 ignored for placement.
 *   2. layers     a node's layer is its BFS depth; each layer is as thick
 *                 as its biggest node along the flow, `layerGap` apart
 *   3. tidy       first walk (post-order, iterative): place each subtree
 *                 as close to its left sibling as its contours allow
 *                 (`nodeGap` between neighbours at every depth), parents
 *                 centred over their first and last child; second walk
 *                 sums the modifiers into final positions
 *   4. forest     trees sit side by side, `componentGap` apart
 *
 * `direction` picks where the root sits: top (TB), bottom (BT), left (LR)
 * or right (RL). O(n) apart from the per-node child lists.
 */
import type { GraphLayout, LayoutEdge, LayoutFunction, LayoutNode, LayoutOptions } from '@quantumwake/kgraph';
import { emptyLayout, finish, prepare } from './shared';

export interface TreeLayoutOptions extends LayoutOptions {
    /** Root(s) of the tree(s) (default: every node without in-edges). */
    root?: string | string[];
}

/**
 * Cross-axis centres for one tree, relative (root's subtree starts near 0).
 * `kids` are the children lists, `cross` the node sizes across the flow.
 */
function tidy(root: number, kids: number[][], parent: Int32Array, cross: ArrayLike<number>, gap: number, out: Float64Array): void {
    // Nodes of this tree in BFS order (parents before children).
    const order = [root];
    for (let i = 0; i < order.length; i++) for (const k of kids[order[i]]) order.push(k);

    const prelim = new Map<number, number>();
    const mod = new Map<number, number>();
    const shift = new Map<number, number>();
    const change = new Map<number, number>();
    const thread = new Map<number, number>();
    const ancestor = new Map<number, number>();
    const number = new Map<number, number>();
    const mid = new Map<number, number>();
    for (const v of order) {
        prelim.set(v, 0);
        mod.set(v, 0);
        shift.set(v, 0);
        change.set(v, 0);
        ancestor.set(v, v);
        kids[v].forEach((k, i) => number.set(k, i + 1));
    }
    number.set(root, 1);
    const get = (m: Map<number, number>, v: number) => m.get(v)!;
    const add = (m: Map<number, number>, v: number, d: number) => m.set(v, m.get(v)! + d);

    const sep = (a: number, b: number) => (cross[a] + cross[b]) / 2 + gap;
    const nextLeft = (v: number) => (kids[v].length ? kids[v][0] : thread.get(v) ?? -1);
    const nextRight = (v: number) => (kids[v].length ? kids[v][kids[v].length - 1] : thread.get(v) ?? -1);
    const leftSibling = (v: number) => (v === root || get(number, v) === 1 ? -1 : kids[parent[v]][get(number, v) - 2]);

    const moveSubtree = (wm: number, wp: number, s: number) => {
        const subtrees = get(number, wp) - get(number, wm);
        add(change, wp, -s / subtrees);
        add(shift, wp, s);
        add(change, wm, s / subtrees);
        add(prelim, wp, s);
        add(mod, wp, s);
    };

    const apportion = (v: number, defaultAncestor: number): number => {
        const w = leftSibling(v);
        if (w < 0) return defaultAncestor;
        let vip = v, vop = v, vim = w, vom = kids[parent[v]][0];
        let sip = get(mod, vip), sop = get(mod, vop), sim = get(mod, vim), som = get(mod, vom);
        let nr = nextRight(vim);
        let nl = nextLeft(vip);
        while (nr >= 0 && nl >= 0) {
            vim = nr;
            vip = nl;
            vom = nextLeft(vom);
            vop = nextRight(vop);
            ancestor.set(vop, v);
            const s = get(prelim, vim) + sim - (get(prelim, vip) + sip) + sep(vim, vip);
            if (s > 0) {
                const a = get(ancestor, vim);
                moveSubtree(parent[a] === parent[v] && a !== root ? a : defaultAncestor, v, s);
                sip += s;
                sop += s;
            }
            sim += get(mod, vim);
            sip += get(mod, vip);
            som += get(mod, vom);
            sop += get(mod, vop);
            nr = nextRight(vim);
            nl = nextLeft(vip);
        }
        if (nr >= 0 && nextRight(vop) < 0) {
            thread.set(vop, nr);
            add(mod, vop, sim - sop);
        }
        if (nl >= 0 && nextLeft(vom) < 0) {
            thread.set(vom, nl);
            add(mod, vom, sip - som);
            defaultAncestor = v;
        }
        return defaultAncestor;
    };

    // First walk, post-order: when v comes up, its children's subtrees are done internally;
    // place each child against its left sibling, apportion, then shift and centre.
    for (let i = order.length - 1; i >= 0; i--) {
        const v = order[i];
        const children = kids[v];
        if (children.length === 0) continue;
        let defaultAncestor = children[0];
        for (const c of children) {
            const ls = leftSibling(c);
            const base = ls >= 0 ? get(prelim, ls) + sep(ls, c) : 0;
            if (kids[c].length === 0) {
                prelim.set(c, base);
            } else if (ls >= 0) {
                prelim.set(c, base);
                mod.set(c, base - get(mid, c));
            } else {
                prelim.set(c, get(mid, c));
            }
            defaultAncestor = apportion(c, defaultAncestor);
        }
        // Execute shifts.
        let s = 0, ch = 0;
        for (let k = children.length - 1; k >= 0; k--) {
            const w = children[k];
            add(prelim, w, s);
            add(mod, w, s);
            ch += get(change, w);
            s += get(shift, w) + ch;
        }
        mid.set(v, (get(prelim, children[0]) + get(prelim, children[children.length - 1])) / 2);
    }
    prelim.set(root, kids[root].length ? get(mid, root) : 0);

    // Second walk: sum the modifiers down the tree.
    const acc = new Map<number, number>([[root, 0]]);
    for (const v of order) {
        const m = get(acc, v);
        out[v] = get(prelim, v) + m;
        for (const k of kids[v]) acc.set(k, m + get(mod, v));
    }
}

export const treeLayout: LayoutFunction<TreeLayoutOptions> = (
    nodes: LayoutNode[],
    edges: LayoutEdge[],
    options: TreeLayoutOptions = {},
): GraphLayout => {
    const g = prepare(nodes, edges);
    const n = g.nodes.length;
    if (n === 0) return emptyLayout();
    const direction = options.direction ?? 'TB';
    const vertical = direction === 'TB' || direction === 'BT';
    const nodeGap = options.nodeGap ?? 40;
    const layerGap = options.layerGap ?? 80;
    const componentGap = options.componentGap ?? 80;
    const main = g.nodes.map((v) => (vertical ? v.height : v.width));
    const cross = g.nodes.map((v) => (vertical ? v.width : v.height));

    // 1. Spanning forest by BFS from the roots.
    const requested = options.root === undefined ? [] : Array.isArray(options.root) ? options.root : [options.root];
    let roots = requested.map((id) => g.index.get(id)).filter((v): v is number => v !== undefined);
    if (roots.length === 0) roots = g.nodes.map((_, i) => i).filter((i) => g.in[i].length === 0);
    const parent = new Int32Array(n).fill(-1);
    const depth = new Int32Array(n).fill(-1);
    const kids: number[][] = g.nodes.map(() => []);
    const trees: number[] = [];
    const grow = (r: number) => {
        if (depth[r] >= 0) return;
        trees.push(r);
        depth[r] = 0;
        const queue = [r];
        for (let i = 0; i < queue.length; i++) {
            const v = queue[i];
            for (const w of g.out[v]) {
                if (depth[w] >= 0) continue;
                depth[w] = depth[v] + 1;
                parent[w] = v;
                kids[v].push(w);
                queue.push(w);
            }
        }
    };
    for (const r of roots) grow(r);
    // Leftovers live in cycles (or below them): start from the one with the most out-edges.
    for (let left = g.nodes.map((_, i) => i).filter((i) => depth[i] < 0); left.length; left = left.filter((i) => depth[i] < 0)) {
        grow(left.reduce((best, i) => (g.out[i].length > g.out[best].length ? i : best), left[0]));
    }

    // 2. Layers along the flow.
    let layers = 0;
    for (let i = 0; i < n; i++) layers = Math.max(layers, depth[i] + 1);
    const thick = new Array<number>(layers).fill(0);
    for (let i = 0; i < n; i++) thick[depth[i]] = Math.max(thick[depth[i]], main[i]);
    const layerAt: number[] = [];
    let at = 0;
    for (const t of thick) {
        layerAt.push(at);
        at += t + layerGap;
    }
    const total = at - layerGap;

    // 3–4. Tidy each tree, then line them up.
    const c = new Float64Array(n);
    let cursor = 0;
    for (const r of trees) {
        const members = [r];
        for (let i = 0; i < members.length; i++) members.push(...kids[members[i]]);
        tidy(r, kids, parent, cross, nodeGap, c);
        let lo = Infinity, hi = -Infinity;
        for (const v of members) {
            lo = Math.min(lo, c[v] - cross[v] / 2);
            hi = Math.max(hi, c[v] + cross[v] / 2);
        }
        for (const v of members) c[v] += cursor - lo;
        cursor += hi - lo + componentGap;
    }

    const cx = new Float64Array(n);
    const cy = new Float64Array(n);
    for (let i = 0; i < n; i++) {
        let m = layerAt[depth[i]] + thick[depth[i]] / 2;
        if (direction === 'BT' || direction === 'RL') m = total - m;
        if (vertical) {
            cx[i] = c[i];
            cy[i] = m;
        } else {
            cx[i] = m;
            cy[i] = c[i];
        }
    }
    return finish(g.nodes, cx, cy, options.origin);
};
