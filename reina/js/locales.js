// Locales abiertos: cada tienda, bar o restaurante real de OSM se coloca en la fachada más cercana que da
// a la calle, con el escaparate iluminado (interior dibujado según el tipo de local) y su rótulo con el nombre.
import * as THREE from '../lib/three.js';
import { Rejilla, caja, dentro, esRealista } from './util.js';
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
  const REAL = esRealista();
  tipos.forEach((t, i) => dibujarInterior(ci, (i % cols) * IW, Math.floor(i / cols) * IH, t, REAL));
  const texI = new THREE.CanvasTexture(lienzoI); texI.colorSpace = THREE.SRGBColorSpace; texI.anisotropy = 4;

  const todos = [...lista, ...puestos2];
  const porAtlas = (AT / CW) * (AT / CH | 0);
  const atlas = [];
  todos.forEach((l, i) => {
    const a = Math.floor(i / porAtlas), k = i % porAtlas;
    if (!atlas[a]) { const c = document.createElement('canvas'); c.width = AT; c.height = AT; atlas[a] = { c, x: c.getContext('2d'), pos: [], uv: [] }; }
    const col = k % (AT / CW), fila = Math.floor(k / (AT / CW));
    dibujarRotulo(atlas[a].x, col * CW, fila * CH, l.nombre, GRUPOS[l.grupo] || GRUPOS.tienda, REAL);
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
    return [u0, u1, v0, v1, w, h];
  };
  // Realista: carpintería, umbral y caja del rótulo en geometría (una sola malla para todos).
  const marcos = [], cajasR = [];
  const pieza = (lista, l, w, h, d, sx, y, sz) => {
    const b = new THREE.BoxGeometry(w, h, d);
    b.translate(sx, y, sz); b.rotateY(Math.atan2(l.nx, l.nz)); b.translate(l.x, 0, l.z); lista.push(b);
  };
  const celdaI = [];
  const posI = [], uvI = [];
  for (const l of lista) {
    const i = tipos.indexOf(l.grupo), u0 = (i % cols) / cols, v1 = 1 - Math.floor(i / cols) / filas;
    // Variante especular según el nombre, para que dos locales iguales seguidos no se vean idénticos.
    const esp = hash(l.nombre) & 1;
    const ce = quad(posI, uvI, l.x + l.nx * 0.06, 1.42, l.z + l.nz * 0.06, l.nx, l.nz, 2.5, 2.84,
      esp ? u0 + 1 / cols : u0, esp ? u0 : u0 + 1 / cols, v1 - 1 / filas, v1);
    for (let k = 0; k < 6; k++) celdaI.push(...ce);
    if (REAL) {
      // jambas, dintel, montante central, umbral de piedra y caja del rótulo
      for (const sx of [-1.29, 1.29]) pieza(marcos, l, 0.09, 2.9, 0.12, sx, 1.45, 0.08);
      pieza(marcos, l, 2.67, 0.1, 0.12, 0, 2.9, 0.08);
      pieza(marcos, l, 0.05, 2.84, 0.06, 0.42, 1.42, 0.09);
      pieza(marcos, l, 2.5, 0.06, 0.06, 0, 0.92, 0.09);
      pieza(marcos, l, 2.75, 0.08, 0.28, 0, 0.04, 0.12);
      pieza(cajasR, l, 2.86, 0.5, 0.12, 0, 3.18, 0.05);
    }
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
  if (posI.length) {
    const mI = malla(posI, uvI, texI);
    if (REAL) {
      // Interior con fondo: la imagen está 70 cm detrás del cristal (paralaje), con sombra en los bordes
      // y el reflejo del cielo en el vidrio, más fuerte cuanto más de lado se mira.
      const T = THREE.TSL;
      mI.geometry.setAttribute('celda', new THREE.Float32BufferAttribute(celdaI.filter((_, i) => i % 6 < 4), 4));
      const esc = []; for (let i = 0; i < celdaI.length; i += 6) esc.push(celdaI[i + 4], celdaI[i + 5]);
      mI.geometry.setAttribute('medida', new THREE.Float32BufferAttribute(esc, 2));
      const C = T.attribute('celda', 'vec4'), Md = T.attribute('medida', 'vec2'), N = T.attribute('normal', 'vec3');
      const V = T.cameraPosition.sub(T.positionWorld);
      const vn = T.max(V.x.mul(N.x).add(V.z.mul(N.z)), 0.05);
      const vt = V.x.mul(N.z).sub(V.z.mul(N.x)).div(vn), vy = V.y.div(vn);
      const fondo = 0.7;
      const uvB = T.uv().add(T.vec2(vt.mul(-fondo).mul(C.y.sub(C.x)).div(Md.x), vy.mul(-fondo).mul(C.w.sub(C.z)).div(Md.y)));
      const uMin = T.min(C.x, C.y), uMax = T.max(C.x, C.y);
      const du = T.min(uvB.x.sub(uMin), uMax.sub(uvB.x)).div(uMax.sub(uMin)), dv = T.min(uvB.y.sub(C.z), C.w.sub(uvB.y)).div(C.w.sub(C.z));
      const dentroB = T.step(0, du).mul(T.step(0, dv));
      const ao = T.smoothstep(0, 0.12, T.min(du, dv)).mul(0.45).add(0.55);
      const interior = T.texture(texI, uvB).rgb.pow(1.5).mul(ao).mul(0.62);
      const canto = T.vec3(0.11, 0.105, 0.1).mul(T.mix(T.float(0.6), T.float(1.2), T.step(dv, 0)));
      const vista = T.mix(canto, interior, dentroB);
      const f = T.float(1).sub(vn.div(T.length(V))).pow(3);
      const cielo = T.mix(T.vec3(0.5, 0.56, 0.62), T.vec3(0.75, 0.8, 0.86), T.smoothstep(0.3, 0.7, T.uv().y.sub(C.z).div(C.w.sub(C.z))));
      mI.material.colorNode = T.mix(vista, cielo, f.mul(0.55).add(0.06));
      mI.material.map = null;
    }
    grupo.add(mI);
  }
  if (REAL && marcos.length) {
    const unir = (lista, mat) => { const g = mezclar(lista); const m = new THREE.Mesh(g, mat); m.castShadow = m.receiveShadow = true; grupo.add(m); };
    unir(marcos, new THREE.MeshStandardNodeMaterial({ color: '#2a2b2e', roughness: 0.4, metalness: 0.7 }));
    unir(cajasR, new THREE.MeshStandardNodeMaterial({ color: '#1f2022', roughness: 0.5, metalness: 0.4 }));
  }
  for (const a of atlas) {
    const t = new THREE.CanvasTexture(a.c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    if (a.pos.length) grupo.add(malla(a.pos, a.uv, t));
    a.c = null;
  }
  console.log(`[Reina] ${lista.length} locales abiertos en fachada y ${puestos2.length} puestos del Mercat`);
  return { grupo, lista: todos };
}

// Rótulo: placa de color con borde oscuro y el nombre en blanco con trazo.
function dibujarRotulo(c, x, y, nombre, g, real = false) {
  c.save();
  if (real) {
    // Caja de luz: fondo del color del local algo apagado, con un degradado suave, y letras finas sin trazo.
    const fo = c.createLinearGradient(0, y, 0, y + CH);
    fo.addColorStop(0, mezclarHex(g.color, '#ffffff', 0.08)); fo.addColorStop(1, mezclarHex(g.color, '#000000', 0.25));
    c.fillStyle = fo; c.fillRect(x, y, CW, CH);
    let t = nombre, f = 22;
    c.font = `600 ${f}px Georgia, 'Times New Roman', serif`;
    while (c.measureText(t).width > CW - 24 && f > 12) { f--; c.font = `600 ${f}px Georgia, 'Times New Roman', serif`; }
    while (c.measureText(t).width > CW - 24 && t.length > 4) t = t.slice(0, -2) + '…';
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillStyle = 'rgba(0,0,0,0.25)'; c.fillText(t, x + CW / 2 + 1, y + CH / 2 + 2);
    c.fillStyle = '#fbf7ec'; c.fillText(t, x + CW / 2, y + CH / 2 + 1);
    c.restore(); return;
  }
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
function mezclarHex(a, b, t) { const A = new THREE.Color(a), B = new THREE.Color(b); return '#' + A.lerp(B, t).getHexString(); }
function mezclar(lista) {
  // une geometrías no indexadas (cajas convertidas) en una sola
  const gs = lista.map(g => g.index ? g.toNonIndexed() : g);
  let n = 0; for (const g of gs) n += g.attributes.position.count;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3); let o = 0;
  for (const g of gs) { pos.set(g.attributes.position.array, o * 3); nor.set(g.attributes.normal.array, o * 3); o += g.attributes.position.count; }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.computeBoundingSphere(); return g;
}
function dibujarInterior(c, x, y, tipo, real = false) {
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
        if (!real) { c.strokeStyle = 'rgba(30,25,40,0.6)'; c.lineWidth = 1.5; c.strokeRect(xx, yy + 30 - h, w, h); }
        else { c.fillStyle = 'rgba(0,0,0,0.18)'; c.fillRect(xx + w * 0.7, yy + 30 - h, w * 0.3, h); }
      }
    }
    // Mostrador.
    c.fillStyle = g.color; c.fillRect(30, IH * 0.62, IW - 60, IH * 0.2);
    c.fillStyle = 'rgba(255,255,255,0.35)'; c.fillRect(30, IH * 0.62, IW - 60, 8);
    c.fillStyle = '#2b2b38'; c.fillRect(IW / 2 - 20, IH * 0.58, 40, IH * 0.04);
  }
  if (real) {
    // Sombra de profundidad: el fondo más oscuro arriba y en los lados, luz cálida en el centro.
    const v = c.createRadialGradient(IW / 2, IH * 0.45, 20, IW / 2, IH * 0.5, IW * 0.85);
    v.addColorStop(0, 'rgba(255,230,180,0.10)'); v.addColorStop(1, 'rgba(20,14,8,0.55)');
    c.fillStyle = v; c.fillRect(0, 0, IW, IH);
    c.restore(); return;
  }
  // Puerta abierta de cristal y marco oscuro de dibujo.
  c.fillStyle = 'rgba(255,255,255,0.22)'; c.beginPath(); c.moveTo(IW * 0.1, 0); c.lineTo(IW * 0.32, 0); c.lineTo(IW * 0.06, IH * 0.5); c.lineTo(0, IH * 0.5); c.fill();
  c.strokeStyle = '#1c1b22'; c.lineWidth = 12; c.strokeRect(6, 6, IW - 12, IH - 6);
  c.lineWidth = 5; c.beginPath(); c.moveTo(IW / 2, 6); c.lineTo(IW / 2, IH * 0.55); c.stroke();
  c.restore();
}
