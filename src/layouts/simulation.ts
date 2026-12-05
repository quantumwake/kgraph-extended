/**
 * simulation — a d3-force–style physics model for rectangular nodes, used by
 * the static `forceLayout` and by live (animated, draggable) force views.
 *
 * Each tick, with alpha cooling toward `alphaTarget` by `alphaDecay`:
 *
 *   1. links      springs pull/push each edge toward its rest length — the
 *                 visible length between the two node borders, so big nodes
 *                 don't crowd — split by degree (d3's bias)
 *   2. charge     every pair repels (strength / distance²): exact below
 *                 `barnesHutThreshold` nodes, a Barnes–Hut quadtree above
 *   3. gravity    a weak pull toward `center` keeps components together
 *   4. collision  predicted rects (plus `padding`) that overlap are pushed
 *                 apart along the axis of least penetration (sweep & prune)
 *   5. integrate  velocities decay by `velocityDecay`, positions step
 *                 (d3's velocity Verlet); pinned nodes stay put
 *
 * `resolveOverlaps()` finishes with a hard, position-based separation pass.
 * Positions are centres internally; the public API speaks TOP-LEFT corners,
 * like kgraph node positions. All randomness comes from a seeded PRNG.
 */
import type { XY } from '@quantumwake/kgraph';
import { mulberry32 } from './shared';

/** A node as the simulation sees it; `x`/`y` are an optional top-left start position. */
export interface SimNode {
    id: string;
    width: number;
    height: number;
    x?: number;
    y?: number;
}

export interface SimEdge {
    source: string;
    target: string;
}

export interface ForceOptions {
    /** Rest length of a link: the gap between the two nodes' borders (default 120). */
    linkDistance?: number;
    /** Spring stiffness (default: d3's 1 / min(degree of either end)). */
    linkStrength?: number;
    /** Many-body strength; negative repels (default -400). */
    charge?: number;
    /** Pull toward `center` (default 0.05). */
    gravity?: number;
    /** Clear space kept around every node (default 12). */
    padding?: number;
    /** How hard overlaps are pushed apart per tick, 0..1 (default 0.7). */
    collideStrength?: number;
    /** Barnes–Hut accuracy; lower is more exact (default 0.9). */
    theta?: number;
    /** Use the quadtree above this many nodes (default 200). */
    barnesHutThreshold?: number;
    /** Starting alpha (default 1). */
    alpha?: number;
    /** Below this alpha the simulation counts as `stable` (default 0.001). */
    alphaMin?: number;
    /** Cooling per tick (default 1 - alphaMin^(1/300): ~300 ticks to cool). */
    alphaDecay?: number;
    /** Alpha cools toward this (default 0; raise it while dragging). */
    alphaTarget?: number;
    /** Friction, 0..1 (default 0.4). */
    velocityDecay?: number;
    /** Point gravity pulls toward (default: centroid of the given positions, else 0,0). */
    center?: XY;
    /**
     * PRNG seed. Without one, unpositioned nodes take phyllotaxis slots in
     * input order (like d3); with one, the slots are shuffled by the seed.
     */
    seed?: number;
}

interface Link {
    s: number;
    t: number;
    strength: number;
    bias: number;
}

interface Quad {
    size: number;
    count: number;
    cx: number;
    cy: number;
    kids: Quad[] | null;
    points: number[] | null;
}

const INITIAL_ANGLE = Math.PI * (3 - Math.sqrt(5));

export class ForceSimulation {
    private ids: string[] = [];
    private index = new Map<string, number>();
    private w: number[] = [];
    private h: number[] = [];
    private x: number[] = [];
    private y: number[] = [];
    private vx: number[] = [];
    private vy: number[] = [];
    private fx: Array<number | null> = [];
    private fy: Array<number | null> = [];
    private links: Link[] = [];
    private readonly rand: () => number;
    private readonly opts: Required<Omit<ForceOptions, 'linkStrength' | 'center' | 'seed'>> & Pick<ForceOptions, 'linkStrength' | 'seed'>;
    private center: XY;
    private _alpha: number;
    /** Alpha cools toward this; set it above `alphaMin` to keep a live view warm. */
    alphaTarget: number;

