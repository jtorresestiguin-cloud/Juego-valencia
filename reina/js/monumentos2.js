// Monumentos de la parte oeste y norte de Ciutat Vella, sobre su planta real de OpenStreetMap:
//   · Llotja de la Seda (1482–1548): Sala de Contratación con ventanales góticos, portada con arquivoltas,
//     gárgolas, almenas coronadas y torrecillas en las esquinas; torre central; Consolat de Mar con la
//     galería de arcos y los medallones; muro almenado del Pati dels Tarongers.
//   · Mercat Central (1928): nave modernista con pilastras de ladrillo, ventanales, cenefa de cerámica,
//     cubierta de cristal con lucernarios, la gran cúpula con la cotorra y la cúpula de la pescadería con
//     el pez espada. Es transitable: tiene puertas reales y puestos por dentro.
//   · Torres de Serranos (1392–1398): dos torres poligonales abiertas hacia la ciudad, con matacanes y
//     almenas, la puerta apuntada que se puede cruzar y el panel de tracería gótica sobre ella.
import * as THREE from '../lib/three.js';
import { dentro, centro, azar } from './util.js';
import { C, Montaje, enCara, prisma, pinaculo, estatuaEn } from './monumentos.js';

Object.assign(C, {
  llotja: '#e9c07a', llotjaClara: '#f7e2b0', llotjaSombra: '#cf9f58',
  mercat: '#f1dfb8', mercatZocalo: '#cdb48c', mercatLadrillo: '#c8714a', ceramicaA: '#2f86c4', ceramicaV: '#3aa36a',
  ceramicaO: '#f2c443', vidrioMercat: '#8ccbe8', cristal: '#cfe9f4', cotorra: '#4cb84a', pico: '#f2b53a',
  serranos: '#e3b46e', serranosSombra: '#c99a55', serranosClara: '#f4d9a2',
  fruta1: '#f39a1e', fruta2: '#e8402f', fruta3: '#8fcf3c', fruta4: '#f7d23a', peix: '#9fb8c8', carn: '#d9665f',
});

// IDs de OSM que se sustituyen por los modelos.
const IDS_SERRANOS = [9281502, 743747153, 949545054, 949545055, 1287040282, 1287040283, 1287040284, 1287040285];
const IDS_LLOTJA = [1283251059, 1283251060, 1283251061, 1283251062];
const IDS_MERCAT = [5007139, 1053705947, 1053705948, 1053705949];
const DIBUJO = new Set([...IDS_SERRANOS, ...IDS_LLOTJA, ...IDS_MERCAT]);
const COLISION = new Set([...IDS_SERRANOS, ...IDS_MERCAT]); // la Llotja conserva su contorno de OSM como muro
export const excluidoDibujo2 = b => DIBUJO.has(b.id);
export const excluidoColision2 = b => COLISION.has(b.id);
// Polígonos de los monumentos: los locales de OSM que caen dentro no se colocan en fachadas.
export function poligonosMonumento2(zona) {
  return zona.edificios.filter(b => [23377876, 5007139, 9281502].includes(b.id)).map(b => b.p);
}

// ---------- Utilidades de planta ----------
const V = (x, y) => new THREE.Vector2(x, y);

const distSeg = (x, z, ax, az, bx, bz) => {
  const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L2));
  return Math.hypot(x - ax - dx * t, z - az - dz * t);
};

// Quita vértices casi alineados (giro pequeño) o que se apartan poco de la recta de sus vecinos (quiebros).
function simplificar(p, tolGrados = 10, tolDist = 0.8) {
  let q = p.filter((v, i) => { const w = p[(i + 1) % p.length]; return Math.hypot(v[0] - w[0], v[1] - w[1]) > 0.25; });
  for (let cambio = true; cambio && q.length > 3;) {
    cambio = false;
    for (let i = 0; i < q.length; i++) {
      const a = q[(i - 1 + q.length) % q.length], b = q[i], c = q[(i + 1) % q.length];
      let d = Math.abs(Math.atan2(c[1] - b[1], c[0] - b[0]) - Math.atan2(b[1] - a[1], b[0] - a[0]));
      if (d > Math.PI) d = 2 * Math.PI - d;
      if (d < tolGrados * Math.PI / 180 || distSeg(b[0], b[1], a[0], a[1], c[0], c[1]) < tolDist) { q.splice(i, 1); cambio = true; break; }
    }
  }
  return q;
}

// Aristas con normal hacia fuera y ángulo de cara (local: x a lo largo, y arriba, z hacia fuera).
function aristas(p) {
  const out = [];
  for (let i = 0; i < p.length; i++) {
    const A = p[i], B = p[(i + 1) % p.length], dx = B[0] - A[0], dz = B[1] - A[1], L = Math.hypot(dx, dz);
    if (L < 0.3) continue;
    let nx = dz / L, nz = -dx / L;
    const mx = (A[0] + B[0]) / 2, mz = (A[1] + B[1]) / 2;
    if (dentro(mx + nx * 0.15, mz + nz * 0.15, p)) { nx = -nx; nz = -nz; }
    out.push({ A, B, L, mx, mz, nx, nz, ang: Math.atan2(nx, nz) });
  }
  return out;
}
const pseudo = (mx, mz, ang, L) => ({ mx, mz, ang, L, nx: Math.sin(ang), nz: Math.cos(ang) });
// Punto local de una cara en coordenadas del mundo.
const aMundo = (e, x, z) => [e.mx + x * Math.cos(e.ang) + z * Math.sin(e.ang), e.mz - x * Math.sin(e.ang) + z * Math.cos(e.ang)];
const enE = (g, e) => enCara(g, e.mx, e.mz, e.ang, 0);

