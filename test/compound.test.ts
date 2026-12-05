import { describe, expect, it } from 'vitest';
import type { KGraphEdge, KGraphNode } from '@quantumwake/kgraph';
import { collapseGraph, MERGED_EDGE_PREFIX } from '../src/compound/collapse';
import { fitGroups } from '../src/compound/fitGroups';

const node = (id: string, parentId?: string, x = 0, y = 0, size = 0): KGraphNode =>
    ({ id, type: 't', position: { x, y }, data: {}, parentId, ...(size ? { width: size, height: size } : {}) });
const edge = (source: string, target: string): KGraphEdge => ({ id: `${source}->${target}`, source, target });

describe('collapseGraph', () => {
    // vpc { subnet, nat { eip } }  ·  app → subnet, app → eip, subnet → nat, db (outside)
    const nodes = [node('vpc'), node('subnet', 'vpc'), node('nat', 'vpc'), node('eip', 'nat'), node('app'), node('db')];
    const edges = [edge('app', 'subnet'), edge('app', 'eip'), edge('subnet', 'nat'), edge('app', 'db')];

    it('annotates groups and changes nothing else when nothing is folded', () => {
        const v = collapseGraph(nodes, edges, []);
        expect(v.edges).toBe(edges);
        expect(v.nodes.find((n) => n.id === 'vpc')!.data).toMatchObject({ collapsed: false, descendantCount: 3 });
        expect(v.nodes.find((n) => n.id === 'nat')!.data).toMatchObject({ collapsed: false, descendantCount: 1 });
        expect(v.nodes.every((n) => !n.hidden)).toBe(true);
    });

    it('hides members and merges their edges onto the folded group', () => {
        const v = collapseGraph(nodes, edges, ['vpc']);
        expect(v.nodes.filter((n) => n.hidden).map((n) => n.id).sort()).toEqual(['eip', 'nat', 'subnet']);
        const merged = v.edges.find((e) => e.id === `${MERGED_EDGE_PREFIX}app->vpc`)!;
        expect(merged).toMatchObject({ source: 'app', target: 'vpc', anchor: 'floating' });
        expect(merged.data).toMatchObject({ count: 2, members: ['app->subnet', 'app->eip'] });
        // subnet → nat is inside the fold; app → db untouched.
        expect(v.edges.map((e) => e.id).sort()).toEqual(['app->db', `${MERGED_EDGE_PREFIX}app->vpc`]);
    });

    it('uses the outermost folded ancestor', () => {
        const v = collapseGraph(nodes, edges, ['nat', 'vpc']);
        expect(v.edges.some((e) => e.target === 'nat')).toBe(false);
        const inner = collapseGraph(nodes, edges, ['nat']);
        expect(inner.edges.map((e) => `${e.source}>${e.target}`).sort()).toEqual(['app>db', 'app>nat', 'app>subnet', 'subnet>nat']);
    });
});

describe('fitGroups', () => {
    it('wraps a group around its members, deepest first', () => {
        const nodes = [
            node('outer'), node('inner', 'outer'),
            node('a', 'inner', 100, 100, 40), node('b', 'inner', 200, 160, 40), node('c', 'outer', 400, 100, 40),
        ];
        const out = fitGroups(nodes, { padding: 10, header: 20 });
        const inner = out.find((n) => n.id === 'inner')!;
        expect(inner.position).toEqual({ x: 90, y: 70 });
        expect([inner.width, inner.height]).toEqual([160, 140]);
        const outer = out.find((n) => n.id === 'outer')!;
        expect(outer.position).toEqual({ x: 80, y: 40 });
        expect([outer.width, outer.height]).toEqual([370, 180]);
    });

    it('puts a folded group at its frame corner and keeps its own size', () => {
        const nodes = [
            { ...node('g'), width: 150, height: 32, data: { collapsed: true } },
            { ...node('a', 'g', 100, 100, 40), hidden: true },
        ];
        const g = fitGroups(nodes, { padding: 10, header: 20 }).find((n) => n.id === 'g')!;
        expect(g.position).toEqual({ x: 90, y: 70 });
        expect([g.width, g.height]).toEqual([150, 32]);
    });

    it('leaves groups with unmeasured members alone', () => {
        const nodes = [node('g', undefined, 5, 5), node('a', 'g', 100, 100)];
        expect(fitGroups(nodes).find((n) => n.id === 'g')!.position).toEqual({ x: 5, y: 5 });
    });
});
