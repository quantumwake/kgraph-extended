import { useMemo, useState } from 'react';
import { KGraphCanvas } from '@quantumwake/kgraph';
import { AnimatedEdge, dotNodeTypes, dotToGraph, tryParseDot, useCompoundView, useFocus } from '@quantumwake/kgraph-extended';
import { Bar, Btn, C, Overlay, Panel, Segmented, Sep, useGraphState } from './ui';

/** Graphviz DOT — paste any digraph; clusters fold, edges keep their style, hover traces lineage. */
const SAMPLES = {
    clusters: `digraph G {
  // The classic two-process cluster example.
  subgraph cluster_0 {
    style=filled; color=lightgrey; node [style=filled, color=white];
    a0 -> a1 -> a2 -> a3;
    label = "process #1";
  }
  subgraph cluster_1 {
    node [style=filled];
    b0 -> b1 -> b2 -> b3;
    label = "process #2"; color=blue
  }
  start -> a0; start -> b0;
  a1 -> b3; b2 -> a3; a3 -> a0;
  a3 -> end; b3 -> end;
  start [shape=Mdiamond]; end [shape=Msquare];
}`,
    fsm: `digraph finite_state_machine {
  rankdir=LR;
  node [shape = doublecircle]; LR_0 LR_3 LR_4 LR_8;
  node [shape = circle];
  LR_0 -> LR_2 [ label = "SS(B)" ];
  LR_0 -> LR_1 [ label = "SS(S)" ];
  LR_1 -> LR_3 [ label = "S($end)" ];
  LR_2 -> LR_6 [ label = "SS(b)" ];
  LR_2 -> LR_5 [ label = "SS(a)" ];
  LR_2 -> LR_4 [ label = "S(A)" ];
  LR_5 -> LR_7 [ label = "S(b)" ];
  LR_5 -> LR_5 [ label = "S(a)" ];
  LR_6 -> LR_6 [ label = "S(b)" ];
  LR_6 -> LR_5 [ label = "S(a)" ];
  LR_7 -> LR_8 [ label = "S(b)" ];
  LR_7 -> LR_5 [ label = "S(a)" ];
  LR_8 -> LR_6 [ label = "S(b)" ];
  LR_8 -> LR_5 [ label = "S(a)" ];
}`,
    k8s: `digraph k8s {
  rankdir=LR; node [shape=box, style="rounded"];
  internet [shape=ellipse, label="Internet"];
  subgraph cluster_cluster { label="EKS cluster"; color="#326ce5";
    subgraph cluster_ingress { label="ingress-nginx"; color="#a78bfa"; ingress [label="Ingress\\nController"]; }
    subgraph cluster_app { label="namespace: shop"; color="#34d399";
      web [label="web\\nDeployment ×3"]; api [label="api\\nDeployment ×4"]; worker [label="worker\\nDeployment ×2"];
      cfg [shape=note, label="ConfigMap"]; sec [shape=note, label="Secret", color="#f59e0b"];
    }
    subgraph cluster_data { label="namespace: data"; color="#38bdf8";
      redis [shape=cylinder]; queue [shape=cylinder, label="RabbitMQ"];
    }
  }
  rds [shape=cylinder, label="RDS\\nPostgres", color="#ff9900"];
  internet -> ingress [penwidth=2];
  ingress -> web; ingress -> api;
  web -> api [style=dashed, label="SSR fetch"];
  api -> redis; api -> queue; queue -> worker; worker -> rds; api -> rds [color="#ff9900"];
  cfg -> api [style=dotted, arrowhead=none]; sec -> api [style=dotted]; sec -> worker [style=dotted];
}`,
};
type Sample = keyof typeof SAMPLES;