function esquinasConvexas(p) {
  let a2 = 0; for (let i = 0, j = p.length - 1; i < p.length; j = i++) a2 += (p[j][0] + p[i][0]) * (p[j][1] - p[i][1]);
  const out = [];
  for (let i = 0; i < p.length; i++) {
    const a = p[(i - 1 + p.length) % p.length], b = p[i], c = p[(i + 1) % p.length];
    const ux = b[0] - a[0], uz = b[1] - a[1], vx = c[0] - b[0], vz = c[1] - b[1];
    const cr = ux * vz - uz * vx, giro = Math.abs(Math.atan2(cr, ux * vx + uz * vz));
    if (giro > 0.8 && Math.sign(cr) === -Math.sign(a2)) out.push(b);
  }
  return out;
}

function tapa(p, y) {
  const g = new THREE.ShapeGeometry(new THREE.Shape(p.map(([x, z]) => V(x, -z))));
  g.rotateX(-Math.PI / 2); g.translate(0, y, 0);
  return g;
}
function muro(M, e, y0, y1, col, z = 0) {
  const g = new THREE.PlaneGeometry(e.L, y1 - y0); g.translate(0, (y0 + y1) / 2, z); M.add(col, enE(g, e));
}
// Banda corrida (zócalo, imposta, cornisa); con hueco central opcional (puerta).
function banda(M, e, y, h, d, col, extra = 0, hueco = 0) {
  const L = e.L + extra;
  const trozos = hueco > 0 ? [[-L / 2, -hueco], [hueco, L / 2]] : [[-L / 2, L / 2]];
  for (const [a, b] of trozos) {
    if (b - a < 0.05) continue;
    const g = new THREE.BoxGeometry(b - a, h, d); g.translate((a + b) / 2, y + h / 2, d / 2 - 0.02); M.add(col, enE(g, e));
  }
}
function almenas(M, e, y, h, col, { paso = 1.8, ancho = 1.0, grosor = 0.6, z = 0, corona = false } = {}) {
  const n = Math.max(1, Math.floor(e.L / paso)), ini = -e.L / 2 + (e.L - n * paso) / 2 + paso / 2;
  for (let k = 0; k < n; k++) {
    const x = ini + k * paso;
    const g = new THREE.BoxGeometry(ancho, h, grosor); g.translate(x, y + h / 2, z + grosor / 2 - 0.02); M.add(col, enE(g, e));
    if (corona) { const c = new THREE.ConeGeometry(ancho * 0.5, 0.55, 4); c.rotateY(Math.PI / 4); c.translate(x, y + h + 0.27, z + grosor / 2); M.add(col, enE(c, e)); }
  }
}
// Matacanes: ménsulas bajo un parapeto volado. Devuelve la altura de la parte alta del parapeto.
function matacanes(M, e, y, col, colM = col) {
  for (let x = -e.L / 2 + 0.45; x < e.L / 2 - 0.2; x += 0.9) {
    const g = new THREE.BoxGeometry(0.34, 0.95, 0.8); g.translate(x, y - 0.47, 0.4); M.add(colM, enE(g, e));
  }
  const p = new THREE.BoxGeometry(e.L + 1.4, 1.6, 0.5); p.translate(0, y + 0.8, 0.95); M.add(col, enE(p, e));
  return y + 1.6;
}

