import { describe, expect, it } from 'vitest';
import {
    parsePlanActions,
    parseTerraformAddress,
    parseTerraformGraph,
    stripIndexKeys,
    TERRAFORM_SAMPLE,
    TERRAFORM_SAMPLE_LEGACY,
} from '../src/terraform';
import type { TerraformGraph } from '../src/terraform';
import legacyFixture from './fixtures/terraform-legacy.dot?raw';
import modernFixture from './fixtures/terraform-modern.dot?raw';
import plan from './fixtures/plan.json';

const ids = (g: TerraformGraph) => g.items.map((i) => i.id).sort();
const edgeSet = (g: TerraformGraph) => g.edges.map((e) => e.id).sort();
const sortById = <T extends { id: string }>(list: T[]) => [...list].sort((a, b) => a.id.localeCompare(b.id));

describe('parseTerraformAddress', () => {
    it('parses resources and data sources, keeping index keys in the name', () => {
        expect(parseTerraformAddress('aws_instance.web')).toEqual({
            id: 'aws_instance.web', kind: 'resource', module: [], type: 'aws_instance', name: 'web', provider: 'aws', label: 'aws_instance.web',
        });
        expect(parseTerraformAddress('module.network.aws_subnet.private[0]')).toMatchObject({
            id: 'module.network.aws_subnet.private[0]', module: ['network'], name: 'private[0]', label: 'aws_subnet.private[0]',
        });
        expect(parseTerraformAddress('aws_iam_user.u["a.b"]')).toMatchObject({ name: 'u["a.b"]', type: 'aws_iam_user' });
        expect(parseTerraformAddress('data.aws_ami.ubuntu')).toEqual({
            id: 'data.aws_ami.ubuntu', kind: 'data', module: [], type: 'aws_ami', name: 'ubuntu', provider: 'aws', label: 'data.aws_ami.ubuntu',
        });
        expect(parseTerraformAddress('random_password.master')?.provider).toBe('random');
        expect(parseTerraformAddress('helm_release.x')?.provider).toBe('helm');
    });

    it('parses var / local / output, also inside modules', () => {
        expect(parseTerraformAddress('var.region')).toEqual({ id: 'var.region', kind: 'variable', module: [], name: 'region', label: 'var.region' });
        expect(parseTerraformAddress('local.tags')).toMatchObject({ kind: 'local', name: 'tags' });
        expect(parseTerraformAddress('module.network.output.vpc_id')).toEqual({
            id: 'module.network.output.vpc_id', kind: 'output', module: ['network'], name: 'vpc_id', label: 'output.vpc_id',
        });
    });

    it('parses nested modules and module calls', () => {
        expect(parseTerraformAddress('module.a.module.b.aws_x.y')).toMatchObject({ id: 'module.a.module.b.aws_x.y', module: ['a', 'b'], label: 'aws_x.y' });
        expect(parseTerraformAddress('module.network')).toEqual({ id: 'module.network', kind: 'module', module: [], name: 'network', label: 'module.network' });
        expect(parseTerraformAddress('module.a.module.b')).toMatchObject({ id: 'module.a.module.b', kind: 'module', module: ['a'], name: 'b' });
        expect(parseTerraformAddress('module.w["blue"].aws_instance.n')).toMatchObject({ module: ['w["blue"]'] });
    });

    it('parses every provider form', () => {
        expect(parseTerraformAddress('provider["registry.terraform.io/hashicorp/aws"]')).toEqual({
            id: 'provider.aws', kind: 'provider', module: [], type: 'aws', name: 'aws', provider: 'aws', label: 'provider.aws',
        });
        expect(parseTerraformAddress('provider["registry.terraform.io/hashicorp/aws"].east')).toMatchObject({ id: 'provider.aws.east', name: 'east', provider: 'aws' });
        expect(parseTerraformAddress('provider.google')).toMatchObject({ id: 'provider.google', provider: 'google' });
        expect(parseTerraformAddress('provider.google.beta')).toMatchObject({ id: 'provider.google.beta', name: 'beta' });
        expect(parseTerraformAddress('module.m.provider["registry.terraform.io/hashicorp/azurerm"]')).toMatchObject({ id: 'module.m.provider.azurerm', module: ['m'] });
    });

    it('strips graph decorations and rejects meta nodes', () => {
        expect(parseTerraformAddress('[root] module.network.aws_vpc.this (expand)')?.id).toBe('module.network.aws_vpc.this');
        expect(parseTerraformAddress('[root] aws_instance.web (prepare state)')?.id).toBe('aws_instance.web');
        expect(parseTerraformAddress('[root] provider["registry.terraform.io/hashicorp/aws"]')?.id).toBe('provider.aws');
        for (const meta of [
            '[root] root', 'root', '[root] meta.count-boundary (EachMode fixup)', '[root] module.network (close)',
            '[root] provider["registry.terraform.io/hashicorp/aws"] (close)', '', 'just-a-word', 'check.health',
        ]) {
            expect(parseTerraformAddress(meta), meta).toBeNull();
        }
    });

    it('strips index keys from every segment', () => {
        expect(stripIndexKeys('module.a["x.y"].module.b[0].aws_c.d["k]"]')).toBe('module.a.module.b.aws_c.d');
    });
});