    constructor(nodes: readonly SimNode[], edges: readonly SimEdge[], options: ForceOptions = {}) {
        const alphaMin = options.alphaMin ?? 0.001;
        this.opts = {
            linkDistance: options.linkDistance ?? 120,
            linkStrength: options.linkStrength,
            charge: options.charge ?? -400,
            gravity: options.gravity ?? 0.05,
            padding: options.padding ?? 12,
            collideStrength: options.collideStrength ?? 0.7,
            theta: options.theta ?? 0.9,
            barnesHutThreshold: options.barnesHutThreshold ?? 200,
            alpha: options.alpha ?? 1,
            alphaMin,
            alphaDecay: options.alphaDecay ?? 1 - Math.pow(alphaMin, 1 / 300),
            alphaTarget: options.alphaTarget ?? 0,
            velocityDecay: options.velocityDecay ?? 0.4,
            seed: options.seed,
        };
        this.rand = mulberry32(options.seed ?? 1);
        this._alpha = this.opts.alpha;
        this.alphaTarget = this.opts.alphaTarget;
        const given = nodes.filter((n) => Number.isFinite(n.x) && Number.isFinite(n.y));
        this.center = options.center ?? (given.length
            ? {
                x: given.reduce((sum, n) => sum + n.x! + n.width / 2, 0) / given.length,
                y: given.reduce((sum, n) => sum + n.y! + n.height / 2, 0) / given.length,
            }
            : { x: 0, y: 0 });
        this.setGraph(nodes, edges);
    }

    // ------------------------------------------------------------------------
    // State
    // ------------------------------------------------------------------------

    get alpha(): number {
        return this._alpha;
    }

    set alpha(value: number) {
        this._alpha = Math.max(0, value);
    }

    /** True once alpha has cooled below `alphaMin` (and is not held up by `alphaTarget`). */
    get stable(): boolean {
        return this._alpha < this.opts.alphaMin;
    }

    /** Warm the simulation back up (e.g. after the graph or a pin changed). */
    reheat(alpha = 0.3): this {
        this.alpha = alpha;
        return this;
    }

    /** Fix a node's TOP-LEFT at `xy` (while dragged), or release it with `null`. */
    pin(id: string, xy: XY | null): this {
        const i = this.index.get(id);
        if (i === undefined) return this;
        if (xy) {
            this.fx[i] = this.x[i] = xy.x + this.w[i] / 2;
            this.fy[i] = this.y[i] = xy.y + this.h[i] / 2;
            this.vx[i] = this.vy[i] = 0;
        } else {
            this.fx[i] = this.fy[i] = null;
        }
        return this;
    }

    /** TOP-LEFT of every node. */
    positions(): Record<string, XY> {
        const out: Record<string, XY> = {};
        this.ids.forEach((id, i) => {
            out[id] = { x: this.x[i] - this.w[i] / 2, y: this.y[i] - this.h[i] / 2 };
        });
        return out;
    }