// Perfil de un arco (de abajo a la izquierda, por encima, hasta abajo a la derecha).
function perfil(tipo, w, hj, sube = w * 0.5) {
  const pts = [V(-w / 2, 0), V(-w / 2, hj)];
  const N = 10;
  if (tipo === 'medio') for (let i = 1; i < N; i++) { const a = Math.PI - Math.PI * i / N; pts.push(V(Math.cos(a) * w / 2, hj + Math.sin(a) * w / 2)); }
  else if (tipo === 'ojival') {
    for (let i = 1; i <= N / 2; i++) { const a = Math.PI - (Math.PI / 3) * i / (N / 2); pts.push(V(w / 2 + Math.cos(a) * w, hj + Math.sin(a) * w)); }
    for (let i = 1; i < N / 2; i++) { const a = Math.PI / 3 - (Math.PI / 3) * i / (N / 2); pts.push(V(-w / 2 + Math.cos(a) * w, hj + Math.sin(a) * w)); }
  } else { // apuntado rebajado (dos curvas que se encuentran en la clave)
    const q = (t, a, b, c) => (1 - t) * (1 - t) * a + 2 * (1 - t) * t * b + t * t * c;
    for (let i = 1; i <= N / 2; i++) { const t = i / (N / 2); pts.push(V(q(t, -w / 2, -w / 2, 0), q(t, hj, hj + sube * 0.85, hj + sube))); }
    for (let i = 1; i < N / 2; i++) { const t = i / (N / 2); pts.push(V(q(t, 0, w / 2, w / 2), q(t, hj + sube, hj + sube * 0.85, hj))); }
  }
  pts.push(V(w / 2, hj), V(w / 2, 0));
  return pts;
}
const subida = (tipo, w, sube) => tipo === 'medio' ? w / 2 : tipo === 'ojival' ? w * 0.866 : sube;
const hueco = (tipo, w, hj, sube) => new THREE.ShapeGeometry(new THREE.Shape(perfil(tipo, w, hj, sube)));
// Rosca del arco (U invertida de grosor t).
function rosca(tipo, w, hj, t, sube) {
  const fuera = perfil(tipo, w, hj, sube), dentroP = perfil(tipo, w - 2 * t, hj, sube === undefined ? undefined : sube - t * 0.9).reverse();
  return new THREE.ShapeGeometry(new THREE.Shape([...fuera, ...dentroP]));
}
// Pared de L × H con un paso en arco hasta el suelo (forma en U, sin huecos interiores).
function paredConPaso(L, H, perf) {
  return new THREE.ShapeGeometry(new THREE.Shape([V(-L / 2, 0), ...perf, V(L / 2, 0), V(L / 2, H), V(-L / 2, H)]));
}
// Bóveda de un paso: las caras laterales del perfil extruido de z = 0 a z = −D.
function tunel(perf, D) {
  const pos = [];
  for (let i = 0; i < perf.length - 1; i++) {
    const a = perf[i], b = perf[i + 1];
    if (a.y === 0 && b.y === 0) continue;
    pos.push(a.x, a.y, 0, b.x, b.y, 0, b.x, b.y, -D, a.x, a.y, 0, b.x, b.y, -D, a.x, a.y, -D);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
  return g;
}
function escudo(M, e, x, y, z) { // barras de Aragón: oro con cuatro palos rojos
  const b = new THREE.BoxGeometry(1.0, 1.2, 0.12); b.translate(x, y, z); M.add('vidrieraO', enE(b, e));
  for (let k = 0; k < 4; k++) { const s = new THREE.BoxGeometry(0.12, 1.2, 0.14); s.translate(x - 0.33 + k * 0.22, y, z + 0.01); M.add('vidrieraR', enE(s, e)); }
}

// ---------------- Torres de Serranos ----------------
function torresSerranos(todos) {
  const M = new Montaje(), obst = [];
  const yM = 29.0, PISOS = [9.6, 19.2];
  for (const id of [949545054, 949545055]) {
    const b = todos.get(id); if (!b) continue;
    const p = simplificar(b.p, 6, 0.3);
    obst.push(p);
    for (const e of aristas(p)) {
      const abierta = e.nz > 0.55 && e.L > 6; // cara hacia la ciudad: la torre está abierta por detrás
      if (!abierta) {
        muro(M, e, 0, yM, 'serranos');
        banda(M, e, 0, 1.4, 0.55, 'serranosSombra', 0.5);
        for (const y of PISOS) banda(M, e, y, 0.45, 0.35, 'serranosClara', 0.3);
        if (e.L > 3.2) for (const y of [5, 14.2, 23.5]) { const g = new THREE.PlaneGeometry(0.36, 1.7); g.translate(0, y, 0.04); M.add('hueco', enE(g, e)); }
      } else {
        const tramos = [[0, PISOS[0]], [PISOS[0], PISOS[1]], [PISOS[1], yM]];
        for (const [y0, y1] of tramos) {
          const w = e.L - 2.8, h = y1 - y0, sube = Math.min(w * 0.42, h * 0.4), hj = h - 1.0 - sube;
          const perf = perfil('apuntado', w, hj, sube);
          const g = paredConPaso(e.L, h, perf); g.translate(0, y0, 0); M.add('serranos', enE(g, e));
          const r = rosca('apuntado', w + 0.6, hj, 0.5, sube + 0.3); r.translate(0, y0, 0.05); M.add('serranosClara', enE(r, e));
        }
        for (const y of PISOS) { const g = new THREE.BoxGeometry(e.L, 0.6, 0.4); g.translate(0, y - 0.3, 0.18); M.add('serranosClara', enE(g, e)); }
      }
      const yP = matacanes(M, e, yM, 'serranos', 'serranosSombra');
      almenas(M, e, yP, 1.35, 'serranos', { paso: 1.9, ancho: 1.05, grosor: 0.5, z: 0.7 });
    }
    for (const y of PISOS) M.add('serranosSombra', tapa(p, y));
    M.add('serranosSombra', tapa(p, yM + 0.6));
  }

  // Cuerpo central con la puerta: su frente exterior es el tramo norte de la pieza 1287040282 de OSM.
  const tira = todos.get(1287040282);
  if (tira) {
    const fr = aristas(tira.p).filter(e => e.nz < 0).sort((a, b) => b.L - a.L)[0];
    const L = fr.L + 1.2, D = 11, H = 21.6, paso = 4.6, hjP = 4.4, subeP = 2.5;
    const e = pseudo(fr.mx, fr.mz, fr.ang, L);
    const perf = perfil('apuntado', paso, hjP, subeP);
    M.add('serranos', enE(paredConPaso(L, H, perf), e));
    const sur = paredConPaso(L, H, perf); sur.translate(0, 0, -D); M.add('serranos', enE(sur, e));
    M.add('serranosSombra', enE(tunel(perf, D), e));
    const techo = new THREE.PlaneGeometry(L, D); techo.rotateX(-Math.PI / 2); techo.translate(0, H, -D / 2); M.add('serranosSombra', enE(techo, e));
    // Arquivoltas, puertas de madera abiertas y escudos.
    for (let k = 0; k < 3; k++) { const r = rosca('apuntado', paso + 0.9 + k * 0.9, hjP, 0.45, subeP + 0.45 + k * 0.45); r.translate(0, 0, 0.04 + k * 0.015); M.add(k % 2 ? 'serranos' : 'serranosClara', enE(r, e)); }
    for (const s of [-1, 1]) { const h = new THREE.BoxGeometry(0.14, hjP + 1.2, 2.2); h.translate(s * (paso / 2 - 0.1), (hjP + 1.2) / 2, -1.3); M.add('madera', enE(h, e)); }
    escudo(M, e, -3.4, 8.6, 0.12); escudo(M, e, 3.4, 8.6, 0.12);
    banda(M, e, 0, 1.4, 0.55, 'serranosSombra', 0, paso / 2 + 0.05);
    // Panel de tracería gótica sobre la puerta (arquerías ciegas con pináculos).
    const fondo = new THREE.BoxGeometry(9.8, 7.4, 0.3); fondo.translate(0, 13.9, 0.15); M.add('serranosSombra', enE(fondo, e));
    for (let i = 0; i <= 6; i++) {
      const x = -4.8 + i * 1.6;
      const bar = new THREE.BoxGeometry(0.2, 7.4, 0.22); bar.translate(x, 13.9, 0.38); M.add('serranosClara', enE(bar, e));
      const pin = pinaculo(1.7, 0.3); pin.translate(x, 17.6, 0.38); M.add('serranosClara', enE(pin, e));
      if (i < 6) {
        const r = rosca('ojival', 1.4, 3.9, 0.16); r.translate(x + 0.8, 10.6, 0.36); M.add('serranosClara', enE(r, e));
        const c = new THREE.RingGeometry(0.22, 0.36, 12); c.translate(x + 0.8, 16.3, 0.36); M.add('serranosClara', enE(c, e));
      }
    }
    banda(M, e, 17.6, 0.4, 0.55, 'serranosClara');
    banda(M, e, 9.7, 0.4, 0.5, 'serranosClara');
    for (const cara of [e, pseudo(...aMundo(e, 0, -D), e.ang + Math.PI, L)]) {
      const yP = matacanes(M, cara, H - 1.4, 'serranos', 'serranosSombra');
      almenas(M, cara, yP, 1.35, 'serranos', { paso: 1.9, ancho: 1.05, grosor: 0.5, z: 0.7 });
    }
    // Colisión: dos macizos a los lados del paso.
    for (const s of [-1, 1]) {
      const a = s * L / 2, b = s * (paso / 2);
      obst.push([aMundo(e, a, 0.2), aMundo(e, b, 0.2), aMundo(e, b, -D - 0.2), aMundo(e, a, -D - 0.2)]);
    }
  }
  return { grupo: M.grupo('Torres de Serranos'), obstaculos: obst };
}

// ---------------- Llotja de la Seda ----------------
function ventanaGotica(M, e, x, y, w = 1.7, hj = 4.4) {
  const h = hueco('ojival', w, hj); h.translate(x, y, 0.05); M.add('hueco', enE(h, e));
  const r = rosca('ojival', w + 0.6, hj, 0.3); r.translate(x, y, 0.04); M.add('llotjaClara', enE(r, e));
  const m = new THREE.BoxGeometry(0.14, hj, 0.1); m.translate(x, y + hj / 2, 0.08); M.add('llotjaClara', enE(m, e));
  const c = new THREE.RingGeometry(0.22, 0.36, 12); c.translate(x, y + hj + w * 0.45, 0.08); M.add('llotjaClara', enE(c, e));
  const s = new THREE.BoxGeometry(w + 0.7, 0.25, 0.4); s.translate(x, y - 0.1, 0.18); M.add('llotjaClara', enE(s, e));
}
function portadaLlotja(M, e) {
  for (let k = 5; k >= 0; k--) {
    const w = 3.0 + k * 0.62, g = k === 0 ? hueco('ojival', w, 4.2) : rosca('ojival', w, 4.2, 0.33);
    g.translate(0, 0, 0.03 + (5 - k) * 0.012); M.add(k === 0 ? 'hueco' : k % 2 ? 'llotjaClara' : 'llotja', enE(g, e));
  }
  const P = (g, x = 0, y = 0, z = 0) => { g.translate(x, y, z); return enE(g, e); };
  M.add('llotjaClara', P(new THREE.BoxGeometry(0.45, 4.2, 0.45), 0, 2.1, 0.3));
  estatuaEn(M, P, 0, 4.2, 0.4, 1.4);
  // Alfiz rectangular, escudo y pináculos.
  M.add('llotjaClara', P(new THREE.BoxGeometry(7.8, 0.35, 0.3), 0, 10.6, 0.15));
  for (const s of [-1, 1]) {
    M.add('llotjaClara', P(new THREE.BoxGeometry(0.35, 10.6, 0.3), s * 3.9, 5.3, 0.15));
    M.add('llotjaClara', P(pinaculo(2.4, 0.42), s * 3.9, 10.75, 0.15));
  }
  escudo(M, e, 0, 11.9, 0.12);
  // Estatuas en las jambas.
  for (const s of [-1, 1]) for (let i = 0; i < 2; i++) {
    const x = s * (2.1 + i * 0.75);
    M.add('llotjaSombra', P(new THREE.BoxGeometry(0.4, 1.9, 0.4), x, 0.95, 0.2 + i * 0.1));
    estatuaEn(M, P, x, 1.9, 0.2 + i * 0.1, 1.3);
  }
}

function llotja(todos) {
  const M = new Montaje();
  const g = id => { const b = todos.get(id); return b ? simplificar(b.p, 8) : null; };
  const sala = g(1283251062), torre = g(1283251059), cons = g(1283251060), pati = g(1283251061);
  const hS = 17.2;
  if (sala) {
    for (const e of aristas(sala)) {
      muro(M, e, 0, hS, 'llotja');
      banda(M, e, 0, 0.9, 0.4, 'llotjaSombra', 0.3);
      banda(M, e, hS - 0.5, 0.5, 0.45, 'llotjaClara', 0.3);
      banda(M, e, hS, 0.9, 0.5, 'llotja', 0.3);
      almenas(M, e, hS + 0.9, 1.0, 'llotja', { paso: 1.5, ancho: 0.8, grosor: 0.5, corona: true });
      for (let x = -e.L / 2 + 2; x < e.L / 2 - 1; x += 4.4) { const b = new THREE.BoxGeometry(0.35, 0.35, 1.4); b.translate(x, hS - 1.1, 0.65); M.add('llotjaSombra', enE(b, e)); }
      if (e.L < 5) continue;
      const portal = e.L > 14 && !(pati && dentro(e.mx + e.nx * 3, e.mz + e.nz * 3, pati));
      const n = Math.max(1, Math.round(e.L / 7.2)), paso = e.L / n;
      for (let i = 0; i < n; i++) {
        const x = -e.L / 2 + paso * (i + 0.5);
        if (portal && Math.abs(x) < 4.6) continue;
        ventanaGotica(M, e, x, 6.4);
      }
      if (portal) portadaLlotja(M, e);
    }
    M.add('llotjaSombra', tapa(sala, hS));
    for (const [x, z] of esquinasConvexas(sala)) {
      const t = prisma(8, 1.0, 0, hS + 2.8); t.translate(x, 0, z); M.add('llotjaClara', t);
      const c = new THREE.ConeGeometry(1.08, 1.8, 8); c.translate(x, hS + 2.8 + 0.9, z); M.add('llotja', c);
    }
  }
  if (torre) {
    const hT = 25;
    for (const e of aristas(torre)) {
      muro(M, e, 0, hT, 'llotja');
      for (const y of [6.5, 12.5, 18.5]) banda(M, e, y, 0.35, 0.3, 'llotjaClara', 0.2);
      if (e.L > 3.5) {
        for (const y of [14, 20]) { const h = hueco('ojival', 0.9, 1.6); h.translate(0, y, 0.05); M.add('hueco', enE(h, e)); }
        const v = new THREE.PlaneGeometry(0.6, 1.2); v.translate(0, 8.4, 0.05); M.add('hueco', enE(v, e));
      }
      banda(M, e, hT, 0.8, 0.45, 'llotja', 0.3);
      almenas(M, e, hT + 0.8, 1.0, 'llotja', { paso: 1.5, ancho: 0.8, grosor: 0.45, corona: true });
    }
    M.add('llotjaSombra', tapa(torre, hT));
  }
  if (cons) {
    const hC = 19.5;
    for (const e of aristas(cons)) {
      muro(M, e, 0, hC, 'llotja');
      banda(M, e, 0, 0.9, 0.4, 'llotjaSombra', 0.3);
      banda(M, e, 12.4, 0.4, 0.35, 'llotjaClara', 0.2);
      banda(M, e, hC - 0.45, 0.45, 0.45, 'llotjaClara', 0.3);
      banda(M, e, hC, 0.8, 0.45, 'llotja', 0.3);
      almenas(M, e, hC + 0.8, 0.9, 'llotja', { paso: 1.5, ancho: 0.8, grosor: 0.45, corona: true });
      if (e.L < 4) continue;
      const n = Math.max(1, Math.round(e.L / 3.4)), paso = e.L / n;
      for (let i = 0; i < n; i++) {
        const x = -e.L / 2 + paso * (i + 0.5);
        const v = new THREE.PlaneGeometry(1.1, 1.8); v.translate(x, 3.3, 0.05); M.add('hueco', enE(v, e));
        const h1 = hueco('medio', 1.1, 1.4); h1.translate(x, 7.6, 0.05); M.add('hueco', enE(h1, e));
        // Galería de arcos del último piso y medallones con bustos.
        const h2 = hueco('medio', Math.min(1.9, paso - 0.5), 2.1); h2.translate(x, 13.2, 0.05); M.add('hueco', enE(h2, e));
        const col = new THREE.BoxGeometry(0.26, 3.2, 0.26); col.translate(x - paso / 2, 14.4, 0.15); M.add('llotjaClara', enE(col, e));
        const md = new THREE.CircleGeometry(0.5, 16); md.translate(x, 17.7, 0.05); M.add('llotjaClara', enE(md, e));
        const bu = new THREE.CircleGeometry(0.3, 12); bu.translate(x, 17.7, 0.07); M.add('llotjaSombra', enE(bu, e));
      }
    }
    M.add('llotjaSombra', tapa(cons, hC));
  }
  if (pati) for (const e of aristas(pati)) {
    muro(M, e, 0, 4.6, 'llotja');
    almenas(M, e, 4.6, 0.7, 'llotja', { paso: 1.3, ancho: 0.6, grosor: 0.4, corona: true });
  }
  return { grupo: M.grupo('Llotja de la Seda') };
}

// ---------------- Mercat Central ----------------
// Categorías de los puestos del mercado (las mercancías se dibujan con sus colores).
const PUESTOS = [
  ['m_fruta', 'Fruites', ['fruta1', 'fruta2', 'fruta3', 'fruta4']],
  ['m_verdura', 'Verdures', ['fruta3', 'fruta2', 'ceramicaV', 'fruta4']],
  ['m_peix', 'Peix i marisc', ['peix', 'blanco', 'fruta2', 'peix']],
  ['m_carn', 'Carns', ['carn', 'fruta2', 'carn', 'blanco']],
  ['m_embotit', 'Embotits', ['carn', 'madera', 'fruta2', 'piedraSombra']],
  ['m_olives', 'Olives i salaons', ['ceramicaV', 'madera', 'fruta3', 'hueco']],
  ['m_secs', 'Fruits secs', ['madera', 'piedra', 'fruta4', 'piedraSombra']],
  ['m_orxata', 'Orxateria', ['blanco', 'piedraClara', 'fruta4', 'blanco']],
  ['m_especies', 'Espècies', ['fruta2', 'fruta1', 'fruta4', 'madera']],
  ['m_forn', 'Forn', ['piedra', 'piedraClara', 'madera', 'fruta4']],
  ['m_formatge', 'Formatges', ['fruta4', 'piedraClara', 'fruta4', 'blanco']],
  ['m_arros', 'Arròs i llegums', ['piedraClara', 'blanco', 'madera', 'fruta4']],
];
const NOMS = ['Amparo', 'Vicent', 'Rosa', 'Pepe', 'Lola', 'Toni', 'Maria', 'Quique', 'Neus', 'Pau', 'Carme', 'Ximo', 'Empar', 'Batiste', 'Fina', 'Rafa', 'Teresa', 'Paco', 'Lluïsa', 'Jaume', 'Pilar', 'Manolo', 'Consuelo', 'Salva'];

function areaCentro(p) {
  let a = 0, cx = 0, cz = 0;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const f = p[j][0] * p[i][1] - p[i][0] * p[j][1]; a += f; cx += (p[j][0] + p[i][0]) * f; cz += (p[j][1] + p[i][1]) * f;
  }
  return [cx / (3 * a), cz / (3 * a)];
}
function distBorde(x, z, p) {
  let d = Infinity;
  for (let i = 0; i < p.length; i++) {
    const a = p[i], b = p[(i + 1) % p.length], dx = b[0] - a[0], dz = b[1] - a[1], L2 = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / L2));
    d = Math.min(d, Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t));
  }
  return d;
}

