import type { DotAttrs, DotEdge, DotGraph, DotNode, DotSubgraph } from './model';
import type { Token } from './lexer';
import { DotParseError, tokenize } from './lexer';

/**
 * parse — Graphviz DOT text → DotGraph.
 *
 * Covers the real-world grammar: `strict`, `graph` / `digraph` with an
 * optional id; statements separated by whitespace, newlines or `;`; node
 * statements with attr lists (`a [label="x", shape=box][color=red]`); edge
 * chains (`a -> b -> c [attrs]`, `--` when undirected) whose operands may be
 * subgraphs (`{a b} -> c`, `subgraph s {…} -> d`, cross product); nested
 * named and anonymous subgraphs; `graph` / `node` / `edge` default attribute
 * statements, scoped to the enclosing (sub)graph and applied to nodes and
 * edges created after them; `key = value` graph attributes; ports
 * (`a:p:ne`, kept on the edge, the edge attaches to `a`).
 *
 * Membership: a node belongs to the innermost subgraph it was first seen in.
 * A node first seen at the root moves into the first subgraph that mentions
 * it, and a node always moves deeper into a subgraph nested inside its
 * current one. In a `strict` graph duplicate edges merge their attributes.
 *
 * Not modelled: the `@` attribute macros and graph-attribute inheritance into
 * subgraphs (`DotSubgraph.attrs` holds only what the subgraph set itself).
 */

interface Val {
    value: string;
    html: boolean;
}

type AttrMap = Map<string, Val>;

interface Entity {
    attrs: DotAttrs;
    htmlAttrs?: string[];
}

interface Scope {
    id?: string;
    target: Entity;
    nodeDefaults: AttrMap;
    edgeDefaults: AttrMap;
    /** Every node mentioned in this scope, nested subgraphs included. */
    members: Set<string>;
}

interface Endpoint {
    id: string;
    port?: string;
}

const KEYWORDS = new Set(['strict', 'graph', 'digraph', 'subgraph', 'node', 'edge']);

function setAttrs(target: Entity, attrs: AttrMap) {
    for (const [key, { value, html }] of attrs) {
        target.attrs[key] = value;
        const list = target.htmlAttrs ?? [];
        const at = list.indexOf(key);
        if (html && at < 0) list.push(key);
        if (!html && at >= 0) list.splice(at, 1);
        if (list.length) target.htmlAttrs = list;
        else delete target.htmlAttrs;
    }
}

class DotParser {
    private tokens: Token[];
    private at = 0;
    private graph: DotGraph = { directed: true, strict: false, attrs: {}, nodes: [], edges: [], subgraphs: [] };
    private nodeIndex = new Map<string, DotNode>();
    private subgraphIndex = new Map<string, { record: DotSubgraph; scope: Scope }>();
    private edgeCounts = new Map<string, number>();
    private strictEdges = new Map<string, DotEdge>();
    private anonymous = 0;

    constructor(text: string) {
        this.tokens = tokenize(text);
    }

    // ---- token helpers -----------------------------------------------------

    private peek(offset = 0): Token { return this.tokens[Math.min(this.at + offset, this.tokens.length - 1)]; }
    private next(): Token { return this.tokens[this.at++]; }

    private fail(message: string, tok = this.peek()): never {
        throw new DotParseError(message, tok.line, tok.column);
    }

    private describe(tok: Token): string {
        return tok.kind === 'eof' ? 'end of input' : `"${tok.value}"`;
    }

    private isPunct(value: string, tok = this.peek()): boolean {
        return tok.kind === 'punct' && tok.value === value;
    }

    private isKeyword(word: string, tok = this.peek()): boolean {
        return tok.kind === 'id' && tok.form === 'bare' && tok.value.toLowerCase() === word;
    }

    private isPlainId(tok = this.peek()): boolean {
        return tok.kind === 'id' && !(tok.form === 'bare' && KEYWORDS.has(tok.value.toLowerCase()));
    }

    private expect(value: string) {
        if (!this.isPunct(value)) this.fail(`Expected "${value}", found ${this.describe(this.peek())}`);
        this.next();
    }

