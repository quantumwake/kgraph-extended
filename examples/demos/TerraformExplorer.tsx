import { useEffect, useMemo, useRef, useState } from 'react';
import {
    KGraphCanvas, useKGraphContext, type ContextMenuBuilder, type KGraphEdge, type KGraphNode, type LayoutFunction,
} from '@quantumwake/kgraph';
import {
    AnimatedEdge, PLAN_STYLES, TERRAFORM_SAMPLE, TERRAFORM_SAMPLE_LEGACY, TF_MODULE, forceLayout, parseTerraformGraph,
    playbackGraph, radialLayout, terraformNodeTypes, terraformToGraph, topologicalLevels, treeLayout, useCompoundView,
    useFocus, usePlayback, type FocusMode, type PlanAction, type TerraformGraph, type TerraformNodeData,
} from '@quantumwake/kgraph-extended';
import { Bar, Btn, C, Legend, Overlay, Panel, Segmented, Sep, useGraphState } from './ui';

/**
 * Terraform Explorer — `terraform graph` output as a living map: modules
 * as foldable groups, hover anything to see what it needs (blue) and what
 * needs it (amber), overlay a plan, and play the apply order stage by stage.
 */
const edgeTypes = { default: AnimatedEdge };
const isModule = (n: KGraphNode) => n.type === TF_MODULE;

type Source = 'modern' | 'legacy' | 'custom';
type LayoutChoice = 'layered-lr' | 'layered-tb' | 'tree' | 'radial' | 'force';

const LAYOUTS: Record<LayoutChoice, { label: string; layout?: LayoutFunction<any>; direction?: 'LR' | 'TB' }> = {
    'layered-lr': { label: 'Layered →', direction: 'LR' },
    'layered-tb': { label: 'Layered ↓', direction: 'TB' },
    tree: { label: 'Tree', layout: treeLayout, direction: 'LR' },
    radial: { label: 'Radial', layout: radialLayout },
    force: { label: 'Force', layout: forceLayout },
};

/** A plausible plan for the sample: data sources read, a few changes, the rest new. */
function samplePlan(tf: TerraformGraph): Record<string, PlanAction> {
    const out: Record<string, PlanAction> = {};
    tf.items.forEach((item, i) => {
        if (item.kind === 'data') out[item.id] = 'read';
        else if (item.kind !== 'resource') return;
        else if (/eks_node_group|launch_template/.test(item.type ?? '')) out[item.id] = 'replace';
        else if (/security_group|iam_role_policy|helm_release/.test(item.type ?? '')) out[item.id] = 'update';
        else if (i % 11 === 7) out[item.id] = 'delete';
        else out[item.id] = 'create';
    });
    return out;
}

export default function TerraformExplorer() {
    const [source, setSource] = useState<Source>('modern');
    const [custom, setCustom] = useState('');
    const [editing, setEditing] = useState(false);
    const [showPlan, setShowPlan] = useState(false);
    const [providers, setProviders] = useState(false);

    const text = source === 'modern' ? TERRAFORM_SAMPLE : source === 'legacy' ? TERRAFORM_SAMPLE_LEGACY : custom;
    const parsed = useMemo(() => {
        try {
            return { tf: parseTerraformGraph(text, { providers }) };
        } catch (e) {
            return { error: e instanceof Error ? e.message : String(e) };
        }
    }, [text, providers]);

    const plan = useMemo(() => (parsed.tf ? samplePlan(parsed.tf) : undefined), [parsed]);

    return (
        <div style={{ position: 'absolute', inset: 0 }}>
            {parsed.tf ? (
                <Explorer
                    key={`${source}:${providers}:${source === 'custom' ? custom.length : ''}`}
                    tf={parsed.tf}
                    actions={showPlan ? plan : undefined}
                />
            ) : (
                <div style={{ padding: 80, color: '#fca5a5', fontFamily: 'ui-monospace, monospace', fontSize: 12 }}>Could not read that graph: {parsed.error}</div>
            )}

            <Overlay style={{ top: 12, left: 12 }}>
                <Bar>
                    <strong style={{ color: C.accent }}>terraform graph</strong>
                    <Segmented value={source} onChange={(v) => { if (v === 'custom') setEditing(true); setSource(v); }}
                        options={[['modern', 'TF ≥ 1.7'], ['legacy', 'TF ≤ 1.6'], ['custom', 'Paste…']] as const} />
                    <Sep />
                    <Btn active={showPlan} onClick={() => setShowPlan((v) => !v)}>Plan overlay</Btn>
                    <Btn active={providers} onClick={() => setProviders((v) => !v)}>Providers</Btn>
                </Bar>
            </Overlay>

            {editing && (
                <Overlay style={{ top: 64, left: 12, width: 520 }}>
                    <Panel>
                        <div style={{ marginBottom: 6, color: C.muted }}>
                            Paste the output of <code>terraform graph</code> (or <code>terraform graph -type=plan</code>):
                        </div>
                        <textarea
                            value={custom}
                            onChange={(e) => setCustom(e.target.value)}
                            spellCheck={false}
                            placeholder={'digraph G {\n  rankdir = "RL";\n  ...'}
                            style={{ width: '100%', height: 260, background: '#0b0b0e', color: C.text, border: `1px solid ${C.border}`, borderRadius: 6, padding: 8, fontFamily: 'ui-monospace, monospace', fontSize: 11 }}
                        />
                        <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
                            <Btn onClick={() => setEditing(false)}>Done</Btn>
                            <Btn onClick={() => { setCustom(TERRAFORM_SAMPLE_LEGACY); }}>Load an example</Btn>
                        </div>
                    </Panel>
                </Overlay>
            )}
        </div>
    );
}

