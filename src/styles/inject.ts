/**
 * inject — the package's keyframes, added to the document once on first use
 * (inline styles cannot declare @keyframes). Safe without a DOM.
 */
const CSS = `
@keyframes kgx-pulse { 0% { box-shadow: 0 0 0 0 var(--kgx-pulse, #60a5fa); } 70% { box-shadow: 0 0 0 10px transparent; } 100% { box-shadow: 0 0 0 0 transparent; } }
@keyframes kgx-glow { 0%, 100% { filter: drop-shadow(0 0 2px var(--kgx-pulse, #60a5fa)); } 50% { filter: drop-shadow(0 0 8px var(--kgx-pulse, #60a5fa)); } }
@keyframes kgx-pop { 0% { transform: scale(0.6); opacity: 0; } 100% { transform: scale(1); opacity: 1; } }
.kgx-active { animation: kgx-pulse 1.1s ease-out infinite; }
.kgx-pop { animation: kgx-pop 240ms cubic-bezier(.2,1.4,.4,1) both; }
@media (prefers-reduced-motion: reduce) { .kgx-active, .kgx-pop { animation: none; } }
`;

let injected = false;

export function injectStyles(): void {
    if (injected || typeof document === 'undefined') return;
    injected = true;
    const el = document.createElement('style');
    el.dataset.kgraphExtended = '';
    el.textContent = CSS;
    document.head.appendChild(el);
}
