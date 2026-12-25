// Deterministic 2D physics for one jointed creature on one track.
// Only + - * / and sqrt touch the state, so a race replays bit-for-bit on every device.
// Wrapped in a function so its source can also be handed to a worker.
function defineSim() {
  const PI = 3.141592653589793, TAU = PI * 2;
  const SCALE = 0.01;            // drawing units to metres
  const HZ = 60, SUB = 4, H = 1 / (HZ * SUB);
  const INPUTS = 13;             // sensor values each joint listens to

  function sin(x) {
    x -= TAU * Math.floor(x / TAU + 0.5);
    if (x > PI / 2) x = PI - x; else if (x < -PI / 2) x = -PI - x;
    const q = x * x;
    return x * (1 + q * (-1 / 6 + q * (1 / 120 + q * (-1 / 5040 + q * (1 / 362880 - q / 39916800)))));
  }
  const cos = x => sin(x + PI / 2);
  // Smooth squash to (-1, 1); stands in for tanh, which engines round differently.
  const squash = x => x / Math.sqrt(1 + x * x);
  const clamp = (x, a, b) => x < a ? a : x > b ? b : x;

  // ---------- tracks: a polyline of ground heights ----------
  const LENGTH = 40, START = 0, DX = 0.25, BACK = 12, AHEAD = 24;
  const smooth = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
  const TRACKS = {
    dash: { name: 'The Dash', blurb: 'Forty flat metres.', g: 9.8, mu: 0.95, h: () => 0 },
    hills: {
      name: 'Lumpy Hill', blurb: 'Ups, downs and tired legs.', g: 9.8, mu: 1.0,
      h: x => smooth((x - 2) / 5) * (0.42 * sin(x * 0.55) + 0.13 * sin(x * 1.2 + 1.2) + 0.2),
    },
    hurdles: {
      name: 'Hurdles', blurb: 'Lift your feet. If you have feet.', g: 9.8, mu: 0.95,
      h: x => { const k = Math.floor((x - 5) / 4); const u = x - 5 - k * 4; return x >= 5 && x < 39 && u < 0.3 ? 0.22 + 0.03 * (k % 4) : 0; },
    },
    ice: { name: 'The Rink', blurb: 'Almost no grip at all.', g: 9.8, mu: 0.16, h: () => 0 },
    moon: {
      name: 'Moon Meet', blurb: 'One sixth of the gravity, all of the drama.', g: 1.9, mu: 0.95,
      h: x => { let y = 0; for (const [c, w, d] of [[9, 1.6, .35], [17, 2.4, .5], [27, 1.8, .4], [34, 1.4, .3]]) { const t = (x - c) / w; if (t > -1 && t < 1) y -= d * (1 - t * t) * (1 - t * t); } return y; },
    },
  };
  const ground = {};
  for (const id in TRACKS) {
    const n = Math.round((LENGTH + BACK + AHEAD) / DX) + 1, a = new Float64Array(n);
    let flat = true;
    for (let i = 0; i < n; i++) { a[i] = TRACKS[id].h(i * DX - BACK); if (a[i] !== 0) flat = false; }
    ground[id] = { y: a, n, flat };
  }
  function heightAt(id, x) {
    const g = ground[id]; if (g.flat) return 0;
    const f = clamp((x + BACK) / DX, 0, g.n - 1.001), i = Math.floor(f), t = f - i;
    return g.y[i] * (1 - t) + g.y[i + 1] * t;
  }

  // ---------- creature ----------
  // rig: { bodies: [[[x1,y1,x2,y2,r], ...], ...], joints: [[parent, child, x, y, lo, hi], ...] }
  // in drawing units, y down. Body 0 is the torso.
  class Creature {
    constructor(rig, genome, trackId) {
      const nb = rig.bodies.length, nj = rig.joints.length;
      this.rig = rig; this.nb = nb; this.nj = nj; this.trackId = trackId;
      const T = TRACKS[trackId]; this.g = T.g; this.mu = T.mu; this.gr = ground[trackId];
      const F = n => new Float64Array(n);
      this.x = F(nb); this.y = F(nb); this.a = F(nb); this.vx = F(nb); this.vy = F(nb); this.w = F(nb);
      this.c = F(nb).fill(1); this.s = F(nb); this.im = F(nb); this.ii = F(nb); this.m = F(nb);
      this.x0 = F(nb); this.y0 = F(nb);
      let nc = 0; for (const b of rig.bodies) nc += b.length;
      this.nc = nc; this.cb = new Int32Array(nc);
      this.c1x = F(nc); this.c1y = F(nc); this.c2x = F(nc); this.c2y = F(nc); this.cr = F(nc);

      // Shift so the feet start on the ground and the nose starts at the line.
      let minY = Infinity, maxX = -Infinity;
      for (const b of rig.bodies) for (const [x1, y1, x2, y2, r] of b) {
        minY = Math.min(minY, (-y1 - r) * SCALE, (-y2 - r) * SCALE); maxX = Math.max(maxX, (x1 + r) * SCALE, (x2 + r) * SCALE);
      }
      this.ox = START - maxX; this.oy = -minY + 0.01;
      let k = 0, M = 0;
      for (let i = 0; i < nb; i++) {
        let m = 0, mx = 0, my = 0; const parts = [];
        for (const [x1, y1, x2, y2, r] of rig.bodies[i]) {
          const ax = x1 * SCALE + this.ox, ay = -y1 * SCALE + this.oy, bx = x2 * SCALE + this.ox, by = -y2 * SCALE + this.oy, R = r * SCALE;
          const L = Math.sqrt((bx - ax) * (bx - ax) + (by - ay) * (by - ay));
          const pm = 2 * R * L + PI * R * R;
          parts.push([ax, ay, bx, by, R, L, pm]); m += pm; mx += pm * (ax + bx) / 2; my += pm * (ay + by) / 2;
        }
        const cx = mx / m, cy = my / m; let I = 0;
        for (const [ax, ay, bx, by, R, L, pm] of parts) {
          const dx = (ax + bx) / 2 - cx, dy = (ay + by) / 2 - cy, W = L + 2 * R;
          I += pm * (W * W + 4 * R * R) / 12 + pm * (dx * dx + dy * dy);
          this.cb[k] = i; this.c1x[k] = ax - cx; this.c1y[k] = ay - cy; this.c2x[k] = bx - cx; this.c2y[k] = by - cy; this.cr[k] = R; k++;
        }
        this.x[i] = this.x0[i] = cx; this.y[i] = this.y0[i] = cy; this.m[i] = m; this.im[i] = 1 / m; this.ii[i] = 1 / I; M += m;
      }
      this.M = M;

      this.ja = new Int32Array(nj); this.jb = new Int32Array(nj);
      this.lax = F(nj); this.lay = F(nj); this.lbx = F(nj); this.lby = F(nj); this.lo = F(nj); this.hi = F(nj);
      this.jix = F(nj); this.jiy = F(nj); this.jm = F(nj); this.jl = F(nj); this.ju = F(nj); this.maxT = F(nj); this.target = F(nj);
      this.effort = F(nj);
      this.rax = F(nj); this.ray = F(nj); this.rbx = F(nj); this.rby = F(nj); this.speed = F(nj);
      for (let j = 0; j < nj; j++) {
        const [a, b, jx, jy, lo, hi] = rig.joints[j], X = jx * SCALE + this.ox, Y = -jy * SCALE + this.oy;
        this.ja[j] = a; this.jb[j] = b; this.lo[j] = lo; this.hi[j] = hi;
        this.lax[j] = X - this.x[a]; this.lay[j] = Y - this.y[a]; this.lbx[j] = X - this.x[b]; this.lby[j] = Y - this.y[b];
      }
      // Each joint: bodies hanging off it, how far they reach, and so how strong its muscle is.
      let span = 0; // from the middle of the torso to the farthest tip
      for (const b of rig.bodies) for (const [x1, y1, x2, y2] of b) for (const [x, y] of [[x1, y1], [x2, y2]]) { const dx = x * SCALE + this.ox - this.x[0], dy = -y * SCALE + this.oy - this.y[0]; span = Math.max(span, Math.sqrt(dx * dx + dy * dy)); }
      this.sub = [];
      for (let j = 0; j < nj; j++) {
        const own = new Uint8Array(nb); own[this.jb[j]] = 1;
        for (let grew = true; grew;) { grew = false; for (let q = 0; q < nj; q++) if (own[this.ja[q]] && !own[this.jb[q]] && q !== j) { own[this.jb[q]] = 1; grew = true; } }
        this.sub.push(own);
        const X = this.x[this.jb[j]] + this.lbx[j], Y = this.y[this.jb[j]] + this.lby[j]; let reach = 0, thick = 0, nT = 0, below = 0;
        for (let q = 0; q < nb; q++) if (own[q]) below += this.m[q];
        for (let q = 0; q < nc; q++) if (own[this.cb[q]]) {
          const b = this.cb[q];
          for (const [lx, ly] of [[this.c1x[q], this.c1y[q]], [this.c2x[q], this.c2y[q]]]) { const dx = this.x[b] + lx - X, dy = this.y[b] + ly - Y; reach = Math.max(reach, Math.sqrt(dx * dx + dy * dy)); }
          if (b === this.jb[j]) { thick += this.cr[q]; nT++; }
        }
        thick = nT ? thick / nT : 0.08;
        this.maxT[j] = 9.8 * M * Math.max(reach, span * 0.6) * 0.6 * clamp(0.72 + thick * 2.5, 0.8, 1.35);
      }
      // Contact slots: two ends per capsule, plus one for a kerb poking its middle.
      const ns = nc * 3; this.ns = ns;
      this.on = new Uint8Array(ns); this.nx = F(ns); this.ny = F(ns); this.sep = F(ns);
      this.crx = F(ns); this.cry = F(ns); this.pn = F(ns); this.pt = F(ns); this.mn = F(ns); this.mt = F(ns); this.sb = new Int32Array(ns);
      for (let i = 0; i < ns; i++) this.sb[i] = this.cb[(i / 3) | 0];
      this.touch = F(nb); this.hit = F(nb);
      this.t = 0; this.frame = 0; this.phase = 0; this.fell = 0; this.work = 0; this.broken = false; this.finish = 0; this.best = 0; this.flown = 0;
      this.in = F(INPUTS); this.size = Math.max(0.3, this.y[0]); this.rootRest = this.y[0]; this.air = 0;
      // Feet are whatever the drawing stands on. Anything else touching down counts as a stumble.
      const low = F(nb).fill(Infinity); let top = 0;
      for (let q = 0; q < nc; q++) { const b = this.cb[q]; low[b] = Math.min(low[b], this.y[b] + Math.min(this.c1y[q], this.c2y[q]) - this.cr[q]); top = Math.max(top, this.y[b] + Math.max(this.c1y[q], this.c2y[q]) + this.cr[q]); }
      this.tall = top; this.foot = new Uint8Array(nb); for (let b = 0; b < nb; b++) this.foot[b] = low[b] < 0.04 + (b ? 0.28 : 0.1) * top ? 1 : 0;
      this.legged = !this.foot[0];
      this.keel = this.legged ? 4.7 * M * this.rootRest * this.ii[0] : 0;
      this.setGenome(genome);
    }
    setGenome(g) {
      this.genome = g;
      this.freq = g ? 0.5 + 2.6 * (0.5 + 0.5 * squash(g[0])) : 0;
    }
    think() {
      const I = this.in, g = this.genome, ph = this.phase, x = this.x[0], gy = heightAt(this.trackId, x);
      if (!g) { for (let j = 0; j < this.nj; j++) this.target[j] = 0; return; }
      I[0] = 1; I[1] = sin(ph); I[2] = cos(ph); I[3] = sin(2 * ph); I[4] = cos(2 * ph);
      I[5] = sin(this.a[0]) * 1.5; I[6] = clamp(this.w[0] * 0.25, -2, 2); I[7] = clamp(this.vx[0] * 0.2, -2, 2); I[8] = clamp(this.vy[0] * 0.3, -2, 2);
      I[9] = clamp((this.y[0] - gy - this.rootRest) / this.size * 2, -2, 2);
      const x2 = x + this.size * 0.9;
      I[10] = clamp((heightAt(this.trackId, x2) - gy) * 3, -2, 2);
      I[11] = clamp((heightAt(this.trackId, x2 + this.size * 0.7) - gy) * 3, -2, 2);
      for (let j = 0; j < this.nj; j++) {
        const own = this.sub[j]; let c = 0; for (let b = 0; b < this.nb; b++) if (own[b] && this.touch[b] > c) c = this.touch[b];
        I[12] = c; let u = 0; const o = 1 + j * INPUTS; for (let i = 0; i < INPUTS; i++) u += g[o + i] * I[i];
        const q = squash(u); this.target[j] = q > 0 ? q * this.hi[j] : -q * this.lo[j];
      }
      this.phase += TAU * this.freq / HZ; if (this.phase > TAU) this.phase -= TAU;
    }
    // Find the deepest ground contact for a circle; writes slot k.
    collide(k, b, lx, ly, R) {
      const c = this.c[b], s = this.s[b], rx = c * lx - s * ly, ry = s * lx + c * ly, X = this.x[b] + rx, Y = this.y[b] + ry, G = this.gr;
      let nx = 0, ny = 1, d = Y;
      if (!G.flat) {
        const i0 = clamp(Math.floor((X - R + BACK) / DX), 0, G.n - 2), i1 = clamp(Math.floor((X + R + BACK) / DX), 0, G.n - 2);
        d = Infinity;
        for (let i = i0; i <= i1; i++) {
          const ax = i * DX - BACK, ay = G.y[i], ey = G.y[i + 1] - ay; let t = ((X - ax) * DX + (Y - ay) * ey) / (DX * DX + ey * ey); t = clamp(t, 0, 1);
          const qx = X - ax - t * DX, qy = Y - ay - t * ey; let q = Math.sqrt(qx * qx + qy * qy);
          const under = -(X - ax) * ey + (Y - ay) * DX < 0, L = Math.sqrt(DX * DX + ey * ey);
          if (under && X >= ax && X <= ax + DX) q = -q;
          if (q < d) { d = q; if (q > 1e-6 && !under) { nx = qx / q; ny = qy / q; } else { nx = -ey / L; ny = DX / L; } }
        }
      }
      const sep = d - R;
      if (sep > 0.03) { this.on[k] = 0; this.pn[k] = 0; this.pt[k] = 0; return; }
      this.set(k, b, rx - nx * R, ry - ny * R, nx, ny, sep);
    }
    set(k, b, rx, ry, nx, ny, sep) {
      this.on[k] = 1; this.crx[k] = rx; this.cry[k] = ry; this.nx[k] = nx; this.ny[k] = ny; this.sep[k] = sep;
      const rn = rx * ny - ry * nx, rt = rx * nx + ry * ny; // tangent = (ny, -nx)
      this.mn[k] = 1 / (this.im[b] + this.ii[b] * rn * rn); this.mt[k] = 1 / (this.im[b] + this.ii[b] * rt * rt);
    }
    // A raised ground corner pressing into the side of a capsule.
    collideMid(k, q) {
      const b = this.cb[q], c = this.c[b], s = this.s[b], G = this.gr;
      const ax = this.x[b] + c * this.c1x[q] - s * this.c1y[q], ay = this.y[b] + s * this.c1x[q] + c * this.c1y[q];
      const bx = this.x[b] + c * this.c2x[q] - s * this.c2y[q], by = this.y[b] + s * this.c2x[q] + c * this.c2y[q];
      const R = this.cr[q], ex = bx - ax, ey = by - ay, L2 = ex * ex + ey * ey; let best = R + 0.02, hit = false, hx = 0, hy = 0, hnx = 0, hny = 1;
      if (L2 > 1e-6) {
        const i0 = clamp(Math.floor((Math.min(ax, bx) + BACK) / DX), 1, G.n - 2), i1 = clamp(Math.ceil((Math.max(ax, bx) + BACK) / DX), 1, G.n - 2);
        for (let i = i0; i <= i1; i++) {
          if (G.y[i] * 2 - G.y[i - 1] - G.y[i + 1] < 0.02) continue;
          const px = i * DX - BACK, py = G.y[i], t = ((px - ax) * ex + (py - ay) * ey) / L2; if (t < 0.03 || t > 0.97) continue;
          let nx = ax + t * ex - px, ny = ay + t * ey - py, d = Math.sqrt(nx * nx + ny * ny); if (d >= best) continue;
          if (d > 1e-6 && ny > 0) { nx /= d; ny /= d; } else { const L = Math.sqrt(L2); nx = -ey / L; ny = ex / L; if (ny < 0) { nx = -nx; ny = -ny; } d = -d; }
          best = d; hit = true; hx = px; hy = py; hnx = nx; hny = ny;
        }
      }
      if (!hit) { this.on[k] = 0; this.pn[k] = 0; this.pt[k] = 0; return; }
      this.set(k, b, hx - this.x[b], hy - this.y[b], hnx, hny, best - R);
    }
    solve(bias) {
      const { x, y, a, vx, vy, w, im, ii } = this;
      // Soft-constraint factors (joints 60 Hz, contacts 30 Hz) as in Box2D's "soft step" solver.
      const jo = TAU * 60, jz = 2, ja1 = 2 * jz + H * jo, ja2 = H * jo * ja1, ja3 = 1 / (1 + ja2);
      const jBias = bias ? jo / ja1 : 0, jMass = bias ? ja2 * ja3 : 1, jImp = bias ? ja3 : 0;
      const co = TAU * 30, cz = 10, ca1 = 2 * cz + H * co, ca2 = H * co * ca1, ca3 = 1 / (1 + ca2);
      const cBias = co / ca1, cMass = ca2 * ca3, cImp = ca3;
      for (let j = 0; j < this.nj; j++) {
        const A = this.ja[j], B = this.jb[j], iA = ii[A], iB = ii[B], mA = im[A], mB = im[B], k = iA + iB, axial = 1 / k;
        let wA = w[A], wB = w[B]; const ang = a[B] - a[A];
        { // muscle: a torque-limited servo
          const max = this.maxT[j] * H, old = this.jm[j]; let p = -axial * (wB - wA - this.speed[j]);
          this.jm[j] = clamp(old + p, -max, max); p = this.jm[j] - old; wA -= iA * p; wB += iB * p;
        }
        { // limits
          let C = ang - this.lo[j], b = 0, ms = 1, is = 0;
          if (C > 0) b = C / H; else if (bias) { b = Math.max(jBias * C, -4); ms = jMass; is = jImp; }
          let old = this.jl[j], p = -axial * ms * (wB - wA + b) - is * old; this.jl[j] = Math.max(old + p, 0); p = this.jl[j] - old; wA -= iA * p; wB += iB * p;
          C = this.hi[j] - ang; b = 0; ms = 1; is = 0;
          if (C > 0) b = C / H; else if (bias) { b = Math.max(jBias * C, -4); ms = jMass; is = jImp; }
          old = this.ju[j]; p = -axial * ms * (wA - wB + b) - is * old; this.ju[j] = Math.max(old + p, 0); p = this.ju[j] - old; wA += iA * p; wB -= iB * p;
        }
        { // hinge
          const rax = this.rax[j], ray = this.ray[j], rbx = this.rbx[j], rby = this.rby[j];
          const cx = vx[B] - wB * rby - vx[A] + wA * ray, cy = vy[B] + wB * rbx - vy[A] - wA * rax;
          const bx = bias ? jBias * (x[B] + rbx - x[A] - rax) : 0, by = bias ? jBias * (y[B] + rby - y[A] - ray) : 0;
          const k11 = mA + mB + ray * ray * iA + rby * rby * iB, k12 = -ray * rax * iA - rby * rbx * iB, k22 = mA + mB + rax * rax * iA + rbx * rbx * iB;
          const det = 1 / (k11 * k22 - k12 * k12), ux = cx + bx, uy = cy + by;
          const px = -jMass * det * (k22 * ux - k12 * uy) - jImp * this.jix[j], py = -jMass * det * (k11 * uy - k12 * ux) - jImp * this.jiy[j];
          this.jix[j] += px; this.jiy[j] += py;
          vx[A] -= mA * px; vy[A] -= mA * py; wA -= iA * (rax * py - ray * px); vx[B] += mB * px; vy[B] += mB * py; wB += iB * (rbx * py - rby * px);
        }
        w[A] = wA; w[B] = wB;
      }
      for (let k = 0; k < this.ns; k++) {
        if (!this.on[k]) continue;
        const b = this.sb[k], nx = this.nx[k], ny = this.ny[k], rx = this.crx[k], ry = this.cry[k], s = this.sep[k];
        let bs = 0, ms = 1, is = 0;
        if (s > 0) bs = s / H; else if (bias) { bs = Math.max(cBias * (s + 0.004 < 0 ? s + 0.004 : 0), -3); ms = cMass; is = cImp; }
        let vX = vx[b] - w[b] * ry, vY = vy[b] + w[b] * rx;
        let old = this.pn[k], p = -this.mn[k] * ms * (vX * nx + vY * ny + bs) - is * old; this.pn[k] = Math.max(old + p, 0); p = this.pn[k] - old;
        vx[b] += im[b] * p * nx; vy[b] += im[b] * p * ny; w[b] += ii[b] * p * (rx * ny - ry * nx);
        vX = vx[b] - w[b] * ry; vY = vy[b] + w[b] * rx; const tx = ny, ty = -nx, max = this.mu * this.pn[k];
        old = this.pt[k]; p = -this.mt[k] * (vX * tx + vY * ty); this.pt[k] = clamp(old + p, -max, max); p = this.pt[k] - old;
        vx[b] += im[b] * p * tx; vy[b] += im[b] * p * ty; w[b] += ii[b] * p * (rx * ty - ry * tx);
      }
    }
    substep() {
      const { x, y, a, vx, vy, w, c, s, im, ii } = this, nb = this.nb;
      if (this.keel) w[0] += clamp(-36 * sin(a[0]) - 6.4 * w[0], -this.keel, this.keel) * H; // inner ear: legged bodies right themselves, up to a point
      for (let i = 0; i < nb; i++) { vy[i] -= this.g * H; vx[i] *= 0.9996; vy[i] *= 0.9996; w[i] *= 0.9985; }
      for (let q = 0; q < this.nc; q++) {
        this.collide(q * 3, this.cb[q], this.c1x[q], this.c1y[q], this.cr[q]); this.collide(q * 3 + 1, this.cb[q], this.c2x[q], this.c2y[q], this.cr[q]);
        if (!this.gr.flat) this.collideMid(q * 3 + 2, q);
      }
      for (let j = 0; j < this.nj; j++) {
        const A = this.ja[j], B = this.jb[j];
        this.rax[j] = c[A] * this.lax[j] - s[A] * this.lay[j]; this.ray[j] = s[A] * this.lax[j] + c[A] * this.lay[j];
        this.rbx[j] = c[B] * this.lbx[j] - s[B] * this.lby[j]; this.rby[j] = s[B] * this.lbx[j] + c[B] * this.lby[j];
        this.speed[j] = clamp((this.target[j] - (a[B] - a[A])) * 13, -13, 13);
        const px = this.jix[j], py = this.jiy[j], t = this.jm[j] + this.jl[j] - this.ju[j];
        vx[A] -= im[A] * px; vy[A] -= im[A] * py; w[A] -= ii[A] * (this.rax[j] * py - this.ray[j] * px + t);
        vx[B] += im[B] * px; vy[B] += im[B] * py; w[B] += ii[B] * (this.rbx[j] * py - this.rby[j] * px + t);
      }
      for (let k = 0; k < this.ns; k++) if (this.on[k]) {
        const b = this.sb[k], px = this.pn[k] * this.nx[k] + this.pt[k] * this.ny[k], py = this.pn[k] * this.ny[k] - this.pt[k] * this.nx[k];
        vx[b] += im[b] * px; vy[b] += im[b] * py; w[b] += ii[b] * (this.crx[k] * py - this.cry[k] * px);
      }
      this.solve(true);
      for (let i = 0; i < nb; i++) { x[i] += vx[i] * H; y[i] += vy[i] * H; a[i] += w[i] * H; c[i] = cos(a[i]); s[i] = sin(a[i]); }
      for (let j = 0; j < this.nj; j++) {
        const A = this.ja[j], B = this.jb[j];
        this.rax[j] = c[A] * this.lax[j] - s[A] * this.lay[j]; this.ray[j] = s[A] * this.lax[j] + c[A] * this.lay[j];
        this.rbx[j] = c[B] * this.lbx[j] - s[B] * this.lby[j]; this.rby[j] = s[B] * this.lbx[j] + c[B] * this.lby[j];
      }
      this.solve(false);
    }
    // Advance 1/60 s.
    step() {
      if (this.broken) return;
      this.think();
      for (let b = 0; b < this.nb; b++) this.hit[b] = 0;
      for (let i = 0; i < SUB; i++) this.substep();
      let any = 0;
      for (let b = 0; b < this.nb; b++) this.touch[b] *= 0.6;
      for (let k = 0; k < this.ns; k++) if (this.on[k] && this.pn[k] > 0) { const b = this.sb[k]; this.touch[b] = 1; this.hit[b] += this.pn[k] / H / (this.M * 9.8); any = 1; }
      for (let j = 0; j < this.nj; j++) { const e = this.jm[j] / (this.maxT[j] * H); this.effort[j] = e; this.work += e * e / this.nj / HZ; }
      for (let b = 0; b < this.nb; b++) if (!this.foot[b] && this.touch[b] === 1) { this.fell += 1 / HZ; break; }
      this.air = any ? 0 : this.air + 1 / HZ; if (!any) this.flown += 1 / HZ;
      this.t += 1 / HZ; this.frame++;
      const fx = this.front(); if (fx > this.best) this.best = fx;
      if (!this.finish && fx >= LENGTH) this.finish = this.t;
      const v = this.vx[0] * this.vx[0] + this.vy[0] * this.vy[0]; if (!(v < 2500) || !(Math.abs(this.y[0]) < 60)) this.broken = true;
    }
    // Shove one body part (metres per second at a world point). Used for poking, never in a race.
    shove(b, X, Y, vx, vy) {
      const rx = X - this.x[b], ry = Y - this.y[b]; this.vx[b] += vx; this.vy[b] += vy; this.w[b] = clamp(this.w[b] + (rx * vy - ry * vx) * 0.6, -14, 14);
    }
    // Distance covered by the torso, measured from its own starting place.
    front() { return this.x[0] - this.x0[0]; }
  }

  // One attempt: returns a score. Creatures that finish early score past the line.
  const RACE_TIME = 40;
  const COACH = { feet: 0.4, level: 0.35, calm: 0.15, hop: 0 };
  // strict: an attempt ends shortly after a fall, so staying up is learned before speed.
  function attempt(rig, genome, trackId, seconds, k = COACH, strict = false) {
    const c = new Creature(rig, genome, trackId), n = Math.round(seconds * HZ); let mark = 0, markT = 0;
    let lean = 0;
    for (let i = 0; i < n; i++) {
      c.step(); if (c.broken) return { score: -5, dist: 0, time: 0, t: c.t };
      if (c.finish || (strict && c.fell > 0.35)) break;
      lean += Math.abs(sin(c.a[0] / 2)) / HZ;
      const f = c.front(); if (f > mark + 0.3) { mark = f; markT = c.t; } else if (c.t - markT > 3) break; // stuck
    }
    const dist = Math.min(c.front(), LENGTH), T = Math.max(c.t, 1);
    const gain = dist + (c.finish ? (seconds > 30 ? 60 - c.finish : Math.max(0, seconds - c.finish)) * 1.5 : 0);
    // Style marks: stay on your feet, stay level, do not thrash.
    const style = 1 - k.feet * c.fell / T - k.level * Math.min(1, 1.6 * lean / T) - k.calm * Math.min(1, c.work / T) + (k.hop || 0) * Math.min(1, 2 * c.flown / T);
    const score = gain * (gain > 0 ? style : 2 - style) + (strict ? 3 : 0.4) * (c.t - c.fell) / seconds;
    return { score, dist, time: c.finish, t: c.t, fell: c.fell };
  }
  const genomeSize = rig => 1 + rig.joints.length * INPUTS;
  return { Creature, attempt, COACH, RACE_TIME, genomeSize, heightAt, TRACKS, LENGTH, SCALE, HZ, INPUTS, BACK, AHEAD, DX, ground, sin, cos, clamp };
}
const Sim = defineSim();
if (typeof module !== 'undefined') module.exports = { defineSim, Sim };
