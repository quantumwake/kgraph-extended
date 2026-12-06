# Changelog

## 0.2.0

Tracing and layout for nested graphs, from the statefs operator console (a cluster drawn as groups of members).

### Added

- `focusGraph` / `useFocus` take `compound: true` for nested graphs (`parentId`):
  - Focusing a group focuses it and every node inside it, so hovering a group traces what its members depend on and what depends on them.
  - A member depends on what its groups depend on: an edge into a group counts as an edge into everything inside it.
  - An edge with both ends in the focus is `'self'`.
  - The groups that contain a lit node stay lit, as context.
- `focusGraph` / `useFocus` take `colors` (a colour per role). Focused nodes and edges carry it as `data.focusColor`, and `AnimatedEdge` strokes with it, so a trace can match a light theme.
- `gridLayout` takes `aspect` (width ÷ height). It picks the column count whose grid comes nearest to that shape, such as the viewport's. `columns` still wins when it is set.
- `FOCUS_COLORS` is exported.

### Changed

- `AnimatedEdge` draws a `'self'` edge in the canvas theme's `accentStrong`. Before this release, no edge had the `'self'` role.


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
