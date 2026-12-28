// Monumentos modelados a medida, en estilo de dibujo pero fieles a los reales para que se reconozcan.
// Posición, planta y altura salen de OpenStreetMap; los detalles, de la arquitectura real:
//   · Micalet: torre gótica octogonal de 50,85 m (4 cuerpos, campanario con 8 ventanales y campanas,
//     terraza con pináculos) y su remate con espadaña hasta ~59 m.
//   · Puerta de los Hierros (1703): fachada barroca cóncava de tres cuerpos con columnas salomónicas,
//     hornacinas, frontón curvo y la verja de hierro que le da nombre.
//   · Cimborrio: linterna gótica octogonal sobre el crucero (21–36 m) con dos órdenes de ventanales y pináculos.
//   · Campanario de Santa Caterina: torre barroca hexagonal con cupulín.
import * as THREE from '../lib/three.js';
import { toon, centro, mezclarGeometrias } from './util.js';

const C = {
  piedra: '#e8b96c', piedraSombra: '#d29e52', piedraClara: '#f6dca0', hueco: '#26294a',
  bronce: '#c98b2e', hierro: '#1d1d24', teja: '#c9602f', azul: '#2f6db3', blanco: '#f7f1e3', estatua: '#efe4cc',
};

// IDs de OSM sustituidos por los modelos (para que no se dibujen dos veces).
export const SUSTITUIDOS = new Set([625039852, 385173835, 1287107058, 1287107065, 386225954, 165580724]);

const mats = {};
function mat(nombre) { return mats[nombre] ||= toon(C[nombre], { side: THREE.DoubleSide }); }

// Coloca una geometría local (x a lo ancho de la cara, y arriba, z hacia fuera) en una cara orientada.
function enCara(g, cx, cz, ang, y, fuera = 0) {
  g.rotateY(ang);
  g.translate(cx + Math.sin(ang) * fuera, y, cz + Math.cos(ang) * fuera);
  return g;
}

// Prisma regular de n lados (radio al vértice r) entre y0 e y1.
function prisma(n, r, y0, y1, rot = 0, tapa = true) {
  const g = new THREE.CylinderGeometry(r, r, y1 - y0, n, 1, !tapa);
  g.rotateY(rot);
  g.translate(0, (y0 + y1) / 2, 0);
  return g;
}

// Arco apuntado gótico (anchura w, altura de jamba h): forma plana.
function formaOjival(w, h) {
  const s = new THREE.Shape();
  s.moveTo(-w / 2, 0); s.lineTo(-w / 2, h);
  s.absarc(w / 2, h, w, Math.PI, Math.PI * 2 / 3, true);
  s.absarc(-w / 2, h, w, Math.PI / 3, 0, true);
  s.lineTo(w / 2, 0); s.lineTo(-w / 2, 0);
  return s;
}
// Arco de medio punto.
function formaMedioPunto(w, h) {
  const s = new THREE.Shape();
  s.moveTo(-w / 2, 0); s.lineTo(-w / 2, h); s.absarc(0, h, w / 2, Math.PI, 0, true); s.lineTo(w / 2, 0); s.lineTo(-w / 2, 0);
  return s;
}
function plano(forma, seg = 12) { return new THREE.ShapeGeometry(forma, seg); }
// Marco: la misma forma ampliada, un poco más atrás que el hueco.
function ventanal(tipo, w, h, marco = 0.35) {
  const f = tipo === 'ojival' ? formaOjival : formaMedioPunto;
  const hueco = plano(f(w, h)); hueco.translate(0, 0, 0.06);
  const borde = plano(f(w + marco * 2, h + marco * 0.6)); borde.translate(0, -marco * 0.6, 0.03);
  return { hueco, borde };
}

function campana(escala = 1) {
  const pts = [[0, 0.95], [0.18, 0.92], [0.28, 0.8], [0.33, 0.45], [0.42, 0.15], [0.52, 0.02], [0.5, 0]].map(([x, y]) => new THREE.Vector2(x * escala, y * escala));
  const g = new THREE.LatheGeometry(pts, 14);
  return g;
}

