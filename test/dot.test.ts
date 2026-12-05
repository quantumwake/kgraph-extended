import { describe, expect, it } from 'vitest';
import { DotParseError, parseDot, tryParseDot } from '../src/dot';
import type { DotGraph } from '../src/dot';

const node = (g: DotGraph, id: string) => g.nodes.find((n) => n.id === id);
const pairs = (g: DotGraph) => g.edges.map((e) => `${e.source}>${e.target}`);

function errorOf(text: string): DotParseError {
    try {
        parseDot(text);
    } catch (e) {
        if (e instanceof DotParseError) return e;
        throw e;
    }
    throw new Error('expected a parse error');
}

describe('parseDot: header and statements', () => {
    it('reads strict, digraph and the graph id', () => {
        const g = parseDot('strict digraph "My graph" { a }');
        expect(g).toMatchObject({ id: 'My graph', directed: true, strict: true });
        expect(parseDot('graph { }')).toMatchObject({ directed: false, strict: false, nodes: [], edges: [] });
        expect(parseDot('DiGraph G {}').id).toBe('G');
        expect(parseDot('\uFEFF\r\ndigraph{a->b}').edges).toHaveLength(1);
    });

    it('separates statements by newlines, whitespace or semicolons', () => {
        const g = parseDot('digraph { a; b c\n d ;; e }');
        expect(g.nodes.map((n) => n.id)).toEqual(['a', 'b', 'c', 'd', 'e']);
    });

    it('merges node attribute lists, multiple lists and separators', () => {
        const g = parseDot('digraph { a [label="x", shape=box][color=red; style=filled fontsize=12]\n a [label=y] }');
        expect(node(g, 'a')!.attrs).toEqual({ label: 'y', shape: 'box', color: 'red', style: 'filled', fontsize: '12' });
    });

    it('reads key = value and graph [..] as graph attributes', () => {
        const g = parseDot('digraph { rankdir = LR; graph [bgcolor="#fff", splines=ortho] compound=true }');
        expect(g.attrs).toEqual({ rankdir: 'LR', bgcolor: '#fff', splines: 'ortho', compound: 'true' });
        expect(g.nodes).toEqual([]);
    });
});

describe('parseDot: edges', () => {
    it('expands chains, sharing the attr list, with stable ids', () => {
        const g = parseDot('digraph { a -> b -> c [color=red]\n a -> b }');
        expect(g.edges).toEqual([
            { id: 'a->b#0', source: 'a', target: 'b', attrs: { color: 'red' } },
            { id: 'b->c#0', source: 'b', target: 'c', attrs: { color: 'red' } },
            { id: 'a->b#1', source: 'a', target: 'b', attrs: {} },
        ]);
    });

    it('declares nodes only named in edges', () => {
        const g = parseDot('digraph { x [shape=box]; y -> x -> z }');
        expect(g.nodes.map((n) => n.id)).toEqual(['x', 'y', 'z']);
    });

    it('uses -- in undirected graphs and rejects the wrong operator', () => {
        const g = parseDot('graph { a -- b -- c }');
        expect(g.edges.map((e) => e.id)).toEqual(['a--b#0', 'b--c#0']);
        const e1 = errorOf('graph {\n  a -> b\n}');
        expect([e1.line, e1.column]).toEqual([2, 5]);
        expect(errorOf('digraph { a -- b }').message).toMatch(/"--" in a directed graph/);
    });

    it('expands subgraph operands as a cross product', () => {
        const g = parseDot('digraph { {a b} -> c; d -> {e f}; subgraph s { g h } -> i -> { j } }');
        expect(pairs(g)).toEqual(['a>c', 'b>c', 'd>e', 'd>f', 'g>i', 'h>i', 'i>j']);
        expect(node(g, 'a')!.subgraph).toBe('%1');
        expect(node(g, 'g')!.subgraph).toBe('s');
        expect(node(g, 'c')!.subgraph).toBeUndefined();
    });

    it('keeps ports and attaches the edge to the node', () => {
        const g = parseDot('digraph { a:p1:ne -> b:s; c:"out" -> a }');
        expect(g.edges[0]).toMatchObject({ source: 'a', target: 'b', sourcePort: 'p1:ne', targetPort: 's' });
        expect(g.edges[1]).toMatchObject({ source: 'c', target: 'a', sourcePort: 'out' });
        expect(g.edges[1].targetPort).toBeUndefined();
        expect(g.nodes.map((n) => n.id)).toEqual(['a', 'b', 'c']);
    });

    it('merges duplicate edges in a strict graph', () => {
        const g = parseDot('strict graph { a -- b [color=red]; b -- a [style=dashed]; a -- c }');
        expect(g.edges).toHaveLength(2);
        expect(g.edges[0].attrs).toEqual({ color: 'red', style: 'dashed' });
        const d = parseDot('strict digraph { a -> b; b -> a; a -> b }');
        expect(pairs(d)).toEqual(['a>b', 'b>a']);
    });
});

