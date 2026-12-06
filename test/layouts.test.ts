import { describe, expect, it } from 'vitest';
import type { GraphLayout, LayoutEdge, LayoutFunction, LayoutNode } from '@quantumwake/kgraph';
import {
    ForceSimulation,
    circleLayout,
    concentricLayout,
    forceLayout,
    gridLayout,
    radialLayout,
    treeLayout,
} from '../src/layouts';
import { mulberry32 } from '../src/layouts/shared';

// ============================================================================
// Fixtures
// ============================================================================

const node = (id: string, i = 0): LayoutNode => ({ id, width: 90 + (i % 3) * 40, height: 36 + (i % 2) * 24 });
const edge = (source: string, target: string, id = `${source}-${target}`): LayoutEdge => ({ id, source, target });

interface Graph {
    nodes: LayoutNode[];
    edges: LayoutEdge[];
}

/** n0 → n1, n2; n1 → n3, n4; n2 → n5, n6. */
function binaryTree(): Graph {
    const nodes = Array.from({ length: 7 }, (_, i) => node(`n${i}`, i));
    const edges = nodes.slice(1).map((n, i) => edge(`n${Math.floor(i / 2)}`, n.id));
    return { nodes, edges };
}

/** 30 nodes, ~45 seeded random edges, plus a self-loop, a duplicate and a dangling edge. */
function randomGraph(seed = 7, n = 30, m = 45): Graph {
    const rand = mulberry32(seed);
    const nodes = Array.from({ length: n }, (_, i) => node(`r${i}`, i));
    const edges: LayoutEdge[] = [];
    for (let k = 0; k < m; k++) {
        const s = Math.floor(rand() * n);
        const t = Math.floor(rand() * n);
        edges.push(edge(`r${s}`, `r${t}`, `e${k}`));
    }
    edges.push(edge('r3', 'r3', 'self'), edge('r1', 'r2', 'dup1'), edge('r1', 'r2', 'dup2'), edge('r1', 'ghost', 'dangling'));
    return { nodes, edges };
}

/** A random tree (each node's parent is an earlier node): stresses the tidy-tree contours. */
function randomTree(seed = 3, n = 40): Graph {
    const rand = mulberry32(seed);
    const nodes = Array.from({ length: n }, (_, i) => node(`t${i}`, i));
    const edges = nodes.slice(1).map((v, i) => edge(`t${Math.floor(rand() * (i + 1))}`, v.id));
    return { nodes, edges };
}

function star(leaves = 12): Graph {
    const nodes = [node('hub', 1), ...Array.from({ length: leaves }, (_, i) => node(`s${i}`, i))];
    return { nodes, edges: nodes.slice(1).map((v) => edge('hub', v.id)) };
}

/** Two small trees, a 3-cycle, two isolated nodes and an edge to nowhere. */
function disconnected(): Graph {
    const nodes = ['a', 'b', 'c', 'd', 'e', 'f', 'x', 'y', 'z', 'lone1', 'lone2'].map(node);
    const edges = [
        edge('a', 'b'), edge('a', 'c'),
        edge('d', 'e'), edge('e', 'f'),
        edge('x', 'y'), edge('y', 'z'), edge('z', 'x'),
        edge('lone1', 'missing'),
    ];
    return { nodes, edges };
}

const graphs: Record<string, () => Graph> = { binaryTree, randomGraph, randomTree, star, disconnected };

// ============================================================================
// Checks
// ============================================================================

const EPS = 1e-6;

function rects(nodes: LayoutNode[], layout: GraphLayout) {
    return nodes.map((n) => ({ ...n, x: layout.positions[n.id].x, y: layout.positions[n.id].y }));
}

const centre = (layout: GraphLayout, n: LayoutNode) => ({
    x: layout.positions[n.id].x + n.width / 2,
    y: layout.positions[n.id].y + n.height / 2,
});

function expectValid(g: Graph, layout: GraphLayout, origin = { x: 0, y: 0 }) {
    expect(Object.keys(layout.positions).sort()).toEqual(g.nodes.map((n) => n.id).sort());
    const rs = rects(g.nodes, layout);
    for (const r of rs) {
        expect(Number.isFinite(r.x) && Number.isFinite(r.y)).toBe(true);
    }
    for (let i = 0; i < rs.length; i++) {
        for (let j = i + 1; j < rs.length; j++) {
            const a = rs[i], b = rs[j];
            const overlap = a.x < b.x + b.width - EPS && b.x < a.x + a.width - EPS
                && a.y < b.y + b.height - EPS && b.y < a.y + a.height - EPS;
            if (overlap) throw new Error(`${a.id} overlaps ${b.id}`);
        }
    }
    const x0 = Math.min(...rs.map((r) => r.x));
    const y0 = Math.min(...rs.map((r) => r.y));
    const x1 = Math.max(...rs.map((r) => r.x + r.width));
    const y1 = Math.max(...rs.map((r) => r.y + r.height));
    expect(x0).toBeCloseTo(origin.x, 6);
    expect(y0).toBeCloseTo(origin.y, 6);
    expect(layout.width).toBeCloseTo(x1 - x0, 6);
    expect(layout.height).toBeCloseTo(y1 - y0, 6);
}

