import React, { useEffect, useMemo, useRef, useState } from 'react';
import { KGraphCanvas, useKGraphContext, useKGraphTheme, type KGraphEdge, type KGraphNode, type NodeComponentProps } from '@quantumwake/kgraph';
import { AnimatedEdge, useFocus, useForceSimulation } from '@quantumwake/kgraph-extended';
import { Bar, Btn, C, Legend, Overlay, Panel, Sep, useGraphState } from './ui';

/**
 * Live Network — a service mesh under a live force simulation. Particles
 * are requests: more traffic, more and faster dots. Drag a service and its
 * neighbours follow; add one and the mesh makes room.
 */
const TEAMS: Record<string, string> = { edge: '#f472b6', core: '#a78bfa', data: '#38bdf8', payments: '#34d399', platform: '#fbbf24' };

const SERVICES: Array<[string, keyof typeof TEAMS]> = [
    ['cdn', 'edge'], ['gateway', 'edge'], ['web', 'edge'], ['mobile-bff', 'edge'],
    ['auth', 'core'], ['users', 'core'], ['catalog', 'core'], ['search', 'core'], ['cart', 'core'], ['orders', 'core'], ['notify', 'core'],
    ['postgres', 'data'], ['redis', 'data'], ['kafka', 'data'], ['elastic', 'data'], ['s3', 'data'],
    ['payments', 'payments'], ['ledger', 'payments'], ['fraud', 'payments'], ['stripe', 'payments'],
    ['metrics', 'platform'], ['tracing', 'platform'], ['flags', 'platform'], ['vault', 'platform'],
];
const CALLS: Array<[string, string, number]> = [
    ['cdn', 'web', 900], ['cdn', 'gateway', 1200], ['mobile-bff', 'gateway', 700], ['web', 'gateway', 800],
    ['gateway', 'auth', 1500], ['gateway', 'catalog', 900], ['gateway', 'search', 600], ['gateway', 'cart', 400], ['gateway', 'orders', 250],
    ['auth', 'users', 700], ['auth', 'redis', 1400], ['auth', 'vault', 40], ['users', 'postgres', 500],
    ['catalog', 'postgres', 400], ['catalog', 'redis', 800], ['search', 'elastic', 600], ['catalog', 'kafka', 60], ['kafka', 'search', 60],
    ['cart', 'redis', 500], ['cart', 'catalog', 300], ['orders', 'cart', 200], ['orders', 'postgres', 220], ['orders', 'payments', 120],
    ['orders', 'kafka', 150], ['kafka', 'notify', 150], ['notify', 's3', 20], ['payments', 'fraud', 120], ['payments', 'ledger', 110],
    ['payments', 'stripe', 100], ['ledger', 'postgres', 110], ['fraud', 'redis', 240],
    ['gateway', 'flags', 300], ['orders', 'tracing', 250], ['gateway', 'metrics', 600], ['payments', 'metrics', 120],
];

const Service: React.FC<NodeComponentProps> = ({ data, selected }) => {
    const theme = useKGraphTheme();
    const tint = TEAMS[data.team as string];
    const ring = selected ? theme.accentStrong : data.focus ? '#f5f5f7' : tint;
    return (
        <div style={{
            display: 'flex', alignItems: 'center', gap: 8, padding: '6px 12px 6px 8px', borderRadius: 999,
            background: theme.nodeBackground, border: `1.5px solid ${ring}`, color: theme.nodeText, fontSize: 12,
            boxShadow: data.focus === 'self' ? `0 0 0 4px ${tint}44, 0 0 24px ${tint}66` : `0 0 12px ${tint}22`,
            transition: 'box-shadow 150ms',
        }}>
            <span style={{ width: 10, height: 10, borderRadius: 999, background: tint, boxShadow: `0 0 8px ${tint}` }} />
            <span style={{ fontWeight: 600 }}>{data.label}</span>
            <span style={{ color: theme.textMuted, fontSize: 10, fontVariantNumeric: 'tabular-nums' }}>{data.rps} rps</span>
        </div>
    );
};

const nodeTypes = { service: Service };
const edgeTypes = { default: AnimatedEdge };

function build(): { nodes: KGraphNode[]; edges: KGraphEdge[] } {
    const inbound = new Map<string, number>();
    for (const [, t, rps] of CALLS) inbound.set(t, (inbound.get(t) ?? 0) + rps);
    return {
        nodes: SERVICES.map(([id, team]) => ({ id, type: 'service', position: { x: 0, y: 0 }, data: { label: id, team, rps: inbound.get(id) ?? 2000 } })),
        edges: CALLS.map(([s, t, rps]) => edgeFor(s, t, rps)),
    };
}