    /** An id, joining `"a" + "b"` concatenations. */
    private id(what: string): Val {
        const tok = this.peek();
        if (tok.kind !== 'id') this.fail(`Expected ${what}, found ${this.describe(tok)}`);
        if (!this.isPlainId(tok)) this.fail(`"${tok.value}" is a keyword; quote it to use it as ${what}`);
        this.next();
        let value = tok.value;
        while (tok.form === 'quoted' && this.isPunct('+')) {
            this.next();
            const part = this.peek();
            if (part.kind !== 'id' || part.form !== 'quoted') this.fail('Expected a quoted string after "+"', part);
            this.next();
            value += part.value;
        }
        return { value, html: tok.form === 'html' };
    }

    // ---- grammar -----------------------------------------------------------

    parse(): DotGraph {
        const { graph } = this;
        if (this.isKeyword('strict')) {
            this.next();
            graph.strict = true;
        }
        if (this.isKeyword('digraph')) graph.directed = true;
        else if (this.isKeyword('graph')) graph.directed = false;
        else this.fail(`Expected "graph" or "digraph", found ${this.describe(this.peek())}`);
        this.next();
        if (this.isPlainId()) graph.id = this.id('a graph id').value;
        this.expect('{');
        const root: Scope = { target: graph, nodeDefaults: new Map(), edgeDefaults: new Map(), members: new Set() };
        this.statements(root);
        this.expect('}');
        if (this.peek().kind !== 'eof') this.fail(`Unexpected ${this.describe(this.peek())} after the graph`);
        for (const g of graph.subgraphs) g.cluster = /^cluster/.test(g.id) || g.attrs.cluster === 'true';
        return graph;
    }

    private statements(scope: Scope) {
        for (;;) {
            const tok = this.peek();
            if (this.isPunct('}') || tok.kind === 'eof') return;
            if (this.isPunct(';')) this.next();
            else this.statement(scope);
        }
    }

    private statement(scope: Scope) {
        const tok = this.peek();
        if (this.isKeyword('graph') || this.isKeyword('node') || this.isKeyword('edge')) {
            this.next();
            if (!this.isPunct('[')) this.fail(`Expected "[" after "${tok.value}"`);
            const attrs = this.attrLists();
            const kind = tok.value.toLowerCase();
            const into = kind === 'graph' ? null : kind === 'node' ? scope.nodeDefaults : scope.edgeDefaults;
            if (into) for (const [k, v] of attrs) into.set(k, v);
            else setAttrs(scope.target, attrs);
            return;
        }
        if (this.isKeyword('subgraph') || this.isPunct('{')) {
            const members = this.subgraph(scope);
            if (this.peek().kind === 'edgeop') this.edges(scope, [...members].map((id) => ({ id })));
            return;
        }
        if (!this.isPlainId()) {
            if (tok.kind === 'id') this.id('a node id'); // reports the keyword
            this.fail(`Unexpected ${this.describe(tok)}`);
        }
        const id = this.id('a node id');
        if (this.isPunct('=')) {
            this.next();
            setAttrs(scope.target, new Map([[id.value, this.id('an attribute value')]]));
            return;
        }
        const endpoint = { id: id.value, port: this.port() };
        const node = this.touch(scope, endpoint.id);
        if (this.peek().kind === 'edgeop') this.edges(scope, [endpoint]);
        else if (this.isPunct('[')) setAttrs(node, this.attrLists());
    }

    private port(): string | undefined {
        const parts: string[] = [];
        while (this.isPunct(':')) {
            this.next();
            parts.push(this.id('a port').value);
        }
        return parts.length ? parts.join(':') : undefined;
    }

    /** `[a=1, b=2; c=3][d=4]` */
    private attrLists(): AttrMap {
        const out: AttrMap = new Map();
        while (this.isPunct('[')) {
            this.next();
            while (!this.isPunct(']')) {
                const key = this.id('an attribute name');
                this.expect('=');
                out.set(key.value, this.id('an attribute value'));
                if (this.isPunct(',') || this.isPunct(';')) this.next();
            }
            this.next();
        }
        return out;
    }

