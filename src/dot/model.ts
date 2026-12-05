/**
 * model — the shape of a parsed Graphviz DOT graph.
 *
 * Attribute values are kept as the raw strings DOT wrote (quotes removed,
 * `\"` unescaped, `+` concatenations joined; other escapes such as `\n` or
 * `\l` are left alone). An HTML string `<…>` keeps its inner text verbatim;
 * the attribute's key is then listed in `htmlAttrs` so a renderer can tell
 * `label=<b>x</b>` (markup) from `label="<b>x</b>"` (literal text).
 */

export type DotAttrs = Record<string, string>;

export interface DotGraph {
    id?: string;
    directed: boolean;
    strict: boolean;
    /** Root graph attributes: `graph [..]` and `key = value` at the top level. */
    attrs: DotAttrs;
    htmlAttrs?: string[];
    /** Every node, in first-seen order (nodes only named in edges included). */
    nodes: DotNode[];
    edges: DotEdge[];
    /** Every subgraph, outer before inner, in first-seen order. */
    subgraphs: DotSubgraph[];
}

export interface DotNode {
    id: string;
    /** Defaults in scope at first sight, then every explicit attr list, merged. */
    attrs: DotAttrs;
    htmlAttrs?: string[];
    /** Innermost subgraph the node belongs to; absent for the root graph. */
    subgraph?: string;
}

export interface DotEdge {
    /** Stable: `${source}->${target}#${n}` (`--` in an undirected graph). */
    id: string;
    source: string;
    target: string;
    /** `a:port` / `a:port:ne` / `a:ne` → `port`, `port:ne`, `ne`. */
    sourcePort?: string;
    targetPort?: string;
    attrs: DotAttrs;
    htmlAttrs?: string[];
}

export interface DotSubgraph {
    /** The subgraph's name, or a generated `%1`, `%2`, … for anonymous ones. */
    id: string;
    parent?: string;
    /** Only attributes set inside this subgraph (not inherited ones). */
    attrs: DotAttrs;
    htmlAttrs?: string[];
    /** Named `cluster…` (or carries `cluster=true`). */
    cluster: boolean;
}