function pinaculo(alto, base) {
  const fuste = new THREE.BoxGeometry(base, alto * 0.55, base); fuste.translate(0, alto * 0.275, 0);
  const aguja = new THREE.ConeGeometry(base * 0.75, alto * 0.45, 4); aguja.rotateY(Math.PI / 4); aguja.translate(0, alto * 0.55 + alto * 0.225, 0);
  const bola = new THREE.IcosahedronGeometry(base * 0.28, 1); bola.translate(0, alto + base * 0.2, 0);
  return mezclarGeometrias([fuste, aguja, bola].map(x => x.toNonIndexed()));
}

class Montaje {
  constructor() { this.partes = {}; }
  add(color, g) { (this.partes[color] ||= []).push(g.index ? g.toNonIndexed() : g); }
  grupo(nombre) {
    const gr = new THREE.Group(); gr.name = nombre;
    for (const [c, lista] of Object.entries(this.partes)) {
      for (const g of lista) { if (!g.attributes.normal) g.computeVertexNormals(); for (const k of Object.keys(g.attributes)) if (!['position', 'normal'].includes(k)) g.deleteAttribute(k); }
      const geo = mezclarGeometrias(lista);
      const m = new THREE.Mesh(geo, mat(c)); m.castShadow = m.receiveShadow = true; gr.add(m);
    }
    return gr;
  }
}

// ---------------- Micalet ----------------
function micalet(cx, cz, r, rot) {
  const M = new Montaje();
  const H = 50.85, n = 8, ap = r * Math.cos(Math.PI / n), cara = 2 * r * Math.sin(Math.PI / n);
  const T = (g) => { g.translate(cx, 0, cz); return g; };
  M.add('piedra', T(prisma(n, r, 0, H, rot)));
  // Contrafuertes en las aristas (líneas verticales muy marcadas).
  for (let k = 0; k < n; k++) {
    const a = rot + k * Math.PI * 2 / n;
    const b = new THREE.BoxGeometry(1.0, H, 0.9); b.translate(0, H / 2, 0);
    M.add('piedraSombra', enCara(b, cx + Math.sin(a) * (r - 0.15), cz + Math.cos(a) * (r - 0.15), a, 0));
  }
  // Cornisas que separan los cuatro cuerpos.
  for (const y of [14.2, 26.5, 38.6]) M.add('piedraClara', T(prisma(n, r + 0.45, y, y + 0.7, rot)));
  M.add('piedraClara', T(prisma(n, r + 0.6, H - 0.8, H, rot)));
  // Caras: ventanitas en los cuerpos intermedios y ventanales con campana en el campanario.
  for (let k = 0; k < n; k++) {
    const a = rot + (k + 0.5) * Math.PI * 2 / n;
    const fx = cx + Math.sin(a) * ap, fz = cz + Math.cos(a) * ap;
    if (k % 2 === 0) {
      const v = ventanal('ojival', 0.7, 1.6, 0.18);
      M.add('piedraClara', enCara(v.borde, fx, fz, a, 18.5)); M.add('hueco', enCara(v.hueco, fx, fz, a, 18.5));
    } else {
      const v = ventanal('ojival', 0.7, 1.6, 0.18);
      M.add('piedraClara', enCara(v.borde, fx, fz, a, 30.5)); M.add('hueco', enCara(v.hueco, fx, fz, a, 30.5));
    }
    // Campanario: gran ventanal apuntado con parteluz y una campana asomando.
    const w = cara * 0.56, v = ventanal('ojival', w, 6.0, 0.4);
    M.add('piedraClara', enCara(v.borde, fx, fz, a, 40.3)); M.add('hueco', enCara(v.hueco, fx, fz, a, 40.3));
    const parteluz = new THREE.BoxGeometry(0.22, 6.0 + w * 0.6, 0.2); parteluz.translate(0, (6.0 + w * 0.6) / 2, 0.12);
    M.add('piedraClara', enCara(parteluz, fx, fz, a, 40.3));
    const c = campana(1.9); c.translate(w * 0.24, 0, 0.35);
    M.add('bronce', enCara(c, fx, fz, a, 41.2));
    const baranda = new THREE.BoxGeometry(cara * 0.7, 0.25, 0.25); baranda.translate(0, 0, 0.3);
    M.add('piedraClara', enCara(baranda, fx, fz, a, 40.9));
  }
  // Terraza: antepecho calado y pináculos en las aristas.
  M.add('piedra', T(prisma(n, r - 0.1, H, H + 1.3, rot, false)));
  for (let k = 0; k < n; k++) {
    const a = rot + k * Math.PI * 2 / n;
    M.add('piedraClara', enCara(pinaculo(3.4, 0.7), cx + Math.sin(a) * (r - 0.3), cz + Math.cos(a) * (r - 0.3), a, H));
    const a2 = rot + (k + 0.5) * Math.PI * 2 / n;
    for (let j = -1; j <= 1; j++) {
      const hueco = plano(formaOjival(0.45, 0.35)); hueco.translate(j * 1.4, 0, 0.05);
      M.add('hueco', enCara(hueco, cx + Math.sin(a2) * (ap - 0.1), cz + Math.cos(a2) * (ap - 0.1), a2, H + 0.25));
    }
  }
  // Remate: templete octogonal con arcos, cupulín y espadaña con la campana del Micalet.
  const rr = 2.6;
  M.add('piedra', T(prisma(8, rr, H, H + 4.4, rot)));
  for (let k = 0; k < 8; k++) {
    const a = rot + (k + 0.5) * Math.PI / 4, ar = rr * Math.cos(Math.PI / 8);
    const h = plano(formaMedioPunto(1.1, 2.2)); h.translate(0, 0, 0.05);
    M.add('hueco', enCara(h, cx + Math.sin(a) * ar, cz + Math.cos(a) * ar, a, H + 0.9));
  }
  M.add('piedraClara', T(prisma(8, rr + 0.35, H + 4.4, H + 5.0, rot)));
  const cupulin = new THREE.SphereGeometry(rr * 0.95, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2); cupulin.scale(1, 0.75, 1); cupulin.translate(0, H + 5.0, 0);
  M.add('azul', T(cupulin));
  const marco = new THREE.BoxGeometry(2.6, 3.4, 0.5); marco.translate(0, H + 5.0 + rr * 0.7 + 1.7, 0);
  M.add('hierro', T(marco));
  const hueco = new THREE.BoxGeometry(1.7, 2.4, 0.6); hueco.translate(0, H + 5.0 + rr * 0.7 + 1.5, 0);
  M.add('hueco', T(hueco));
  const cm = campana(1.6); cm.translate(0, H + 5.0 + rr * 0.7 + 0.6, 0);
  M.add('bronce', T(cm));
  const bola = new THREE.IcosahedronGeometry(0.35, 2); bola.translate(0, H + 5.0 + rr * 0.7 + 3.7, 0);
  M.add('bronce', T(bola));
  const cruz1 = new THREE.BoxGeometry(0.15, 1.4, 0.15); cruz1.translate(0, H + 5.0 + rr * 0.7 + 4.6, 0);
  const cruz2 = new THREE.BoxGeometry(0.8, 0.15, 0.15); cruz2.translate(0, H + 5.0 + rr * 0.7 + 4.8, 0);
  M.add('hierro', T(cruz1)); M.add('hierro', T(cruz2));
  return M.grupo('Micalet');
}

