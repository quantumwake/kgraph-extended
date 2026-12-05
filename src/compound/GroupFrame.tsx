import React from 'react';
import { useKGraphTheme, type NodeComponentProps } from '@quantumwake/kgraph';
import type { CollapsedData } from './collapse';
import { alpha } from '../styles/color';

/**
 * GroupFrame — the frame of a compound node: a title bar (drag handle,
 * fold toggle, member count) over a tinted body sized by the layout or by
 * `fitGroups` (`width` / `height` props). Folded, it is just a chip.
 *
 *   data.label        "module.network"
 *   data.subtitle     "12 resources"     (default: the member count)
 *   data.icon         ReactNode
 *   data.tint         "#a78bfa"          (default: the theme accent)
 *   data.collapsed / data.descendantCount / data.onToggle — from useCompoundView
 *   data.dashed       draw the frame dashed
 */
export interface GroupFrameData extends CollapsedData {
    label?: string;
    subtitle?: string;
    icon?: React.ReactNode;
    tint?: string;
    dashed?: boolean;
    onToggle?: () => void;
}

const HEADER = 32;

export const GroupFrame: React.FC<NodeComponentProps> = ({ data, selected, width, height }) => {
    const d = data as GroupFrameData;
    const theme = useKGraphTheme();
    const tint = d.tint || theme.accent;
    const count = d.descendantCount ?? 0;
    const subtitle = d.subtitle ?? (count ? `${count}` : undefined);
    const border = selected ? theme.accentStrong : alpha(tint, 0.53);

    const title = (
        <div
            style={{
                pointerEvents: 'auto', cursor: 'grab',
                height: HEADER, boxSizing: 'border-box', display: 'flex', alignItems: 'center', gap: 8, padding: '0 10px',
                fontFamily: theme.fontFamily, fontSize: 12, color: theme.text, whiteSpace: 'nowrap',
            }}
        >
            {d.onToggle && (
                <button
                    type="button"
                    aria-label={d.collapsed ? 'Expand group' : 'Collapse group'}
                    aria-expanded={!d.collapsed}
                    onMouseDown={(e) => e.stopPropagation()}
                    onClick={(e) => { e.stopPropagation(); d.onToggle?.(); }}
                    style={{
                        all: 'unset', cursor: 'pointer', width: 16, height: 16, display: 'grid', placeItems: 'center',
                        borderRadius: 4, color: tint, fontSize: 10, transition: 'transform 150ms',
                        transform: d.collapsed ? 'rotate(-90deg)' : 'none',
                    }}
                >▼</button>
            )}
            {d.icon}
            <span style={{ fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', minWidth: 0 }}>{d.label}</span>
            {subtitle && (
                <span style={{
                    marginLeft: 'auto', paddingLeft: 8, fontSize: 10, color: tint, fontVariantNumeric: 'tabular-nums',
                }}>{subtitle}</span>
            )}
        </div>
    );

    if (d.collapsed) {
        return (
            <div
                className="kgx-pop"
                style={{
                    pointerEvents: 'auto', minWidth: 160, borderRadius: 8, boxSizing: 'border-box',
                    border: `1.5px solid ${border}`, background: `linear-gradient(135deg, ${alpha(tint, 0.2)}, ${theme.nodeBackground} 70%)`,
                    boxShadow: `3px 3px 0 -1px ${theme.background}, 3px 3px 0 0 ${alpha(tint, 0.33)}, 6px 6px 0 -1px ${theme.background}, 6px 6px 0 0 ${alpha(tint, 0.2)}`,
                }}
            >
                {title}
            </div>
        );
    }

    return (
        <div
            style={{
                width, height, boxSizing: 'border-box', borderRadius: 10,
                border: `1.5px ${d.dashed ? 'dashed' : 'solid'} ${border}`,
                background: `linear-gradient(to bottom, ${alpha(tint, 0.15)} 0, ${alpha(tint, 0.15)} ${HEADER}px, ${alpha(tint, 0.05)} ${HEADER}px)`,
                transition: 'border-color 150ms',
            }}
        >
            {title}
        </div>
    );
};

export default GroupFrame;
