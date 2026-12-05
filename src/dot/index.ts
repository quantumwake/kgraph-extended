/**
 * dot — Graphviz DOT import: a hand-written parser for the real-world DOT
 * subset into a plain `DotGraph` model.
 */
export type { DotAttrs, DotEdge, DotGraph, DotNode, DotSubgraph } from './model';
export type { DotParseResult } from './parse';
export { parseDot, tryParseDot } from './parse';
export { DotParseError } from './lexer';
