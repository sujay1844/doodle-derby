// Train house creatures: node tools/pretrain.js worker <name> <track> <gens> <seed> <outdir>
const { Rig } = require('../js/rig.js'), { Sim } = require('../js/sim.js'), { EvoLib } = require('../js/evo.js'), { HOUSE } = require('./house.js'), fs = require('fs');
const [, , name, track, gens, seed, dir, from] = process.argv, h = HOUSE.find(h => h.name === name), { rig } = Rig.build(h.strokes);
const mean = from && fs.existsSync(from) ? JSON.parse(fs.readFileSync(from)).champ.g : undefined, s = new EvoLib.School(Sim, rig, track, { seed: +seed, mean }), run = j => Sim.attempt(rig, j.g, track, j.T, j.coach, j.strict);
const t = Date.now(), keep = {}; let note = '';
while (s.gen < +gens) { const r = s.ask().map(run), f = s.finalist(r), o = s.tell(r, run(f)); if (o.note) note += o.note + '@' + s.gen + ' '; if (s.stale > 60) s.restart(); if ([1, 4, 12, 30, 80].includes(s.gen)) keep[s.gen] = { attempts: s.attempts, g: [...(s.gen === 1 ? o.e.rough : o.e.g)] }; }
const c = s.champ; console.log(`${name.padEnd(15)} ${track.padEnd(8)} ${c.time ? c.time.toFixed(2) + 's' : c.dist.toFixed(1) + 'm'}  fell ${c.fell.toFixed(1)}s gen ${c.gen}/${s.gen} ${note} ${((Date.now() - t) / 1000).toFixed(0)}s`);
fs.writeFileSync(`${dir}/${name.replace(/\W/g, '')}_${track}_${seed}.json`, JSON.stringify({ name, track, champ: { ...c, g: [...c.g] }, keep, attempts: s.attempts }));