function cotorra(M, x, y, z) {
  const cuerpo = new THREE.IcosahedronGeometry(0.5, 1); cuerpo.scale(0.62, 0.7, 1.15); cuerpo.translate(x, y + 0.6, z); M.add('cotorra', cuerpo);
  const cabeza = new THREE.IcosahedronGeometry(0.34, 1); cabeza.translate(x, y + 1.05, z + 0.42); M.add('cotorra', cabeza);
  const pico = new THREE.ConeGeometry(0.12, 0.32, 6); pico.rotateX(Math.PI / 2 + 0.5); pico.translate(x, y + 0.98, z + 0.78); M.add('pico', pico);
  const cola = new THREE.BoxGeometry(0.26, 0.08, 1.1); cola.rotateX(-0.45); cola.translate(x, y + 0.35, z - 0.85); M.add('cotorra', cola);
  for (const s of [-1, 1]) { const ala = new THREE.BoxGeometry(0.08, 0.5, 0.8); ala.rotateX(-0.3); ala.translate(x + s * 0.33, y + 0.62, z - 0.05); M.add('ceramicaA', ala); }
}
function peixEspasa(M, x, y, z) {
  const cuerpo = new THREE.CapsuleGeometry(0.28, 1.5, 4, 10); cuerpo.rotateX(Math.PI / 2); cuerpo.translate(x, y + 0.5, z); M.add('peix', cuerpo);
  const espasa = new THREE.ConeGeometry(0.08, 1.4, 6); espasa.rotateX(Math.PI / 2); espasa.translate(x, y + 0.52, z + 1.75); M.add('peix', espasa);
  const aleta = new THREE.ConeGeometry(0.4, 0.8, 3); aleta.scale(0.2, 1, 1); aleta.translate(x, y + 1.0, z - 0.1); M.add('ceramicaA', aleta);
  const cola = new THREE.ConeGeometry(0.45, 0.6, 3); cola.scale(0.2, 1, 1); cola.rotateX(Math.PI / 2); cola.translate(x, y + 0.5, z - 1.25); M.add('ceramicaA', cola);
}
function cupula(M, x, z, y0, r, lados, colTambor, colCupula, remate) {
  const tambor = prisma(lados, r, y0, y0 + r * 0.7); tambor.translate(x, 0, z); M.add(colTambor, tambor);
  for (let k = 0; k < lados; k++) {
    const a = (k + 0.5) * Math.PI * 2 / lados, ri = r * Math.cos(Math.PI / lados) + 0.02;
    const v = new THREE.CircleGeometry(r * 0.13, 14); v.translate(0, 0, 0);
    M.add('vidrioMercat', enCara(v, x + Math.sin(a) * ri, z + Math.cos(a) * ri, a, y0 + r * 0.38));
  }
  const corn = prisma(lados, r + 0.35, y0 + r * 0.7, y0 + r * 0.7 + 0.45); corn.translate(x, 0, z); M.add('blanco', corn);
  const yc = y0 + r * 0.7 + 0.45;
  const ochavada = lados < 16;
  const cupG = new THREE.SphereGeometry(r, ochavada ? lados : 24, ochavada ? 8 : 10, ochavada ? Math.PI / lados : 0, Math.PI * 2, 0, Math.PI / 2);
  cupG.scale(1, 1.05, 1); cupG.translate(x, yc, z); M.add(colCupula, cupG);
  for (let k = 0; k < 8; k++) {
    const n = new THREE.TorusGeometry(r + 0.04, 0.11, 4, 14, Math.PI / 2); n.scale(1, 1.05, 1); n.rotateY(k * Math.PI / 4); n.translate(x, yc, z); M.add('blanco', n);
  }
  const lin = prisma(8, r * 0.17, yc + r * 1.03, yc + r * 1.03 + 1.6); lin.translate(x, 0, z); M.add('blanco', lin);
  const cap = new THREE.ConeGeometry(r * 0.2, 0.9, 8); cap.translate(x, yc + r * 1.03 + 2.05, z); M.add(colCupula, cap);
  const vara = new THREE.CylinderGeometry(0.05, 0.05, 1.6, 5); vara.translate(x, yc + r * 1.03 + 3.1, z); M.add('hierro', vara);
  remate(M, x, yc + r * 1.03 + 3.4, z);
}

