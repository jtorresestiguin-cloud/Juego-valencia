// Monumentos modelados a medida, en estilo de dibujo pero fieles a los reales para que se reconozcan.
// Posición, planta y altura salen de OpenStreetMap; los detalles, de la arquitectura real:
//   · Micalet: torre gótica octogonal de 50,85 m (4 cuerpos, campanario con 8 ventanales y campanas,
//     terraza con pináculos) y su remate con espadaña hasta ~59 m.
//   · Puerta de los Hierros (1703): fachada barroca cóncava de tres cuerpos con columnas salomónicas,
//     hornacinas, frontón curvo y la verja de hierro que le da nombre.
//   · Cimborrio: linterna gótica octogonal sobre el crucero (21–36 m) con dos órdenes de ventanales y pináculos.
//   · Campanario de Santa Caterina: torre barroca hexagonal con cupulín.
//   · Puerta de los Apóstoles: portada gótica del crucero norte (s. XIV) con arquivoltas, apóstoles,
//     gablete y el gran rosetón con la estrella de seis puntas; delante se reúne el Tribunal de las Aguas.
//   · Plaça Redona (1840): edificio anular con su fachada interior uniforme, cuatro entradas,
//     la marquesina circular de los puestos y la fuente central.
import * as THREE from '../lib/three.js';
import { toon, centro, mezclarGeometrias } from './util.js';

const C = {
  piedra: '#e8b96c', piedraSombra: '#d29e52', piedraClara: '#f6dca0', hueco: '#26294a',
  bronce: '#c98b2e', hierro: '#1d1d24', teja: '#c9602f', azul: '#2f6db3', blanco: '#f7f1e3', estatua: '#efe4cc',
  vidrieraR: '#c8433f', vidrieraA: '#2c4f9e', vidrieraO: '#f0b93a',
  redona: '#f3e6c4', redonaZocalo: '#d9b98a', redonaPilastra: '#e9cf9c', persiana: '#2f8a4e', vidrio: '#6fa8d8',
  toldoR: '#d64541', toldoB: '#f6f1e4', toldoV: '#3aa36a', toldoA: '#f2b53a', marquesina: '#f0efe9', agua: '#58b7ef',
  madera: '#9a6a3c', lana1: '#e86fa6', lana2: '#6ec6e8', lana3: '#f7d74a',
};

// IDs de OSM sustituidos por los modelos (para que no se dibujen dos veces).
export const SUSTITUIDOS = new Set([625039852, 385173835, 1287107058, 1287107065, 386225954, 165580724, 1287107070]);

// Plaça Redona: centro (del anillo peatonal de OSM) y radios del edificio anular.
const REDONA = { x: -68.2, z: 91.3, rIn: 19.2, rOut: 27.5, alto: 14.6 };
const enRedona = b => { const [cx, cz] = centro(b.p); return Math.hypot(cx - REDONA.x, cz - REDONA.z) < REDONA.rOut + 0.8; };
export const excluidoDibujo = b => SUSTITUIDOS.has(b.id) || enRedona(b);
// La marquesina de la plaza (en OSM, «roof») no debe impedir pasar por debajo.
export const excluidoColision = b => b.id === 17641972 || (enRedona(b) && b.h < 9);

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

