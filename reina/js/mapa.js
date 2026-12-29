// Minimapa (gira con la mirada) y mapa grande de Ciutat Vella con las calles reales de OSM,
// los monumentos y los locales. En el mapa grande, tocar un sitio lleva allí andando… de golpe.
import { GRUPOS } from './catalogo.js';

const $ = id => document.getElementById(id);
const E = 1.6; // píxeles por metro del mapa base

export const LUGARES = [
  ['Plaça de la Reina', 5, -30], ['Micalet', 15.7, -102.5], ['Catedral', 60, -135], ['Puerta de los Apóstoles', 50, -172],
  ['Plaça de la Mare de Déu', 42, -215], ['Basílica', 78, -203], ['Santa Caterina', -42.7, 50.3], ['Plaça Redona', -68, 91],
  ['Llotja de la Seda', -227, 2], ['Mercat Central', -280, 102], ['Torres de Serrans', -19, -538],
];

export class Mapa {
  constructor(zona, jugador, locales, teleportar) {
    this.j = jugador; this.teleportar = teleportar;
    const o = zona.orto; this.o = o;
    const W = Math.round((o.x1 - o.x0) * E), H = Math.round((o.z1 - o.z0) * E);
    const base = document.createElement('canvas'); base.width = W; base.height = H;
    const c = base.getContext('2d');
    const px = ([x, z]) => [(x - o.x0) * E, (z - o.z0) * E];
    const poli = (p) => { c.beginPath(); p.forEach((q, i) => { const [a, b] = px(q); i ? c.lineTo(a, b) : c.moveTo(a, b); }); c.closePath(); };
    c.fillStyle = '#ece3cb'; c.fillRect(0, 0, W, H);
    for (const s of zona.superficies) { c.fillStyle = s.tipo === 'cesped' ? '#a6d67f' : s.tipo === 'agua' ? '#7cc4f0' : s.tipo === 'calzada' ? '#c2c4ca' : '#f7f0de'; poli(s.p); c.fill(); }
    c.lineCap = c.lineJoin = 'round';
    for (const pase of ['calzada', 'peatonal']) for (const k of zona.calles) {
      if (k.tipo !== pase) continue;
      c.strokeStyle = pase === 'calzada' ? '#b9bcc4' : '#fbf6e8'; c.lineWidth = Math.max(2, (k.ancho || 4) * E);
      c.beginPath(); k.p.forEach((q, i) => { const [a, b] = px(q); i ? c.lineTo(a, b) : c.moveTo(a, b); }); c.stroke();
    }
    c.fillStyle = '#d9b48a'; c.strokeStyle = '#8a6a48'; c.lineWidth = 1;
    for (const b of zona.edificios) { poli(b.p); c.fill(); c.stroke(); }
    c.fillStyle = '#e0703a';
    for (const b of zona.edificios) if (b.historico || /Catedral|Llotja|Mercat|Serrans|Basílica|Micalet|Santa Caterina/i.test(b.nombre || '')) { poli(b.p); c.fill(); c.stroke(); }
    for (const l of locales) { const [a, b] = px([l.x, l.z]); c.fillStyle = (GRUPOS[l.grupo] || GRUPOS.tienda).color; c.beginPath(); c.arc(a, b, 2.4, 0, Math.PI * 2); c.fill(); }
    // Nombres de calles (los más largos, una vez cada uno).
    c.font = '600 11px system-ui, sans-serif'; c.fillStyle = '#5a4a3a'; c.textAlign = 'center'; c.textBaseline = 'middle';
    const vistos = new Set();
    for (const k of [...zona.calles].sort((a, b) => b.p.length - a.p.length)) {
      if (!k.nombre || vistos.has(k.nombre) || k.p.length < 2) continue; vistos.add(k.nombre);
      const i = Math.floor((k.p.length - 1) / 2), [a, b] = px(k.p[i]), [d, e] = px(k.p[i + 1]);
      let ang = Math.atan2(e - b, d - a); if (ang > Math.PI / 2) ang -= Math.PI; if (ang < -Math.PI / 2) ang += Math.PI;
      c.save(); c.translate((a + d) / 2, (b + e) / 2); c.rotate(ang); c.fillText(k.nombre.replace(/^(Carrer|Plaça|Calle|Avinguda) (de la |de l'|del |de |dels |d')?/, ''), 0, 0); c.restore();
    }
    this.base = base; this.W = W; this.H = H;

    this.mini = $('minimapa'); this.cm = this.mini.getContext('2d');
    this.grande = $('mapa-lienzo'); this.cg = this.grande.getContext('2d');
    this.mini.addEventListener('click', e => { e.stopPropagation(); this.alternar(); });
    $('b-mapa').addEventListener('click', e => { e.stopPropagation(); this.alternar(); });
    $('mapa-grande').addEventListener('click', e => {
      e.stopPropagation();
      if (e.target !== this.grande) { this.alternar(false); return; }
      const r = this.grande.getBoundingClientRect(), s = this._esc;
      const x = (e.clientX - r.left - this._ox) / s / E + o.x0, z = (e.clientY - r.top - this._oy) / s / E + o.z0;
      if (x > o.x0 && x < o.x1 && z > o.z0 && z < o.z1) { this.teleportar(x, z); this.alternar(false); }
    });
    addEventListener('keydown', e => { if (e.code === 'KeyM') this.alternar(); else if (e.code === 'Escape' && this.abierto) this.alternar(false); });
    this.abierto = false; this._t = 1;
  }