function edgeFor(s: string, t: string, rps: number): KGraphEdge {
    return {
        id: `${s}->${t}`, source: s, target: t,
        data: {
            color: '#52525b',
            animation: { kind: 'particles', speed: 40 + Math.sqrt(rps) * 4, count: Math.max(1, Math.min(5, Math.round(rps / 300))), size: 2.5, color: '#e9d5ff' },
        },
    };
}

export default function NetworkLive() {
    const graph = useGraphState(build);
    const [running, setRunning] = useState(true);
    const [charge, setCharge] = useState(-900);
    const [distance, setDistance] = useState(150);
    const sim = useForceSimulation(graph.nodes, graph.edges, {
        onNodesChange: graph.onNodesChange, running, charge, linkDistance: distance, ticksPerFrame: 2,
    });
    const focus = useFocus(sim.nodes, graph.edges, { mode: 'neighbors', dim: 0.15 });

    const addService = () => graph.setState((s) => {
        const id = `svc-${s.nodes.length + 1}`;
        const targets = ['postgres', 'redis', 'kafka', 'auth', 'metrics'];
        const pick = targets.slice(0, 2 + (s.nodes.length % 3));
        const from = s.nodes.find((n) => n.id === 'gateway')!;
        return {
            nodes: [...s.nodes, { id, type: 'service', position: { x: from.position.x + 40, y: from.position.y + 40 }, data: { label: id, team: 'core', rps: 150 } }],
            edges: [...s.edges, edgeFor('gateway', id, 150), ...pick.map((t) => edgeFor(id, t, 80))],
        };
    });

    const totals = useMemo(() => CALLS.reduce((a, [, , r]) => a + r, 0), []);

    return (
        <KGraphCanvas
            nodes={focus.nodes}
            edges={focus.edges}
            onNodesChange={sim.onNodesChange}
            onEdgesChange={graph.onEdgesChange}
            nodeTypes={nodeTypes}
            edgeTypes={edgeTypes}
            defaultEdgeOptions={{ anchor: 'floating', path: 'straight' }}
            nodesConnectable={false}
            snapToGrid={false}
            {...focus.handlers}
        >
            <FitWhenSettled stable={sim.stable} />
            <Overlay style={{ top: 12, left: 12 }}>
                <Bar>
                    <strong style={{ color: C.accent }}>service mesh</strong>
                    <span style={{ color: C.muted }}>{graph.nodes.length} services · {totals.toLocaleString()} rps</span>
                    <Sep />
                    <Btn active={running} onClick={() => setRunning((r) => !r)}>{running ? '❚❚ Freeze' : '▶ Simulate'}</Btn>
                    <Btn onClick={() => sim.reheat(0.8)}>Shake</Btn>
                    <Btn onClick={addService}>+ Service</Btn>
                    <Sep />
                    <label style={{ display: 'flex', alignItems: 'center', gap: 6, color: C.muted }}>
                        repel <input type="range" min={200} max={2400} value={-charge} onChange={(e) => setCharge(-Number(e.target.value))} />
                    </label>
                    <label style={{ display: 'flex', alignItems: 'center', gap: 6, color: C.muted }}>
                        link <input type="range" min={60} max={320} value={distance} onChange={(e) => setDistance(Number(e.target.value))} />
                    </label>
                    <span style={{ color: sim.stable ? '#22c55e' : '#fbbf24', minWidth: 60 }}>{sim.stable ? '● settled' : '● moving'}</span>
                </Bar>
            </Overlay>
            <Overlay style={{ bottom: 12, left: 12 }}>
                <Panel style={{ display: 'grid', gap: 8 }}>
                    <Legend items={Object.entries(TEAMS).map(([team, color]) => [color, team] as [string, string])} />
                    <div style={{ color: C.faint }}>drag a service · hover for its neighbours · dots are requests</div>
                </Panel>
            </Overlay>
        </KGraphCanvas>
    );
}

/** Frame the mesh the first time the simulation settles (it starts as a tight spiral). */
function FitWhenSettled({ stable }: { stable: boolean }) {
    const ctx = useKGraphContext();
    const doneRef = useRef(false);
    const ctxRef = useRef(ctx);
    useEffect(() => { ctxRef.current = ctx; });
    useEffect(() => {
        if (doneRef.current) return;
        // Frame early so the motion is visible, then again once it settles.
        const t = setTimeout(() => ctxRef.current.fitView({ padding: 0.12, duration: 400 }), 300);
        if (stable) {
            doneRef.current = true;
            ctxRef.current.fitView({ padding: 0.12, duration: 600 });
        }
        return () => clearTimeout(t);
    }, [stable]);
    return null;
}
