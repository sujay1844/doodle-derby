// How fast does an ordinary doodle learn? node tools/learncheck.js [gens] [seeds] [track] [names]
// Prints, per doodle, the generation at which the champion first covers 5 m, 15 m and the whole track.
const { fork } = require('child_process'), os = require('os'), { ROUGH } = require('./rough.js');
if (process.send) {
  const { Rig } = require('../js/rig.js'), { Sim } = require('../js/sim.js'), { EvoLib } = require('../js/evo.js');
  process.on('message', ({ name, seed, gens, track }) => {
    const { rig, why } = Rig.hatch(ROUGH[name], []); if (!rig) return process.send({ name, why });
    const s = new EvoLib.School(Sim, rig, track, { seed: seed * 1009, pop: +process.env.POP || 48 }), run = j => Sim.attempt(rig, j.g, track, j.T, j.coach, j.strict), at = {}; let note = '';
    while (s.gen < gens) { const r = s.ask().map(run), f = s.finalist(r), o = s.tell(r, run(f)); if (o.note) note += o.note + '@' + s.gen + ' '; if (s.stale > 70) s.restart(); const d = s.champ.dist; if (s.gen === 30) at.v30 = d / s.champ.t; for (const m of [5, 15, 40]) if (!at[m] && d >= m - .01) at[m] = s.gen; }
    process.send({ name, j: rig.joints.length, at, dist: s.champ.dist, time: s.champ.time, fell: s.champ.fell / s.champ.t, note, legged: s.legged });
  });
} else {
  const [, , gens = 180, seeds = 2, track = 'dash', names] = process.argv, jobs = [], out = {}, t0 = Date.now();
  for (const name of names ? names.split(',') : Object.keys(ROUGH)) for (let seed = 1; seed <= +seeds; seed++) jobs.push({ name, seed, gens: +gens, track });
  const total = jobs.length; let done = 0;
  const med = a => a.sort((x, y) => x - y)[(a.length - 1) >> 1], g = v => v === Infinity ? '  - ' : String(v).padStart(4);
  for (let i = 0; i < Math.min(+process.env.N || 9, os.cpus().length - 2); i++) {
    const w = fork(__filename), next = () => { const j = jobs.pop(); j ? w.send(j) : w.kill(); }; next();
    w.on('message', r => {
      (out[r.name] ||= []).push(r); next(); if (++done < total) return; const all = { 5: [], 15: [], 40: [] };
      for (const k in ROUGH) { const a = out[k]; if (!a) continue; if (a[0].why) { console.log(k.padEnd(13), 'NO RIG', a[0].why); continue; }
        for (const m of [5, 15, 40]) for (const x of a) all[m].push(x.at[m] || Infinity);
        console.log(k.padEnd(13), `${a[0].j}j ${a[0].legged ? 'legs' : 'low '}`.padEnd(9), '5m', g(med(a.map(x => x.at[5] || Infinity))), ' 15m', g(med(a.map(x => x.at[15] || Infinity))), ' 40m', g(med(a.map(x => x.at[40] || Infinity))), ' v30', (a.reduce((t, x) => t + (x.at.v30 || 0), 0) / a.length).toFixed(1), ' end', a.map(x => x.time ? x.time.toFixed(1) + 's' : x.dist.toFixed(1) + 'm').join(' '), 'down', a.map(x => (x.fell * 100).toFixed(0) + '%').join(' '), a.map(x => x.note).join('')); }
      const flat = Object.values(out).flat(), v30 = flat.map(x => x.at?.v30 || 0), v = flat.map(x => x.dist / (x.time || 40)); console.log(`v30 median ${med(v30.slice()).toFixed(2)} worst ${Math.min(...v30).toFixed(2)} below1 ${v30.filter(x => x < 1).length}  final median ${med(v.slice()).toFixed(2)} worst ${Math.min(...v).toFixed(2)}`); console.log(`runs ${all[40].length}  median gen to 5m ${med(all[5])}, 15m ${med(all[15])}, finish ${med(all[40])}; finished ${all[40].filter(x => x < Infinity).length}/${all[40].length}  by gen 30: 5m ${all[5].filter(x => x <= 30).length}, finish ${all[40].filter(x => x <= 30).length}  (${((Date.now() - t0) / 1000).toFixed(0)}s)`);
    });
  }
}