  alternar(si = !this.abierto) {
    this.abierto = si; $('mapa-grande').hidden = !si; this.j.pausa = si;
    if (si) { document.exitPointerLock?.(); this.dibujarGrande(); }
  }

  dibujarGrande() {
    const cv = this.grande, r = cv.parentElement.getBoundingClientRect();
    cv.width = r.width * devicePixelRatio; cv.height = (r.height - 30) * devicePixelRatio;
    cv.style.width = r.width + 'px'; cv.style.height = (r.height - 30) + 'px';
    const s = Math.min(cv.width / this.W, cv.height / this.H);
    const c = this.cg, ox = (cv.width - this.W * s) / 2, oy = (cv.height - this.H * s) / 2;
    this._esc = s / devicePixelRatio; this._ox = ox / devicePixelRatio; this._oy = oy / devicePixelRatio;
    c.fillStyle = '#cfe6f5'; c.fillRect(0, 0, cv.width, cv.height);
    c.drawImage(this.base, ox, oy, this.W * s, this.H * s);
    const P = (x, z) => [ox + (x - this.o.x0) * E * s, oy + (z - this.o.z0) * E * s];
    c.font = `800 ${13 * devicePixelRatio}px system-ui, sans-serif`; c.textAlign = 'center';
    for (const [n, x, z] of LUGARES) {
      const [a, b] = P(x, z);
      c.fillStyle = '#c0392b'; c.beginPath(); c.arc(a, b, 5 * devicePixelRatio, 0, Math.PI * 2); c.fill();
      c.lineWidth = 4 * devicePixelRatio; c.strokeStyle = '#fff'; c.strokeText(n, a, b - 9 * devicePixelRatio);
      c.fillStyle = '#1c1b22'; c.fillText(n, a, b - 9 * devicePixelRatio);
    }
    for (const m of this.puntos?.() || []) { const [a, b] = P(m.x, m.z); this.marca(c, a, b, m, devicePixelRatio * 1.3); }
    const [a, b] = P(this.j.pos.x, this.j.pos.z);
    this.flecha(c, a, b, -this.j.yaw, 11 * devicePixelRatio);
  }

  marca(c, x, y, m, k) {
    c.save(); c.translate(x, y); c.scale(k, k);
    c.fillStyle = m.color; c.strokeStyle = '#1c1b22'; c.lineWidth = 2.5;
    c.beginPath(); c.arc(0, 0, 7, 0, Math.PI * 2); c.fill(); c.stroke();
    if (m.texto) { c.fillStyle = '#1c1b22'; c.font = '900 11px system-ui'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(m.texto, 0, 0.5); }
    c.restore();
  }

  flecha(c, x, y, rot, t) {
    c.save(); c.translate(x, y); c.rotate(rot);
    c.fillStyle = '#ff3b30'; c.strokeStyle = '#fff'; c.lineWidth = t * 0.25;
    c.beginPath(); c.moveTo(0, -t); c.lineTo(t * 0.7, t * 0.7); c.lineTo(0, t * 0.3); c.lineTo(-t * 0.7, t * 0.7); c.closePath(); c.fill(); c.stroke();
    c.restore();
  }

  actualizar(dt) {
    this._t += dt; if (this._t < 0.08) return; this._t = 0;
    const c = this.cm, w = this.mini.width, h = this.mini.height, p = this.j.pos;
    c.save();
    c.clearRect(0, 0, w, h);
    c.beginPath(); c.arc(w / 2, h / 2, w / 2 - 2, 0, Math.PI * 2); c.clip();
    c.fillStyle = '#ece3cb'; c.fillRect(0, 0, w, h);
    c.translate(w / 2, h / 2);
    const zoom = this.j.modo === 'dron' ? 0.45 : 1.15;
    c.rotate(this.j.yaw); c.scale(zoom, zoom);
    c.drawImage(this.base, -(p.x - this.o.x0) * E, -(p.z - this.o.z0) * E);
    // Marcas de misión (si quedan fuera del círculo, se pegan al borde para indicar la dirección).
    const R = (w / 2 - 12) / zoom;
    for (const m of this.puntos?.() || []) {
      let dx = (m.x - p.x) * E, dz = (m.z - p.z) * E; const d = Math.hypot(dx, dz);
      if (d > R) { dx *= R / d; dz *= R / d; }
      this.marca(c, dx, dz, m, 1 / zoom);
    }
    // Norte.
    c.restore();
    c.save(); c.translate(w / 2, h / 2); c.rotate(this.j.yaw);
    c.font = '900 13px system-ui'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillStyle = '#fff'; c.strokeStyle = '#1c1b22'; c.lineWidth = 3; c.strokeText('N', 0, -h / 2 + 12); c.fillText('N', 0, -h / 2 + 12);
    c.restore();
    this.flecha(c, w / 2, h / 2, 0, 9);
    c.lineWidth = 4; c.strokeStyle = '#1c1b22'; c.beginPath(); c.arc(w / 2, h / 2, w / 2 - 2, 0, Math.PI * 2); c.stroke();
  }
}
