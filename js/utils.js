'use strict';
// ---------- Utilidades generales ----------
const TAU = Math.PI * 2;
// Estilo visual: 'toon' (aventura de dibujos, por defecto) o 'real' (?estilo=realista)
const STYLE = /estilo=real/.test(location.search) ? 'real' : 'toon';
function rand(a, b) { return a + Math.random() * (b - a); }
function randi(a, b) { return Math.floor(a + Math.random() * (b - a + 1)); }
function pick(a) { return a[Math.floor(Math.random() * a.length)]; }
function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
function lerp(a, b, t) { return a + (b - a) * t; }
function smoothstep(a, b, x) { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }
function angDiff(a, b) { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; }
function dist2(ax, az, bx, bz) { const dx = ax - bx, dz = az - bz; return dx * dx + dz * dz; }

// Aleatorio con semilla (para que la ciudad sea siempre la misma)
function mulberry32(a) {
  return function () {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
let srandFn = mulberry32(2024);
function srand(a, b) { return a + srandFn() * (b - a); }
function spick(a) { return a[Math.floor(srandFn() * a.length)]; }

// Matriz de transformación rápida
const _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3();
function M(x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  const m = new THREE.Matrix4();
  _e.set(rx, ry, rz); _q.setFromEuler(_e);
  m.compose(_v1.set(x, y, z), _q, _v2.set(sx, sy, sz));
  return m;
}

// Une varias geometrías en una sola con colores por vértice (1 draw call)
function mergeColored(parts) {
  let total = 0; const prep = [];
  for (const p of parts) {
    const g = p.geo.index ? p.geo.toNonIndexed() : p.geo.clone();
    if (p.matrix) g.applyMatrix4(p.matrix);
    prep.push([g, new THREE.Color(p.color)]);
    total += g.attributes.position.count;
  }
  const pos = new Float32Array(total * 3), nor = new Float32Array(total * 3), col = new Float32Array(total * 3);
  let o = 0;
  for (const [g, c] of prep) {
    const n = g.attributes.position.count;
    pos.set(g.attributes.position.array, o * 3);
    nor.set(g.attributes.normal.array, o * 3);
    for (let i = 0; i < n; i++) { const k = (o + i) * 3; col[k] = c.r; col[k + 1] = c.g; col[k + 2] = c.b; }
    o += n; g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setAttribute('color', new THREE.BufferAttribute(col, 3));
  out.computeBoundingSphere();
  return out;
}
function P(geo, color, matrix) { return { geo, color, matrix }; }

// Texturas dibujadas en canvas
function canvasTex(w, h, draw, repeat) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
  t.anisotropy = 4;
  return t;
}

// Etiqueta flotante con texto
function makeLabel(text, bg = 'rgba(20,30,60,0.85)', fg = '#fff', scale = 1) {
  const font = 'bold 44px "Trebuchet MS", sans-serif';
  const c = document.createElement('canvas'); const ctx = c.getContext('2d');
  ctx.font = font; const w = Math.ceil(ctx.measureText(text).width) + 40;
  c.width = w; c.height = 72;
  ctx.font = font;
  ctx.fillStyle = bg;
  const r = 20; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(0, 0, w, 72, r) : ctx.rect(0, 0, w, 72); ctx.fill();
  ctx.fillStyle = fg; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(text, w / 2, 38);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthWrite: false, fog: false }));
  s.scale.set(w / 72 * 2.2 * scale, 2.2 * scale, 1);
  return s;
}

// Agrupa objetos repetidos en InstancedMesh
class Instancer {
  constructor() { this.map = new Map(); }
  add(geo, mat, matrix, color, cast = true, group = '') {
    const k = geo.uuid + '|' + mat.uuid + '|' + group;
    let e = this.map.get(k);
    if (!e) { e = { geo, mat, list: [], colors: [], cast }; this.map.set(k, e); }
    e.list.push(matrix); e.colors.push(color ? new THREE.Color(color) : null);
  }
  build(parent) {
    const out = [];
    for (const e of this.map.values()) {
      const im = new THREE.InstancedMesh(e.geo, e.mat, e.list.length);
      e.list.forEach((m, i) => { im.setMatrixAt(i, m); if (e.colors[i]) im.setColorAt(i, e.colors[i]); });
      im.castShadow = e.cast; im.receiveShadow = true;
      im.computeBoundingSphere();
      parent.add(im); out.push(im);
    }
    this.map.clear();
    return out;
  }
}