// ---------------- Puerta de los Apóstoles ----------------
// Fachada plana del crucero norte: x a lo ancho, z hacia la plaza. (cx, cz) es el pie del centro de la portada.
function puertaApostoles(cx, cz, ang) {
  const M = new Montaje();
  const P = (g, x = 0, y = 0, z = 0) => { g.translate(x, y, z); return enCara(g, cx, cz, ang, 0); };
  const W = 17, H = 23.5;
  // Muro y cornisa.
  M.add('piedra', P(new THREE.BoxGeometry(W, H, 1.4), 0, H / 2, -0.7));
  M.add('piedraClara', P(new THREE.BoxGeometry(W + 0.8, 0.8, 1.9), 0, H - 0.4, -0.5));
  // Antepecho calado con arquillos.
  M.add('piedra', P(new THREE.BoxGeometry(W, 1.4, 0.6), 0, H + 0.7, -0.2));
  for (let i = -6; i <= 6; i++) { const h = plano(formaOjival(0.5, 0.45)); M.add('hueco', P(h, i * 1.25, H + 0.25, 0.12)); }
  // Contrafuertes laterales con pináculos.
  for (const s of [-1, 1]) {
    M.add('piedraSombra', P(new THREE.BoxGeometry(2.4, H + 1.2, 2.6), s * (W / 2 + 0.6), (H + 1.2) / 2, -0.2));
    for (const y of [7, 14, 20]) M.add('piedraClara', P(new THREE.BoxGeometry(2.7, 0.5, 2.9), s * (W / 2 + 0.6), y, -0.2));
    const pin = pinaculo(6.5, 1.3); M.add('piedraClara', P(pin, s * (W / 2 + 0.6), H + 1.2, -0.2));
  }
  // Arquivoltas: arcos apuntados escalonados que se hunden hacia la puerta.
  const capas = 6;
  for (let k = capas; k >= 0; k--) {
    const w = 4.0 + k * 0.95, h = 5.4 + k * 0.12, prof = 1.4 - k * 0.2;
    const g = plano(formaOjival(w, h), 16);
    M.add(k === 0 ? 'hueco' : (k % 2 ? 'piedraClara' : 'piedra'), P(g, 0, 0, 0.05 + (capas - k) * 0.01 - prof * 0.0));
  }
  // Tímpano y parteluz con la Virgen.
  M.add('piedraClara', P(new THREE.BoxGeometry(0.7, 5.4, 0.7), 0, 2.7, 0.35));
  estatuaEn(M, P, 0, 5.4, 0.55, 1.7);
  const tim = plano(formaOjival(4.0, 0.01), 16); M.add('piedraSombra', P(tim, 0, 5.4, 0.09));
  for (const x of [-1, 0, 1]) estatuaEn(M, P, x * 1.2, 6.2 + (x ? 0 : 0.5), 0.2, 1.1);
  // Los doce apóstoles en las jambas (seis a cada lado, en diagonal hacia dentro).
  for (const s of [-1, 1]) for (let i = 0; i < 6; i++) {
    const x = s * (2.5 + i * 0.62), z = 0.25 + i * 0.12;
    M.add('piedraSombra', P(new THREE.BoxGeometry(0.42, 2.0, 0.42), x, 1.0, z));
    M.add('piedraClara', P(new THREE.BoxGeometry(0.56, 0.18, 0.56), x, 2.05, z));
    estatuaEn(M, P, x, 2.14, z, 1.6);
    const dosel = new THREE.ConeGeometry(0.36, 0.7, 6); dosel.translate(0, 0.35, 0); M.add('piedraClara', P(dosel, x, 3.85, z));
  }
  // Gablete triangular sobre la portada con su trazo.
  const gab = new THREE.Shape(); gab.moveTo(-5.2, 0); gab.lineTo(0, 6.2); gab.lineTo(5.2, 0); gab.lineTo(4.4, 0); gab.lineTo(0, 5.2); gab.lineTo(-4.4, 0);
  M.add('piedraClara', P(new THREE.ExtrudeGeometry(gab, { depth: 0.4, bevelEnabled: false }), 0, 8.0, 0.0));
  M.add('piedraClara', P(pinaculo(1.6, 0.45), 0, 14.0, 0.2));
  // Rosetón con la estrella de seis puntas (dos triángulos entrelazados) y vidrieras.
  const yR = 18.6, R = 3.4;
  const aro = new THREE.RingGeometry(R, R + 0.55, 40); M.add('piedraClara', P(aro, 0, yR, 0.1));
  const disco = new THREE.CircleGeometry(R, 40); M.add('vidrieraA', P(disco, 0, yR, 0.06));
  for (let k = 0; k < 6; k++) {
    const a = k * Math.PI / 3, c = new THREE.CircleGeometry(0.55, 16);
    M.add(k % 2 ? 'vidrieraR' : 'vidrieraO', P(c, Math.sin(a) * R * 0.66, yR + Math.cos(a) * R * 0.66, 0.08));
  }
  M.add('vidrieraO', P(new THREE.CircleGeometry(0.7, 16), 0, yR, 0.09));
  for (const giro of [0, Math.PI]) for (let k = 0; k < 3; k++) {
    const a0 = giro + k * Math.PI * 2 / 3, a1 = a0 + Math.PI * 2 / 3;
    const x0 = Math.sin(a0) * R, y0 = Math.cos(a0) * R, x1 = Math.sin(a1) * R, y1 = Math.cos(a1) * R;
    const l = Math.hypot(x1 - x0, y1 - y0), b = new THREE.BoxGeometry(l, 0.22, 0.15);
    b.rotateZ(Math.atan2(y1 - y0, x1 - x0)); b.translate((x0 + x1) / 2, yR + (y0 + y1) / 2, 0.14);
    M.add('piedraClara', enCara(b, cx, cz, ang, 0));
  }
  // Escalinata y la reja baja que cierra el atrio.
  M.add('piedraSombra', P(new THREE.BoxGeometry(W - 1, 0.3, 2.6), 0, 0.15, 1.3));
  for (let i = -16; i <= 16; i++) {
    if (Math.abs(i) < 5) continue;
    M.add('hierro', P(new THREE.BoxGeometry(0.06, 1.0, 0.06), i * 0.5, 0.8, 2.6));
  }
  M.add('hierro', P(new THREE.BoxGeometry(W - 1, 0.07, 0.07), 0, 1.25, 2.6));
  return M.grupo('Puerta de los Apóstoles');
}

