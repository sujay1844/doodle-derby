// Hand-drawn borders for the interface: node tools/edges.js > edges.css
// Each is a nine-slice picture. The middle of every side starts and ends on the line, so it can repeat.
// A wobble squeezed into a small button turns into a notch, so there are three sizes.
const S = 30, SIZES = { e0: [72, 72], e1: [210, 72], e2: [210, 72], b1: [210, 72], b2: [210, 72], big: [400, 220], sheet: [400, 220] }, IN = 8, R = 17, rnd = i => { const v = Math.sin(i * 127.1 + 3.7) * 43758.5; return (v - Math.floor(v)) * 2 - 1; }, f = n => +n.toFixed(1);
function outline([W, H], seed, amp, dy = 0) {
  const p = [], side = (x, y, X, Y) => { const n = Math.max(1, Math.round(Math.hypot(X - x, Y - y) / 34)); for (let i = 0; i <= n; i++) { const k = i && i < n ? rnd(seed + p.length * 3) * amp : 0; p.push([x + (X - x) * i / n + (x === X ? k : 0), y + (Y - y) * i / n + (y === Y ? k : 0)]); } }, a = IN, r = W - IN, b = H - IN, c = q => (rnd(seed + q) + .4) * 2.4;
  side(S, a, W - S, a); p.push([r - R * .3 + c(1), a + R * .3 - c(1)]); side(r, S, r, H - S); p.push([r - R * .3 + c(2), b - R * .3 + c(2)]); side(W - S, b, S, b); p.push([a + R * .3 - c(3), b - R * .3 + c(3)]); side(a, H - S, a, S); p.push([a + R * .3 - c(4), a + R * .3 - c(4)]);
  const mid = (u, v) => `${f((u[0] + v[0]) / 2)} ${f((u[1] + v[1]) / 2 + dy)}`; return `M${mid(p.at(-1), p[0])}` + p.map((q, i) => `Q${f(q[0])} ${f(q[1] + dy)} ${mid(q, p[(i + 1) % p.length])}`).join('') + 'Z';
}
const uri = (W, h, body) => `url("data:image/svg+xml,${`<svg xmlns='http://www.w3.org/2000/svg' width='${W}' height='${h}' viewBox='0 0 ${W} ${h}' fill='none' stroke-linejoin='round'>${body}</svg>`.replace(/[<>#]/g, c => '%' + c.charCodeAt(0).toString(16))}")`;
const edge = (z, seed, c) => uri(...z, `<g stroke='${c}'><path d='${outline(z, seed, 2.2)}' stroke-width='3.8'/><path d='${outline(z, seed + 60, 3.4)}' stroke-width='1.5' opacity='.6'/></g>`);
// The same with a solid shadow below, for things that can be pressed.
const block = (z, seed, c) => { const [W, H] = z, a = outline(z, seed, 2.2); return uri(W, H + 10, `<mask id='m'><path d='M0 0H${W}V${H + 10}H0z' fill='white'/><path d='${a}' fill='black'/></mask><path d='${outline(z, seed + 30, 2, 8)}' fill='${c}' mask='url(#m)'/><path d='${a}' stroke='${c}' stroke-width='3.8'/>`); };
const hatch = (c, o) => `url("data:image/svg+xml,${`<svg xmlns='http://www.w3.org/2000/svg' width='96' height='48' viewBox='0 0 96 48'><g stroke='${c}' stroke-opacity='${o}' stroke-width='3.6' fill='none' stroke-linecap='round'>${Array.from({ length: 14 }, (_, i) => { const x = i * 12 - 48, k = rnd((i % 8) + 9) * 2; return `<path d='M${f(x + k)} 50Q${f(x + 22)} ${f(24 + k * 1.5)} ${f(x + 48 + k)} -2'/>`; }).join('')}</g></svg>`.replace(/[<>#]/g, c => '%' + c.charCodeAt(0).toString(16))}")`;
const INK = '#1d1a3a', CHALK = '#b3a8ee', set = n => Object.keys(SIZES).map(k => `--${k}: var(--${k}-${n})`).join('; ');
console.log(`/* Built by tools/edges.js. Ink by day, chalk by night. */
:root { ${[['ink', INK], ['chalk', CHALK]].flatMap(([n, c]) => Object.entries(SIZES).map(([k, z], i) => `--${k}-${n}: ${(/^[bs]\d?(heet)?$/.test(k) ? block : edge)(z, i * 100 + 100, c)}`)).join(';\n  ')};
  --hatch-light: ${hatch('#fff', .2)}; --hatch-warm: ${hatch('#e8860c', .3)}; --hatch-dim: ${hatch('#7a719e', .14)} }
:root { ${set('ink')} }
@media (prefers-color-scheme: dark) { :root:not([data-theme=light]) { ${set('chalk')} } }
:root[data-theme=dark] { ${set('chalk')} }`);
