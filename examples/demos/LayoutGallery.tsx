import React, { useEffect, useRef, useState } from 'react';
import {
    KGraphCanvas, layoutGraph, useKGraphContext, useKGraphTheme, type KGraphEdge, type KGraphNode, type LayoutFunction, type NodeComponentProps,
} from '@quantumwake/kgraph';
import {
    AnimatedEdge, circleLayout, concentricLayout, forceLayout, gridLayout, radialLayout, treeLayout, useFocus,
} from '@quantumwake/kgraph-extended';
import { Bar, Btn, C, Overlay, Segmented, Sep, useGraphState } from './ui';

/**
 * Layout Gallery — one graph, seven layouts, gliding between them. Every
 * layout is a plain function handed to `organize({ layout, animate })`.
 */
type Algo = 'layered' | 'tree' | 'radial' | 'force' | 'circle' | 'concentric' | 'grid';
const ALGOS: Record<Algo, { label: string; layout: LayoutFunction<any>; note: string }> = {
    layered: { label: 'Layered', layout: layoutGraph, note: 'Sugiyama: layers, fewest crossings, long edges routed between rows' },
    tree: { label: 'Tree', layout: treeLayout, note: 'tidy tree over a spanning forest — parents centred over children' },
    radial: { label: 'Radial', layout: radialLayout, note: 'rings by depth around the root, angle by subtree size' },
    force: { label: 'Force', layout: forceLayout, note: 'springs + repulsion + collision, settled offline' },
    circle: { label: 'Circle', layout: circleLayout, note: 'one ring, neighbours kept adjacent' },
    concentric: { label: 'Concentric', layout: concentricLayout, note: 'rings by degree — hubs in the middle' },
    grid: { label: 'Grid', layout: gridLayout, note: 'rows and columns, cells sized to fit' },
};

type Dataset = 'deps' | 'org' | 'social';
const DATASETS: Record<Dataset, { label: string; build: () => { nodes: KGraphNode[]; edges: KGraphEdge[] } }> = {
    deps: { label: 'npm deps', build: () => fromPairs([
        ['my-app', 'react'], ['my-app', 'react-dom'], ['my-app', '@quantumwake/kgraph'], ['my-app', 'zod'], ['my-app', 'date-fns'],
        ['react-dom', 'react'], ['react-dom', 'scheduler'], ['@quantumwake/kgraph', 'react'], ['my-app', 'vite'],
        ['vite', 'esbuild'], ['vite', 'rollup'], ['vite', 'postcss'], ['postcss', 'nanoid'], ['postcss', 'picocolors'], ['postcss', 'source-map-js'],
        ['rollup', 'fsevents'], ['my-app', 'vitest'], ['vitest', 'vite'], ['vitest', 'chai'], ['vitest', 'tinybench'], ['chai', 'loupe'],
        ['chai', 'deep-eql'], ['chai', 'pathval'], ['my-app', 'eslint'], ['eslint', 'espree'], ['eslint', 'esquery'], ['espree', 'acorn'],
        ['eslint', 'ajv'], ['ajv', 'fast-deep-equal'], ['ajv', 'json-schema-traverse'],
    ]) },
    org: { label: 'Org chart', build: () => fromPairs([
        ['CEO', 'CTO'], ['CEO', 'CFO'], ['CEO', 'COO'], ['CTO', 'VP Eng'], ['CTO', 'VP Data'], ['CTO', 'CISO'],
        ['VP Eng', 'Platform'], ['VP Eng', 'Product Eng'], ['VP Eng', 'Mobile'], ['Platform', 'SRE'], ['Platform', 'Infra'],
        ['Product Eng', 'Growth'], ['Product Eng', 'Checkout'], ['Product Eng', 'Search'], ['VP Data', 'Analytics'], ['VP Data', 'ML'],
        ['CFO', 'Finance'], ['CFO', 'Legal'], ['COO', 'Support'], ['COO', 'People'], ['People', 'Recruiting'], ['Support', 'Tier 1'], ['Support', 'Tier 2'],
    ]) },
    social: { label: 'Social (cyclic)', build: () => {
        const names = ['Ada', 'Ben', 'Cy', 'Dee', 'Eve', 'Fin', 'Gus', 'Hal', 'Ivy', 'Jo', 'Kai', 'Lu', 'Mo', 'Ned', 'Oz', 'Pia', 'Quin', 'Rae'];
        const pairs: Array<[string, string]> = [];
        let seed = 7;
        const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
        names.forEach((a, i) => {
            pairs.push([a, names[(i + 1) % names.length]]);
            if (rnd() < 0.7) pairs.push([a, names[Math.floor(rnd() * names.length)]]);
        });
        return fromPairs(pairs.filter(([a, b]) => a !== b));
    } },
};

function fromPairs(pairs: Array<[string, string]>): { nodes: KGraphNode[]; edges: KGraphEdge[] } {
    const ids = [...new Set(pairs.flat())];
    const seen = new Set<string>();
    return {
        nodes: ids.map((id) => ({ id, type: 'dot', position: { x: 0, y: 0 }, data: { label: id } })),
        edges: pairs.filter(([a, b]) => !seen.has(a + b) && seen.add(a + b)).map(([a, b]) => ({ id: `${a}->${b}`, source: a, target: b })),
    };
}

