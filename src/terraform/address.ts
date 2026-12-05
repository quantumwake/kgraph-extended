/**
 * address — Terraform addresses → typed items.
 *
 * Understands every address form `terraform graph` and `terraform show
 * -json` print: resources (`aws_vpc.main`, `aws_subnet.private[0]`), data
 * sources (`data.aws_ami.ubuntu`), `var.*`, `local.*`, `output.*`, module
 * calls (`module.network`), providers (`provider["registry.terraform.io/
 * hashicorp/aws"]`, `….east` aliases, the old `provider.aws` form), all of
 * them optionally under a module path (`module.a.module.b["x"].…`).
 *
 * Graph decorations are tolerated: a leading `[root] ` and a trailing
 * ` (expand)` / ` (prepare state)` / ` (destroy)` … are stripped; ` (close)`
 * nodes, `root` and `meta.*` are not addresses and give `null`.
 */

export type TerraformKind = 'resource' | 'data' | 'module' | 'variable' | 'output' | 'local' | 'provider';

export interface TerraformItem {
    /** Canonical address: `module.network.aws_subnet.private`, `var.region`, `provider.aws`. */
    id: string;
    kind: TerraformKind;
    /** Module path: `['network', 'endpoints']`, `[]` at the root. For a module call, its parent's path. */
    module: string[];
    /** Resource / data type (`aws_subnet`); the local name for a provider. */
    type?: string;
    /** `private`, `private[0]`, `region`; the alias (or local name) for a provider. */
    name: string;
    /** `aws`, `random`, `kubernetes`, …: the type's prefix, or the provider's local name. */
    provider?: string;
    /** Short display label: `aws_subnet.private`, `var.region`, `data.aws_ami.ubuntu`. */
    label: string;
}

const NAME = /^[A-Za-z_][\w-]*$/;
/** A name with optional index keys: `web`, `web[0]`, `web["a.b"]`. */
const KEYED_NAME = /^[A-Za-z_][\w-]*(?:\[(?:"(?:[^"\\]|\\.)*"|[^\]"]*)\])*$/;
/** Every index key in an address. */
const INDEX_KEYS = /\[(?:"(?:[^"\\]|\\.)*"|[^\]"]*)\]/g;
const PROVIDER_SOURCE = /^provider\["([^"]+)"\]$/;
const SUFFIX = / \(([^()"\]]*)\)$/;

/** Remove `[root] ` and a trailing ` (…)`; `suffix` is what was inside the parentheses. */
export function stripGraphDecorations(raw: string): { address: string; suffix?: string } {
    let address = raw.trim().replace(/^\[root\]\s+/, '');
    const m = address.match(SUFFIX);
    if (!m) return { address };
    address = address.slice(0, m.index);
    return { address, suffix: m[1] };
}

/** Drop every index key: `module.a["x"].aws_b.c[0]` → `module.a.aws_b.c`. */
export function stripIndexKeys(address: string): string {
    return address.replace(INDEX_KEYS, '');
}

/** Split on dots outside of `[…]` and quotes. */
function segments(address: string): string[] {
    const out: string[] = [];
    let current = '';
    let depth = 0;
    let quoted = false;
    for (let i = 0; i < address.length; i++) {
        const ch = address[i];
        if (quoted) {
            if (ch === '\\') {
                current += ch + (address[i + 1] ?? '');
                i++;
                continue;
            }
            if (ch === '"') quoted = false;
        } else if (ch === '"') quoted = true;
        else if (ch === '[') depth++;
        else if (ch === ']') depth--;
        else if (ch === '.' && depth === 0) {
            out.push(current);
            current = '';
            continue;
        }
        current += ch;
    }
    out.push(current);
    return out;
}

function modulePrefix(path: string[]): string {
    return path.map((m) => `module.${m}.`).join('');
}

function item(kind: TerraformKind, module: string[], local: string, name: string, extra: Partial<TerraformItem> = {}): TerraformItem {
    return { id: modulePrefix(module) + local, kind, module, name, label: local, ...extra };
}

function providerItem(module: string[], local: string, alias?: string): TerraformItem | null {
    if (!NAME.test(local) || (alias !== undefined && !NAME.test(alias))) return null;
    const label = alias === undefined ? `provider.${local}` : `provider.${local}.${alias}`;
    return item('provider', module, label, alias ?? local, { type: local, provider: local });
}

/** The address after its module path. */
function local(module: string[], rest: string[]): TerraformItem | null {
    const [head, a, b] = rest;
    const source = head.match(PROVIDER_SOURCE);
    if (source && rest.length <= 2) return providerItem(module, source[1].split('/').pop() ?? source[1], a);
    if (head === 'provider' && rest.length >= 2 && rest.length <= 3) return providerItem(module, a, b);
    if (rest.length === 2 && KEYED_NAME.test(a)) {
        if (head === 'var') return item('variable', module, `var.${a}`, a);
        if (head === 'local') return item('local', module, `local.${a}`, a);
        if (head === 'output') return item('output', module, `output.${a}`, a);
        if (NAME.test(head) && !['meta', 'module', 'data', 'check', 'terraform', 'path', 'count', 'each', 'self'].includes(head)) {
            return item('resource', module, `${head}.${a}`, a, { type: head, provider: head.split('_')[0] });
        }
    }
    // Ephemeral resources (TF ≥ 1.10) read like data sources.
    if (rest.length === 3 && (head === 'data' || head === 'ephemeral') && NAME.test(a) && KEYED_NAME.test(b)) {
        return item('data', module, `${head}.${a}.${b}`, b, { type: a, provider: a.split('_')[0] });
    }
    return null;
}

/**
 * Parse any Terraform address (graph decorations allowed). `null` for
 * non-addresses: `root`, `meta.*`, ` (close)` nodes, garbage.
 */
export function parseTerraformAddress(address: string): TerraformItem | null {
    const { address: clean, suffix } = stripGraphDecorations(address);
    if (!clean || suffix === 'close') return null;
    const segs = segments(clean);
    const module: string[] = [];
    let i = 0;
    while (segs[i] === 'module' && i + 1 < segs.length) {
        const name = segs[i + 1];
        if (!KEYED_NAME.test(name)) return null;
        if (i + 2 === segs.length) {
            return item('module', [...module], `module.${name}`, name);
        }
        module.push(name);
        i += 2;
    }
    const rest = segs.slice(i);
    return rest.length && rest[0] ? local(module, rest) : null;
}
