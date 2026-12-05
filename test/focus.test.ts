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
