// The live demos on how.html. Everything here runs the game's own physics, rigging and learning.
{
  const $ = id => document.getElementById(id), el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
  const { clamp, INPUTS, HZ, LENGTH } = Sim, STEP = 1 / HZ, INK = Art.INK, RED = '#e4372f', BLUE = '#2c8fe0', dark = matchMedia('(prefers-color-scheme: dark)'), calm = matchMedia('(prefers-reduced-motion: reduce)');
  const house = HOUSE_DATA.codes.map(Codec.decode), by = n => house.find(c => c.name === n), brain = (c, t = 'dash') => c.brains[t].g;
  const skins = new Map(), skinOf = c => { if (!skins.has(c)) skins.set(c, new Art.Skin(c)); return skins.get(c); };
  const css = n => getComputedStyle(document.body).getPropertyValue(n), ink = () => dark.matches ? '#fff4e6' : INK, press = (b, on) => b.setAttribute('aria-pressed', on), secs = t => t.toFixed(1) + ' seconds', metres = d => Math.max(0, d).toFixed(1) + ' metres';
  let paused = calm.matches, time = 0;

  // ---------- canvases that only work while you can see them ----------
  const panes = [];
  function pane(id, { step, paint, first }) {
    const c = $(id), p = { c, g: c.getContext('2d'), W: 0, H: 0, on: false, dirty: true, step, paint, first };
    new ResizeObserver(() => { const r = c.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1); p.W = r.width; p.H = r.height; p.d = d; c.width = Math.round(r.width * d); c.height = Math.round(r.height * d); p.dirty = true; }).observe(c);
    new IntersectionObserver(([e]) => { p.on = e.isIntersecting; p.dirty = true; if (p.on && p.first) { p.first(); p.first = null; } }, { rootMargin: '60px' }).observe(c);
    panes.push(p); return p;
  }
  let then = performance.now(), acc = 0;
  function frame(now) {
    requestAnimationFrame(frame); acc = Math.min(acc + (now - then) / 1000, STEP * 5); then = now; let n = 0; while (acc >= STEP) { acc -= STEP; n++; } if (!n) return; if (!paused) time += n * STEP;
    for (const p of panes) { if (!p.on || !p.W) continue; const go = p.step && (!paused || p.force); if (go) for (let i = 0; i < n; i++) p.step(); if (!go && !p.dirty) continue; p.dirty = false; p.g.setTransform(p.d, 0, 0, p.d, 0, 0); p.paint(p.g, p.W, p.H); }
  }
  const pauseBtn = $('pause'), sync = () => { press(pauseBtn, paused); pauseBtn.textContent = paused ? 'Move all' : 'Pause all'; };
  pauseBtn.onclick = () => { paused = !paused; sync(); }; sync();
  const redraw = () => panes.forEach(p => { p.dirty = true; }); dark.addEventListener('change', redraw); document.fonts?.ready.then(redraw); document.fonts?.addEventListener?.('loadingdone', redraw);

  // A stretch of track with runners on it: [{ c, run, lane, ghosts, xray }], back lane first.
  function scene(g, W, H, runners, camX, { track = 'dash', lanes = 2, tall = 5.4 } = {}) {
    const s = Math.min(H / tall, W / 6), v = { W, H, x: camX, y: 0, s, floor: H - s * .95 }, o = { lanes, time, dark: dark.matches };
    Art.backdrop(g, v, track, o); Art.track(g, v, track, o); Art.arch(g, v, track, o, false);
    for (const r of runners) { Art.shadow(g, v, r.run, track, r.lane); Art.inLane(g, v, r.lane, q => { for (const h of r.ghosts || []) skinOf(r.c).draw(q, h, { ghost: .13 }); skinOf(r.c).draw(q, r.run, { time, xray: r.xray ?? 0 }); }); }
    Art.arch(g, v, track, o, true); return v;
  }
  // Has this attempt run out of road or luck?
  const over = (r, t0) => r.broken || r.t > 40 || r.finish && r.t > r.finish + .8 || r.t - t0.t > 3;
  const mark = (r, m) => { if (r.front() > m.x + .3) { m.x = r.front(); m.t = r.t; } };
  const start = () => ({ x: 0, t: 0 });

  // ---------- top of the page ----------
  { const c = by('Flo'); let run, m; const reset = () => { run = new Sim.Creature(c.rig, brain(c), 'dash'); m = start(); }; reset();
    pane('hero', { step() { run.step(); mark(run, m); if (over(run, m)) reset(); }, paint: (g, W, H) => scene(g, W, H, [{ c, run, lane: 1, xray: .8 }], run.x[0] + 1, { tall: 5.2 }) }); }

  // ---------- ink to bones ----------
  let current; const changed = [];
  {
    const U = Rig.W, paintOn = (id, draw) => { const c = $(id), g = c.getContext('2d'); g.setTransform(c.width / U, 0, 0, c.width / U, 0, 0); g.clearRect(0, 0, U, Rig.H); g.lineCap = g.lineJoin = 'round'; draw(g); };
    const inkLine = (g, s) => { g.strokeStyle = Art.INKS[s.c]; g.lineWidth = s.s; g.beginPath(); g.moveTo(s.p[0], s.p[1]); for (let i = 0; i < s.p.length; i += 2) g.lineTo(s.p[i], s.p[i + 1] + .1); g.stroke(); };
    const shape = (g, mask) => { g.beginPath(); for (const l of Rig.outline(mask)) { l.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.closePath(); } };
    const picks = ['Biscuit', 'Flo', 'Crabitha', 'Noodle']; let strokes = [], cur = null, mine = false;
    function show(name) {
      const c = name ? { ...by(name), brains: {} } : { name: 'Your doodle', ...Rig.hatch(strokes, []), brains: {} }; if (!c.rig) { $('boneCount').textContent = strokes.length ? 'Nothing to bend yet. Add a leg?' : 'Waiting for a drawing'; for (const id of ['solid', 'depth', 'bones']) paintOn(id, () => {}); return sheet(strokes, []); }
      const mask = Rig.silhouette(c.strokes), { D, GW, GH, CELL, PAD, root, lines } = Rig.middle(mask), top = Math.max(...D); current = c;
      sheet(c.strokes, c.eyes);
      paintOn('solid', g => { shape(g, mask); g.fillStyle = '#8fb8ee'; g.fill('evenodd'); g.strokeStyle = INK; g.lineWidth = 4; g.stroke(); });
      paintOn('depth', g => {
        const t = el('canvas', { width: GW, height: GH }), q = t.getContext('2d'), im = q.createImageData(GW, GH); for (let i = 0; i < D.length; i++) if (mask[i]) { const k = Math.sqrt(D[i] / top), a = [214, 230, 250], b = [44, 60, 150]; for (let j = 0; j < 3; j++) im.data[i * 4 + j] = a[j] + (b[j] - a[j]) * k; im.data[i * 4 + 3] = 255; }
        q.putImageData(im, 0, 0); g.imageSmoothingEnabled = false; g.drawImage(t, -(PAD + .5) * CELL, -(PAD + .5) * CELL, GW * CELL, GH * CELL);
        g.lineWidth = 4; g.strokeStyle = RED; for (const l of lines) { g.beginPath(); l.forEach(p => g.lineTo(...p)); g.stroke(); } g.fillStyle = '#ffd23f'; g.strokeStyle = INK; g.lineWidth = 3; g.beginPath(); g.arc(...root, 9, 0, 7); g.fill(); g.stroke();
      });
      paintOn('bones', g => {
        shape(g, mask); g.fillStyle = '#e9e4f7'; g.fill('evenodd'); g.strokeStyle = INK; for (const b of c.rig.bodies) for (const [x1, y1, x2, y2] of b) { g.lineWidth = 9; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2 + .1); g.stroke(); }
        for (const [, , x, y] of c.rig.joints) { g.fillStyle = '#ffd23f'; g.lineWidth = 3; g.beginPath(); g.arc(x, y, 8, 0, 7); g.fill(); g.stroke(); }
      });
      $('boneCount').textContent = `${c.rig.joints.length} joints${c.grew ? ', and it grew legs' : ''}`; changed.forEach(f => f());
    }
    const sheet = (ss, eyes) => paintOn('ink', g => { for (const s of ss) inkLine(g, s); if (cur) inkLine(g, cur); for (const e of eyes) { g.fillStyle = '#fff'; g.strokeStyle = INK; g.lineWidth = 3; g.beginPath(); g.arc(e.x, e.y, e.r, 0, 7); g.fill(); g.stroke(); g.fillStyle = INK; g.beginPath(); g.arc(e.x + e.r * .3, e.y, e.r * .5, 0, 7); g.fill(); } if (!ss.length && !cur) { g.fillStyle = '#5d5876'; g.font = '700 34px "Shantell Sans", sans-serif'; g.textAlign = 'center'; g.fillText('Draw something with legs', U / 2, Rig.H / 2); } });
    const buttons = [...picks, 'Draw your own'].map((n, i) => el('button', { type: 'button', className: 'chip', textContent: n, onclick() { mine = i === picks.length; strokes = []; buttons.forEach(b => press(b, b === this)); show(mine ? null : n); } })); $('picks').append(...buttons);
    const pad = $('ink'), pos = e => { const r = pad.getBoundingClientRect(); return [clamp((e.clientX - r.left) / r.width * U, 4, U - 4), clamp((e.clientY - r.top) / r.height * Rig.H, 4, Rig.H - 4)].map(Math.round); };
    pad.addEventListener('pointerdown', e => { if (e.button || cur) return; e.preventDefault(); try { pad.setPointerCapture(e.pointerId); } catch {} if (!mine) { mine = true; strokes = []; buttons.forEach((b, i) => press(b, i === picks.length)); } cur = { c: 7, s: 16, p: pos(e), id: e.pointerId }; sheet(strokes, []); });
    pad.addEventListener('pointermove', e => { if (cur?.id !== e.pointerId) return; const [x, y] = pos(e), p = cur.p; if (Math.hypot(x - p.at(-2), y - p.at(-1)) > 5 && p.length < 1200) { p.push(x, y); sheet(strokes, []); } });
    const up = e => { if (cur?.id !== e.pointerId) return; if (strokes.length < 60) strokes.push({ c: cur.c, s: cur.s, p: cur.p }); cur = null; show(); }; pad.addEventListener('pointerup', up); pad.addEventListener('pointercancel', up);
    buttons[0].click(); document.fonts?.ready.then(() => { if (mine && !strokes.length) sheet([], []); });
  }

  // ---------- be the brain ----------
  {
    const c = by('Flo'), parts = [['Front hip', 1], ['Front knee', 5], ['Back hip', 2], ['Back knee', 6]], want = new Float64Array(c.rig.joints.length); let run, auto = false, best = 0, m;
    const rows = parts.map(([name, j]) => { const i = el('input', { type: 'range', min: -100, max: 100, value: 0 }), b = el('b', { textContent: '0°' }); i.oninput = () => { if (auto) drive(false); want[j] = i.value / 100; label(); p.force = true; clearTimeout(p.rest); p.rest = setTimeout(() => { p.force = false; }, 900); }; $('sliders').append(el('label', {}, name, i, b)); return { i, b, j }; });
    const angle = (j, v) => v > 0 ? v * run.hi[j] : -v * run.lo[j], label = () => rows.forEach(r => { r.b.textContent = Math.round(angle(r.j, r.i.value / 100) * 57.2958) + '°'; });
    const reset = () => { run = new Sim.Creature(c.rig, auto ? brain(c) : null, 'dash'); if (!auto) run.think = () => { for (let j = 0; j < run.nj; j++) run.target[j] = angle(j, want[j]); }; m = start(); best = 0; };
    const drive = on => { auto = on; press($('takeOver'), on); if (!on) { rows.forEach(r => { want[r.j] = r.i.value / 100; }); const old = run; reset(); for (const k of ['x', 'y', 'a', 'vx', 'vy', 'w', 'c', 's']) run[k].set(old[k]); } else reset(); };
    $('takeOver').onclick = () => { drive(!auto); p.force = auto; p.dirty = true; }; $('standUp').onclick = () => { if (!auto) rows.forEach(r => { r.i.value = 0; want[r.j] = 0; }); reset(); label(); p.dirty = true; };
    reset(); const p = pane('puppet', {
      step() { run.step(); mark(run, m); if (auto) { if (over(run, m)) reset(); for (const r of rows) { const t = run.target[r.j]; r.i.value = 100 * (t > 0 ? t / run.hi[r.j] : -t / run.lo[r.j]); } label(); } else if (run.broken || run.finish) reset(); best = Math.max(best, run.front()); },
      paint(g, W, H) { scene(g, W, H, [{ c, run, lane: 1, xray: .85 }], run.x[0] + .6); const f = auto ? '' : run.touch[0] > .5 ? ' It fell over.' : best > 5 ? ' That counts as walking.' : ''; $('puppetSays').textContent = `${metres(run.front())}.${f}`; },
    });
  }

  // ---------- the table of numbers ----------
  {
    const plugs = [['Clock', [1, 2, 3, 4]], ['Balance', [5, 6]], ['Speed', [7, 8]], ['Height', [9]], ['Look ahead', [10, 11]], ['Touch', [12]]], NAMES = ['constant', 'clock', 'clock', 'clock ×2', 'clock ×2', 'lean', 'tipping', 'speed', 'rising', 'height', 'near', 'far', 'touch'];
    let c = by('Flo'), out = new Set(), run, m; const glow = new Float64Array(14 * INPUTS);
    const genome = () => { const g = Float64Array.from(brain(c)); for (const k of out) for (const i of plugs[k][1]) for (let j = 0; j < c.rig.joints.length; j++) g[1 + j * INPUTS + i] = 0; return g; };
    const reset = () => { run = new Sim.Creature(c.rig, genome(), 'dash'); m = start(); };
    function change() { reset(); glow.fill(0); const r = Sim.attempt(c.rig, genome(), 'dash', 40), names = [...out].map(k => plugs[k][0].toLowerCase()), what = !out.size ? 'With everything plugged in' : out.size === plugs.length ? 'With everything unplugged' : `Without ${names.length > 1 ? names.slice(0, -1).join(', ') + ' or ' + names.at(-1) : names[0]}`; $('brainSays').textContent = `${what}, ${c.name} ${r.time ? `finishes in ${secs(r.time)}` : `gets ${metres(r.dist)}`}.`; size(); a.dirty = b.dirty = true; }
    const size = () => { $('table').style.height = c.rig.joints.length * 19 + 66 + 'px'; };
    $('plugs').append(...plugs.map(([n], k) => { const b = el('button', { type: 'button', className: 'chip', textContent: n, onclick() { out.has(k) ? out.delete(k) : out.add(k); press(b, !out.has(k)); change(); } }); press(b, true); return b; }));
    const cs = ['Flo', 'Biscuit', 'Table', 'Noodle'].map(n => el('button', { type: 'button', className: 'chip', textContent: n, onclick() { c = by(n); cs.forEach(b => press(b, b === this)); change(); } })); $('brainPicks').append(...cs);
    const a = pane('brain', { step() { run.step(); mark(run, m); if (over(run, m)) reset(); for (let j = 0; j < run.nj; j++) for (let i = 0; i < INPUTS; i++) { const k = j * INPUTS + i; glow[k] += (run.genome[1 + k] * run.in[i] - glow[k]) * .35; } }, paint: (g, W, H) => scene(g, W, H, [{ c, run, lane: 1 }], run.x[0] + 1) });
    const b = pane('table', { step() {}, paint(g, W, H) {
      const n = run.nj, x0 = 26, barW = Math.min(150, W * .2), w = (W - x0 - barW - 14) / INPUTS, y0 = 62, h = (H - y0 - 2) / n, I = ink(); g.clearRect(0, 0, W, H); g.font = '600 13px "Shantell Sans", sans-serif'; g.textBaseline = 'middle';
      for (let i = 0; i < INPUTS; i++) { const off = [...out].some(k => plugs[k][1].includes(i)); g.save(); g.translate(x0 + w * (i + .5) - 2, y0 - 6); g.rotate(-.95); g.fillStyle = I; g.globalAlpha = off ? .35 : 1; g.fillText(NAMES[i], 0, 0); g.restore(); if (i & 1) { g.fillStyle = I; g.globalAlpha = .05; g.fillRect(x0 + w * i, y0, w, h * n); g.globalAlpha = 1; } }
      g.textAlign = 'left'; g.fillStyle = I; g.textAlign = 'right'; g.fillText('asks for', W - 2, y0 - 12);
      for (let j = 0; j < n; j++) {
        const y = y0 + h * (j + .5); g.fillStyle = I; g.globalAlpha = .7; g.textAlign = 'right'; g.fillText(j + 1, x0 - 8, y); g.textAlign = 'left'; g.globalAlpha = 1;
        for (let i = 0; i < INPUTS; i++) { const v = glow[j * INPUTS + i], x = x0 + w * (i + .5); g.fillStyle = I; g.globalAlpha = .25; g.beginPath(); g.arc(x, y, 1.3, 0, 7); g.fill(); g.globalAlpha = 1; const r = Math.min(h, w) * .5 * Math.min(1, Math.sqrt(Math.abs(v) / 1.6)); if (r > 1) { g.fillStyle = v > 0 ? RED : BLUE; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); } }
        const mid = W - barW / 2, t = run.target[j], q = t > 0 ? t / run.hi[j] : -t / run.lo[j]; g.fillStyle = q > 0 ? RED : BLUE; g.fillRect(mid, y - h * .3, q * barW / 2, h * .6); g.fillStyle = I; g.fillRect(mid - .75, y - h * .5, 1.5, h);
      }
    } });
    cs[0].click();
  }

  // ---------- two numbers on a hill ----------
  {
    const bump = (x, y, cx, cy, sx, sy, t) => { const c = Math.cos(t), s = Math.sin(t), u = ((x - cx) * c + (y - cy) * s) / sx, v = ((y - cy) * c - (x - cx) * s) / sy; return Math.exp(-u * u - v * v); };
    const height = (x, y) => bump(x, y, 1.15, .35, .95, .26, .5) + .5 * bump(x, y, -.75, -.45, .5, .4, 0) - .06 * ((x - .6) ** 2 + y * y);
    let evo, litter, idx, path, phase, wait = 0, going = false, from = [-.5, .75], seed = 3, map, mapKey = '';
    const reset = () => { evo = new EvoLib.Evo(2, { pop: 48, sigma: .28, mean: from, seed: seed++ }); path = [from.slice()]; litter = null; phase = 0; say(); }, say = () => { $('hillSays').textContent = `Batch ${evo.gen}, height ${Math.round(100 * height(...evo.mean))} of 100`; };
    // Three beats: scatter the batch, rank it, move.
    function beat() { if (phase === 0) { litter = evo.ask(); idx = null; phase = 1; } else if (phase === 1) { const s = litter.map(p => height(p[0], p[1])); idx = s.map((_, i) => i).sort((a, b) => s[b] - s[a]); p.s = s; phase = 2; } else { evo.tell(p.s); path.push([...evo.mean]); phase = 0; say(); } p.dirty = true; }
    const p = pane('hill', { step() { if (going || p.force) { if (wait-- <= 0) { beat(); wait = going ? 11 : 26; if (!going && phase === 0) p.force = false; if (going && evo.gen >= 40) play(false); } } }, paint(g, W, H) {
      const S = W / 4, X = x => W / 2 + x * S, Y = y => H / 2 - y * S, key = W + '|' + H + dark.matches; if (key !== mapKey) { mapKey = key; const k = 2, w = Math.ceil(W / k), h = Math.ceil(H / k); map = el('canvas', { width: w, height: h }); const q = map.getContext('2d'), im = q.createImageData(w, h), lo = dark.matches ? [44, 38, 92] : [226, 240, 222], hi = dark.matches ? [150, 205, 140] : [70, 150, 84]; const lev = (x, y) => Math.floor(clamp(height((x * k - W / 2) / S, (H / 2 - y * k) / S) + .25, 0, 1.2) * 11); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const l = lev(x, y), t = l / 13, e = l !== lev(x + 1, y) || l !== lev(x, y + 1), i = (y * w + x) * 4; for (let j = 0; j < 3; j++) im.data[i + j] = (lo[j] + (hi[j] - lo[j]) * t) * (e ? .72 : 1); im.data[i + 3] = 255; } q.putImageData(im, 0, 0); }
      g.drawImage(map, 0, 0, W, H); const I = ink(); g.lineCap = g.lineJoin = 'round';
      { const M = evo.M, r = 2 * evo.sigma; g.strokeStyle = I; g.lineWidth = 2; g.setLineDash([6, 6]); g.beginPath(); for (let i = 0; i <= 40; i++) { const a = i / 40 * 6.2832, u = Math.cos(a) * r, v = Math.sin(a) * r; g.lineTo(X(evo.mean[0] + M[0] * u + M[1] * v), Y(evo.mean[1] + M[2] * u + M[3] * v)); } g.stroke(); g.setLineDash([]); }
      if (litter) litter.forEach((q, i) => { const good = idx && idx.indexOf(i) < 24; g.beginPath(); g.arc(X(q[0]), Y(q[1]), good ? 5 : 4, 0, 7); g.fillStyle = good ? RED : '#fffaf2'; g.fill(); g.strokeStyle = INK; g.lineWidth = 1.5; g.stroke(); });
      g.strokeStyle = I; g.lineWidth = 3; g.beginPath(); for (const q of path) g.lineTo(X(q[0]), Y(q[1])); g.stroke(); g.beginPath(); g.arc(X(evo.mean[0]), Y(evo.mean[1]), 8, 0, 7); g.fillStyle = '#ffd23f'; g.fill(); g.strokeStyle = INK; g.stroke();
    } });
    const play = on => { going = on; p.force = on; press($('hillPlay'), on); $('hillPlay').textContent = on ? 'Stop' : 'Keep going'; };
    $('hillStep').onclick = () => { if (going) play(false); p.force = true; wait = 0; }; $('hillPlay').onclick = () => { if (!going && evo.gen >= 40) reset(); play(!going); wait = 0; }; $('hillReset').onclick = () => { play(false); reset(); p.dirty = true; };
    $('hill').addEventListener('click', e => { const r = $('hill').getBoundingClientRect(), S = r.width / 4; from = [(e.clientX - r.left - r.width / 2) / S, (r.height / 2 - e.clientY + r.top) / S]; play(false); reset(); p.dirty = true; }); reset();
  }

  // ---------- the real thing ----------
  {
    let c, trainer = null, on = false, cols = [], latest = null, now = null, m, idle;
    const say = () => { const s = trainer?.school, h = s?.champ; $('schoolSays').textContent = !s?.gen ? on ? 'Making the first batch' : '' : `${s.attempts.toLocaleString('en')} attempts. Best so far: ${h.time ? secs(h.time) : metres(h.dist)}.`; };
    const button = () => { $('teach').textContent = on ? 'Pause' : trainer ? 'Carry on' : `Teach ${c.name === 'Your doodle' ? 'your doodle' : c.name} to walk`; $('forget').disabled = !trainer; };
    function reset() { trainer?.stop(); trainer = null; on = false; cols = []; latest = now = null; c = current; idle = new Sim.Creature(c.rig, null, 'dash'); button(); say(); a.dirty = b.dirty = true; }
    function begin() {
      trainer = new Trainer({ rig: c.rig, brains: {} }, 'dash', (o, litter) => { const good = new Set(o.idx.slice(0, 24)), ch = trainer.school.champ; cols.push({ dots: rs.map((r, i) => [r.dist / Math.max(r.t, .5), good.has(i)]), best: ch.dist / (ch.time || Math.max(ch.t, 1)) }); latest = { g: ch.g, ghosts: litter.filter((_, i) => i % 4 === 1).slice(0, 11) }; say(); b.dirty = true; });
      let rs = []; const s = trainer.school, tell = s.tell.bind(s); s.tell = (r, race) => { rs = r; return tell(r, race); }; const mine = trainer; trainer.held = () => mine === trainer && (!on || document.hidden || !(a.on || b.on)); trainer.run().catch(e => { console.error(e); $('schoolSays').textContent = 'The lesson stopped. Start over to try again.'; });
    }
    $('teach').onclick = () => { on = !on; if (on && !trainer) begin(); if (on) a.force = true; else a.force = false; button(); say(); a.dirty = true; }; $('forget').onclick = reset;
    const a = pane('school', { step() { if (!on) return; if ((!now || now.done) && latest) { const mk = g => new Sim.Creature(c.rig, g, 'dash'); now = { run: mk(latest.g), ghosts: latest.ghosts.map(mk) }; m = start(); } if (!now) return; now.run.step(); mark(now.run, m); for (const q of now.ghosts) if (q.t < 14 && !q.finish) q.step(); now.done = over(now.run, m); }, paint: (g, W, H) => scene(g, W, H, [{ c, run: now?.run || idle, ghosts: now?.ghosts, lane: 1 }], (now?.run || idle).x[0] + 1) });
    const b = pane('chart', { paint(g, W, H) {
      const I = ink(), L = 34, B = 24, show = Math.max(24, Math.min(70, Math.floor((W - L) / 11))), view = cols.slice(-show), top = Math.max(4, Math.ceil(Math.max(0, ...view.map(q => Math.max(q.best, ...q.dots.map(d => d[0])))))), w = (W - L - 4) / show, Y = v => H - B - Math.max(0, v) / top * (H - B - 10); g.clearRect(0, 0, W, H); g.font = '600 13px "Shantell Sans", sans-serif'; g.fillStyle = I; g.textBaseline = 'middle'; g.textAlign = 'right';
      for (let v = 0; v <= top; v += top > 6 ? 4 : 2) { g.globalAlpha = .75; g.fillText(v, L - 8, Y(v)); g.globalAlpha = .15; g.fillRect(L, Y(v), W - L, 1.5); } g.globalAlpha = .75; g.textAlign = 'left'; g.fillText(cols.length ? 'metres per second, by batch' : 'Each attempt will be a dot here', L, H - 9); g.globalAlpha = 1;
      view.forEach((q, i) => { const x = L + w * (i + .5); for (const good of [false, true]) for (const [v, k] of q.dots) { if (k !== good) continue; g.globalAlpha = k ? .8 : .28; g.fillStyle = k ? RED : I; g.beginPath(); g.arc(x, Y(v), 2.6, 0, 7); g.fill(); } }); g.globalAlpha = 1;
      g.strokeStyle = I; g.lineWidth = 3; g.lineJoin = 'round'; g.beginPath(); view.forEach((q, i) => g.lineTo(L + w * (i + .5), Y(q.best))); g.stroke();
    } });
    changed.push(reset); reset();
  }

  // ---------- twins ----------
  {
    const c = by('Crabitha'), T = 'hurdles', g0 = brain(c, T), g1 = Float64Array.from(g0); g1[5] += 1 / 256; const EXPECT = '12ad5b37'; let A, B, hold = 0;
    // Every position and speed at the finish, boiled down to eight characters.
    const race = g => { const r = new Sim.Creature(c.rig, g, T); while (!r.finish && r.t < 40) r.step(); let h = 0x811c9dc5; for (const a of [r.x, r.y, r.a, r.vx, r.vy, r.w]) for (const v of new Uint8Array(a.buffer)) h = Math.imul(h ^ v, 16777619) >>> 0; return { t: r.finish, print: h.toString(16).padStart(8, '0') }; };
    const reset = () => { A = new Sim.Creature(c.rig, g0, T); B = new Sim.Creature(c.rig, g1, T); hold = 0; };
    function check() { const r = race(g0), q = race(g1); let same = 0; for (let i = 0; i < 20; i++) if (race(g0).print === r.print) same++; $('twinsSays').textContent = `Front finishes in ${r.t.toFixed(2)} seconds, back in ${q.t.toFixed(2)}. Your browser just ran the front crab's race another 20 times, and ${same === 20 ? 'every one' : same + ' of them'} matched to the last bit. Its fingerprint is ${r.print}${r.print === EXPECT ? ', the same as on the computer this page was written on' : `, but the computer this page was written on got ${EXPECT}. That's a bug, please report it`}.`; }
    reset(); const p = pane('twins', { first: check, step() { for (const r of [A, B]) if (!r.finish || r.t < r.finish + .5) r.step(); if (B.finish && A.finish && hold++ > 90 || B.t > 40) reset(); }, paint: (g, W, H) => scene(g, W, H, [{ c, run: B, lane: 1.6 }, { c, run: A, lane: .4 }], Math.min((A.x[0] + B.x[0]) / 2 + 1, LENGTH), { track: T, tall: 4.8 }) });
    $('twinsAgain').onclick = () => { reset(); p.force = true; p.dirty = true; };
  }
  requestAnimationFrame(frame);
}