describe('parseDot: subgraphs', () => {
    const text = `digraph {
        subgraph cluster_outer {
            label = "Outer"
            a
            subgraph cluster_inner { b; c }
            { rank = same; d }
        }
        subgraph plain { e }
        e2
    }`;

    it('tracks nesting, clusters and anonymous ids', () => {
        const g = parseDot(text);
        expect(g.subgraphs).toEqual([
            { id: 'cluster_outer', attrs: { label: 'Outer' }, cluster: true },
            { id: 'cluster_inner', parent: 'cluster_outer', attrs: {}, cluster: true },
            { id: '%1', parent: 'cluster_outer', attrs: { rank: 'same' }, cluster: false },
            { id: 'plain', attrs: {}, cluster: false },
        ]);
    });

    it('puts each node in its innermost subgraph', () => {
        const g = parseDot(text);
        expect(Object.fromEntries(g.nodes.map((n) => [n.id, n.subgraph]))).toEqual({
            a: 'cluster_outer', b: 'cluster_inner', c: 'cluster_inner', d: '%1', e: 'plain', e2: undefined,
        });
    });

    it('lets the first subgraph win, but moves a node deeper or out of the root', () => {
        const g = parseDot(`digraph {
            x; y
            subgraph cluster_a { y; z; subgraph cluster_b { z } }
            subgraph cluster_c { y }
            { rank = same; z }
        }`);
        expect(node(g, 'x')!.subgraph).toBeUndefined();
        expect(node(g, 'y')!.subgraph).toBe('cluster_a');
        expect(node(g, 'z')!.subgraph).toBe('cluster_b');
    });

    it('reopens a subgraph by name and honours cluster=true', () => {
        const g = parseDot('digraph { subgraph s { a } subgraph s { cluster = true; b } }');
        expect(g.subgraphs).toEqual([{ id: 's', attrs: { cluster: 'true' }, cluster: true }]);
        expect(g.nodes.map((n) => n.subgraph)).toEqual(['s', 's']);
    });
});

describe('parseDot: default attributes', () => {
    it('applies node and edge defaults only after they are set, scoped to the subgraph', () => {
        const g = parseDot(`digraph {
            early
            node [shape=box]; edge [color=gray]
            a -> b
            subgraph cluster_x {
                node [color=red]; edge [style=dashed]
                c -> d
                a -> c
            }
            e -> f
        }`);
        expect(node(g, 'early')!.attrs).toEqual({});
        expect(node(g, 'a')!.attrs).toEqual({ shape: 'box' });
        expect(node(g, 'c')!.attrs).toEqual({ shape: 'box', color: 'red' });
        expect(node(g, 'e')!.attrs).toEqual({ shape: 'box' });
        // `a` already existed: the subgraph's node defaults do not touch it.
        expect(node(g, 'a')!.attrs.color).toBeUndefined();
        const attrsOf = (s: string, t: string) => g.edges.find((x) => x.source === s && x.target === t)!.attrs;
        expect(attrsOf('a', 'b')).toEqual({ color: 'gray' });
        expect(attrsOf('c', 'd')).toEqual({ color: 'gray', style: 'dashed' });
        expect(attrsOf('a', 'c')).toEqual({ color: 'gray', style: 'dashed' });
        expect(attrsOf('e', 'f')).toEqual({ color: 'gray' });
    });

    it('lets explicit attributes override defaults', () => {
        const g = parseDot('digraph { node [shape=box, color=blue]; a [shape=circle]; edge [w=1]; a -> b [w=2] }');
        expect(node(g, 'a')!.attrs).toEqual({ shape: 'circle', color: 'blue' });
        expect(g.edges[0].attrs).toEqual({ w: '2' });
    });

    it('sets subgraph attributes with graph [..] inside the subgraph', () => {
        const g = parseDot('digraph { label=root; subgraph cluster_1 { graph [label="One", color=blue] a } }');
        expect(g.attrs).toEqual({ label: 'root' });
        expect(g.subgraphs[0].attrs).toEqual({ label: 'One', color: 'blue' });
    });
});