    /**
     * Replace the graph. Surviving nodes keep their position, velocity and
     * pin (sizes update); new nodes start at their given `x`/`y`, else next
     * to an already-placed neighbour, else on a phyllotaxis spiral.
     */
    setGraph(nodes: readonly SimNode[], edges: readonly SimEdge[]): this {
        const prev = { index: this.index, x: this.x, y: this.y, vx: this.vx, vy: this.vy, fx: this.fx, fy: this.fy };
        this.ids = [];
        this.index = new Map();
        this.w = []; this.h = []; this.x = []; this.y = []; this.vx = []; this.vy = []; this.fx = []; this.fy = [];
        for (const n of nodes) {
            if (this.index.has(n.id)) continue;
            const i = this.ids.length;
            this.index.set(n.id, i);
            this.ids.push(n.id);
            this.w.push(Number.isFinite(n.width) && n.width > 0 ? n.width : 0);
            this.h.push(Number.isFinite(n.height) && n.height > 0 ? n.height : 0);
            const old = prev.index.get(n.id);
            const fresh = old === undefined;
            this.x.push(fresh ? NaN : prev.x[old]);
            this.y.push(fresh ? NaN : prev.y[old]);
            this.vx.push(fresh ? 0 : prev.vx[old]);
            this.vy.push(fresh ? 0 : prev.vy[old]);
            this.fx.push(fresh ? null : prev.fx[old]);
            this.fy.push(fresh ? null : prev.fy[old]);
            if (Number.isFinite(n.x) && Number.isFinite(n.y) && fresh) {
                this.x[i] = n.x! + this.w[i] / 2;
                this.y[i] = n.y! + this.h[i] / 2;
            }
        }
        const n = this.ids.length;

        // Links: unique, no self-loops, both ends known.
        const pairs: Array<[number, number]> = [];
        const seen = new Set<string>();
        const count = new Array<number>(n).fill(0);
        const nbrs: number[][] = this.ids.map(() => []);
        for (const e of edges) {
            const s = this.index.get(e.source);
            const t = this.index.get(e.target);
            if (s === undefined || t === undefined || s === t) continue;
            const key = s < t ? `${s}:${t}` : `${t}:${s}`;
            if (seen.has(key)) continue;
            seen.add(key);
            pairs.push([s, t]);
            count[s]++;
            count[t]++;
            nbrs[s].push(t);
            nbrs[t].push(s);
        }
        this.links = pairs.map(([s, t]) => ({
            s,
            t,
            strength: this.opts.linkStrength ?? 1 / Math.min(count[s], count[t]),
            bias: count[s] / (count[s] + count[t]),
        }));

        // Place the nodes that have no position yet.
        const unplaced = this.ids.map((_, i) => i).filter((i) => !Number.isFinite(this.x[i]));
        if (unplaced.length) {
            const placedBefore = n - unplaced.length;
            const meanSize = this.w.reduce((a, b) => a + b, 0) / n + this.h.reduce((a, b) => a + b, 0) / n;
            const spiral = Math.max(10, meanSize / 2);
            const slots = unplaced.map((_, k) => k + placedBefore);
            if (this.opts.seed !== undefined) {
                for (let k = slots.length - 1; k > 0; k--) {
                    const j = Math.floor(this.rand() * (k + 1));
                    [slots[k], slots[j]] = [slots[j], slots[k]];
                }
            }
            unplaced.forEach((i, k) => {
                const anchor = placedBefore > 0 ? nbrs[i].find((j) => Number.isFinite(this.x[j])) : undefined;
                if (anchor !== undefined) {
                    const a = this.rand() * 2 * Math.PI;
                    const d = this.opts.linkDistance / 2 + Math.hypot(this.w[anchor], this.h[anchor]) / 2;
                    this.x[i] = this.x[anchor] + Math.cos(a) * d;
                    this.y[i] = this.y[anchor] + Math.sin(a) * d;
                } else {
                    const r = spiral * Math.sqrt(0.5 + slots[k]);
                    const a = slots[k] * INITIAL_ANGLE;
                    this.x[i] = this.center.x + r * Math.cos(a);
                    this.y[i] = this.center.y + r * Math.sin(a);
                }
            });
        }
        return this;
    }

    // ------------------------------------------------------------------------
    // Ticking
    // ------------------------------------------------------------------------

    /** Advance `count` steps (they run whether or not the simulation is `stable`). */
    tick(count = 1): this {
        for (let k = 0; k < count; k++) {
            this._alpha += (this.alphaTarget - this._alpha) * this.opts.alphaDecay;
            if (this.ids.length === 0) continue;
            this.applyLinks();
            this.applyCharge();
            this.applyGravity();
            this.applyCollision();
            this.integrate();
        }
        return this;
    }

    /**
     * Push overlapping nodes (plus `padding`) apart directly, up to `passes`
     * times or until nothing overlaps. Pinned nodes do not move. Returns
     * whether everything ended up separated.
     */
    resolveOverlaps(passes = 100): boolean {
        for (let p = 0; p < passes; p++) {
            let moved = false;
            this.sweep(this.x, this.y, (i, j, axis, amount, sign) => {
                const [mi, mj] = this.shares(i, j);
                if (mi + mj === 0) return;
                const push = amount * (1 + 1e-6) + 1e-9;
                const pos = axis === 0 ? this.x : this.y;
                pos[i] -= sign * push * mi;
                pos[j] += sign * push * mj;
                moved = true;
            });
            if (!moved) return true;
        }
        return false;
    }

