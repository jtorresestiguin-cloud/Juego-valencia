// Árboles para el modo realista: copas de tarjetas con ramilletes de hojas recortados (como en los juegos),
// con las normales hacia fuera de la copa para que se iluminen como un volumen; corteza de Poly Haven.
import * as THREE from '../lib/three.js';
import { azar, texturaPH } from './util.js';

const { texture, uv, vec3, vec2, mix, hash, instanceIndex, positionLocal, attribute, float, normalMap } = THREE.TSL;

// Atlas 2×2 de ramilletes: 0-1 hoja ancha (plátano, ficus), 2 naranjo con naranjas, 3 hoja pequeña.
let atlas = null;
function texturaHojas() {
  if (atlas) return atlas;
  const N = 512, c = document.createElement('canvas'); c.width = c.height = N * 2;
  const x = c.getContext('2d');
  const r = azar(91);
  const hoja = (cx, cy, largo, ancho, ang, col) => {
    x.save(); x.translate(cx, cy); x.rotate(ang);
    x.beginPath(); x.moveTo(0, 0);
    x.quadraticCurveTo(largo * 0.45, -ancho, largo, 0); x.quadraticCurveTo(largo * 0.45, ancho, 0, 0);
    x.fillStyle = col; x.fill();
    x.strokeStyle = 'rgba(20,35,10,0.35)'; x.lineWidth = 1; x.beginPath(); x.moveTo(0, 0); x.lineTo(largo * 0.9, 0); x.stroke();
    x.restore();
  };
  const verde = (l, s = 1) => { const h = 85 + r() * 30, sat = (35 + r() * 25) * s, lum = l + r() * 12; return `hsl(${h},${sat}%,${lum}%)`; };
  const ramillete = (ox, oy, tipo) => {
    const cx = ox + N / 2, cy = oy + N / 2;
    // ramitas
    x.strokeStyle = '#4a3a28'; x.lineCap = 'round';
    const puntas = [];
    for (let i = 0; i < 9; i++) {
      const a = r() * Math.PI * 2, l = N * (0.18 + r() * 0.24);
      const px = cx + Math.cos(a) * l, py = cy + Math.sin(a) * l;
      x.lineWidth = 3 + r() * 3; x.beginPath(); x.moveTo(cx, cy); x.quadraticCurveTo(cx + Math.cos(a + 0.4) * l * 0.5, cy + Math.sin(a + 0.4) * l * 0.5, px, py); x.stroke();
      puntas.push([px, py, a]);
    }
    const n = tipo === 3 ? 260 : tipo === 2 ? 170 : 130;
    const largo = tipo === 3 ? 26 : tipo === 2 ? 40 : 58, ancho = tipo === 3 ? 9 : tipo === 2 ? 15 : 24;
    for (let i = 0; i < n; i++) {
      // las de dentro, más oscuras; las de fuera, más claras
      const t = i / n, a = r() * Math.PI * 2, d = N * 0.42 * Math.sqrt(r());
      const px = cx + Math.cos(a) * d, py = cy + Math.sin(a) * d;
      if (Math.hypot(px - cx, py - cy) > N * 0.46) continue;
      const lum = tipo === 2 ? 14 + t * 18 : 16 + t * 22;
      hoja(px, py, largo * (0.7 + r() * 0.5), ancho * (0.7 + r() * 0.5), r() * Math.PI * 2, verde(lum, tipo === 2 ? 1.1 : 1));
    }
    if (tipo === 2) for (let i = 0; i < 9; i++) {
      const a = r() * Math.PI * 2, d = N * 0.32 * Math.sqrt(r()), px = cx + Math.cos(a) * d, py = cy + Math.sin(a) * d, rr = 14 + r() * 5;
      const g = x.createRadialGradient(px - rr * 0.35, py - rr * 0.35, 1, px, py, rr);
      g.addColorStop(0, '#ffc04a'); g.addColorStop(0.6, '#f08a12'); g.addColorStop(1, '#b85a06');
      x.fillStyle = g; x.beginPath(); x.arc(px, py, rr, 0, Math.PI * 2); x.fill();
    }
  };
  ramillete(0, 0, 0); ramillete(N, 0, 1); ramillete(0, N, 2); ramillete(N, N, 3);
  atlas = new THREE.CanvasTexture(c);
  atlas.colorSpace = THREE.SRGBColorSpace; atlas.anisotropy = 4;
  atlas.generateMipmaps = true; atlas.minFilter = THREE.LinearMipmapLinearFilter;
  return atlas;
}