const layouts: Record<string, LayoutFunction<any>> = {
    forceLayout,
    radialLayout,
    treeLayout,
    circleLayout,
    concentricLayout,
    gridLayout,
};

// ============================================================================
// Every layout
// ============================================================================

describe.each(Object.entries(layouts))('%s', (_name, layout) => {
    it('returns an empty layout for no nodes', () => {
        expect(layout([], [], {})).toEqual({ positions: {}, waypoints: {}, width: 0, height: 0 });
    });

    it('puts a single node at the origin', () => {
        const n = node('solo', 2);
        const out = layout([n], [edge('solo', 'solo')], { origin: { x: 10, y: 20 } });
        expect(out.positions.solo).toEqual({ x: 10, y: 20 });
        expect(out.width).toBeCloseTo(n.width, 9);
        expect(out.height).toBeCloseTo(n.height, 9);
    });

    it.each(Object.entries(graphs))('lays out %s without overlaps, framed at the origin', (_g, make) => {
        const g = make();
        const origin = { x: 50, y: -20 };
        expectValid(g, layout(g.nodes, g.edges, { origin }), origin);
    });

    it('is deterministic', () => {
        const g = randomGraph();
        expect(layout(g.nodes, g.edges, {})).toEqual(layout(g.nodes, g.edges, {}));
    });

    it('ignores duplicate node ids and parentId', () => {
        const g = binaryTree();
        const out = layout([...g.nodes, { ...g.nodes[0] }, { id: 'kid', width: 10, height: 10, parentId: 'n0' }], g.edges, {});
        expect(Object.keys(out.positions)).toHaveLength(8);
    });
});

// ============================================================================
// Layout-specific properties
// ============================================================================

describe('treeLayout', () => {
    const directions = ['TB', 'BT', 'LR', 'RL'] as const;

    it.each(directions)('centres parents over their children and flows %s', (direction) => {
        for (const g of [binaryTree(), randomTree()]) {
            const out = treeLayout(g.nodes, g.edges, { direction });
            expectValid(g, out);
            const byId = new Map(g.nodes.map((n) => [n.id, n]));
            const kids = new Map<string, string[]>();
            for (const e of g.edges) kids.set(e.source, [...(kids.get(e.source) ?? []), e.target]);
            const vertical = direction === 'TB' || direction === 'BT';
            const sign = direction === 'TB' || direction === 'LR' ? 1 : -1;
            for (const [p, ks] of kids) {
                const pc = centre(out, byId.get(p)!);
                const cs = ks.map((k) => centre(out, byId.get(k)!));
                const across = (c: { x: number; y: number }) => (vertical ? c.x : c.y);
                const along = (c: { x: number; y: number }) => (vertical ? c.y : c.x);
                const lo = Math.min(...cs.map(across));
                const hi = Math.max(...cs.map(across));
                expect(across(pc)).toBeCloseTo((lo + hi) / 2, 6);
                for (const c of cs) expect(sign * (along(c) - along(pc))).toBeGreaterThan(0);
            }
        }
    });

    it('keeps siblings in input order and layers aligned', () => {
        const g = binaryTree();
        const out = treeLayout(g.nodes, g.edges, { nodeGap: 10, layerGap: 50 });
        const c = (id: string) => centre(out, g.nodes.find((n) => n.id === id)!);
        expect(c('n1').x).toBeLessThan(c('n2').x);
        expect(c('n3').y).toBeCloseTo(c('n6').y, 9);
        // Layer 1 thickness = max height among n1, n2 (60): layer 2 starts 60 + 50 below it.
        expect(out.positions.n3.y - out.positions.n0.y).toBeGreaterThan(out.positions.n1.y - out.positions.n0.y);
    });

    it('builds a spanning forest from the given roots, and from cycles', () => {
        const nodes = ['a', 'b', 'c', 'd'].map(node);
        const out = treeLayout(nodes, [edge('a', 'b'), edge('b', 'c'), edge('c', 'a'), edge('c', 'd')], { root: 'b' });
        const y = (id: string) => centre(out, nodes.find((n) => n.id === id)!).y;
        expect(y('b')).toBeLessThan(y('c'));
        expect(y('c')).toBeLessThan(y('a'));
        expect(y('a')).toBeCloseTo(y('d'), 9);
        // A pure cycle with no root still lays out.
        expectValid({ nodes: nodes.slice(0, 3), edges: [edge('a', 'b'), edge('b', 'c'), edge('c', 'a')] },
            treeLayout(nodes.slice(0, 3), [edge('a', 'b'), edge('b', 'c'), edge('c', 'a')], {}));
    });
});