    /** `[subgraph [id]] { … }` — returns every node mentioned inside. */
    private subgraph(scope: Scope): Set<string> {
        let id: string | undefined;
        if (this.isKeyword('subgraph')) {
            this.next();
            if (this.isPlainId()) id = this.id('a subgraph id').value;
        }
        if (!this.isPunct('{')) {
            const known = id === undefined ? undefined : this.subgraphIndex.get(id);
            if (!known) this.fail(`Expected "{", found ${this.describe(this.peek())}`);
            return known.scope.members;
        }
        this.next();
        id ??= `%${++this.anonymous}`;
        let entry = this.subgraphIndex.get(id);
        if (!entry) {
            const record: DotSubgraph = { id, attrs: {}, cluster: false };
            if (scope.id !== undefined) record.parent = scope.id;
            this.graph.subgraphs.push(record);
            entry = {
                record,
                scope: {
                    id,
                    target: record,
                    nodeDefaults: new Map(scope.nodeDefaults),
                    edgeDefaults: new Map(scope.edgeDefaults),
                    members: new Set(),
                },
            };
            this.subgraphIndex.set(id, entry);
        }
        this.statements(entry.scope);
        this.expect('}');
        for (const m of entry.scope.members) scope.members.add(m);
        return entry.scope.members;
    }

    /** The edge chain after its first operand. */
    private edges(scope: Scope, first: Endpoint[]) {
        const operands = [first];
        while (this.peek().kind === 'edgeop') {
            const op = this.next();
            if (op.value === '->' && !this.graph.directed) this.fail('"->" in an undirected graph; use "--"', op);
            if (op.value === '--' && this.graph.directed) this.fail('"--" in a directed graph; use "->"', op);
            operands.push(this.operand(scope));
        }
        const attrs = this.attrLists();
        for (let i = 0; i < operands.length - 1; i++) {
            for (const s of operands[i]) {
                for (const t of operands[i + 1]) this.edge(scope, s, t, attrs);
            }
        }
    }

    private operand(scope: Scope): Endpoint[] {
        if (this.isKeyword('subgraph') || this.isPunct('{')) {
            return [...this.subgraph(scope)].map((id) => ({ id }));
        }
        const id = this.id('a node id or subgraph').value;
        const endpoint = { id, port: this.port() };
        this.touch(scope, id);
        return [endpoint];
    }

    // ---- model building ----------------------------------------------------

    private isWithin(inner: string, outer: string): boolean {
        for (let at: string | undefined = inner; at !== undefined; at = this.subgraphIndex.get(at)?.record.parent) {
            if (at === outer) return true;
        }
        return false;
    }

    private touch(scope: Scope, id: string): DotNode {
        let node = this.nodeIndex.get(id);
        if (!node) {
            node = { id, attrs: {} };
            setAttrs(node, scope.nodeDefaults);
            if (scope.id !== undefined) node.subgraph = scope.id;
            this.nodeIndex.set(id, node);
            this.graph.nodes.push(node);
        } else if (scope.id !== undefined && (node.subgraph === undefined || this.isWithin(scope.id, node.subgraph))) {
            node.subgraph = scope.id;
        }
        scope.members.add(id);
        return node;
    }

    private edge(scope: Scope, s: Endpoint, t: Endpoint, attrs: AttrMap) {
        const op = this.graph.directed ? '->' : '--';
        const key = `${s.id}${op}${t.id}`;
        // In a strict graph an undirected a--b and b--a are the same edge.
        const canonical = this.graph.directed || s.id <= t.id ? key : `${t.id}${op}${s.id}`;
        if (this.graph.strict) {
            const existing = this.strictEdges.get(canonical);
            if (existing) {
                setAttrs(existing, attrs);
                return;
            }
        }
        const n = this.edgeCounts.get(key) ?? 0;
        this.edgeCounts.set(key, n + 1);
        const edge: DotEdge = { id: `${key}#${n}`, source: s.id, target: t.id, attrs: {} };
        if (s.port !== undefined) edge.sourcePort = s.port;
        if (t.port !== undefined) edge.targetPort = t.port;
        setAttrs(edge, scope.edgeDefaults);
        setAttrs(edge, attrs);
        this.graph.edges.push(edge);
        if (this.graph.strict) this.strictEdges.set(canonical, edge);
    }
}

export type DotParseResult = { ok: true; graph: DotGraph } | { ok: false; error: DotParseError };

/** Parse DOT text; throws `DotParseError` with line and column. */
export function parseDot(text: string): DotGraph {
    return new DotParser(text).parse();
}

/** Parse without throwing. */
export function tryParseDot(text: string): DotParseResult {
    try {
        return { ok: true, graph: parseDot(text) };
    } catch (e) {
        if (e instanceof DotParseError) return { ok: false, error: e };
        throw e;
    }
}