// Copa unitaria (radio ≈ 1) hecha de tarjetas; `celdas` elige qué ramilletes del atlas usa.
export function geoCopaReal(semilla, celdas = [0, 1], n = 70) {
  const r = azar(semilla), pos = [], nor = [], uvs = [], idx = [];
  const v = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), q = new THREE.Quaternion();
  for (let i = 0; i < n; i++) {
    // punto en una capa cerca de la superficie de un elipsoide algo aplastado
    v.set(r() * 2 - 1, r() * 2 - 1, r() * 2 - 1); if (v.lengthSq() > 1 || v.lengthSq() < 1e-3) { i--; continue; }
    v.normalize().multiplyScalar(0.55 + r() * 0.4); v.y *= 0.85;
    const tam = 0.55 + r() * 0.35;
    q.setFromEuler(new THREE.Euler(r() * 6.28, r() * 6.28, r() * 6.28));
    a.set(1, 0, 0).applyQuaternion(q).multiplyScalar(tam); b.set(0, 1, 0).applyQuaternion(q).multiplyScalar(tam);
    const k = celdas[Math.floor(r() * celdas.length)], u0 = (k % 2) * 0.5, v0 = k < 2 ? 0.5 : 0;
    const base = pos.length / 3;
    const nn = v.clone().normalize(); nn.y = nn.y * 0.7 + 0.3; nn.normalize(); // normales hacia fuera (y un poco hacia arriba)
    for (const [sa, sb, uu, vv] of [[-1, -1, 0, 0], [1, -1, 1, 0], [1, 1, 1, 1], [-1, 1, 0, 1]]) {
      pos.push(v.x + a.x * sa + b.x * sb, v.y + a.y * sa + b.y * sb, v.z + a.z * sa + b.z * sb);
      nor.push(nn.x, nn.y, nn.z);
      uvs.push(u0 + uu * 0.5, v0 + vv * 0.5);
    }
    idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(idx);
  return g;
}

// Material de las hojas: color del atlas por un tinte distinto en cada árbol; recorte por la transparencia.
export function matHojasReal(tinteA, tinteB) {
  const t = texturaHojas();
  const m = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide, alphaTest: 0.45, roughness: 0.82, metalness: 0 });
  const c = texture(t, uv());
  m.colorNode = c.rgb.mul(mix(vec3(...tinteA), vec3(...tinteB), hash(instanceIndex.add(3))));
  m.opacityNode = c.a;
  // Las tarjetas por detrás no deben verse oscuras: misma normal por las dos caras.
  m.normalNode = THREE.TSL.transformNormalToView(attribute('normal', 'vec3'));
  return m;
}

// Corteza: textura de Poly Haven repetida a lo largo del tronco.
export function matCorteza(nombre, media, rep = [2, 3], tono = [0.9, 0.9, 0.9]) {
  const d = texturaPH(nombre), n = texturaPH(nombre, 'nor_gl');
  const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.95, metalness: 0 });
  const u = uv().mul(vec2(...rep));
  m.colorNode = texture(d, u).rgb.mul(vec3(...tono));
  m.normalNode = normalMap(texture(n, u), vec2(1, 1));
  return m;
}

