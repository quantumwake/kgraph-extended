/**
 * algorithms — pure, dependency-free helpers over a graph given as node ids
 * and `{ id, source, target }` edges (an edge `source → target` means the
 * source comes first: it is a dependency / predecessor of the target).
 *
 *   adjacency            out / in neighbour lists (deduplicated)
 *   ancestors            everything that reaches `id` (BFS on in-edges)
 *   descendants          everything `id` reaches (BFS on out-edges)
 *   neighbors            one hop, both directions
 *   lineage              ancestors + descendants + the edges on those paths
 *   shortestPath         BFS, directed or not, as node and edge id lists
 *   stronglyConnected    Tarjan's algorithm, iterative (no recursion limit)
 *   topologicalLevels    longest-path levels over the SCC condensation
 *   connectedComponents  undirected, union–find
 *   degree               in / out / total edge count
 *
 * Nothing mutates its input. Every result lists ids in a deterministic
 * order: the order nodes were given in, or first appearance in `edges`.
 * Edges that name a node outside `nodeIds` are ignored where nodes are
 * given explicitly.
 */

/** The part of an edge the traversals read. */
export interface GraphEdge {
    id: string;
    source: string;
    target: string;
}

/** Nodes may be passed as ids or as anything with an `id`. */
export type NodeRef = string | { id: string };

export interface Adjacency {
    /** `id → targets` of its out-edges, first-seen order, no duplicates. */
    out: Map<string, string[]>;
    /** `id → sources` of its in-edges, first-seen order, no duplicates. */
    in: Map<string, string[]>;
}

export interface DepthOptions {
    /** Stop after this many hops (default: unlimited). */
    depth?: number;
}

export interface Lineage {
    /** Transitive ancestors of the node (excluding it). */
    upstream: Set<string>;
    /** Transitive descendants of the node (excluding it). */
    downstream: Set<string>;
    /** Ids of the edges on any path that ends at, or starts from, the node. */
    edges: Set<string>;
}

export interface PathResult {
    /** `from`, …, `to`. */
    nodes: string[];
    /** The edge ids walked, one fewer than `nodes`. */
    edges: string[];
}

const idOf = (n: NodeRef): string => (typeof n === 'string' ? n : n.id);

function push<K, V>(map: Map<K, V[]>, key: K, value: V): void {
    const list = map.get(key);
    if (list) list.push(value);
    else map.set(key, [value]);
}

// ============================================================================
// Neighbourhoods
// ============================================================================

export function adjacency(edges: readonly Pick<GraphEdge, 'source' | 'target'>[]): Adjacency {
    const out = new Map<string, string[]>();
    const inn = new Map<string, string[]>();
    const seen = new Set<string>();
    for (const e of edges) {
        const key = `${e.source}\u0000${e.target}`;
        if (seen.has(key)) continue;
        seen.add(key);
        push(out, e.source, e.target);
        push(inn, e.target, e.source);
    }
    return { out, in: inn };
}

function walk(start: string, next: Map<string, string[]>, depth: number): Set<string> {
    const found = new Set<string>();
    let frontier = [start];
    const visited = new Set<string>([start]);
    for (let d = 0; d < depth && frontier.length; d++) {
        const following: string[] = [];
        for (const v of frontier) {
            for (const w of next.get(v) ?? []) {
                if (visited.has(w)) continue;
                visited.add(w);
                found.add(w);
                following.push(w);
            }
        }
        frontier = following;
    }
    return found;
}

/** Every node with a path to `id` (excluding `id` itself), optionally at most `depth` hops away. */
export function ancestors(id: string, edges: readonly GraphEdge[], options: DepthOptions = {}): Set<string> {
    return walk(id, adjacency(edges).in, options.depth ?? Infinity);
}

/** Every node reachable from `id` (excluding `id` itself), optionally at most `depth` hops away. */
export function descendants(id: string, edges: readonly GraphEdge[], options: DepthOptions = {}): Set<string> {
    return walk(id, adjacency(edges).out, options.depth ?? Infinity);
}

/** Nodes one edge away from `id`, in either direction (a self-loop is not a neighbour). */
export function neighbors(id: string, edges: readonly GraphEdge[]): Set<string> {
    const found = new Set<string>();
    for (const e of edges) {
        if (e.source === id && e.target !== id) found.add(e.target);
        else if (e.target === id && e.source !== id) found.add(e.source);
    }
    return found;
}

/**
 * The node's dependency context: what it depends on, what depends on it,
 * and every edge on a path through it (handy for "focus" highlighting).
 */