function Explorer({ tf, actions }: { tf: TerraformGraph; actions?: Record<string, PlanAction> }) {
    const graph = useGraphState(() => terraformToGraph(tf, { direction: 'TB' }));
    // The plan is an overlay on the same layout, not a new graph.
    const planned = useMemo(() => (actions
        ? graph.nodes.map((n) => (actions[n.id] ? { ...n, data: { ...n.data, action: actions[n.id] } } : n))
        : graph.nodes), [graph.nodes, actions]);
    const compound = useCompoundView(planned, graph.edges);
    const [mode, setMode] = useState<FocusMode>('lineage');

    // Apply order: each stage is everything whose dependencies are all done.
    const stages = useMemo(() => topologicalLevels(tf.items.map((i) => i.id), graph.edges), [tf, graph.edges]);
    const playback = usePlayback(stages, { interval: 650 });
    const played = playbackGraph(compound.nodes, compound.edges, playback);
    const focus = useFocus(played.nodes, played.edges, { mode, ignore: isModule, keep: isModule });

    const selected = focus.pinned ? tf.items.find((i) => i.id === focus.pinned) : undefined;
    const contextMenu: ContextMenuBuilder = (target, defaults) => {
        if (target.kind === 'node' && isModule(target.node)) {
            const id = target.node.id;
            return [
                { label: compound.collapsed.has(id) ? 'Expand module' : 'Collapse module', onSelect: () => compound.toggle(id) },
                { type: 'separator' },
                ...defaults,
            ];
        }
        if (target.kind === 'node') {
            const id = target.node.id;
            return [
                { label: 'Focus lineage', onSelect: () => { setMode('lineage'); focus.pin(id); } },
                { label: 'What does it need?', onSelect: () => { setMode('upstream'); focus.pin(id); } },
                { label: 'What needs it?', onSelect: () => { setMode('downstream'); focus.pin(id); } },
                { type: 'separator' },
                ...defaults,
            ];
        }
        return [
            { label: 'Collapse all modules', onSelect: () => compound.collapseAll() },
            { label: 'Expand all modules', onSelect: () => compound.expandAll() },
            { type: 'separator' },
            ...defaults,
        ];
    };

    return (
        <KGraphCanvas
            nodes={focus.nodes}
            edges={focus.edges}
            onNodesChange={graph.onNodesChange}
            onEdgesChange={graph.onEdgesChange}
            nodeTypes={terraformNodeTypes}
            edgeTypes={edgeTypes}
            defaultEdgeOptions={{ anchor: 'floating', path: 'bezier' }}
            nodesConnectable={false}
            contextMenu={contextMenu}
            layoutOptions={{ direction: 'TB', nodeGap: 24, layerGap: 64, animate: true }}
            fitView={{ padding: 0.08 }}
            {...focus.handlers}
            miniMap={{ nodeColor: (n) => (isModule(n) ? 'transparent' : '#52525b') }}
        >
            <Toolbar compound={compound} playback={playback} mode={mode} setMode={setMode} />
            <Overlay style={{ bottom: 12, left: 12 }}>
                <Panel style={{ display: 'grid', gap: 8 }}>
                    <Legend items={[['#38bdf8', 'needs (upstream)'], ['#f59e0b', 'needed by (downstream)'], ['#22c55e', 'applied']]} />
                    {actions && <Legend items={Object.values(PLAN_STYLES).map((p) => [p.color, `${p.symbol} ${p.label}`] as [string, string])} />}
                    <div style={{ color: C.faint }}>hover to trace · click to pin · right-click for more · drag a module by its title</div>
                </Panel>
            </Overlay>
            {selected && <Details id={selected.id} tf={tf} edges={graph.edges} onClose={() => focus.pin(null)} />}
        </KGraphCanvas>
    );
}

