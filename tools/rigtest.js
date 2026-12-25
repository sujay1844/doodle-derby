const { Rig } = require('../js/rig.js'), D = process.argv[3] ? require('./rough.js').ROUGH : require('./doodles.js'), fs = require('fs');
const col = ['#e4472f', '#2f7de4', '#18a06a', '#c27400', '#9b3fd1', '#0aa3b5', '#d12f7f', '#667', '#7a3', '#a33', '#33a', '#3aa', '#a3a', '#aa3', '#555'];
let h = '<body style="margin:0;background:#fff;display:grid;grid-template-columns:repeat(4,1fr);font:14px sans-serif">';
for (const k in D) {
  const t = Date.now(), { rig, why, mask } = process.argv[3] ? (h => ({ ...h, mask: Rig.silhouette(h.strokes) }))(Rig.hatch(D[k], [])) : Rig.build(D[k]), ms = Date.now() - t; let s = '';
  if (mask) for (const l of Rig.outline(mask)) s += `<path d="M${l.map(p => p.map(v => v.toFixed(1)).join()).join('L')}Z" fill="#eee" stroke="#999"/>`;
  if (rig) { rig.bodies.forEach((b, i) => b.forEach(([x1, y1, x2, y2, r]) => s += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${col[i % 15]}" stroke-width="${2 * r}" stroke-linecap="round" opacity=".45"/>`)); rig.joints.forEach(j => s += `<circle cx="${j[2]}" cy="${j[3]}" r="6" fill="#000"/>`); }
  h += `<div>${k} ${why || rig.joints.length + ' joints'} ${ms}ms<svg viewBox="0 0 600 450">${s}</svg></div>`;
  console.log(k, why || `${rig.bodies.length} bodies ${rig.joints.length} joints, torso caps ${rig.bodies[0].length}`, ms + 'ms');
}
fs.writeFileSync(process.argv[2], h);
