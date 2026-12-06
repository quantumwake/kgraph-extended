import { describe, expect, it } from 'vitest';
import type { KGraphEdge, KGraphNode } from '@quantumwake/kgraph';
import { focusGraph } from '../src/focus/focus';
import { playbackGraph } from '../src/animation/usePlayback';

const node = (id: string): KGraphNode => ({ id, type: 't', position: { x: 0, y: 0 }, data: {} });
const edge = (source: string, target: string): KGraphEdge => ({ id: `${source}->${target}`, source, target });

// a → b → c → d,  x → c,  b → y
const nodes = ['a', 'b', 'c', 'd', 'x', 'y', 'z'].map(node);
const edges = [edge('a', 'b'), edge('b', 'c'), edge('c', 'd'), edge('x', 'c'), edge('b', 'y')];
const roleOf = (v: { nodes: KGraphNode[] }, id: string) => v.nodes.find((n) => n.id === id)!.data.focus;
const opacityOf = (v: { nodes: KGraphNode[] }, id: string) => v.nodes.find((n) => n.id === id)!.style?.opacity;

describe('focusGraph', () => {
    it('marks lineage roles and fades the rest', () => {
        const v = focusGraph(nodes, edges, 'c', { dim: 0.1 });
        expect(['a', 'b', 'x'].map((id) => roleOf(v, id))).toEqual(['upstream', 'upstream', 'upstream']);
        expect(roleOf(v, 'd')).toBe('downstream');
        expect(roleOf(v, 'c')).toBe('self');
        expect(roleOf(v, 'y')).toBeUndefined();
        expect(opacityOf(v, 'y')).toBe(0.1);
        expect(opacityOf(v, 'c')).toBeUndefined();
        const e = (id: string) => v.edges.find((x) => x.id === id)!;
        expect(e('a->b').data!.focus).toBe('upstream');
        expect(e('c->d').data!.focus).toBe('downstream');
        expect(e('c->d').animated).toBe(true);
        expect(e('b->y').style!.opacity).toBe(0.1);
    });

    it('limits to one direction or one hop', () => {
        const up = focusGraph(nodes, edges, 'c', { mode: 'upstream' });
        expect(roleOf(up, 'd')).toBeUndefined();
        const near = focusGraph(nodes, edges, 'c', { mode: 'neighbors' });
        expect(['b', 'd', 'x'].map((id) => roleOf(near, id))).toEqual(['neighbor', 'neighbor', 'neighbor']);
        expect(roleOf(near, 'a')).toBeUndefined();
    });

    it('keeps nodes it is told to keep, and un-focuses cleanly', () => {
        const v = focusGraph(nodes, edges, 'c', { keep: (n) => n.id === 'z' });
        expect(opacityOf(v, 'z')).toBeUndefined();
        const none = focusGraph(nodes, edges, null);
        expect(none.edges).toBe(edges);
        expect(none.nodes.every((n) => n.style?.transition && n.style.opacity === undefined)).toBe(true);
    });
});

describe('focusGraph, compound', () => {
    // root → g (group: p → r), p → out;  other group h holds q
    const at = (id: string, parentId?: string): KGraphNode => ({ ...node(id), parentId });
    const cNodes = [at('root'), at('g'), at('p', 'g'), at('r', 'g'), at('out'), at('h'), at('q', 'h')];
    const cEdges = [edge('root', 'g'), edge('p', 'r'), edge('p', 'out')];

    it('focuses a group with everything inside it', () => {
        const v = focusGraph(cNodes, cEdges, 'g', { compound: true, dim: 0.1 });
        expect(['g', 'p', 'r'].map((id) => roleOf(v, id))).toEqual(['self', 'self', 'self']);
        expect(roleOf(v, 'root')).toBe('upstream');
        expect(roleOf(v, 'out')).toBe('downstream');
        expect(roleOf(v, 'q')).toBeUndefined();
        expect(opacityOf(v, 'h')).toBe(0.1);
        expect(v.edges.find((e) => e.id === 'p->r')!.data!.focus).toBe('self');
    });

    it('keeps the group around a focused member lit, and traces what the group depends on', () => {
        const v = focusGraph(cNodes, cEdges, 'r', { compound: true, dim: 0.1 });
        expect(roleOf(v, 'g')).toBeUndefined();
        expect(opacityOf(v, 'g')).toBeUndefined();
        expect(roleOf(v, 'p')).toBe('upstream');
        expect(roleOf(v, 'root')).toBe('upstream');
        expect(v.edges.find((e) => e.id === 'root->g')!.data!.focus).toBe('upstream');
        expect(opacityOf(v, 'h')).toBe(0.1);
        const down = focusGraph(cNodes, cEdges, 'r', { compound: true, mode: 'downstream' });
        expect(roleOf(down, 'root')).toBeUndefined();
    });

    it('without compound, a group is a node like any other', () => {
        const v = focusGraph(cNodes, cEdges, 'g', { dim: 0.1 });
        expect(roleOf(v, 'p')).toBeUndefined();
        expect(opacityOf(v, 'p')).toBe(0.1);
    });

    it('writes a colour per role when given', () => {
        const v = focusGraph(nodes, edges, 'c', { colors: { upstream: '#123456', self: '#abcdef' } });
        expect(v.nodes.find((n) => n.id === 'a')!.data.focusColor).toBe('#123456');
        expect(v.nodes.find((n) => n.id === 'c')!.data.focusColor).toBe('#abcdef');
        expect(v.nodes.find((n) => n.id === 'd')!.data.focusColor).toBeUndefined();
        expect(v.edges.find((e) => e.id === 'a->b')!.data!.focusColor).toBe('#123456');
        expect(v.nodes.find((n) => n.id === 'y')!.data.focusColor).toBeUndefined();
    });
});

describe('playbackGraph', () => {
    const stages = [['a', 'x'], ['b'], ['c', 'y'], ['d']];
    const statusOf = (step: number) => (id: string) => {
        const i = stages.findIndex((s) => s.includes(id));
        return i < 0 || step < 0 ? undefined : i < step ? 'done' as const : i === step ? 'active' as const : 'pending' as const;
    };

    it('is a no-op before the start', () => {
        const v = playbackGraph(nodes, edges, { step: -1, statusOf: statusOf(-1) });
        expect(v.nodes).toBe(nodes);
    });

    it('marks statuses and animates edges into the active stage', () => {
        const v = playbackGraph(nodes, edges, { step: 2, statusOf: statusOf(2) });
        expect(v.nodes.find((n) => n.id === 'a')!.data.status).toBe('done');
        expect(v.nodes.find((n) => n.id === 'c')!.data.status).toBe('active');
        expect(v.nodes.find((n) => n.id === 'd')!.data.status).toBe('pending');
        expect(v.edges.find((e) => e.id === 'b->c')!.data!.animation).toBe('comet');
        expect(v.edges.find((e) => e.id === 'a->b')!.data!.animation).toBe('none');
    });
});