// ---------- Sonido sintetizado (WebAudio, sin archivos) ----------
const Sfx = {
  ctx: null, master: null, muted: false,
  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    try {
      this.ctx = new (window.AudioContext || window.webkitAudioContext)();
      this.master = this.ctx.createGain(); this.master.gain.value = 0.35; this.master.connect(this.ctx.destination);
      // motor
      this.engOsc = this.ctx.createOscillator(); this.engOsc.type = 'sawtooth'; this.engOsc.frequency.value = 50;
      const f = this.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 500;
      this.engGain = this.ctx.createGain(); this.engGain.gain.value = 0;
      this.engOsc.connect(f); f.connect(this.engGain); this.engGain.connect(this.master); this.engOsc.start();
      // sirena
      this.sirOsc = this.ctx.createOscillator(); this.sirOsc.type = 'square'; this.sirOsc.frequency.value = 700;
      const f2 = this.ctx.createBiquadFilter(); f2.type = 'lowpass'; f2.frequency.value = 1800;
      this.sirGain = this.ctx.createGain(); this.sirGain.gain.value = 0;
      this.sirOsc.connect(f2); f2.connect(this.sirGain); this.sirGain.connect(this.master); this.sirOsc.start();
      // olas del mar
      const len = this.ctx.sampleRate * 2, buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      this.noiseBuf = buf;
      const src = this.ctx.createBufferSource(); src.buffer = buf; src.loop = true;
      const f3 = this.ctx.createBiquadFilter(); f3.type = 'lowpass'; f3.frequency.value = 600;
      this.seaGain = this.ctx.createGain(); this.seaGain.gain.value = 0;
      src.connect(f3); f3.connect(this.seaGain); this.seaGain.connect(this.master); src.start();
      // rumor de ciudad (tráfico lejano)
      const src2 = this.ctx.createBufferSource(); src2.buffer = buf; src2.loop = true;
      const f4 = this.ctx.createBiquadFilter(); f4.type = 'bandpass'; f4.frequency.value = 180; f4.Q.value = 0.7;
      this.cityGain = this.ctx.createGain(); this.cityGain.gain.value = 0.05;
      src2.connect(f4); f4.connect(this.cityGain); this.cityGain.connect(this.master); src2.start(0, 0.7);
    } catch (e) { this.ctx = null; }
  },
  toggleMute() { this.muted = !this.muted; if (this.master) this.master.gain.value = this.muted ? 0 : 0.35; return this.muted; },
  tone(freq, dur, type = 'sine', vol = 0.3, slide = 0, delay = 0) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq + slide), t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(this.master); o.start(t); o.stop(t + dur + 0.05);
  },
  noise(dur, vol, freq = 800, delay = 0) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + delay;
    const s = this.ctx.createBufferSource(); s.buffer = this.noiseBuf;
    const f = this.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = freq;
    const g = this.ctx.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(f); f.connect(g); g.connect(this.master); s.start(t, Math.random()); s.stop(t + dur + 0.05);
  },
  coin() { this.tone(988, 0.08, 'square', 0.12); this.tone(1319, 0.2, 'square', 0.12, 0, 0.07); },
  cash() { [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.18, 'triangle', 0.18, 0, i * 0.08)); },
  fail() { [392, 330, 262].forEach((f, i) => this.tone(f, 0.25, 'sawtooth', 0.12, 0, i * 0.15)); },
  horn() { this.tone(392, 0.4, 'sawtooth', 0.12); this.tone(494, 0.4, 'sawtooth', 0.09); },
  thud(v = 0.4) { this.noise(0.25, v, 300); this.tone(80, 0.2, 'sine', v * 0.6, -40); },
  boom(v = 0.7) { this.noise(1.2, v, 900); this.tone(60, 0.8, 'sine', v, -30); },
  pop() { this.tone(rand(600, 1000), 0.35, 'triangle', 0.15, -500); this.noise(0.4, 0.25, 3000, 0.05); },
  door() { this.tone(180, 0.08, 'square', 0.15); this.noise(0.1, 0.2, 1200); },
  talk(pitch = 1) { for (let i = 0; i < 5; i++) this.tone(rand(220, 420) * pitch, 0.08, 'triangle', 0.1, rand(-80, 80), i * 0.085); },
  slurp() { this.tone(300, 0.4, 'sine', 0.15, 500); },
  setEngine(on, speed) {
    if (!this.ctx) return; const t = this.ctx.currentTime;
    this.engGain.gain.setTargetAtTime(on ? 0.07 : 0, t, 0.1);
    this.engOsc.frequency.setTargetAtTime(40 + Math.abs(speed) * 3.2, t, 0.08);
  },
  setSiren(on, time) {
    if (!this.ctx) return; const t = this.ctx.currentTime;
    this.sirGain.gain.setTargetAtTime(on ? 0.035 : 0, t, 0.2);
    this.sirOsc.frequency.setTargetAtTime(650 + 250 * Math.sin(time * 4), t, 0.05);
  },
  setCity(v) { if (this.ctx && this.cityGain) this.cityGain.gain.setTargetAtTime(v, this.ctx.currentTime, 1); },
  birds() { for (let i = 0; i < 3; i++) this.tone(rand(2200, 3400), 0.06, 'sine', 0.025, rand(-400, 600), i * 0.09); },
  setSea(v) { if (this.ctx) this.seaGain.gain.setTargetAtTime(v * 0.25, this.ctx.currentTime, 0.5); },
};
