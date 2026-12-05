import { describe, expect, it } from 'vitest';
import {
    adjacency,
    ancestors,
    connectedComponents,
    degree,
    descendants,
    lineage,
    neighbors,
    shortestPath,
    stronglyConnected,
    topologicalLevels,
    topologicalOrder,
} from '../src/graph';
import type { GraphEdge } from '../src/graph';

/** `'a>b c>d'` → edges `a-b`, `c-d`. */
const E = (spec: string): GraphEdge[] =>
    spec.split(/\s+/).filter(Boolean).map((p) => {
        const [source, target] = p.split('>');
        return { id: `${source}-${target}`, source, target };
    });

const sorted = (s: Iterable<string>) => [...s].sort();

const diamond = E('a>b a>c b>d c>d');

describe('adjacency / neighbours', () => {
    it('lists out and in neighbours without duplicates', () => {
        const adj = adjacency([...diamond, ...E('a>b')]);
        expect(adj.out.get('a')).toEqual(['b', 'c']);
        expect(adj.in.get('d')).toEqual(['b', 'c']);
        expect(adj.out.get('d')).toBeUndefined();
    });

    it('neighbours span both directions and skip self-loops', () => {
        expect(sorted(neighbors('b', [...diamond, ...E('b>b')]))).toEqual(['a', 'd']);
    });

    it('degree counts in, out and both (self-loop twice)', () => {
        const edges = [...diamond, ...E('d>d')];
        expect(degree('d', edges, 'in')).toBe(3);
        expect(degree('d', edges, 'out')).toBe(1);
        expect(degree('d', edges)).toBe(4);
        expect(degree('a', edges)).toBe(2);
    });
});

describe('ancestors / descendants', () => {
    it('walks the diamond transitively', () => {
        expect(sorted(ancestors('d', diamond))).toEqual(['a', 'b', 'c']);
        expect(sorted(descendants('a', diamond))).toEqual(['b', 'c', 'd']);
        expect(ancestors('a', diamond).size).toBe(0);
    });

    it('respects a depth limit', () => {
        const chain = E('a>b b>c c>d');
        expect(sorted(descendants('a', chain, { depth: 2 }))).toEqual(['b', 'c']);
        expect(sorted(ancestors('d', chain, { depth: 1 }))).toEqual(['c']);
    });

    it('terminates on cycles and excludes the start', () => {
        const cyc = E('a>b b>c c>a');
        expect(sorted(descendants('a', cyc))).toEqual(['b', 'c']);
        expect(sorted(ancestors('a', cyc))).toEqual(['b', 'c']);
    });
});

describe('lineage', () => {
    it('collects the edges on paths through the node only', () => {
        const edges = [...diamond, ...E('d>e x>c')];
        const l = lineage('b', edges);
        expect(sorted(l.upstream)).toEqual(['a']);
        expect(sorted(l.downstream)).toEqual(['d', 'e']);
        expect(sorted(l.edges)).toEqual(['a-b', 'b-d', 'd-e']);
    });

    it('includes cycles running through the node', () => {
        const l = lineage('a', E('a>b b>a b>c'));
        expect(sorted(l.edges)).toEqual(['a-b', 'b-a', 'b-c']);
    });
});

describe('shortestPath', () => {
    it('finds the fewest hops, directed by default', () => {
        const edges = [...E('a>b b>c c>d'), ...E('a>d')];
        expect(shortestPath('a', 'd', edges)).toEqual({ nodes: ['a', 'd'], edges: ['a-d'] });
        expect(shortestPath('b', 'd', edges)).toEqual({ nodes: ['b', 'c', 'd'], edges: ['b-c', 'c-d'] });
        expect(shortestPath('d', 'a', edges)).toBeNull();
    });

    it('can ignore direction, and handles from === to', () => {
        expect(shortestPath('d', 'a', diamond, { directed: false })?.nodes).toEqual(['d', 'b', 'a']);
        expect(shortestPath('z', 'z', [])).toEqual({ nodes: ['z'], edges: [] });
        expect(shortestPath('a', 'z', diamond, { directed: false })).toBeNull();
    });
});

describe('stronglyConnected', () => {
    it('finds cycles, in topological order', () => {
        const edges = E('a>b b>c c>a c>d d>e e>d x>a');
        expect(stronglyConnected(['a', 'b', 'c', 'd', 'e', 'x'], edges)).toEqual([['x'], ['a', 'b', 'c'], ['d', 'e']]);
    });

    it('keeps singletons and ignores unknown nodes', () => {
        expect(stronglyConnected(['a', 'b'], E('a>b b>zz zz>a'))).toEqual([['a'], ['b']]);
    });

    it('is iterative: a 50k chain does not overflow', () => {
        const n = 50000;
        const ids = Array.from({ length: n }, (_, i) => `n${i}`);
        const edges = ids.slice(1).map((id, i) => ({ id: `e${i}`, source: ids[i], target: id }));
        edges.push({ id: 'back', source: ids[n - 1], target: ids[0] });
        const sccs = stronglyConnected(ids, edges);
        expect(sccs).toHaveLength(1);
        expect(sccs[0]).toHaveLength(n);
    });
});

describe('topologicalLevels', () => {
    it('levels a diamond', () => {
        expect(topologicalLevels(['a', 'b', 'c', 'd'], diamond)).toEqual([['a'], ['b', 'c'], ['d']]);
    });

    it('uses the longest path, so every predecessor is in a lower level', () => {
        const edges = E('a>b b>c a>c');
        expect(topologicalLevels(['c', 'b', 'a'], edges)).toEqual([['a'], ['b'], ['c']]);
    });

    it('condenses cycles into one level', () => {
        const edges = E('x>a a>b b>c c>a c>d d>d');
        const levels = topologicalLevels(['x', 'a', 'b', 'c', 'd', 'lone'], edges);
        expect(levels).toEqual([['x', 'lone'], ['a', 'b', 'c'], ['d']]);
        expect(topologicalOrder(['x', 'a', 'b', 'c', 'd', 'lone'], edges)).toEqual(['x', 'lone', 'a', 'b', 'c', 'd']);
    });

    it('accepts node objects and ignores edges to missing nodes', () => {
        expect(topologicalLevels([{ id: 'a' }, { id: 'b' }], E('a>b q>a'))).toEqual([['a'], ['b']]);
    });
});

describe('connectedComponents', () => {
    it('groups ignoring direction, ordered by first node', () => {
        const comps = connectedComponents(['p', 'a', 'b', 'c', 'd', 'q'], E('b>a c>d d>c q>p'));
        expect(comps).toEqual([['p', 'q'], ['a', 'b'], ['c', 'd']]);
    });
});

describe('transitiveReduction', () => {
    const e = (source: string, target: string) => ({ id: `${source}>${target}`, source, target });
    it('drops implied edges and keeps direct structure', async () => {
        const { transitiveReduction } = await import('../src/graph/algorithms');
        const out = transitiveReduction([e('a', 'b'), e('b', 'c'), e('a', 'c'), e('a', 'd'), e('a', 'b')]).map((x) => x.id);
        expect(out).toEqual(['a>b', 'b>c', 'a>d']);
    });
    it('preserves reachability through cycles', async () => {
        const { transitiveReduction, descendants } = await import('../src/graph/algorithms');
        const edges = [e('a', 'b'), e('b', 'a'), e('a', 'c'), e('b', 'c')];
        const kept = transitiveReduction(edges);
        for (const n of ['a', 'b']) expect([...descendants(n, kept)].sort()).toEqual([...descendants(n, edges)].sort());
        expect(kept.length).toBe(3);
    });
});