export function lineage(id: string, edges: readonly GraphEdge[]): Lineage {
    const adj = adjacency(edges);
    const upstream = walk(id, adj.in, Infinity);
    const downstream = walk(id, adj.out, Infinity);
    const up = (v: string) => v === id || upstream.has(v);
    const down = (v: string) => v === id || downstream.has(v);
    const onPath = new Set<string>();
    // s → t lies on a path into `id` when both ends reach it; out of `id` when both are reached from it.
    for (const e of edges) {
        if ((up(e.source) && up(e.target)) || (down(e.source) && down(e.target))) onPath.add(e.id);
    }
    return { upstream, downstream, edges: onPath };
}

/** Number of edges at `id`: `'in'`, `'out'` or `'both'` (default; a self-loop counts twice). */
export function degree(id: string, edges: readonly GraphEdge[], direction: 'in' | 'out' | 'both' = 'both'): number {
    let count = 0;
    for (const e of edges) {
        if (direction !== 'in' && e.source === id) count++;
        if (direction !== 'out' && e.target === id) count++;
    }
    return count;
}

// ============================================================================
// Paths
// ============================================================================

/** Fewest-hops path from `from` to `to` (BFS), or null when there is none. */
export function shortestPath(
    from: string,
    to: string,
    edges: readonly GraphEdge[],
    options: { directed?: boolean } = {},
): PathResult | null {
    if (from === to) return { nodes: [from], edges: [] };
    const directed = options.directed ?? true;
    const next = new Map<string, Array<{ node: string; edge: string }>>();
    for (const e of edges) {
        push(next, e.source, { node: e.target, edge: e.id });
        if (!directed) push(next, e.target, { node: e.source, edge: e.id });
    }
    const via = new Map<string, { node: string; edge: string }>();
    const visited = new Set<string>([from]);
    let frontier = [from];
    while (frontier.length && !visited.has(to)) {
        const following: string[] = [];
        for (const v of frontier) {
            for (const step of next.get(v) ?? []) {
                if (visited.has(step.node)) continue;
                visited.add(step.node);
                via.set(step.node, { node: v, edge: step.edge });
                following.push(step.node);
            }
        }
        frontier = following;
    }
    if (!visited.has(to)) return null;
    const nodes = [to];
    const path: string[] = [];
    for (let v = to; v !== from;) {
        const back = via.get(v)!;
        path.push(back.edge);
        nodes.push(back.node);
        v = back.node;
    }
    return { nodes: nodes.reverse(), edges: path.reverse() };
}

// ============================================================================
// Structure
// ============================================================================

interface Indexed {
    ids: string[];
    index: Map<string, number>;
    /** Out-neighbour indices, deduplicated, edges to unknown nodes dropped. */
    out: number[][];
}

function indexGraph(nodeIds: Iterable<NodeRef>, edges: readonly Pick<GraphEdge, 'source' | 'target'>[]): Indexed {
    const ids: string[] = [];
    const index = new Map<string, number>();
    for (const n of nodeIds) {
        const id = idOf(n);
        if (index.has(id)) continue;
        index.set(id, ids.length);
        ids.push(id);
    }
    const out: number[][] = ids.map(() => []);
    const seen = new Set<string>();
    for (const e of edges) {
        const s = index.get(e.source);
        const t = index.get(e.target);
        if (s === undefined || t === undefined) continue;
        const key = `${s}:${t}`;
        if (seen.has(key)) continue;
        seen.add(key);
        out[s].push(t);
    }
    return { ids, index, out };
}

/** Tarjan's SCCs as index lists, in reverse topological order (sinks first). */
function tarjan(out: number[][]): number[][] {
    const n = out.length;
    const order = new Int32Array(n).fill(-1);
    const low = new Int32Array(n);
    const onStack = new Uint8Array(n);
    const stack: number[] = [];
    const result: number[][] = [];
    let counter = 0;
    for (let s = 0; s < n; s++) {
        if (order[s] >= 0) continue;
        const work: Array<{ v: number; i: number }> = [{ v: s, i: 0 }];
        order[s] = low[s] = counter++;
        stack.push(s);
        onStack[s] = 1;
        while (work.length) {
            const top = work[work.length - 1];
            const v = top.v;
            if (top.i < out[v].length) {
                const w = out[v][top.i++];
                if (order[w] < 0) {
                    order[w] = low[w] = counter++;
                    stack.push(w);
                    onStack[w] = 1;
                    work.push({ v: w, i: 0 });
                } else if (onStack[w]) {
                    low[v] = Math.min(low[v], order[w]);
                }
                continue;
            }
            work.pop();
            if (work.length) {
                const u = work[work.length - 1].v;
                low[u] = Math.min(low[u], low[v]);
            }
            if (low[v] === order[v]) {
                const comp: number[] = [];
                let w: number;
                do {
                    w = stack.pop()!;
                    onStack[w] = 0;
                    comp.push(w);
                } while (w !== v);
                result.push(comp.sort((a, b) => a - b));
            }
        }
    }
    return result;
}

