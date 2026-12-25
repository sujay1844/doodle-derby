// Film strips of gaits: node tools/strip.js out.html file.json[:track] ...
const { Sim } = require('../js/sim.js'), fs = require('fs'); const [, , out, ...files] = process.argv;
const col = ['#e4472f', '#2f7de4', '#18a06a', '#c27400', '#9b3fd1', '#0aa3b5', '#d12f7f', '#667', '#7a3', '#a33', '#33a', '#3aa', '#a3a', '#aa3', '#555'];
let h = '<body style="margin:0;background:#fff;font:12px sans-serif">';
for (const f of files) {
  const [file, track = 'dash'] = f.split(':'), { rig, g } = JSON.parse(fs.readFileSync(file)), c = new Sim.Creature(rig, g, track); let s = '', n = 0, fr = 0;
  const from = 120, every = 5, N = 20; let info = '';
  for (let i = 0; i < 2400 && !c.finish; i++) {
    c.step(); if (i >= from && (i - from) % every === 0 && n < N) {
      const ox = (n % 10) * 4.2 + 2.1 - c.x[0], oy = -Math.floor(n / 10) * 3.4;
      s += `<g transform="translate(${ox},${-oy + 3})"><path d="M${c.x[0] - 2.1} 0H${c.x[0] + 2.1}" stroke="#999" stroke-width=".02"/><path d="M${Math.ceil(c.x[0]-1.5)} 0v.15" stroke="#000" stroke-width=".04"/>`;
      for (let q = 0; q < c.nc; q++) { const b = c.cb[q], C = c.c[b], S = c.s[b], X = c.x[b], Y = c.y[b]; s += `<line x1="${(X + C * c.c1x[q] - S * c.c1y[q]).toFixed(3)}" y1="${(-(Y + S * c.c1x[q] + C * c.c1y[q])).toFixed(3)}" x2="${(X + C * c.c2x[q] - S * c.c2y[q]).toFixed(3)}" y2="${(-(Y + S * c.c2x[q] + C * c.c2y[q])).toFixed(3)}" stroke="${col[b]}" stroke-width="${2 * c.cr[q]}" stroke-linecap="round" opacity=".7"/>`; }
      s += '</g>'; n++;
    }
  }
  h += `<div>${file.split('best_')[1]} freq ${c.freq.toFixed(2)}Hz finish ${c.finish.toFixed(2)} fell ${c.fell.toFixed(2)}s work ${c.work.toFixed(2)}</div><svg viewBox="0 0 42 6.6" width="1600">${s}</svg>`;
}
fs.writeFileSync(out, h);
