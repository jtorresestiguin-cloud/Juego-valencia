// Locales abiertos: cada tienda, bar o restaurante real de OSM se coloca en la fachada más cercana que da
// a la calle, con el escaparate iluminado (interior dibujado según el tipo de local) y su rótulo con el nombre.
import * as THREE from '../lib/three.js';
import { Rejilla, caja, dentro, esRealista } from './util.js';
import { GRUPOS, grupoDe, hash } from './catalogo.js';

const CW = 256, CH = 40, AT = 2048; // celdas de rótulo en atlas de 2048 × 2048
const IW = 384, IH = 320;           // celdas de escaparate (pared del fondo del interior)

// Tiendas genéricas para llenar las calles (nombres inventados, sin marcas reales) y su frecuencia.
const PESOS = { bar: 9, cafeteria: 8, moda: 9, restaurante: 7, horno: 6, recuerdos: 6, ultramarinos: 6, belleza: 5, hogar: 5,
  tienda: 4, heladeria: 3, dulceria: 3, joyeria: 3, libreria: 3, kiosco: 3, pizzeria: 2, asiatico: 2, rapida: 2 };
// Nombres combinados (prefijo del tipo + nombre, apellido o lugar), para que no se repitan tanto.
const APELLIDOS = ['Ferrer', 'Puig', 'Soler', 'Martí', 'Roig', 'Llopis', 'Peris', 'Navarro', 'Climent', 'Boix', 'Gimeno', 'Sanchis', 'Vidal', 'Pons', 'Beltran', 'Ribes'];
const NOMS = ['Amparo', 'Vicent', 'Pepa', 'Toni', 'Rosa', 'Lola', 'Quique', 'Neus', 'Carmen', 'Xelo', 'Paco', 'Maria', 'Empar', 'Joan', 'Fina', 'Ximo'];
const LLOCS = ['del Carme', 'la Seu', 'del Mercat', 'Tossal', 'la Reina', 'Velluters', 'Sant Bult', 'la Xerea', 'el Pilar', 'Túria', 'del Micalet', 'Sant Nicolau'];
const PREFIJOS = {
  bar: [['Bar', NOMS], ['Bar', LLOCS], ['Taberna', LLOCS], ['Bodega', APELLIDOS], ['Cerveseria', LLOCS]],
  cafeteria: [['Cafè', LLOCS], ['Cafeteria', NOMS], ['Cafè', APELLIDOS]],
  moda: [['Moda', NOMS], ['Boutique', NOMS], ['Sabateria', APELLIDOS], ['Complements', NOMS]],
  restaurante: [['Casa', NOMS], ['Restaurant', LLOCS], ['Arrossaria', LLOCS]],
  horno: [['Forn', APELLIDOS], ['Forn', LLOCS], ['Forn de Pa', NOMS]],
  recuerdos: [['Records', LLOCS], ['Regals', NOMS], ['Souvenirs', LLOCS]],
  ultramarinos: [['Ultramarins', APELLIDOS], ['Queviures', NOMS], ['Supermercat', LLOCS], ['Fruites', NOMS]],
  belleza: [['Perruqueria', NOMS], ['Perfumeria', LLOCS], ['Òptica', APELLIDOS], ['Barberia', NOMS]],
  hogar: [['Ferreteria', APELLIDOS], ['Ceràmica', APELLIDOS], ['Floristeria', NOMS], ['Antiguitats', APELLIDOS]],
  tienda: [['Basar', LLOCS], ['Electrodomèstics', APELLIDOS]],
  heladeria: [['Orxateria', LLOCS], ['Gelats', NOMS]],
  dulceria: [['Pastisseria', NOMS], ['Xocolateria', APELLIDOS]],
  joyeria: [['Joieria', APELLIDOS], ['Rellotgeria', APELLIDOS]],
  libreria: [['Llibreria', APELLIDOS], ['Papereria', NOMS]],
  kiosco: [['Estanc', LLOCS], ['Loteria', NOMS]],
  pizzeria: [['Pizzeria', NOMS]], asiatico: [['Wok', LLOCS]], rapida: [['Kebab', LLOCS], ['Burger', LLOCS]],
};
// Cada tipo usa a lo sumo 24 nombres distintos (los rótulos se comparten por nombre y caben en pocas texturas).
const cacheN = {};
function nombresDe(grupo) {
  if (cacheN[grupo]) return cacheN[grupo];
  const out = [...(NOMBRES[grupo] || [])], P = PREFIJOS[grupo] || [];
  let k = hash(grupo);
  for (let intento = 0; P.length && out.length < 24 && intento < 400; intento++) { const [pre, lista] = P[k % P.length]; const n = `${pre} ${lista[(k >>> 4) % lista.length]}`; if (!out.includes(n)) out.push(n); k = Math.imul(k ^ (k >>> 13), 2654435761) >>> 0; }
  return (cacheN[grupo] = out);
}
const NOMBRES = {
  bar: ['Bar el Racó', 'Bar la Plaça', 'Taberna del Carme', 'Bar Torre', 'Bodega Vella', 'Bar Mercat', 'Cerveseria la Seu', 'Bar Nou'],
  cafeteria: ['Cafè Central', 'Cafeteria Tossal', 'Cafè de la Reina', 'Cafè Bou', 'Cafeteria Llum', 'Cafè del Micalet'],
  moda: ['Moda Clara', 'Boutique Alba', 'Sabateria Martí', 'Complements Neus', 'Roba i Estil', 'Moda Sedeta', 'Calçats Vicent'],
  restaurante: ['Casa Amparo', 'Arrossaria la Barca', 'Casa Vicenta', 'La Barraqueta', 'Restaurant l\'Albufera', 'Casa Pepica Nova'],
  horno: ['Forn de Pa', 'Forn Sant Joan', 'Forn la Seu', 'Forn del Carme', 'Forn Roig'],
  recuerdos: ['Records de València', 'Souvenirs la Seu', 'Regals Túria', 'Ventalls i Records', 'Ceràmica i Regals'],
  ultramarinos: ['Ultramarins Garcia', 'Queviures la Bona', 'Supermercat del Barri', 'Fruites Lola', 'Vins i Licors'],
  belleza: ['Perruqueria Encarna', 'Perfumeria Azahar', 'Òptica Llum', 'Estètica Rosa', 'Barberia Tomàs'],
  hogar: ['Ferreteria Puig', 'Ceràmica Manises', 'Floristeria Gessamí', 'Antiguitats Roig', 'Teixits Ferrer'],
  tienda: ['Basar Oriental', 'Electrodomèstics Pons', 'Telefonia Mòbil', 'Tot a 1 Euro'],
  heladeria: ['Orxateria del Carme', 'Gelats Fallera', 'Orxateria la Valenciana'],
  dulceria: ['Pastisseria Rosa', 'Xocolateria Mar', 'Dolços Lluna'],
  joyeria: ['Joieria Ferrer', 'Rellotgeria Soler', 'Joies Martínez'],
  libreria: ['Llibreria Ausiàs', 'Papereria Llum', 'Llibres Vells'],
  kiosco: ['Estanc núm. 12', 'Quiosc la Reina', 'Loteria la Sort'],
  pizzeria: ['Pizzeria Nàpols', 'Pizza al Tall'], asiatico: ['Sushi Sakura', 'Wok Oriental'], rapida: ['Kebab del Carme', 'Burger Tossal'],
};

