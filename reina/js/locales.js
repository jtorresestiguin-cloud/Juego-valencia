// Locales abiertos: cada tienda, bar o restaurante real de OSM se coloca en la fachada más cercana que da
// a la calle, con el escaparate iluminado (interior dibujado según el tipo de local) y su rótulo con el nombre.
import * as THREE from '../lib/three.js';
import { Rejilla, caja, dentro } from './util.js';
import { GRUPOS, grupoDe, hash } from './catalogo.js';

const CW = 256, CH = 40, AT = 2048; // celdas de rótulo en atlas de 2048 × 2048
const IW = 256, IH = 288;           // celdas de escaparate

export function crearLocales(zona, poligonos, puestos = [], excluirPunto = () => false) {
  // Aristas de las fachadas visibles y rejilla de plantas para saber si delante hay calle.
  const rejA = new Rejilla(16), rejP = new Rejilla(20);
  for (const p of poligonos) {
    rejP.meter(p, caja(p));
    for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; rejA.meter({ a, b, p }, caja([a, b])); }
  }
  const enEdif = (x, z) => { for (const p of rejP.cerca(x, z, 0.5)) if (dentro(x, z, p)) return true; return false; };

  const lista = [], puestos2 = [];
  const colocados = new Rejilla(8);
  const libreDe = (x, z) => { for (const [cx, cz] of colocados.cerca(x, z, 3.2)) if (Math.hypot(cx - x, cz - z) < 3.1) return false; return true; };
  for (const l of zona.locales || []) {
    if (excluirPunto(l.x, l.z)) continue;
    let mejor = null;
    for (const s of rejA.cerca(l.x, l.z, 14)) {
      const [ax, az] = s.a, [bx, bz] = s.b, dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz);
      if (L < 3.4) continue;
      const m = 1.5 / L, t = Math.max(m, Math.min(1 - m, ((l.x - ax) * dx + (l.z - az) * dz) / (L * L)));
      const px = ax + dx * t, pz = az + dz * t, d = Math.hypot(l.x - px, l.z - pz);
      if (d > 14 || (mejor && d >= mejor.d)) continue;
      let nx = dz / L, nz = -dx / L;
      if (dentro(px + nx * 0.2, pz + nz * 0.2, s.p)) { nx = -nx; nz = -nz; }
      if (enEdif(px + nx * 2.2, pz + nz * 2.2)) continue; // da a un patio u otro edificio
      mejor = { d, px, pz, nx, nz, t, L, m, ux: dx / L, uz: dz / L };
    }
    if (!mejor) continue;
    let sitio = null;
    for (const desp of [0, 3.2, -3.2, 6.4, -6.4]) {
      const tt = mejor.t + desp / mejor.L;
      if (tt < mejor.m || tt > 1 - mejor.m) continue;
      const qx = mejor.px + mejor.ux * desp, qz = mejor.pz + mejor.uz * desp;
      if (libreDe(qx, qz)) { sitio = [qx, qz]; break; }
    }
    if (!sitio) continue;
    colocados.meter(sitio, [sitio[0], sitio[1], sitio[0], sitio[1]]);
    lista.push({ x: sitio[0], z: sitio[1], nx: mejor.nx, nz: mejor.nz, nombre: l.nombre, clase: l.clase, grupo: grupoDe(l.clase, l.cocina) });
  }
  for (const p of puestos) puestos2.push(p);

  // ---- Texturas: atlas de escaparates (uno por tipo) y atlas de rótulos ----
  const tipos = Object.keys(GRUPOS);
  const cols = 8, filas = Math.ceil(tipos.length / cols);
  const lienzoI = document.createElement('canvas'); lienzoI.width = IW * cols; lienzoI.height = IH * filas;
  const ci = lienzoI.getContext('2d');
  tipos.forEach((t, i) => dibujarInterior(ci, (i % cols) * IW, Math.floor(i / cols) * IH, t));
  const texI = new THREE.CanvasTexture(lienzoI); texI.colorSpace = THREE.SRGBColorSpace; texI.anisotropy = 4;

  const todos = [...lista, ...puestos2];
  const porAtlas = (AT / CW) * (AT / CH | 0);
  const atlas = [];
  todos.forEach((l, i) => {
    const a = Math.floor(i / porAtlas), k = i % porAtlas;
    if (!atlas[a]) { const c = document.createElement('canvas'); c.width = AT; c.height = AT; atlas[a] = { c, x: c.getContext('2d'), pos: [], uv: [] }; }
    const col = k % (AT / CW), fila = Math.floor(k / (AT / CW));
    dibujarRotulo(atlas[a].x, col * CW, fila * CH, l.nombre, GRUPOS[l.grupo] || GRUPOS.tienda);
    l._rot = { a, u0: col * CW / AT, u1: (col + 1) * CW / AT, v1: 1 - fila * CH / AT, v0: 1 - (fila + 1) * CH / AT };
  });

  const grupo = new THREE.Group(); grupo.name = 'locales';
  // Quad vertical centrado en (cx, cy, cz), mirando a (nx, nz).
  const quad = (pos, uv, cx, cy, cz, nx, nz, w, h, u0, u1, v0, v1) => {
    const rx = nz, rz = -nx; // derecha para quien mira el escaparate desde la calle
    const p = (sx, sy) => [cx + rx * sx * w / 2, cy + sy * h / 2, cz + rz * sx * w / 2];
    const A = p(-1, -1), B = p(1, -1), Cc = p(1, 1), D = p(-1, 1);
    pos.push(...A, ...B, ...Cc, ...A, ...Cc, ...D);
    uv.push(u0, v0, u1, v0, u1, v1, u0, v0, u1, v1, u0, v1);
  };
  const posI = [], uvI = [];
  for (const l of lista) {
    const i = tipos.indexOf(l.grupo), u0 = (i % cols) / cols, v1 = 1 - Math.floor(i / cols) / filas;
    // Variante especular según el nombre, para que dos locales iguales seguidos no se vean idénticos.
    const esp = hash(l.nombre) & 1;
    quad(posI, uvI, l.x + l.nx * 0.06, 1.42, l.z + l.nz * 0.06, l.nx, l.nz, 2.5, 2.84,
      esp ? u0 + 1 / cols : u0, esp ? u0 : u0 + 1 / cols, v1 - 1 / filas, v1);
    const r = l._rot;
    quad(atlas[r.a].pos, atlas[r.a].uv, l.x + l.nx * 0.12, 3.18, l.z + l.nz * 0.12, l.nx, l.nz, 2.8, 0.44, r.u0, r.u1, r.v0, r.v1);
    l.puerta = { x: l.x + l.nx * 0.7, z: l.z + l.nz * 0.7 };
  }
  for (const l of puestos2) {
    const c = l.cartel, nx = Math.sin(c.ang), nz = Math.cos(c.ang), r = l._rot;
    quad(atlas[r.a].pos, atlas[r.a].uv, c.x + nx * 0.03, c.y, c.z + nz * 0.03, nx, nz, c.w, c.h, r.u0, r.u1, r.v0, r.v1);
    l.puerta = { x: l.x, z: l.z };
  }
  const malla = (pos, uv, tex) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.computeVertexNormals();
    const mat = new THREE.MeshBasicNodeMaterial({ map: tex, side: THREE.FrontSide });
    mat.mrtNode = THREE.TSL.mrt({ pintable: THREE.TSL.float(0) }); // rótulos y escaparates legibles: sin gouache
    const m = new THREE.Mesh(g, mat);
    m.receiveShadow = false; m.castShadow = false;
    return m;
  };
  if (posI.length) grupo.add(malla(posI, uvI, texI));
  for (const a of atlas) {
    const t = new THREE.CanvasTexture(a.c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    if (a.pos.length) grupo.add(malla(a.pos, a.uv, t));
    a.c = null;
  }
  console.log(`[Reina] ${lista.length} locales abiertos en fachada y ${puestos2.length} puestos del Mercat`);
  return { grupo, lista: todos };
}

