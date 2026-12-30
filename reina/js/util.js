// Utilidades comunes del prototipo de la Plaça de la Reina.
import * as THREE from '../lib/three.js';

export const R = 'recursos/';
// Color medio (lineal) de cada textura de color: sirve para «normalizar» el detalle y teñirlo con la ortofoto o el tinte.
export const MEDIAS = { losa: [0.073, 0.074, 0.075], asfalto: [0.103, 0.1, 0.089], cesped: [0.316, 0.232, 0.099], enlucido: [0.207, 0.167, 0.095], sillar: [0.294, 0.239, 0.14], teja: [0.29, 0.077, 0.02] };

const cargador = new THREE.TextureLoader();
let maxAniso = 8;
export function fijarAnisotropia(n) { maxAniso = n; }

export function textura(url, { color = false, repetir = true, flipY = true } = {}) {
  return new Promise((ok, mal) => cargador.load(url, t => {
    t.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    if (repetir) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = maxAniso;
    t.flipY = flipY;
    t.needsUpdate = true;
    ok(t);
  }, undefined, mal));
}

// Textura de Poly Haven para el modo realista (se carga en segundo plano) y su color medio lineal,
// para usarla como «detalle» que multiplica el color propio de cada superficie sin cambiarlo.
const cargadorYa = new THREE.TextureLoader();
export const MEDIA_PH = { painted_plaster_wall: [0.414, 0.373, 0.357], large_floor_tiles_02: [0.182, 0.185, 0.173], asphalt_02: [0.102, 0.101, 0.088], leafy_grass: [0.316, 0.232, 0.099] };
export function texturaPH(nombre, mapa = 'diff') {
  const t = cargadorYa.load(`texturas/ph/${nombre}_${mapa}.jpg`);
  t.colorSpace = mapa === 'diff' ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = maxAniso;
  return t;
}
// Juego PBR de Poly Haven reducido: color, normal (OpenGL) y ARM (oclusión, rugosidad, metal).
export async function pbr(nombre) {
  const [color, normal, arm] = await Promise.all([
    textura(`${R}tex/${nombre}_color.jpg`, { color: true }),
    textura(`${R}tex/${nombre}_normal.jpg`),
    textura(`${R}tex/${nombre}_arm.jpg`),
  ]);
  return { color, normal, arm, media: MEDIAS[nombre] };
}

// Generador pseudoaleatorio con semilla (para que el mundo sea siempre igual).
export function azar(semilla) { let s = (Math.abs(semilla | 0) % 2147483646) + 1; return () => (s = s * 16807 % 2147483647) / 2147483647; }

export function dentro(x, z, p) {
  let c = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const xi = p[i][0], zi = p[i][1], xj = p[j][0], zj = p[j][1];
    if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) c = !c;
  }
  return c;
}
export function centro(p) { let x = 0, z = 0; for (const q of p) { x += q[0]; z += q[1]; } return [x / p.length, z / p.length]; }
export function caja(p) { let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity; for (const [x, z] of p) { if (x < a) a = x; if (z < b) b = z; if (x > c) c = x; if (z > d) d = z; } return [a, b, c, d]; }

// Rejilla espacial sencilla para consultar polígonos o segmentos cercanos.
export class Rejilla {
  constructor(tam = 20) { this.t = tam; this.m = new Map(); }
  clave(i, j) { return i * 100003 + j; }
  meter(obj, [x0, z0, x1, z1]) {
    const t = this.t;
    for (let i = Math.floor(x0 / t); i <= Math.floor(x1 / t); i++)
      for (let j = Math.floor(z0 / t); j <= Math.floor(z1 / t); j++) {
        const k = this.clave(i, j); let l = this.m.get(k); if (!l) this.m.set(k, l = []); l.push(obj);
      }
  }
  cerca(x, z, r = 0) {
    const t = this.t, out = new Set();
    for (let i = Math.floor((x - r) / t); i <= Math.floor((x + r) / t); i++)
      for (let j = Math.floor((z - r) / t); j <= Math.floor((z + r) / t); j++) {
        const l = this.m.get(this.clave(i, j)); if (l) for (const o of l) out.add(o);
      }
    return out;
  }
}

export function mezclarGeometrias(lista) {
  const g = THREE.mergeGeometries(lista, false);
  for (const x of lista) x.dispose();
  return g;
}

// ---------- Estilo de dibujos animados ----------
// Rampa de luz de 3 tonos (sombra, medio, luz) para el sombreado «cel».
let rampa = null;
export function rampaToon() {
  if (rampa) return rampa;
  const d = new Uint8Array([84, 80, 100, 255, 168, 164, 178, 255, 255, 255, 255, 255]); // tonos de sombra algo violetas
  rampa = new THREE.DataTexture(d, 3, 1, THREE.RGBAFormat);
  rampa.minFilter = rampa.magFilter = THREE.NearestFilter;
  rampa.generateMipmaps = false; rampa.needsUpdate = true;
  return rampa;
}
// Estilo de la ciudad: realista (materiales físicos con luz suave) o de dibujo (3 tonos).
let REALISTA = false;
export const fijarRealista = v => { REALISTA = !!v; };
export const esRealista = () => REALISTA;
// Material de la ciudad: color (o nodo TSL) con sombreado de 3 tonos en dibujo, o material físico mate en realista.
export function toon(color, extra = {}) {
  const m = REALISTA ? new THREE.MeshStandardNodeMaterial({ roughness: 0.88, metalness: 0, ...extra }) : new THREE.MeshToonNodeMaterial({ gradientMap: rampaToon(), ...extra });
  if (color && color.isNode) m.colorNode = color; else m.color = new THREE.Color(color ?? '#ffffff');
  return m;
}
