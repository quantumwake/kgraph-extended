import React, { useId } from 'react';
import { getEdgePath, useKGraphTheme, type EdgeComponentProps, type XY } from '@quantumwake/kgraph';

/**
 * AnimatedEdge — an edge that shows motion along it, all in SVG (SMIL), so
 * a thousand of them cost no JavaScript per frame:
 *
 *   particles  dots travelling source → target (traffic, data flow)
 *   dash       marching ants
 *   comet      a bright streak sweeping the edge (a signal, a pulse)
 *   none       a still line
 *
 * Driven by `edge.data.animation` (or `edge.animated: true`, which means
 * `particles`). Stroke, width, dash and an optional label come from
 * `edge.data` too, and `data.focus` (from `focusGraph`) tints it.
 *
 *   data.animation   'particles' | 'dash' | 'comet' | 'none' | AnimationSpec
 *   data.color       stroke colour        data.width   stroke width
 *   data.dash        "4 4"                data.label   text at the middle
 *   data.count       merged-edge count (from collapseGraph) → thicker, labelled ×n
 *   data.focusColor  the trace colour (from focusGraph `colors`); wins over the defaults
 */
export type EdgeAnimationKind = 'particles' | 'dash' | 'comet' | 'none';

export interface AnimationSpec {
    kind: EdgeAnimationKind;
    /** Canvas px per second (default 120). */
    speed?: number;
    /** Particles on the edge at once (default: one per ~90px, 1–6). */
    count?: number;
    /** Particle radius / streak width (default 3). */
    size?: number;
    color?: string;
    /** Run target → source. */
    reverse?: boolean;
}

export interface AnimatedEdgeData {
    animation?: EdgeAnimationKind | AnimationSpec;
    color?: string;
    width?: number;
    dash?: string;
    label?: string;
    count?: number;
    focus?: 'self' | 'upstream' | 'downstream' | 'neighbor';
    focusColor?: string;
}

/** Roughly how long the drawn path is: the polyline through the pivots, a little more for curves. */
function approxLength(points: XY[], curved: boolean): number {
    let len = 0;
    for (let i = 1; i < points.length; i++) len += Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
    return Math.max(1, len * (curved ? 1.15 : 1));
}

/** The trace colours AnimatedEdge draws when focusGraph was given none. */
export const FOCUS_COLORS = { upstream: '#38bdf8', downstream: '#f59e0b', neighbor: '#a78bfa', self: '#f5f5f7' } as const;

export const AnimatedEdge: React.FC<EdgeComponentProps> = (props) => {
    const { sourceX, sourceY, targetX, targetY, waypoints, selected, animated, style, path: pathType } = props;
    const d = (props.data ?? {}) as AnimatedEdgeData;
    const theme = useKGraphTheme();
    const markerId = `kgx-arrow-${useId().replace(/:/g, '')}`;
    const [path, labelX, labelY] = getEdgePath(props);

    const spec: AnimationSpec = typeof d.animation === 'object'
        ? d.animation
        : { kind: d.animation ?? (animated ? 'particles' : 'none') };
    const color = selected ? theme.accentStrong : (d.focus ? d.focusColor ?? (d.focus === 'self' ? theme.accentStrong : FOCUS_COLORS[d.focus]) : undefined) ?? d.color ?? theme.accent;
    const width = (d.width ?? 1.5) + (d.count && d.count > 1 ? Math.min(4, Math.log2(d.count)) : 0) + (selected ? 1 : 0);
    const length = approxLength([{ x: sourceX, y: sourceY }, ...(waypoints ?? []), { x: targetX, y: targetY }], pathType !== 'straight');
    const speed = spec.speed ?? 120;
    const dur = `${(length / speed).toFixed(2)}s`;
    const size = spec.size ?? 3;
    const fx = spec.color ?? color;
    const particles = spec.count ?? Math.max(1, Math.min(6, Math.round(length / 90)));
    const label = d.label ?? (d.count && d.count > 1 ? `×${d.count}` : undefined);

    return (
        <g style={style}>
            <defs>
                <marker id={markerId} viewBox="0 0 12 12" refX="11" refY="6" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                    <path d="M 0 1 L 12 6 L 0 11 z" fill={color} />
                </marker>
            </defs>
            <path d={path} fill="none" stroke="transparent" strokeWidth={16} style={{ cursor: 'pointer' }} />
            <path
                d={path}
                fill="none"
                stroke={color}
                strokeWidth={width}
                strokeOpacity={spec.kind === 'comet' ? 0.45 : 1}
                strokeDasharray={spec.kind === 'dash' ? '6 5' : d.dash}
                markerEnd={`url(#${markerId})`}
                style={{ cursor: 'pointer', transition: 'stroke 150ms' }}
            >
                {spec.kind === 'dash' && (
                    <animate attributeName="stroke-dashoffset" from={spec.reverse ? '-22' : '22'} to="0" dur={`${22 / speed * 4}s`} repeatCount="indefinite" />
                )}
            </path>

            {spec.kind === 'comet' && (
                <path
                    d={path}
                    fill="none"
                    stroke={fx}
                    strokeWidth={width + size / 2}
                    strokeLinecap="round"
                    strokeDasharray={`${Math.min(60, length / 3)} ${length}`}
                    style={{ filter: `drop-shadow(0 0 4px ${fx})`, pointerEvents: 'none' }}
                >
                    <animate
                        attributeName="stroke-dashoffset"
                        from={spec.reverse ? `${-length}` : `${length}`}
                        to={spec.reverse ? `${length}` : `${-Math.min(60, length / 3)}`}
                        dur={dur}
                        repeatCount="indefinite"
                    />
                </path>
            )}

            {spec.kind === 'particles' && Array.from({ length: particles }, (_, i) => (
                <circle key={i} r={size} fill={fx} style={{ pointerEvents: 'none', filter: `drop-shadow(0 0 3px ${fx})` }}>
                    <animateMotion
                        dur={dur}
                        repeatCount="indefinite"
                        path={path}
                        begin={`${(-(length / speed) * i / particles).toFixed(2)}s`}
                        keyPoints={spec.reverse ? '1;0' : '0;1'}
                        keyTimes="0;1"
                        calcMode="linear"
                    />
                </circle>
            ))}

            {label && (
                <g transform={`translate(${labelX}, ${labelY})`} style={{ pointerEvents: 'none' }}>
                    <rect x={-(label.length * 3.4 + 8)} y={-9} width={label.length * 6.8 + 16} height={18} rx={9} fill={theme.surface} stroke={color} strokeWidth={1} />
                    <text textAnchor="middle" dominantBaseline="central" fontSize={10} fontFamily={theme.fontFamily} fill={theme.text}>{label}</text>
                </g>
            )}
        </g>
    );
};

export default AnimatedEdge;