    private jiggle(): number {
        return (this.rand() - 0.5) * 1e-6;
    }

    /** How much of a separation each of i, j takes (pinned nodes take none). */
    private shares(i: number, j: number): [number, number] {
        const pi = this.fx[i] !== null;
        const pj = this.fx[j] !== null;
        if (pi && pj) return [0, 0];
        if (pi) return [0, 1];
        if (pj) return [1, 0];
        return [0.5, 0.5];
    }

    /** Distance from a rect's centre to its border along unit direction (ux, uy). */
    private extent(i: number, ux: number, uy: number): number {
        const ax = Math.abs(ux);
        const ay = Math.abs(uy);
        const hw = this.w[i] / 2;
        const hh = this.h[i] / 2;
        if (ax * hh > ay * hw) return hw / ax;
        return ay > 0 ? hh / ay : 0;
    }

    private applyLinks(): void {
        const { x, y, vx, vy } = this;
        const alpha = this._alpha;
        for (const { s, t, strength, bias } of this.links) {
            let dx = x[t] + vx[t] - x[s] - vx[s] || this.jiggle();
            let dy = y[t] + vy[t] - y[s] - vy[s] || this.jiggle();
            const l = Math.hypot(dx, dy);
            const rest = this.opts.linkDistance + this.extent(s, dx / l, dy / l) + this.extent(t, dx / l, dy / l);
            const k = ((l - rest) / l) * alpha * strength;
            dx *= k;
            dy *= k;
            vx[t] -= dx * bias;
            vy[t] -= dy * bias;
            vx[s] += dx * (1 - bias);
            vy[s] += dy * (1 - bias);
        }
    }

    private applyCharge(): void {
        const n = this.ids.length;
        const strength = this.opts.charge * this._alpha;
        if (strength === 0 || n < 2) return;
        const { x, y, vx, vy } = this;
        if (n <= this.opts.barnesHutThreshold) {
            for (let i = 0; i < n; i++) {
                for (let j = i + 1; j < n; j++) {
                    let dx = x[j] - x[i];
                    let dy = y[j] - y[i];
                    if (dx === 0 && dy === 0) {
                        dx = this.jiggle();
                        dy = this.jiggle();
                    }
                    let l2 = dx * dx + dy * dy;
                    if (l2 < 1) l2 = Math.sqrt(l2);
                    const f = strength / l2;
                    vx[i] += dx * f;
                    vy[i] += dy * f;
                    vx[j] -= dx * f;
                    vy[j] -= dy * f;
                }
            }
            return;
        }
        const root = this.buildQuad();
        const theta2 = this.opts.theta * this.opts.theta;
        const stack: Quad[] = [];
        for (let i = 0; i < n; i++) {
            stack.push(root);
            while (stack.length) {
                const q = stack.pop()!;
                if (q.points) {
                    for (const j of q.points) {
                        if (j === i) continue;
                        let dx = x[j] - x[i];
                        let dy = y[j] - y[i];
                        if (dx === 0 && dy === 0) {
                            dx = this.jiggle();
                            dy = this.jiggle();
                        }
                        let l2 = dx * dx + dy * dy;
                        if (l2 < 1) l2 = Math.sqrt(l2);
                        vx[i] += (dx * strength) / l2;
                        vy[i] += (dy * strength) / l2;
                    }
                    continue;
                }
                const dx = q.cx - x[i];
                const dy = q.cy - y[i];
                let l2 = dx * dx + dy * dy;
                if ((q.size * q.size) / theta2 < l2) {
                    if (l2 < 1) l2 = Math.sqrt(l2);
                    vx[i] += (dx * strength * q.count) / l2;
                    vy[i] += (dy * strength * q.count) / l2;
                } else {
                    for (const kid of q.kids!) stack.push(kid);
                }
            }
        }
    }

