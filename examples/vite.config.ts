import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const here = (p: string) => fileURLToPath(new URL(p, import.meta.url));

// kgraph-extended straight from source. kgraph too when a checkout sits beside
// this repo (or KGRAPH_SRC points at one), so edits to either show up live;
// otherwise the installed package.
const kgraphSrc = process.env.KGRAPH_SRC ?? here('../../kgraph/src/index.ts');

// PAGES_BASE is set by the GitHub Pages build (.github/workflows/pages.yml).
export default defineConfig({
    base: process.env.PAGES_BASE ?? '/',
    plugins: [react()],
    resolve: {
        alias: {
            '@quantumwake/kgraph-extended': here('../src/index.ts'),
            ...(existsSync(kgraphSrc) ? { '@quantumwake/kgraph': kgraphSrc } : {}),
        },
        dedupe: ['react', 'react-dom', '@quantumwake/kgraph'],
    },
});
