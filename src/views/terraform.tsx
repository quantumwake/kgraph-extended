import React from 'react';
import { layoutCompound, useKGraphTheme, type KGraphEdge, type KGraphNode, type LayoutDirection, type NodeComponentProps } from '@quantumwake/kgraph';
import type { PlanAction, TerraformGraph, TerraformItem } from '../terraform';
import { transitiveReduction } from '../graph/algorithms';
import { GroupFrame } from '../compound/GroupFrame';
import { injectStyles } from '../styles/inject';
import { KIND_COLORS, MODULE_TINTS, PLAN_STYLES, PROVIDER_NAMES, providerColor } from './providers';

/**
 * terraform view — a parsed `terraform graph` as kgraph nodes and edges:
 * one group per module (nested like the modules are), one card per
 * resource, data source, variable, local and output, laid out up front so
 * the first frame is already organised.
 *
 * Edges run in apply order by default (dependency → dependent: what is
 * created first points at what needs it), the way a pipeline reads; pass
 * `flow: 'dependency'` for Terraform's own direction.
 */
export interface TerraformViewOptions {
    flow?: 'apply' | 'dependency';
    /** Layout direction (default 'LR'). */
    direction?: LayoutDirection;
    /** From `parsePlanActions`: badge each item with what the plan does to it. */
    actions?: Record<string, PlanAction>;
    /**
     * Drop dependencies a longer chain already implies (default true).
     * `terraform graph` bridges through providers and variables, so without
     * this every resource also points straight at, say, `var.region`.
     */
    reduce?: boolean;
}

export interface TerraformNodeData {
    item: TerraformItem;
    action?: PlanAction;
    status?: 'pending' | 'active' | 'done';
    focus?: 'self' | 'upstream' | 'downstream' | 'neighbor';
}

export const TF_ITEM = 'tf-item';
export const TF_MODULE = 'tf-module';

const ITEM_SIZE = { width: 220, height: 54 };
const PILL_SIZE = { width: 170, height: 34 };
const isPill = (item: TerraformItem) => item.kind === 'variable' || item.kind === 'output' || item.kind === 'local';

export function terraformToGraph(tf: TerraformGraph, options: TerraformViewOptions = {}): { nodes: KGraphNode[]; edges: KGraphEdge[] } {
    const { flow = 'apply', direction = 'LR', actions, reduce = true } = options;
    const moduleId = (path: string[]) => (path.length ? `module.${path.join('.module.')}` : undefined);
    const counts = new Map<string, number>();
    for (const item of tf.items) {
        for (let i = 1; i <= item.module.length; i++) {
            const id = moduleId(item.module.slice(0, i))!;
            counts.set(id, (counts.get(id) ?? 0) + 1);
        }
    }

    const nodes: KGraphNode[] = [
        ...tf.modules.map((m): KGraphNode => ({
            id: m.id,
            type: TF_MODULE,
            parentId: m.parent,
            position: { x: 0, y: 0 },
            data: {
                label: `module.${m.name}`,
                subtitle: `${counts.get(m.id) ?? 0} items`,
                tint: MODULE_TINTS[(m.path.length - 1) % MODULE_TINTS.length],
                path: m.path,
            },
        })),
        ...tf.items.map((item): KGraphNode => ({
            id: item.id,
            type: TF_ITEM,
            parentId: moduleId(item.module),
            position: { x: 0, y: 0 },
            data: { item, action: actions?.[item.id] } satisfies TerraformNodeData,
        })),
    ];
    const edges: KGraphEdge[] = (reduce ? transitiveReduction(tf.edges) : tf.edges).map((e) => (flow === 'apply'
        ? { id: e.id, source: e.target, target: e.source }
        : { id: e.id, source: e.source, target: e.target }));

    // Lay out up front with estimated sizes; `organize()` refines once measured.
    const byId = new Map(tf.items.map((i) => [i.id, i]));
    const layout = layoutCompound(
        nodes.map((n) => {
            const item = byId.get(n.id);
            const size = item ? (isPill(item) ? PILL_SIZE : ITEM_SIZE) : { width: 200, height: 80 };
            return { id: n.id, parentId: n.parentId, ...size };
        }),
        edges,
        { direction, nodeGap: 24, layerGap: 64 },
    );
    return {
        nodes: nodes.map((n) => ({ ...n, position: layout.positions[n.id] ?? n.position, ...layout.sizes?.[n.id] })),
        edges,
    };
}

const FOCUS_RING = { upstream: '#38bdf8', downstream: '#f59e0b', neighbor: '#a78bfa', self: '#f5f5f7' } as const;

