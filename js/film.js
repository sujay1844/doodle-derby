// The ten-second film: the doodle being drawn, early disasters, then the finish line.
class Film {
  constructor(canvas, creature, track, dark) {
    this.cv = canvas; this.g = canvas.getContext('2d'); this.c = creature; this.track = track; this.skin = new Art.Skin(creature); this.bits = new Art.Bits(); this.dark = dark;
    const b = creature.brains[track], final = b.g, probe = new Sim.Creature(creature.rig, final, track); while (!probe.finish && probe.t < Sim.RACE_TIME) probe.step(); this.time = probe.finish; this.dist = probe.front(); const end = probe.t;
    let story = (creature.story?.[track] || []).filter(s => s.attempts < b.attempts); if (story.length > 4) story = [0, 1, 2, 3].map(i => story[Math.round(i * (story.length - 1) / 3)]);
    this.scenes = [{ kind: 'draw', len: 2 }, ...story.map((s, i) => ({ kind: 'try', g: s.g, n: s.attempts, from: i ? 0.5 : 0, len: i ? 1.6 : 2 })), { kind: 'end', g: final, n: b.attempts, from: Math.max(0, end - 2.6), len: 4.6 }];
    this.len = this.scenes.reduce((s, q) => s + q.len, 0); this.k = -1; this.t = 0; this.acc = 0;
  }
  enter(k) { this.k = k; const s = this.scenes[k]; if (s.g) { this.run = new Sim.Creature(this.c.rig, s.g, this.track); while (this.run.t < s.from) this.run.step(); this.cam = this.run.x[0]; Sound.pop(k); } }
  // Move on by dt seconds and draw. Returns false when the film is over.
  frame(dt) {
    this.t += dt; let t = this.t, k = 0; while (k < this.scenes.length - 1 && t > this.scenes[k].len) t -= this.scenes[k++].len; if (k !== this.k) this.enter(k); const s = this.scenes[k], { g, cv: { width: W, height: H } } = this, u = Math.min(W, H) / 720;
    if (s.kind === 'draw') this.sheet(t / (s.len - .5), W, H, u);
    else {
      this.acc = Math.min(this.acc + dt, .1); while (this.acc >= 1 / 60) { this.acc -= 1 / 60; const r = this.run, was = r.finish; r.step(); for (let b = 0; b < r.nb; b++) if (r.hit[b] > 1.4 && r.touch[b] === 1 && Math.random() < .25) { this.bits.puff(r.x[b], Sim.heightAt(this.track, r.x[b]), .5, '#fff4e6', 2); Sound.step(r.hit[b], r.M, .7); } if (r.finish && !was) { this.bits.confetti(Sim.LENGTH + .5, 3, .5, 110); Sound.win(1); Sound.cheer(1); } }
      this.bits.step(dt); const m = Math.max(1.5, this.skin.h), v = { W, H, x: this.cam += (this.run.x[0] + this.skin.w * .1 - this.cam) * Math.min(1, dt * 7), y: 0, s: Math.min(W / Math.max(4.2, this.skin.w * 1.5), H * (H > W ? .5 : .4) / (m * 1.15)), floor: H * (H > W ? .8 : .76) }, o = { lanes: 2, time: this.t, dark: this.dark, cheer: s.kind === 'end' };
      Art.backdrop(g, v, this.track, o); Art.track(g, v, this.track, o); Art.arch(g, v, this.track, o, false); Art.shadow(g, v, this.run, this.track, .7); Art.inLane(g, v, .7, q => this.skin.draw(q, this.run, { time: this.t, mood: this.run.finish ? 'happy' : this.run.fell > .1 && this.run.touch[0] ? 'panic' : 'calm' })); Art.arch(g, v, this.track, o, true); this.bits.draw(g, v);
      const end = s.kind === 'end', done = end && this.run.finish; this.text(done ? this.c.name : 'Attempt', W / 2, H * .085, (done ? 62 : 44) * u, W * .92); this.text(done ? this.run.finish.toFixed(2) + ' s' : s.n.toLocaleString('en'), W / 2, H * .085 + (done ? 92 : 88) * u, (done ? 104 : 112) * u, W * .92);
    }
    if (t < .09 && k) { g.globalAlpha = 1 - t / .09; g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); g.globalAlpha = 1; }
    return this.t < this.len;
  }
  sheet(p, W, H, u) {
    const { g, c } = this; g.fillStyle = '#ffd23f'; g.fillRect(0, 0, W, H); const w = Math.min(W * .9, H * .72 * 4 / 3), h = w * .75, x = (W - w) / 2, y = (H - h) / 2 + 30 * u; g.fillStyle = Art.INK; g.beginPath(); g.roundRect(x - 5 * u, y - 5 * u, w + 10 * u, h + 18 * u, 26 * u); g.fill(); g.fillStyle = '#fffdf8'; g.beginPath(); g.roundRect(x, y, w, h, 22 * u); g.fill();
    let total = 0; const len = c.strokes.map(s => { let L = 20; for (let i = 2; i < s.p.length; i += 2) L += Math.hypot(s.p[i] - s.p[i - 2], s.p[i + 1] - s.p[i - 1]); total += L; return L; }); let left = total * Math.min(1, p); g.save(); g.translate(x, y); g.scale(w / 600, w / 600); g.lineCap = g.lineJoin = 'round';
    c.strokes.forEach((s, k) => { if (left <= 0) return; let L = Math.min(left, len[k]); left -= len[k]; g.strokeStyle = Art.INKS[s.c]; g.lineWidth = s.s; g.beginPath(); g.moveTo(s.p[0], s.p[1]); g.lineTo(s.p[0] + .1, s.p[1]); for (let i = 2; i < s.p.length && L > 0; i += 2) { const d = Math.hypot(s.p[i] - s.p[i - 2], s.p[i + 1] - s.p[i - 1]), q = Math.min(1, L / (d || 1)); g.lineTo(s.p[i - 2] + (s.p[i] - s.p[i - 2]) * q, s.p[i - 1] + (s.p[i + 1] - s.p[i - 1]) * q); L -= d; } g.stroke(); });
    if (p >= 1) for (const e of (c.eyes.length ? c.eyes : Art.Skin.autoEyes(c))) { g.fillStyle = '#fff'; g.strokeStyle = Art.INK; g.lineWidth = 3; g.beginPath(); g.arc(e.x, e.y, e.r, 0, 7); g.fill(); g.stroke(); g.fillStyle = Art.INK; g.beginPath(); g.arc(e.x + e.r * .35, e.y, e.r * .5, 0, 7); g.fill(); } g.restore(); this.text('I drew this', W / 2, y / 2 - 6 * u, 64 * u, W * .9);
  }
  text(t, x, y, size, max) { const g = this.g; g.font = `800 ${size}px "Shantell Sans", "Comic Sans MS", sans-serif`; const w = g.measureText(t).width; if (w > max) g.font = `800 ${size * max / w}px "Shantell Sans", "Comic Sans MS", sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.lineWidth = size * .2; g.strokeStyle = Art.INK; g.strokeText(t, x, y); g.fillStyle = '#fff'; g.fillText(t, x, y); }
}
