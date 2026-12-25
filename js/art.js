// Everything drawn on the big canvas: creatures made of the player's own ink, and the five venues.
const Art = (() => {
  const { SCALE, LENGTH, TRACKS, ground, DX, BACK, clamp } = Sim, TAU = Math.PI * 2;
  const INK = '#1d1a3a', INKS = ['#1d1a3a', '#e4372f', '#f4801f', '#f7bd16', '#2f9e4f', '#11a3a3', '#2c6fe0', '#8a45cf', '#f0609e', '#8a5a34'];
  const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), mix = (a, b, t) => { const A = rgb(a), B = rgb(b); return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join(''); };
  const noise = Array.from({ length: 997 }, (_, i) => { const v = Math.sin(i * 127.1 + 3.7) * 43758.5; return (v - Math.floor(v)) * 2 - 1; });
  const hash = i => (noise[((i % 997) + 997) % 997] + 1) / 2;

  // ---------- creature skin ----------
  class Skin {
    constructor(data) {
      this.data = data; const rest = new Sim.Creature(data.rig, null, 'dash'); this.rest = rest;
      const nbr = data.rig.bodies.map(() => []); for (const [a, b] of data.rig.joints) { nbr[a].push(b); nbr[b].push(a); }
      const gap = (b, x, y) => { let m = Infinity; for (const [x1, y1, x2, y2, r] of data.rig.bodies[b]) { const dx = x2 - x1, dy = y2 - y1, L = dx * dx + dy * dy, t = L ? clamp(((x - x1) * dx + (y - y1) * dy) / L, 0, 1) : 0; m = Math.min(m, Math.hypot(x - x1 - t * dx, y - y1 - t * dy) - r); } return m; };
      const n = data.rig.bodies.length;
      const bind = pts => {
        const k = pts.length, o = { n: k, a: new Uint8Array(k), b: new Uint8Array(k), w: new Float32Array(k), l: new Float32Array(k * 4), x: new Float32Array(k), y: new Float32Array(k) };
        pts.forEach(([x, y], i) => {
          let a = 0, da = Infinity; for (let b = 0; b < n; b++) { const d = gap(b, x, y); if (d < da) { da = d; a = b; } }
          let b = a, db = Infinity; for (const q of nbr[a]) { const d = gap(q, x, y); if (d < db) { db = d; b = q; } }
          const X = x * SCALE + rest.ox, Y = -y * SCALE + rest.oy; o.a[i] = a; o.b[i] = b; o.w[i] = b === a ? 0 : clamp(0.5 - (db - da) / 26, 0, 0.5);
          o.l.set([X - rest.x0[a], Y - rest.y0[a], X - rest.x0[b], Y - rest.y0[b]], i * 4);
        }); return o;
      };
      const mask = Rig.silhouette(data.strokes); this.loops = Rig.outline(mask).map(bind);
      this.strokes = data.strokes.map(s => {
        const p = s.p, q = [[p[0], p[1]]]; for (let i = 2; i < p.length; i += 2) { const [x, y] = q[q.length - 1], d = Math.hypot(p[i] - x, p[i + 1] - y), m = Math.max(1, Math.ceil(d / 14)); for (let k = 1; k <= m; k++) q.push([x + (p[i] - x) * k / m, y + (p[i + 1] - y) * k / m]); }
        if (q.length === 1) q.push([q[0][0] + .5, q[0][1]]); return { c: INKS[s.c], lw: s.s * SCALE + 0.03, ...bind(q) };
      });
      const eyes = data.eyes.length ? data.eyes : Skin.autoEyes(data); this.eyes = eyes.map(e => ({ r: e.r * SCALE, px: 0, py: 0, vx: 0, vy: 0, ...bind([[e.x, e.y]]) }));
      // Fill colour: the most-used ink, let down with white.
      const use = {}; for (const s of data.strokes) { let L = s.s; for (let i = 2; i < s.p.length; i += 2) L += Math.hypot(s.p[i] - s.p[i - 2], s.p[i + 1] - s.p[i - 1]); use[s.c] = (use[s.c] || 0) + L * s.s; }
      if (use[0]) use[0] *= 0.3; // ink black only names the creature if there is little else
      const main = +Object.keys(use).sort((a, b) => use[b] - use[a])[0]; this.main = INKS[main]; this.fill = main ? mix(INKS[main], '#ffffff', 0.62) : '#fdfbff'; this.shade = main ? mix(INKS[main], '#ffffff', 0.28) : '#c9c6e6';
      let x0 = Infinity, x1 = -Infinity, y1 = 0; for (const l of this.loops) for (let i = 0; i < l.n; i++) { const X = rest.x0[l.a[i]] + l.l[i * 4], Y = rest.y0[l.a[i]] + l.l[i * 4 + 1]; x0 = Math.min(x0, X); x1 = Math.max(x1, X); y1 = Math.max(y1, Y); } this.w = x1 - x0; this.h = y1; this.cx = (x0 + x1) / 2;
      this.seed = Math.floor(Math.random() * 900); this.t = Math.random() * 9;
    }
    // No eyes drawn? Give it some, on whatever is most like a head.
    static autoEyes(data) {
      let best = null; data.rig.bodies.forEach(b => b.forEach(([x1, y1, x2, y2, r]) => { for (const [x, y] of [[x1, y1], [x2, y2]]) { const s = x * 0.9 - y * 1.1 + r * 3; if (!best || s > best.s) best = { s, x, y, r }; } }));
      const r = clamp(best.r * 0.42, 7, 15); return [{ x: best.x + r * 0.2, y: best.y - best.r * 0.25, r }, { x: best.x + r * 2, y: best.y - best.r * 0.22, r: r * 0.86 }];
    }
    pose(o, c, boil) {
      const { x, y, a, b, w, l } = o, C = c.c, S = c.s;
      for (let i = 0; i < o.n; i++) {
        const p = a[i], k = i * 4; let X = c.x[p] + C[p] * l[k] - S[p] * l[k + 1], Y = c.y[p] + S[p] * l[k] + C[p] * l[k + 1]; const v = w[i];
        if (v > 0) { const q = b[i]; X = X * (1 - v) + v * (c.x[q] + C[q] * l[k + 2] - S[q] * l[k + 3]); Y = Y * (1 - v) + v * (c.y[q] + S[q] * l[k + 2] + C[q] * l[k + 3]); }
        if (boil) { X += noise[(i * 7 + boil) % 997] * 0.007; Y += noise[(i * 11 + boil + 400) % 997] * 0.007; } x[i] = X; y[i] = Y;
      }
    }
    trace(ctx, o, closed) {
      const { x, y, n } = o; if (closed) { ctx.moveTo((x[n - 1] + x[0]) / 2, (y[n - 1] + y[0]) / 2); for (let i = 0; i < n; i++) { const j = (i + 1) % n; ctx.quadraticCurveTo(x[i], y[i], (x[i] + x[j]) / 2, (y[i] + y[j]) / 2); } ctx.closePath(); return; }
      ctx.moveTo(x[0], y[0]); for (let i = 1; i < n - 1; i++) ctx.quadraticCurveTo(x[i], y[i], (x[i] + x[i + 1]) / 2, (y[i] + y[i + 1]) / 2); ctx.lineTo(x[n - 1], y[n - 1]);
    }
    // ctx is already in world space (metres, y up). opt: ghost alpha, xray 0..1, mood
    draw(ctx, c, opt = {}) {
      const boil = opt.still ? 0 : (this.seed + Math.floor((opt.time || 0) * 7) * 131) % 900 + 1; ctx.lineJoin = ctx.lineCap = 'round';
      for (const l of this.loops) this.pose(l, c, boil);
      ctx.beginPath(); for (const l of this.loops) this.trace(ctx, l, true);
      if (opt.ghost) { ctx.globalAlpha = opt.ghost; ctx.fillStyle = opt.tint || this.main; ctx.fill('evenodd'); ctx.globalAlpha = 1; return; }
      const xr = opt.xray || 0;
      ctx.strokeStyle = 'rgba(255,250,242,.8)'; ctx.lineWidth = 0.19; ctx.stroke(); ctx.strokeStyle = INK; ctx.lineWidth = 0.085; ctx.stroke(); ctx.fillStyle = this.fill; ctx.fill('evenodd');
      // Coloured in by hand: a zigzag that stays put on the body.
      ctx.save(); ctx.clip('evenodd'); ctx.translate(c.x[0], c.y[0]); ctx.rotate(c.a[0]); const R = Math.hypot(this.w, this.h); ctx.strokeStyle = this.shade; ctx.lineWidth = 0.055; ctx.beginPath(); for (let i = 0, q = -R; q < R; i++, q += 0.1) { const z = noise[(i * 5 + this.seed) % 997] * 0.03; ctx.lineTo(q + z - R * .4, i & 1 ? R : -R); } ctx.globalAlpha = 0.5; ctx.stroke(); ctx.globalAlpha = 1; ctx.restore();
      for (const s of this.strokes) { this.pose(s, c, boil); ctx.strokeStyle = s.c; ctx.lineWidth = s.lw; ctx.beginPath(); this.trace(ctx, s); ctx.stroke(); }
      if (xr > 0) { ctx.globalAlpha = xr * 0.86; ctx.fillStyle = '#191446'; ctx.beginPath(); for (const l of this.loops) this.trace(ctx, l, true); ctx.fill('evenodd'); ctx.lineWidth = 0.05; ctx.strokeStyle = '#191446'; ctx.stroke(); ctx.globalAlpha = xr; this.bones(ctx, c, opt.grow ?? 1); ctx.globalAlpha = 1; }
      this.drawEyes(ctx, c, opt);
    }
    bones(ctx, c, grow) {
      const n = c.nc; ctx.lineCap = 'round';
      // Muscles first: a band across each joint, warm when pulling one way, cool the other.
      for (let j = 0; j < c.nj; j++) {
        const A = c.ja[j], B = c.jb[j], X = c.x[B] + c.c[B] * c.lbx[j] - c.s[B] * c.lby[j], Y = c.y[B] + c.s[B] * c.lbx[j] + c.c[B] * c.lby[j], e = c.effort[j], m = Math.min(1, Math.abs(e)) * grow;
        const toward = b => { const dx = c.x[b] - X, dy = c.y[b] - Y, d = Math.hypot(dx, dy) || 1, k = Math.min(d, 0.34) / d; return [X + dx * k, Y + dy * k]; }, [ax, ay] = toward(A), [bx, by] = toward(B), side = e > 0 ? 1 : -1, nx = -(by - ay), ny = bx - ax, L = Math.hypot(nx, ny) || 1, off = 0.1 * side;
        ctx.strokeStyle = e > 0 ? mix('#5b4a9a', '#ff5a3c', m) : mix('#5b4a9a', '#35d0ff', m); ctx.lineWidth = 0.035 + 0.085 * m; ctx.beginPath(); ctx.moveTo(ax, ay); ctx.quadraticCurveTo(X + nx / L * off, Y + ny / L * off, bx, by); ctx.stroke();
      }
      ctx.fillStyle = ctx.strokeStyle = '#fffaf0';
      for (let q = 0; q < n; q++) {
        const b = c.cb[q], C = c.c[b], S = c.s[b], x1 = c.x[b] + C * c.c1x[q] - S * c.c1y[q], y1 = c.y[b] + S * c.c1x[q] + C * c.c1y[q]; let x2 = c.x[b] + C * c.c2x[q] - S * c.c2y[q], y2 = c.y[b] + S * c.c2x[q] + C * c.c2y[q]; x2 = x1 + (x2 - x1) * grow; y2 = y1 + (y2 - y1) * grow;
        const w = clamp(c.cr[q] * 0.38, 0.03, 0.09), L = Math.hypot(x2 - x1, y2 - y1); ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); if (L < 0.05) continue;
        const ux = -(y2 - y1) / L * w * 0.5, uy = (x2 - x1) / L * w * 0.5; for (const [x, y] of [[x1, y1], [x2, y2]]) for (const s of [-1, 1]) { ctx.beginPath(); ctx.arc(x + ux * s, y + uy * s, w * 0.68, 0, TAU); ctx.fill(); }
      }
      ctx.lineWidth = 0.022; for (let j = 0; j < c.nj; j++) { const B = c.jb[j], X = c.x[B] + c.c[B] * c.lbx[j] - c.s[B] * c.lby[j], Y = c.y[B] + c.s[B] * c.lbx[j] + c.c[B] * c.lby[j]; ctx.beginPath(); ctx.arc(X, Y, 0.05 * grow, 0, TAU); ctx.fillStyle = '#ffd23f'; ctx.fill(); ctx.strokeStyle = '#191446'; ctx.stroke(); }
    }
    drawEyes(ctx, c, opt) {
      const T = (opt.time || 0) + this.t, blink = T % 3.7 < 0.11 || (T + 1.3) % 6.1 < 0.1, mood = opt.mood || 'calm';
      for (const e of this.eyes) {
        this.pose(e, c, 0); const b = e.a[0], x = e.x[0], y = e.y[0], r = e.r * (mood === 'panic' ? 1.18 : 1), C = c.c[b], S = c.s[b];
        // Pupils slosh: they lag behind the head.
        const vx = c.vx[b], vy = c.vy[b], ax = clamp((vx - (e.lvx ?? vx)) * 1.6, -1, 1), ay = clamp((vy - (e.lvy ?? vy)) * 1.6, -1, 1); e.lvx = vx; e.lvy = vy;
        e.vx += (0.42 - e.px) * 0.16 - ax * 0.35 - e.vx * 0.22; e.vy += (-0.08 - e.py) * 0.16 - ay * 0.35 - e.vy * 0.22; e.px += e.vx; e.py += e.vy; const m = Math.hypot(e.px, e.py), k = m > 0.5 ? 0.5 / m : 1; e.px *= k; e.py *= k;
        ctx.save(); ctx.translate(x, y); ctx.lineWidth = Math.max(0.026, r * 0.2); ctx.strokeStyle = INK; ctx.fillStyle = '#fff';
        ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill(); ctx.stroke();
        if (blink && mood !== 'panic') { ctx.fillStyle = this.fill; ctx.fill(); ctx.beginPath(); ctx.moveTo(-r * .8 * C, -r * .8 * S); ctx.lineTo(r * .8 * C, r * .8 * S); ctx.stroke(); }
        else if (mood === 'happy') { ctx.rotate(c.a[b]); ctx.lineCap = 'round'; ctx.lineWidth = r * 0.34; ctx.beginPath(); ctx.arc(0, -r * 0.25, r * 0.5, 0.35, Math.PI - 0.35); ctx.stroke(); }
        else { const q = r * (mood === 'panic' ? 0.3 : 0.52); ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(e.px * r, e.py * r, q, 0, TAU); ctx.fill(); ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(e.px * r - q * .3, e.py * r + q * .35, q * .3, 0, TAU); ctx.fill(); }
        ctx.restore();
      }
    }
  }

  // ---------- venues ----------
  const VENUE = {
    dash: { sky: ['#3fb6e4', '#c4f0ea'], far: ['#7fd0c4', '#4fb39d'], field: '#2f9f63', top: '#e8553a', face: '#a93524', line: '#fff7ee', text: '#ffd9c9', set: 'stadium', sun: '#ffe25e' },
    night: { sky: ['#17133f', '#7a3f8f'], far: ['#3a2a72', '#2b2160'], field: '#1d6354', top: '#d1452f', face: '#7d2320', line: '#ffeede', text: '#f3b09b', set: 'stadium', sun: null, stars: 1, lights: 1 },
    hills: { sky: ['#ff9e57', '#ffe7a3'], far: ['#e88a5c', '#b8743f'], field: '#5a9440', top: '#7cb845', face: '#7b4a2a', line: '#f4f3c4', text: '#e8b98d', set: 'trees', sun: '#fff3c0' },
    hurdles: { sky: ['#f27b93', '#ffd9b8'], far: ['#b9588e', '#8d3f7f'], field: '#5b3a80', top: '#2f74e0', face: '#1c428f', line: '#f2f7ff', text: '#b9d2ff', set: 'stadium', sun: '#fff0d0' },
    ice: { sky: ['#0f2f66', '#6fcbe2'], far: ['#9fdcec', '#5fb0d4'], field: '#b9e6f2', top: '#e6fafd', face: '#74bddb', line: '#e4372f', text: '#e9fbff', set: 'ice', stars: 1, aurora: 1 },
    moon: { sky: ['#05041a', '#2a2058'], far: ['#4a4374', '#322b5c'], field: '#6d6690', top: '#cfcade', face: '#7b7599', line: '#ffffff', text: '#d9d5ea', set: 'moon', stars: 1, earth: 1 },
  };
  const tiles = new Map();
  function tile(key, w, h, draw) { let t = tiles.get(key); if (!t) { t = document.createElement('canvas'); t.width = w; t.height = h; draw(t.getContext('2d'), w, h); tiles.set(key, t); } return t; }
  const blob = (g, x, y, r, f) => { g.fillStyle = f; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); };

  // ---------- a shaky hand ----------
  const nz = i => noise[((i % 997) + 997) % 997];
  // A path through the points as a person would draw it: extra points along the way, each a little off.
  function rough(g, pts, amp, seed, closed = true, step = 22) {
    const o = [], sharp = pts.length < 6; for (let i = 0, n = pts.length, m = closed ? n : n - 1; i < m; i++) { const [x, y] = pts[i], [X, Y] = pts[(i + 1) % n], k = Math.max(1, Math.round(Math.hypot(X - x, Y - y) / step)); if (sharp && closed) o.push([x, y]); for (let j = 0; j < k; j++) o.push([x + (X - x) * j / k, y + (Y - y) * j / k]); } // twice in one place makes a corner if (!closed) o.push(pts[pts.length - 1]);
    o.forEach((p, i) => { if (closed || (i && i < o.length - 1)) { p[0] += nz(seed * 31 + i * 7) * amp; p[1] += nz(seed * 17 + i * 11 + 300) * amp; } });
    const n = o.length, mid = (p, q) => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]; g.beginPath(); if (closed) { g.moveTo(...mid(o[n - 1], o[0])); o.forEach((p, i) => g.quadraticCurveTo(...p, ...mid(p, o[(i + 1) % n]))); g.closePath(); } else { g.moveTo(...o[0]); for (let i = 1; i < n - 1; i++) g.quadraticCurveTo(...o[i], ...mid(o[i], o[i + 1])); g.lineTo(...o[n - 1]); }
  }
  const ring = (x, y, rx, ry = rx, n = 10) => Array.from({ length: n }, (_, i) => [x + Math.cos(i / n * TAU) * rx, y + Math.sin(i / n * TAU) * ry]);
  // Scribble to and fro across a box; clip first.
  function scribble(g, x, y, w, h, gap, seed, color, lw, alpha = 1) { g.strokeStyle = color; g.lineWidth = lw; g.globalAlpha = alpha; g.beginPath(); for (let i = 0, q = -h * .6; q < w + h * .6; q += gap, i++) g.lineTo(x + q + (i & 1 ? h * .5 : 0) + nz(seed + i * 3) * gap * .7, i & 1 ? y - 3 : y + h + 3); g.stroke(); g.globalAlpha = 1; }
  // One doodled shape: colour that misses the line a bit, scribble, then the ink.
  function doodle(g, pts, fill, seed, { ink = INK, lw = 2.2, amp = 1.5, gap = 6, hatch = mix(fill, INK, .2), closed = true, twice = true } = {}) {
    g.lineJoin = g.lineCap = 'round'; g.save(); g.translate(nz(seed) * 1.2, nz(seed + 5) * 1.2); rough(g, pts, amp, seed + 1); g.fillStyle = fill; g.fill();
    if (hatch) { g.clip(); const X = pts.map(p => p[0]), Y = pts.map(p => p[1]), x = Math.min(...X), y = Math.min(...Y); scribble(g, x, y, Math.max(...X) - x, Math.max(...Y) - y, gap, seed, hatch, gap * .42, .55); } g.restore();
    g.strokeStyle = ink; g.lineWidth = lw; rough(g, pts, amp, seed + 2, closed); g.stroke(); if (twice) { g.globalAlpha = .4; g.lineWidth = lw * .6; rough(g, pts, amp * 1.6, seed + 3, closed); g.stroke(); g.globalAlpha = 1; }
  }
  const line = (g, pts, color, lw, seed = 1, amp = 1) => { g.lineJoin = g.lineCap = 'round'; g.strokeStyle = color; g.lineWidth = lw; rough(g, pts, amp, seed, false, 12); g.stroke(); };
  // Drawings are cached at twice their size, so they stay sharp.
  const sheet = (key, w, h, draw) => tile(key, w * 2, h * 2, g => { g.scale(2, 2); draw(g, w, h); });
  const cloudAt = f => sheet('cloud' + f, 170, 90, g => doodle(g, [[14, 74], [6, 58], [22, 44], [34, 46], [42, 24], [66, 14], [88, 24], [98, 36], [122, 28], [142, 42], [140, 54], [160, 62], [156, 76], [90, 80]], '#ffffff', 40 + f * 9, { ink: '#5b86b5', hatch: '#dcecf8', gap: 9, lw: 2.4, amp: 2.2 }));
  const sunAt = (c, f) => sheet('sun' + c + f, 220, 220, g => { const ink = mix(c, '#c4581a', .55); for (let i = 0; i < 14; i++) { const a = (i + nz(i + f * 7) * .12) / 14 * TAU, r = i & 1 ? 92 : 104; line(g, [[110 + Math.cos(a) * 76, 110 + Math.sin(a) * 76], [110 + Math.cos(a) * r, 110 + Math.sin(a) * r]], ink, 4.5, i + f * 20); } doodle(g, ring(110, 110, 62, 62, 14), c, 70 + f * 5, { ink, hatch: mix(c, '#ff9a2e', .4), gap: 10, lw: 3.4, amp: 2.4 }); });
  const earthAt = f => sheet('earth' + f, 180, 180, g => { doodle(g, ring(90, 90, 74, 74, 16), '#2c8be0', 90 + f * 5, { hatch: '#1c5fb0', gap: 9, lw: 3, amp: 2 }); for (const [x, y, a, b, k] of [[62, 70, 36, 24, 1], [118, 116, 25, 34, 2]]) doodle(g, ring(x, y, a, b, 9), '#4fc07a', 95 + k + f * 5, { hatch: '#2f8f55', gap: 7, lw: 2, amp: 4 }); line(g, [[34, 96], [70, 88], [110, 96], [148, 84]], 'rgba(255,255,255,.85)', 6, 3 + f); line(g, [[56, 36], [90, 30], [112, 36]], 'rgba(255,255,255,.85)', 7, 5 + f); });
  // Crayon sky: the two colours, rubbed on in long strokes.
  const skyAt = p => tile('sky' + p.sky, 1280, 720, (g, w, h) => { const b = g.createLinearGradient(0, 0, 0, h); b.addColorStop(0, p.sky[0]); b.addColorStop(1, p.sky[1]); g.fillStyle = b; g.fillRect(0, 0, w, h); g.lineCap = 'round'; for (let i = 0; i < 230; i++) { const y = hash(i * 3) * h, x = hash(i * 7) * w * 1.2 - 200, l = 160 + hash(i * 5) * 420; g.globalAlpha = .05 + hash(i * 11) * .1; line(g, [[x, y], [x + l / 2, y - 14 + nz(i) * 8], [x + l, y - 22]], i % 3 ? mix(p.sky[1], '#ffffff', .4) : mix(p.sky[0], INK, .15), 4 + hash(i * 13) * 8, i, 3); } });

  const shirts = ['#ffd23f', '#ff6b4a', '#fff4e6', '#5fd3c2', '#ff8fb8', '#6f8cff', '#b7e36a'], skins = ['#f7c9a0', '#c98a5b', '#8a5636', '#ffe0c2', '#5f3b28'];
  function person(g, x, y, k, frame, ink) {
    const s = k * 9 + frame * 4, sh = shirts[Math.floor(hash(k * 5) * 7)], sk = skins[Math.floor(hash(k * 7 + 2) * 5)], hair = ['#3a2a24', '#8a4b22', '#e9b949', '#c4472d', '#5b4a86'][Math.floor(hash(k * 19) * 5)], keen = hash(k * 11) > .66, look = Math.floor(hash(k * 13) * 6), o = { ink, lw: 1.7, amp: 1.1, gap: 4.5, twice: false };
    if (keen) for (const d of [-1, 1]) { const arm = [[x + d * 7, y + 5], [x + d * 13, y - 6], [x + d * (12 + frame * 3), y - 21]]; line(g, arm, ink, 6, s + d, .8); line(g, arm, sh, 3, s + d, .8); doodle(g, ring(arm[2][0], arm[2][1] - 1, 2.8, 2.8, 6), sk, s + d, { ...o, hatch: null, lw: 1.3, amp: .5 }); }
    doodle(g, [[x - 7, y - 3], [x + 7, y - 3], [x + 11, y + 8], [x + 11, y + 30], [x - 11, y + 30], [x - 11, y + 8]], sh, s, o); if (!keen) for (const d of [-1, 1]) line(g, [[x + d * 7, y + 8], [x + d * 6, y + 20]], ink, 1.4, s + d);
    doodle(g, ring(x, y - 12, 9, 9.4, 9), sk, s + 3, { ...o, hatch: null, amp: .9 });
    if (look === 0) line(g, Array.from({ length: 9 }, (_, i) => [x - 9 + i * 2.3, y - (i & 1 ? 25 : 18) + Math.abs(i - 4) * .8]), hair, 2.6, s, .6); // spikes
    else if (look === 1) for (let i = 0; i < 5; i++) { g.strokeStyle = hair; g.lineWidth = 2; g.beginPath(); g.arc(x - 8 + i * 4, y - 20 + Math.abs(i - 2) * 1.6, 3, 0, TAU); g.stroke(); } // curls
    else if (look === 2) doodle(g, [[x - 10, y - 17], [x + 10, y - 17], [x + 1, y - 34]], shirts[(k * 3 + 1) % 7], s + 6, { ...o, amp: .7 }); // party hat
    else if (look === 3) { doodle(g, [[x - 10, y - 16], [x - 7, y - 24], [x + 6, y - 24], [x + 9, y - 16]], shirts[(k * 5 + 3) % 7], s + 6, { ...o, amp: .7 }); line(g, [[x + 6, y - 16], [x + 15, y - 15]], ink, 2.6, s); } // cap
    else if (look === 4) line(g, [[x - 10, y - 4], [x - 11, y - 16], [x - 4, y - 22], [x + 5, y - 22], [x + 10, y - 15]], hair, 3.4, s, .8); // bob
    g.fillStyle = ink; for (const d of [-1, 5]) { g.beginPath(); g.arc(x + d, y - 13, 1.25, 0, TAU); g.fill(); } g.strokeStyle = ink; g.lineWidth = 1.4; g.beginPath(); if (keen) { g.ellipse(x + 2.2, y - 8, 2.4, 2 + frame, 0, 0, TAU); g.fill(); } else { g.arc(x + 2, y - 10, 3, .3, 2.6); g.stroke(); }
  }
  const lampAt = () => sheet('lamp', 120, 430, g => { const o = { ink: '#0b0822', lw: 2.4, hatch: '#3d3470' }; doodle(g, [[55, 50], [65, 50], [66, 430], [54, 430]], '#2a2358', 3, o); doodle(g, [[13, 9], [107, 11], [106, 55], [14, 54]], '#2a2358', 6, o); for (let k = 0; k < 8; k++) doodle(g, ring(27 + (k % 4) * 22, 21 + (k >> 2) * 21, 8, 8, 8), '#fff6cf', k, { ...o, hatch: null, lw: 1.6, amp: .9 }); });
  // Terraces full of spectators; frames 0 and 1 have alternate people bobbing.
  const stands = (v, frame) => sheet('stands' + v.top + frame, 1200, 230, (g, w, h) => {
    const base = mix(v.far[1], '#1d1a3a', .35), ink = mix(base, INK, .72); g.fillStyle = base; g.fillRect(0, 40, w, h);
    for (let r = 0; r < 4; r++) {
      const y = 78 + r * 42; g.fillStyle = mix(base, '#ffffff', .06 + r * .05); g.fillRect(0, y, w, 42); scribble(g, 0, y, w, 42, 12, r * 40, mix(base, '#ffffff', .2), 3, .3); line(g, [[0, y], [w / 2, y], [w, y]], ink, 1.8, r + 3, 1.4);
      for (let q = -1; q < 41; q++) { const i = (q + 40) % 40, k = r * 53 + i; if (hash(k * 3 + 1) < .1) continue; person(g, (q + .5) * 30 + (r & 1) * 12 - 6 + noise[k] * 5, y - ((k + frame) & 1 ? 5 : 0), k, frame, ink); }
      if (r < 3) for (const [q, word, c] of [[[5, 'GO!', '#fff4e6'], [27, 'WOO', '#ffd23f']], [[15, 'GO GO', '#ffd23f'], [34, 'YAY', '#fff4e6']], [[9, 'HI MUM', '#fff4e6'], [22, 'RUN!', '#ff8fb8']]][r]) { const X = q * 30, Y = y - 28 - (frame ? 4 : 0), W = word.length * 6 + 9; line(g, [[X, Y + 8], [X, Y + 32]], ink, 3, q); doodle(g, [[X - W, Y - 11], [X + W, Y - 13], [X + W - 1, Y + 11], [X - W + 1, Y + 12]], c, q + frame * 3, { ink, lw: 1.8, amp: .8, hatch: null }); g.save(); g.translate(X, Y); g.rotate(-.03 + frame * .06); g.fillStyle = INK; g.font = '800 15px "Shantell Sans", "Comic Sans MS", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(word, 0, 1); g.restore(); }
    }
    g.globalAlpha = .22; g.fillStyle = base; g.fillRect(0, 40, w, h); g.globalAlpha = 1; // push the crowd back a little
    const top = mix(v.top, '#ffffff', .12); g.fillStyle = top; g.fillRect(0, 34, w, 10); scribble(g, 0, 34, w, 10, 9, 7, mix(top, INK, .25), 2.4, .5); for (const y of [34, 44]) line(g, [[0, y], [w / 2, y], [w, y]], ink, 2, y, 1.2);
    for (let i = 0; i < 30; i++) doodle(g, [[i * 40 + 5, 45], [i * 40 + 35, 45], [i * 40 + 20 + (frame ? 2 : -2), 69]], shirts[i % 7], i * 3 + frame, { ink, lw: 1.8, amp: 1, gap: 5 });
  });
  const hillsTile = (v, k) => sheet('far' + v.far[k] + k, 1600, 260, (g, w, h) => { const c = v.far[k], top = Array.from({ length: 81 }, (_, i) => { const u = i / 80 * TAU; return [i * 20, h * (k ? .52 : .4) + Math.sin(u * 3 + k * 2) * 34 + Math.sin(u * 7 + k) * 14 + Math.sin(u * 2) * 20]; }); g.beginPath(); g.moveTo(0, h); for (const p of top) g.lineTo(...p); g.lineTo(w, h); g.fillStyle = c; g.fill(); g.save(); g.clip(); g.lineCap = g.lineJoin = 'round'; scribble(g, 0, 40, w, h, 16, k * 50, mix(c, k ? INK : '#ffffff', .2), 5, .4); g.restore(); line(g, top, mix(c, INK, .42), 3, k + 1, 1.6); });
  const trees = v => sheet('trees', 1200, 230, (g, w, h) => { for (let i = 0; i < 16; i++) {
    const x = (i + .5) * 75 + noise[i * 3] * 24, s = .7 + hash(i * 5) * .6, y = h, red = i % 3 === 1, c = red ? '#e07a3a' : i % 3 ? '#5da044' : '#4a9048', ink = mix(c, INK, .68), o = { ink, lw: 2.6, amp: 1.6 }; doodle(g, [[x - 6 * s, y + 4], [x - 4 * s, y - 62 * s], [x + 4 * s, y - 62 * s], [x + 7 * s, y + 4]], '#8a5636', i, o);
    if (i % 4 === 2) { for (let q = 0; q < 3; q++) doodle(g, [[x - (40 - q * 9) * s, y - (44 + q * 32) * s], [x + (40 - q * 9) * s, y - (44 + q * 32) * s], [x, y - (92 + q * 30) * s]], c, i * 5 + q, { ...o, gap: 7 }); continue; }
    const puff = Array.from({ length: 22 }, (_, q) => { const a = q / 22 * TAU, r = (q & 1 ? 52 : 42) * s; return [x + Math.cos(a) * r, y - 90 * s + Math.sin(a) * r * .86]; }); doodle(g, puff, c, i * 5, { ...o, gap: 9 }); for (let q = 0; q < 4; q++) { const X = x + nz(i * 9 + q) * 26 * s, Y = y - (88 + nz(i * 7 + q) * 24) * s; if (red) doodle(g, ring(X, Y, 5 * s, 5 * s, 7), '#ffd23f', q, { ...o, lw: 1.8, amp: .6, hatch: null }); else line(g, [[X - 7 * s, Y], [X, Y + 5 * s], [X + 7 * s, Y]], ink, 2, q); }
  } });
  const bergs = v => sheet('bergs', 1200, 230, (g, w, h) => { const ink = '#3a7fa5'; for (let i = 0; i < 8; i++) {
    const x = i * 150 + 50 + noise[i] * 30, a = 60 + hash(i * 3) * 80, b = 60 + hash(i * 7) * 110; doodle(g, [[x - a, h + 4], [x - a * .5, h - b * .7], [x, h - b], [x + a * .6, h - b * .5], [x + a, h + 4]], '#e2f8fd', i * 5, { ink, lw: 2.6, hatch: null, amp: 2 }); doodle(g, [[x, h - b], [x + a * .6, h - b * .5], [x + a, h + 4], [x + a * .1, h + 4]], '#a9deee', i * 5 + 2, { ink, lw: 2, gap: 8, hatch: '#6db9d6' });
    if (i % 3 === 0) { const p = x + a + 14, q = { lw: 2, amp: .7, hatch: null, twice: false }; doodle(g, ring(p, h - 22, 13, 22), '#2b2850', i, q); doodle(g, ring(p + 3, h - 17, 7, 14, 8), '#ffffff', i, q); doodle(g, [[p + 9, h - 36], [p + 21, h - 32], [p + 9, h - 29]], '#f4801f', i, q); blob(g, p + 5, h - 36, 2.4, '#fff'); for (const d of [-6, 6]) line(g, [[p + d - 3, h], [p + d + 4, h]], '#f4801f', 3.4, i); }
  } });
  const lunar = v => sheet('lunar', 1200, 230, (g, w, h) => {
    const c = v.far[1], ink = '#15112f', o = { ink, lw: 2.6, amp: 1.2 }, top = Array.from({ length: 61 }, (_, i) => [i * 20, h - 40 - Math.abs(Math.sin(i / 60 * TAU * 2)) * 60 - hash(i % 60) * 12]); g.beginPath(); g.moveTo(0, h); for (const p of top) g.lineTo(...p); g.lineTo(w, h); g.fillStyle = c; g.fill(); g.save(); g.clip(); scribble(g, 0, 90, w, 140, 14, 9, mix(c, '#ffffff', .2), 4, .35); g.restore(); line(g, top, mix(c, '#ffffff', .3), 2.6, 4, 1.5); for (const [X, Y, r] of [[120, 200, 22], [560, 196, 30], [700, 214, 14], [1040, 204, 24]]) { line(g, ring(X, Y, r, r * .3).concat([[X + r, Y]]), mix(c, '#ffffff', .3), 2.2, X); }
    const x = 380; for (const d of [-1, 1]) doodle(g, [[x + d * 22, h - 74], [x + d * 50, h - 8], [x + d * 20, h - 30]], '#e4372f', 5 + d, o); doodle(g, [[x - 26, h - 30], [x - 28, h - 90], [x - 18, h - 140], [x, h - 180], [x + 18, h - 140], [x + 28, h - 90], [x + 26, h - 30]], '#f6f1ff', 8, { ...o, hatch: '#cfc6ea', gap: 9 }); doodle(g, [[x - 17, h - 142], [x, h - 182], [x + 17, h - 142]], '#e4372f', 11, o); doodle(g, ring(x, h - 104, 13), '#35d0ff', 13, { ...o, gap: 5 }); line(g, [[x - 12, h - 22], [x - 6, h - 2], [x, h - 20], [x + 7, h], [x + 12, h - 22]], '#ffd23f', 4, 15);
    line(g, [[822, h], [822, h - 114]], '#d9d5ea', 5, 16); doodle(g, [[825, h - 110], [854, h - 104], [886, h - 112], [884, h - 74], [854, h - 70], [826, h - 76]], '#ffd23f', 17, { ...o, gap: 6 }); blob(g, 846, h - 95, 3.6, INK); blob(g, 864, h - 95, 3.6, INK); line(g, [[844, h - 86], [855, h - 81], [867, h - 87]], INK, 2.4, 18);
  });

  const venue = (track, dark) => VENUE[track === 'dash' && dark ? 'night' : track];
  // view: { W, H, x, y, s, floor } - world point (x, y) lands at (W/2 + (px - x) * s, floor - (py - y) * s)
  const sx = (v, x) => v.W / 2 + (x - v.x) * v.s, sy = (v, y) => v.floor - (y - v.y) * v.s;
  function strip(g, img, v, par, base, h, alpha = 1) { const k = h / img.height, w = img.width * k; let x = -((v.x * v.s * par) % w); if (x > 0) x -= w; g.globalAlpha = alpha; for (; x < v.W; x += w) g.drawImage(img, x, base - h, w + 1, h); g.globalAlpha = 1; }
  const laneShift = k => [-0.2 * k, 0.47 * k];

  function backdrop(g, v, track, o) {
    const p = venue(track, o.dark), { W, H } = v, t = o.time || 0, far = laneShift(o.lanes || 2), hz = Math.min(sy(v, far[1]) + v.s * 0.1, H * 0.93);
    g.fillStyle = p.sky[1]; g.fillRect(0, 0, W, H); g.drawImage(skyAt(p), 0, 0, W, hz); const beat = Math.floor(t * 2.5) % 3; // redrawn a few times a second, like a flick book
    const u = Math.min(W, H * 1.5) / 1000;
    if (p.stars) for (let i = 0; i < 90; i++) { const x = hash(i * 3) * W, y = hash(i * 7 + 1) * hz * 0.7, a = 0.35 + 0.65 * Math.abs(Math.sin(t * 0.8 + i)); r = 2 + hash(i) * 3.4; g.globalAlpha = a; g.strokeStyle = i % 5 ? '#fff' : '#ffe9a0'; g.lineWidth = 1.5; g.lineCap = 'round'; g.beginPath(); for (let k = 0; k < (i % 3 ? 2 : 3); k++) { const q = k * Math.PI / (i % 3 ? 2 : 3) + i; g.moveTo(x - Math.cos(q) * r, y - Math.sin(q) * r); g.lineTo(x + Math.cos(q) * r, y + Math.sin(q) * r); } g.stroke(); } g.globalAlpha = 1;
    if (p.aurora) for (let k = 0; k < 3; k++) { g.beginPath(); for (let x = -10, i = 0; x <= W + 20; x += 13 * u + 4, i++) { const y = Math.sin(x / 190 + t * 0.35 + k * 2) * 26 * u + Math.sin(x / 70 + t * 0.2) * 9 * u; g.moveTo(x + nz(i + k * 50) * 5, hz * (0.16 + k * 0.09) + y + nz(i * 3) * 16 * u); g.lineTo(x + 9, hz * (0.38 + k * 0.07) + y + nz(i * 5 + 9) * 22 * u); } g.globalAlpha = 0.28; g.strokeStyle = ['#5dffb0', '#4be3ff', '#c08bff'][k]; g.lineWidth = 5 * u + 2; g.lineCap = 'round'; g.stroke(); g.globalAlpha = 1; }
    const stamp = (img, x, y, r) => g.drawImage(img, x - r, y - r, r * 2, r * 2); if (p.sun) stamp(sunAt(p.sun, beat), W * 0.8, hz * 0.24, 110 * u); if (p.earth) stamp(earthAt(beat), W * 0.78, hz * 0.26, 88 * u);
    if (!p.stars) for (let i = 0; i < 6; i++) { const span = W + 400 * u, x = ((hash(i * 9) * span + t * (6 + i) - v.x * v.s * 0.03) % span + span) % span - 200 * u; const k = (0.7 + hash(i * 3) * 0.7) * u; g.drawImage(cloudAt((beat + i) % 3), x - 85 * k, hz * (0.12 + hash(i * 5) * 0.34) - 60 * k, 170 * k, 90 * k); }
    strip(g, hillsTile(p, 0), v, 0.08, hz, 250 * u, p.set === 'moon' ? .8 : 1); strip(g, hillsTile(p, 1), v, 0.14, hz, 200 * u);
    if (p.lights) for (let i = -1; i < 5; i++) { const x = ((i * 460 * u - v.x * v.s * 0.22) % (2300 * u) + 2300 * u) % (2300 * u) - 230 * u, y = hz - 380 * u; g.drawImage(lampAt(), x - 60 * u, y - 44 * u, 120 * u, 430 * u); const b = g.createRadialGradient(x, y, 0, x, y, 210 * u); b.addColorStop(0, 'rgba(255,244,200,.42)'); b.addColorStop(1, 'rgba(255,244,200,0)'); g.fillStyle = b; g.fillRect(x - 210 * u, y - 210 * u, 420 * u, 420 * u); }
    const mid = { stadium: () => stands(p, Math.floor(t * (o.cheer ? 7 : 1.6)) & 1), trees: () => trees(p), ice: () => bergs(p), moon: () => lunar(p) }[p.set](); strip(g, mid, v, 0.34, hz - (p.set === 'stadium' ? 14 * u : 0), (p.set === 'stadium' ? 250 : 210) * u);
    g.fillStyle = p.field; g.fillRect(0, hz - 16 * u, W, H); if (p.set !== 'moon') g.fillStyle = mix(p.field, '#ffffff', 0.1); for (let i = 0, w = 150 * u, x = -((v.x * v.s * 0.6) % (2 * w)) - 2 * w; x < W; x += 2 * w, i++) g.fillRect(x, hz - 16 * u, w, H); const off = v.x * v.s * .6, gap = 15 * u + 3; g.strokeStyle = mix(p.field, INK, .45); g.lineWidth = Math.max(1.4, 2 * u); g.lineCap = g.lineJoin = 'round'; g.beginPath(); for (let i = Math.floor(off / gap) - 1; i * gap - off < W + gap; i++) { const x = i * gap - off, y = hz - 16 * u + nz(i) * 2; if (p.set === 'stadium' || p.set === 'trees') { g.lineTo(x, y); g.lineTo(x + gap * .35, y - (6 + hash(i * 3) * 6) * u); g.lineTo(x + gap * .6, y); } else g.lineTo(x, y); } g.stroke();
  }
  function track(g, v, id, o) {
    const p = venue(id, o.dark), n = o.lanes || 2, x0 = v.x - v.W / 2 / v.s - 2, x1 = v.x + v.W / 2 / v.s + 2, [fx, fy] = laneShift(n), H = Sim.heightAt;
    const flat = ground[id].flat || id === 'hurdles', base = x => flat ? 0 : H(id, x), i0 = Math.floor(x0 / .4), i1 = Math.ceil(x1 / .4), S = v.s;
    // A long line along the ground, shaky but fixed to the spot; seed -1 for a straight one.
    const run = (dx, dy, seed, amp = .022, back) => { for (let q = 0, n = i1 - i0; q <= n; q++) { const i = back ? i1 - q : i0 + q, x = i * .4; g.lineTo(sx(v, x + dx), sy(v, base(x) + dy + (seed < 0 ? 0 : nz(i * 13 + seed * 71) * amp))); } }, stroke = (dx, dy, seed, color, lw, alpha = 1, amp) => { g.strokeStyle = color; g.lineWidth = lw; g.globalAlpha = alpha; g.beginPath(); run(dx, dy, seed, amp); g.stroke(); g.globalAlpha = 1; };
    const near = -0.3, ax = -near * .4, edge = mix(p.face, INK, .55), thin = Math.max(1.3, S * .028); g.lineCap = g.lineJoin = 'round'; // a little apron in front of lane one
    g.fillStyle = p.top; g.beginPath(); run(ax, near, 1); run(fx, fy, 2, .022, true); g.fill();
    // Felt-tip streaks along the lanes.
    for (let k = 0, m = n * 3; k < m; k++) { const q = (k + .5) / 3, [a, b] = laneShift(q); g.setLineDash([S * (2.2 + hash(k * 3) * 3), S * (.3 + hash(k * 5)), S * (1 + hash(k * 7) * 2), S * .5]); g.lineDashOffset = v.x * S + k * S * 1.7; stroke(a, b, k + 20, k & 1 ? mix(p.top, '#ffffff', .3) : mix(p.top, INK, .22), S * .07, .34, .05); } g.setLineDash([]);
    if (id === 'ice') { g.strokeStyle = 'rgba(80,170,205,.6)'; g.lineWidth = thin; g.beginPath(); for (let i = Math.floor(x0 / 1.5); i < x1 / 1.5; i++) { const X = sx(v, i * 1.5 + hash(i * 3 + 90)), Y = sy(v, fy * (.12 + .7 * hash(i + 60))), l = S * (.3 + hash(i + 20) * .5); g.moveTo(X, Y); g.lineTo(X + l, Y - l * .4); if (i & 1) { g.moveTo(X + S * .14, Y + S * .02); g.lineTo(X + l + S * .05, Y - l * .3); } } g.stroke(); }
    if (id === 'moon') { g.strokeStyle = 'rgba(80,70,125,.75)'; g.lineWidth = thin; for (let i = Math.floor(x0 / 1.7); i < x1 / 1.7; i++) { const x = i * 1.7 + hash(i * 3 + 9), k = hash(i * 7 + 90) * n * .9, [a, b] = laneShift(k), X = sx(v, x + a), Y = sy(v, H(id, x) + b), r = S * (.12 + hash(i) * .2); g.fillStyle = 'rgba(90,82,130,.22)'; g.beginPath(); g.ellipse(X, Y, r, S * .055, 0, 0, TAU); g.fill(); g.beginPath(); g.ellipse(X, Y, r, S * .055, 0, .5, TAU - .2); g.stroke(); } }
    // face
    g.fillStyle = p.face; g.beginPath(); run(ax, near, 1); g.lineTo(sx(v, x1 + 1), v.H + 9); g.lineTo(sx(v, x0 - 1), v.H + 9); g.fill(); g.strokeStyle = mix(p.face, '#ffffff', .16); g.lineWidth = S * .06; g.beginPath(); for (let i = i0; i <= i1; i++) { const X = sx(v, i * .4), Y = sy(v, base(i * .4) + near) + S * .1; g.moveTo(X, Y + S * (.05 + hash(i) * .1)); g.lineTo(X - S * .3, Y + S * (.55 + hash(i * 3) * .5)); } g.globalAlpha = .5; g.stroke(); g.globalAlpha = 1;
    stroke(ax, near, 1, edge, thin * 1.7); stroke(ax, near - .02, 3, edge, thin * .7, .5, .04); stroke(fx, fy, 2, edge, thin);
    // lane lines
    for (let k = 0; k < n; k++) { const [a, b] = laneShift(k); stroke(a, b, k + 5, p.line, Math.max(1.6, S * .04), id === 'moon' || id === 'hills' ? .6 : .95); }
    const quad = (pts, fill, seed, ink = edge) => { const o = pts.map(([x, y], i) => [x + nz(seed * 9 + i) * S * .02, y + nz(seed * 5 + i + 50) * S * .02]); g.beginPath(); for (const q of o) g.lineTo(...q); g.closePath(); g.fillStyle = fill; g.fill(); g.strokeStyle = ink; g.lineWidth = thin; g.stroke(); };
    const tile4 = (x, w, r0, r1, f, seed) => { const y = base(x), [a, b] = laneShift(r0), [c, d] = laneShift(r1); quad([[sx(v, x + a), sy(v, y + b)], [sx(v, x + w + a), sy(v, y + b)], [sx(v, x + w + c), sy(v, y + d)], [sx(v, x + c), sy(v, y + d)]], f, seed); };
    tile4(0, .13, 0, n, p.line, 1); if (x1 > LENGTH - 2 && x0 < LENGTH + 2) for (let r = 0; r < n * 3; r++) for (let q = 0; q < 2; q++) tile4(LENGTH + q * .22, .22, r / 3, (r + 1) / 3, (r + q) & 1 ? '#fff' : INK, r * 2 + q);
    // distances painted on the kerb
    g.fillStyle = p.text; g.textAlign = 'center'; g.textBaseline = 'top'; g.font = `800 ${Math.max(12, v.s * .42)}px "Shantell Sans", "Comic Sans MS", sans-serif`;
    for (let x = Math.max(0, Math.ceil(x0 / 5) * 5); x <= Math.min(LENGTH, x1); x += 5) { const Y = sy(v, (id === 'hurdles' ? 0 : H(id, x)) + near) + v.s * .16; g.fillRect(sx(v, x) - 1, Y - v.s * .14, 2.5, v.s * .1); g.fillText(x === 0 ? 'Start' : x === LENGTH ? 'Finish' : x + ' m', sx(v, x), Y); }
    if (id === 'hurdles') for (let k = 0; k < 9; k++) { const x = 5 + k * 4; if (x < x0 - 1 || x > x1 + 1) continue; const h = H(id, x + .13) || .22, a = x - .1, b = x + .34, face = k & 1 ? '#ffd23f' : '#ff7a4a'; const P = (x, y) => [sx(v, x), sy(v, y)], ink = mix(face, INK, .8); quad([P(a, 0), P(a, h), P(a + fx, h + fy), P(a + fx, fy)], mix(face, INK, .25), k, ink); quad([P(a, h), P(b, h), P(b + fx, h + fy), P(a + fx, h + fy)], mix(face, '#ffffff', .4), k + 20, ink); quad([P(a, 0), P(b, 0), P(b, h), P(a, h)], face, k + 40, ink); g.strokeStyle = mix(face, INK, .25); g.lineWidth = thin * .8; g.globalAlpha = .7; g.beginPath(); for (let j = 1; j < 9; j++) { const [q, w] = laneShift(j / 9 * n); g.moveTo(...P(a + q + .06, h + w)); g.lineTo(...P(b + q - .06, h + w + .06)); } g.stroke(); g.globalAlpha = 1; }
  }
  // The finish arch: back post before the runners, front post after.
  function arch(g, v, id, o, front) {
    const n = o.lanes || 2, y0 = Sim.heightAt(id, LENGTH), [a, b] = front ? laneShift(-0.3) : laneShift(n + .15), X = sx(v, LENGTH + .2 + a), Y = sy(v, y0 + b), h = 3.6 * v.s; if (X < -200 * v.s || X > v.W + 200) return;
    const S = v.s, box = (pts, fill, k) => { g.beginPath(); pts.forEach(([x, y], i) => g.lineTo(x + nz(k * 7 + i) * S * .02, y + nz(k * 3 + i + 40) * S * .02)); g.closePath(); g.fillStyle = fill; g.fill(); g.strokeStyle = INK; g.lineWidth = Math.max(1.3, S * .028); g.lineJoin = 'round'; g.stroke(); };
    for (let k = 0; k < 12; k++) { const t = Y - h + k * h / 12, w = S * .075; box([[X - w, t], [X + w, t], [X + w, t + h / 12], [X - w, t + h / 12]], k & 1 ? front ? '#fff7ee' : '#d9d2e8' : '#e4372f', k + (front ? 20 : 0)); } if (!front) return;
    const [c, d] = laneShift(n + .15), X2 = sx(v, LENGTH + .2 + c), Y2 = sy(v, y0 + d) - h, q = (t, u) => [X + (X2 - X) * t, Y - h + (Y2 - Y + h) * t + S * .28 * u]; for (let i = 0; i < 8; i++) for (let j = 0; j < 2; j++) box([q(i / 8, j), q((i + 1) / 8, j), q((i + 1) / 8, j + 1), q(i / 8, j + 1)], (i + j) & 1 ? '#fff' : INK, i * 2 + j + 40);
  }
  function shadow(g, v, c, id, lane) { const [a, b] = laneShift(lane); let m = Infinity; for (let i = 0; i < c.nb; i++) m = Math.min(m, c.y[i]); const x = c.x[0], y = Sim.heightAt(id, x), k = clamp(1 - (m - y - .3) * .4, .25, 1); const X = sx(v, x + a), Y = sy(v, y + b), R = v.s * (.55 + c.size * .55) * k, h = v.s * .1; g.fillStyle = `rgba(29,16,50,${.16 * k})`; g.beginPath(); g.ellipse(X, Y, R, h, 0, 0, TAU); g.fill(); g.strokeStyle = `rgba(29,16,50,${.42 * k})`; g.lineWidth = Math.max(1.2, v.s * .025); g.lineCap = g.lineJoin = 'round'; g.beginPath(); for (let i = 0; i <= 18; i++) { const u = i / 9 - 1, w = Math.sqrt(1 - u * u * .96) * h * (.8 + hash(i) * .4); g.lineTo(X + u * R + (i & 1 ? 5 : -5), Y + (i & 1 ? -w : w)); } g.stroke(); }
  // Run draw(ctx) in world space for something standing in a lane.
  function inLane(g, v, lane, draw) { const [a, b] = laneShift(lane); g.save(); g.translate(sx(v, a), sy(v, b)); g.scale(v.s, -v.s); draw(g); g.restore(); }

  // ---------- particles ----------
  class Bits {
    constructor() { this.p = []; }
    puff(x, y, lane, color, n = 4, k = 1) { for (let i = 0; i < n && this.p.length < 400; i++) this.p.push({ x, y, lane, vx: (Math.random() - .6) * 1.6 * k, vy: Math.random() * 1.3 * k, r: .05 + Math.random() * .09, t: 0, life: .45 + Math.random() * .35, color, g: -.6 }); }
    confetti(x, y, lane, n = 90) { for (let i = 0; i < n; i++) this.p.push({ x: x + (Math.random() - .5) * 2, y: y + Math.random(), lane, vx: (Math.random() - .5) * 7, vy: 3 + Math.random() * 6, r: .06 + Math.random() * .07, t: 0, life: 2.4 + Math.random() * 1.6, color: shirts[i % 7], g: -5, flat: 1, spin: Math.random() * 9 }); }
    step(dt) { for (const p of this.p) { p.t += dt; p.vy += p.g * dt; if (p.flat) { p.vx *= .97; p.vy = Math.max(p.vy, -1.7); } p.x += p.vx * dt; p.y += p.vy * dt; } this.p = this.p.filter(p => p.t < p.life); }
    draw(g, v) { for (const p of this.p) { const [a, b] = laneShift(p.lane), X = sx(v, p.x + a), Y = sy(v, p.y + b), k = 1 - p.t / p.life; g.fillStyle = p.color; if (p.flat) { g.globalAlpha = Math.min(1, k * 3); g.save(); g.translate(X, Y); g.rotate(p.spin + p.t * 4); g.scale(1, Math.abs(Math.cos(p.t * 9 + p.spin)) + .15); g.beginPath(); g.rect(-p.r * v.s, -p.r * v.s * .6, p.r * 2 * v.s, p.r * 1.2 * v.s); g.fill(); g.strokeStyle = INK; g.lineWidth = 1; g.stroke(); g.restore(); } else { const r = p.r * v.s * (1.6 - k * .6); g.globalAlpha = k * .75; g.beginPath(); g.arc(X, Y, r, 0, TAU); g.fill(); g.strokeStyle = INK; g.lineWidth = 1.3; g.beginPath(); g.arc(X, Y, r, p.r * 90, p.r * 90 + 4.4); g.stroke(); } } g.globalAlpha = 1; }
  }
  // A still portrait of a creature on a transparent ground, for cards and lists.
  function portrait(canvas, skin, { pad = .12, mood = 'calm' } = {}) {
    const g = canvas.getContext('2d'), W = canvas.width, H = canvas.height; g.clearRect(0, 0, W, H); const s = Math.min(W * (1 - pad * 2) / skin.w, H * (1 - pad * 2) / skin.h); g.save(); g.translate(W / 2 - skin.cx * s, H - (H - skin.h * s) / 2); g.scale(s, -s); skin.draw(g, skin.rest, { still: 1, mood, time: 1 }); g.restore();
  }
  return { Skin, Bits, backdrop, track, arch, shadow, inLane, portrait, venue, laneShift, sx, sy, INK, INKS, mix, rough };
})();