const Dot: React.FC<NodeComponentProps> = ({ data, selected }) => {
    const theme = useKGraphTheme();
    const hue = (String(data.label).split('').reduce((a, ch) => a + ch.charCodeAt(0), 0) * 47) % 360;
    const tint = `hsl(${hue} 70% 65%)`;
    return (
        <div style={{
            display: 'flex', alignItems: 'center', gap: 7, padding: '5px 11px 5px 7px', borderRadius: 999,
            background: theme.nodeBackground, border: `1.5px solid ${selected || data.focus ? '#f5f5f7' : `hsl(${hue} 70% 65% / 0.6)`}`,
            color: theme.nodeText, fontSize: 12, whiteSpace: 'nowrap',
        }}>
            <span style={{ width: 9, height: 9, borderRadius: 999, background: tint }} />{data.label}
        </div>
    );
};

const nodeTypes = { dot: Dot };
const edgeTypes = { default: AnimatedEdge };

export default function LayoutGallery() {
    const [dataset, setDataset] = useState<Dataset>('deps');
    return <Gallery key={dataset} dataset={dataset} setDataset={setDataset} />;
}

function Gallery({ dataset, setDataset }: { dataset: Dataset; setDataset: (d: Dataset) => void }) {
    const graph = useGraphState(DATASETS[dataset].build);
    const focus = useFocus(graph.nodes, graph.edges, { mode: 'lineage' });
    const [straight, setStraight] = useState(false);
    return (
        <KGraphCanvas
            nodes={focus.nodes}
            edges={focus.edges}
            onNodesChange={graph.onNodesChange}
            onEdgesChange={graph.onEdgesChange}
            nodeTypes={nodeTypes}
            edgeTypes={edgeTypes}
            defaultEdgeOptions={{ anchor: 'floating', path: straight ? 'straight' : 'bezier' }}
            nodesConnectable={false}
            snapToGrid={false}
            contextMenu
            {...focus.handlers}
        >
            <Controls dataset={dataset} setDataset={setDataset} straight={straight} setStraight={setStraight} />
        </KGraphCanvas>
    );
}

function Controls({ dataset, setDataset, straight, setStraight }: {
    dataset: Dataset; setDataset: (d: Dataset) => void; straight: boolean; setStraight: (f: (v: boolean) => boolean) => void;
}) {
    const ctx = useKGraphContext();
    const [algo, setAlgo] = useState<Algo>('tree');
    const [animate, setAnimate] = useState(true);
    const [auto, setAuto] = useState(false);
    const apply = (a: Algo, ms = animate ? 700 : 0) => {
        setAlgo(a);
        ctx.organize({ layout: ALGOS[a].layout, direction: 'TB', animate: ms, nodeGap: 28, layerGap: 70 });
    };

    // First frame: lay out once the nodes are measured.
    const measured = ctx.nodes.length > 0 && ctx.nodes.every((n) => n.width);
    const doneRef = useRef(false);
    useEffect(() => {
        if (!measured || doneRef.current) return;
        doneRef.current = true;
        ctx.organize({ layout: ALGOS.tree.layout, direction: 'TB', nodeGap: 28, layerGap: 70 });
    }, [measured, ctx]);

    // Slideshow.
    const algoRef = useRef(algo);
    useEffect(() => { algoRef.current = algo; });
    useEffect(() => {
        if (!auto) return;
        const keys = Object.keys(ALGOS) as Algo[];
        const t = setInterval(() => {
            const next = keys[(keys.indexOf(algoRef.current) + 1) % keys.length];
            setAlgo(next);
            ctx.organize({ layout: ALGOS[next].layout, direction: 'TB', animate: 900, nodeGap: 28, layerGap: 70 });
        }, 2200);
        return () => clearInterval(t);
    }, [auto, ctx]);

    return (
        <>
            <Overlay style={{ top: 12, left: 12 }}>
                <Bar>
                    <Segmented label="Data" value={dataset} onChange={setDataset}
                        options={Object.entries(DATASETS).map(([k, v]) => [k as Dataset, v.label] as const)} />
                    <Sep />
                    <Segmented label="Layout" value={algo} onChange={(a) => apply(a)}
                        options={Object.entries(ALGOS).map(([k, v]) => [k as Algo, v.label] as const)} />
                    <Sep />
                    <Btn active={animate} onClick={() => setAnimate((v) => !v)}>Animate</Btn>
                    <Btn active={auto} onClick={() => setAuto((v) => !v)}>{auto ? '❚❚ Tour' : '▶ Tour'}</Btn>
                    <Btn active={straight} onClick={() => setStraight((v) => !v)}>Straight edges</Btn>
                </Bar>
            </Overlay>
            <Overlay style={{ bottom: 12, left: 12 }}>
                <Bar><span style={{ color: C.muted }}>{ALGOS[algo].note}</span></Bar>
            </Overlay>
        </>
    );
}
