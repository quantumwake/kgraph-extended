<div align="center">

<img src="https://raw.githubusercontent.com/quantumwake/kgraph-extended/main/docs/logo.svg" width="88" alt="kgraph-extended logo" />

# kgraph-extended

**[kgraph](https://github.com/quantumwake/kgraph) beyond workflows.** Draw Terraform module graphs, Graphviz DOT, service meshes and dependency trees. Fold nested groups, switch between seven layouts with animation, trace what depends on what, and animate the flow.

[![npm](https://img.shields.io/npm/v/@quantumwake/kgraph-extended?style=flat&color=7c3aed)](https://www.npmjs.com/package/@quantumwake/kgraph-extended)
[![downloads](https://img.shields.io/npm/dm/@quantumwake/kgraph-extended?style=flat)](https://www.npmjs.com/package/@quantumwake/kgraph-extended)
[![CI](https://github.com/quantumwake/kgraph-extended/actions/workflows/ci.yml/badge.svg)](https://github.com/quantumwake/kgraph-extended/actions/workflows/ci.yml)
[![coverage](https://img.shields.io/endpoint?url=https://raw.githubusercontent.com/quantumwake/kgraph-extended/badges/coverage.json&style=flat)](https://github.com/quantumwake/kgraph-extended/actions/workflows/ci.yml)
[![bundle size](https://img.shields.io/bundlephobia/minzip/@quantumwake/kgraph-extended?style=flat&label=min%2Bgzip)](https://bundlephobia.com/package/@quantumwake/kgraph-extended)
[![kgraph](https://img.shields.io/badge/kgraph-%E2%89%A50.6-7c3aed?style=flat)](https://github.com/quantumwake/kgraph)
[![types](https://img.shields.io/badge/types-TypeScript-3178c6?style=flat&logo=typescript&logoColor=white)](./src/index.ts)
[![react](https://img.shields.io/badge/react-%E2%89%A518-61dafb?style=flat&logo=react&logoColor=white)](https://react.dev)
[![license](https://img.shields.io/badge/license-MIT-blue?style=flat)](./LICENSE)
[![GitHub](https://img.shields.io/github/stars/quantumwake/kgraph-extended?style=flat&logo=github&label=GitHub)](https://github.com/quantumwake/kgraph-extended)

[**Live examples**](https://quantumwake.github.io/kgraph-extended/) · [Terraform](#terraform-in-a-few-lines) · [Layouts](#layouts) · [Groups](#nested-groups) · [Animation](#animated-edges) · [For AI agents](#for-ai-coding-agents)

<img src="https://raw.githubusercontent.com/quantumwake/kgraph-extended/main/docs/screenshots/terraform-trace.png" alt="A Terraform module graph; hovering the EKS cluster traces what it needs (blue) and what needs it (amber)" width="100%" />

<sub>The <b>Terraform Explorer</b> example: hover a resource to trace what it needs (blue) and what needs it (amber).</sub>

</div>

<table>
<tr>
<td width="50%"><img src="https://raw.githubusercontent.com/quantumwake/kgraph-extended/main/docs/screenshots/terraform-folded.png" alt="Folded Terraform modules with merged edges and a plan overlay" /><br/><sub><b>Fold modules</b>: edges merge onto the group (×n); plan overlay</sub></td>
<td width="50%"><img src="https://raw.githubusercontent.com/quantumwake/kgraph-extended/main/docs/screenshots/live-network.png" alt="A 24-service mesh under a live force simulation with request particles" /><br/><sub><b>Live force simulation</b>: particles are requests</sub></td>
</tr>
<tr>
<td width="50%"><img src="https://raw.githubusercontent.com/quantumwake/kgraph-extended/main/docs/screenshots/dot-k8s.png" alt="A Graphviz DOT file with nested clusters rendered on the canvas" /><br/><sub><b>Graphviz DOT</b>: nested clusters that fold, live editor</sub></td>
<td width="50%"><img src="https://raw.githubusercontent.com/quantumwake/kgraph-extended/main/docs/screenshots/layout-radial.png" alt="An npm dependency tree in the radial layout" /><br/><sub><b>Radial layout</b> (one of seven, animated between)</sub></td>
</tr>
</table>

## Install

```bash
npm install @quantumwake/kgraph @quantumwake/kgraph-extended
```

No runtime dependencies beyond kgraph (≥ 0.6) and React (≥ 18).

| | |
|---|---|
| **Import** | `terraform graph` (both formats), `terraform show -json` plans, Graphviz DOT |
| **Structure** | nested groups that fold, edges merged onto folded groups, frames that fit their members |
| **Layout** | force (static and live), radial, tree, circle, concentric, grid — plus kgraph's layered |
| **Explore** | lineage focus (upstream / downstream / neighbours), graph algorithms |
| **Motion** | particle / dash / comet edges, animated layout transitions, stage-by-stage playback |

## Terraform in a few lines

```tsx
import { KGraphCanvas, applyNodeChanges } from '@quantumwake/kgraph';
import {
  parseTerraformGraph, terraformToGraph, terraformNodeTypes,
  useCompoundView, useFocus, AnimatedEdge,
} from '@quantumwake/kgraph-extended';

const tf = parseTerraformGraph(dotFromTerraformGraph);   // `terraform graph` output

function Infra() {
  const [g, setG] = useState(() => terraformToGraph(tf));  // module groups + resource cards, pre-laid-out
  const compound = useCompoundView(g.nodes, g.edges);      // fold modules, frames fit members
  const focus = useFocus(compound.nodes, compound.edges);  // hover: what it needs / what needs it
  return (
    <KGraphCanvas
      nodes={focus.nodes}
      edges={focus.edges}
      onNodesChange={(c) => setG((s) => ({ ...s, nodes: applyNodeChanges(c, s.nodes) }))}
      nodeTypes={terraformNodeTypes}
      edgeTypes={{ default: AnimatedEdge }}
      defaultEdgeOptions={{ anchor: 'floating' }}
      fitView
      {...focus.handlers}
    />
  );
}
```

- Edges run in **apply order** by default: a dependency points at what needs it. Pass `terraformToGraph(tf, { flow: 'dependency' })` for Terraform's own direction.
- Implied dependencies are dropped (`reduce`), so `var.region` doesn't fan out to every resource.
- Overlay a plan with `terraformToGraph(tf, { actions: parsePlanActions(planJson) })`.
- Play the apply order: `usePlayback(topologicalLevels(ids, edges))` plus `playbackGraph(nodes, edges, playback)`.

## Layouts

Every layout is a kgraph `LayoutFunction`, so it plugs straight into `organize()`. It also nests: each group's members are laid out with the same algorithm.

```tsx
const { organize } = useKGraph();
organize({ layout: radialLayout, animate: 600 });
organize({ layout: forceLayout, linkDistance: 140, charge: -600 });
organize({ layout: treeLayout, direction: 'LR' });
```

| Layout | Notes |
|---|---|
| `forceLayout` | Springs, charge (Barnes–Hut above 200 nodes), rectangle collision and gravity; seeded and deterministic |
| `radialLayout` | Rings by depth around a root, angle by subtree size |
| `treeLayout` | Tidy tree (Buchheim/Walker) over a spanning forest, in any direction |
| `circleLayout` | One ring, with neighbours kept next to each other |
| `concentricLayout` | Rings by a metric (degree by default), with hubs in the middle |
| `gridLayout` | Rows and columns, with each cell sized to fit; `aspect` shapes the grid like the screen |

For a **live** simulation, wrap your nodes:

```tsx
const sim = useForceSimulation(nodes, edges, { onNodesChange, charge: -900 });
<KGraphCanvas nodes={sim.nodes} onNodesChange={sim.onNodesChange} … />
```

Dragging a node pins it while its neighbours follow. Positions go back to your state once the simulation settles.

## Nested groups

kgraph 0.6 nodes take a `parentId`. A child is dragged with its parent, painted above it and laid out inside it. `useCompoundView` adds folding on top:

```tsx
const compound = useCompoundView(nodes, edges, { initiallyCollapsed: ['module.network'] });
compound.toggle('module.network');
compound.collapseAll(1);   // fold everything at depth ≥ 1
// compound.nodes / compound.edges → the canvas; groups render with GroupFrame (nodeTypes)
```

Folded members are hidden, not removed, and keep their positions. An edge into a folded group is redrawn to the group itself. Parallel edges merge into one with `data.count`, which `AnimatedEdge` labels `×n`.

## Focus

```tsx
const focus = useFocus(nodes, edges, { mode: 'lineage' });   // or 'upstream' | 'downstream' | 'neighbors'
<KGraphCanvas nodes={focus.nodes} edges={focus.edges} {...focus.handlers} />
```

- Hover to trace and click to pin. Everything else fades.
- Nodes get `data.focus` (`'self' | 'upstream' | 'downstream' | 'neighbor'`) for their own styling.
- Focused edges animate.
- `focusGraph()` is the pure version.
- Nested graphs: pass `compound: true`. A focused group stands for everything inside it, a member also depends on what its group depends on, and the groups round a lit node stay lit.
- Your theme's colours: pass `colors: { upstream, downstream, self, neighbor }`. Each focused node and edge gets `data.focusColor`, and `AnimatedEdge` uses it.

```tsx
const view = focusGraph(nodes, edges, hovered, { compound: true, colors: { upstream: '#2a78d6', downstream: '#e87ba4', self: '#b3470f' } });
```

## Animated edges

```tsx
edgeTypes={{ default: AnimatedEdge }}
edge.data = { animation: 'particles' }                       // or 'dash' | 'comet' | 'none'
edge.data = { animation: { kind: 'particles', speed: 160, count: 4, color: '#e9d5ff' }, color: '#52525b', label: 'gRPC' }
```

Everything runs in SVG (`<animateMotion>` and dash offsets), so animated edges cost no JavaScript per frame.

## Graphviz DOT

```tsx
const result = tryParseDot(text);                    // { ok, graph } | { ok: false, error: { message, line, column } }
const { nodes, edges, direction } = dotToGraph(result.graph);
<KGraphCanvas nodeTypes={dotNodeTypes} edgeTypes={{ default: AnimatedEdge }} … />
```

## Graph algorithms

`adjacency`, `ancestors`, `descendants`, `neighbors`, `lineage`, `degree`, `shortestPath`, `stronglyConnected` (iterative Tarjan), `topologicalLevels` / `topologicalOrder` (cycles condensed), `transitiveReduction`, `connectedComponents`. All are pure, and take `{ id, source, target }` edges.

## Examples

**Try them in the browser: [quantumwake.github.io/kgraph-extended](https://quantumwake.github.io/kgraph-extended/)** (built from `examples/` on every push to `main`).

Or run them locally:

```bash
git clone https://github.com/quantumwake/kgraph-extended.git && cd kgraph-extended
npm install
cd examples && npm install && npm run dev
```

| Example | What it shows | Source |
|---|---|---|
| **Terraform Explorer** | Both `terraform graph` formats (or paste your own), folding modules, lineage tracing, plan overlay, apply-order playback, five layouts | [`TerraformExplorer.tsx`](./examples/demos/TerraformExplorer.tsx) |
| **Live Network** | A 24-service mesh under a live force simulation; particles are requests (more traffic, more and faster dots) | [`NetworkLive.tsx`](./examples/demos/NetworkLive.tsx) |
| **Layout Gallery** | One graph, seven layouts, gliding between them; a slideshow tour | [`LayoutGallery.tsx`](./examples/demos/LayoutGallery.tsx) |
| **Graphviz DOT** | Live DOT editor: clusters fold, shapes and edge styles kept | [`DotViewer.tsx`](./examples/demos/DotViewer.tsx) |

The examples use this package's source and, when a kgraph checkout sits next to this repo, kgraph's source too. Otherwise they use the installed package. Each demo has its own URL (`#terraform`, `#network`, `#layouts`, `#dot`).

## For AI coding agents

- **Two packages.** Install both: `@quantumwake/kgraph` (the canvas, `KGraphCanvas`, `applyNodeChanges`, `useKGraph`) and `@quantumwake/kgraph-extended` (everything on this page). There is no CSS to import.
- **Converters return plain kgraph data.** `terraformToGraph`, `dotToGraph` return `{ nodes, edges }` (already laid out). Keep them in React state and wire `onNodesChange` with `applyNodeChanges`, exactly as for any kgraph graph.
- **Register the node types** that a converter emits: `nodeTypes={terraformNodeTypes}` or `nodeTypes={dotNodeTypes}`; use `edgeTypes={{ default: AnimatedEdge }}` for merged-edge labels and animation.
- **Views are layered hooks, applied in order:** state → `useCompoundView` (folding) → `useFocus` (tracing) → canvas. Pass the *last* hook's `nodes` / `edges` to the canvas, and spread `focus.handlers` onto it.
- **Layouts are kgraph `LayoutFunction`s.** Use them through `organize({ layout })` from `useKGraph()` (inside the canvas), or call them directly as pure functions.
- **Parsers have safe variants:** `tryParseDot` returns `{ ok, graph } | { ok: false, error: { message, line, column } }`; prefer it for user input.
- Node positions are absolute, also for children (`parentId`). Group frames are computed from their members; don't store group sizes.
- The full public surface is [`src/index.ts`](./src/index.ts).

## Development

```bash
npm install
npm run check      # typecheck + lint + test + build
npm run coverage   # tests with a coverage summary
```

## Inspiration

Ideas borrowed from:
- React Flow (sub-flows, animated edges)
- Cytoscape.js (compound nodes; concentric and breadth-first layouts)
- AntV G6 (combos that fold)
- d3-force (the simulation model)
- Graphviz and `terraform graph` (DOT, clusters)
- GoJS and ELK (tidy trees)

## License

MIT
