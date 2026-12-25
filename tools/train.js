// Headless training: node tools/train.js doodle track gens [pop]
const { Rig } = require('../js/rig.js'), { Sim } = require('../js/sim.js'), { EvoLib } = require('../js/evo.js');
function train(rig, track, gens, { pop = 40, seed = 1, mean, log, sigma = 0.5, secs, strict = true } = {}) {
  const n = Sim.genomeSize(rig), evo = new EvoLib.Evo(n, { pop, seed, mean, sigma, scale: EvoLib.brainScale(rig, Sim.INPUTS) }); let best = { score: -1e9 }, T = 6; const hist = [];
  for (let g = 0; g < gens; g++) {
    const xs = evo.ask(), rs = xs.map(x => Sim.attempt(rig, x, track, secs || T, Sim.COACH, strict)), sc = rs.map(r => r.score); evo.tell(sc);
    let bi = sc.indexOf(Math.max(...sc)); const T0 = T; 
    if (!secs && rs[bi].t >= T - 0.05 && T < 40 && g % 3 === 2) { T = Math.min(40, T + 1); best.score = -1e9; }
    if (sc[bi] > best.score) best = { ...rs[bi], g: xs[bi], gen: g };
    hist.push([g, T0, rs[bi].dist, rs[bi].time, best.score]); if (log && (g % log === 0 || g === gens - 1)) console.log(`gen ${g} T${T0} dist ${rs[bi].dist.toFixed(1)} time ${rs[bi].time.toFixed(1)} score ${sc[bi].toFixed(2)} sig ${evo.sigma.toFixed(3)}`);
  }
  return { best, hist, evo };
}
module.exports = { train };
if (require.main === module) {
  const D = require('./doodles.js'), [, , name, track = 'dash', gens = 150, pop = 40] = process.argv;
  for (const k of name === 'all' ? Object.keys(D) : name.split(',')) {
    const { rig } = Rig.build(D[k]); if (!rig) continue; const t = Date.now(); const { best } = train(rig, track, +gens, { pop: +pop, log: name === 'all' ? 0 : 15 });
    const full = Sim.attempt(rig, best.g, track, 60); console.log(k.padEnd(10), rig.joints.length + 'j', `best gen ${best.gen} v=${(best.dist / best.t).toFixed(2)} full: ${full.dist.toFixed(1)}m ${full.time.toFixed(2)}s`, ((Date.now() - t) / 1000).toFixed(1) + 's cpu');
    require('fs').writeFileSync(`/private/tmp/claude-501/s/684999821512/scratchpad/best_${k}_${track}.json`, JSON.stringify({ rig, g: [...best.g], strokes: D[k] }));
  }
}
