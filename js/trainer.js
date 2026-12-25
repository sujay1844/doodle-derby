// Runs attempts on a pool of workers, and drives a School at a watchable pace.
const Pool = (() => {
  const src = `${defineSim};const Sim=defineSim();const rigs=new Map();onmessage=e=>{const{id,key,rig,track,jobs}=e.data;if(rig)rigs.set(key,rig);postMessage({id,out:jobs.map(j=>Sim.attempt(rigs.get(key),j.g,track,j.T,j.coach,j.strict))})}`;
  const workers = [], waiting = new Map(); let n = 0, keys = new WeakMap(), nextKey = 1;
  try {
    const url = URL.createObjectURL(new Blob([src], { type: 'text/javascript' }));
    for (let i = 0, k = Math.max(1, Math.min(8, (navigator.hardwareConcurrency || 4) - 2)); i < k; i++) { const w = new Worker(url); w.seen = new Set(); w.onmessage = e => { const f = waiting.get(e.data.id); waiting.delete(e.data.id); f && f.ok(e.data.out); }; w.onerror = e => { e.preventDefault?.(); w.dead = true; for (const [id, f] of waiting) if (f.w === w) { waiting.delete(id); f.ok(local(f.rig, f.track, f.jobs)); } }; workers.push(w); }
  } catch { /* no workers here: run on the page instead */ }
  const local = (rig, track, jobs) => jobs.map(j => Sim.attempt(rig, j.g, track, j.T, j.coach, j.strict));
  async function run(rig, track, jobs) {
    if (!keys.has(rig)) keys.set(rig, nextKey++); const key = keys.get(rig), live = workers.filter(w => !w.dead);
    if (!live.length) { const out = []; for (let i = 0; i < jobs.length; i += 4) { out.push(...local(rig, track, jobs.slice(i, i + 4))); await new Promise(r => setTimeout(r)); } return out; }
    const parts = Array.from({ length: Math.min(live.length, jobs.length) }, () => []); jobs.forEach((j, i) => parts[i % parts.length].push(j)); const base = n++ % live.length;
    const res = await Promise.all(parts.map((p, i) => new Promise(ok => { const w = live[(base + i) % live.length], id = ++n * 64 + i; waiting.set(id, { ok, w, rig, track, jobs: p }); w.postMessage({ id, key, rig: w.seen.has(key) ? null : rig, track, jobs: p }); w.seen.add(key); })));
    return jobs.map((_, i) => res[i % parts.length][Math.floor(i / parts.length)]);
  }
  return { run, get size() { return workers.filter(w => !w.dead).length; } };
})();

class Trainer {
  constructor(creature, track, onGen) {
    const own = creature.brains[track], start = own || creature.brains.dash; this.c = creature; this.track = track; this.onGen = onGen; this.rate = 3; this.live = true;
    this.school = new EvoLib.School(Sim, creature.rig, track, { seed: (Math.random() * 1e9) | 0, mean: start && start.g }); this.fresh = !start;
    if (own) this.school.attempts = own.attempts || 0;
  }
  async run() {
    const s = this.school, own = this.c.brains[this.track];
    if (own) { const [r] = await Pool.run(this.c.rig, this.track, [{ g: own.g, T: Sim.RACE_TIME, coach: s.coach, strict: false }]); s.champ = { ...r, g: own.g, gen: 0, attempts: own.attempts }; }
    let due = performance.now();
    while (this.live) {
      const { evo, coach } = s, jobs = s.ask(), r = await Pool.run(this.c.rig, this.track, jobs); if (!this.live) return;
      const f = s.finalist(r), [race] = await Pool.run(this.c.rig, this.track, [f]); if (!this.live) return;
      if (s.evo !== evo || s.coach !== coach) continue; // new instructions arrived mid-round
      const o = s.tell(r, race); if (s.stale > 70) { s.restart(); o.note = 'daft'; }
      this.onGen(o, jobs.map(j => j.g));
      const now = performance.now(); due = Math.max(due + 1000 / this.rate, now); await new Promise(ok => setTimeout(ok, Math.max(0, Math.min(400, due - now))));
      while (this.live && this.held?.()) await new Promise(ok => setTimeout(ok, 120));
    }
  }
  // A new instruction: carry on from the champion, but judge by the new rules.
  async coach(k) { const s = this.school; s.coach = k; if (!s.champ) return; const g = s.champ.g, [r] = await Pool.run(this.c.rig, this.track, [{ g, T: Sim.RACE_TIME, coach: k, strict: false }]); if (s.coach === k) { s.champ = { ...s.champ, ...r, g }; s.restart(0.32); } }
  stop() { this.live = false; }
}