/** A resource / data source card, or a variable / local / output pill. */
export const TerraformNode: React.FC<NodeComponentProps> = ({ data, selected }) => {
    injectStyles();
    const d = data as TerraformNodeData;
    const theme = useKGraphTheme();
    const { item } = d;
    const plan = d.action && d.action !== 'no-op' ? PLAN_STYLES[d.action] : undefined;
    const ring = selected ? theme.accentStrong : d.focus ? FOCUS_RING[d.focus] : d.status === 'done' ? '#22c55e' : undefined;
    const status: React.CSSProperties = d.status === 'pending' ? { opacity: 0.45 } : {};
    const pulse = d.status === 'active' ? { className: 'kgx-active', style: { ['--kgx-pulse' as string]: '#60a5fa' } } : {};

    if (isPill(item)) {
        const tint = KIND_COLORS[item.kind as keyof typeof KIND_COLORS];
        const prefix = item.kind === 'variable' ? 'var' : item.kind;
        return (
            <div
                {...pulse}
                style={{
                    ...pulse.style, ...status,
                    display: 'flex', alignItems: 'center', gap: 6, height: PILL_SIZE.height, boxSizing: 'border-box',
                    padding: '0 12px', borderRadius: 999, maxWidth: 260,
                    border: `1.5px solid ${ring ?? tint + '99'}`, background: theme.nodeBackground,
                    fontFamily: theme.fontFamily, fontSize: 12, color: theme.nodeText, transition: 'border-color 150ms, opacity 200ms',
                }}
            >
                <span style={{ color: tint, fontFamily: 'ui-monospace, monospace', fontSize: 10, fontWeight: 700 }}>{prefix}</span>
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{item.name}</span>
                {d.status === 'done' && <span style={{ color: '#22c55e', marginLeft: 'auto' }}>✓</span>}
            </div>
        );
    }

    const color = item.kind === 'provider' ? KIND_COLORS.provider : providerColor(item.provider);
    const isData = item.kind === 'data';
    return (
        <div
            {...pulse}
            style={{
                ...pulse.style, ...status,
                position: 'relative', display: 'flex', width: ITEM_SIZE.width, minHeight: ITEM_SIZE.height, boxSizing: 'border-box',
                borderRadius: 8, overflow: 'hidden', background: theme.nodeBackground,
                border: `1.5px ${isData ? 'dashed' : 'solid'} ${ring ?? color + '66'}`,
                boxShadow: selected ? `0 0 0 3px ${color}33` : '0 1px 2px rgba(0,0,0,.35)',
                fontFamily: theme.fontFamily, color: theme.nodeText, transition: 'border-color 150ms, opacity 200ms',
            }}
        >
            <div style={{ width: 5, background: color, flex: 'none', opacity: isData ? 0.5 : 1 }} />
            <div style={{ padding: '7px 10px', minWidth: 0, flex: 1 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 10, color: theme.textMuted }}>
                    <span style={{
                        padding: '0 5px', borderRadius: 4, background: color + '26', color, fontWeight: 700, letterSpacing: '0.02em',
                    }}>{isData ? 'data' : item.kind === 'provider' ? 'provider' : (PROVIDER_NAMES[item.provider ?? ''] ?? item.provider ?? 'res')}</span>
                    <span style={{ fontFamily: 'ui-monospace, monospace', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {item.type}
                    </span>
                </div>
                <div style={{ fontSize: 13, fontWeight: 600, marginTop: 3, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {item.name}
                </div>
            </div>
            {plan && (
                <div title={plan.label} style={{
                    position: 'absolute', top: 6, right: 6, width: 18, height: 18, borderRadius: 999, display: 'grid', placeItems: 'center',
                    background: plan.color, color: '#0b0b0f', fontWeight: 800, fontSize: 13, lineHeight: 1,
                }}>{plan.symbol}</div>
            )}
            {d.status === 'done' && !plan && (
                <div className="kgx-pop" style={{ position: 'absolute', top: 6, right: 8, color: '#22c55e', fontSize: 13 }}>✓</div>
            )}
        </div>
    );
};

/** A module as a group frame (fold it with the chevron). */
export const TerraformModuleNode: React.FC<NodeComponentProps> = (props) => (
    <GroupFrame {...props} data={{ ...props.data, icon: <span style={{ color: props.data.tint, fontSize: 12 }}>⬢</span> }} />
);

export const terraformNodeTypes = { [TF_ITEM]: TerraformNode, [TF_MODULE]: TerraformModuleNode };
