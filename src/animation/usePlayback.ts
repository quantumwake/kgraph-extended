import { useCallback, useEffect, useMemo, useState } from 'react';
import type { KGraphEdge, KGraphNode } from '@quantumwake/kgraph';

/**
 * usePlayback — step through a sequence of stages (e.g. the topological
 * levels of a dependency graph: Terraform's apply order, a build, a
 * pipeline) and show it on the canvas. Each node's `data.status` becomes
 * 'pending' | 'active' | 'done'; edges feeding the active stage animate.
 *
 *   const levels = useMemo(() => topologicalLevels(ids, edges), […]);
 *   const playback = usePlayback(levels, { interval: 800 });
 *   const view = playbackGraph(nodes, edges, playback);
 */
export type PlaybackStatus = 'pending' | 'active' | 'done';

export interface PlaybackOptions {
    /** Milliseconds per stage (default 700). */
    interval?: number;
    /** Start again after the last stage (default false). */
    loop?: boolean;
}

export interface Playback {
    /** Index of the active stage; -1 before the start, `stages.length` when finished. */
    step: number;
    stages: string[][];
    playing: boolean;
    play: () => void;
    pause: () => void;
    reset: () => void;
    /** Jump to a stage (clamped). */
    seek: (step: number) => void;
    next: () => void;
    prev: () => void;
    statusOf: (id: string) => PlaybackStatus | undefined;
}

export function usePlayback(stages: string[][], options: PlaybackOptions = {}): Playback {
    const { interval = 700, loop = false } = options;
    const [step, setStep] = useState(-1);
    const [playing, setPlaying] = useState(false);
    // A new sequence starts over (state adjusted during render, not in an effect).
    const [seen, setSeen] = useState(stages);
    if (seen !== stages) {
        setSeen(stages);
        setStep(-1);
        setPlaying(false);
    }

    useEffect(() => {
        if (!playing) return;
        const t = setTimeout(() => {
            if (step + 1 < stages.length) setStep(step + 1);
            else if (loop) setStep(0);
            else {
                setStep(stages.length);
                setPlaying(false);
            }
        }, interval);
        return () => clearTimeout(t);
    }, [playing, step, interval, loop, stages.length]);

    const stageOf = useMemo(() => {
        const m = new Map<string, number>();
        stages.forEach((ids, i) => ids.forEach((id) => m.set(id, i)));
        return m;
    }, [stages]);

    const statusOf = useCallback((id: string): PlaybackStatus | undefined => {
        const i = stageOf.get(id);
        if (i === undefined || step < 0) return undefined;
        return i < step ? 'done' : i === step ? 'active' : 'pending';
    }, [stageOf, step]);

    const play = useCallback(() => {
        setStep((s) => (s >= stages.length - 1 ? 0 : s + 1));
        setPlaying(true);
    }, [stages.length]);
    const pause = useCallback(() => setPlaying(false), []);
    const reset = useCallback(() => {
        setPlaying(false);
        setStep(-1);
    }, []);
    const seek = useCallback((s: number) => setStep(Math.max(-1, Math.min(stages.length, s))), [stages.length]);
    const next = useCallback(() => setStep((s) => Math.min(stages.length, s + 1)), [stages.length]);
    const prev = useCallback(() => setStep((s) => Math.max(-1, s - 1)), []);

    return { step, stages, playing, play, pause, reset, seek, next, prev, statusOf };
}

/** Nodes with `data.status`, and the edges into the active stage animated. */
export function playbackGraph(
    nodes: KGraphNode[],
    edges: KGraphEdge[],
    playback: Pick<Playback, 'statusOf' | 'step'>,
): { nodes: KGraphNode[]; edges: KGraphEdge[] } {
    if (playback.step < 0) return { nodes, edges };
    return {
        nodes: nodes.map((n) => {
            const status = playback.statusOf(n.id);
            return status ? { ...n, data: { ...n.data, status } } : n;
        }),
        edges: edges.map((e) => {
            const into = playback.statusOf(e.target);
            const from = playback.statusOf(e.source);
            if (into === 'active' && from === 'done') return { ...e, data: { ...e.data, animation: 'comet' } };
            if (into === 'done' && from === 'done') return { ...e, data: { ...e.data, animation: 'none' } };
            return e;
        }),
    };
}