// ---------- Palmera datilera: hojas pinnadas en arco (cintas plegadas en V) y hojas secas colgando ----------
let atlasPalma = null;
function texturaPalma() {
  if (atlasPalma) return atlasPalma;
  const W = 256, H = 1024, c = document.createElement('canvas'); c.width = W * 2; c.height = H;
  const x = c.getContext('2d'), r = azar(17);
  const hoja = (ox, seca) => {
    const cx = ox + W / 2;
    // foliolos: finos, inclinados hacia la punta, más cortos al principio y al final
    for (let y = H * 0.06; y < H * 0.98; y += 5 + r() * 3) {
      const t = y / H, largo = W * 0.48 * Math.sin(Math.PI * Math.min(1, 0.15 + t * 0.95)) * (0.85 + r() * 0.25);
      for (const s of [-1, 1]) {
        const ang = s * (0.45 + r() * 0.2), ex = cx + Math.sin(ang) * largo, ey = y - Math.cos(Math.abs(ang)) * largo * 0.55;
        const h = seca ? 30 + r() * 10 : 80 + r() * 25, sat = seca ? 35 + r() * 15 : 30 + r() * 25, l = seca ? 30 + r() * 18 : 18 + r() * 14 + t * 6;
        x.strokeStyle = `hsl(${h},${sat}%,${l}%)`; x.lineWidth = 3.2 + r() * 1.5; x.lineCap = 'round';
        x.beginPath(); x.moveTo(cx, y); x.quadraticCurveTo((cx + ex) / 2, (y + ey) / 2 - 6, ex, ey); x.stroke();
      }
    }
    // nervio central
    const g = x.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, seca ? '#8a6a3c' : '#9a8f52'); g.addColorStop(1, seca ? '#6a5030' : '#5f7030');
    x.strokeStyle = g; x.lineWidth = 7; x.beginPath(); x.moveTo(cx, 0); x.lineTo(cx, H); x.stroke();
  };
  hoja(0, false); hoja(W, true);
  atlasPalma = new THREE.CanvasTexture(c);
  atlasPalma.colorSpace = THREE.SRGBColorSpace; atlasPalma.anisotropy = 8;
  return atlasPalma;
}

// Penacho unitario: base en el origen, sale de lo alto del tronco.
export function geoPalmaReal(semilla = 99) {
  const r = azar(semilla), pos = [], nor = [], uvs = [], idx = [];
  const hojaG = (yaw, subida, largo, ancho, seca) => {
    const N = 14, base = pos.length / 3, u0 = seca ? 0.5 : 0;
    const caida = seca ? 2.6 : 1.5 + r() * 0.5, giro = (r() - 0.5) * 0.4;
    const cy = Math.cos(yaw), sy = Math.sin(yaw);
    for (let i = 0; i <= N; i++) {
      const t = i / N, ang = subida - t * t * caida;           // arco: sube y se vence hacia la punta
      // posición del nervio (integrando el ángulo a lo largo)
      let px = 0, py = 0;
      for (let k = 0; k < i; k++) { const tk = (k + 0.5) / N, ak = subida - tk * tk * caida; px += Math.cos(ak) * largo / N; py += Math.sin(ak) * largo / N; }
      const w = ancho * Math.sin(Math.PI * Math.min(1, 0.12 + t * 0.95)), v = 0.22 * w; // plegado en V
      const tw = giro * t;
      for (const s of [-1, 0, 1]) {
        const lat = s * w, alto = Math.abs(s) * v;
        // en coordenadas de la hoja: x adelante, y arriba, z lateral
        const hx = px - Math.sin(ang) * alto, hy = py + Math.cos(ang) * alto, hz = lat * Math.cos(tw);
        pos.push(hx * cy + hz * sy, hy + lat * Math.sin(tw) * 0.3, -hx * sy + hz * cy);
        const nx = -Math.sin(ang), ny = Math.cos(ang);
        nor.push(nx * cy, ny, -nx * sy);
        uvs.push(u0 + (s + 1) * 0.25, t);
      }
    }
    for (let i = 0; i < N; i++) for (let s = 0; s < 2; s++) {
      const a = base + i * 3 + s, b = a + 1, c = a + 3, d = a + 4;
      idx.push(a, c, b, b, c, d);
    }
  };
  const n = 30;
  for (let i = 0; i < n; i++) {
    const capa = i / n;   // las primeras, más erguidas (centro); las últimas, más abiertas
    hojaG(i * 2.399 + r() * 0.3, 1.25 - capa * 1.1 + (r() - 0.5) * 0.2, 3.4 + r() * 1.0, 0.55 + r() * 0.15, false);
  }
  for (let i = 0; i < 7; i++) hojaG(r() * 6.28, -0.6 - r() * 0.5, 2.6 + r() * 0.6, 0.4, true); // secas, colgando
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(idx);
  return g;
}
export function matPalmaReal() {
  const t = texturaPalma();
  const m = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide, alphaTest: 0.4, roughness: 0.7, metalness: 0 });
  const c = texture(t, uv());
  m.colorNode = c.rgb.mul(mix(vec3(0.9, 0.95, 0.85), vec3(1.1, 1.08, 0.95), hash(instanceIndex.add(9))));
  m.opacityNode = c.a;
  return m;
}
