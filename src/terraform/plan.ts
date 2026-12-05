import { stripIndexKeys } from './address';

/**
 * plan — `terraform show -json plan.out` → one action per address.
 *
 * Reads `resource_changes[].address` and `change.actions`. A delete+create
 * pair (either order, i.e. destroy-before-create or create-before-destroy)
 * is a `replace`. Instance addresses with index keys (`aws_subnet.public[0]`,
 * `module.a["x"].aws_b.c`) are also mapped to their un-indexed address —
 * the form `terraform graph` uses — when all instances agree on the action.
 */

export type PlanAction = 'create' | 'update' | 'delete' | 'replace' | 'read' | 'no-op';

interface ResourceChange {
    address?: unknown;
    change?: { actions?: unknown };
}

function actionOf(actions: unknown): PlanAction | undefined {
    if (!Array.isArray(actions)) return undefined;
    const key = [...actions].sort().join(',');
    switch (key) {
        case 'create': return 'create';
        case 'update': return 'update';
        case 'delete': return 'delete';
        case 'create,delete': return 'replace';
        case 'read': return 'read';
        case 'no-op': return 'no-op';
        default: return undefined;
    }
}

/** Map every changed address in a plan to its action. */
export function parsePlanActions(plan: string | object): Record<string, PlanAction> {
    const json = (typeof plan === 'string' ? JSON.parse(plan) : plan) as { resource_changes?: unknown };
    const changes = Array.isArray(json.resource_changes) ? (json.resource_changes as ResourceChange[]) : [];
    const out: Record<string, PlanAction> = {};
    const byBase = new Map<string, Set<PlanAction>>();

    for (const rc of changes) {
        const action = actionOf(rc.change?.actions);
        if (typeof rc.address !== 'string' || !action) continue;
        out[rc.address] = action;
        const base = stripIndexKeys(rc.address);
        if (base === rc.address) continue;
        const set = byBase.get(base) ?? new Set();
        set.add(action);
        byBase.set(base, set);
    }
    for (const [base, actions] of byBase) {
        if (!(base in out) && actions.size === 1) out[base] = [...actions][0];
    }
    return out;
}
