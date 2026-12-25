// The game: modes, camera, racing, saving and sharing.
{
  const $ = id => document.getElementById(id), body = document.body, world = $('world'), g = world.getContext('2d'), calm = matchMedia('(prefers-reduced-motion: reduce)');
  const TRACK_IDS = Codec.ID, clamp = Sim.clamp, STEP = 1 / 60, fmt = t => t.toFixed(2) + ' s', big = n => Math.round(n).toLocaleString('en');
  const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('doodle-derby-' + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('doodle-derby-' + k, JSON.stringify(v)); } catch {} } };
  const dark = () => { const t = document.documentElement.dataset.theme; return t ? t === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches; };
  const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
  let W = 0, H = 0, DPR = 1, mode = 'draw', time = 0, bits = new Art.Bits(), cur = null, skin = null, track = 'dash', view = { x: 6, s: 80, floor: 500 };
  const skins = new Map(), skinOf = c => { if (!skins.has(c)) skins.set(c, new Art.Skin(c)); return skins.get(c); };

  // ---------- house creatures ----------
  const house = HOUSE_DATA.codes.map((code, i) => { const c = Codec.decode(code); c.id = 'house' + i; c.house = true; return c; }), houseBy = n => house.find(h => h.name === n);
  const PACE = ['Bronze', 'Silver', 'Gold'], MEDAL = ['#d98a4e', '#d5dbe6', '#ffd23f'];
  const brainFor = (c, t) => (c.brains[t] || c.brains.dash || Object.values(c.brains)[0] || {}).g || null;

  // ---------- saved creatures ----------
  let mine = store.get('creatures', []).flatMap(s => { try { return [{ ...Codec.decode(s.code), id: s.id, story: s.story || {} }]; } catch { return []; } });
  const medals = store.get('medals', {});
  function save(c = cur) { if (!c || c.house) return; if (Object.keys(c.brains).length && !mine.includes(c)) mine.unshift(c); mine = mine.slice(0, 60); store.set('creatures', mine.map(m => ({ id: m.id, code: Codec.encode(m), story: Object.fromEntries(Object.entries(m.story || {}).map(([t, l]) => [t, l.map(s => ({ attempts: s.attempts, g: Array.from(s.g) }))])) }))); }
  const A = 'Sir Lady Little Big Captain Doctor Old Uncle Auntie Baron Wobbly Colonel'.split(' '), B = 'Wigglesworth Toast Pickle Bumble Kneesworth Biscotti Flapjack Trundle Noggin Sprocket Pudding Clomp Waffle Dawdle Scoot Bobbin Turnip Gherkin Crumpet Lollop'.split(' '), pick = a => a[Math.floor(Math.random() * a.length)];

  // ---------- modes ----------
  function go(m) { mode = m; body.dataset.mode = m; for (const s of ['draw', 'learn', 'meet', 'race', 'result']) $(s).hidden = s !== (m === 'birth' ? 'learn' : m); body.classList.toggle('birth', m === 'birth'); Sound.band(m === 'race'); layout(); }
  function layout() {
    W = innerWidth; H = innerHeight; DPR = Math.min(2, devicePixelRatio || 1); if (world.width !== Math.round(W * DPR) || world.height !== Math.round(H * DPR)) { world.width = Math.round(W * DPR); world.height = Math.round(H * DPR); }
    drawChart();
  }
  addEventListener('resize', layout);
  const setView = (floor, s, x) => { view = { W, H, y: 0, floor, s, x }; };

  // ---------- 1. drawing ----------
  const parade = []; let paradeNext = 0, paradeK = Math.floor(Math.random() * 12);
  Art.INKS.forEach((c, i) => $('inks').append(el('button', { type: 'button', className: 'ink', ariaLabel: ['Black', 'Red', 'Orange', 'Yellow', 'Green', 'Teal', 'Blue', 'Purple', 'Pink', 'Brown'][i], onclick() { Pad.ink = i; tool('draw'); } })));
  [...$('inks').children].forEach((b, i) => b.style.setProperty('--c', Art.INKS[i]));
  [8, 14, 24, 40].forEach((s, i) => { const b = el('button', { type: 'button', className: 'size', ariaLabel: ['Fine', 'Medium', 'Thick', 'Huge'][i], onclick() { Pad.size = s; tool(Pad.mode === 'eyes' ? 'eyes' : 'draw'); } }); b.style.setProperty('--d', [6, 11, 18, 27][i] + 'px'); b.dataset.s = s; $('sizes').append(b); });
  function tool(m) { Pad.mode = m; Sound.tick(); syncTools(); }
  function syncTools() { [...$('inks').children].forEach((b, i) => b.setAttribute('aria-pressed', Pad.mode === 'draw' && Pad.ink === i)); [...$('sizes').children].forEach(b => b.setAttribute('aria-pressed', +b.dataset.s === Pad.size)); $('eyeTool').setAttribute('aria-pressed', Pad.mode === 'eyes'); $('rubTool').setAttribute('aria-pressed', Pad.mode === 'rub'); }
  $('eyeTool').onclick = () => tool(Pad.mode === 'eyes' ? 'draw' : 'eyes'); $('rubTool').onclick = () => tool(Pad.mode === 'rub' ? 'draw' : 'rub'); $('undo').onclick = () => Pad.undo(); $('clear').onclick = () => Pad.clear();
  addEventListener('keydown', e => { if (mode === 'draw' && (e.metaKey || e.ctrlKey) && e.key === 'z') { e.preventDefault(); Pad.undo(); } });
  let lend = Math.floor(Math.random() * house.length); $('surprise').onclick = () => { const h = house[lend++ % house.length]; Pad.load(h.strokes, h.eyes); Pad.borrowed = h.name; };
  Pad.onChange = () => {
    const b = Pad.built, any = Pad.strokes.length > 0; $('padHint').hidden = any || Pad.drawing; $('alive').disabled = !b?.rig && b?.why !== 'blob'; $('undo').disabled = !Pad.canUndo(); store.set('sheet', { s: Pad.strokes, e: Pad.eyes });
    if (!any) Pad.borrowed = null; if (!b || !any) { if (!any) $('rigNote').textContent = ''; return; }
    if (Rig.stranded(b)) $('rigNote').textContent = 'Nothing to stand on, so it will grow a pair of legs.';
    else if (b.rig) { const c = new Sim.Creature(b.rig, null, 'dash'), leaf = i => !b.rig.joints.some(j => j[0] === i), feet = [...c.foot].filter((f, i) => f && leaf(i)).length, n = b.rig.joints.length; $('rigNote').textContent = `${n} joint${n > 1 ? 's' : ''}, ${!c.legged ? 'built low to the ground' : feet === 1 ? 'one leg to stand on' : `standing on ${feet} feet`}. ${n < 3 ? 'More limbs would help.' : 'Looks lively.'}`; }
    else $('rigNote').textContent = b.why === 'tiny' ? 'Bigger! It needs room for bones.' : '';
  };
  function tickDraw() {
    if (time > paradeNext && parade.length < 5) { const c = house[paradeK++ % house.length]; parade.push({ c, run: new Sim.Creature(c.rig, brainFor(c, 'dash'), 'dash'), lane: [.4, 1.5, 2.5][paradeK % 3] }); paradeNext = time + 2.6; }
    for (const p of parade) { p.run.step(); steps(p.run, p.lane, 'dash', .25); } const edge = W / view.s + 8; for (let i = parade.length; i--;) if (parade[i].run.x[0] > Math.min(edge, 60) || parade[i].run.t > 40) parade.splice(i, 1);
  }
  function paintDraw() { const s = clamp(Math.min(H / 13, W / 11), 32, 66); setView(H - Math.max(22, H * .03), s, W / 2 / s + 1.5); const o = { lanes: 3, time, dark: dark() }; Art.backdrop(g, view, 'dash', o); Art.track(g, view, 'dash', { ...o }); for (const p of parade.slice().sort((a, b) => b.lane - a.lane)) { Art.shadow(g, view, p.run, 'dash', p.lane); Art.inLane(g, view, p.lane, q => skinOf(p.c).draw(q, p.run, { time })); } bits.draw(g, view); }

  // ---------- 2. birth ----------
  let birth = null;
  $('alive').onclick = () => {
    const b = Pad.now(); if (!b.rig && b.why !== 'blob') return; const { strokes, eyes, rig, grew } = Rig.hatch(Pad.strokes.map(s => ({ ...s, p: s.p.slice() })), Pad.eyes.map(e => ({ ...e }))); if (!rig) return;
    adopt({ id: Date.now().toString(36), name: Pad.borrowed && mine.every(m => m.name !== Pad.borrowed + ' Jr.') ? Pad.borrowed + ' Jr.' : pick(A) + ' ' + pick(B), trainer: store.get('trainer', ''), strokes, eyes, rig, grew, brains: {}, story: {} });
    track = 'dash'; $('draw').querySelector('.sheet').classList.add('gone'); Sound.whoosh(); setTimeout(startBirth, calm.matches ? 0 : 420);
  };
  function adopt(c) { cur = c; skin = skinOf(c); $('name').value = c.name; }
  function startBirth() { bits.p = []; birth = { t: 0, n: 0, run: new Sim.Creature(cur.rig, null, track) }; $('attemptWord').textContent = ''; $('attempt').textContent = ''; diary(cur.grew ? 'No legs? It grew some.' : 'Finding the limbs…'); go('birth'); }
  function tickBirth() {
    const b = birth; b.t += STEP; const nj = cur.rig.joints.length, due = Math.floor((b.t - .5) / 1.1 * nj); while (b.n < Math.min(due, nj)) { Sound.bone(b.n++); if (b.n === 1) diary('Growing bones…'); if (b.n === nj) diary('Attaching muscles…'); }
    if (b.t > 2.2 && !b.fell) { b.fell = 1; Sound.drop(); } if (b.t > 2.62 && !b.land) { b.land = 1; Sound.boing(); bits.puff(b.run.x[0], 0, .7, '#fff4e6', 14, 1.6); } if (b.t > 3.5) startLearn();
  }
  const liftAt = t => t < 2.2 ? 1.1 + Math.sin(t * 2.4) * .06 : t < 2.62 ? 1.1 * (1 - ((t - 2.2) / .42) ** 2) : Math.abs(Math.sin((t - 2.62) * 9)) * .18 * Math.exp(-(t - 2.62) * 5);

  // ---------- 3. learning ----------
  const COACH = [['Walk nicely', Sim.COACH, 'Walking nicely, then.', 'Steady and tidy', '<path d="M15.1 4.2L14.8 5.8L13.8 6.2L12.4 6.2L11.4 5.4L10.8 4.4L11.1 3.4L12.7 2.4L13.5 2.6L14.3 3.5L15.8 3.9"/><path d="M12.8 8.9L11.3 13.3L11.3 14.4L14.3 17L15.4 21.8M10.9 13.9L9.5 18.4L6.7 21.3M12.3 8.4L8.7 10.6L7.6 13.4M12.4 8.3L15.5 11.8L18.3 12.6"/>'], ['Stand tall', { feet: .6, level: .75, calm: .2, hop: 0 }, 'Chin up, back straight.', 'Extra marks for staying upright', '<path d="M10.8 4.3L10.4 5.6L9.3 6.4L8.1 6.7L6.7 5.4L6.3 4.2L6.6 3.3L8.2 2.5L8.8 2.6L10.2 3.4L11.5 4"/><path d="M8.7 8.6L8.1 14.9L6.2 21.2M8.3 15.6L10.4 21.3M5 11.8L8.7 8.7L11.8 12.2M18.8 19.9L18.6 13.4L18.4 6.9L18.8 5.1M15.7 7.8L18.4 5.1L21.6 7.9"/>'], ['Bounce', { feet: .4, level: .3, calm: 0, hop: 1.6 }, 'More air under the feet!', 'Extra marks for leaving the ground', '<path d="M2.8 20.2L4 14L5 12.7L6 12.3L7.2 12.7L9.9 18.6L9.9 19.4L11.5 14L13.7 11.8L15.9 10.7"/><path d="M21.4 7.6L21.8 8.5L20.6 9.7L20 9.7L19.4 10.6L18 10.4L16.9 9.4L16.7 8.9L16.3 7.4L16.7 6.1L16.7 5.2L17.7 4.6L19.3 4.6L20 4.9L21.2 5.9L21.6 6.3L22.1 7.3"/>'], ['Flat out', { feet: .08, level: 0, calm: 0, hop: 0 }, 'Never mind the style. Run!', 'Only speed counts', '<path d="M12.7 2.8L8.9 8L5.5 13.2L5.4 13.3L11 13.3L9.9 20.3L9.6 21.3L13.7 16.5L17.5 11.4L18.8 9.9L19 9.2L13.4 9.7L12.4 8.8L13.4 2.5"/>']];
  let trainer = null, latest = null, cohort = null, coachK = 0, xray = 0, xrayOn = false, replay = null, told = {}, camX = 0;
  COACH.forEach(([label, , , , icon], i) => $('coach').append(el('button', { type: 'button', className: 'tool', innerHTML: `<svg viewBox="0 0 24 24" aria-hidden="true">${icon}</svg>${label}`, onclick() { coachK = i; syncCoach(); trainer?.coach(COACH[i][1]); diary(COACH[i][2]); Sound.pop(i); } }))); const syncCoach = () => { [...$('coach').children].forEach((b, i) => b.setAttribute('aria-pressed', i === coachK)); $('coachNote').textContent = COACH[coachK][3]; }; syncCoach();
  let diaryT = 0; function diary(t) { $('diary').textContent = t; diaryT = time; }
  const tell = (k, t) => { if (!told[k]) { told[k] = 1; diary(t); } };
  function startLearn() {
    trainer?.stop(); go('learn'); $('attemptWord').textContent = 'Attempt'; told = {}; latest = null; cohort = null; replay = null; camX = 0; const c = cur, t = track; c.story[t] ||= []; coachK = 0; syncCoach(); $('fast').setAttribute('aria-pressed', false); if (c.brains[t]) diary('Back to school.'); else if (c.brains.dash) diary(`New ground: ${Sim.TRACKS[t].name}.`);
    trainer = new Trainer(c, t, (o, litter) => {
      const s = trainer.school, ch = s.champ, first = s.history.length === 1 && trainer.fresh; const ghosts = []; for (let i = 1; i < litter.length && ghosts.length < 11; i += 4) ghosts.push(litter[i]);
      latest = { gen: s.gen, n: s.attempts, g: first ? litter[0] : ch.g, ghosts, first }; if (first) latest.n = 1;
      if (o.better || !c.brains[t]) { const was = c.brains[t]; c.brains[t] = { g: ch.g, attempts: s.attempts, time: ch.time, dist: ch.dist, t: ch.t }; if (was?.time && ch.time && ch.time < was.time - .15 && s.gen > 5) diary(`New best: ${fmt(ch.time)}.`); }
      c.brains[t].attempts = s.attempts;
      const st = c.story[t], want = [1, 4, 11, 28, 70, 160]; if (trainer.fresh && want.includes(s.gen)) st.push({ attempts: first ? 1 : s.attempts, g: Array.from(first ? litter[0] : o.e.g) });
      if (o.note === 'crawl') { diary('Standing is off the table. Trying the floor.'); } if (o.note === 'daft') diary('Stuck in its ways. Trying something daft.');
      hist.push([s.attempts, ch.dist / (ch.time || Math.max(ch.t, 1)), ch.time]); if (s.gen % 8 === 0) save(c); form(); drawChart();
    });
    hist.length = 0; if (trainer.fresh) { hist.push([1, 0, 0]); diary('First attempt. Low expectations.'); } trainer.held = () => document.hidden || (trainer.school.gen === 1 && !(cohort && (cohort.done || cohort.k > 1))) || mode !== 'learn'; form(); drawChart(); trainer.run().catch(e => { console.error(e); diary('The lesson stopped. Press Go racing, then Train here, to restart it.'); });
  }
  function form() { const b = cur?.brains[track]; $('form').textContent = !b ? 'Just hatched' : b.time ? `Best run ${fmt(b.time)}` : `Best run ${Math.max(0, b.dist || 0).toFixed(1)} m of 40`; $('toRace').disabled = !b; $('clipBtn').disabled = !b; }
  let cohortK = 0;
  function newCohort(src) { bits.p = []; const mk = q => new Sim.Creature(cur.rig, q, track); cohort = { k: ++cohortK, src, run: mk(src.g), ghosts: src.ghosts.map(mk), age: 0, down: 0 }; camX = Math.min(camX, 3); $('attempt').textContent = big(src.n); }
  function tickLearn() {
    if (!latest) return; if (!cohort || (cohort.done && !cohort.wait--)) newCohort(replay || latest); const c = cohort, r = c.run;
    if (!c.done) { const was = r.finish; r.step(); c.age += STEP; steps(r, .8, track, 1); for (const q of c.ghosts) if (!q.finish && q.t < 20) q.step(); const down = r.legged && r.touch[0] > .5; c.down = down ? c.down + STEP : Math.max(0, c.down - STEP);
      if (r.finish && !was) { bits.confetti(r.x[0], 2.4, .8); Sound.win(1); Sound.cheer(.7); }
      if (trainer?.fresh && !replay) { const d = r.front(); if (c.down > .5 && c.src.gen < 12) tell('down', 'Ah. Gravity.'); if (d > 3) tell('m3', 'Falling forwards counts as moving, apparently.'); if (d > 9 && c.src.gen > 6) tell('m9', 'That is very nearly a walk.'); if (d > 20) tell('m20', 'It has a rhythm now.'); }
      if (r.finish && !was) diary(`All forty metres, in ${fmt(r.finish)}!`);
      const slow = r.t > 4 && r.front() < r.t * .35; if ((c.down > .9 && c.age > 2.2) || c.age > (replay ? 9 : c.src.first ? 4.5 : c.src.gen < 12 ? 6.5 : 15) || (slow && c.age > 4.5) || (r.finish && r.t > r.finish + 1.2) || r.broken) { c.done = true; c.wait = 14; } }
    if (time - diaryT > 7) $('diary').textContent = '';
    if (time - diaryT > 9 && !told.poke && trainer?.school.gen > 30) tell('poke', 'You can poke it, if you like.');
    camX += (r.x[0] + W / view.s * .04 - camX) * .09;
  }
  function paintLearn() {
    const dock = $('learn').querySelector('.dock').offsetHeight, room = H - dock, tall = Math.max(2, skin.h * 1.12 + 1.15), s = clamp(Math.min((room - 92) / tall, W / Math.max(6.2, skin.w * 2.1)), 34, 132), o = { lanes: 2, time, dark: dark(), cheer: mode === 'learn' && cohort?.run.finish };
    const floor = room - Math.max(48, .98 * s); view.s = s; if (mode === 'birth') camX = birth.run.x[0] + W / s * .04; setView(floor, s, camX); Art.backdrop(g, view, track, o); Art.track(g, view, track, o); Art.arch(g, view, track, o, false);
    if (mode === 'birth') { const b = birth, lift = liftAt(b.t); Art.shadow(g, view, b.run, track, .8); Art.inLane(g, view, .8, q => { q.translate(0, lift); skin.draw(q, b.run, { time, xray: clamp(b.t < 2 ? (b.t - .2) * 3 : (2.7 - b.t) * 3, 0, 1), grow: clamp((b.t - .4) / 1.1, 0, 1), mood: b.t > 2.2 && b.t < 2.8 ? 'panic' : 'calm' }); }); bits.draw(g, view); return; }
    if (!cohort) return; const r = cohort.run; if (!replay) for (const q of cohort.ghosts) if (Math.abs(q.x[0] - view.x) < W / s) Art.inLane(g, view, 1.25, c => skin.draw(c, q, { ghost: .14, time }));
    Art.shadow(g, view, r, track, .8); xray += ((xrayOn ? 1 : 0) - xray) * .15; Art.inLane(g, view, .8, q => skin.draw(q, r, { time, xray, mood: r.finish ? 'happy' : cohort.down > .1 ? 'panic' : 'calm' })); Art.arch(g, view, track, o, true); bits.draw(g, view);
    const v = Math.round(r.x[0] > .3 ? r.front() * 10 : 0) / 10; g.font = `800 ${Math.round(clamp(s * .3, 16, 26))}px "Shantell Sans", "Comic Sans MS", sans-serif`; g.textAlign = 'center'; g.lineJoin = 'round'; const X = Art.sx(view, r.x[0]), Y = Math.max(W < 620 && H > 640 ? 184 : 90, Art.sy(view, Math.max(skin.h + .45, r.y[0] + skin.h * .7))); g.lineWidth = 6; g.strokeStyle = Art.INK; g.strokeText(v.toFixed(1) + ' m', X, Y); g.fillStyle = '#fff'; g.fillText(v.toFixed(1) + ' m', X, Y);
  }
  world.addEventListener('pointerdown', e => {
    if (mode !== 'learn' || !cohort) return; const r = cohort.run, [a, b] = Art.laneShift(.8), X = (e.clientX - W / 2) / view.s + view.x - a, Y = (view.floor - e.clientY) / view.s - b; let k = -1, d = .7; for (let q = 0; q < r.nc; q++) { const i = r.cb[q]; for (const [lx, ly] of [[r.c1x[q], r.c1y[q]], [r.c2x[q], r.c2y[q]], [(r.c1x[q] + r.c2x[q]) / 2, (r.c1y[q] + r.c2y[q]) / 2]]) { const D = Math.hypot(r.x[i] + r.c[i] * lx - r.s[i] * ly - X, r.y[i] + r.s[i] * lx + r.c[i] * ly - Y) - r.cr[q]; if (D < d) { d = D; k = i; } } }
    if (k < 0) return; told.poke = 1; const dir = X < r.x[k] ? 1 : -1; for (let i = 0; i < r.nb; i++) r.shove(i, r.x[i], r.y[i], dir * (i === k ? 3.4 : 1.6), i === k ? 3.4 : 2.2); Sound.boing(); bits.puff(X, Y, .8, '#ffd23f', 8, 1.4); diary(pick(['Oi!', 'Rude.', 'It was concentrating.', 'Character building.']));
  });
  $('xray').onclick = () => { xrayOn = !xrayOn; $('xray').setAttribute('aria-pressed', xrayOn); Sound.pop(2); };
  $('fast').onclick = () => { const f = $('fast').getAttribute('aria-pressed') !== 'true'; $('fast').setAttribute('aria-pressed', f); if (trainer) trainer.rate = f ? 60 : 3; Sound.pop(f ? 4 : 0); };
  $('name').oninput = () => { if (cur) cur.name = $('name').value.trim() || 'Nameless'; }; $('name').onchange = () => save(); $('name').onkeydown = e => { if (e.key === 'Enter') e.target.blur(); };
  $('toRace').onclick = () => { trainer?.stop(); save(); openMeet(); };

  // Progress chart: average speed of the best run so far, by attempt.
  const hist = []; function drawChart() {
    if (mode !== 'learn') return; const c = $('chart'), w = c.clientWidth, h = c.clientHeight; if (!w) return; c.width = w * DPR; c.height = h * DPR; const q = c.getContext('2d'), css = getComputedStyle(body); q.scale(DPR, DPR); const ink = css.color, n = hist.length;
    q.font = '700 13px "Shantell Sans", "Comic Sans MS", sans-serif'; q.fillStyle = ink; q.textBaseline = 'top'; const top = Math.max(1, ...hist.map(p => p[1])) * 1.15, x1 = Math.max(48, n ? hist[n - 1][0] : 48), x0 = n ? Math.min(hist[0][0], x1 - 48) : 0, X = a => 4 + (a - x0) / (x1 - x0) * (w - 14), Y = v => h - 18 - clamp(v / top, 0, 1) * (h - 40);
    q.fillText('Speed of the best run', 0, 0); q.textAlign = 'right'; if (n) q.fillText(hist[n - 1][1].toFixed(1) + ' m/s', w - 2, 0); q.textAlign = 'left'; q.textAlign = 'right'; q.fillText(big(x1) + ' attempts', w - 2, h - 14); q.strokeStyle = ink; q.globalAlpha = .25; q.lineWidth = 2; Art.rough(q, [[1, h - 17], [w / 2, h - 18], [w - 1, h - 17]], 1.4, 3, false); q.stroke(); q.globalAlpha = 1;
    if (n) { q.beginPath(); q.moveTo(X(hist[0][0]), h - 18); for (const p of hist) q.lineTo(X(p[0]), Y(p[1])); q.lineTo(X(hist[n - 1][0]), h - 18); q.fillStyle = '#e4372f'; q.globalAlpha = .1; q.fill(); q.save(); q.clip(); q.strokeStyle = '#e4372f'; q.globalAlpha = .3; q.lineWidth = 2; q.beginPath(); for (let i = -h; i < w; i += 9) { q.moveTo(i, h - 18); q.lineTo(i + h * .8, 0); } q.stroke(); q.restore(); q.globalAlpha = 1; q.beginPath(); hist.forEach((p, i) => q[i ? 'lineTo' : 'moveTo'](X(p[0]), Y(p[1]) + Math.sin(i * 2.3) * .9)); q.strokeStyle = '#e4372f'; q.lineWidth = 4; q.lineJoin = q.lineCap = 'round'; q.stroke(); }
    // Earlier selves, to look back on.
    const st = (cur?.story[track] || []).filter(s => s.attempts >= x0), m = $('marks'); while (m.children.length > st.length) m.lastChild.remove(); let last = -99; st.forEach((s, i) => { let b = m.children[i]; if (!b) { b = el('button', { type: 'button' }); m.append(b); } b.onclick = () => { const on = replay?.i === i; replay = on ? null : { i, g: s.g, n: s.attempts, ghosts: [], gen: 99 }; if (cohort) { cohort.done = true; cohort.wait = 0; } diary(on ? 'Back to the present.' : `Remember attempt ${big(s.attempts)}?`); Sound.pop(i); drawChart(); }; b.setAttribute('aria-pressed', replay?.i === i); b.title = b.ariaLabel = `Watch attempt ${big(s.attempts)}`; const p = hist.reduce((a, p) => p[0] <= Math.max(s.attempts, hist[0]?.[0] || 0) ? p : a, hist[0] || [0, 0]), px = clamp(X(Math.max(p[0], x0)), 13, w - 13); b.hidden = px - last < 24 && i < st.length - 1 && replay?.i !== i; if (!b.hidden) last = px; b.style.left = px + 'px'; b.style.top = Y(p[1]) + 'px'; });
  }

  // ---------- 4. choosing a race ----------
  let rivals = new Set(), town = [];
  function openMeet(t) { trainer?.stop(); if (t) track = t; go('meet'); buildTracks(); pickTrack(track); }
  function buildTracks() {
    const box = $('tracks'); if (!box.children.length) TRACK_IDS.forEach(t => { const c = el('canvas', { width: 300, height: 240 }), b = el('button', { type: 'button', ariaLabel: Sim.TRACKS[t].name, onclick() { Sound.pop(TRACK_IDS.indexOf(t)); pickTrack(t); } }, c); b.setAttribute('role', 'radio'); b.dataset.t = t; box.append(b); const q = c.getContext('2d'), v = { W: 300, H: 240, x: t === 'dash' ? 2 : t === 'moon' ? 17 : 8, y: 0, s: 40, floor: 200 }, o = { lanes: 3, time: 4, dark: dark() }; Art.backdrop(q, v, t, o); Art.track(q, v, t, o); });
    for (const b of box.children) { b.querySelector('.medal')?.remove(); const m = medals[b.dataset.t]; if (m) { const d = el('span', { className: 'medal', title: PACE[m - 1] + ' medal' }); d.style.setProperty('--m', MEDAL[m - 1]); b.append(d); b.ariaLabel = `${Sim.TRACKS[b.dataset.t].name}, ${PACE[m - 1]} medal`; } }
  }
  const lineup = t => HOUSE_DATA.lineup[t].map(houseBy);
  function pickTrack(t) { track = t; for (const b of $('tracks').children) { b.setAttribute('aria-checked', b.dataset.t === t); b.tabIndex = b.dataset.t === t ? 0 : -1; } $('trackName').textContent = Sim.TRACKS[t].name; $('trackBlurb').textContent = Sim.TRACKS[t].blurb; rivals = new Set(lineup(t)); listRivals(); const b = cur.brains[t]; $('ready').textContent = b ? (b.time ? `${cur.name} runs this in ${fmt(b.time)}.` : b.dist ? `${cur.name} gets ${b.dist.toFixed(0)} m along here.` : `${cur.name} has trained here.`) : `${cur.name} has never seen this place. Expect falling over.`; if (b && b.time === undefined) Pool.run(cur.rig, t, [{ g: b.g, T: Sim.RACE_TIME }]).then(([r]) => { b.time = r.time; b.dist = r.dist; b.t = r.t; if (mode === 'meet' && track === t) pickTrack(t); }); $('trainHere').textContent = b ? 'Train more here' : 'Train here first'; }
  $('tracks').onkeydown = e => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!d) return; const t = TRACK_IDS[(TRACK_IDS.indexOf(track) + d + 5) % 5]; pickTrack(t); $('tracks').querySelector(`[data-t=${t}]`).focus(); };
  function listRivals() {
    const box = $('rivals'), keep = $('rivals').parentElement.scrollLeft; box.replaceChildren(); const L = lineup(track), all = [...L, ...town.filter(c => !L.includes(c)), ...mine.filter(c => c !== cur && c.brains.dash).slice(0, 8), ...house.filter(c => !L.includes(c))];
    for (const c of all) { const cv = el('canvas', { width: 216, height: 160 }), k = L.indexOf(c), b = el('button', { type: 'button', className: 'rival', onclick() { if (rivals.has(c)) rivals.delete(c); else { if (rivals.size >= 4) rivals.delete([...rivals][0]); rivals.add(c); } Sound.pop(rivals.size); for (const q of box.children) q.setAttribute('aria-pressed', rivals.has(q.creature)); $('startRace').disabled = false; } }, cv, el('span', { textContent: c.name }), el('small', { textContent: k >= 0 ? PACE[k] + ' pace' : c.house ? 'House creature' : c.town ? 'by ' + (c.trainer || 'someone') : 'Yours' })); b.creature = c; b.setAttribute('aria-pressed', rivals.has(c)); try { Art.portrait(cv, skinOf(c)); } catch { continue; } box.append(b); } box.parentElement.scrollLeft = keep;
  }
  function tickMeet() { if (!show || show.c !== cur || show.t !== track || show.run.t > 14 || show.run.finish || show.stuck > 3) show = { c: cur, t: track, run: new Sim.Creature(cur.rig, brainFor(cur, track), track), stuck: 0 }; show.run.step(); show.stuck = show.run.fell > 2 ? 9 : 0; } let show = null;
  function paintMeet() { const pan = $('meet').querySelector('.panel').offsetHeight, room = Math.max(150, H - pan), s = clamp((room - 40) / (skin.h * 1.1 + 1.2), 26, 110), o = { lanes: 2, time, dark: dark() }; if (!show) return; setView(room - Math.max(20, s * .5), s, show.run.x[0] + skin.w * .2); Art.backdrop(g, view, track, o); Art.track(g, view, track, o); Art.shadow(g, view, show.run, track, .7); Art.inLane(g, view, .7, q => skin.draw(q, show.run, { time })); }
  $('trainHere').onclick = () => startLearn(); $('startRace').onclick = () => startRace();

  // ---------- 5. racing ----------
  let race = null;
  function startRace() {
    bits.p = []; const order = [cur, ...rivals].slice(0, 5); // the player gets the nearest lane, where nobody can hide it
    race = { t: -3.2, last: 4, runs: order.map((c, i) => ({ c, me: c === cur, lane: i + .5, skin: skinOf(c), run: new Sim.Creature(c.rig, brainFor(c, track), track), stuck: 0, mark: 0 })), over: 0, call: 0, x: 0, s: 0 };
    if (cur.house) race.runs.forEach(r => r.me = r.c === cur); go('race'); $('bar').replaceChildren(...race.runs.map(r => { const c = el('canvas', { width: 96, height: 96 }); if (r.me) c.className = 'me'; Art.portrait(c, r.skin, { pad: .16 }); return r.dot = c; })); $('call').textContent = `${Sim.TRACKS[track].name}. ${race.runs.length} runners. Forty metres.`; $('big').textContent = ''; Sound.cheer(.5);
  }
  const tickRunner = r => { const q = r.run; if (r.out || (q.finish && q.t > q.finish + 2.2)) return; q.step(); const f = q.front(); if (f > r.mark + .3) { r.mark = f; r.stuck = 0; } else if (!q.finish && (r.stuck += STEP) > 6) r.out = true; if (!q.finish && q.t >= Sim.RACE_TIME) r.out = true; if (q.broken) r.out = true; };
  const placing = () => race.runs.slice().sort((a, b) => (a.run.finish || 999) - (b.run.finish || 999) || Math.min(b.run.best, Sim.LENGTH) - Math.min(a.run.best, Sim.LENGTH));
  function call(t, hold = 1.5) { if (race.t < race.call) return; $('call').textContent = t; race.call = race.t + hold; }
  function tickRace() {
    const R = race; R.t += STEP; if (R.t < 0) { const n = Math.ceil(-R.t); if (n < R.last && n <= 3) { R.last = n; flash(n); Sound.beep(); } return; } if (R.last) { R.last = 0; $('call').textContent = ''; flash('Go!'); Sound.beep(true); Sound.cheer(.8); setTimeout(() => { if ($('big').textContent === 'Go!') $('big').textContent = ''; }, 700); }
    if (R.t > R.call + 1) $('call').textContent = '';
    for (const r of R.runs) { const was = r.run.finish, wasOut = r.out; tickRunner(r); steps(r.run, r.lane, track, r.me ? 1 : .35); if (r.run.finish && !was) { const n = R.runs.filter(q => q.run.finish).length; if (n === 1) { bits.confetti(Sim.LENGTH, 3, 1.5, 120); Sound.cheer(1.4); } R.call = 0; call(`${r.c.name} is ${['first', 'second', 'third', 'fourth', 'fifth'][n - 1]}, ${fmt(r.run.finish)}`, 1.4); if (r.me) Sound.win(n); } if (r.out && !wasOut) { call(`${r.c.name} has given up`); Sound.aww(); } }
    const alive = R.runs.filter(r => !r.run.finish && !r.out), p = placing(), lead = p[0]; if (!R.runs.some(r => r.run.finish)) { if (R.lead !== lead && R.t > 1.5) { call(R.lead ? `${lead.c.name} takes the lead!` : `${lead.c.name} is out in front`); R.lead = lead; } for (const r of R.runs) if (!r.told && r.run.legged && r.run.touch[0] > .5 && R.t > .5) { r.told = 1; call(`${r.c.name} is down!`); Sound.aww(); } if (lead.run.front() > 30 && !R.near) { R.near = 1; call(p[1] && lead.run.front() - p[1].run.front() < 1.5 ? 'Neck and neck to the line!' : 'Ten metres to go.'); } }
    if (!alive.length || (R.me ||= R.runs.find(r => r.me)).run.finish && alive.length && R.t > R.me.run.finish + 5) { R.over += STEP; if (R.over > 1.6) finishRace(); }
  }
  function flash(t) { const b = $('big'); b.textContent = t; b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop'); }
  function paintRace() {
    const R = race, n = R.runs.length, o = { lanes: n, time, dark: dark(), cheer: R.runs.some(r => r.run.front() > 28) }, me = R.runs.find(r => r.me).run, xs = R.runs.filter(r => !r.out || r.me).map(r => Math.min(r.run.x[0], Sim.LENGTH + 2)), lead = Math.max(...xs), mx = Math.min(me.x[0], Sim.LENGTH + 1.5), tallScreen = H > W * 1.2, spread = clamp(lead - mx, 0, tallScreen ? 3.5 : 11), tall = Math.max(...R.runs.map(r => r.skin.h)), wide = Math.max(...R.runs.map(r => r.skin.w)), s = clamp(Math.min(W / (Math.max(7.5, wide * 2.2) + spread * 1.5), (H * .82 - 110) / (tall * 1.05 + n * .4)), 24, 118), tx = R.t < 0 ? -wide * .4 : mx + spread * .5 + .8;
    R.s = R.s ? R.s + (s - R.s) * .05 : s; R.x = R.t < -3 ? tx : R.x + (tx - R.x) * .09; setView(H * (tallScreen ? .68 : .82), R.s, R.x); if (mode === 'result') view.floor = Math.max(150, H - $('result').querySelector('.panel').offsetHeight - 24);
    Art.backdrop(g, view, track, o); Art.track(g, view, track, o); Art.arch(g, view, track, o, false); for (const r of R.runs.slice().sort((a, b) => b.lane - a.lane)) { Art.shadow(g, view, r.run, track, r.lane); Art.inLane(g, view, r.lane, q => r.skin.draw(q, r.run, { time, mood: r.run.finish ? 'happy' : r.run.touch[0] > .4 && r.run.legged ? 'panic' : 'calm' })); }
    Art.arch(g, view, track, o, true); bits.draw(g, view); const m = R.runs.find(r => r.me), X = Art.sx(view, m.run.x[0] + Art.laneShift(m.lane)[0]), Y = Art.sy(view, Math.max(m.skin.h, m.run.y[0] + m.skin.h * .5) + .35 + Art.laneShift(m.lane)[1]) + Math.sin(time * 6) * 4; g.fillStyle = '#ffd23f'; g.strokeStyle = Art.INK; g.lineWidth = 4; g.lineJoin = 'round'; g.beginPath(); g.moveTo(X - 13, Y - 18); g.lineTo(X + 13, Y - 18); g.lineTo(X, Y); g.closePath(); g.stroke(); g.fill();
    for (const r of R.runs) r.dot.style.left = clamp(r.run.front() / Sim.LENGTH, 0, 1) * 100 + '%';
  }
  $('skip').onclick = () => { race.t = Math.max(race.t, 0); for (const r of race.runs) while (!r.out && !r.run.finish) tickRunner(r); finishRace(); };
  function finishRace() {
    const p = placing(), at = p.findIndex(r => r.me), L = lineup(track), won = Math.max(0, ...p.slice(at + 1).map(r => L.indexOf(r.c) + 1)), me = p[at], medal = me.run.finish ? won : 0; const fresh = medal > (medals[track] || 0) && !cur.house; if (fresh) { medals[track] = medal; store.set('medals', medals); }
    const b = cur.brains[track]; if (b && me.run.finish) { b.time = me.run.finish; b.dist = Sim.LENGTH; save(); }
    $('verdict').textContent = at === 0 && p.length > 1 ? `${cur.name} wins!` : me.run.finish ? `${cur.name} comes ${['first', 'second', 'third', 'fourth', 'fifth'][at]}` : `${cur.name} did not finish`;
    $('verdictSub').textContent = fresh ? `${PACE[medal - 1]} medal on ${Sim.TRACKS[track].name}.${medal === 3 && TRACK_IDS.every(t => medals[t] === 3) ? ' That is all five golds. Champion of everything.' : ''}` : !b ? 'It has never trained here. A few minutes of practice will change that.' : at ? 'A bit more training could close the gap.' : p.length > 1 ? 'The crowd is on its feet.' : 'A lap of honour.';
    $('places').replaceChildren(...p.map((r, i) => { const c = el('canvas', { width: 128, height: 96 }); Art.portrait(c, r.skin, { mood: r.run.finish ? 'happy' : 'calm' }); return el('li', { className: r.me ? 'me' : '' }, el('b', { textContent: i + 1 }), c, el('span', { textContent: r.c.name }), el('i', { textContent: r.run.finish ? fmt(r.run.finish) : Math.max(0, r.run.best).toFixed(1) + ' m' })); }));
    $('moreTrain').textContent = b ? 'Train more here' : 'Train here'; go('result');
  }
  $('again').onclick = startRace; $('moreTrain').onclick = () => startLearn(); $('nextRace').onclick = () => openMeet(TRACK_IDS[(TRACK_IDS.indexOf(track) + 1) % 5]);

  // Footfalls make dust and noise.
  function steps(r, lane, t, vol) { for (let b = 0; b < r.nb; b++) { const f = r.hit[b]; if (f > 1.5 && (r.lastHit?.[b] || 0) < .4 && r.frame > 4) { bits.puff(r.x[b], Sim.heightAt(t, r.x[b]), lane, t === 'ice' ? '#ffffff' : t === 'moon' ? '#efeaff' : '#fff0e0', 2 + Math.min(4, f | 0)); if (Math.abs(r.x[b] - view.x) < W / view.s / 1.6) Sound.step(f, r.M, vol); } } (r.lastHit ||= new Float64Array(r.nb)).set(r.hit); }

  // ---------- stable ----------
  $('openStable').onclick = () => { listMine(); $('codeNote').textContent = ''; $('stable').showModal(); };
  function listMine() {
    $('mine').replaceChildren(...(mine.length ? mine.map(c => { const cv = el('canvas', { width: 270, height: 200 }); Art.portrait(cv, skinOf(c)); const gone = el('button', { type: 'button', className: 'tool', textContent: 'Let go', onclick() { if (gone.sure) { mine = mine.filter(m => m !== c); save(null); store.set('creatures', store.get('creatures', []).filter(s => s.id !== c.id)); listMine(); } else { gone.sure = 1; gone.textContent = 'Really?'; } } }); return el('div', { className: 'own' }, cv, el('b', { textContent: c.name }), el('div', { className: 'row' }, el('button', { type: 'button', className: 'tool', textContent: 'Pick', onclick() { trainer?.stop(); adopt(c); $('stable').close(); openMeet(); } }), gone)); }) : [el('p', { textContent: 'Nobody yet. Draw something and bring it to life.' })]));
  }
  function take(c) { c.id = Date.now().toString(36); c.story = {}; mine.unshift(c); save(c); listMine(); $('codeNote').textContent = `${c.name} has moved in.`; Sound.win(2); }
  const badCode = () => { $('codeNote').textContent = 'That does not look like a creature. Check that the whole code was copied.'; };
  $('useCode').onclick = () => { try { take(Codec.decode($('code').value)); $('code').value = ''; } catch { badCode(); } };
  async function readCard(f) { try { take(Codec.readPng(new Uint8Array(await f.arrayBuffer()))); } catch { $('codeNote').textContent = 'No creature inside that picture. It has to be the original card file, not a screenshot.'; } }
  $('cardFile').onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (f) readCard(f); };
  addEventListener('dragover', e => e.preventDefault()); addEventListener('drop', e => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (!f) return; if (!$('stable').open) $('openStable').click(); readCard(f); });

  // ---------- sharing ----------
  let downloads = null, db = null, uid = null; const hosted = !!window.claude?.use;
  async function deliver(name, blob, note) { try { if (downloads) await downloads.save({ filename: name, data: blob }); else if (!hosted) { const a = el('a', { href: URL.createObjectURL(blob), download: name }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); } else { note.textContent = 'Saving files is not available here.'; return; } note.textContent = 'Saved.'; } catch { note.textContent = 'Not saved.'; } }
  const slug = n => n.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'creature';
  function paintCard() {
    const c = $('card'), q = c.getContext('2d'), best = TRACK_IDS.filter(t => cur.brains[t]?.time).map(t => [t, cur.brains[t].time]), t = cur.brains[track] ? track : 'dash', run = new Sim.Creature(cur.rig, brainFor(cur, t), t); for (let i = 0; i < 110; i++) run.step();
    const s = Math.min(760 / skin.w, 540 / (skin.h * 1.1), 240), v = { W: 1000, H: 1250, x: run.x[0] + skin.w * .08, y: 0, s, floor: 800 }, o = { lanes: 2, time: 3, dark: dark() }; Art.backdrop(q, v, t, o); Art.track(q, v, t, o); Art.shadow(q, v, run, t, .6); Art.inLane(q, v, .6, k => skin.draw(k, run, { time: 1 }));
    q.fillStyle = '#fffaf2'; q.strokeStyle = Art.INK; q.lineWidth = 10; q.beginPath(); q.roundRect(50, 880, 900, 320, 36); q.fill(); q.stroke(); q.fillStyle = Art.INK; q.textAlign = 'left'; q.textBaseline = 'alphabetic'; let z = 84; do q.font = `800 ${z -= 4}px "Shantell Sans", "Comic Sans MS", sans-serif`; while (q.measureText(cur.name).width > 820); q.fillText(cur.name, 90, 975); q.font = '700 34px "Shantell Sans", "Comic Sans MS", sans-serif'; const total = Object.values(cur.brains).reduce((a, b) => a + (b.attempts || 0), 0); q.fillText(best.length ? `Learned to walk in ${big(total)} attempts` : `Still learning, ${big(total)} attempts in`, 90, 1030); if (!best.length) best.push([t, Math.max(0, cur.brains[t]?.dist || 0)]); best.slice(0, 5).forEach(([k, x], i) => { const X = 90 + i * 166; q.font = '800 36px "Shantell Sans", "Comic Sans MS", sans-serif'; q.fillText(cur.brains[k]?.time ? fmt(x) : x.toFixed(1) + ' m', X, 1115); q.font = '700 22px "Shantell Sans", "Comic Sans MS", sans-serif'; q.fillText(Sim.TRACKS[k].name, X, 1150); }); q.lineWidth = 20; q.strokeRect(0, 0, 1000, 1250);
    q.font = '800 58px "Shantell Sans", "Comic Sans MS", sans-serif'; q.lineWidth = 14; q.lineJoin = 'round'; q.strokeText('Doodle Derby', 54, 100); q.fillStyle = '#fff'; q.fillText('Doodle Derby', 54, 100);
  }
  function openShare() { save(); paintCard(); $('shareNote').textContent = ''; $('enter').hidden = $('trainerRow').hidden = !db || cur.house; $('trainer').value = store.get('trainer', ''); $('share').showModal(); }
  $('shareBtn').onclick = openShare;
  $('saveCard').onclick = () => $('card').toBlob(async b => { const bytes = Codec.stampPng(new Uint8Array(await b.arrayBuffer()), Codec.encode(cur)); deliver(slug(cur.name) + '.png', new Blob([bytes], { type: 'image/png' }), $('shareNote')); }, 'image/png');
  $('copyCode').onclick = async () => { const code = Codec.encode(cur); try { await navigator.clipboard.writeText(code); $('shareNote').textContent = `Copied. ${big(code.length)} characters of pure ${cur.name}.`; } catch { $('shareNote').textContent = 'Copying is blocked here. Save the card instead.'; } };
  $('trainer').onchange = () => store.set('trainer', $('trainer').value.trim());
  $('enter').onclick = async () => {
    const note = $('shareNote'); cur.trainer = $('trainer').value.trim(); store.set('trainer', cur.trainer); save(); $('enter').disabled = true;
    try { const ref = db.doc('entries/' + uid), snap = await ref.get(); if (snap.metadata?.fromCache) throw { code: 'unavailable' }; const list = ((snap.exists && snap.data().list) || []).filter(e => e.id !== cur.id).slice(0, 5); list.unshift({ id: cur.id, code: Codec.encode(cur) }); await ref.set({ v: 1, list, at: Date.now() }); note.textContent = `${cur.name} is entered. Anyone who opens this game can race it.`; Sound.win(1); }
    catch (e) { note.textContent = e?.code === 'invalid_argument' ? 'You can look but not enter here. Ask the owner for contributor access.' : 'The entry did not go through. Try again in a moment.'; } $('enter').disabled = false;
  };
  if (hosted) {
    claude.use('downloads').then(d => { downloads = d; }).catch(() => {});
    Promise.all([claude.use('db'), claude.use('user')]).then(async ([d, u]) => { uid = u ? await u.id() : null; if (!d) return; if (uid) db = d; d.collection('entries').onSnapshot(s => { const seen = new Map(town.map(c => [c.code, c])); town = s.docs.filter(q => q.id !== uid).flatMap(q => (Array.isArray(q.data()?.list) ? q.data().list : []).slice(0, 6).flatMap(e => { if (seen.has(e?.code)) return [seen.get(e.code)]; try { const c = Codec.decode(e.code); if (!brainFor(c, 'dash')) return []; c.id = q.id + e.id; c.town = true; c.code = e.code; return [c]; } catch { return []; } })).slice(0, 60); if (mode === 'meet') listRivals(); }, () => {}); }).catch(() => {});
  }

  // ---------- clip ----------
  let film = null, rec = null, clipBlob = null, clipName = '';
  function openClip() { if (!cur.brains[track]) return; $('clip').showModal(); shoot(); }
  $('clipBtn').onclick = openClip;
  function endRec() { if (rec) { rec.dead = true; try { rec.m.state !== 'inactive' && rec.m.stop(); } catch {} rec.snd?.stop(); rec = null; } }
  function shoot() {
    endRec(); clipBlob = null; $('saveClip').disabled = true; const wide = $('wide').getAttribute('aria-pressed') === 'true', c = $('film'), v = $('video'); v.pause(); v.hidden = true; if (v.src) URL.revokeObjectURL(v.src); v.removeAttribute('src'); c.hidden = false; c.width = wide ? 1280 : 720; c.height = wide ? 720 : 1280; film = new Film(c, cur, track, dark()); film.frame(0);
    const type = ['video/mp4;codecs=avc1.640028,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm'].find(t => window.MediaRecorder?.isTypeSupported?.(t)); if (!type || !c.captureStream) { $('clipNote').textContent = 'This browser cannot record video, but here is the show.'; return; }
    const stream = c.captureStream(60), snd = Sound.stream(); if (snd?.track) stream.addTrack(snd.track); const m = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 6e6 }), chunks = [], me = rec = { m, snd, dead: false }; m.ondataavailable = e => e.data.size && chunks.push(e.data);
    m.onstop = () => { snd?.stop(); if (me.dead) return; clipBlob = new Blob(chunks, { type: type.split(';')[0] }); clipName = `${slug(cur.name)}-first-steps.${type.includes('mp4') ? 'mp4' : 'webm'}`; v.src = URL.createObjectURL(clipBlob); v.hidden = false; c.hidden = true; v.play().catch(() => { v.muted = true; v.play().catch(() => {}); }); $('saveClip').disabled = false; $('clipNote').textContent = `${film.len.toFixed(0)} seconds, ${(clipBlob.size / 1e6).toFixed(1)} MB.`; rec = null; }; m.start(500); $('clipNote').textContent = 'Filming…';
  }
  const shape = w => { $('wide').setAttribute('aria-pressed', w); $('tall').setAttribute('aria-pressed', !w); shoot(); }; $('tall').onclick = () => shape(false); $('wide').onclick = () => shape(true); $('saveClip').onclick = () => clipBlob && deliver(clipName, clipBlob, $('clipNote'));
  $('clip').addEventListener('close', () => { endRec(); film = null; $('video').pause(); });

  // ---------- frame ----------
  $('home').onclick = () => { trainer?.stop(); save(); $('draw').querySelector('.sheet').classList.remove('gone'); bits.p = []; go('draw'); }; $('sound').setAttribute('aria-pressed', Sound.on); $('sound').onclick = () => $('sound').setAttribute('aria-pressed', Sound.toggle());
  const TICK = { draw: tickDraw, birth: tickBirth, learn: tickLearn, meet: tickMeet, race: tickRace, result() { for (const r of race.runs) tickRunner(r); } }, PAINT = { draw: paintDraw, birth: paintLearn, learn: paintLearn, meet: paintMeet, race: paintRace, result: paintRace };
  let then = performance.now(), acc = 0;
  function frame(now) {
    requestAnimationFrame(frame); const dt = Math.min(.1, (now - then) / 1000); then = now; if (film && $('clip').open) { if (!film.over && !film.frame(dt)) { film.over = true; if (rec) rec.m.stop(); } return; }
    acc += dt; let n = 0; while (acc >= STEP && n++ < 5) { acc -= STEP; time += STEP; TICK[mode](); bits.step(STEP); } if (acc > STEP) acc = 0; g.setTransform(DPR, 0, 0, DPR, 0, 0); PAINT[mode]();
  }
  { const s = store.get('sheet', null); syncTools(); if (s?.s?.length) try { Pad.load(s.s, s.e || []); } catch {} else Pad.paint(); Pad.onChange(); }
  go('draw'); document.fonts?.ready.then(() => { layout(); }); requestAnimationFrame(frame);
  // A handle for tests.
  window.derby = { get mode() { return mode; }, get trainer() { return trainer; }, get cur() { return cur; }, get race() { return race; }, get mine() { return mine; }, get cohort() { return cohort; }, house, get film() { return film; }, get track() { return track; } };
}