function mercatCentral(todos, zona) {
  const b = todos.get(5007139); if (!b) return null;
  const M = new Montaje(), T = new Montaje(); // T: cubierta de cristal (no arroja sombra: el interior queda luminoso)
  const p = simplificar(b.p, 8);
  const hM = 11, wP = 4.4, hjP = 3.6;
  const obst = [], postes = [], puertas = [];
  const otros = zona.edificios.filter(o => o.id !== b.id && Math.hypot(...[centro(o.p)[0] - centro(p)[0], centro(o.p)[1] - centro(p)[1]]) < 140);
  const libreFuera = (x, z) => !otros.some(o => dentro(x, z, o.p));

  for (const e of aristas(p)) {
    const puerta = e.L > 9 && libreFuera(e.mx + e.nx * 4, e.mz + e.nz * 4);
    const gap = puerta ? wP / 2 + 0.05 : 0;
    if (puerta) {
      const perf = perfil('medio', wP, hjP);
      M.add('mercat', enE(paredConPaso(e.L, hM, perf), e));
      const r = rosca('medio', wP + 1.1, hjP, 0.55); r.translate(0, 0, 0.05); M.add('ceramicaA', enE(r, e));
      const ro = new THREE.RingGeometry(1.0, 1.35, 20); ro.translate(0, 7.9, 0.06); M.add('blanco', enE(ro, e));
      const rv = new THREE.CircleGeometry(1.0, 20); rv.translate(0, 7.9, 0.05); M.add('vidrioMercat', enE(rv, e));
      // Colisión: los dos tramos de muro a los lados de la puerta.
      const sA = ((e.B[0] - e.A[0]) * e.nz - (e.B[1] - e.A[1]) * e.nx) > 0 ? -1 : 1; // lado local de A
      obst.push([e.A, aMundo(e, sA * gap, 0)], [aMundo(e, -sA * gap, 0), e.B]);
      puertas.push({ x: e.mx, z: e.mz, nx: e.nx, nz: e.nz });
    } else { muro(M, e, 0, hM, 'mercat'); obst.push([e.A, e.B]); }
    banda(M, e, 0, 1.1, 0.35, 'mercatZocalo', 0.2, gap);
    banda(M, e, 9.2, 0.95, 0.32, 'ceramicaA', 0.2);
    for (let x = -e.L / 2 + 0.6; x < e.L / 2 - 0.3; x += 1.2) {
      const d = new THREE.BoxGeometry(0.42, 0.42, 0.06); d.rotateZ(Math.PI / 4); d.translate(x, 9.67, 0.33);
      M.add(Math.round(x / 1.2) % 2 ? 'ceramicaV' : 'ceramicaO', enE(d, e));
    }
    banda(M, e, hM - 0.3, 0.55, 0.65, 'blanco', 0.4);
    if (e.L < 3.5) continue;
    const n = Math.max(1, Math.round(e.L / 5.6)), paso = e.L / n;
    for (let i = 0; i <= n; i++) {
      const x = -e.L / 2 + paso * i;
      if (Math.abs(x) < gap + 0.5) continue;
      const pl = new THREE.BoxGeometry(0.85, hM - 0.3, 0.32); pl.translate(x, (hM - 0.3) / 2, 0.14); M.add('mercatLadrillo', enE(pl, e));
      const bola = new THREE.IcosahedronGeometry(0.36, 1); bola.translate(x, hM + 0.6, 0.15); M.add('ceramicaO', enE(bola, e));
    }
    for (let i = 0; i < n; i++) {
      const x = -e.L / 2 + paso * (i + 0.5), w = Math.min(2.8, paso - 1.4);
      if (Math.abs(x) < gap + w / 2 + 0.3 || w < 1) continue;
      const v = hueco('medio', w, 2.9); v.translate(x, 4.4, 0.05); M.add('vidrioMercat', enE(v, e));
      const r = rosca('medio', w + 0.4, 2.9, 0.2); r.translate(x, 4.4, 0.06); M.add('blanco', enE(r, e));
      const m = new THREE.BoxGeometry(0.1, 2.9 + w / 2, 0.08); m.translate(x, 4.4 + (2.9 + w / 2) / 2, 0.08); M.add('blanco', enE(m, e));
      const t = new THREE.BoxGeometry(w, 0.1, 0.08); t.translate(x, 5.9, 0.08); M.add('blanco', enE(t, e));
    }
  }

  // Cubierta de cristal con lucernarios a dos aguas siguiendo la dirección de la nave.
  T.add('cristal', tapa(p, hM));
  const ar = aristas(p).sort((a, b2) => b2.L - a.L)[0];
  const ux = (ar.B[0] - ar.A[0]) / ar.L, uz = (ar.B[1] - ar.A[1]) / ar.L, vx = -uz, vz = ux;
  const [cx, cz] = areaCentro(p);
  let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
  for (const [x, z] of p) { const u = (x - cx) * ux + (z - cz) * uz, v = (x - cx) * vx + (z - cz) * vz; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
  const angU = Math.atan2(ux, uz);
  for (let v = v0 + 6; v < v1 - 4; v += 8) {
    let ini = null;
    for (let u = u0; u <= u1 + 1; u += 1) {
      const x = cx + ux * u + vx * v, z = cz + uz * u + vz * v;
      const ok = u <= u1 && dentro(x, z, p) && distBorde(x, z, p) > 2.6;
      if (ok && ini === null) ini = u;
      if (!ok && ini !== null) {
        const Lr = u - 1 - ini;
        if (Lr > 4) {
          const um = (ini + u - 1) / 2, mx = cx + ux * um + vx * v, mz = cz + uz * um + vz * v;
          const sh = new THREE.Shape([V(-2.6, 0), V(0, 2.0), V(2.6, 0)]);
          const g = new THREE.ExtrudeGeometry(sh, { depth: Lr, bevelEnabled: false }); g.translate(0, 0, -Lr / 2);
          g.rotateY(angU); g.translate(mx, hM, mz); T.add('cristal', g);
          const cresta = new THREE.BoxGeometry(0.14, 0.14, Lr); cresta.translate(0, 2.0, 0); cresta.rotateY(angU); cresta.translate(mx, hM, mz); M.add('hierro', cresta);
        }
        ini = null;
      }
    }
  }
  // Cúpula principal (cotorra) y cúpula de la pescadería (pez espada), al oeste.
  const base = prisma(16, 10.4, hM + 0.08, hM + 3.2); base.translate(cx, 0, cz); M.add('mercatLadrillo', base);
  const baseC = prisma(16, 10.9, hM + 3.2, hM + 3.7); baseC.translate(cx, 0, cz); M.add('blanco', baseC);
  cupula(M, cx, cz, hM + 3.7, 9.2, 16, 'mercat', 'ceramicaA', cotorra);
  const oeste = p.filter(([x]) => x < Math.min(...p.map(q => q[0])) + 22);
  const [ox, oz] = centro(oeste), fx = ox + (cx - ox) * 0.42, fz = oz + (cz - oz) * 0.42;
  const baseP = prisma(8, 7.4, hM + 0.08, hM + 2.2); baseP.translate(fx, 0, fz); M.add('mercatLadrillo', baseP);
  cupula(M, fx, fz, hM + 2.2, 6.6, 8, 'mercat', 'ceramicaV', peixEspasa);

  // Puestos por dentro: rejilla a lo largo de la nave, dejando pasillos centrales y hacia las puertas.
  const puestos = [];
  const rnd = azar(1928);
  const reales = (zona.locales || []).filter(l => dentro(l.x, l.z, b.p));
  const angV = Math.atan2(vx, vz);
  let k = 0;
  for (let u = u0 + 3; u < u1 - 2; u += 7.0) for (let v = v0 + 3; v < v1 - 2; v += 6.0) {
    if (Math.abs(u) < 2.2 || Math.abs(v) < 2.0) continue;
    const x = cx + ux * u + vx * v, z = cz + uz * u + vz * v;
    if (!dentro(x, z, p) || distBorde(x, z, p) < 3.4) continue;
    if (Math.hypot(x - fx, z - fz) < 3.5) continue;
    if (puertas.some(d => distSeg(x, z, d.x, d.z, d.x - d.nx * 16, d.z - d.nz * 16) < 2.8)) continue;
    const mira = (Math.round((v - v0) / 6.0) % 2) ? angV : angV + Math.PI;
    const [cat, rotulo, colores] = PUESTOS[k % PUESTOS.length];
    const real = reales[k];
    const nombre = real ? real.nombre : `${rotulo} ${NOMS[Math.floor(rnd() * NOMS.length)]}`;
    const grupoP = real ? (real.clase === 'pub' ? 'bar' : real.clase === 'greengrocer' ? 'm_fruta' : 'm_secs') : cat;
    k++;
    const P = (g, gx = 0, gy = 0, gz = 0) => { g.translate(gx, gy, gz); return enCara(g, x, z, mira, 0); };
    // Mostrador delante, hueco para el vendedor y estantería detrás.
    M.add('blanco', P(new THREE.BoxGeometry(2.7, 1.0, 0.8), 0, 0.5, 0.4));
    M.add(colores[0], P(new THREE.BoxGeometry(2.72, 0.24, 0.82), 0, 0.86, 0.4));
    M.add('madera', P(new THREE.BoxGeometry(2.7, 1.7, 0.4), 0, 0.85, -0.95));
    for (let i = 0; i < 8; i++) {
      const g = new THREE.IcosahedronGeometry(0.15 + rnd() * 0.07, 1);
      M.add(colores[i % colores.length], P(g, -1.1 + (i % 4) * 0.72 + rnd() * 0.1, 1.12, (i < 4 ? 0.6 : 0.25)));
      const h = new THREE.IcosahedronGeometry(0.14, 1);
      M.add(colores[(i + 1) % colores.length], P(h, -1.1 + (i % 4) * 0.72, 1.85 + (i < 4 ? 0 : -0.55), -0.72));
    }
    for (const s of [-1, 1]) M.add('hierro', P(new THREE.CylinderGeometry(0.04, 0.04, 2.9, 5), s * 1.25, 1.45, -1.12));
    M.add('hierro', P(new THREE.BoxGeometry(2.46, 0.56, 0.05), 0, 2.55, -1.15)); // trasera del rótulo
    postes.push({ x, z, r: 1.35 });
    const nx = Math.sin(mira), nz = Math.cos(mira);
    puestos.push({ x: x + nx * 1.5, z: z + nz * 1.5, nx, nz, nombre, clase: 'mercado', grupo: grupoP,
      cartel: { x: x - nx * 1.12, z: z - nz * 1.12, y: 2.55, ang: mira, w: 2.4, h: 0.5 },
      vendedor: { x: x - nx * 0.38, z: z - nz * 0.38, ang: mira }, centro: { x, z } });
  }
  const gr = new THREE.Group(); gr.name = 'Mercat Central';
  gr.add(M.grupo('Mercat'));
  // Cristal claro sin sombrear: desde dentro se ve luminoso, como la nave real.
  const cristal = new THREE.MeshBasicNodeMaterial({ color: new THREE.Color(C.cristal), side: THREE.DoubleSide });
  const cub = T.grupo('Cubierta'); cub.traverse(o => { if (o.isMesh) { o.castShadow = false; o.material = cristal; } }); gr.add(cub);
  return { grupo: gr, obstaculos: obst, postes, puestos };
}

export function crearMonumentos2(zona) {
  const todos = new Map([...zona.edificios, ...zona.partes].map(b => [b.id, b]));
  const grupo = new THREE.Group(); grupo.name = 'monumentos oeste y norte';
  const obstaculos = [], postes = [], puestos = [];
  const ser = torresSerranos(todos); grupo.add(ser.grupo); obstaculos.push(...ser.obstaculos);
  grupo.add(llotja(todos).grupo);
  const mer = mercatCentral(todos, zona);
  if (mer) { grupo.add(mer.grupo); obstaculos.push(...mer.obstaculos); postes.push(...mer.postes); puestos.push(...mer.puestos); }
  return { grupo, obstaculos, postes, puestos };
}
