import React, { useCallback, useState } from 'react';
import { applyEdgeChanges, applyNodeChanges, type EdgeChange, type KGraphEdge, type KGraphNode, type NodeChange } from '@quantumwake/kgraph';

/** Shared bits for the demos: graph state and a small dark control kit. */
export function useGraphState(initial: () => { nodes: KGraphNode[]; edges: KGraphEdge[] }) {
    const [state, setState] = useState(initial);
    const onNodesChange = useCallback((changes: NodeChange[]) => setState((s) => ({ ...s, nodes: applyNodeChanges(changes, s.nodes) })), []);
    const onEdgesChange = useCallback((changes: EdgeChange[]) => setState((s) => ({ ...s, edges: applyEdgeChanges(changes, s.edges) })), []);
    return { ...state, setState, onNodesChange, onEdgesChange };
}

export const C = {
    bg: '#09090b', panel: 'rgba(17,17,19,0.92)', border: '#27272a', text: '#e4e4e7', muted: '#a1a1aa', faint: '#71717a',
    accent: '#a78bfa', accentBg: '#2e1065',
};

export const Bar: React.FC<{ children: React.ReactNode; style?: React.CSSProperties }> = ({ children, style }) => (
    <div style={{
        display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', padding: '8px 10px', background: C.panel,
        border: `1px solid ${C.border}`, borderRadius: 10, backdropFilter: 'blur(8px)', fontSize: 12, color: C.text, ...style,
    }}>{children}</div>
);

export const Btn: React.FC<React.ButtonHTMLAttributes<HTMLButtonElement> & { active?: boolean }> = ({ active, style, ...rest }) => (
    <button
        type="button"
        {...rest}
        style={{
            padding: '5px 10px', borderRadius: 6, cursor: rest.disabled ? 'default' : 'pointer', fontSize: 12,
            border: `1px solid ${active ? C.accent : C.border}`, background: active ? C.accentBg : '#18181b',
            color: active ? '#ede9fe' : rest.disabled ? C.faint : C.text, whiteSpace: 'nowrap', ...style,
        }}
    />
);

export function Segmented<T extends string>({ value, options, onChange, label }: {
    value: T; options: ReadonlyArray<readonly [T, string]>; onChange: (v: T) => void; label?: string;
}) {
    return (
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            {label && <span style={{ color: C.faint }}>{label}</span>}
            <div style={{ display: 'flex', border: `1px solid ${C.border}`, borderRadius: 7, overflow: 'hidden' }}>
                {options.map(([v, text]) => (
                    <button
                        type="button"
                        key={v}
                        onClick={() => onChange(v)}
                        style={{
                            padding: '5px 9px', border: 'none', cursor: 'pointer', fontSize: 12,
                            background: v === value ? C.accentBg : '#18181b', color: v === value ? '#ede9fe' : C.muted,
                        }}
                    >{text}</button>
                ))}
            </div>
        </div>
    );
}

export const Sep = () => <div style={{ width: 1, alignSelf: 'stretch', background: C.border }} />;

export const Panel: React.FC<{ children: React.ReactNode; style?: React.CSSProperties }> = ({ children, style }) => (
    <div style={{
        background: C.panel, border: `1px solid ${C.border}`, borderRadius: 10, padding: 12, fontSize: 12, color: C.text,
        backdropFilter: 'blur(8px)', ...style,
    }}>{children}</div>
);

export const Legend: React.FC<{ items: Array<[string, string]> }> = ({ items }) => (
    <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
        {items.map(([color, label]) => (
            <span key={label} style={{ display: 'inline-flex', alignItems: 'center', gap: 5, color: C.muted }}>
                <span style={{ width: 8, height: 8, borderRadius: 2, background: color }} />{label}
            </span>
        ))}
    </div>
);

/** Absolutely positioned overlay inside the canvas (stops the canvas from treating clicks as pane clicks). */
export const Overlay: React.FC<{ children: React.ReactNode; style: React.CSSProperties }> = ({ children, style }) => (
    <div
        style={{ position: 'absolute', zIndex: 20, ...style }}
        onMouseDown={(e) => e.stopPropagation()}
        onClick={(e) => e.stopPropagation()}
        onWheel={(e) => e.stopPropagation()}
        onContextMenu={(e) => e.stopPropagation()}
    >{children}</div>
);
