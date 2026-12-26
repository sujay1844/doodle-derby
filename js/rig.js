// Doodle to skeleton. Turns marker strokes into a solid shape, finds its limbs,
// and builds jointed bones for the physics.
const Rig = (() => {
  const W = 600, HT = 450, CELL = 3, PAD = 6;
  const GW = W / CELL + PAD * 2, GH = HT / CELL + PAD * 2, N = GW * GH;
  const MAX_JOINTS = 14;
  const at = (x, y) => y * GW + x;
  const toCell = v => v / CELL + PAD, toUnit = c => (c - PAD) * CELL;
  const N8 = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.4142], [1, -1, 1.4142], [-1, 1, 1.4142], [-1, -1, 1.4142]];

  function capsule(mask, x1, y1, x2, y2, r) { // cell coordinates
    const dx = x2 - x1, dy = y2 - y1, L = dx * dx + dy * dy, r2 = r * r;
    for (let y = Math.max(0, Math.floor(Math.min(y1, y2) - r)); y <= Math.min(GH - 1, Math.ceil(Math.max(y1, y2) + r)); y++)
      for (let x = Math.max(0, Math.floor(Math.min(x1, x2) - r)); x <= Math.min(GW - 1, Math.ceil(Math.max(x1, x2) + r)); x++) {
        const t = L ? Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / L)) : 0, ex = x - x1 - t * dx, ey = y - y1 - t * dy;
        if (ex * ex + ey * ey <= r2) mask[at(x, y)] = 1;
      }
  }
  // Squared distance from each cell to the nearest cell where src is 0 (Felzenszwalb & Huttenlocher).
  function edt(src) {
    const f = new Float64Array(N), big = 1e9; for (let i = 0; i < N; i++) f[i] = src[i] ? big : 0;
    const line = (n, get, put) => {
      const g = new Float64Array(n), v = new Int32Array(n), z = new Float64Array(n + 1); for (let i = 0; i < n; i++) g[i] = get(i);
      let k = 0; v[0] = 0; z[0] = -big; z[1] = big;
      for (let q = 1; q < n; q++) { let s; do { const p = v[k]; s = (g[q] + q * q - g[p] - p * p) / (2 * q - 2 * p); } while (s <= z[k] && --k >= 0); k++; v[k] = q; z[k] = s; z[k + 1] = big; }
      k = 0; for (let q = 0; q < n; q++) { while (z[k + 1] < q) k++; put(q, (q - v[k]) * (q - v[k]) + g[v[k]]); }
    };
    for (let x = 0; x < GW; x++) line(GH, i => f[at(x, i)], (i, v) => { f[at(x, i)] = v; });
    for (let y = 0; y < GH; y++) line(GW, i => f[at(i, y)], (i, v) => { f[at(i, y)] = v; });
    return f;
  }
  function flood(seeds, ok) {
    const seen = new Uint8Array(N), q = []; for (const s of seeds) if (ok(s)) { seen[s] = 1; q.push(s); }
    while (q.length) { const c = q.pop(), x = c % GW, y = (c / GW) | 0; for (let k = 0; k < 4; k++) { const X = x + N8[k][0], Y = y + N8[k][1]; if (X < 0 || Y < 0 || X >= GW || Y >= GH) continue; const i = at(X, Y); if (!seen[i] && ok(i)) { seen[i] = 1; q.push(i); } } }
    return seen;
  }
  function components(mask) {
    const id = new Int32Array(N), sizes = [0]; let n = 0;
    for (let i = 0; i < N; i++) if (mask[i] && !id[i]) { n++; const s = flood([i], j => mask[j] && !id[j]); let a = 0; for (let j = 0; j < N; j++) if (s[j]) { id[j] = n; a++; } sizes.push(a); }
    return { id, sizes, n };
  }

  // Strokes to a filled, single-piece silhouette.
  function silhouette(strokes) {
    const mask = new Uint8Array(N);
    for (const s of strokes) { const p = s.p; for (let i = 0; i < p.length; i += 2) { const j = Math.min(i + 2, p.length - 2); capsule(mask, toCell(p[i]), toCell(p[i + 1]), toCell(p[j]), toCell(p[j + 1]), Math.max(1.3, s.s / 2 / CELL)); } }
    // The gap between two legs whose feet touch: tall, narrow and reaching the floor. Not a body.
    let floor = 0, top = GH; for (let i = 0; i < N; i++) if (mask[i]) { floor = Math.max(floor, (i / GW) | 0); top = Math.min(top, (i / GW) | 0); }
    const isSlot = c => { let x0 = GW, x1 = 0, y0 = GH, y1 = 0; for (let j = 0; j < N; j++) if (c[j]) { const x = j % GW, y = (j / GW) | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } return y1 > floor - 0.2 * (floor - top) && y1 - y0 > 1.1 * (x1 - x0) && y0 > top + 0.25 * (floor - top); };
    // Fill outlines, forgiving gaps up to about 18 units.
    const K = 3, inv = new Uint8Array(N); for (let i = 0; i < N; i++) inv[i] = mask[i] ? 0 : 1;
    const away = edt(inv), out = flood([0], i => away[i] > K * K), hole = new Uint8Array(N); let any = false;
    for (let i = 0; i < N; i++) hole[i] = away[i] > K * K && !out[i] ? 0 : 1, any = any || !hole[i];
    // Only wide chambers count: the slot between two legs is not a body.
    if (any) { const room = new Uint8Array(N), seen = new Uint8Array(N); for (let i = 0; i < N; i++) if (!hole[i] && !seen[i]) { const c = flood([i], j => !hole[j]); let wide = 0; for (let j = 0; j < N; j++) if (c[j]) { seen[j] = 1; wide = Math.max(wide, away[j]); } if (wide > 25 && !isSlot(c)) for (let j = 0; j < N; j++) if (c[j]) room[j] = 1; } for (let i = 0; i < N; i++) hole[i] = room[i] ? 0 : 1; }
    if (any) { const d = edt(hole); for (let i = 0; i < N; i++) if (d[i] <= (K + 1.5) * (K + 1.5)) mask[i] = 1; }
    { // Fill what is fully enclosed, except long thin slots (legs whose feet touch).
      const o = flood([0], i => !mask[i]);
      for (let i = 0; i < N; i++) if (!mask[i] && !o[i]) { const c = flood([i], j => !mask[j]); const slot = isSlot(c); for (let j = 0; j < N; j++) if (c[j]) { if (slot) o[j] = 1; else mask[j] = 1; } }
    }
    // Join separate pieces with a thin neck; ignore specks.
    for (let guard = 0; guard < 12; guard++) {
      const { id, sizes, n } = components(mask); if (!n) return null; let main = 1; for (let i = 2; i <= n; i++) if (sizes[i] > sizes[main]) main = i;
      let best = null; const A = [], B = [];
      for (let i = 0; i < N; i++) if (id[i]) { if (id[i] !== main && sizes[id[i]] < 45) { mask[i] = 0; continue; } const x = i % GW, y = (i / GW) | 0; let edge = false; for (let k = 0; k < 4; k++) if (!mask[at(x + N8[k][0], y + N8[k][1])]) edge = true; if (edge) (id[i] === main ? A : B).push([x, y]); }
      if (!B.length) break;
      for (const [bx, by] of B) for (const [ax, ay] of A) { const d = (ax - bx) ** 2 + (ay - by) ** 2; if (!best || d < best[0]) best = [d, ax, ay, bx, by]; }
      capsule(mask, best[1], best[2], best[3], best[4], 2.2);
    }
    return mask;
  }

  // Binary-heap shortest paths over the shape. cost(i) multiplies step length.
  function paths(mask, seeds, cost) {
    const dist = new Float64Array(N).fill(Infinity), prev = new Int32Array(N).fill(-1), heap = [];
    const push = (d, i) => { let k = heap.length; heap.push([d, i]); while (k) { const p = (k - 1) >> 1; if (heap[p][0] <= heap[k][0]) break; [heap[p], heap[k]] = [heap[k], heap[p]]; k = p; } };
    const pop = () => { const t = heap[0], l = heap.pop(); if (heap.length) { heap[0] = l; let k = 0; for (;;) { let c = 2 * k + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[k][0] <= heap[c][0]) break; [heap[c], heap[k]] = [heap[k], heap[c]]; k = c; } } return t; };
    for (const s of seeds) { dist[s] = 0; push(0, s); }
    while (heap.length) {
      const [d, i] = pop(); if (d > dist[i]) continue; const x = i % GW, y = (i / GW) | 0;
      for (const [dx, dy, l] of N8) { const X = x + dx, Y = y + dy, j = at(X, Y); if (X < 0 || Y < 0 || X >= GW || Y >= GH || !mask[j]) continue; const e = d + l * cost(j); if (e < dist[j]) { dist[j] = e; prev[j] = i; push(e, j); } }
    }
    return { dist, prev };
  }

  // The centre-line tree: repeatedly walk from the farthest unexplained tip back to the tree.
  function tree(mask, D) {
    let root = 0; for (let i = 0; i < N; i++) if (mask[i] && D[i] > D[root]) root = i;
    const { prev } = paths(mask, [root], i => 1 + 30 / (D[i] * D[i])), far = paths(mask, [root], () => 1).dist;
    const covered = new Uint8Array(N), onTree = new Map([[root, null]]), limbs = [];
    const cover = i => { const x = i % GW, y = (i / GW) | 0, r = D[i] * 1.25 + 2.5; for (let Y = Math.max(0, Math.floor(y - r)); Y <= Math.min(GH - 1, y + r); Y++) for (let X = Math.max(0, Math.floor(x - r)); X <= Math.min(GW - 1, x + r); X++) if ((X - x) ** 2 + (Y - y) ** 2 <= r * r) covered[at(X, Y)] = 1; };
    cover(root);
    for (let guard = 0; guard < 60; guard++) {
      let tip = -1; for (let i = 0; i < N; i++) if (mask[i] && !covered[i] && far[i] < Infinity && (tip < 0 || far[i] > far[tip])) tip = i;
      if (tip < 0) break;
      const p = []; let i = tip; while (!onTree.has(i)) { p.push(i); i = prev[i]; }
      let len = 0; for (let k = 1; k < p.length; k++) len += Math.hypot(p[k] % GW - p[k - 1] % GW, ((p[k] / GW) | 0) - ((p[k - 1] / GW) | 0));
      if (len - D[i] < 4.5) { covered[tip] = 1; cover(tip); continue; }
      p.push(i); p.reverse(); for (let k = 1; k < p.length; k++) { onTree.set(p[k], limbs.length); cover(p[k]); }
      limbs.push(p); // attach point first, tip last
    }
    return { root, limbs };
  }

  const dist2 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  // Simplify a centre line in (x, y, radius), so a capsule chain follows both bends and bulges.
  function simplify(p, tol) {
    if (p.length < 3) return p.slice(); const a = p[0], b = p[p.length - 1], d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L = d[0] * d[0] + d[1] * d[1] || 1e-9; let worst = 0, k = 0;
    for (let i = 1; i < p.length - 1; i++) { const t = Math.max(0, Math.min(1, ((p[i][0] - a[0]) * d[0] + (p[i][1] - a[1]) * d[1]) / L)); const e = Math.hypot(p[i][0] - a[0] - t * d[0], p[i][1] - a[1] - t * d[1], 0.8 * (p[i][2] - a[2] - t * d[2])); if (e > worst) { worst = e; k = i; } }
    return worst <= tol ? [a, b] : simplify(p.slice(0, k + 1), tol).slice(0, -1).concat(simplify(p.slice(k), tol));
  }
  function toCaps(line) {
    let q = simplify(line, 6), tol = 6; while (q.length > 5) q = simplify(line, tol *= 1.4);
    const caps = []; for (let i = 0; i + 1 < q.length; i++) {
      const i0 = line.indexOf(q[i]), i1 = line.indexOf(q[i + 1]); let r = 0, top = 0; for (let k = i0; k <= i1; k++) { r += line[k][2]; top = Math.max(top, line[k][2]); }
      caps.push([q[i][0], q[i][1], q[i + 1][0], q[i + 1][1], Math.max(4, (r / (i1 - i0 + 1) + top) / 2)].map(v => Math.round(v)));
    }
    return caps.length ? caps : [[line[0][0], line[0][1], line[0][0] + 1, line[0][1], Math.max(4, line[0][2])].map(v => Math.round(v))];
  }
  const lineLength = l => { let s = 0; for (let i = 1; i < l.length; i++) s += dist2(l[i], l[i - 1]); return s; };

  // Cut a limb into n bones, preferring to put knees where the drawing bends or narrows.
  function cut(line, n) {
    if (n < 2 || line.length < n * 3) return [line]; const cum = [0]; for (let i = 1; i < line.length; i++) cum.push(cum[i - 1] + dist2(line[i], line[i - 1]));
    const L = cum[cum.length - 1], find = s => { let i = 0; while (i < cum.length - 1 && cum[i] < s) i++; return i; }, cuts = [0], arm = Math.min(18, L / n / 2);
    const meanR = line.reduce((s, p) => s + p[2], 0) / line.length;
    for (let k = 1; k < n; k++) {
      let best = -Infinity, bi = 0;
      for (let i = find(L * (k - 0.28) / n); i <= find(L * (k + 0.28) / n); i++) {
        const a = line[find(cum[i] - arm)], b = line[find(cum[i] + arm)], p = line[i];
        const u = [p[0] - a[0], p[1] - a[1]], v = [b[0] - p[0], b[1] - p[1]], bend = 1 - (u[0] * v[0] + u[1] * v[1]) / ((Math.hypot(...u) * Math.hypot(...v)) || 1);
        const s = bend * 1.6 - 0.5 * p[2] / meanR - 1.1 * Math.abs(cum[i] - L * k / n) / (L / n); if (s > best) { best = s; bi = i; }
      }
      cuts.push(bi);
    }
    cuts.push(line.length - 1); const out = []; for (let k = 0; k < n; k++) out.push(line.slice(cuts[k], cuts[k + 1] + 1)); return out.filter(s => s.length > 1);
  }

  // Small doodles grow to a proper racing size. Eyes come along.
  function fit(strokes, eyes = []) {
    let x0 = W, x1 = 0, y0 = HT, y1 = 0; for (const { p, s } of strokes) for (let i = 0; i < p.length; i += 2) { x0 = Math.min(x0, p[i] - s / 2); x1 = Math.max(x1, p[i] + s / 2); y0 = Math.min(y0, p[i + 1] - s / 2); y1 = Math.max(y1, p[i + 1] + s / 2); }
    const k = Math.min(460 / (x1 - x0), 340 / (y1 - y0)); if (k <= 1 && x0 >= 0 && y0 >= 0 && x1 <= W && y1 <= HT) return { strokes, eyes };
    const X = x => Math.round(W / 2 + (x - (x0 + x1) / 2) * k), Y = y => Math.round(HT / 2 + (y - (y0 + y1) / 2) * k);
    return { strokes: strokes.map(q => ({ ...q, s: Math.round(q.s * k), p: q.p.map((v, i) => i & 1 ? Y(v) : X(v)) })), eyes: eyes.map(e => ({ x: X(e.x), y: Y(e.y), r: Math.round(e.r * k) })) };
  }

  // Returns { rig } or { why } when the doodle cannot move.
  function build(strokes) {
    const mask = silhouette(strokes); if (!mask) return { why: 'empty' };
    let area = 0; for (let i = 0; i < N; i++) area += mask[i]; if (area < 120) return { why: 'tiny' };
    const D2 = edt(mask), D = new Float64Array(N); for (let i = 0; i < N; i++) D[i] = Math.sqrt(D2[i]);
    const { root, limbs } = tree(mask, D), pt = i => [toUnit(i % GW), toUnit((i / GW) | 0), D[i] * CELL];
    if (!limbs.length) return { why: 'blob', mask };

    // How wide is a typical limb, compared with the widest part?
    const widths = []; for (const l of limbs) { const lp = l.map(pt); let left = lineLength(lp); for (let k = 0; k < lp.length; k++) { if (k) left -= dist2(lp[k], lp[k - 1]); if (left > lp[k][2]) widths.push(lp[k][2]); } }
    widths.sort((a, b) => a - b); const Rmax = D[root] * CELL, thin = widths[Math.floor(widths.length * 0.25)] || Rmax;
    const core = new Set([root]); let hasCore = Rmax > thin * 1.7;
    // Children by attach cell.
    const attach = new Map(); limbs.forEach((l, k) => { if (!attach.has(l[0])) attach.set(l[0], []); attach.get(l[0]).push(k); });
    if (hasCore) {
      const cutoff = Math.max(Math.sqrt(Rmax * thin), Rmax * 0.55);
      const grow = l => { for (let k = 1; k < l.length; k++) { if (D[l[k]] * CELL < cutoff) return; core.add(l[k]); for (const c of attach.get(l[k]) || []) grow(limbs[c]); } };
      for (const c of attach.get(root) || []) grow(limbs[c]);
      // A fat end with a single limb is a head, not a torso, unless it is most of the creature.
      let exits = 0, big = 0; for (const l of limbs) for (let k = 1; k < l.length; k++) if (core.has(l[k - 1]) && !core.has(l[k]) && l.length - k > D[l[k - 1]] + 5) exits++;
      const seen = new Uint8Array(N); for (const c of core) { const x = c % GW, y = (c / GW) | 0, r = D[c]; for (let Y = Math.ceil(y - r); Y <= y + r; Y++) for (let X = Math.ceil(x - r); X <= x + r; X++) if ((X - x) ** 2 + (Y - y) ** 2 <= r * r && !seen[at(X, Y)]) { seen[at(X, Y)] = 1; big++; } }
      if (exits < 2 && big < area * 0.5) hasCore = false;
    }
    if (!hasCore) {
      // Stick figure: the trunk is whatever lies between the places limbs branch off.
      const nodes = [...attach.keys()].filter(i => i !== root || attach.get(root).length > 2 || (attach.get(root).length === 2 && attach.size === 1));
      const parentOf = new Map(); limbs.forEach(l => { for (let k = 1; k < l.length; k++) parentOf.set(l[k], l[k - 1]); });
      const up = i => { const o = [i]; while (parentOf.has(i)) { i = parentOf.get(i); o.push(i); } return o; };
      core.clear();
      const real = nodes.filter(i => limbs.some((l, k) => l[0] === i) && i !== root || (i === root && attach.get(root).length > 2));
      if (real.length >= 2) { const lists = real.map(up); let common = lists[0].filter(i => lists.every(l => l.includes(i)))[0]; for (const l of lists) for (const i of l) { core.add(i); if (i === common) break; } }
      else core.add(real[0] ?? root);
    }

    // Lines leaving the core become limbs, each possibly with its own branches.
    const coreCells = [...core], insideCore = p => hasCore && coreCells.some(c => { const q = pt(c); return dist2(p, q) < q[2] * 0.88; });
    const next = new Map(); limbs.forEach(l => { for (let k = 1; k < l.length; k++) { if (!next.has(l[k - 1])) next.set(l[k - 1], []); next.get(l[k - 1]).push(l[k]); } });
    const reach = i => { let best = [], stack = [[i, null]]; const seen = []; while (stack.length) { const e = stack.pop(); seen.push(e); for (const j of next.get(e[0]) || []) stack.push([j, e]); } let bl = -1; for (const e of seen) { let n = 0; for (let q = e; q; q = q[1]) n++; if (n > bl) { bl = n; best = e; } } const o = []; for (let q = best; q; q = q[1]) o.push(q[0]); return o.reverse(); };
    // In the stick case the tree is rooted at `root`, which may sit out on a limb: re-root it at the core.
    if (![...core].includes(root) || !hasCore) {
      const adj = new Map(), link = (a, b) => { if (!adj.has(a)) adj.set(a, []); adj.get(a).push(b); }; limbs.forEach(l => { for (let k = 1; k < l.length; k++) { link(l[k - 1], l[k]); link(l[k], l[k - 1]); } });
      next.clear(); const seen = new Set(core), q = [...core]; while (q.length) { const c = q.shift(); for (const j of adj.get(c) || []) if (!seen.has(j)) { seen.add(j); if (!next.has(c)) next.set(c, []); next.get(c).push(j); q.push(j); } }
    }
    const pieces = []; // { line, parent piece index or -1 }
    const walk = (from, parent) => {
      const cells = reach(from); let line = cells.map(pt); const mine = pieces.length;
      if (parent < 0) { let k = 0; while (k < line.length && insideCore(line[k])) k++; if (k >= line.length) k = line.length - 1; line = line.slice(Math.max(0, k)); }
      // Stop at the centre of the rounded tip.
      let tail = 0, e = line.length - 1; const edge = line[e][2] <= 5; while (edge && e > 1 && tail < line[e][2]) { tail += dist2(line[e], line[e - 1]); e--; } line = line.slice(0, e + 1);
      const long = lineLength(line) + (line[line.length - 1]?.[2] || 0);
      if (line.length < 2 || long < 15) { for (const c of cells) for (const j of next.get(c) || []) if (!cells.includes(j)) walk(j, parent); return; }
      pieces.push({ line, parent, len: long });
      for (const c of cells) for (const j of next.get(c) || []) if (!cells.includes(j)) walk(j, mine);
    };
    for (const c of coreCells) for (const j of next.get(c) || []) if (!core.has(j)) walk(j, -1);
    if (!pieces.length) return snake(limbs, pt, mask);

    const coreLines = [];
    { // The torso: capsules along each run of core cells.
      const used = new Set(); for (const l of limbs) { let run = []; for (const c of l) { if (core.has(c)) run.push(c); } if (run.length > 1 && run.some(c => !used.has(c))) coreLines.push(run.map(pt)); run.forEach(c => used.add(c)); }
      if (!coreLines.length) { const p = pt(coreCells[0]); coreLines.push([p, [p[0] + 1, p[1], p[2]]]); }
    }
    if (!hasCore && core.size < 3 && pieces.length === 2 && pieces.every(p => p.parent < 0)) return snake(limbs, pt, mask);
    let cuts = pieces.map(p => p.len < 40 ? 1 : p.len < 125 ? 2 : p.len < 240 ? 3 : 4); const total = () => cuts.reduce((a, b) => a + b, 0);
    while (total() > MAX_JOINTS) { let k = -1; for (let i = 0; i < cuts.length; i++) if (cuts[i] > 1 && (k < 0 || pieces[i].len / cuts[i] < pieces[k].len / cuts[k])) k = i; if (k >= 0) { cuts[k]--; continue; } const leaves = pieces.map((p, i) => i).filter(i => cuts[i] && !pieces.some((q, j) => cuts[j] && q.parent === i)); leaves.sort((a, b) => pieces[a].len - pieces[b].len); cuts[leaves[0]] = 0; }

    const bodies = [coreLines.flatMap(toCaps)], joints = [], made = [];
    pieces.forEach((p, i) => {
      made[i] = []; if (!cuts[i]) return; let parent = 0; const s = p.line[0];
      if (p.parent >= 0) { let bd = Infinity; for (const m of made[p.parent]) for (const q of m.line) { const d = dist2(q, s); if (d < bd) { bd = d; parent = m.body; } } }
      cut(p.line, cuts[i]).forEach((seg, k) => {
        const body = bodies.length, stub = p.len / cuts[i] < seg[0][2] * 1.6, lim = stub ? 0.65 : k ? 1.25 : 1.05;
        bodies.push(toCaps(seg)); joints.push([parent, body, Math.round(seg[0][0]), Math.round(seg[0][1]), -lim, lim]); made[i].push({ line: seg, body }); parent = body;
      });
    });
    return { rig: reroot({ bodies, joints }), mask };
  }
  // A body with nothing to push with: no limbs, or a big belly lying on the floor.
  function stranded({ rig, why }) {
    if (!rig) return why === 'blob'; const low = b => Math.max(...b.map(([, y1, , y2, r]) => Math.max(y1, y2) + r)), mass = b => b.reduce((s, [x1, y1, x2, y2, r]) => s + Math.hypot(x2 - x1, y2 - y1) * 2 * r + 3.14 * r * r, 0);
    return mass(rig.bodies[0]) > 0.5 * rig.bodies.reduce((s, b) => s + mass(b), 0) && rig.bodies.slice(1).every(b => low(b) < low(rig.bodies[0]) + 4);
  }
  // The doodle as it will live: a proper size, with legs grown if it needs them.
  function hatch(strokes, eyes) {
    const b = build(strokes); if (!stranded(b)) { const f = fit(strokes, eyes); return { ...f, rig: build(f.strokes).rig || b.rig }; }
    const xs = [], floor = []; for (let i = 0; i < N; i++) if (b.mask[i]) { const x = i % GW; xs.push(x); floor[x] = Math.max(floor[x] || 0, (i / GW) | 0); } xs.sort((a, b) => a - b);
    const { s, c } = strokes[0], w = Math.max(s, 12), L = Math.max(45, toUnit(xs[xs.length - 1]) * 0.35 - toUnit(xs[0]) * 0.35);
    const legs = [0.2, 0.8].map(f => { const x = xs[Math.floor(f * xs.length)], X = toUnit(x), Y = toUnit(floor[x]); return { s: w, c, p: [X, Y - w, X - 6, Y + L * 0.5, X, Y + L, X + w * 1.6, Y + L].map(Math.round) }; });
    const f = fit([...strokes, ...legs], eyes); return { ...f, rig: build(f.strokes).rig, grew: true };
  }
  // No limbs at all: a long shape becomes a chain.
  function snake(limbs, pt, mask) {
    const a = limbs[0].map(pt), b = limbs[1] && limbs[1][0] === limbs[0][0] ? limbs[1].map(pt) : []; let line = b.slice(1).reverse().concat(a);
    const trim = l => { let t = 0, e = l.length - 1; while (e > 1 && t < l[e][2]) { t += dist2(l[e], l[e - 1]); e--; } return l.slice(0, e + 1); };
    line = trim(trim(line).reverse()).reverse(); const L = lineLength(line), r = line.reduce((s, p) => s + p[2], 0) / line.length;
    if (L < r * 1.6 || line.length < 6) return { why: 'blob', mask };
    const segs = cut(line, Math.max(2, Math.min(7, Math.round(L / Math.max(38, r * 1.9))))), mid = segs.length >> 1, bodies = segs.map(toCaps);
    const joints = segs.slice(1).map((s, i) => [i, i + 1, Math.round(s[0][0]), Math.round(s[0][1]), -1.1, 1.1]);
    return { rig: reroot({ bodies, joints }, mid), mask };
  }
  // Put the most torso-like body first and point every joint away from it.
  function reroot({ bodies, joints }, want) {
    const mass = b => b.reduce((s, [x1, y1, x2, y2, r]) => s + Math.hypot(x2 - x1, y2 - y1) * 2 * r + 3.14 * r * r, 0);
    const deg = bodies.map((_, i) => joints.filter(j => j[0] === i || j[1] === i).length), score = bodies.map((b, i) => mass(b) * (1 + deg[i]));
    const top = want ?? score.indexOf(Math.max(...score)), order = [top], js = [], left = joints.slice();
    for (let k = 0; k < order.length; k++) for (let i = 0; i < left.length; i++) { const j = left[i]; if (!j) continue; const o = j[0] === order[k] ? j[1] : j[1] === order[k] ? j[0] : -1; if (o < 0) continue; left[i] = null; const flip = o === j[0]; js.push([k, order.length, j[2], j[3], flip ? -j[5] : j[4], flip ? -j[4] : j[5]]); order.push(o); }
    return { bodies: order.map(i => bodies[i]), joints: js };
  }

  // Outline of the silhouette as smooth closed loops, for drawing.
  function outline(mask) {
    const v = (x, y) => mask[at(x, y)] ? 1 : 0, seg = new Map(), key = (x, y) => x * 4096 + y, loops = [];
    for (let y = 0; y < GH - 1; y++) for (let x = 0; x < GW - 1; x++) {
      const c = v(x, y) | v(x + 1, y) << 1 | v(x + 1, y + 1) << 2 | v(x, y + 1) << 3; if (!c || c === 15) continue;
      const T = [2 * x + 1, 2 * y], R = [2 * x + 2, 2 * y + 1], B = [2 * x + 1, 2 * y + 2], L = [2 * x, 2 * y + 1];
      const add = (a, b) => seg.set(key(...a), b);
      ({ 1: () => add(L, T), 2: () => add(T, R), 3: () => add(L, R), 4: () => add(R, B), 5: () => { add(L, T); add(R, B); }, 6: () => add(T, B), 7: () => add(L, B), 8: () => add(B, L), 9: () => add(B, T), 10: () => { add(T, R); add(B, L); }, 11: () => add(B, R), 12: () => add(R, L), 13: () => add(R, T), 14: () => add(T, L) })[c]();
    }
    while (seg.size) { const s = seg.keys().next().value, loop = []; let k = s; while (seg.has(k)) { const b = seg.get(k); seg.delete(k); loop.push([toUnit(b[0] / 2), toUnit(b[1] / 2)]); k = key(...b); } if (loop.length > 20) loops.push(loop); }
    return loops.map(l => { for (let pass = 0; pass < 3; pass++) l = l.map((p, i) => { const a = l[(i + l.length - 1) % l.length], b = l[(i + 1) % l.length]; return [(a[0] + 2 * p[0] + b[0]) / 4, (a[1] + 2 * p[1] + b[1]) / 4]; }); return l.filter((_, i) => i % 3 === 0); });
  }
  // What build() sees on the way, for the explainer page: depth in cells, and the centre lines in drawing units.
  function middle(mask) { const D = edt(mask).map(Math.sqrt), unit = i => [toUnit(i % GW), toUnit((i / GW) | 0)], { root, limbs } = tree(mask, D); return { D, GW, GH, CELL, PAD, root: unit(root), lines: limbs.map(l => l.map(unit)) }; }
  return { build, hatch, stranded, silhouette, outline, middle, W, H: HT, MAX_JOINTS };
})();
if (typeof module !== 'undefined') module.exports = { Rig };