export function crearLocales(zona, poligonos, puestos = [], excluirPunto = () => false, bajos = []) {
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
  // ---- Relleno: en cada hueco de planta baja que da a una calle, una tienda abierta genérica ----
  if (bajos.length && zona.calles) {
    const rejC = new Rejilla(20);
    for (const c of zona.calles) for (let i = 0; i < c.p.length - 1; i++) rejC.meter([c.p[i], c.p[i + 1]], caja([c.p[i], c.p[i + 1]]));
    const distCalle = (x, z) => {
      let m = 1e9;
      for (const [[ax, az], [bx, bz]] of rejC.cerca(x, z, 10)) {
        const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1;
        const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L2));
        m = Math.min(m, Math.hypot(x - ax - dx * t, z - az - dz * t));
      }
      return m;
    };
    const bolsa = [];
    for (const [g, n] of Object.entries(PESOS)) for (let i = 0; i < n; i++) bolsa.push(g);
    const osm = new Rejilla(8);
    for (const l of lista) osm.meter([l.x, l.z], [l.x, l.z, l.x, l.z]);
    const cercaOSM = (x, z, w) => { for (const [cx, cz] of osm.cerca(x, z, 3)) if (Math.hypot(cx - x, cz - z) < 1.25 + w / 2 + 0.2) return true; return false; };
    for (const h of bajos) {
      if (h.r > 0.85 || h.y0 > 0.5 || h.w < 1.6) continue;              // algunos bajos siguen cerrados
      if (excluirPunto(h.x, h.z) || cercaOSM(h.x, h.z, h.w)) continue;
      if (enEdif(h.x + h.nx * 1.5, h.z + h.nz * 1.5)) continue;
      if (distCalle(h.x + h.nx * 1.5, h.z + h.nz * 1.5) > 9) continue;    // da a un patio, no a la calle
      const hp = hash(`${h.x.toFixed(1)},${h.z.toFixed(1)}`);
      const grupo = bolsa[hp % bolsa.length];
      const nombres = nombresDe(grupo);
      lista.push({ x: h.x, z: h.z, nx: h.nx, nz: h.nz, w: h.w, h: Math.min(h.h, 3.4), nombre: nombres[(hp >>> 8) % nombres.length], clase: 'generica', grupo });
    }
  }
  for (const p of puestos) puestos2.push(p);

  // ---- Texturas: atlas de escaparates (uno por tipo) y atlas de rótulos ----
  const tipos = Object.keys(GRUPOS);
  const cols = 8, filas = Math.ceil(tipos.length / cols);
  const lienzoI = document.createElement('canvas'); lienzoI.width = IW * cols; lienzoI.height = IH * filas;
  const ci = lienzoI.getContext('2d');
  const REAL = esRealista();
  tipos.forEach((t, i) => (REAL ? dibujarInteriorReal : dibujarInterior)(ci, (i % cols) * IW, Math.floor(i / cols) * IH, t));
  const texI = new THREE.CanvasTexture(lienzoI); texI.colorSpace = THREE.SRGBColorSpace; texI.anisotropy = 4;

  const todos = [...lista, ...puestos2];
  const porAtlas = (AT / CW) * (AT / CH | 0);
  const atlas = [];
  const porNombre = new Map(); let iR = 0;
  todos.forEach(l => {
    const clave = l.nombre + '|' + l.grupo;
    if (porNombre.has(clave)) { l._rot = porNombre.get(clave); return; }
    const i = iR++;
    const a = Math.floor(i / porAtlas), k = i % porAtlas;
    if (!atlas[a]) { const c = document.createElement('canvas'); c.width = AT; c.height = AT; atlas[a] = { c, x: c.getContext('2d'), pos: [], uv: [] }; }
    const col = k % (AT / CW), fila = Math.floor(k / (AT / CW));
    dibujarRotulo(atlas[a].x, col * CW, fila * CH, l.nombre, GRUPOS[l.grupo] || GRUPOS.tienda, REAL);
    l._rot = { a, u0: col * CW / AT, u1: (col + 1) * CW / AT, v1: 1 - fila * CH / AT, v0: 1 - (fila + 1) * CH / AT };
    porNombre.set(clave, l._rot);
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
  const celdaI = [], locI = [], mostrI = [], depI = [];
  const texVacia = new THREE.DataTexture(new Uint8Array(4), 1, 1); texVacia.needsUpdate = true;
  let depNodo = null; const volteo = THREE.TSL.uniform(0);
  const posI = [], uvI = [];
  for (const l of lista) {
    const i = tipos.indexOf(l.grupo), u0 = (i % cols) / cols, v1 = 1 - Math.floor(i / cols) / filas;
    // Variante especular según el nombre, para que dos locales iguales seguidos no se vean idénticos.
    const esp = hash(l.nombre) & 1;
    const w = l.w || 2.5, h = l.h || 2.84, yR = h + 0.34;
    const ce = quad(posI, uvI, l.x + l.nx * 0.06, h / 2, l.z + l.nz * 0.06, l.nx, l.nz, w, h,
      esp ? u0 + 1 / cols : u0, esp ? u0 : u0 + 1 / cols, v1 - 1 / filas, v1);
    for (let k = 0; k < 6; k++) celdaI.push(...ce);
    for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) locI.push(sx * w / 2, (sy + 1) * h / 2);
    const gc = new THREE.Color((GRUPOS[l.grupo] || GRUPOS.tienda).color), sinM = ['moda', 'libreria', 'hogar', 'bici', 'cajero'].includes(l.grupo);
    const mx = (esp ? 1 : -1) * 0.5;
    for (let k = 0; k < 6; k++) mostrI.push(sinM ? 1 : gc.r, sinM ? 1 : gc.g, sinM ? 1 : gc.b, mx);
    const hd = hash(l.nombre + l.x.toFixed(1));
    for (let k = 0; k < 6; k++) depI.push(!sinM && hd % 10 < 7 ? (hd >>> 4) % 4 : -1);
    if (REAL) {
      // jambas, dintel, montante central, umbral de piedra y caja del rótulo
      for (const sx of [-1, 1]) pieza(marcos, l, 0.09, h + 0.06, 0.12, sx * (w / 2 + 0.04), h / 2 + 0.03, 0.08);
      pieza(marcos, l, w + 0.17, 0.1, 0.12, 0, h + 0.06, 0.08);
      pieza(marcos, l, 0.05, h, 0.06, (esp ? -1 : 1) * w * 0.17, h / 2, 0.09);
      pieza(marcos, l, w, 0.06, 0.06, 0, 0.92, 0.09);
      pieza(marcos, l, w + 0.25, 0.08, 0.28, 0, 0.04, 0.12);
      pieza(cajasR, l, Math.min(w + 0.36, 2.86), 0.5, 0.12, 0, yR, 0.05);
    }
    const r = l._rot;
    quad(atlas[r.a].pos, atlas[r.a].uv, l.x + l.nx * 0.12, yR, l.z + l.nz * 0.12, l.nx, l.nz, Math.min(w + 0.3, 2.8), 0.44, r.u0, r.u1, r.v0, r.v1);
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
      // Interior en 3D simulado («interior mapping»): detrás del cristal hay una habitación de 4 m de fondo
      // (pared del fondo y laterales con estanterías, suelo de baldosa, techo con luces y un mostrador).
      // Para cada píxel se lanza el rayo de la vista dentro de esa caja: la perspectiva cambia al moverse.
      const T = THREE.TSL;
      const g6 = (arr, k) => { const out = []; for (let i = 0; i < arr.length; i += k) out.push(...arr.slice(i, i + k)); return out; };
      mI.geometry.setAttribute('celda', new THREE.Float32BufferAttribute(g6(celdaI.filter((_, i) => i % 6 < 4), 4), 4));
      mI.geometry.setAttribute('loc', new THREE.Float32BufferAttribute(locI, 2));
      mI.geometry.setAttribute('mostr', new THREE.Float32BufferAttribute(mostrI, 4));
      mI.geometry.setAttribute('dep', new THREE.Float32BufferAttribute(depI, 1));
      const C = T.attribute('celda', 'vec4'), Lc = T.attribute('loc', 'vec2'), Mo = T.attribute('mostr', 'vec4'), N = T.attribute('normal', 'vec3');
      const V = T.cameraPosition.sub(T.positionWorld);
      // rayo en coordenadas del local: x a la derecha, y arriba, z hacia dentro
      const sgn = x => T.mix(T.float(-1), T.float(1), T.step(0, x));
      const segura = x => sgn(x).mul(T.max(T.abs(x), 1e-4));
      const dx = segura(V.x.mul(N.z).sub(V.z.mul(N.x)).negate()), dy = segura(V.y.negate()), dz = T.max(V.x.mul(N.x).add(V.z.mul(N.z)), 1e-3);
      const W = 2.5 + 1.4, H = 3.6, D = 4.0;
      const x0 = Lc.x, y0 = Lc.y;
      const tx = sgn(dx).mul(W / 2).sub(x0).div(dx), ty = T.mix(T.float(0), T.float(H), T.step(0, dy)).sub(y0).div(dy), tz = T.float(D).div(dz);
      const tm = T.min(tx, T.min(ty, tz));
      const hx = x0.add(dx.mul(tm)), hy = y0.add(dy.mul(tm)), hz = dz.mul(tm);
      const esZ = T.step(tz, T.min(tx, ty)), esX = T.step(tx, T.min(ty, tz)).mul(T.float(1).sub(esZ));
      const esY = T.float(1).sub(esZ).sub(esX).max(0);
      const celdaUV = (u, v) => T.vec2(T.mix(C.x, C.y, u), T.mix(C.z, C.w, v));
      const fondoT = T.texture(texI, celdaUV(hx.add(W / 2).div(W), hy.div(H))).rgb;
      const ladoU = T.mix(hz.div(D), T.float(1).sub(hz.div(D)), T.step(0, dx)).mul(0.6).add(0.2);
      const ladoT = T.texture(texI, celdaUV(ladoU, hy.div(H))).rgb.mul(0.78);
      // suelo: baldosa hidráulica en damero; techo: blanco con paneles de luz
      const bx = T.floor(hx.div(0.4)), bz = T.floor(hz.div(0.4));
      const dam = T.fract(bx.add(bz).mul(0.5)).mul(2);
      const suelo = T.mix(T.vec3(0.5, 0.45, 0.4), T.vec3(0.72, 0.68, 0.62), dam).mul(T.float(1).sub(T.step(0.94, T.fract(hx.div(0.4))).add(T.step(0.94, T.fract(hz.div(0.4)))).min(1).mul(0.3)));
      const panel = T.step(T.abs(T.fract(hz.div(1.4)).sub(0.5)), 0.16).mul(T.step(T.abs(hx), 0.9));
      const techo = T.mix(T.vec3(0.78, 0.77, 0.74), T.vec3(1.35, 1.3, 1.2), panel);
      let col = T.mix(T.mix(ladoT, fondoT, esZ), T.mix(suelo, techo, T.step(0, dy)), esY);
      // luz: más oscuro al fondo y en las esquinas de cada superficie
      const eX = T.float(W / 2).sub(T.abs(hx)), eY = T.min(hy, T.float(H).sub(hy)), eZ = T.float(D).sub(hz);
      const esquina = esZ.mul(T.min(eX, eY)).add(esX.mul(T.min(eY, eZ))).add(esY.mul(T.min(eX, eZ)));
      col = col.mul(T.smoothstep(0, 0.5, esquina).mul(0.35).add(0.65)).mul(T.float(1).sub(hz.div(D).mul(0.3)));
      // mostrador (caja dentro de la habitación), si el local lo tiene
      const bmin = T.vec3(Mo.w.sub(1.3), 0, 2.2), bmax = T.vec3(Mo.w.add(0.5), 1.0, 2.8);
      const o = T.vec3(x0, y0, 0), d = T.vec3(dx, dy, dz);
      const t1 = bmin.sub(o).div(d), t2 = bmax.sub(o).div(d);
      const tn3 = T.min(t1, t2), tf3 = T.max(t1, t2);
      const tn = T.max(tn3.x, T.max(tn3.y, tn3.z)), tf = T.min(tf3.x, T.min(tf3.y, tf3.z));
      // dependiente detrás del mostrador: retrato de frente en un plano a 3,05 m (textura con transparencia)
      const Dp = T.attribute('dep', 'float');
      const tP = T.float(3.05).div(dz), cxP = Mo.w.sub(0.4);
      const uP = x0.add(dx.mul(tP)).sub(cxP).div(0.9).add(0.5), vP = y0.add(dy.mul(tP)).div(2.0);
      const dentroP = T.step(0, uP).mul(T.step(uP, 1)).mul(T.step(0, vP)).mul(T.step(vP, 1)).mul(T.step(0, Dp));
      const nodoDep = T.texture(texVacia, T.vec2(Dp.max(0).add(uP.clamp(0, 1)).div(4), T.mix(vP.clamp(0, 1), T.float(1).sub(vP.clamp(0, 1)), volteo)));
      depNodo = nodoDep;
      col = T.mix(col, nodoDep.rgb.mul(0.95), T.step(0.5, nodoDep.a).mul(dentroP));
      const golpe = T.step(tn, tf).mul(T.step(0, tn)).mul(T.step(tn, tm)).mul(T.step(0.5, T.abs(Mo.w).add(1))).mul(T.step(Mo.x.add(Mo.y).add(Mo.z), 2.99));
      const arriba = T.step(T.max(tn3.x, tn3.z), tn3.y);
      const colM = T.mix(T.vec3(Mo.x, Mo.y, Mo.z).mul(0.55), T.vec3(0.82, 0.8, 0.76), arriba);
      col = T.mix(col, colM, golpe);
      col = col.mul(0.85);
      // vidrio: reflejo del cielo, más fuerte cuanto más de lado
      const f = T.float(1).sub(dz.div(T.length(V))).pow(3);
      const cielo = T.mix(T.vec3(0.45, 0.5, 0.56), T.vec3(0.72, 0.77, 0.83), T.smoothstep(0.5, 2.8, y0));
      mI.material.colorNode = T.mix(col, cielo, f.mul(0.6).add(0.05));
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
  // Cuando el renderizador está listo, se fotografían los dependientes y se ponen tras los mostradores.
  const retratar = async (renderer, retratos) => { if (!depNodo) return; const r = await retratos(renderer); volteo.value = renderer.backend?.isWebGLBackend ? 1 : 0; depNodo.value = r.textura; };
  return { grupo, lista: todos, retratar };
}

// Rótulo: placa de color con borde oscuro y el nombre en blanco con trazo.
function dibujarRotulo(c, x, y, nombre, g, real = false) {
  c.save();
  if (real) {
    // Seis estilos de rótulo según el nombre: caja de luz del color del local, negro con letras doradas,
    // madera con letras crema, crema con letras verdes, blanco con letras de color y azul marino con plata.
    const est = hash(nombre) % 6;
    const [fondo1, fondo2, letra, fuente, peso] = [
      [mezclarHex(g.color, '#ffffff', 0.08), mezclarHex(g.color, '#000000', 0.25), '#fbf7ec', "Georgia, 'Times New Roman', serif", 600],
      ['#1d1c1a', '#0f0e0d', '#d9b25a', "'Palatino Linotype', Palatino, Georgia, serif", 700],
      ['#6e4a2c', '#4a301c', '#f1e4c8', "Georgia, serif", 700],
      ['#efe6cf', '#ddd1b4', '#28543a', "'Trebuchet MS', Verdana, sans-serif", 700],
      ['#fafaf7', '#e7e7e2', mezclarHex(g.color, '#000000', 0.15), "'Helvetica Neue', Arial, sans-serif", 800],
      ['#1e2a44', '#131b2e', '#dfe4ea', "Didot, 'Bodoni MT', Georgia, serif", 600],
    ][est];
    const fo = c.createLinearGradient(0, y, 0, y + CH);
    fo.addColorStop(0, fondo1); fo.addColorStop(1, fondo2);
    c.fillStyle = fo; c.fillRect(x, y, CW, CH);
    if (est === 1 || est === 5) { c.strokeStyle = letra; c.globalAlpha = 0.5; c.lineWidth = 1; c.strokeRect(x + 4, y + 4, CW - 8, CH - 8); c.globalAlpha = 1; }
    let t = nombre, f = 23;
    const mayus = est === 4 || est === 5; if (mayus) t = t.toUpperCase();
    c.font = `${peso} ${f}px ${fuente}`;
    while (c.measureText(t).width > CW - 24 && f > 11) { f--; c.font = `${peso} ${f}px ${fuente}`; }
    while (c.measureText(t).width > CW - 24 && t.length > 4) t = t.slice(0, -2) + '…';
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillStyle = 'rgba(0,0,0,0.25)'; c.fillText(t, x + CW / 2 + 1, y + CH / 2 + 2);
    c.fillStyle = letra; c.fillText(t, x + CW / 2, y + CH / 2 + 1);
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

// ---------- Pared del fondo realista de cada tipo de local (la usa el interior 3D simulado) ----------
// La celda mide 384 × 320 px y cubre 3,9 × 3,2 m: unos 98 px por metro; y = 0 es el techo.
function dibujarInteriorReal(c, x, y, tipo) {
  const g = GRUPOS[tipo] || GRUPOS.tienda;
  let s = 7 + (hash(tipo) % 100000); const r = () => (s = s * 16807 % 2147483647) / 2147483647;
  const M = 98, alto = m => IH - m * M;           // de metros sobre el suelo a píxeles
  c.save(); c.translate(x, y);
  const col = (h, sat = 0.55, l = 0.5) => `hsl(${h},${sat * 100}%,${l * 100}%)`;
  // Pared pintada (tono del local muy apagado) con degradado de luz desde el techo y rodapié.
  const pared = c.createLinearGradient(0, 0, 0, IH);
  pared.addColorStop(0, mezclarHex(g.fondo, '#efe9df', 0.45)); pared.addColorStop(1, mezclarHex(g.fondo, '#8a8278', 0.55));
  c.fillStyle = pared; c.fillRect(0, 0, IW, IH);
  c.fillStyle = '#3b3430'; c.fillRect(0, alto(0.1), IW, 0.1 * M);
  const producto = (px, py, w, h, color, forma = 'caja') => {   // py = base (px)
    const gr = c.createLinearGradient(px, 0, px + w, 0);
    gr.addColorStop(0, mezclarHex(color, '#ffffff', 0.25)); gr.addColorStop(0.35, color); gr.addColorStop(1, mezclarHex(color, '#000000', 0.45));
    c.fillStyle = gr;
    if (forma === 'botella') {
      c.fillRect(px, py - h * 0.62, w, h * 0.62); c.fillRect(px + w * 0.35, py - h, w * 0.3, h * 0.4);
      c.fillStyle = 'rgba(255,255,255,0.35)'; c.fillRect(px + w * 0.15, py - h * 0.55, w * 0.12, h * 0.45);
    } else if (forma === 'tarro') {
      c.beginPath(); c.roundRect(px, py - h, w, h, w * 0.25); c.fill(); c.fillStyle = '#d9d2c4'; c.fillRect(px, py - h, w, h * 0.18);
    } else if (forma === 'pan') {
      c.beginPath(); c.ellipse(px + w / 2, py - h / 2, w / 2, h / 2, 0, 0, Math.PI * 2); c.fill();
      c.strokeStyle = 'rgba(255,230,180,0.5)'; c.lineWidth = 1.5; for (let k = 1; k < 4; k++) { c.beginPath(); c.moveTo(px + w * k / 4 - 3, py - h * 0.8); c.lineTo(px + w * k / 4 + 3, py - h * 0.2); c.stroke(); }
    } else c.fillRect(px, py - h, w, h);
    // etiqueta: banda clara con una franja de color y un «logo», y un brillo en el canto izquierdo
    if (forma !== 'pan' && w > 7) {
      const ly = forma === 'botella' ? py - h * 0.45 : forma === 'tarro' ? py - h * 0.62 : py - h * 0.7;
      const lh = forma === 'caja' ? h * 0.38 : h * 0.26;
      c.fillStyle = r() < 0.5 ? 'rgba(245,240,228,0.9)' : mezclarHex(color, '#ffffff', 0.55); c.fillRect(px + 1, ly, w - 2, lh);
      c.fillStyle = mezclarHex(color, '#000000', 0.3); c.fillRect(px + 1, ly + lh * 0.65, w - 2, Math.max(1, lh * 0.18));
      c.fillStyle = vivosE[Math.floor(r() * vivosE.length)]; c.beginPath(); c.arc(px + w / 2, ly + lh * 0.35, Math.min(w, lh) * 0.18, 0, 7); c.fill();
      c.fillStyle = 'rgba(255,255,255,0.22)'; c.fillRect(px + 1, py - h + 1, Math.max(1, w * 0.12), h - 2);
    }
    c.fillStyle = 'rgba(0,0,0,0.22)'; c.fillRect(px + w, py - h * 0.9, 2, h * 0.9);
  };
  const vivosE = ['#c0392b', '#2f6f9f', '#f2b53a', '#3c8a55', '#1f1f22'];
  const balda = (yy, x0 = 8, x1 = IW - 8, madera = '#7a5536') => {
    c.fillStyle = 'rgba(0,0,0,0.25)'; c.fillRect(x0, yy, x1 - x0, 6);
    c.fillStyle = madera; c.fillRect(x0, yy - 1, x1 - x0, 6); c.fillStyle = 'rgba(255,255,255,0.18)'; c.fillRect(x0, yy - 1, x1 - x0, 1.5);
    // etiquetas de precio en el canto de la balda
    for (let px = x0 + 10 + r() * 20; px < x1 - 14; px += 34 + r() * 26) { c.fillStyle = r() < 0.2 ? '#f6d23a' : '#f4f2ea'; c.fillRect(px, yy, 11, 5); c.fillStyle = '#333'; c.fillRect(px + 2, yy + 2, 7, 1); }
  };
  const estanteria = (formas, tonos, alturas = [0.45, 0.95, 1.45, 1.95, 2.45], hMax = 34, densidad = 0.9) => {
    c.fillStyle = mezclarHex('#5a3f2a', g.fondo, 0.2); c.fillRect(4, alto(2.75), 6, 2.75 * M); c.fillRect(IW - 10, alto(2.75), 6, 2.75 * M);
    for (const a of alturas) {
      const yy = alto(a);
      let px = 14;
      while (px < IW - 24) {
        const w = 9 + r() * 16, h = 12 + r() * (hMax - 12);
        if (r() < densidad) producto(px, yy, w, h, tonos[Math.floor(r() * tonos.length)], formas[Math.floor(r() * formas.length)]);
        px += w + 2 + r() * 4;
      }
      balda(yy);
    }
  };
  const vivos = ['#b23a2f', '#d9a23a', '#2f6f9f', '#3c8a55', '#e8e2d0', '#7a3d7a', '#c96a2a', '#204060'];
  const barra = () => {
    // espejo con botellas en dos baldas de cristal, mueble bajo de madera y pizarra con el menú
    c.fillStyle = '#5c4636'; c.fillRect(0, alto(1.05), IW, 1.05 * M - 0.1 * M);
    c.fillStyle = 'rgba(255,255,255,0.07)'; for (let k = 0; k < 6; k++) c.fillRect(k * IW / 6 + 4, alto(0.95), IW / 6 - 8, 0.75 * M);
    const esp = c.createLinearGradient(0, alto(2.5), 0, alto(1.25)); esp.addColorStop(0, '#9aa3a8'); esp.addColorStop(1, '#5e666b');
    c.fillStyle = esp; c.fillRect(40, alto(2.5), IW - 80, 1.25 * M);
    for (const a of [1.35, 1.85]) { let px = 46; while (px < IW - 56) { const w = 8 + r() * 5; producto(px, alto(a), w, 24 + r() * 12, ['#2f5a2f', '#6a3a1a', '#c8c2a8', '#7a1a1a', '#d9b44a'][Math.floor(r() * 5)], 'botella'); px += w + 3; } c.fillStyle = 'rgba(220,235,240,0.6)'; c.fillRect(40, alto(a), IW - 80, 3); }
    c.fillStyle = '#26302b'; c.fillRect(IW - 34, alto(2.4), 30, 0.9 * M); c.fillStyle = '#e8e8e0'; for (let k = 0; k < 6; k++) c.fillRect(IW - 30, alto(2.3) + k * 12, 14 + r() * 8, 2);
  };
  switch (tipo) {
    case 'bar': case 'cafeteria': case 'restaurante': case 'pizzeria': case 'asiatico': case 'rapida': {
      if (tipo === 'restaurante' || tipo === 'pizzeria') { // zócalo de azulejo y cuadros
        for (let i = 0; i < IW / 18; i++) for (let j = 0; j < 7; j++) { c.fillStyle = (i + j) % 2 ? '#e9e4d8' : mezclarHex(g.color, '#ffffff', 0.35); c.fillRect(i * 18, alto(1.3) + j * 18, 17, 17); }
        for (const px of [40, 160, 280]) { c.fillStyle = '#4a3322'; c.fillRect(px, alto(2.55), 64, 48); c.fillStyle = col(30 + r() * 180, 0.3, 0.55); c.fillRect(px + 5, alto(2.55) + 5, 54, 38); }
        c.fillStyle = '#6b4a33'; for (const px of [60, 250]) { c.fillRect(px, alto(0.75), 80, 6); c.fillRect(px + 6, alto(0.75), 5, 0.65 * M); c.fillRect(px + 69, alto(0.75), 5, 0.65 * M); }
      } else barra();
      if (tipo === 'cafeteria') { c.fillStyle = '#b9bcc0'; c.fillRect(150, alto(1.45), 80, 40); c.fillStyle = '#222'; c.fillRect(160, alto(1.3), 60, 8); }
      break;
    }
    case 'horno': case 'dulceria':
      c.fillStyle = '#6b4a2e'; c.fillRect(0, alto(2.7), IW, 6);
      for (const a of [1.25, 1.75, 2.25]) { let px = 12; while (px < IW - 40) { const w = 30 + r() * 24; producto(px, alto(a) - 1, w, 16 + r() * 10, tipo === 'horno' ? ['#c98a3c', '#b4702a', '#d9a35a'][Math.floor(r() * 3)] : ['#7a3f22', '#e8c9a0', '#c94a5a', '#f1e3c8'][Math.floor(r() * 4)], tipo === 'horno' ? 'pan' : 'caja'); px += w + 4; } balda(alto(a)); }
      c.fillStyle = 'rgba(200,225,235,0.35)'; c.fillRect(0, alto(1.0), IW, 0.55 * M); c.fillStyle = '#e8e2d6'; c.fillRect(0, alto(0.45), IW, 0.35 * M);
      break;
    case 'moda': {
      c.fillStyle = '#c8c2b8'; c.fillRect(0, alto(2.3), IW, 3);
      let px = 10; while (px < IW - 20) { const w = 16 + r() * 8, h = 0.8 * M + r() * 0.5 * M; const tono = col(r() * 360, 0.25 + r() * 0.35, 0.25 + r() * 0.45);
        c.strokeStyle = '#555'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(px + w / 2, alto(2.3)); c.lineTo(px + 2, alto(2.2)); c.lineTo(px + w - 2, alto(2.2)); c.closePath(); c.stroke();
        const gr = c.createLinearGradient(px, 0, px + w, 0); gr.addColorStop(0, tono); gr.addColorStop(1, 'rgba(0,0,0,0.45)'); c.fillStyle = gr; c.beginPath(); c.roundRect(px, alto(2.2), w, h, 4); c.fill();
        px += w * 0.62; }
      balda(alto(0.6)); for (let k = 0; k < 9; k++) producto(16 + k * 40, alto(0.6) - 1, 30, 14, col(r() * 360, 0.3, 0.4));
      break;
    }
    case 'libreria': case 'kiosco':
      estanteria(['caja'], ['#7a2a22', '#22406a', '#2f5a3a', '#c9a24a', '#e6dccb', '#4a2a4a', '#1f1f22', '#a85a2a'], [0.45, 0.85, 1.25, 1.65, 2.05, 2.45], 30, 1);
      break;
    case 'joyeria':
      c.fillStyle = '#2a201c'; c.fillRect(0, 0, IW, IH);
      for (const px of [24, 140, 256]) { const v = c.createLinearGradient(0, alto(2.2), 0, alto(1.1)); v.addColorStop(0, '#fff6d8'); v.addColorStop(1, '#6a5a4a'); c.fillStyle = v; c.fillRect(px, alto(2.2), 100, 1.1 * M);
        for (let k = 0; k < 8; k++) { c.fillStyle = k % 2 ? '#e8c860' : '#dfe6ee'; c.beginPath(); c.arc(px + 14 + (k % 4) * 24, alto(1.9) + Math.floor(k / 4) * 40, 4, 0, 7); c.fill(); } }
      c.fillStyle = '#3a2e28'; c.fillRect(0, alto(0.95), IW, 0.85 * M);
      break;
    case 'belleza':
      for (const px of [30, 150, 270]) { c.fillStyle = '#cfd6da'; c.beginPath(); c.roundRect(px, alto(2.2), 84, 0.95 * M, 10); c.fill(); c.fillStyle = '#fff8e8'; for (let k = 0; k < 5; k++) { c.beginPath(); c.arc(px - 4, alto(2.15) + k * 18, 4, 0, 7); c.fill(); c.beginPath(); c.arc(px + 88, alto(2.15) + k * 18, 4, 0, 7); c.fill(); } }
      c.fillStyle = '#e2dcd2'; c.fillRect(0, alto(1.1), IW, 0.15 * M);
      for (let k = 0; k < 18; k++) producto(10 + k * 20, alto(1.1), 9, 14 + r() * 12, vivos[k % vivos.length], 'botella');
      break;
    case 'ultramarinos': case 'm_fruta':
      estanteria(['caja', 'tarro', 'botella', 'caja'], vivos, [0.45, 0.95, 1.45, 1.95, 2.45], 34, 0.95);
      break;
    case 'heladeria':
      for (let i = 0; i < IW / 20; i++) for (let j = 0; j < 9; j++) { c.fillStyle = (i + j) % 2 ? '#d8e4ea' : '#2e86c1'; c.fillRect(i * 20, alto(2.9) + j * 20, 19, 19); }
      c.fillStyle = '#6a4a3a'; c.fillRect(0, alto(1.05), IW, 0.95 * M);
      for (let k = 0; k < 6; k++) { c.fillStyle = ['#f3e6c4', '#f0b9c4', '#6a3e2a', '#c8e6b0', '#f6f0d8', '#e8a030'][k]; c.fillRect(20 + k * 58, alto(1.05), 50, 22); }
      c.fillStyle = 'rgba(210,235,245,0.5)'; c.fillRect(0, alto(1.15), IW, 0.45 * M);
      break;
    case 'recuerdos': case 'hogar': case 'tienda':
      estanteria(tipo === 'hogar' ? ['tarro', 'caja'] : ['caja', 'tarro'], tipo === 'recuerdos' ? ['#d43a2a', '#f2c23a', '#2a6ab0', '#f6f0e0', '#e86a2a', '#3a9a5a'] : vivos, [0.45, 0.95, 1.45, 1.95, 2.45], 30, 0.85);
      if (tipo === 'recuerdos') for (let k = 0; k < 5; k++) { const px = 30 + k * 70; c.fillStyle = ['#c2185b', '#f2c23a', '#2a6ab0', '#e86a2a', '#3a9a5a'][k]; c.beginPath(); c.moveTo(px, alto(2.75)); c.arc(px, alto(2.75), 26, Math.PI * 0.15, Math.PI * 0.85); c.fill(); }
      break;
    case 'bici':
      c.strokeStyle = '#222'; c.lineWidth = 4;
      for (const px of [70, 190, 310]) { for (const dx of [-30, 30]) { c.beginPath(); c.arc(px + dx, alto(0.4), 30, 0, 7); c.stroke(); } c.strokeStyle = col(r() * 360, 0.6, 0.4); c.beginPath(); c.moveTo(px - 30, alto(0.4)); c.lineTo(px, alto(0.85)); c.lineTo(px + 30, alto(0.4)); c.stroke(); c.strokeStyle = '#222'; }
      break;
    case 'cajero':
      c.fillStyle = '#9aa8b8'; c.fillRect(140, alto(1.9), 110, 1.8 * M); c.fillStyle = '#2b3a4a'; c.fillRect(156, alto(1.75), 78, 50);
      c.fillStyle = '#7ee0a0'; c.font = '800 22px system-ui'; c.textAlign = 'center'; c.fillText('€', 195, alto(1.75) + 32);
      break;
    default:
      estanteria(['caja', 'tarro'], vivos);
  }
  // un poco de luz cálida arriba y penumbra en los lados
  const v = c.createRadialGradient(IW / 2, IH * 0.3, 30, IW / 2, IH * 0.5, IW * 0.75);
  v.addColorStop(0, 'rgba(255,236,200,0.12)'); v.addColorStop(1, 'rgba(25,18,10,0.35)');
  c.fillStyle = v; c.fillRect(0, 0, IW, IH);
  c.restore();
}