describe('radialLayout', () => {
    it('puts the root at the centre and depth d on ring d', () => {
        const g = randomTree(11, 30);
        const out = radialLayout(g.nodes, g.edges, { root: 't0' });
        const depth = new Map([['t0', 0]]);
        for (const e of g.edges) depth.set(e.target, depth.get(e.source)! + 1);
        const root = centre(out, g.nodes[0]);
        const rings = new Map<number, number[]>();
        for (const n of g.nodes) {
            const c = centre(out, n);
            const d = depth.get(n.id)!;
            rings.set(d, [...(rings.get(d) ?? []), Math.hypot(c.x - root.x, c.y - root.y)]);
        }
        expect(rings.get(0)).toEqual([0]);
        let prev = 0;
        for (let d = 1; d < rings.size; d++) {
            const rs = rings.get(d)!;
            for (const r of rs) expect(r).toBeCloseTo(rs[0], 6);
            expect(rs[0]).toBeGreaterThan(prev);
            prev = rs[0];
        }
    });

    it('defaults the root to the busiest source and honours a partial sweep', () => {
        const g = star(8);
        const out = radialLayout(g.nodes, g.edges, { sweep: 180, startAngle: 0 });
        const hub = centre(out, g.nodes[0]);
        for (const n of g.nodes.slice(1)) expect(centre(out, n).y).toBeGreaterThan(hub.y - 1e-6);
        expectValid(g, out);
    });
});

describe('circleLayout', () => {
    it('puts every node on one circle, neighbours adjacent', () => {
        const nodes = ['a', 'b', 'c', 'd', 'e', 'f'].map(node);
        // A path given out of order: DFS order follows it.
        const edges = [edge('a', 'd'), edge('d', 'b'), edge('b', 'f'), edge('f', 'c'), edge('c', 'e')];
        const out = circleLayout(nodes, edges, {});
        const cs = nodes.map((n) => centre(out, n));
        const mx = cs.reduce((s, c) => s + c.x, 0) / cs.length;
        const my = cs.reduce((s, c) => s + c.y, 0) / cs.length;
        const angle = (id: string) => {
            const c = centre(out, nodes.find((n) => n.id === id)!);
            return Math.atan2(c.y - my, c.x - mx);
        };
        const order = [...nodes].sort((p, q) => angle(p.id) - angle(q.id)).map((n) => n.id);
        const ring = order.join('') + order.join('');
        expect(ring.includes('adbfce') || ring.includes('ecfbda')).toBe(true);
    });

    it('honours sort and a minimum radius', () => {
        const nodes = ['c', 'a', 'b'].map((id) => ({ id, width: 20, height: 20 }));
        const out = circleLayout(nodes, [], { radius: 500, sort: (p, q) => p.id.localeCompare(q.id) });
        expect(out.width).toBeGreaterThan(800);
        // a first, at the top.
        expect(out.positions.a.y).toBeCloseTo(0, 6);
    });
});

describe('concentricLayout', () => {
    it('puts the highest metric at the centre', () => {
        const g = star(10);
        const out = concentricLayout(g.nodes, g.edges, {});
        const hub = centre(out, g.nodes[0]);
        const radii = g.nodes.slice(1).map((n) => {
            const c = centre(out, n);
            return Math.hypot(c.x - hub.x, c.y - hub.y);
        });
        for (const r of radii) expect(r).toBeCloseTo(radii[0], 6);
        expect(radii[0]).toBeGreaterThan(0);
    });

    it('rings by a custom metric and level width', () => {
        const nodes = Array.from({ length: 9 }, (_, i) => ({ id: `m${i}`, width: 40, height: 40 }));
        const out = concentricLayout(nodes, [], { metric: (id) => Number(id.slice(1)), levelWidth: 3 });
        const cs = nodes.map((n) => centre(out, n));
        // Rings: {8,7,6}, {5,4,3}, {2,1,0}; the first ring has 3 nodes so nothing sits at the centre.
        const mid = { x: cs.reduce((s, c) => s + c.x, 0) / 9, y: cs.reduce((s, c) => s + c.y, 0) / 9 };
        const r = (i: number) => Math.hypot(cs[i].x - mid.x, cs[i].y - mid.y);
        expect(r(8)).toBeCloseTo(r(6), 6);
        expect(r(5)).toBeGreaterThan(r(8));
        expect(r(0)).toBeGreaterThan(r(5));
    });
});

