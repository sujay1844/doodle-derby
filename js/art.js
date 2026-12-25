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
      ctx.strokeStyle = INK; ctx.lineWidth = 0.085; ctx.stroke(); ctx.fillStyle = this.shade; ctx.fill('evenodd');
      ctx.save(); ctx.clip('evenodd'); ctx.translate(-0.035, 0.075); ctx.fillStyle = this.fill; ctx.beginPath(); for (const l of this.loops) this.trace(ctx, l, true); ctx.fill('evenodd'); ctx.restore();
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
  function cloud(g, x, y, s, f) { g.fillStyle = f; g.beginPath(); g.ellipse(x, y, 60 * s, 16 * s, 0, 0, TAU); g.ellipse(x - 20 * s, y - 14 * s, 24 * s, 20 * s, 0, 0, TAU); g.ellipse(x + 14 * s, y - 20 * s, 30 * s, 26 * s, 0, 0, TAU); g.fill(); }
  const shirts = ['#ffd23f', '#ff6b4a', '#fff4e6', '#5fd3c2', '#ff8fb8', '#6f8cff', '#b7e36a'], skins = ['#f7c9a0', '#c98a5b', '#8a5636', '#ffe0c2', '#5f3b28'];
  // Terraces full of spectators; frame 0/1 have alternate people bobbing.
  const stands = (v, frame) => tile('stands' + v.top + frame, 1200, 230, (g, w, h) => {
    const base = mix(v.far[1], '#1d1a3a', 0.35);
    g.fillStyle = base; g.fillRect(0, 40, w, h); for (let r = 0; r < 4; r++) {
      const y = 78 + r * 42; g.fillStyle = mix(base, '#ffffff', 0.06 + r * 0.05); g.fillRect(0, y, w, 42);
      for (let q = -1; q < 41; q++) { const i = (q + 40) % 40, k = r * 53 + i, x = (q + 0.5) * 30 + (r & 1) * 12 - 6 + noise[k] * 5, up = (k + frame) & 1 ? 5 : 0; if (hash(k * 3 + 1) < 0.1) continue; const sh = shirts[Math.floor(hash(k * 5) * 7)], sk = skins[Math.floor(hash(k * 7 + 2) * 5)]; g.fillStyle = sh; g.beginPath(); g.roundRect(x - 10, y - 4 - up, 20, 30, 8); g.fill(); if (hash(k * 11) > 0.72) { g.strokeStyle = sh; g.lineWidth = 6; g.lineCap = 'round'; g.beginPath(); g.moveTo(x - 7, y + 4 - up); g.lineTo(x - 13, y - 20 - up * 2); g.moveTo(x + 7, y + 4 - up); g.lineTo(x + 13, y - 20 - up * 2); g.stroke(); } blob(g, x, y - 13 - up, 9, sk); g.fillStyle = INK; g.fillRect(x + 1, y - 15 - up, 2.4, 3.4); g.fillRect(x + 5.5, y - 15 - up, 2.4, 3.4); if (hash(k * 13) > 0.7) { g.fillStyle = shirts[Math.floor(hash(k * 17) * 7)]; g.beginPath(); g.arc(x, y - 16 - up, 9.5, Math.PI, 0); g.fill(); } }
    }
    g.fillStyle = mix(v.top, '#ffffff', 0.12); g.fillRect(0, 34, w, 10); // canopy edge with bunting
    for (let i = 0; i < 30; i++) { g.fillStyle = shirts[i % 7]; g.beginPath(); g.moveTo(i * 40 + 4, 44); g.lineTo(i * 40 + 36, 44); g.lineTo(i * 40 + 20, 68); g.fill(); }
  });
  const hillsTile = (v, k) => tile('far' + v.far[k] + k, 1600, 260, (g, w, h) => { g.fillStyle = v.far[k]; g.beginPath(); g.moveTo(0, h); for (let x = 0; x <= w; x += 8) { const u = x / w * TAU; g.lineTo(x, h * (k ? 0.52 : 0.4) + Math.sin(u * 3 + k * 2) * 34 + Math.sin(u * 7 + k) * 14 + Math.sin(u * 2) * 20); } g.lineTo(w, h); g.fill(); });
  const trees = v => tile('trees', 1200, 230, (g, w, h) => { for (let i = 0; i < 16; i++) { const x = (i + .5) * 75 + noise[i * 3] * 24, s = 0.7 + hash(i * 5) * 0.6, y = h; g.fillStyle = '#6b3f26'; g.fillRect(x - 5 * s, y - 60 * s, 10 * s, 60 * s); const c = i % 3 === 1 ? ['#c65f2e', '#e2803d'] : ['#3f7d3a', '#5da044']; blob(g, x, y - 92 * s, 44 * s, c[0]); blob(g, x - 24 * s, y - 72 * s, 28 * s, c[0]); blob(g, x + 26 * s, y - 70 * s, 28 * s, c[0]); blob(g, x - 10 * s, y - 102 * s, 28 * s, c[1]); if (i % 3 === 1) for (let k = 0; k < 5; k++) blob(g, x + noise[i * 9 + k] * 30 * s, y - (84 + noise[i * 7 + k] * 24) * s, 4 * s, '#ffd23f'); } });
  const bergs = v => tile('bergs', 1200, 230, (g, w, h) => { for (let i = 0; i < 8; i++) { const x = i * 150 + 50 + noise[i] * 30, a = 60 + hash(i * 3) * 80, b = 60 + hash(i * 7) * 110; g.fillStyle = '#d9f5fb'; g.beginPath(); g.moveTo(x - a, h); g.lineTo(x - a * .5, h - b * .7); g.lineTo(x, h - b); g.lineTo(x + a * .6, h - b * .5); g.lineTo(x + a, h); g.fill(); g.fillStyle = '#9dd7ea'; g.beginPath(); g.moveTo(x, h - b); g.lineTo(x + a * .6, h - b * .5); g.lineTo(x + a, h); g.lineTo(x + a * .1, h); g.fill(); if (i % 3 === 0) { const p = x + a + 14; g.fillStyle = INK; g.beginPath(); g.ellipse(p, h - 20, 12, 20, 0, 0, TAU); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.ellipse(p + 2, h - 16, 7, 14, 0, 0, TAU); g.fill(); g.fillStyle = '#f4801f'; g.beginPath(); g.moveTo(p + 8, h - 32); g.lineTo(p + 19, h - 29); g.lineTo(p + 8, h - 27); g.fill(); blob(g, p + 5, h - 33, 2, '#fff'); } } });
  const lunar = v => tile('lunar', 1200, 230, (g, w, h) => { g.fillStyle = v.far[1]; g.beginPath(); g.moveTo(0, h); for (let x = 0; x <= w; x += 20) g.lineTo(x, h - 40 - Math.abs(Math.sin(x / w * TAU * 2)) * 60 - hash(x / 20) * 12); g.lineTo(w, h); g.fill(); const x = 380; g.fillStyle = '#f6f1ff'; g.beginPath(); g.moveTo(x - 26, h - 30); g.quadraticCurveTo(x - 30, h - 130, x, h - 178); g.quadraticCurveTo(x + 30, h - 130, x + 26, h - 30); g.fill(); g.fillStyle = '#e4372f'; g.beginPath(); g.moveTo(x - 15, h - 146); g.quadraticCurveTo(x - 6, h - 168, x, h - 178); g.quadraticCurveTo(x + 6, h - 168, x + 15, h - 146); g.fill(); for (const d of [-1, 1]) { g.beginPath(); g.moveTo(x + d * 24, h - 70); g.lineTo(x + d * 48, h - 10); g.lineTo(x + d * 22, h - 30); g.fill(); } blob(g, x, h - 104, 13, INK); blob(g, x, h - 104, 9, '#35d0ff'); g.fillStyle = '#d9d5ea'; g.fillRect(820, h - 110, 5, 110); g.fillStyle = '#ffd23f'; g.fillRect(825, h - 108, 58, 34); blob(g, 846, h - 93, 5, INK); blob(g, 862, h - 93, 5, INK); });

  const venue = (track, dark) => VENUE[track === 'dash' && dark ? 'night' : track];
  // view: { W, H, x, y, s, floor } - world point (x, y) lands at (W/2 + (px - x) * s, floor - (py - y) * s)
  const sx = (v, x) => v.W / 2 + (x - v.x) * v.s, sy = (v, y) => v.floor - (y - v.y) * v.s;
  function strip(g, img, v, par, base, h, alpha = 1) { const k = h / img.height, w = img.width * k; let x = -((v.x * v.s * par) % w); if (x > 0) x -= w; g.globalAlpha = alpha; for (; x < v.W; x += w) g.drawImage(img, x, base - h, w + 1, h); g.globalAlpha = 1; }
  const laneShift = k => [-0.2 * k, 0.47 * k];

  function backdrop(g, v, track, o) {
    const p = venue(track, o.dark), { W, H } = v, t = o.time || 0, far = laneShift(o.lanes || 2), hz = Math.min(sy(v, far[1]) + v.s * 0.1, H * 0.93);
    const sky = g.createLinearGradient(0, 0, 0, hz); sky.addColorStop(0, p.sky[0]); sky.addColorStop(1, p.sky[1]); g.fillStyle = sky; g.fillRect(0, 0, W, H);
    const u = Math.min(W, H * 1.5) / 1000;
    if (p.stars) for (let i = 0; i < 90; i++) { const x = hash(i * 3) * W, y = hash(i * 7 + 1) * hz * 0.7, a = 0.35 + 0.65 * Math.abs(Math.sin(t * 0.8 + i)); g.globalAlpha = a; g.fillStyle = '#fff'; g.fillRect(x, y, 1.5 + hash(i) * 2, 1.5 + hash(i) * 2); } g.globalAlpha = 1;
    if (p.aurora) for (let k = 0; k < 3; k++) { g.beginPath(); for (let x = 0; x <= W; x += 24) g.lineTo(x, hz * (0.16 + k * 0.09) + Math.sin(x / 190 + t * 0.35 + k * 2) * 26 * u + Math.sin(x / 70 + t * 0.2) * 9 * u); for (let x = W; x >= -24; x -= 24) g.lineTo(x, hz * (0.4 + k * 0.07) + Math.sin(x / 190 + t * 0.35 + k * 2) * 26 * u); g.globalAlpha = 0.17; g.fillStyle = ['#5dffb0', '#4be3ff', '#c08bff'][k]; g.fill(); g.globalAlpha = 1; }
    if (p.sun) { const x = W * 0.8, y = hz * 0.24; g.globalAlpha = 0.28; blob(g, x, y, 96 * u, p.sun); g.globalAlpha = 1; blob(g, x, y, 62 * u, p.sun); }
    if (p.earth) { const x = W * 0.78, y = hz * 0.26, r = 74 * u; blob(g, x, y, r, '#2c8be0'); g.save(); g.beginPath(); g.arc(x, y, r, 0, TAU); g.clip(); g.fillStyle = '#4fc07a'; g.beginPath(); g.ellipse(x - r * .4, y - r * .25, r * .5, r * .34, .5, 0, TAU); g.ellipse(x + r * .4, y + r * .35, r * .36, r * .5, .2, 0, TAU); g.fill(); g.fillStyle = 'rgba(255,255,255,.75)'; g.beginPath(); g.ellipse(x, y + r * .02, r * .8, r * .09, -.2, 0, TAU); g.ellipse(x - r * .2, y - r * .7, r * .6, r * .14, 0, 0, TAU); g.fill(); g.globalAlpha = .42; g.fillStyle = '#0a0830'; g.beginPath(); g.arc(x + r * .5, y + r * .35, r * 1.15, 0, TAU); g.arc(x - r * .3, y - r * .2, r * 1.1, 0, TAU, true); g.fill('evenodd'); g.restore(); }
    if (!p.stars) for (let i = 0; i < 6; i++) { const span = W + 400 * u, x = ((hash(i * 9) * span + t * (6 + i) - v.x * v.s * 0.03) % span + span) % span - 200 * u; cloud(g, x, hz * (0.12 + hash(i * 5) * 0.34), (0.7 + hash(i * 3) * 0.7) * u, 'rgba(255,255,255,.82)'); }
    strip(g, hillsTile(p, 0), v, 0.08, hz, 250 * u, p.set === 'moon' ? .8 : 1); strip(g, hillsTile(p, 1), v, 0.14, hz, 200 * u);
    if (p.lights) for (let i = -1; i < 5; i++) { const x = ((i * 460 * u - v.x * v.s * 0.22) % (2300 * u) + 2300 * u) % (2300 * u) - 230 * u, y = hz - 380 * u; g.fillStyle = '#120e30'; g.fillRect(x - 5 * u, y, 10 * u, 380 * u); g.fillRect(x - 46 * u, y - 34 * u, 92 * u, 44 * u); for (let k = 0; k < 8; k++) blob(g, x - 33 * u + (k % 4) * 22 * u, y - 24 * u + (k >> 2) * 21 * u, 8 * u, '#fff6cf'); const b = g.createRadialGradient(x, y, 0, x, y, 210 * u); b.addColorStop(0, 'rgba(255,244,200,.42)'); b.addColorStop(1, 'rgba(255,244,200,0)'); g.fillStyle = b; g.fillRect(x - 210 * u, y - 210 * u, 420 * u, 420 * u); }
    const mid = { stadium: () => stands(p, Math.floor(t * (o.cheer ? 7 : 1.6)) & 1), trees: () => trees(p), ice: () => bergs(p), moon: () => lunar(p) }[p.set](); strip(g, mid, v, 0.34, hz - (p.set === 'stadium' ? 14 * u : 0), (p.set === 'stadium' ? 250 : 210) * u);
    g.fillStyle = p.field; g.fillRect(0, hz - 16 * u, W, H); if (p.set !== 'moon') g.fillStyle = mix(p.field, '#ffffff', 0.1); for (let i = 0, w = 150 * u, x = -((v.x * v.s * 0.6) % (2 * w)) - 2 * w; x < W; x += 2 * w, i++) g.fillRect(x, hz - 16 * u, w, H);
  }
  function groundPath(track, x0, x1) { const G = ground[track]; if (G.flat || track === 'hurdles') return [[x0, 0], [x1, 0]]; const o = []; for (let i = Math.max(0, Math.floor((x0 + BACK) / DX)); i <= Math.min(G.n - 1, Math.ceil((x1 + BACK) / DX)); i++) o.push([i * DX - BACK, G.y[i]]); if (!o.length) return [[x0, 0], [x1, 0]]; if (o[0][0] > x0) o.unshift([x0, o[0][1]]); if (o[o.length - 1][0] < x1) o.push([x1, o[o.length - 1][1]]); return o; }
  function track(g, v, id, o) {
    const p = venue(id, o.dark), n = o.lanes || 2, x0 = v.x - v.W / 2 / v.s - 2, x1 = v.x + v.W / 2 / v.s + 2, line = groundPath(id, x0, x1), [fx, fy] = laneShift(n), H = Sim.heightAt;
    const path = (dx, dy, back) => { const l = back ? line.slice().reverse() : line; for (const [x, y] of l) g.lineTo(sx(v, x + dx), sy(v, y + dy)); };
    const near = -0.3; // a little apron in front of lane one
    g.fillStyle = p.top; g.beginPath(); path(-near * 0.4, near); path(fx, fy, true); g.fill();
    if (id === 'ice') { g.save(); g.clip(); g.fillStyle = 'rgba(120,205,232,.4)'; for (let i = Math.floor(x0 / 3); i < x1 / 3; i++) { const X = sx(v, i * 3 + hash(i * 3 + 90) * 2), Y = sy(v, fy * hash(i + 60)); g.beginPath(); g.moveTo(X, Y); g.lineTo(X + v.s * 1.3, Y - v.s * .5); g.lineTo(X + v.s * 1.6, Y - v.s * .5); g.lineTo(X + v.s * .3, Y); g.fill(); } g.restore(); }
    if (id === 'moon') for (let i = Math.floor(x0 / 1.7); i < x1 / 1.7; i++) { const x = i * 1.7 + hash(i * 3 + 9), k = hash(i * 7 + 90) * n * .9, [a, b] = laneShift(k); g.fillStyle = 'rgba(90,82,130,.28)'; g.beginPath(); g.ellipse(sx(v, x + a), sy(v, H(id, x) + b), v.s * (.12 + hash(i) * .2), v.s * .05, 0, 0, TAU); g.fill(); }
    // face
    g.fillStyle = p.face; g.beginPath(); path(-near * 0.4, near); g.lineTo(sx(v, x1), v.H + 9); g.lineTo(sx(v, x0), v.H + 9); g.fill();
    g.strokeStyle = mix(p.top, '#ffffff', .35); g.lineWidth = Math.max(1.5, v.s * .035); g.beginPath(); path(-near * 0.4, near); g.stroke();
    // lane lines
    g.strokeStyle = p.line; g.lineWidth = Math.max(1, v.s * .03); g.globalAlpha = id === 'moon' || id === 'hills' ? .5 : .9; for (let k = 0; k <= n; k++) { const [a, b] = laneShift(k); g.beginPath(); path(a, b); g.stroke(); } g.globalAlpha = 1;
    const band = (x, w, f) => { const y = H(id, x), [a, b] = [fx, fy]; g.fillStyle = f; g.beginPath(); g.moveTo(sx(v, x), sy(v, y)); g.lineTo(sx(v, x + w), sy(v, y)); g.lineTo(sx(v, x + w + a), sy(v, y + b)); g.lineTo(sx(v, x + a), sy(v, y + b)); g.fill(); };
    band(0, 0.12, p.line); if (x1 > LENGTH - 2 && x0 < LENGTH + 2) for (let r = 0; r < n * 3; r++) for (let q = 0; q < 2; q++) { const [a, b] = laneShift(r / 3), [c, d] = laneShift((r + 1) / 3), y = H(id, LENGTH), X = LENGTH + q * .22; g.fillStyle = (r + q) & 1 ? '#fff' : INK; g.beginPath(); g.moveTo(sx(v, X + a), sy(v, y + b)); g.lineTo(sx(v, X + .22 + a), sy(v, y + b)); g.lineTo(sx(v, X + .22 + c), sy(v, y + d)); g.lineTo(sx(v, X + c), sy(v, y + d)); g.fill(); }
    // distances painted on the kerb
    g.fillStyle = p.text; g.textAlign = 'center'; g.textBaseline = 'top'; g.font = `${Math.max(12, v.s * .42)}px "Dela Gothic One", sans-serif`;
    for (let x = Math.max(0, Math.ceil(x0 / 5) * 5); x <= Math.min(LENGTH, x1); x += 5) { const Y = sy(v, (id === 'hurdles' ? 0 : H(id, x)) + near) + v.s * .16; g.fillRect(sx(v, x) - 1, Y - v.s * .14, 2, v.s * .1); g.fillText(x === 0 ? 'Start' : x === LENGTH ? 'Finish' : x + ' m', sx(v, x), Y); }
    if (id === 'hurdles') for (let k = 0; k < 9; k++) { const x = 5 + k * 4; if (x < x0 - 1 || x > x1 + 1) continue; const h = H(id, x + .13) || .22, a = x - .1, b = x + .34, face = k & 1 ? '#ffd23f' : '#ff7a4a'; g.fillStyle = mix(face, '#ffffff', .4); g.beginPath(); g.moveTo(sx(v, a), sy(v, h)); g.lineTo(sx(v, b), sy(v, h)); g.lineTo(sx(v, b + fx), sy(v, h + fy)); g.lineTo(sx(v, a + fx), sy(v, h + fy)); g.fill(); g.fillStyle = mix(face, INK, .25); g.beginPath(); g.moveTo(sx(v, a), sy(v, 0)); g.lineTo(sx(v, a), sy(v, h)); g.lineTo(sx(v, a + fx), sy(v, h + fy)); g.lineTo(sx(v, a + fx), sy(v, fy)); g.fill(); g.fillStyle = face; g.fillRect(sx(v, a), sy(v, h), (b - a) * v.s, h * v.s); }
  }
  // The finish arch: back post before the runners, front post after.
  function arch(g, v, id, o, front) {
    const n = o.lanes || 2, y0 = Sim.heightAt(id, LENGTH), [a, b] = front ? laneShift(-0.3) : laneShift(n + .15), X = sx(v, LENGTH + .2 + a), Y = sy(v, y0 + b), h = 3.6 * v.s; if (X < -200 * v.s || X > v.W + 200) return;
    g.fillStyle = front ? '#fff7ee' : '#d9d2e8'; g.fillRect(X - v.s * .07, Y - h, v.s * .14, h); g.fillStyle = '#e4372f'; for (let k = 0; k < 6; k++) g.fillRect(X - v.s * .07, Y - h + k * h / 6, v.s * .14, h / 12); if (!front) return;
    const [c, d] = laneShift(n + .15), X2 = sx(v, LENGTH + .2 + c), Y2 = sy(v, y0 + d) - h; for (let i = 0; i < 8; i++) for (let j = 0; j < 2; j++) { const p = t => X + (X2 - X) * t, q = (t, u) => Y - h + (Y2 - Y + h) * t + v.s * .28 * u; g.fillStyle = (i + j) & 1 ? '#fff' : INK; g.beginPath(); g.moveTo(p(i / 8), q(i / 8, j)); g.lineTo(p((i + 1) / 8), q((i + 1) / 8, j)); g.lineTo(p((i + 1) / 8), q((i + 1) / 8, j + 1)); g.lineTo(p(i / 8), q(i / 8, j + 1)); g.fill(); }
  }
  function shadow(g, v, c, id, lane) { const [a, b] = laneShift(lane); let m = Infinity; for (let i = 0; i < c.nb; i++) m = Math.min(m, c.y[i]); const x = c.x[0], y = Sim.heightAt(id, x), k = clamp(1 - (m - y - .3) * .4, .25, 1); g.fillStyle = `rgba(29,16,50,${.26 * k})`; g.beginPath(); g.ellipse(sx(v, x + a), sy(v, y + b), v.s * (.55 + c.size * .55) * k, v.s * .1, 0, 0, TAU); g.fill(); }
  // Run draw(ctx) in world space for something standing in a lane.
  function inLane(g, v, lane, draw) { const [a, b] = laneShift(lane); g.save(); g.translate(sx(v, a), sy(v, b)); g.scale(v.s, -v.s); draw(g); g.restore(); }

  // ---------- particles ----------
  class Bits {
    constructor() { this.p = []; }
    puff(x, y, lane, color, n = 4, k = 1) { for (let i = 0; i < n && this.p.length < 400; i++) this.p.push({ x, y, lane, vx: (Math.random() - .6) * 1.6 * k, vy: Math.random() * 1.3 * k, r: .05 + Math.random() * .09, t: 0, life: .45 + Math.random() * .35, color, g: -.6 }); }
    confetti(x, y, lane, n = 90) { for (let i = 0; i < n; i++) this.p.push({ x: x + (Math.random() - .5) * 2, y: y + Math.random(), lane, vx: (Math.random() - .5) * 7, vy: 3 + Math.random() * 6, r: .06 + Math.random() * .07, t: 0, life: 2.4 + Math.random() * 1.6, color: shirts[i % 7], g: -5, flat: 1, spin: Math.random() * 9 }); }
    step(dt) { for (const p of this.p) { p.t += dt; p.vy += p.g * dt; if (p.flat) { p.vx *= .97; p.vy = Math.max(p.vy, -1.7); } p.x += p.vx * dt; p.y += p.vy * dt; } this.p = this.p.filter(p => p.t < p.life); }
    draw(g, v) { for (const p of this.p) { const [a, b] = laneShift(p.lane), X = sx(v, p.x + a), Y = sy(v, p.y + b), k = 1 - p.t / p.life; g.fillStyle = p.color; if (p.flat) { g.globalAlpha = Math.min(1, k * 3); g.save(); g.translate(X, Y); g.rotate(p.spin + p.t * 4); g.scale(1, Math.abs(Math.cos(p.t * 9 + p.spin)) + .15); g.fillRect(-p.r * v.s, -p.r * v.s * .6, p.r * 2 * v.s, p.r * 1.2 * v.s); g.restore(); } else { g.globalAlpha = k * .75; g.beginPath(); g.arc(X, Y, p.r * v.s * (1.6 - k * .6), 0, TAU); g.fill(); } } g.globalAlpha = 1; }
  }
  // A still portrait of a creature on a transparent ground, for cards and lists.
  function portrait(canvas, skin, { pad = .12, mood = 'calm' } = {}) {
    const g = canvas.getContext('2d'), W = canvas.width, H = canvas.height; g.clearRect(0, 0, W, H); const s = Math.min(W * (1 - pad * 2) / skin.w, H * (1 - pad * 2) / skin.h); g.save(); g.translate(W / 2 - skin.cx * s, H - (H - skin.h * s) / 2); g.scale(s, -s); skin.draw(g, skin.rest, { still: 1, mood, time: 1 }); g.restore();
  }
  return { Skin, Bits, backdrop, track, arch, shadow, inLane, portrait, venue, laneShift, sx, sy, INK, INKS, mix, cloud };
})();
