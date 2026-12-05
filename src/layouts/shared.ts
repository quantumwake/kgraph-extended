/**
 * shared — plumbing every layout in this folder uses:
 *
 *   prepare      cleans the input: duplicate node ids dropped (first wins),
 *                sizes made finite and non-negative, edges to unknown nodes,
 *                self-loops and duplicates removed; nodes become indices
 *   finish       centres → top-left positions, shifted so the bounding box
 *                of the node rects starts at `origin`
 *   fitRadius    the smallest circle radius at which nodes at fixed angles
 *                (bounded by circles) keep a gap between them
 *   gridCentres  packs boxes into rows and columns, cells sized per row/col
 *   mulberry32   a tiny seeded PRNG, so layouts are reproducible
 *
 * Layouts work on centres internally; kgraph wants top-left corners.
 */
import type { GraphLayout, LayoutEdge, LayoutNode, XY } from '@quantumwake/kgraph';

export interface Prepared {
    nodes: LayoutNode[];
    index: Map<string, number>;
    /** Unique directed pairs `[source, target]`, no self-loops, input order. */
    edges: Array<[number, number]>;
    /** Successors per node (unique, edge order). */
    out: number[][];
    /** Predecessors per node (unique, edge order). */
    in: number[][];
    /** Neighbours either way (unique, edge order). */
    both: number[][];
}

const size = (v: number): number => (Number.isFinite(v) && v > 0 ? v : 0);

export function prepare(nodes: readonly LayoutNode[], edges: readonly LayoutEdge[]): Prepared {
    const clean: LayoutNode[] = [];
    const index = new Map<string, number>();
    for (const n of nodes) {
        if (index.has(n.id)) continue;
        index.set(n.id, clean.length);
        clean.push({ id: n.id, width: size(n.width), height: size(n.height) });
    }
    const pairs: Array<[number, number]> = [];
    const out: number[][] = clean.map(() => []);
    const inn: number[][] = clean.map(() => []);
    const both: number[][] = clean.map(() => []);
    const directed = new Set<string>();
    const undirected = new Set<string>();
    for (const e of edges) {
        const s = index.get(e.source);
        const t = index.get(e.target);
        if (s === undefined || t === undefined || s === t) continue;
        const key = `${s}:${t}`;
        if (directed.has(key)) continue;
        directed.add(key);
        pairs.push([s, t]);
        out[s].push(t);
        inn[t].push(s);
        const ukey = s < t ? key : `${t}:${s}`;
        if (undirected.has(ukey)) continue;
        undirected.add(ukey);
        both[s].push(t);
        both[t].push(s);
    }
    return { nodes: clean, index, edges: pairs, out, in: inn, both };
}

/** Undirected components as index lists, ordered by first member; members ascending. */
export function components(both: number[][]): number[][] {
    const seen = new Uint8Array(both.length);
    const result: number[][] = [];
    for (let s = 0; s < both.length; s++) {
        if (seen[s]) continue;
        seen[s] = 1;
        const comp = [s];
        for (let i = 0; i < comp.length; i++) {
            for (const w of both[comp[i]]) {
                if (seen[w]) continue;
                seen[w] = 1;
                comp.push(w);
            }
        }
        result.push(comp.sort((a, b) => a - b));
    }
    return result;
}

export const emptyLayout = (): GraphLayout => ({ positions: {}, waypoints: {}, width: 0, height: 0 });

/** Turn centres into a GraphLayout whose node-rect bounding box starts at `origin`. */
export function finish(nodes: readonly LayoutNode[], cx: ArrayLike<number>, cy: ArrayLike<number>, origin: XY = { x: 0, y: 0 }): GraphLayout {
    if (nodes.length === 0) return emptyLayout();
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    nodes.forEach((n, i) => {
        x0 = Math.min(x0, cx[i] - n.width / 2);
        y0 = Math.min(y0, cy[i] - n.height / 2);
        x1 = Math.max(x1, cx[i] + n.width / 2);
        y1 = Math.max(y1, cy[i] + n.height / 2);
    });
    const positions: Record<string, XY> = {};
    nodes.forEach((n, i) => {
        positions[n.id] = { x: cx[i] - n.width / 2 - x0 + origin.x, y: cy[i] - n.height / 2 - y0 + origin.y };
    });
    return { positions, waypoints: {}, width: x1 - x0, height: y1 - y0 };
}

/** Radius of the circle that bounds a node. */
export const boundingRadius = (n: LayoutNode): number => Math.hypot(n.width, n.height) / 2;

/**
 * Smallest radius ≥ `min` at which nodes at the given angles (radians),
 * each bounded by a circle of `radii[i]`, are `gap` apart. Pairs are all
 * checked for small rings, and within a window of angular neighbours for
 * big ones (where far pairs are never the binding constraint in practice).
 */
export function fitRadius(angles: readonly number[], radii: readonly number[], gap: number, min = 0): number {
    const n = angles.length;
    let r = min;
    if (n < 2) return r;
    const check = (i: number, j: number) => {
        let delta = Math.abs(angles[j] - angles[i]) % (2 * Math.PI);
        if (delta > Math.PI) delta = 2 * Math.PI - delta;
        const chord = 2 * Math.sin(delta / 2);
        // Coincident angles can never be separated on one ring; keep them from blowing up the radius.
        if (chord > 1e-9) r = Math.max(r, (radii[i] + radii[j] + gap) / chord);
    };
    if (n <= 400) {
        for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) check(i, j);
        return r;
    }
    const order = angles.map((_, i) => i).sort((a, b) => angles[a] - angles[b]);
    for (let a = 0; a < n; a++) for (let k = 1; k <= 16; k++) check(order[a], order[(a + k) % n]);
    return r;
}

/**
 * Pack boxes (row-major, `columns` wide) into a grid whose columns are as wide
 * as their widest box and rows as tall as their tallest; boxes are centred in
 * their cells. Returns centres with the grid's top-left at (0, 0).
 */
export function gridCentres(boxes: readonly { width: number; height: number }[], columns: number, gap: number): { x: number[]; y: number[]; width: number; height: number } {
    const n = boxes.length;
    const cols = Math.max(1, Math.min(n, Math.floor(columns)));
    const rows = Math.ceil(n / cols);
    const colW = new Array<number>(cols).fill(0);
    const rowH = new Array<number>(rows).fill(0);
    boxes.forEach((b, i) => {
        colW[i % cols] = Math.max(colW[i % cols], b.width);
        rowH[Math.floor(i / cols)] = Math.max(rowH[Math.floor(i / cols)], b.height);
    });
    const colX: number[] = [];
    const rowY: number[] = [];
    let acc = 0;
    for (const w of colW) { colX.push(acc); acc += w + gap; }
    const width = Math.max(0, acc - gap);
    acc = 0;
    for (const h of rowH) { rowY.push(acc); acc += h + gap; }
    const height = Math.max(0, acc - gap);
    const x: number[] = [];
    const y: number[] = [];
    boxes.forEach((_, i) => {
        const c = i % cols;
        const r = Math.floor(i / cols);
        x.push(colX[c] + colW[c] / 2);
        y.push(rowY[r] + rowH[r] / 2);
    });
    return { x, y, width, height };
}

/** Seeded PRNG in [0, 1) (mulberry32). */
export function mulberry32(seed: number): () => number {
    let a = (Math.floor(seed) >>> 0) || 0x9e3779b9;
    return () => {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

export const toRadians = (degrees: number): number => (degrees * Math.PI) / 180;