describe('gridLayout', () => {
    it('fills rows in order with per-column widths and per-row heights', () => {
        const nodes = [
            { id: 'a', width: 100, height: 20 }, { id: 'b', width: 50, height: 60 },
            { id: 'c', width: 30, height: 10 }, { id: 'd', width: 80, height: 10 },
        ];
        const out = gridLayout(nodes, [], { cellGap: 10 });
        expect(out.width).toBe(100 + 10 + 80);
        expect(out.height).toBe(60 + 10 + 10);
        expect(out.positions.a).toEqual({ x: 0, y: 20 });
        expect(out.positions.d).toEqual({ x: 110, y: 70 });
        expect(gridLayout(nodes, [], { columns: 4 }).height).toBe(60);
    });

    it('picks the column count that fits an aspect ratio', () => {
        // 60 wide, short nodes: a square count (8 columns) is far too wide for a 16:10 screen.
        const chips = Array.from({ length: 60 }, (_, i) => ({ id: `g${i}`, width: 240, height: 80 }));
        const wide = gridLayout(chips, [], { aspect: 1.6, cellGap: 20 });
        expect(wide.width / wide.height).toBeGreaterThan(1.2);
        expect(wide.width / wide.height).toBeLessThan(2.1);
        const square = gridLayout(chips, [], { cellGap: 20 });
        expect(square.width / square.height).toBeGreaterThan(2.5);
        // columns wins over aspect
        expect(gridLayout(chips, [], { aspect: 1.6, columns: 60 }).height).toBe(80);
        // a tall target gives one column
        expect(gridLayout(chips.slice(0, 3), [], { aspect: 0.01 }).width).toBe(240);
    });
});

// ============================================================================
// Simulation
// ============================================================================

describe('ForceSimulation', () => {
    const g = randomGraph(5, 20, 25);

    it('cools to stable and reports top-left positions', () => {
        const sim = new ForceSimulation(g.nodes, g.edges);
        expect(sim.stable).toBe(false);
        sim.tick(400);
        expect(sim.stable).toBe(true);
        const pos = sim.positions();
        expect(Object.keys(pos)).toHaveLength(20);
        sim.reheat();
        expect(sim.alpha).toBeCloseTo(0.3, 9);
        expect(sim.stable).toBe(false);
    });

    it('starts from given top-left positions and keeps pins fixed', () => {
        const nodes = [{ id: 'a', width: 100, height: 40, x: 0, y: 0 }, { id: 'b', width: 100, height: 40, x: 300, y: 0 }];
        const sim = new ForceSimulation(nodes, [edge('a', 'b')]);
        expect(sim.positions()).toEqual({ a: { x: 0, y: 0 }, b: { x: 300, y: 0 } });
        sim.pin('a', { x: -50, y: 10 }).tick(50);
        expect(sim.positions().a).toEqual({ x: -50, y: 10 });
        sim.pin('a', null).tick(5);
        expect(sim.positions().a).not.toEqual({ x: -50, y: 10 });
    });

    it('setGraph keeps survivors and places newcomers near a neighbour', () => {
        const sim = new ForceSimulation(g.nodes, g.edges).tick(100);
        const before = sim.positions();
        const nodes = [...g.nodes.slice(0, 10), { id: 'new', width: 80, height: 30 }];
        sim.setGraph(nodes, [...g.edges, edge('r0', 'new')]);
        const after = sim.positions();
        expect(Object.keys(after)).toHaveLength(11);
        for (const n of g.nodes.slice(0, 10)) expect(after[n.id]).toEqual(before[n.id]);
        const r0 = { x: after.r0.x + g.nodes[0].width / 2, y: after.r0.y + g.nodes[0].height / 2 };
        const fresh = { x: after.new.x + 40, y: after.new.y + 15 };
        expect(Math.hypot(fresh.x - r0.x, fresh.y - r0.y)).toBeLessThan(300);
    });

    it('a seed changes the layout, deterministically', () => {
        const a = forceLayout(g.nodes, g.edges, { seed: 1 });
        const b = forceLayout(g.nodes, g.edges, { seed: 2 });
        expect(a).not.toEqual(b);
        expect(forceLayout(g.nodes, g.edges, { seed: 2 })).toEqual(b);
    });

    it('uses Barnes–Hut on big graphs and still separates every node', () => {
        const big = randomGraph(9, 260, 300);
        const out = forceLayout(big.nodes, big.edges, { iterations: 60 });
        expectValid(big, out);
    });
});