// Rótulo: placa de color con borde oscuro y el nombre en blanco con trazo.
function dibujarRotulo(c, x, y, nombre, g) {
  c.save();
  c.fillStyle = '#1c1b22'; c.fillRect(x, y, CW, CH);
  c.fillStyle = g.color; c.fillRect(x + 3, y + 3, CW - 6, CH - 6);
  let t = nombre, f = 24;
  c.font = `800 ${f}px system-ui, sans-serif`;
  while (c.measureText(t).width > CW - 18 && f > 13) { f--; c.font = `800 ${f}px system-ui, sans-serif`; }
  while (c.measureText(t).width > CW - 18 && t.length > 4) t = t.slice(0, -2) + '…';
  c.textAlign = 'center'; c.textBaseline = 'middle';
  c.lineWidth = 4; c.strokeStyle = 'rgba(20,18,30,0.85)'; c.lineJoin = 'round';
  c.strokeText(t, x + CW / 2, y + CH / 2 + 1);
  c.fillStyle = '#fffdf6'; c.fillText(t, x + CW / 2, y + CH / 2 + 1);
  c.restore();
}

// Escaparate abierto: interior cálido con estanterías, género del color del tipo de local y mostrador.
function dibujarInterior(c, x, y, tipo) {
  const g = GRUPOS[tipo];
  let s = 1 + (hash(tipo) % 1000); const r = () => (s = s * 16807 % 2147483647) / 2147483647;
  c.save(); c.translate(x, y);
  const fondo = c.createLinearGradient(0, 0, 0, IH);
  fondo.addColorStop(0, '#fff6d8'); fondo.addColorStop(1, g.fondo);
  c.fillStyle = fondo; c.fillRect(0, 0, IW, IH);
  // Suelo y lámparas.
  c.fillStyle = '#d9b98a'; c.fillRect(0, IH * 0.78, IW, IH * 0.22);
  for (const lx of [64, 192]) { c.fillStyle = '#fffbe6'; c.beginPath(); c.arc(lx, 26, 12, 0, Math.PI * 2); c.fill(); c.fillStyle = 'rgba(255,240,180,0.35)'; c.beginPath(); c.moveTo(lx - 12, 30); c.lineTo(lx - 46, 120); c.lineTo(lx + 46, 120); c.lineTo(lx + 12, 30); c.fill(); }
  const tonos = [g.color, '#f2b53a', '#e8402f', '#3aa36a', '#2f86c4', '#ffffff'];
  if (tipo === 'cajero') {
    c.fillStyle = '#9aa8b8'; c.fillRect(70, 60, 116, 170); c.fillStyle = '#2b3a4a'; c.fillRect(86, 80, 84, 56);
    c.fillStyle = '#7ee0a0'; c.font = '800 20px system-ui'; c.textAlign = 'center'; c.fillText('€', 128, 116);
    c.fillStyle = '#56606c'; c.fillRect(96, 160, 64, 10); c.fillRect(92, 190, 72, 22);
  } else {
    // Estanterías con género.
    for (let k = 0; k < 3; k++) {
      const yy = 62 + k * 46;
      c.fillStyle = '#8a5a32'; c.fillRect(14, yy + 30, IW - 28, 7);
      for (let i = 0; i < 9; i++) {
        c.fillStyle = tonos[Math.floor(r() * tonos.length)];
        const w = 14 + r() * 10, h = 14 + r() * 16, xx = 22 + i * 25;
        if (r() < 0.5) { c.beginPath(); c.arc(xx + w / 2, yy + 30 - h / 2, Math.min(w, h) / 2, 0, Math.PI * 2); c.fill(); }
        else c.fillRect(xx, yy + 30 - h, w, h);
        c.strokeStyle = 'rgba(30,25,40,0.6)'; c.lineWidth = 1.5; c.strokeRect(xx, yy + 30 - h, w, h);
      }
    }
    // Mostrador.
    c.fillStyle = g.color; c.fillRect(30, IH * 0.62, IW - 60, IH * 0.2);
    c.fillStyle = 'rgba(255,255,255,0.35)'; c.fillRect(30, IH * 0.62, IW - 60, 8);
    c.fillStyle = '#2b2b38'; c.fillRect(IW / 2 - 20, IH * 0.58, 40, IH * 0.04);
  }
  // Puerta abierta de cristal y marco oscuro de dibujo.
  c.fillStyle = 'rgba(255,255,255,0.22)'; c.beginPath(); c.moveTo(IW * 0.1, 0); c.lineTo(IW * 0.32, 0); c.lineTo(IW * 0.06, IH * 0.5); c.lineTo(0, IH * 0.5); c.fill();
  c.strokeStyle = '#1c1b22'; c.lineWidth = 12; c.strokeRect(6, 6, IW - 12, IH - 6);
  c.lineWidth = 5; c.beginPath(); c.moveTo(IW / 2, 6); c.lineTo(IW / 2, IH * 0.55); c.stroke();
  c.restore();
}
