/**
 * @quantumwake/kgraph-extended — kgraph beyond workflows.
 *
 *   import       Terraform (`terraform graph`, plans) and Graphviz DOT
 *   structure    nested groups that fold, merged edges, frames that fit
 *   layout       force (static and live), radial, tree, circle, concentric, grid
 *   explore      lineage focus, graph algorithms
 *   motion       animated edges, stage-by-stage playback
 */

// ── Import ──────────────────────────────────────────────────────────────────
export * from './terraform';
export * from './dot';
export * from './views';

// ── Structure ───────────────────────────────────────────────────────────────
export * from './compound';

// ── Layout ──────────────────────────────────────────────────────────────────
export * from './layouts';

// ── Explore ─────────────────────────────────────────────────────────────────
export * from './focus';
export * from './graph';

// ── Motion ──────────────────────────────────────────────────────────────────
export * from './animation';
