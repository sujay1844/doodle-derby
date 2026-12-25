// The learning: a matrix-adaptation evolution strategy (MA-ES, Beyer & Sendhoff 2017).
// Each generation makes a litter of slightly different brains, keeps what the best ones
// had in common, and learns which changes tend to work together.
function defineEvo() {
  // Brains are stored as integers / 256 so a shared creature behaves exactly like the trained one.
  const Q = 256, quant = v => Math.max(-32000, Math.min(32000, Math.round(v * Q))) / Q;
  function rng(seed) {
    let a = seed >>> 0, spare = null;
    const u = () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
    const n = () => { if (spare !== null) { const s = spare; spare = null; return s; } const r = Math.sqrt(-2 * Math.log(1 - u())), k = 2 * Math.PI * u(); spare = r * Math.sin(k); return r * Math.cos(k); };
    return { u, n };
  }
  class Evo {
    // scale: how boldly to vary each number. mean: a brain to start from.
    constructor(n, { pop = 40, sigma = 0.5, scale, mean, seed = 1 } = {}) {
      this.n = n; this.pop = pop; this.sigma = sigma; this.sigma0 = sigma; this.r = rng(seed); this.gen = 0;
      this.mean = new Float64Array(n); if (mean) this.mean.set(mean);
      this.scale = scale || new Float64Array(n).fill(1);
      const mu = pop >> 1, w = []; for (let i = 0; i < mu; i++) w.push(Math.log(mu + 0.5) - Math.log(i + 1));
      const sw = w.reduce((a, b) => a + b, 0); this.w = w.map(v => v / sw); this.mu = mu;
      const me = this.me = 1 / this.w.reduce((a, b) => a + b * b, 0);
      this.cs = (me + 2) / (n + me + 5);
      this.c1 = 2 / ((n + 1.3) ** 2 + me);
      this.cw = Math.min(1 - this.c1, 2 * (me - 2 + 1 / me) / ((n + 2) ** 2 + me));
      this.ds = 1 + this.cs + 2 * Math.max(0, Math.sqrt((me - 1) / (n + 1)) - 1);
      this.chi = Math.sqrt(n) * (1 - 1 / (4 * n) + 1 / (21 * n * n));
      this.ps = new Float64Array(n); this.M = new Float64Array(n * n); for (let i = 0; i < n; i++) this.M[i * n + i] = 1;
    }
    ask() {
      const { n, M } = this; this.Z = []; this.D = []; const out = [];
      for (let k = 0; k < this.pop; k++) {
        const z = new Float64Array(n), d = new Float64Array(n), x = new Float64Array(n);
        // Mirrored pairs: try a change and its opposite.
        if (k & 1) for (let i = 0; i < n; i++) z[i] = -this.Z[k - 1][i]; else for (let i = 0; i < n; i++) z[i] = this.r.n();
        for (let i = 0; i < n; i++) { let s = 0; const o = i * n; for (let j = 0; j < n; j++) s += M[o + j] * z[j]; d[i] = s; x[i] = quant(this.mean[i] + this.sigma * this.scale[i] * s); }
        this.Z.push(z); this.D.push(d); out.push(x);
      }
      return out;
    }
    tell(scores) {
      const { n, M, w, mu, ps, cs, c1, cw } = this, idx = scores.map((_, i) => i).sort((a, b) => scores[b] - scores[a]);
      const z = new Float64Array(n), d = new Float64Array(n);
      for (let r = 0; r < mu; r++) { const Z = this.Z[idx[r]], D = this.D[idx[r]]; for (let i = 0; i < n; i++) { z[i] += w[r] * Z[i]; d[i] += w[r] * D[i]; } }
      for (let i = 0; i < n; i++) this.mean[i] += this.sigma * this.scale[i] * d[i];
      const k = Math.sqrt(cs * (2 - cs) * this.me); let len = 0;
      for (let i = 0; i < n; i++) { ps[i] = (1 - cs) * ps[i] + k * z[i]; len += ps[i] * ps[i]; }
      const Mp = new Float64Array(n); for (let i = 0; i < n; i++) { let s = 0; for (let j = 0; j < n; j++) s += M[i * n + j] * ps[j]; Mp[i] = s; }
      const keep = 1 - c1 / 2 - cw / 2;
      for (let i = 0; i < n; i++) {
        const o = i * n, a = Mp[i] * c1 / 2; for (let j = 0; j < n; j++) M[o + j] = keep * M[o + j] + a * ps[j];
        for (let r = 0; r < mu; r++) { const b = cw / 2 * w[r] * this.D[idx[r]][i], Z = this.Z[idx[r]]; for (let j = 0; j < n; j++) M[o + j] += b * Z[j]; }
      }
      this.sigma *= Math.exp(cs / this.ds * (Math.sqrt(len) / this.chi - 1));
      this.sigma = Math.max(0.02, Math.min(this.sigma, this.sigma0 * 2));
      this.gen++; return idx;
    }
  }
  // Rhythm varies boldly, reflexes gently.
  function brainScale(rig, INPUTS) {
    const s = new Float64Array(1 + rig.joints.length * INPUTS); s[0] = 0.8;
    const per = [0.6, 1, 1, 0.4, 0.4, 0.45, 0.45, 0.3, 0.3, 0.3, 0.35, 0.35, 0.45];
    for (let j = 0; j < rig.joints.length; j++) for (let i = 0; i < INPUTS; i++) s[1 + j * INPUTS + i] = per[i];
    return s;
  }
  // A training course for one creature on one track. The caller runs the attempts, wherever it likes:
  // const jobs = school.ask(); ...run each...; school.tell(results).
  class School {
    constructor(Sim, rig, track, { pop = 48, seed = 1, mean, coach = Sim.COACH } = {}) {
      this.Sim = Sim; this.rig = rig; this.track = track; this.coach = coach; this.pop = pop; this.seed = seed;
      this.legged = new Sim.Creature(rig, null, track).legged;
      this.strict = this.legged; this.T = mean ? 12 : 5; this.longest = Sim.ground[track].flat ? 14 : Sim.RACE_TIME; this.gen = 0; this.attempts = 0; this.stood = 0;
      this.champ = null; this.history = []; this.start(mean, mean ? 0.25 : 0.5);
    }
    start(mean, sigma) {
      this.evo = new Evo(this.Sim.genomeSize(this.rig), { pop: this.pop, seed: this.seed + this.gen * 7919, mean, sigma, scale: brainScale(this.rig, this.Sim.INPUTS) });
      this.since = 0; this.stale = 0;
    }
    job(g) { return { g, T: this.T, coach: this.coach, strict: this.strict }; }
    // The last job is the reigning mean, run over the full race: the candidate for champion.
    ask() { this.litter = this.evo.ask(); return this.litter.map(g => this.job(g)); }
    // Which brain should be tried over a whole race next?
    finalist(results) { let k = 0; results.forEach((r, i) => { if (r.score > results[k].score) k = i; }); return { k, g: this.litter[k], T: this.Sim.RACE_TIME, coach: this.coach, strict: false }; }
    tell(results, race) {
      const scores = results.map(r => r.score), idx = this.evo.tell(scores), top = results[idx[0]];
      this.gen++; this.since++; this.attempts += results.length;
      this.stood = Math.max(this.stood, top.t - top.fell);
      let note = null, better = false;
      if (!this.champ || race.score > this.champ.score) { better = true; this.champ = { ...race, g: this.litter[idx[0]], gen: this.gen, attempts: this.attempts }; this.stale = 0; } else this.stale++;
      // Lengthen the course as it stops falling over.
      if (top.t >= this.T - 0.05 && this.T < this.longest && this.gen % 2 === 0) this.T = Math.min(this.longest, this.T + (this.T > 12 ? 3 : 1));
      // Some bodies cannot stand. After a fair try, let them crawl.
      if (this.strict && this.gen >= 45 && this.stood < 3) { this.strict = false; this.T = 6; this.champ && (this.champ.score = -1e9); this.start(null, 0.5); note = 'crawl'; }
      const e = { gen: this.gen, attempts: this.attempts, dist: this.champ.dist, time: this.champ.time, g: this.litter[idx[0]], first: this.litter[0], rough: this.litter[idx[idx.length >> 1]] };
      this.history.push(e); return { better, note, top, e, idx };
    }
    // Shake things up when progress has dried up, starting from the champion.
    restart(sigma = 0.3) { this.start(this.champ.g, sigma); }
  }
  return { Evo, School, rng, quant, Q, brainScale };
}
const EvoLib = defineEvo();
if (typeof module !== 'undefined') module.exports = { defineEvo, EvoLib };