export default function DotViewer() {
    const [sample, setSample] = useState<Sample | 'custom'>('clusters');
    const [text, setText] = useState(SAMPLES.clusters);
    const [flow, setFlow] = useState(true);
    const parsed = useMemo(() => tryParseDot(text), [text]);
    const graph = 'graph' in parsed && parsed.graph ? parsed.graph : null;

    return (
        <div style={{ position: 'absolute', inset: 0, display: 'flex' }}>
            <div style={{ flex: 1, position: 'relative' }}>
                {graph && <Viewer key={text} dot={graph} flow={flow} />}
            </div>
            <div style={{ width: 380, borderLeft: `1px solid ${C.border}`, display: 'flex', flexDirection: 'column', background: '#0c0c0f' }}>
                <div style={{ padding: 10, display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', borderBottom: `1px solid ${C.border}` }}>
                    <Segmented value={sample} onChange={(s) => { setSample(s); if (s !== 'custom') setText(SAMPLES[s]); }}
                        options={[['clusters', 'Clusters'], ['fsm', 'State machine'], ['k8s', 'K8s'], ['custom', 'Yours']] as const} />
                    <Btn active={flow} onClick={() => setFlow((f) => !f)}>Flow</Btn>
                </div>
                <textarea
                    value={text}
                    onChange={(e) => { setText(e.target.value); setSample('custom'); }}
                    spellCheck={false}
                    style={{ flex: 1, resize: 'none', background: 'transparent', color: C.text, border: 'none', outline: 'none', padding: 12, fontFamily: 'ui-monospace, monospace', fontSize: 12, lineHeight: 1.5 }}
                />
                {'error' in parsed && parsed.error && (
                    <div style={{ padding: 10, color: '#fca5a5', fontSize: 12, borderTop: `1px solid ${C.border}`, fontFamily: 'ui-monospace, monospace' }}>
                        {parsed.error.message}
                    </div>
                )}
            </div>
        </div>
    );
}

function Viewer({ dot, flow }: { dot: NonNullable<Extract<ReturnType<typeof tryParseDot>, { graph: unknown }>['graph']>; flow: boolean }) {
    const initial = useMemo(() => dotToGraph(dot), [dot]);
    const graph = useGraphState(() => initial);
    const compound = useCompoundView(graph.nodes, graph.edges);
    const edges = useMemo(() => (flow
        ? compound.edges.map((e) => ({ ...e, data: { ...e.data, animation: { kind: 'particles' as const, speed: 70, size: 2.2 } } }))
        : compound.edges), [compound.edges, flow]);
    const focus = useFocus(compound.nodes, edges, { ignore: (n) => n.type === 'dot-cluster', keep: (n) => n.type === 'dot-cluster' });
    return (
        <KGraphCanvas
            nodes={focus.nodes}
            edges={focus.edges}
            onNodesChange={graph.onNodesChange}
            onEdgesChange={graph.onEdgesChange}
            nodeTypes={dotNodeTypes}
            edgeTypes={{ default: AnimatedEdge }}
            defaultEdgeOptions={{ anchor: 'floating' }}
            layoutOptions={{ direction: initial.direction, animate: true }}
            nodesConnectable={false}
            contextMenu
            fitView={{ padding: 0.1 }}
            {...focus.handlers}
        >
            <Overlay style={{ top: 12, left: 12 }}>
                <Bar>
                    <strong style={{ color: C.accent }}>{dot.id ?? (dot.directed ? 'digraph' : 'graph')}</strong>
                    <span style={{ color: C.muted }}>{dot.nodes.length} nodes · {dot.edges.length} edges · {dot.subgraphs.filter((s) => s.cluster).length} clusters</span>
                    <Sep />
                    <Btn onClick={() => compound.collapseAll()}>Fold clusters</Btn>
                    <Btn onClick={() => compound.expandAll()}>Unfold</Btn>
                </Bar>
            </Overlay>
            <Overlay style={{ bottom: 12, left: 12 }}>
                <Panel><span style={{ color: C.faint }}>hover to trace · right-click → organize · drag a cluster by its title</span></Panel>
            </Overlay>
        </KGraphCanvas>
    );
}
