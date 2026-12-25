// Creatures as short text codes: drawing, bones and brains packed into base64url.
const Codec = (() => {
  const INKS = 10, MAGIC = 0xD1;
  class Out {
    constructor() { this.b = []; }
    u(v) { v = Math.max(0, Math.round(v)); while (v > 127) { this.b.push(v & 127 | 128); v = Math.floor(v / 128); } this.b.push(v); }
    i(v) { v = Math.round(v); this.u(v < 0 ? -v * 2 - 1 : v * 2); }
    s(t) { const e = new TextEncoder().encode(t); this.u(e.length); for (const c of e) this.b.push(c); }
  }
  class In {
    constructor(b) { this.b = b; this.k = 0; }
    u(max = 1e6) { let v = 0, m = 1; for (;;) { if (this.k >= this.b.length || m > 1e12) throw Error('short'); const c = this.b[this.k++]; v += (c & 127) * m; if (c < 128) break; m *= 128; } if (v > max) throw Error('range'); return v; }
    i(max = 40000) { const v = this.u(max * 2 + 1); return v & 1 ? -(v + 1) / 2 : v / 2; }
    s(max) { const n = this.u(max); const t = new TextDecoder().decode(new Uint8Array(this.b.slice(this.k, this.k + n))); this.k += n; return t; }
  }
  const ID = ['dash', 'hills', 'hurdles', 'ice', 'moon'];
  function pack(c) {
    const o = new Out(); o.b.push(MAGIC, 1); o.s(c.name.slice(0, 24)); o.s((c.trainer || '').slice(0, 24));
    o.u(c.strokes.length); for (const s of c.strokes) { o.u(s.c); o.u(s.s); o.u(s.p.length / 2); let x = 0, y = 0; for (let i = 0; i < s.p.length; i += 2) { const X = Math.round(s.p[i]), Y = Math.round(s.p[i + 1]); o.i(X - x); o.i(Y - y); x = X; y = Y; } }
    o.u(c.eyes.length); for (const e of c.eyes) { o.u(e.x); o.u(e.y); o.u(e.r); }
    o.u(c.rig.bodies.length); for (const b of c.rig.bodies) { o.u(b.length); for (const q of b) q.forEach(v => o.i(v)); }
    o.u(c.rig.joints.length); for (const [a, b, x, y, lo, hi] of c.rig.joints) { o.u(a); o.u(b); o.i(x); o.i(y); o.i(lo * 100); o.i(hi * 100); }
    const keys = ID.filter(t => c.brains[t]); o.u(keys.length); for (const t of keys) { o.u(ID.indexOf(t)); o.u(c.brains[t].attempts || 0); for (const v of c.brains[t].g) o.i(v * 256); }
    let sum = 7; for (const v of o.b) sum = (sum * 31 + v) % 65521; o.b.push(sum & 255, sum >> 8); return o.b;
  }
  function unpack(b) {
    let sum = 7; for (let i = 0; i < b.length - 2; i++) sum = (sum * 31 + b[i]) % 65521;
    if (b[0] !== MAGIC || b[1] !== 1 || b[b.length - 2] !== (sum & 255) || b[b.length - 1] !== sum >> 8) throw Error('damaged');
    const r = new In(b); r.k = 2; const c = { name: r.s(120), trainer: r.s(120), strokes: [], eyes: [], brains: {} };
    for (let n = r.u(200); n--;) { const s = { c: r.u(INKS - 1), s: r.u(120), p: [] }; let x = 0, y = 0; for (let k = r.u(3000); k--;) { x += r.i(2000); y += r.i(2000); s.p.push(x, y); } c.strokes.push(s); }
    for (let n = r.u(40); n--;) c.eyes.push({ x: r.u(2000), y: r.u(2000), r: r.u(100) });
    const bodies = [], joints = []; for (let n = r.u(16); n--;) { const q = []; for (let k = r.u(60); k--;) { const z = [r.i(2000), r.i(2000), r.i(2000), r.i(2000), r.i(400)]; if (z[4] < 3) throw Error('range'); q.push(z); } if (!q.length) throw Error('range'); bodies.push(q); }
    for (let n = r.u(15); n--;) { const j = [r.u(15), r.u(15), r.i(2000), r.i(2000), r.i(300) / 100, r.i(300) / 100]; if (j[0] >= bodies.length || j[1] >= bodies.length || j[0] === j[1]) throw Error('range'); joints.push(j); }
    if (!joints.length || joints.length !== bodies.length - 1) throw Error('range'); c.rig = { bodies, joints };
    const size = Sim.genomeSize(c.rig); for (let n = r.u(5); n--;) { const t = ID[r.u(4)], attempts = r.u(1e9), g = new Float64Array(size); for (let i = 0; i < size; i++) g[i] = r.i(32000) / 256; c.brains[t] = { g, attempts }; }
    return c;
  }
  const encode = c => 'DD1' + btoa(String.fromCharCode(...pack(c))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  function decode(t) {
    const m = String(t).replace(/\s+/g, '').match(/DD1([\w-]+)/); if (!m) throw Error('none');
    return unpack([...atob(m[1].replace(/-/g, '+').replace(/_/g, '/'))].map(c => c.charCodeAt(0)));
  }
  // A creature card PNG carries its code in a text chunk, so the picture is the creature.
  const crcT = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xEDB88320 ^ n >>> 1 : n >>> 1; return n >>> 0; });
  const crc = b => { let c = ~0; for (const v of b) c = crcT[(c ^ v) & 255] ^ c >>> 8; return ~c >>> 0; };
  function stampPng(bytes, code) {
    const body = new TextEncoder().encode('tEXtdoodle-derby\0' + code), be = n => [n >>> 24, n >>> 16 & 255, n >>> 8 & 255, n & 255], end = bytes.length - 12;
    const out = new Uint8Array(bytes.length + body.length + 8); out.set(bytes.subarray(0, end)); out.set(be(body.length - 4), end); out.set(body, end + 4); out.set(be(crc(body)), end + 4 + body.length); out.set(bytes.subarray(end), end + 8 + body.length); return out;
  }
  const readPng = bytes => { const t = new TextDecoder('latin1').decode(bytes), k = t.indexOf('doodle-derby\0'); if (k < 0) throw Error('none'); return decode(t.slice(k + 13)); };
  return { encode, decode, stampPng, readPng, ID };
})();
if (typeof module !== 'undefined') module.exports = { Codec };
