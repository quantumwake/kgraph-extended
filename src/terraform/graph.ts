import { parseDot } from '../dot/parse';
import type { TerraformItem } from './address';
import { parseTerraformAddress } from './address';

/**
 * graph — `terraform graph` DOT output → a typed dependency model.
 *
 * Reads both output formats with one pipeline, since both name nodes by
 * address:
 *  - legacy (TF ≤ 1.6, and `-type=plan` …): `"[root] aws_vpc.main (expand)"`
 *    nodes inside `subgraph "root"`, plus meta nodes (`[root] root`,
 *    `meta.count-boundary (EachMode fixup)`, `… (close)`), providers,
 *    variables, locals, outputs and module expand nodes;
 *  - modern (TF ≥ 1.7 default): resources only, one `cluster_module.x`
 *    subgraph per module, `rankdir = "RL"`.
 *
 * Every DOT node is normalised to its canonical address; several nodes for
 * the same address (`(expand)` + plain) merge into one item. Nodes that are
 * not kept — meta / close nodes, module call nodes (represented in
 * `modules`), providers unless `providers: true`, var / local / output when
 * `variables: false` — are removed and the dependencies running through them
 * are bridged: A → var.x → B becomes A → B.
 *
 * Edges keep DOT's direction: `source` depends on `target`.
 */

export interface TerraformModule {
    /** `module.network.module.endpoints` */
    id: string;
    path: string[];
    parent?: string;
    /** `endpoints` */
    name: string;
}

export interface TerraformEdge {
    /** `${source}->${target}` */
    id: string;
    /** The dependent. */
    source: string;
    /** Its dependency. */
    target: string;
}

export interface TerraformGraph {
    items: TerraformItem[];
    modules: TerraformModule[];
    edges: TerraformEdge[];
}

export interface TerraformGraphOptions {
    /** Keep provider nodes (default false). */
    providers?: boolean;
    /** Keep var / local / output nodes (default true). */
    variables?: boolean;
}

function moduleId(path: string[]): string {
    return path.map((m) => `module.${m}`).join('.');
}

/** Collects modules, ancestors first, in first-seen order. */
class ModuleSet {
    readonly list: TerraformModule[] = [];
    private seen = new Set<string>();

    add(path: string[]) {
        for (let depth = 1; depth <= path.length; depth++) {
            const sub = path.slice(0, depth);
            const id = moduleId(sub);
            if (this.seen.has(id)) continue;
            this.seen.add(id);
            const mod: TerraformModule = { id, path: sub, name: sub[depth - 1] };
            if (depth > 1) mod.parent = moduleId(sub.slice(0, -1));
            this.list.push(mod);
        }
    }
}

function keeps(item: TerraformItem, options: TerraformGraphOptions): boolean {
    switch (item.kind) {
        case 'module': return false;
        case 'provider': return options.providers ?? false;
        case 'variable':
        case 'local':
        case 'output': return options.variables ?? true;
        default: return true;
    }
}

/**
 * Dependencies of each kept vertex on other kept vertices, following paths
 * whose interior vertices were all dropped (the transitive bridge).
 */
function bridge(adjacency: Map<string, string[]>, kept: Set<string>): Array<[string, string]> {
    const out: Array<[string, string]> = [];
    for (const from of kept) {
        const visited = new Set<string>([from]);
        const stack = [...(adjacency.get(from) ?? [])].reverse();
        const found = new Set<string>();
        while (stack.length) {
            const v = stack.pop()!;
            if (visited.has(v)) continue;
            visited.add(v);
            if (kept.has(v)) {
                if (!found.has(v)) {
                    found.add(v);
                    out.push([from, v]);
                }
                continue;
            }
            const next = adjacency.get(v) ?? [];
            for (let i = next.length - 1; i >= 0; i--) stack.push(next[i]);
        }
    }
    return out;
}

/** Parse `terraform graph` output (either format) into items, modules and edges. */
export function parseTerraformGraph(dot: string, options: TerraformGraphOptions = {}): TerraformGraph {
    const graph = parseDot(dot);
    const modules = new ModuleSet();
    const items = new Map<string, TerraformItem>();
    const kept = new Set<string>();
    /** DOT node id → vertex: the canonical address, or the raw id for meta nodes. */
    const vertex = new Map<string, string>();

    // Modern format: a cluster per module, even one whose nodes were all dropped.
    for (const sub of graph.subgraphs) {
        const call = sub.cluster ? parseTerraformAddress(sub.id.replace(/^cluster_?/, '')) : null;
        if (call?.kind === 'module') modules.add([...call.module, call.name]);
    }

    for (const node of graph.nodes) {
        const parsed = parseTerraformAddress(node.id);
        vertex.set(node.id, parsed?.id ?? node.id);
        if (!parsed) continue;
        if (parsed.kind === 'module') modules.add([...parsed.module, parsed.name]);
        if (!keeps(parsed, options) || items.has(parsed.id)) continue;
        items.set(parsed.id, parsed);
        kept.add(parsed.id);
        modules.add(parsed.module);
    }

    const adjacency = new Map<string, string[]>();
    for (const e of graph.edges) {
        const s = vertex.get(e.source)!;
        const t = vertex.get(e.target)!;
        if (s === t) continue;
        const list = adjacency.get(s) ?? [];
        if (!list.includes(t)) list.push(t);
        adjacency.set(s, list);
    }

    return {
        items: [...items.values()],
        modules: modules.list,
        edges: bridge(adjacency, kept).map(([source, target]) => ({ id: `${source}->${target}`, source, target })),
    };
}