// ---------------- Puerta de los Hierros ----------------
function puertaHierros(A, B, fx, fz) {
  const M = new Montaje();
  const mx = (A[0] + B[0]) / 2, mz = (A[1] + B[1]) / 2;
  let tx = B[0] - A[0], tz = B[1] - A[1]; const L = Math.hypot(tx, tz); tx /= L; tz /= L;
  const W = Math.max(L * 1.25, 11.5), saeta = 1.8, frente = 2.4; // la línea de fachada real va ~2,4 m por delante de la cuerda
  // Punto de la fachada cóncava (t de −1 a 1), z = adelanto hacia la plaza.
  const P = (t, adelanto = 0) => {
    const atras = saeta * (1 - t * t) - frente;
    return [mx + tx * t * W / 2 + fx * (adelanto - atras), mz + tz * t * W / 2 + fz * (adelanto - atras)];
  };
  const nrm = t => { // normal hacia la plaza en t (derivada de la curva)
    const dx = tx * W / 2 + fx * (2 * saeta * t), dz = tz * W / 2 + fz * (2 * saeta * t);
    let nx = dz, nz = -dx; const l = Math.hypot(nx, nz); nx /= l; nz /= l;
    if (nx * fx + nz * fz < 0) { nx = -nx; nz = -nz; }
    return [nx, nz];
  };
  const ang = t => { const [nx, nz] = nrm(t); return Math.atan2(nx, nz); };
  // Franja curva (muro, cornisa) entre t0 y t1, de y0 a y1, adelantada «ad».
  const franja = (t0, t1, y0, y1, ad = 0, color = 'piedra', seg = 16) => {
    const pos = [];
    for (let i = 0; i < seg; i++) {
      const a = t0 + (t1 - t0) * i / seg, b = t0 + (t1 - t0) * (i + 1) / seg;
      const [ax, az] = P(a, ad), [bx, bz] = P(b, ad);
      pos.push(ax, y0, az, bx, y0, bz, bx, y1, bz, ax, y0, az, bx, y1, bz, ax, y1, az);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
    M.add(color, g);
    // Canto superior (para que la cornisa tenga vuelo).
    if (ad > 0.05) {
      const top = [];
      for (let i = 0; i < seg; i++) {
        const a = t0 + (t1 - t0) * i / seg, b = t0 + (t1 - t0) * (i + 1) / seg;
        const [ax, az] = P(a, ad), [bx, bz] = P(b, ad), [cx2, cz2] = P(a, 0), [dx2, dz2] = P(b, 0);
        top.push(cx2, y1, cz2, dx2, y1, dz2, bx, y1, bz, cx2, y1, cz2, bx, y1, bz, ax, y1, az);
      }
      const gt = new THREE.BufferGeometry(); gt.setAttribute('position', new THREE.Float32BufferAttribute(top, 3)); gt.computeVertexNormals();
      M.add(color, gt);
    }
  };
  // Columna salomónica (fuste con espiral marcada) sobre pedestal.
  const columna = (t, y0, alto, rad = 0.42) => {
    const [x, z] = P(t, 0.75), a = ang(t);
    const ped = new THREE.BoxGeometry(1.3, 1.6, 1.3); ped.translate(0, 0.8, 0);
    M.add('piedraSombra', enCara(ped, x, z, a, y0));
    const fuste = new THREE.CylinderGeometry(rad, rad * 1.08, alto - 2.4, 12, 18);
    const p = fuste.attributes.position;
    for (let k = 0; k < p.count; k++) { // retorcido
      const yy = p.getY(k), ang2 = Math.atan2(p.getZ(k), p.getX(k)), r0 = Math.hypot(p.getX(k), p.getZ(k));
      const rr = r0 * (1 + 0.16 * Math.sin(ang2 * 2 + yy * 3.2));
      p.setXYZ(k, Math.cos(ang2) * rr, yy, Math.sin(ang2) * rr);
    }
    fuste.translate(0, 1.6 + (alto - 2.4) / 2, 0);
    M.add('piedraClara', enCara(fuste, x, z, a, y0));
    const capitel = new THREE.BoxGeometry(1.2, 0.8, 1.2); capitel.translate(0, alto - 0.4, 0);
    M.add('piedraClara', enCara(capitel, x, z, a, y0));
  };
  const estatua = (t, y, alto = 2.3, ad = 0.9) => {
    const [x, z] = P(t, ad), a = ang(t);
    const cuerpo = new THREE.CapsuleGeometry(0.38, alto - 0.9, 4, 10); cuerpo.translate(0, alto / 2, 0);
    const cabeza = new THREE.IcosahedronGeometry(0.3, 2); cabeza.translate(0, alto + 0.15, 0);
    M.add('estatua', enCara(cuerpo, x, z, a, y)); M.add('estatua', enCara(cabeza, x, z, a, y));
  };

  // Cuerpo 1 (0–13 m): muro, cuatro columnas, puerta de medio punto y entablamento.
  franja(-1, 1, 0, 13, 0, 'piedra');
  for (const t of [-0.82, -0.42, 0.42, 0.82]) columna(t, 0, 11.8);
  franja(-1.02, 1.02, 11.8, 13.1, 0.9, 'piedraClara');
  { const [x, z] = P(0, 0.05), a = ang(0); const v = ventanal('medio', 3.8, 6.2, 0.45); M.add('piedraClara', enCara(v.borde, x, z, a, 0)); M.add('hueco', enCara(v.hueco, x, z, a, 0)); }
  // Hornacinas laterales con santos.
  for (const t of [-0.62, 0.62]) { const [x, z] = P(t, 0.05), a = ang(t); const h = plano(formaMedioPunto(1.4, 2.6)); h.translate(0, 0, 0.06); M.add('piedraSombra', enCara(h, x, z, a, 3.5)); estatua(t, 3.6, 2.3, 0.35); }
  // Cuerpo 2 (13–22,5 m): más estrecho, columnas, ventana con la imagen de la Virgen.
  franja(-0.72, 0.72, 13.1, 22.5, 0, 'piedra');
  for (const t of [-0.6, -0.28, 0.28, 0.6]) columna(t, 13.1, 8.6, 0.34);
  franja(-0.76, 0.76, 21.7, 22.6, 0.8, 'piedraClara');
  { const [x, z] = P(0, 0.05), a = ang(0); const v = ventanal('medio', 2.2, 3.6, 0.4); M.add('piedraClara', enCara(v.borde, x, z, a, 14.6)); M.add('hueco', enCara(v.hueco, x, z, a, 14.6)); estatua(0, 15.0, 2.4, 0.4); }
  // Aletas (volutas) que unen los cuerpos.
  for (const s of [-1, 1]) {
    const [x, z] = P(s * 0.86, 0.2), a = ang(s * 0.86);
    const vol = new THREE.TorusGeometry(1.5, 0.45, 8, 14, Math.PI); vol.rotateZ(s > 0 ? -Math.PI / 2 : Math.PI / 2); vol.rotateY(Math.PI / 2);
    M.add('piedraClara', enCara(vol, x, z, a, 14.8));
    const [x2, z2] = P(s * 0.55, 0.2), a2 = ang(s * 0.55);
    const vol2 = new THREE.TorusGeometry(1.2, 0.38, 8, 14, Math.PI); vol2.rotateZ(s > 0 ? -Math.PI / 2 : Math.PI / 2); vol2.rotateY(Math.PI / 2);
    M.add('piedraClara', enCara(vol2, x2, z2, a2, 24.0));
  }
  // Cuerpo 3 (22,5–30 m): ático con óculo, frontón curvo y estatuas de remate.
  franja(-0.42, 0.42, 22.6, 28.0, 0, 'piedra');
  { const [x, z] = P(0, 0.06), a = ang(0); const o = new THREE.CircleGeometry(1.1, 20); o.scale(0.8, 1, 1); o.translate(0, 0, 0.06); const ob = new THREE.CircleGeometry(1.45, 20); ob.scale(0.8, 1, 1); ob.translate(0, 0, 0.03); M.add('piedraClara', enCara(ob, x, z, a, 25.3)); M.add('hueco', enCara(o, x, z, a, 25.3)); }
  { // frontón curvo (arco)
    const [x, z] = P(0, 0.5), a = ang(0);
    const fr = new THREE.TorusGeometry(3.2, 0.45, 8, 20, Math.PI); fr.scale(1, 0.55, 1);
    M.add('piedraClara', enCara(fr, x, z, a, 27.8));
    const tim = new THREE.CircleGeometry(3.2, 20, 0, Math.PI); tim.scale(1, 0.55, 1); tim.translate(0, 0, -0.1);
    M.add('piedra', enCara(tim, x, z, a, 27.8));
  }
  estatua(0, 29.4, 1.8, 0.3); estatua(-0.5, 22.6, 1.8, 0.6); estatua(0.5, 22.6, 1.8, 0.6);
  estatua(-0.95, 13.1, 1.9, 0.9); estatua(0.95, 13.1, 1.9, 0.9);
  // La verja de hierro delante de la puerta (de ella viene el nombre).
  const segV = 22, pos = [];
  for (let i = 0; i <= segV; i++) {
    const t = -0.9 + 1.8 * i / segV, [x, z] = P(t, 3.2);
    const barra = new THREE.BoxGeometry(0.07, 1.7, 0.07); barra.translate(x, 0.85, z); M.add('hierro', barra);
    const punta = new THREE.ConeGeometry(0.09, 0.25, 4); punta.translate(x, 1.82, z); M.add('hierro', punta);
    if (i < segV) { const [x2, z2] = P(-0.9 + 1.8 * (i + 1) / segV, 3.2); pos.push([x, z, x2, z2]); }
  }
  for (const [x1, z1, x2, z2] of pos) for (const y of [0.15, 1.55]) {
    const l = Math.hypot(x2 - x1, z2 - z1), b = new THREE.BoxGeometry(l, 0.08, 0.06);
    b.rotateY(-Math.atan2(z2 - z1, x2 - x1)); b.translate((x1 + x2) / 2, y, (z1 + z2) / 2); M.add('hierro', b);
  }
  return M.grupo('Puerta de los Hierros');
}

// ---------------- Cimborrio ----------------
function cimborrio(cx, cz, r, rot, y0, y1) {
  const M = new Montaje();
  const n = 8, ap = r * Math.cos(Math.PI / n), cara = 2 * r * Math.sin(Math.PI / n);
  const T = g => { g.translate(cx, 0, cz); return g; };
  M.add('piedra', T(prisma(n, r, y0, y1, rot)));
  M.add('piedraClara', T(prisma(n, r + 0.4, y0 + 7.3, y0 + 7.9, rot)));
  M.add('piedraClara', T(prisma(n, r + 0.5, y1 - 0.7, y1, rot)));
  for (let k = 0; k < n; k++) {
    const a = rot + k * Math.PI * 2 / n;
    const b = new THREE.BoxGeometry(0.9, y1 - y0, 0.9); b.translate(0, (y1 - y0) / 2, 0);
    M.add('piedraSombra', enCara(b, cx + Math.sin(a) * (r - 0.1), cz + Math.cos(a) * (r - 0.1), a, y0));
    M.add('piedraClara', enCara(pinaculo(4.2, 0.75), cx + Math.sin(a) * (r - 0.1), cz + Math.cos(a) * (r - 0.1), a, y1));
    const a2 = rot + (k + 0.5) * Math.PI * 2 / n, fx = cx + Math.sin(a2) * ap, fz = cz + Math.cos(a2) * ap;
    for (const [yy, hh] of [[y0 + 1.6, 3.6], [y0 + 9.2, 3.2]]) for (const s of [-1, 1]) {
      const v = ventanal('ojival', cara * 0.24, hh, 0.22);
      v.borde.translate(s * cara * 0.2, 0, 0); v.hueco.translate(s * cara * 0.2, 0, 0);
      M.add('piedraClara', enCara(v.borde, fx, fz, a2, yy)); M.add('hueco', enCara(v.hueco, fx, fz, a2, yy));
    }
  }
  // Tejadillo bajo y antepecho.
  M.add('piedra', T(prisma(n, r - 0.2, y1, y1 + 1.1, rot, false)));
  const tapa = new THREE.ConeGeometry(r * 0.95, 2.2, n); tapa.rotateY(rot); tapa.translate(0, y1 + 1.1, 0);
  M.add('teja', T(tapa));
  return M.grupo('Cimborrio');
}

// ---------------- Campanario de Santa Caterina ----------------
function santaCaterina(cx, cz, r, rot, alto) {
  const M = new Montaje();
  const n = 6, ap = r * Math.cos(Math.PI / n), cara = 2 * r * Math.sin(Math.PI / n);
  const T = g => { g.translate(cx, 0, cz); return g; };
  const cuerpo = alto * 0.72;
  M.add('piedra', T(prisma(n, r, 0, cuerpo, rot)));
  const pisos = [cuerpo * 0.3, cuerpo * 0.55, cuerpo * 0.78];
  for (const y of [...pisos, cuerpo - 0.6]) M.add('piedraClara', T(prisma(n, r + 0.4, y, y + 0.6, rot)));
  for (let k = 0; k < n; k++) {
    const a = rot + k * Math.PI * 2 / n;
    const b = new THREE.BoxGeometry(0.7, cuerpo, 0.7); b.translate(0, cuerpo / 2, 0);
    M.add('piedraSombra', enCara(b, cx + Math.sin(a) * (r - 0.1), cz + Math.cos(a) * (r - 0.1), a, 0));
    const a2 = rot + (k + 0.5) * Math.PI * 2 / n, fx = cx + Math.sin(a2) * ap, fz = cz + Math.cos(a2) * ap;
    const vb = ventanal('medio', cara * 0.5, (cuerpo - pisos[2]) * 0.45, 0.3);
    M.add('piedraClara', enCara(vb.borde, fx, fz, a2, pisos[2] + 1.2)); M.add('hueco', enCara(vb.hueco, fx, fz, a2, pisos[2] + 1.2));
    const c = campana(1.4); c.translate(0, 0, 0.3); M.add('bronce', enCara(c, fx, fz, a2, pisos[2] + 1.6));
    const vm = ventanal('medio', 0.8, 1.6, 0.18);
    M.add('piedraClara', enCara(vm.borde, fx, fz, a2, pisos[1] + 1.5)); M.add('hueco', enCara(vm.hueco, fx, fz, a2, pisos[1] + 1.5));
    M.add('piedraClara', enCara(pinaculo(2.2, 0.55), cx + Math.sin(a) * (r - 0.1), cz + Math.cos(a) * (r - 0.1), a, cuerpo));
  }
  // Linterna hexagonal más estrecha, cupulín de teja azul y aguja.
  const rl = r * 0.55, yl = cuerpo, hl = alto * 0.14;
  M.add('piedra', T(prisma(n, rl, yl, yl + hl, rot)));
  for (let k = 0; k < n; k++) {
    const a2 = rot + (k + 0.5) * Math.PI * 2 / n, al = rl * Math.cos(Math.PI / n);
    const h = plano(formaMedioPunto(rl * 0.55, hl * 0.45)); h.translate(0, 0, 0.05);
    M.add('hueco', enCara(h, cx + Math.sin(a2) * al, cz + Math.cos(a2) * al, a2, yl + hl * 0.2));
  }
  M.add('piedraClara', T(prisma(n, rl + 0.3, yl + hl, yl + hl + 0.5, rot)));
  const cup = new THREE.SphereGeometry(rl, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2); cup.scale(1, 1.1, 1); cup.translate(0, yl + hl + 0.5, 0);
  M.add('azul', T(cup));
  const aguja = new THREE.ConeGeometry(0.35, alto - (yl + hl + 0.5 + rl * 1.1), 8); aguja.translate(0, (alto + yl + hl + 0.5 + rl * 1.1) / 2, 0);
  M.add('hierro', T(aguja));
  return M.grupo('Campanario de Santa Caterina');
}

// Ajuste de un polígono regular (centro, radio al vértice y giro) a una planta de OSM.
function ajustarRegular(p, n) {
  const [cx, cz] = centro(p);
  let rmax = 0, amax = 0;
  for (const [x, z] of p) { const d = Math.hypot(x - cx, z - cz); if (d > rmax) { rmax = d; amax = Math.atan2(x - cx, z - cz); } }
  const rmed = p.reduce((s, [x, z]) => s + Math.hypot(x - cx, z - cz), 0) / p.length;
  void n;
  return { cx, cz, r: Math.min(rmax, (rmax + rmed) / 2 + 0.4), rot: amax };
}

export function crearMonumentos(zona) {
  const todos = new Map([...zona.edificios, ...zona.partes].map(b => [b.id, b]));
  const grupo = new THREE.Group(); grupo.name = 'monumentos';
  const mic = todos.get(625039852);
  if (mic) { const f = ajustarRegular(mic.p, 8); grupo.add(micalet(f.cx, f.cz, f.r, f.rot)); }
  const hie = todos.get(1287107058);
  if (hie) {
    // La fachada mira a la plaza (hacia el suroeste); sus extremos salen de la planta de OSM.
    const A = hie.p[0], B = hie.p[hie.p.length - 1];
    const [cx, cz] = centro(hie.p);
    let fx = -(B[1] - A[1]), fz = B[0] - A[0]; const l = Math.hypot(fx, fz); fx /= l; fz /= l;
    // Sentido: hacia la plaza (al sur, z creciente).
    if (fz < 0) { fx = -fx; fz = -fz; }
    void cx; void cz;
    grupo.add(puertaHierros(A, B, fx, fz));
  }
  const cim = todos.get(386225954);
  if (cim) { const f = ajustarRegular(cim.p, 8); grupo.add(cimborrio(f.cx, f.cz, f.r, f.rot, cim.base, cim.h)); }
  const sc = todos.get(165580724);
  if (sc) { const f = ajustarRegular(sc.p, 6); grupo.add(santaCaterina(f.cx, f.cz, Math.min(f.r, 5), f.rot, sc.h)); }
  return grupo;
}
