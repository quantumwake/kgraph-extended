import React from 'react';
import { layoutCompound, useKGraphTheme, type KGraphEdge, type KGraphNode, type LayoutDirection, type NodeComponentProps } from '@quantumwake/kgraph';
import type { DotGraph } from '../dot';
import { GroupFrame } from '../compound/GroupFrame';

/**
 * dot view — any Graphviz graph on the canvas: clusters become groups
 * (nested like they are), nodes keep their shape, colours and labels,
 * edges their colour, style and label, and `rankdir` sets the flow.
 * Attributes the canvas cannot honour are ignored, never an error.
 */
export const DOT_NODE = 'dot-node';
export const DOT_CLUSTER = 'dot-cluster';

export interface DotNodeData {
    label: string;
    shape: string;
    color?: string;
    fill?: string;
    fontColor?: string;
    dashed?: boolean;
    bold?: boolean;
    focus?: string;
}

/** Graphviz label escapes → plain text with newlines; HTML labels lose their markup. */
export function dotLabel(raw: string | undefined, fallback: string): string {
    if (raw === undefined) return fallback;
    if (raw.startsWith('<') && raw.endsWith('>')) {
        return raw.slice(1, -1).replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]*>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').trim();
    }
    return raw.replace(/\\N/g, fallback).replace(/\\[nlr]/g, '\n').replace(/\n$/, '');
}

const RANKDIR: Record<string, LayoutDirection> = { TB: 'TB', BT: 'BT', LR: 'LR', RL: 'RL' };
const styleHas = (attrs: Record<string, string>, word: string) => (attrs.style ?? '').split(/[\s,]+/).includes(word);

export function dotToGraph(dot: DotGraph): { nodes: KGraphNode[]; edges: KGraphEdge[]; direction: LayoutDirection } {
    const direction = RANKDIR[(dot.attrs.rankdir ?? 'TB').toUpperCase()] ?? 'TB';
    const clusters = new Map(dot.subgraphs.filter((s) => s.cluster).map((s) => [s.id, s]));
    /** Nearest enclosing cluster of a subgraph (plain subgraphs only group for rank, not visually). */
    const clusterOf = (sub: string | undefined): string | undefined => {
        const seen = new Set<string>();
        for (let cur = sub; cur && !seen.has(cur); cur = dot.subgraphs.find((s) => s.id === cur)?.parent) {
            seen.add(cur);
            if (clusters.has(cur)) return cur;
        }
        return undefined;
    };

    const nodes: KGraphNode[] = [
        ...[...clusters.values()].map((c): KGraphNode => ({
            id: `cluster:${c.id}`,
            type: DOT_CLUSTER,
            parentId: clusterOf(c.parent) && `cluster:${clusterOf(c.parent)}`,
            position: { x: 0, y: 0 },
            data: {
                label: dotLabel(c.attrs.label, c.id.replace(/^cluster_?/, '')),
                tint: c.attrs.color ?? c.attrs.fillcolor ?? c.attrs.bgcolor,
                dashed: styleHas(c.attrs, 'dashed') || styleHas(c.attrs, 'dotted'),
            },
        })),
        ...dot.nodes.map((n): KGraphNode => {
            const filled = styleHas(n.attrs, 'filled');
            const cluster = clusterOf(n.subgraph);
            return {
                id: n.id,
                type: DOT_NODE,
                parentId: cluster && `cluster:${cluster}`,
                position: { x: 0, y: 0 },
                data: {
                    label: dotLabel(n.attrs.label, n.id),
                    shape: (n.attrs.shape ?? 'ellipse').toLowerCase(),
                    color: n.attrs.color,
                    // Graphviz: a filled node with no colour is light grey, and text is black unless told otherwise.
                    fill: filled ? (n.attrs.fillcolor ?? n.attrs.color ?? 'lightgrey') : undefined,
                    fontColor: n.attrs.fontcolor ?? (filled ? 'black' : undefined),
                    dashed: styleHas(n.attrs, 'dashed') || styleHas(n.attrs, 'dotted'),
                    bold: styleHas(n.attrs, 'bold'),
                } satisfies DotNodeData,
            };
        }),
    ];

    const edges: KGraphEdge[] = dot.edges.map((e) => {
        const back = (e.attrs.dir ?? '') === 'back';
        return {
            id: e.id,
            source: back ? e.target : e.source,
            target: back ? e.source : e.target,
            data: {
                label: e.attrs.label !== undefined ? dotLabel(e.attrs.label, '') : e.attrs.xlabel,
                color: e.attrs.color?.split(':')[0],
                dash: styleHas(e.attrs, 'dashed') ? '6 4' : styleHas(e.attrs, 'dotted') ? '2 3' : undefined,
                width: e.attrs.penwidth ? Number(e.attrs.penwidth) : styleHas(e.attrs, 'bold') ? 2.5 : undefined,
                animation: 'none',
            },
            hidden: styleHas(e.attrs, 'invis'),
        };
    });

    const sizeOf = (n: KGraphNode) => {
        const lines = String(n.data.label).split('\n');
        const w = Math.max(...lines.map((l) => l.length)) * 7.4 + 36;
        return { width: Math.max(80, w), height: Math.max(40, lines.length * 17 + 20) };
    };
    const layout = layoutCompound(
        nodes.map((n) => ({ id: n.id, parentId: n.parentId, ...(n.type === DOT_NODE ? sizeOf(n) : { width: 160, height: 60 }) })),
        edges.filter((e) => !e.hidden),
        { direction, nodeGap: 32, layerGap: 64 },
    );
    return {
        nodes: nodes.map((n) => ({ ...n, position: layout.positions[n.id] ?? n.position, ...layout.sizes?.[n.id] })),
        edges,
        direction,
    };
}