function Toolbar({ compound, playback, mode, setMode }: {
    compound: ReturnType<typeof useCompoundView>;
    playback: ReturnType<typeof usePlayback>;
    mode: FocusMode;
    setMode: (m: FocusMode) => void;
}) {
    const ctx = useKGraphContext();
    const [layout, setLayout] = useState<LayoutChoice>('layered-tb');
    const choose = (choice: LayoutChoice) => {
        setLayout(choice);
        const spec = LAYOUTS[choice];
        ctx.organize({ layout: spec.layout, direction: spec.direction ?? 'TB', animate: 600 });
    };

    // Folding or unfolding changes what there is to lay out: re-run the current layout
    // once the new chips / members have been measured (two frames on).
    const latestRef = useRef({ ctx, layout });
    useEffect(() => { latestRef.current = { ctx, layout }; });
    const foldedRef = useRef(compound.collapsed);
    useEffect(() => {
        if (foldedRef.current === compound.collapsed) return;
        foldedRef.current = compound.collapsed;
        let raf = requestAnimationFrame(() => {
            raf = requestAnimationFrame(() => {
                const { ctx: c, layout: l } = latestRef.current;
                c.organize({ layout: LAYOUTS[l].layout, direction: LAYOUTS[l].direction ?? 'TB', animate: 500 });
            });
        });
        return () => cancelAnimationFrame(raf);
    }, [compound.collapsed]);
    const stage = playback.step;
    const total = playback.stages.length;
    return (
        <Overlay style={{ top: 60, left: 12, right: 12 }}>
            <Bar style={{ width: 'fit-content' }}>
                <Segmented label="Layout" value={layout} onChange={choose}
                    options={Object.entries(LAYOUTS).map(([k, v]) => [k as LayoutChoice, v.label] as const)} />
                <Sep />
                <Segmented label="Trace" value={mode} onChange={setMode}
                    options={[['lineage', 'Both'], ['upstream', 'Needs'], ['downstream', 'Needed by'], ['neighbors', 'Adjacent']] as const} />
                <Sep />
                <Btn onClick={() => compound.collapseAll()}>Fold modules</Btn>
                <Btn onClick={() => compound.expandAll()}>Unfold</Btn>
                <Sep />
                <Btn active={playback.playing} onClick={playback.playing ? playback.pause : playback.play}>
                    {playback.playing ? '❚❚ Pause' : '▶ Apply order'}
                </Btn>
                <Btn onClick={playback.prev} disabled={stage < 0}>‹</Btn>
                <Btn onClick={playback.next} disabled={stage >= total}>›</Btn>
                <Btn onClick={playback.reset} disabled={stage < 0}>Reset</Btn>
                <span style={{ color: C.muted, fontVariantNumeric: 'tabular-nums', minWidth: 120 }}>
                    {stage < 0 ? `${total} stages` : stage >= total ? 'applied ✓' : `stage ${stage + 1} / ${total} · ${playback.stages[stage].length} in parallel`}
                </span>
            </Bar>
        </Overlay>
    );
}

function Details({ id, tf, edges, onClose }: { id: string; tf: TerraformGraph; edges: KGraphEdge[]; onClose: () => void }) {
    const ctx = useKGraphContext();
    const item = tf.items.find((i) => i.id === id)!;
    const needs = edges.filter((e) => e.target === id).map((e) => e.source);
    const neededBy = edges.filter((e) => e.source === id).map((e) => e.target);
    const node = ctx.nodes.find((n) => n.id === id);
    const action = (node?.data as TerraformNodeData | undefined)?.action;
    const row = (k: string, v: React.ReactNode) => (
        <div style={{ display: 'grid', gridTemplateColumns: '72px 1fr', gap: 8 }}>
            <span style={{ color: C.faint }}>{k}</span><span style={{ wordBreak: 'break-all' }}>{v}</span>
        </div>
    );
    const list = (ids: string[]) => ids.length === 0 ? <span style={{ color: C.faint }}>—</span> : (
        <div style={{ display: 'grid', gap: 2 }}>
            {ids.map((x) => (
                <button key={x} type="button" onClick={() => ctx.fitView({ nodes: [x], duration: 500, maxZoom: 1.2 })}
                    style={{ all: 'unset', cursor: 'pointer', color: '#c4b5fd', fontFamily: 'ui-monospace, monospace', fontSize: 11 }}>{x}</button>
            ))}
        </div>
    );
    return (
        <Overlay style={{ top: 112, right: 12, width: 320 }}>
            <Panel style={{ display: 'grid', gap: 8 }}>
                <div style={{ display: 'flex', alignItems: 'center' }}>
                    <strong style={{ fontFamily: 'ui-monospace, monospace', fontSize: 12, wordBreak: 'break-all' }}>{item.id}</strong>
                    <button type="button" onClick={onClose} style={{ all: 'unset', cursor: 'pointer', marginLeft: 'auto', color: C.muted, paddingLeft: 8 }}>✕</button>
                </div>
                {row('kind', item.kind)}
                {item.type && row('type', <code>{item.type}</code>)}
                {item.provider && row('provider', item.provider)}
                {row('module', item.module.length ? item.module.join(' › ') : 'root')}
                {action && row('plan', <span style={{ color: PLAN_STYLES[action]?.color }}>{PLAN_STYLES[action]?.label ?? action}</span>)}
                {row(`needs (${needs.length})`, list(needs))}
                {row(`needed by (${neededBy.length})`, list(neededBy))}
            </Panel>
        </Overlay>
    );
}
