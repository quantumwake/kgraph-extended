/**
 * alpha — a colour at some opacity, whatever form it came in: `#rrggbb`
 * gets a hex suffix, anything else (`blue`, `rgb()`, `hsl()`, a CSS var)
 * goes through `color-mix`, so Graphviz's named colours work too.
 */
export function alpha(color: string, opacity: number): string {
    const a = Math.max(0, Math.min(1, opacity));
    if (/^#[0-9a-f]{6}$/i.test(color)) return color + Math.round(a * 255).toString(16).padStart(2, '0');
    if (/^#[0-9a-f]{3}$/i.test(color)) return '#' + [...color.slice(1)].map((c) => c + c).join('') + Math.round(a * 255).toString(16).padStart(2, '0');
    return `color-mix(in srgb, ${color} ${Math.round(a * 100)}%, transparent)`;
}
