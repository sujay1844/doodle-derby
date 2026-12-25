// All sound is synthesised here; there are no audio files.
const Sound = (() => {
  let ac = null, out = null, tap = null, on = true, noiseBuf = null, band = null;
  try { on = localStorage.getItem('doodle-derby-sound') !== 'off'; } catch {}
  function wake() {
    if (!ac) { const C = window.AudioContext || window.webkitAudioContext; if (!C) return false; ac = new C(); out = ac.createGain(); const lim = ac.createDynamicsCompressor(); out.connect(lim); lim.connect(ac.destination); tap = lim; out.gain.value = on ? 0.5 : 0; noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    if (ac.state === 'suspended') ac.resume().catch(() => {}); return true;
  }
  addEventListener('pointerdown', wake, { capture: true }); addEventListener('keydown', wake, { capture: true });
  const ready = () => ac && on && ac.state === 'running';
  function env(g, t, a, peak, d) { g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); }
  function tone(f0, f1, d, { type = 'sine', v = 0.3, at = 0, a = 0.005 } = {}) { if (!ready()) return; const t = ac.currentTime + at, o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + d); env(g, t, a, v, d); o.connect(g); g.connect(out); o.start(t); o.stop(t + a + d + .05); }
  function hiss(f, q, d, { v = 0.3, at = 0, a = 0.004, type = 'bandpass', to = f } = {}) { if (!ready()) return; const t = ac.currentTime + at, s = ac.createBufferSource(), b = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = noiseBuf; s.loop = true; b.type = type; b.frequency.setValueAtTime(f, t); b.frequency.linearRampToValueAtTime(to, t + d); b.Q.value = q; env(g, t, a, v, d); s.connect(b); b.connect(g); g.connect(out); s.start(t, Math.random() * .8); s.stop(t + a + d + .05); }
  let lastStep = 0;
  const api = {
    get on() { return on; }, wake,
    toggle() { on = !on; try { localStorage.setItem('doodle-derby-sound', on ? 'on' : 'off'); } catch {} if (wake()) out.gain.setTargetAtTime(on ? 0.5 : 0, ac.currentTime, 0.02); return on; },
    // A footfall: heavier creatures thud lower.
    step(force, mass, v = 1) { if (!ready() || ac.currentTime - lastStep < 0.045) return; lastStep = ac.currentTime; const k = Math.min(1, force / 5) * v, f = 190 / Math.pow(Math.max(mass, .1), .35); tone(f * 1.5, f * .6, .09, { v: .34 * k }); hiss(900, .8, .05, { v: .13 * k }); },
    pop(k = 0) { tone(320 + k * 60, 640 + k * 90, .08, { v: .16, type: 'triangle' }); },
    tick() { tone(900, 700, .03, { v: .07, type: 'square' }); },
    bone(k) { tone(420 * Math.pow(1.0595, [0, 4, 7, 12, 16, 19, 24][k % 7]), 380, .16, { v: .16, type: 'triangle' }); hiss(2600, 4, .03, { v: .1 }); },
    whoosh() { hiss(500, 1.2, .35, { v: .22, a: .12, to: 2200 }); },
    drop() { tone(700, 130, .42, { v: .13, type: 'triangle' }); },
    boing() { tone(150, 420, .16, { v: .22, type: 'triangle' }); tone(300, 180, .18, { v: .14, at: .1, type: 'triangle' }); },
    beep(go) { tone(go ? 880 : 440, go ? 880 : 440, go ? .5 : .16, { v: .22, type: 'square' }); if (go) hiss(1500, .5, .28, { v: .5 }); },
    cheer(k = 1) { for (let i = 0; i < 5; i++) hiss(700 + i * 260, 1.6, 1.1 + k * .8, { v: .1 * k, a: .15 + i * .05, at: i * .04 }); for (let i = 0; i < 6 * k; i++) tone(500 + Math.random() * 500, 700 + Math.random() * 500, .25, { v: .025, at: Math.random() * .8, type: 'sawtooth', a: .05 }); },
    aww() { hiss(600, 2, 1, { v: .12, a: .2, to: 260 }); },
    win(place) { const n = place === 1 ? [523, 659, 784, 1047, 784, 1047] : place < 4 ? [523, 659, 784] : [392, 370, 349, 330]; n.forEach((f, i) => { for (const d of [1, 1.005]) tone(f * d, f * d, place < 4 ? .2 : .32, { v: .11, at: i * (place < 4 ? .13 : .26), type: 'sawtooth', a: .02 }); }); },
    // A small brass band for races.
    band(play) {
      clearInterval(band); band = null; if (!play) return; let k = 0, next = 0; const bass = [98, 73, 98, 73, 131, 98, 147, 73], tune = [392, 0, 494, 587, 0, 494, 392, 0, 440, 0, 523, 659, 0, 523, 440, 0, 523, 494, 440, 392, 523, 0, 659, 0, 587, 494, 440, 370, 392, 0, 392, 0];
      band = setInterval(() => { if (!ready()) { next = 0; return; } if (!next || next < ac.currentTime) next = ac.currentTime + .05; while (next < ac.currentTime + .25) { const at = next - ac.currentTime; if (k % 2 === 0) tone(bass[(k >> 2) % 8] * (k % 4 ? 1.5 : 1), bass[(k >> 2) % 8] * (k % 4 ? 1.5 : 1), .13, { v: .15, at, type: 'triangle' }); else hiss(5000, 1, .03, { v: .045, at }); if (k % 4 === 2) hiss(1800, .7, .07, { v: .08, at }); const f = tune[k % 32]; if (f) tone(f, f, .11, { v: .045, at, type: 'square', a: .01 }); next += .15; k++; } }, 90);
    },
    stream() { if (!wake()) return null; const d = ac.createMediaStreamDestination(), up = ac.createGain(), lim = ac.createDynamicsCompressor(); up.gain.value = 5; lim.threshold.value = -10; lim.ratio.value = 20; tap.connect(up); up.connect(lim); lim.connect(d); return { track: d.stream.getAudioTracks()[0], stop() { try { tap.disconnect(up); } catch {} } }; },
  };
  return api;
})();
