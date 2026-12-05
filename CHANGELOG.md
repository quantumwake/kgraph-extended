# Changelog

## 0.1.0

First release. Requires `@quantumwake/kgraph` 0.6 or later.

### Added

- **Import**
  - `parseTerraformGraph` reads `terraform graph` output in both formats: Terraform ≤ 1.6 (with `[root]` and `(expand)` / `(close)` nodes) and ≥ 1.7 (with clusters). It returns typed items, the module tree and dependencies. When it drops a node, it joins that node's dependencies directly.
  - `parsePlanActions` reads `terraform show -json`.
  - `parseDot` / `tryParseDot` is a Graphviz DOT parser covering chains, subgraph operands, scoped defaults, clusters, ports, HTML/escaped/concatenated ids and strict graphs. Errors carry line and column.
- **Views**
  - `terraformToGraph` + `terraformNodeTypes` draw module groups, provider-coloured resource cards, variable/local/output pills, plan badges and playback status.
  - `dotToGraph` + `dotNodeTypes` draw clusters as groups and keep Graphviz shapes, colours, edge styles and `rankdir`.
- **Structure**
  - `useCompoundView` / `collapseGraph` / `fitGroups` handle nested groups that fold. A folded group's edges merge onto it, carrying a count, and frames always wrap their members.
  - `GroupFrame` is a frame with a title bar, a fold toggle and a count.
- **Layouts**, all `LayoutFunction`s for `organize({ layout })`, nestable:
  - `forceLayout`, with a d3-style `ForceSimulation` underneath
  - `radialLayout`, `treeLayout` (tidy tree), `circleLayout`, `concentricLayout`, `gridLayout`
- **Explore**
  - `useFocus` / `focusGraph` trace lineage, upstream, downstream or neighbours on hover, and pin on click.
  - Graph algorithms: `ancestors`, `descendants`, `lineage`, `shortestPath`, `stronglyConnected`, `topologicalLevels`, `transitiveReduction`, `connectedComponents`, and more.
- **Motion**
  - `AnimatedEdge` draws particles, marching dashes or a comet, all in SVG.
  - `usePlayback` / `playbackGraph` step through stages, such as Terraform's apply order.
  - `useForceSimulation` runs a live force layout: drag to pin, and it commits positions once settled.
- **Examples**: Terraform Explorer, Live Network, Layout Gallery, Graphviz DOT.
