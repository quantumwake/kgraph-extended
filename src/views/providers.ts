/**
 * providers — colours and short names for Terraform providers and item
 * kinds, so a resource reads at a glance (orange is AWS, blue is GCP…).
 */
export const PROVIDER_COLORS: Record<string, string> = {
    aws: '#ff9900',
    google: '#4285f4',
    azurerm: '#0089d6',
    azuread: '#0089d6',
    kubernetes: '#326ce5',
    helm: '#5b8def',
    random: '#94a3b8',
    tls: '#10b981',
    null: '#6b7280',
    local: '#6b7280',
    cloudflare: '#f38020',
    github: '#a78bfa',
    datadog: '#8b5cf6',
    vault: '#facc15',
    docker: '#2496ed',
    digitalocean: '#0080ff',
    time: '#94a3b8',
    archive: '#94a3b8',
    http: '#94a3b8',
};

export const PROVIDER_NAMES: Record<string, string> = {
    aws: 'AWS', google: 'GCP', azurerm: 'Azure', azuread: 'Entra', kubernetes: 'K8s', helm: 'Helm',
    random: 'rand', tls: 'TLS', cloudflare: 'CF', github: 'GH', datadog: 'DD', digitalocean: 'DO',
};

export const KIND_COLORS = {
    variable: '#22d3ee',
    output: '#34d399',
    local: '#c084fc',
    provider: '#f472b6',
    module: '#a78bfa',
} as const;

export const MODULE_TINTS = ['#a78bfa', '#22d3ee', '#f472b6', '#34d399', '#fbbf24'];

export const PLAN_STYLES: Record<string, { symbol: string; color: string; label: string }> = {
    create: { symbol: '+', color: '#22c55e', label: 'create' },
    update: { symbol: '~', color: '#f59e0b', label: 'update in place' },
    delete: { symbol: '−', color: '#ef4444', label: 'destroy' },
    replace: { symbol: '±', color: '#c084fc', label: 'replace' },
    read: { symbol: '↻', color: '#60a5fa', label: 'read' },
};

export function providerColor(provider: string | undefined): string {
    return (provider && PROVIDER_COLORS[provider]) || '#94a3b8';
}
