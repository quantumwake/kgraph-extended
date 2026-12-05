import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { KGraphEdge, KGraphNode, NodeChange, XY } from '@quantumwake/kgraph';
import { ForceSimulation, type ForceOptions } from '../layouts/simulation';

/**
 * useForceSimulation — a live force-directed graph: nodes drift into place,
 * a dragged node is pinned under the pointer while its neighbours follow,
 * and adding or removing nodes re-heats the simulation from where things
 * are. When it settles, the final positions are committed to the host
 * through `onNodesChange`, so the host's state matches what is on screen.
 *
 *   const sim = useForceSimulation(nodes, edges, { onNodesChange });
 *   <KGraphCanvas nodes={sim.nodes} edges={edges} onNodesChange={sim.onNodesChange} … />
 *
 * Sizes come from the nodes' measured `width` / `height` (apply the
 * canvas's `dimensions` changes), else `defaultSize`.
 */
export interface UseForceSimulationOptions extends Omit<ForceOptions, 'origin'> {
    /** The host's handler: receives every change except in-flight drags, plus the settled positions. */
    onNodesChange?: (changes: NodeChange[]) => void;
    /** Run (default true). Pausing keeps the current positions. */
    running?: boolean;
    /** Simulation ticks per animation frame (default 1). */
    ticksPerFrame?: number;
    /** Keep a dropped node where it was dropped (default false: it rejoins the flow). */
    pinOnDrop?: boolean;
    /** Size of a node not measured yet (default 120 × 40). */
    defaultSize?: { width: number; height: number };
}

export interface ForceSimulationView {
    /** The host's nodes at their simulated positions. */
    nodes: KGraphNode[];
    /** Pass to the canvas: drags pin, everything else goes to the host. */
    onNodesChange: (changes: NodeChange[]) => void;
    /** Shake things up (alpha, default 0.6). */
    reheat: (alpha?: number) => void;
    /** Settled (alpha below its minimum). */
    stable: boolean;
}

export function useForceSimulation(nodes: KGraphNode[], edges: KGraphEdge[], options: UseForceSimulationOptions = {}): ForceSimulationView {
    const { onNodesChange, running = true, ticksPerFrame = 1, pinOnDrop = false, defaultSize = { width: 120, height: 40 }, ...force } = options;
    const simRef = useRef<ForceSimulation | null>(null);
    const committedRef = useRef(false);
    const [positions, setPositions] = useState<Record<string, XY>>({});
    const [stable, setStable] = useState(false);

    const sized = useMemo(() => nodes.filter((n) => !n.hidden).map((n) => ({
        id: n.id,
        width: n.width ?? defaultSize.width,
        height: n.height ?? defaultSize.height,
        x: n.position.x,
        y: n.position.y,
    })), [nodes, defaultSize.width, defaultSize.height]);
    const links = useMemo(() => edges.filter((e) => !e.hidden).map((e) => ({ id: e.id, source: e.source, target: e.target })), [edges]);
    // Only a change of membership or size restarts the simulation — not every position update.
    const shape = useMemo(
        () => sized.map((n) => `${n.id}:${n.width}x${n.height}`).join('|') + '#' + links.map((e) => `${e.source}>${e.target}`).join('|'),
        [sized, links],
    );
    const forceKey = JSON.stringify(force);
    const latestRef = useRef({ sized, links, onNodesChange });
    useEffect(() => {
        latestRef.current = { sized, links, onNodesChange };
    });

    const keyRef = useRef(forceKey);
    useEffect(() => {
        const { sized: ns, links: es } = latestRef.current;
        const prev = simRef.current;
        if (!prev || keyRef.current !== forceKey) {
            // New forces: start a fresh simulation from wherever things are now.
            const at = prev?.positions() ?? {};
            simRef.current = new ForceSimulation(ns.map((n) => ({ ...n, ...at[n.id] })), es, JSON.parse(forceKey) as ForceOptions);
            if (prev) simRef.current.reheat(0.5);
            keyRef.current = forceKey;
        } else {
            prev.setGraph(ns, es);
            prev.reheat(0.5);
        }
        committedRef.current = false;
    }, [shape, forceKey]);

    useEffect(() => {
        if (!running || typeof requestAnimationFrame === 'undefined') return;
        let raf = 0;
        const frame = () => {
            const sim = simRef.current;
            if (sim) {
                if (!sim.stable) {
                    sim.tick(ticksPerFrame);
                    setPositions(sim.positions());
                    setStable(false);
                    committedRef.current = false;
                } else if (!committedRef.current) {
                    committedRef.current = true;
                    setStable(true);
                    const settled = sim.positions();
                    latestRef.current.onNodesChange?.(Object.entries(settled).map(([id, position]) => ({ type: 'position', id, position, dragging: false })));
                }
            }
            raf = requestAnimationFrame(frame);
        };
        raf = requestAnimationFrame(frame);
        return () => cancelAnimationFrame(raf);
    }, [running, ticksPerFrame]);

    const handleChanges = useCallback((changes: NodeChange[]) => {
        const sim = simRef.current;
        const rest: NodeChange[] = [];
        for (const c of changes) {
            if (c.type === 'position' && sim && c.position) {
                const n = latestRef.current.sized.find((x) => x.id === c.id);
                // pin() takes the node's top-left, like the canvas.
                if (c.dragging) {
                    sim.pin(c.id, c.position);
                    if (sim.alpha < 0.3) sim.reheat(0.3);
                } else if (!pinOnDrop || !n) {
                    sim.pin(c.id, null);
                    sim.reheat(0.3);
                } else {
                    rest.push(c);
                }
                continue;
            }
            rest.push(c);
        }
        if (rest.length) latestRef.current.onNodesChange?.(rest);
    }, [pinOnDrop]);

    const reheat = useCallback((alpha = 0.6) => {
        simRef.current?.reheat(alpha);
        committedRef.current = false;
    }, []);

    const view = useMemo(
        () => nodes.map((n) => (positions[n.id] ? { ...n, position: positions[n.id] } : n)),
        [nodes, positions],
    );

    return { nodes: view, onNodesChange: handleChanges, reheat, stable };
}