function estatuaEn(M, P, x, y, z, alto) {
  const cuerpo = new THREE.CapsuleGeometry(alto * 0.17, alto * 0.62, 4, 10); cuerpo.translate(0, alto * 0.48, 0);
  const cabeza = new THREE.IcosahedronGeometry(alto * 0.12, 2); cabeza.translate(0, alto * 0.98, 0);
  M.add('estatua', P(cuerpo, x, y, z)); M.add('estatua', P(cabeza, x, y, z));
}

// ---------------- Plaça Redona ----------------
function placaRedona(zona) {
  const M = new Montaje();
  const { x: cx, z: cz, rIn, rOut, alto } = REDONA;
  // Las cuatro entradas: donde las calles de OSM llegan al anillo.
  const huecos = [];
  for (const c of zona.calles) {
    if (!c.nombre || /Redona/.test(c.nombre)) continue;
    for (const [x, z] of c.p) {
      const r = Math.hypot(x - cx, z - cz);
      if (r > rIn && r < rOut + 6) { const a = Math.atan2(x - cx, z - cz); if (!huecos.some(h => Math.abs(Math.atan2(Math.sin(h - a), Math.cos(h - a))) < 0.5)) huecos.push(a); }
    }
  }
  const anchoHueco = 4.2 / rIn; // radianes
  const enHueco = a => huecos.some(h => Math.abs(Math.atan2(Math.sin(h - a), Math.cos(h - a))) < anchoHueco / 2);

  // Módulos de fachada: cada ~3 m (como los vanos reales), salvo en las entradas.
  const nMod = Math.round(2 * Math.PI * rIn / 3.05);
  const da = 2 * Math.PI / nMod;
  const obst = [];
  const plantaBaja = 4.3, planta = 3.15, pisos = 3;
  for (let i = 0; i < nMod; i++) {
    const a0 = i * da, a1 = a0 + da, am = a0 + da / 2;
    const hueco = enHueco(am);
    const p0 = [cx + Math.sin(a0) * rIn, cz + Math.cos(a0) * rIn], p1 = [cx + Math.sin(a1) * rIn, cz + Math.cos(a1) * rIn];
    const q0 = [cx + Math.sin(a0) * rOut, cz + Math.cos(a0) * rOut], q1 = [cx + Math.sin(a1) * rOut, cz + Math.cos(a1) * rOut];
    // Fachada interior (mira al centro) y exterior, más el tejado del anillo.
    const quad = (A, B, y0, y1, color) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute([A[0], y0, A[1], B[0], y0, B[1], B[0], y1, B[1], A[0], y0, A[1], B[0], y1, B[1], A[0], y1, A[1]], 3));
      g.computeVertexNormals(); M.add(color, g);
    };
    const yBase = hueco ? plantaBaja : 0;
    quad(p0, p1, yBase, alto, 'redona'); quad(q0, q1, yBase, alto, 'redona');
    if (hueco) { quad(p0, q0, 0, plantaBaja, 'redonaZocalo'); quad(p1, q1, 0, plantaBaja, 'redonaZocalo'); // paso cubierto
      const t = new THREE.BufferGeometry(); t.setAttribute('position', new THREE.Float32BufferAttribute([p0[0], plantaBaja, p0[1], p1[0], plantaBaja, p1[1], q1[0], plantaBaja, q1[1], p0[0], plantaBaja, p0[1], q1[0], plantaBaja, q1[1], q0[0], plantaBaja, q0[1]], 3)); t.computeVertexNormals(); M.add('redonaZocalo', t);
    } else { obst.push([p0, p1]); }
    // Tejado del anillo (teja) con alero.
    const r0 = rIn - 0.6, r1 = rOut + 0.3, ym = alto + 2.2;
    const T = (a, r, y) => [cx + Math.sin(a) * r, y, cz + Math.cos(a) * r];
    const mid = (rIn + rOut) / 2;
    const tj = [...T(a0, r0, alto), ...T(a1, r0, alto), ...T(a1, mid, ym), ...T(a0, r0, alto), ...T(a1, mid, ym), ...T(a0, mid, ym),
      ...T(a0, mid, ym), ...T(a1, mid, ym), ...T(a1, r1, alto), ...T(a0, mid, ym), ...T(a1, r1, alto), ...T(a0, r1, alto)];
    const gt = new THREE.BufferGeometry(); gt.setAttribute('position', new THREE.Float32BufferAttribute(tj, 3)); gt.computeVertexNormals(); M.add('teja', gt);

    // Detalles en la cara interior: orientación hacia el centro.
    const angIn = am + Math.PI; // normal hacia dentro
    const fx = cx + Math.sin(am) * (rIn - 0.02), fz = cz + Math.cos(am) * (rIn - 0.02);
    const anchoM = 2 * rIn * Math.sin(da / 2);
    // Pilastras entre módulos y cornisa.
    const pil = new THREE.BoxGeometry(0.45, alto - plantaBaja, 0.25); pil.translate(-anchoM / 2, plantaBaja + (alto - plantaBaja) / 2, 0.1);
    M.add('redonaPilastra', enCara(pil, fx, fz, angIn, 0));
    const corn = new THREE.BoxGeometry(anchoM + 0.05, 0.55, 0.6); corn.translate(0, alto - 0.3, 0.25);
    M.add('blanco', enCara(corn, fx, fz, angIn, 0));
    const imp = new THREE.BoxGeometry(anchoM + 0.05, 0.35, 0.35); imp.translate(0, plantaBaja, 0.15);
    M.add('blanco', enCara(imp, fx, fz, angIn, 0));
    if (hueco) continue;
    // Planta baja: tienda con puerta de madera, cartel y toldo de colores alternos.
    const tienda = new THREE.PlaneGeometry(anchoM * 0.74, 3.1); tienda.translate(0, 1.55, 0.04);
    M.add('hueco', enCara(tienda, fx, fz, angIn, 0));
    const marco = new THREE.PlaneGeometry(anchoM * 0.86, 3.45); marco.translate(0, 1.72, 0.02);
    M.add('madera', enCara(marco, fx, fz, angIn, 0));
    const zoc = new THREE.PlaneGeometry(anchoM, 0.7); zoc.translate(0, 0.35, 0.01);
    M.add('redonaZocalo', enCara(zoc, fx, fz, angIn, 0));
    const colToldo = ['toldoR', 'toldoV', 'toldoA'][i % 3];
    const toldo = new THREE.PlaneGeometry(anchoM * 0.9, 1.3, 1, 1); toldo.rotateX(-0.9); toldo.translate(0, 3.25, 0.55);
    M.add(i % 2 ? colToldo : 'toldoB', enCara(toldo, fx, fz, angIn, 0));
    // Tres pisos: balconera con persiana verde y balcón de forja.
    for (let k = 0; k < pisos; k++) {
      const y = plantaBaja + 0.25 + k * planta;
      const marcoV = new THREE.PlaneGeometry(1.35, 2.35); marcoV.translate(0, y + 1.1, 0.04); M.add('blanco', enCara(marcoV, fx, fz, angIn, 0));
      const vid = new THREE.PlaneGeometry(1.05, 2.1); vid.translate(0, y + 1.05, 0.06); M.add('vidrio', enCara(vid, fx, fz, angIn, 0));
      const baja = (i * 7 + k * 3) % 5 / 5; // persiana más o menos bajada
      const pers = new THREE.PlaneGeometry(1.05, 2.1 * (0.35 + baja * 0.65)); pers.translate(0, y + 2.1 - 1.05 * (0.35 + baja * 0.65), 0.08);
      M.add('persiana', enCara(pers, fx, fz, angIn, 0));
      const losa = new THREE.BoxGeometry(1.75, 0.12, 0.6); losa.translate(0, y, 0.3); M.add('blanco', enCara(losa, fx, fz, angIn, 0));
      const bar = new THREE.BoxGeometry(1.75, 0.06, 0.06); bar.translate(0, y + 0.95, 0.58); M.add('hierro', enCara(bar, fx, fz, angIn, 0));
      for (let j = -3; j <= 3; j++) { const b = new THREE.BoxGeometry(0.04, 0.9, 0.04); b.translate(j * 0.27, y + 0.5, 0.58); M.add('hierro', enCara(b, fx, fz, angIn, 0)); }
    }
  }
  // Marquesina circular de los puestos (r 14–16,6 m) sobre postes finos.
  const rm0 = 13.9, rm1 = 16.7, ym = 3.7, seg = 64;
  const anillo = new THREE.RingGeometry(rm0, rm1, seg, 1); anillo.rotateX(-Math.PI / 2); anillo.translate(cx, ym, cz);
  M.add('marquesina', anillo);
  const canto = new THREE.CylinderGeometry(rm1, rm1, 0.35, seg, 1, true); canto.translate(cx, ym - 0.17, cz); M.add('blanco', canto);
  const canto2 = new THREE.CylinderGeometry(rm0, rm0, 0.35, seg, 1, true); canto2.translate(cx, ym - 0.17, cz); M.add('blanco', canto2);
  const postes = [];
  for (let k = 0; k < 24; k++) {
    const a = k * Math.PI * 2 / 24, x = cx + Math.sin(a) * (rm0 + 0.4), z = cz + Math.cos(a) * (rm0 + 0.4);
    const p = new THREE.CylinderGeometry(0.09, 0.09, ym, 6); p.translate(x, ym / 2, z); M.add('hierro', p);
    postes.push({ x, z, r: 0.15 });
  }
  // Puestos de mercadillo bajo la marquesina: mostradores con género de colores (lanas, telas, puntillas).
  for (let k = 0; k < 18; k++) {
    const a = (k + 0.5) * Math.PI * 2 / 18;
    if (enHueco(a) || huecos.some(h => Math.abs(Math.atan2(Math.sin(h - a), Math.cos(h - a))) < 0.32)) continue;
    const r = (rm0 + rm1) / 2, x = cx + Math.sin(a) * r, z = cz + Math.cos(a) * r;
    const mesa = new THREE.BoxGeometry(2.6, 0.9, 1.1); mesa.translate(0, 0.45, 0); M.add('madera', enCara(mesa, x, z, a + Math.PI, 0));
    for (let j = 0; j < 5; j++) {
      const bola = new THREE.IcosahedronGeometry(0.2, 1); bola.translate(-1 + j * 0.5, 1.05, (j % 2) * 0.2 - 0.1);
      M.add(['lana1', 'lana2', 'lana3', 'toldoR', 'toldoV'][(j + k) % 5], enCara(bola, x, z, a + Math.PI, 0));
    }
    const tela = new THREE.PlaneGeometry(2.4, 1.2); tela.translate(0, 2.3, -0.5); M.add(['lana2', 'lana1', 'lana3'][k % 3], enCara(tela, x, z, a + Math.PI, 0));
    postes.push({ x, z, r: 1.1 });
  }
  // Fuente central: pilón redondo, pedestal y taza con agua.
  const pilon = new THREE.CylinderGeometry(3.0, 3.1, 0.6, 32); pilon.translate(cx, 0.3, cz); M.add('piedraClara', pilon);
  const agua = new THREE.CylinderGeometry(2.75, 2.75, 0.1, 32); agua.translate(cx, 0.55, cz); M.add('agua', agua);
  const ped = new THREE.CylinderGeometry(0.45, 0.65, 1.8, 12); ped.translate(cx, 1.4, cz); M.add('piedraClara', ped);
  const taza = new THREE.CylinderGeometry(1.25, 0.35, 0.5, 20); taza.translate(cx, 2.4, cz); M.add('piedraClara', taza);
  const agua2 = new THREE.CylinderGeometry(1.15, 1.15, 0.06, 20); agua2.translate(cx, 2.62, cz); M.add('agua', agua2);
  const chorro = new THREE.CylinderGeometry(0.06, 0.12, 1.0, 8); chorro.translate(cx, 3.1, cz); M.add('agua', chorro);
  postes.push({ x: cx, z: cz, r: 3.2 });
  return { grupo: M.grupo('Plaça Redona'), obstaculos: obst, postes };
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
  // Puerta de los Apóstoles: hastial del brazo norte del crucero. En OSM es el tramo del contorno de la
  // catedral de (46,3, −164,1) a (57,4, −177,0); mira al noroeste, a la Plaça de la Mare de Déu.
  {
    const A = [46.3, -164.1], B = [57.4, -177.0];
    let nx = -(B[1] - A[1]), nz = B[0] - A[0]; const l = Math.hypot(nx, nz); nx /= l; nz /= l;
    if (nz > 0) { nx = -nx; nz = -nz; } // hacia la plaza (norte)
    grupo.add(puertaApostoles((A[0] + B[0]) / 2 + nx * 0.3, (A[1] + B[1]) / 2 + nz * 0.3, Math.atan2(nx, nz)));
  }
  const red = placaRedona(zona);
  grupo.add(red.grupo);
  return { grupo, obstaculos: red.obstaculos, postes: red.postes };
}

// Piezas comunes para los demás módulos de monumentos.
export { C, Montaje, enCara, prisma, formaOjival, formaMedioPunto, plano, pinaculo, campana, estatuaEn };