    private buildQuad(): Quad {
        const { x, y } = this;
        let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
        for (let i = 0; i < x.length; i++) {
            x0 = Math.min(x0, x[i]);
            y0 = Math.min(y0, y[i]);
            x1 = Math.max(x1, x[i]);
            y1 = Math.max(y1, y[i]);
        }
        const build = (idx: number[], qx: number, qy: number, size: number, depth: number): Quad => {
            let cx = 0, cy = 0;
            for (const i of idx) {
                cx += x[i];
                cy += y[i];
            }
            const q: Quad = { size, count: idx.length, cx: cx / idx.length, cy: cy / idx.length, kids: null, points: null };
            if (idx.length <= 1 || depth >= 24) {
                q.points = idx;
                return q;
            }
            const half = size / 2;
            const buckets: number[][] = [[], [], [], []];
            for (const i of idx) buckets[(x[i] >= qx + half ? 1 : 0) + (y[i] >= qy + half ? 2 : 0)].push(i);
            q.kids = [];
            buckets.forEach((b, k) => {
                if (b.length) q.kids!.push(build(b, qx + (k & 1 ? half : 0), qy + (k & 2 ? half : 0), half, depth + 1));
            });
            return q;
        };
        return build(this.ids.map((_, i) => i), x0, y0, Math.max(x1 - x0, y1 - y0, 1e-9), 0);
    }

    private applyGravity(): void {
        const k = this.opts.gravity * this._alpha;
        if (k === 0) return;
        for (let i = 0; i < this.ids.length; i++) {
            this.vx[i] += (this.center.x - this.x[i]) * k;
            this.vy[i] += (this.center.y - this.y[i]) * k;
        }
    }

    private applyCollision(): void {
        const strength = this.opts.collideStrength;
        if (strength <= 0) return;
        const px = this.x.map((v, i) => v + this.vx[i]);
        const py = this.y.map((v, i) => v + this.vy[i]);
        this.sweep(px, py, (i, j, axis, amount, sign) => {
            const [mi, mj] = this.shares(i, j);
            const v = axis === 0 ? this.vx : this.vy;
            v[i] -= sign * amount * strength * mi;
            v[j] += sign * amount * strength * mj;
        });
    }

    /**
     * Find rect pairs (at centres px/py, grown by padding) that overlap, and
     * report the axis of least penetration, its depth, and which way j lies.
     */
    private sweep(
        px: number[],
        py: number[],
        hit: (i: number, j: number, axis: 0 | 1, amount: number, sign: number) => void,
    ): void {
        const pad = this.opts.padding;
        const { w, h } = this;
        const order = this.ids.map((_, i) => i).sort((a, b) => px[a] - w[a] / 2 - (px[b] - w[b] / 2) || a - b);
        for (let a = 0; a < order.length; a++) {
            const i = order[a];
            const right = px[i] + w[i] / 2 + pad;
            for (let b = a + 1; b < order.length; b++) {
                const j = order[b];
                if (px[j] - w[j] / 2 >= right) break;
                const dx = px[j] - px[i];
                const dy = py[j] - py[i];
                const ox = (w[i] + w[j]) / 2 + pad - Math.abs(dx);
                const oy = (h[i] + h[j]) / 2 + pad - Math.abs(dy);
                if (ox <= 0 || oy <= 0) continue;
                if (ox <= oy) hit(i, j, 0, ox, dx > 0 ? 1 : dx < 0 ? -1 : 1);
                else hit(i, j, 1, oy, dy > 0 ? 1 : dy < 0 ? -1 : 1);
            }
        }
    }

    private integrate(): void {
        const keep = 1 - this.opts.velocityDecay;
        for (let i = 0; i < this.ids.length; i++) {
            const fx = this.fx[i];
            const fy = this.fy[i];
            if (fx !== null && fy !== null) {
                this.x[i] = fx;
                this.y[i] = fy;
                this.vx[i] = this.vy[i] = 0;
                continue;
            }
            this.vx[i] *= keep;
            this.vy[i] *= keep;
            this.x[i] += this.vx[i];
            this.y[i] += this.vy[i];
        }
    }
}
