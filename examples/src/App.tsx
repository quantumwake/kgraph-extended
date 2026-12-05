import { useState } from 'react';
import TerraformExplorer from '../demos/TerraformExplorer';
import NetworkLive from '../demos/NetworkLive';
import LayoutGallery from '../demos/LayoutGallery';
import DotViewer from '../demos/DotViewer';

const demos = [
    { id: 'terraform', label: 'Terraform Explorer', hint: 'modules · plan · apply order', component: TerraformExplorer },
    { id: 'network', label: 'Live Network', hint: 'force simulation · traffic', component: NetworkLive },
    { id: 'layouts', label: 'Layout Gallery', hint: '7 layouts, animated', component: LayoutGallery },
    { id: 'dot', label: 'Graphviz DOT', hint: 'paste any digraph', component: DotViewer },
] as const;

export default function App() {
    const [active, setActive] = useState<(typeof demos)[number]['id']>(() => {
        const hash = window.location.hash.slice(1);
        return demos.some((d) => d.id === hash) ? (hash as (typeof demos)[number]['id']) : 'terraform';
    });
    const Active = demos.find((d) => d.id === active)!.component;

    return (
        <div style={{ display: 'flex', height: '100vh', width: '100vw' }}>
            <nav style={{ width: 228, minWidth: 228, background: '#111113', borderRight: '1px solid #27272a', padding: '16px 0', display: 'flex', flexDirection: 'column', gap: 2 }}>
                <div style={{ padding: '0 16px 2px', fontSize: 13, fontWeight: 700, color: '#a78bfa' }}>kgraph-extended</div>
                <div style={{ padding: '0 16px 14px', fontSize: 11, color: '#71717a' }}>beyond workflows</div>
                {demos.map((d) => (
                    <button
                        key={d.id}
                        type="button"
                        onClick={() => { setActive(d.id); window.location.hash = d.id; }}
                        style={{
                            display: 'block', width: '100%', textAlign: 'left', padding: '8px 16px', border: 'none', cursor: 'pointer',
                            background: active === d.id ? '#1e1b4b' : 'transparent',
                            borderLeft: `2px solid ${active === d.id ? '#7c3aed' : 'transparent'}`,
                        }}
                    >
                        <div style={{ fontSize: 13, color: active === d.id ? '#c4b5fd' : '#d4d4d8' }}>{d.label}</div>
                        <div style={{ fontSize: 11, color: '#71717a', marginTop: 2 }}>{d.hint}</div>
                    </button>
                ))}
            </nav>
            <main style={{ flex: 1, position: 'relative', minWidth: 0 }}>
                <Active key={active} />
            </main>
        </div>
    );
}
