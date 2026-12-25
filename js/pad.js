// The drawing sheet.
const Pad = (() => {
  const el = document.getElementById('pad'), g = el.getContext('2d'), K = el.width / Rig.W; let strokes = [], eyes = [], past = [], cur = null, built = null, timer = 0, overlay = 0;
  const api = { ink: 0, size: 14, mode: 'draw', onChange() {}, get strokes() { return strokes; }, get eyes() { return eyes; }, get built() { return built; }, get drawing() { return !!cur; } };
  const snap = () => { past.push([strokes.slice(), eyes.slice()]); if (past.length > 80) past.shift(); };
  const pos = e => { const r = el.getBoundingClientRect(); return [Math.max(2, Math.min(Rig.W - 2, (e.clientX - r.left) / r.width * Rig.W)), Math.max(2, Math.min(Rig.H - 2, (e.clientY - r.top) / r.height * Rig.H))]; };
  // Drop points that barely change the line.
  function thin(p, tol) { const n = p.length / 2; if (n < 3) return p; const keep = new Uint8Array(n); keep[0] = keep[n - 1] = 1; const st = [[0, n - 1]]; while (st.length) { const [a, b] = st.pop(), ax = p[a * 2], ay = p[a * 2 + 1], dx = p[b * 2] - ax, dy = p[b * 2 + 1] - ay, L = dx * dx + dy * dy || 1; let w = tol, k = -1; for (let i = a + 1; i < b; i++) { const t = Math.max(0, Math.min(1, ((p[i * 2] - ax) * dx + (p[i * 2 + 1] - ay) * dy) / L)), d = Math.hypot(p[i * 2] - ax - t * dx, p[i * 2 + 1] - ay - t * dy); if (d > w) { w = d; k = i; } } if (k > 0) { keep[k] = 1; st.push([a, k], [k, b]); } } return p.filter((_, i) => keep[i >> 1]); }
  function line(s) { const p = s.p; g.strokeStyle = Art.INKS[s.c]; g.lineWidth = s.s; g.beginPath(); g.moveTo(p[0], p[1]); if (p.length < 4) g.lineTo(p[0] + .1, p[1]); for (let i = 2; i < p.length - 2; i += 2) g.quadraticCurveTo(p[i], p[i + 1], (p[i] + p[i + 2]) / 2, (p[i + 1] + p[i + 3]) / 2); if (p.length >= 4) g.lineTo(p[p.length - 2], p[p.length - 1]); g.stroke(); }
  function paint() {
    g.setTransform(K, 0, 0, K, 0, 0); g.clearRect(0, 0, Rig.W, Rig.H); g.strokeStyle = 'rgba(44,111,224,.16)'; g.lineWidth = 1.2; g.beginPath(); for (let y = 45; y < Rig.H; y += 30) { g.moveTo(8, y); for (let x = 40; x < Rig.W; x += 40) g.lineTo(x, y + Math.sin(x * .7 + y) * .9); } g.stroke(); g.lineCap = g.lineJoin = 'round';
    for (const s of strokes) line(s); if (cur) line(cur);
    for (const e of eyes) { g.fillStyle = '#fff'; g.strokeStyle = Art.INK; g.lineWidth = Math.max(2.4, e.r * .2); g.beginPath(); g.arc(e.x, e.y, e.r, 0, 7); g.fill(); g.stroke(); g.fillStyle = Art.INK; g.beginPath(); g.arc(e.x + e.r * .35, e.y, e.r * .5, 0, 7); g.fill(); }
    if (built?.rig && overlay && !cur) { g.globalAlpha = overlay; g.strokeStyle = '#1d1a3a'; g.setLineDash([1, 7]); g.lineWidth = 3; for (const b of built.rig.bodies) for (const [x1, y1, x2, y2] of b) { g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); } g.setLineDash([]); for (const j of built.rig.joints) { g.fillStyle = '#ffd23f'; g.lineWidth = 2; g.beginPath(); g.arc(j[2], j[3], 5, 0, 7); g.fill(); g.stroke(); } g.globalAlpha = 1; }
  }
  function changed() { built = null; overlay = 0; paint(); api.onChange(); clearTimeout(timer); timer = setTimeout(() => { built = strokes.length ? Rig.build(strokes) : { why: 'empty' }; api.onChange(); const t0 = performance.now(), run = () => { if (!built?.rig) return; overlay = Math.min(1, (performance.now() - t0) / 250); paint(); if (overlay < 1) requestAnimationFrame(run); }; run(); }, 120); }
  function rub(x, y) { const hit = s => { for (let i = 0; i < s.p.length; i += 2) { const j = Math.min(i + 2, s.p.length - 2), dx = s.p[j] - s.p[i], dy = s.p[j + 1] - s.p[i + 1], L = dx * dx + dy * dy, t = L ? Math.max(0, Math.min(1, ((x - s.p[i]) * dx + (y - s.p[i + 1]) * dy) / L)) : 0; if (Math.hypot(x - s.p[i] - t * dx, y - s.p[i + 1] - t * dy) < s.s / 2 + 7) return true; } return false; }; const a = strokes.filter(s => !hit(s)), b = eyes.filter(e => Math.hypot(e.x - x, e.y - y) > e.r + 5); if (a.length === strokes.length && b.length === eyes.length) return; strokes = a; eyes = b; Sound.tick(); changed(); }
  el.addEventListener('pointerdown', e => {
    if (e.button || cur) return; e.preventDefault(); const [x, y] = pos(e); try { el.setPointerCapture(e.pointerId); } catch {}
    if (api.mode === 'eyes') { if (eyes.length >= 20) return; snap(); eyes = eyes.concat({ x: Math.round(x), y: Math.round(y), r: Math.round(8 + api.size * .28) }); Sound.pop(eyes.length); changed(); return; }
    snap(); if (api.mode === 'rub') { el.rubbing = e.pointerId; rub(x, y); return; }
    if (strokes.length >= 150) return; cur = { c: api.ink, s: api.size, p: [x, y], id: e.pointerId }; clearTimeout(timer); overlay = 0; paint(); api.onChange();
  });
  el.addEventListener('pointermove', e => { if (el.rubbing === e.pointerId) return rub(...pos(e)); if (!cur || cur.id !== e.pointerId) return; for (const q of e.getCoalescedEvents?.() || [e]) { const [x, y] = pos(q), p = cur.p; if (Math.hypot(x - p[p.length - 2], y - p[p.length - 1]) > 1.6 && p.length < 4000) p.push(x, y); } paint(); });
  const up = e => { if (el.rubbing === e.pointerId) { el.rubbing = null; return; } if (!cur || cur.id !== e.pointerId) return; const { c, s, p } = cur; cur = null; strokes = strokes.concat({ c, s, p: thin(p, .9).map(Math.round) }); changed(); };
  el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
  Object.assign(api, {
    paint, undo() { const p = past.pop(); if (!p) return; [strokes, eyes] = p; changed(); }, clear() { if (!strokes.length && !eyes.length) return; snap(); strokes = []; eyes = []; changed(); },
    load(s, e) { snap(); strokes = s.map(q => ({ ...q, p: q.p.slice() })); eyes = e.map(q => ({ ...q })); changed(); }, canUndo: () => past.length > 0, now() { clearTimeout(timer); return built = built || Rig.build(strokes); },
  });
  return api;
})();