/**
 * Strongly connected components (Tarjan, iterative), in topological order
 * of the condensation: a component comes before every component it reaches.
 * Members keep the order of `nodeIds`.
 */
export function stronglyConnected(nodeIds: Iterable<NodeRef>, edges: readonly GraphEdge[]): string[][] {
    const g = indexGraph(nodeIds, edges);
    return tarjan(g.out).reverse().map((c) => c.map((i) => g.ids[i]));
}

/**
 * Dependency levels. Level k holds the nodes whose every predecessor
 * (`source` of an in-edge) sits in a lower level, with k as small as
 * possible (longest path from a source). A cycle cannot be ordered, so
 * it is condensed first: all members of a strongly connected component
 * share a level, and edges inside it are ignored. Within a level, nodes
 * keep the order of `nodeIds`.
 */
export function topologicalLevels(nodeIds: Iterable<NodeRef>, edges: readonly GraphEdge[]): string[][] {
    const g = indexGraph(nodeIds, edges);
    const sccs = tarjan(g.out).reverse(); // topological order
    const compOf = new Int32Array(g.ids.length);
    sccs.forEach((c, ci) => { for (const v of c) compOf[v] = ci; });
    const level = new Int32Array(sccs.length);
    // Topological order of components means every predecessor is final before it is read.
    for (let ci = 0; ci < sccs.length; ci++) {
        for (const v of sccs[ci]) {
            for (const w of g.out[v]) {
                const cw = compOf[w];
                if (cw !== ci) level[cw] = Math.max(level[cw], level[ci] + 1);
            }
        }
    }
    const levels: string[][] = [];
    g.ids.forEach((id, i) => {
        const l = level[compOf[i]];
        while (levels.length <= l) levels.push([]);
        levels[l].push(id);
    });
    return levels;
}

/** `topologicalLevels` flattened: every node after all of its predecessors (cycles excepted). */
export function topologicalOrder(nodeIds: Iterable<NodeRef>, edges: readonly GraphEdge[]): string[] {
    return topologicalLevels(nodeIds, edges).flat();
}

/** Weakly connected components (edge direction ignored), ordered by their first node in `nodeIds`. */
export function connectedComponents(nodeIds: Iterable<NodeRef>, edges: readonly Pick<GraphEdge, 'source' | 'target'>[]): string[][] {
    const g = indexGraph(nodeIds, edges);
    const parent = Int32Array.from(g.ids, (_, i) => i);
    const find = (x: number): number => {
        let r = x;
        while (parent[r] !== r) r = parent[r];
        while (parent[x] !== r) {
            const up = parent[x];
            parent[x] = r;
            x = up;
        }
        return r;
    };
    g.out.forEach((targets, s) => {
        for (const t of targets) {
            const a = find(s);
            const b = find(t);
            if (a !== b) parent[Math.max(a, b)] = Math.min(a, b);
        }
    });
    const groups = new Map<number, string[]>();
    g.ids.forEach((id, i) => push(groups, find(i), id));
    return [...groups.values()];
}

/**
 * Drop every edge a longer path already implies (a → c when a → b → c), so
 * a dependency graph shows only its direct structure. Edges are visited in
 * order and dropped one at a time against what is left, so reachability is
 * always preserved — cycles included.
 */
export function transitiveReduction<E extends GraphEdge>(edges: readonly E[]): E[] {
    const out = new Map<string, Set<string>>();
    for (const e of edges) {
        if (!out.has(e.source)) out.set(e.source, new Set());
        out.get(e.source)!.add(e.target);
    }
    const kept: E[] = [];
    const done = new Set<string>();
    for (const e of edges) {
        const key = `${e.source}\u0000${e.target}`;
        if (done.has(key)) continue; // a duplicate of an edge already decided
        done.add(key);
        if (e.source === e.target) {
            kept.push(e);
            continue;
        }
        const seen = new Set([e.source]);
        const stack = [...out.get(e.source)!].filter((t) => t !== e.target);
        let implied = false;
        while (stack.length && !implied) {
            const n = stack.pop()!;
            if (n === e.target) implied = true;
            else if (!seen.has(n)) {
                seen.add(n);
                for (const m of out.get(n) ?? []) stack.push(m);
            }
        }
        if (implied) out.get(e.source)!.delete(e.target);
        else kept.push(e);
    }
    return kept;
}