describe('parseTerraformGraph: legacy format', () => {
    const g = parseTerraformGraph(TERRAFORM_SAMPLE_LEGACY);

    it('drops meta, close, module and provider nodes by default', () => {
        expect(g.items).toHaveLength(68);
        expect(g.items.filter((i) => i.kind === 'provider' || i.kind === 'module')).toEqual([]);
        expect(ids(g).filter((id) => /root|meta|close|expand|\[/.test(id))).toEqual([]);
        const kinds = g.items.reduce<Record<string, number>>((acc, i) => ({ ...acc, [i.kind]: (acc[i.kind] ?? 0) + 1 }), {});
        expect(kinds).toEqual({ resource: 33, data: 2, variable: 19, local: 2, output: 12 });
    });

    it('lists every module, ancestors first', () => {
        expect(g.modules).toEqual([
            { id: 'module.cluster', path: ['cluster'], name: 'cluster' },
            { id: 'module.database', path: ['database'], name: 'database' },
            { id: 'module.network', path: ['network'], name: 'network' },
            { id: 'module.network.module.endpoints', path: ['network', 'endpoints'], parent: 'module.network', name: 'endpoints' },
        ]);
        const s3 = g.items.find((i) => i.id === 'module.network.module.endpoints.aws_vpc_endpoint.s3')!;
        expect(s3).toMatchObject({ module: ['network', 'endpoints'], type: 'aws_vpc_endpoint', label: 'aws_vpc_endpoint.s3' });
    });

    it('keeps edges between kept items: deduped, no self-loops, endpoints exist', () => {
        const known = new Set(ids(g));
        expect(new Set(edgeSet(g)).size).toBe(g.edges.length);
        for (const e of g.edges) {
            expect(e.source).not.toBe(e.target);
            expect(known.has(e.source) && known.has(e.target), e.id).toBe(true);
            expect(e.id).toBe(`${e.source}->${e.target}`);
        }
        expect(edgeSet(g)).toEqual(expect.arrayContaining([
            'module.network.aws_subnet.private->module.network.var.azs',
            'module.network.var.azs->data.aws_availability_zones.available',
            'module.cluster.var.subnet_ids->module.network.output.private_subnet_ids',
            'output.vpc_id->module.network.output.vpc_id',
        ]));
    });

    it('bridges through dropped providers', () => {
        // The aws provider is configured from var.region.
        expect(edgeSet(g)).toContain('module.network.aws_vpc.this->var.region');
        // The kubernetes provider is configured from module.cluster outputs.
        expect(edgeSet(g)).toContain('module.cluster.kubernetes_namespace.apps->module.cluster.output.cluster_endpoint');
    });

    it('keeps providers on request', () => {
        const p = parseTerraformGraph(TERRAFORM_SAMPLE_LEGACY, { providers: true });
        expect(p.items.filter((i) => i.kind === 'provider').map((i) => i.id)).toEqual(['provider.aws', 'provider.helm', 'provider.kubernetes', 'provider.random']);
        expect(edgeSet(p)).toContain('module.network.aws_vpc.this->provider.aws');
        expect(edgeSet(p)).toContain('provider.aws->var.region');
        expect(edgeSet(p)).not.toContain('module.network.aws_vpc.this->var.region');
    });
});

describe('parseTerraformGraph: both formats agree', () => {
    const legacy = parseTerraformGraph(TERRAFORM_SAMPLE_LEGACY, { variables: false });
    const modern = parseTerraformGraph(TERRAFORM_SAMPLE);

    it('produces the same items', () => {
        expect(legacy.items).toHaveLength(35);
        expect(sortById(modern.items)).toEqual(sortById(legacy.items));
    });

    it('produces the same modules', () => {
        expect(sortById(modern.modules)).toEqual(sortById(legacy.modules));
    });

    it('produces the same edges (legacy bridged through vars, locals, outputs, providers, modules)', () => {
        expect(modern.edges).toHaveLength(52);
        expect(edgeSet(modern)).toEqual(edgeSet(legacy));
        // Cross-module dependency, bridged through module input + output variables.
        expect(edgeSet(legacy)).toContain('module.cluster.aws_eks_cluster.this->module.network.aws_subnet.private');
        // Nested module → parent module resource, through the nested module's inputs.
        expect(edgeSet(legacy)).toContain('module.network.module.endpoints.aws_vpc_endpoint.s3->module.network.aws_route_table.private');
    });

    it('keeps the fixture files and the exported samples in sync', () => {
        expect(TERRAFORM_SAMPLE_LEGACY).toBe(legacyFixture);
        expect(TERRAFORM_SAMPLE).toBe(modernFixture);
    });
});

describe('parseTerraformGraph: bridging and merging', () => {
    const dot = `digraph {
        subgraph "root" {
            "[root] aws_instance.web (expand)" [label = "aws_instance.web", shape = "box"]
            "[root] aws_instance.web" [label = "aws_instance.web", shape = "box"]
            "[root] var.ami" [label = "var.ami", shape = "note"]
            "[root] local.ami (expand)" [label = "local.ami", shape = "note"]
            "[root] module.net (expand)"
            "[root] aws_instance.web (expand)" -> "[root] local.ami (expand)"
            "[root] aws_instance.web" -> "[root] local.ami (expand)"
            "[root] aws_instance.web (expand)" -> "[root] aws_instance.web"
            "[root] local.ami (expand)" -> "[root] var.ami"
            "[root] local.ami (expand)" -> "[root] data.aws_ami.base (expand)"
            "[root] aws_instance.web (expand)" -> "[root] module.net (expand)"
            "[root] module.net (expand)" -> "[root] module.net.module.inner.aws_subnet.a (expand)"
            "[root] module.net.module.inner.aws_subnet.a (expand)" -> "[root] provider[\\"registry.terraform.io/hashicorp/aws\\"]"
            "[root] provider[\\"registry.terraform.io/hashicorp/aws\\"]" -> "[root] var.region"
            "[root] provider[\\"registry.terraform.io/hashicorp/aws\\"] (close)" -> "[root] module.net.module.inner.aws_subnet.a (expand)"
            "[root] root" -> "[root] provider[\\"registry.terraform.io/hashicorp/aws\\"] (close)"
            "[root] meta.count-boundary (EachMode fixup)" -> "[root] aws_instance.web (expand)"
        }
    }`;

    it('merges decorated duplicates and drops self-loops', () => {
        const g = parseTerraformGraph(dot);
        expect(ids(g)).toEqual(['aws_instance.web', 'data.aws_ami.base', 'local.ami', 'module.net.module.inner.aws_subnet.a', 'var.ami', 'var.region']);
        expect(edgeSet(g)).toEqual([
            'aws_instance.web->local.ami',
            'aws_instance.web->module.net.module.inner.aws_subnet.a',
            'local.ami->data.aws_ami.base',
            'local.ami->var.ami',
            'module.net.module.inner.aws_subnet.a->var.region',
        ]);
    });

    it('bridges A → var → B when variables are dropped, and lists modules without nodes', () => {
        const g = parseTerraformGraph(dot, { variables: false });
        expect(ids(g)).toEqual(['aws_instance.web', 'data.aws_ami.base', 'module.net.module.inner.aws_subnet.a']);
        expect(edgeSet(g)).toEqual([
            'aws_instance.web->data.aws_ami.base',
            'aws_instance.web->module.net.module.inner.aws_subnet.a',
        ]);
        expect(g.modules.map((m) => [m.id, m.parent])).toEqual([
            ['module.net', undefined],
            ['module.net.module.inner', 'module.net'],
        ]);
    });

    it('reads an empty modern graph', () => {
        const g = parseTerraformGraph(`digraph G {
  rankdir = "RL";
  node [shape = rect, fontname = "sans-serif"];
  /* This configuration does not contain any resources.         */
  /* For a more detailed graph, try: terraform graph -type=plan */
}`);
        expect(g).toEqual({ items: [], modules: [], edges: [] });
    });
});

describe('parsePlanActions', () => {
    const actions = parsePlanActions(plan);

    it('maps change.actions to one action per address', () => {
        expect(actions).toMatchObject({
            'data.aws_availability_zones.available': 'read',
            'module.network.aws_vpc.this': 'update',
            'module.network.aws_subnet.public[0]': 'create',
            'module.network.aws_subnet.private[0]': 'no-op',
            'module.network.aws_subnet.private[1]': 'update',
            'module.database.random_password.master': 'no-op',
            'module.database.aws_db_instance.this': 'replace',
            'module.cluster.helm_release.ingress_nginx': 'replace',
            'module.cluster.kubernetes_namespace.apps["staging"]': 'delete',
        });
    });

    it('adds un-indexed addresses when the instances agree', () => {
        expect(actions['module.network.aws_subnet.public']).toBe('create');
        expect(actions['module.cluster.kubernetes_namespace.apps']).toBe('delete');
        expect(actions['module.workers.aws_instance.node']).toBe('create');
        expect('module.network.aws_subnet.private' in actions).toBe(false);
        expect(Object.keys(actions)).toHaveLength(12 + 3);
    });

    it('accepts JSON text and tolerates plans without changes', () => {
        expect(parsePlanActions(JSON.stringify(plan))).toEqual(actions);
        expect(parsePlanActions('{"format_version":"1.2"}')).toEqual({});
        expect(parsePlanActions({ resource_changes: [{ address: 'x.y', change: { actions: ['forget'] } }] })).toEqual({});
    });
});