describe('parseDot: ids', () => {
    it('reads unicode identifiers and numerals', () => {
        const g = parseDot('digraph { ñandú -> 東京 -> _x9; -1.5 -> .5 -> 42 }');
        expect(g.nodes.map((n) => n.id)).toEqual(['ñandú', '東京', '_x9', '-1.5', '.5', '42']);
    });

    it('unescapes \\" in quoted strings and keeps other escapes', () => {
        const g = parseDot('digraph { "say \\"hi\\"" [label="line1\\nline2\\l", path="C:\\\\"] }');
        expect(g.nodes[0].id).toBe('say "hi"');
        expect(g.nodes[0].attrs).toEqual({ label: 'line1\\nline2\\l', path: 'C:\\\\' });
    });

    it('joins + concatenations and backslash-newline continuations', () => {
        const g = parseDot('digraph { "con" + "cat" + /* c */ "enated" [label="multi\\\nline"] }');
        expect(g.nodes[0].id).toBe('concatenated');
        expect(g.nodes[0].attrs.label).toBe('multiline');
    });

    it('keeps HTML strings raw, with nested brackets, and flags them', () => {
        const g = parseDot(`digraph {
            a [label=<<b>bold</b> &amp; <i>x &lt; y</i>>, tooltip="<b>not html</b>"]
            label=<<table><tr><td>t</td></tr></table>>
        }`);
        expect(g.nodes[0].attrs.label).toBe('<b>bold</b> &amp; <i>x &lt; y</i>');
        expect(g.nodes[0].htmlAttrs).toEqual(['label']);
        expect(g.nodes[0].attrs.tooltip).toBe('<b>not html</b>');
        expect(g.attrs.label).toBe('<table><tr><td>t</td></tr></table>');
        expect(g.htmlAttrs).toEqual(['label']);
    });

    it('treats quoted keywords as ids and keywords case-insensitively', () => {
        const g = parseDot('DIGRAPH { "node" -> "edge"; NODE [shape=box]; x }');
        expect(g.nodes.map((n) => [n.id, n.attrs.shape])).toEqual([['node', undefined], ['edge', undefined], ['x', 'box']]);
    });
});

describe('parseDot: comments', () => {
    it('skips //, /* */ and # lines but not # inside strings', () => {
        const g = parseDot(`# generated by a tool
digraph {
    // a line comment
    a -> b /* inline */ -> c
    /* multi
       line -> ignored */
    "#d" [color="#ff0000"]
    # an indented hash line is a comment too
}`);
        expect(g.nodes.map((n) => n.id)).toEqual(['a', 'b', 'c', '#d']);
        expect(g.nodes[3].attrs.color).toBe('#ff0000');
    });

    it('rejects # that does not start a line', () => {
        const e = errorOf('digraph { a # nope\n}');
        expect(e.message).toMatch(/Unexpected character "#"/);
        expect([e.line, e.column]).toEqual([1, 13]);
    });
});

describe('parseDot: errors', () => {
    it('reports line and column', () => {
        const cases: Array<[string, RegExp, number, number]> = [
            ['digraph {\n  a [label="x]\n}', /Unterminated string/, 2, 12],
            ['digraph {\n  a -> b', /Expected "}", found end of input/, 2, 9],
            ['flowchart LR', /Expected "graph" or "digraph"/, 1, 1],
            ['digraph { a [label] }', /Expected "=", found "\]"/, 1, 19],
            ['digraph {\n  node -> b }', /Expected "\[" after "node"/, 2, 8],
            ['digraph { a -> subgraph }', /Expected "\{"/, 1, 25],
            ['digraph { a } b', /Unexpected "b" after the graph/, 1, 15],
            ['digraph { /* open', /Unterminated comment/, 1, 11],
            ['digraph { a [label=<x] }', /Unterminated HTML string/, 1, 20],
            ['digraph { "a" + b }', /quoted string after "\+"/, 1, 17],
            ['digraph { a -> @ }', /Unexpected character "@"/, 1, 16],
            ['digraph { a [label=strict] }', /"strict" is a keyword/, 1, 20],
        ];
        for (const [text, message, line, column] of cases) {
            const e = errorOf(text);
            expect(e.message, text).toMatch(message);
            expect([e.line, e.column], text).toEqual([line, column]);
        }
    });

    it('tryParseDot returns the graph or the error', () => {
        const ok = tryParseDot('digraph { a }');
        expect(ok.ok && ok.graph.nodes).toHaveLength(1);
        const bad = tryParseDot('digraph {');
        expect(bad.ok).toBe(false);
        if (!bad.ok) {
            expect(bad.error).toBeInstanceOf(DotParseError);
            expect(bad.error.line).toBe(1);
        }
    });
});