/** CSS for a Graphviz shape; the shapes the canvas has no outline for fall back to a box. */
function shapeStyle(shape: string): React.CSSProperties {
    switch (shape) {
        case 'ellipse': case 'oval': return { borderRadius: '50%', padding: '10px 22px' };
        case 'circle': case 'doublecircle': case 'point': return { borderRadius: '50%', aspectRatio: '1', display: 'grid', placeItems: 'center', padding: 12 };
        case 'diamond': return { clipPath: 'polygon(50% 0, 100% 50%, 50% 100%, 0 50%)', padding: '18px 34px' };
        case 'hexagon': return { clipPath: 'polygon(12% 0, 88% 0, 100% 50%, 88% 100%, 12% 100%, 0 50%)', padding: '10px 26px' };
        case 'parallelogram': return { clipPath: 'polygon(12% 0, 100% 0, 88% 100%, 0 100%)', padding: '10px 26px' };
        case 'cylinder': return { borderRadius: '50% / 14px', padding: '16px 18px' };
        case 'note': case 'tab': case 'folder': case 'component': return { borderRadius: 2, padding: '10px 16px', borderTopRightRadius: 10 };
        case 'plaintext': case 'plain': case 'none': return { border: 'none', background: 'transparent', padding: 4 };
        case 'record': case 'mrecord': return { borderRadius: shape === 'mrecord' ? 10 : 2, padding: '8px 14px' };
        default: return { borderRadius: 4, padding: '10px 16px' };
    }
}

export const DotShapeNode: React.FC<NodeComponentProps> = ({ data, selected }) => {
    const d = data as DotNodeData;
    const theme = useKGraphTheme();
    const clipped = d.shape === 'diamond' || d.shape === 'hexagon' || d.shape === 'parallelogram';
    const stroke = selected ? theme.accentStrong : d.focus ? '#f5f5f7' : d.color ?? theme.accent;
    const box: React.CSSProperties = {
        border: `${d.bold ? 2.5 : 1.5}px ${d.dashed ? 'dashed' : 'solid'} ${stroke}`,
        background: d.fill ?? theme.nodeBackground,
        color: d.fontColor ?? theme.nodeText,
        fontFamily: theme.fontFamily, fontSize: 13, whiteSpace: 'pre', textAlign: 'center', lineHeight: '17px',
        boxSizing: 'border-box',
        ...shapeStyle(d.shape),
        ...(d.shape === 'doublecircle' ? { outline: `1.5px solid ${stroke}`, outlineOffset: 3 } : {}),
    };
    // A clipped shape loses its border to the clip: draw the outline as a backdrop instead.
    if (clipped) {
        return (
            <div style={{ position: 'relative', filter: `drop-shadow(0 0 0.75px ${stroke}) drop-shadow(0 0 0.75px ${stroke})` }}>
                <div style={{ ...box, border: 'none' }}>{d.label}</div>
            </div>
        );
    }
    return <div style={box}>{d.label}</div>;
};

export const DotClusterNode: React.FC<NodeComponentProps> = (props) => <GroupFrame {...props} />;

export const dotNodeTypes = { [DOT_NODE]: DotShapeNode, [DOT_CLUSTER]: DotClusterNode };
