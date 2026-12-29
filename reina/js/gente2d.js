// Gente en 2D dentro de la ciudad 3D: cada persona es un recorte plano que mira a la cámara (girando solo en
// vertical), con la vista del dibujo elegida según desde dónde se la mira y la pose del momento. Todas las capas
// (cuerpo, complementos, peinado, barba...) se componen en el sombreador con la paleta de cada persona.
import * as THREE from '../lib/three.js';
import { construirAtlas, W, H, SUELO, CABEZA_H, VISTAS, POSES, REGIONES, CUERPOS, CAPAS_CUERPO, CAPAS_CABEZA, ORDEN_CABEZA, CAPAS_GORDO } from './dibujo2d.js';

const { attribute, uniform, textureLoad, texture, ivec2, int, float, vec2, vec3, vec4, varying, uv, floor, exp2, mod, cos, sin, atan, abs,
  round, clamp, max, min, mix, step, normalize, length, cameraPosition, mrt, Fn, If, Discard, log2 } = THREE.TSL;

const DBG = +(new URLSearchParams(location.search).get('dbg2d') || 0);
const PX_M = (SUELO - 12) / 1.8;       // píxeles del dibujo por metro
const NIVELES = 3;                      // atlas a tamaño completo, mitad y cuarto
export const CAPAS = [...CAPAS_CUERPO, ...CAPAS_CABEZA];   // bits de la máscara

// Reduce un atlas a la mitad: región del píxel más opaco, tinta y cobertura promediadas.
function mitad(src, w, h) {
  const w2 = w >> 1, h2 = h >> 1, d = new Uint8Array(w2 * h2 * 4);
  for (let y = 0; y < h2; y++) for (let x = 0; x < w2; x++) {
    let g = 0, a = 0, best = -1, reg = 0;
    for (let k = 0; k < 4; k++) {
      const i = (((y * 2 + (k >> 1)) * w) + x * 2 + (k & 1)) * 4;
      g += src[i + 1]; a += src[i + 3];
      if (src[i + 3] > best) { best = src[i + 3]; reg = src[i]; }
    }
    const j = (y * w2 + x) * 4;
    d[j] = reg; d[j + 1] = g >> 2; d[j + 2] = 0; d[j + 3] = a >> 2;
  }
  return d;
}
function texturas(at) {
  const lista = [];
  let datos = at.datos, w = at.w, h = at.h;
  for (let l = 0; l < NIVELES; l++) {
    const t = new THREE.DataTexture(datos, w, h, THREE.RGBAFormat, THREE.UnsignedByteType);
    t.minFilter = t.magFilter = THREE.LinearFilter; t.generateMipmaps = false; t.flipY = false; t.needsUpdate = true;
    t.colorSpace = THREE.NoColorSpace;
    lista.push({ t, w, h });
    if (l < NIVELES - 1) { datos = mitad(datos, w, h); w >>= 1; h >>= 1; }
  }
  return lista;
}

export function crearGente2D(n, estilo = 'familia') {
  const atlas = construirAtlas(estilo);
  const TA = texturas(atlas.A), TB = texturas(atlas.B);
  const NR = 32;
  const pal = new THREE.DataTexture(new Float32Array(NR * n * 4), NR, n, THREE.RGBAFormat, THREE.FloatType);
  pal.minFilter = pal.magFilter = THREE.NearestFilter; pal.generateMipmaps = false;

  const quad = new THREE.PlaneGeometry(1, 1); quad.translate(0, 0.5, 0);
  const g = new THREE.InstancedBufferGeometry();
  g.index = quad.index; g.setAttribute('position', quad.getAttribute('position')); g.setAttribute('uv', quad.getAttribute('uv'));
  const i0 = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4), i1 = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4);
  for (const a of [i0, i1]) a.setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('inst0', i0); g.setAttribute('inst1', i1); g.instanceCount = 0;

  const focal = uniform(800);
  const a0 = attribute('inst0', 'vec4'), a1 = attribute('inst1', 'vec4');
  // a0 = (x, y, z, giro); a1 = (escala, pose*8 + cuerpo, máscara, persona)
  const esc = a1.x;
  const pos = a0.xyz;
  const aCam = vec2(cameraPosition.x.sub(pos.x), cameraPosition.z.sub(pos.z));
  const dir = normalize(aCam);
  const derecha = vec3(dir.y, 0, dir.x.negate());
  const Hq = esc.mul(H / PX_M), Wq = esc.mul(W / PX_M), y0 = esc.mul(-(H - SUELO) / PX_M);
  const pl = attribute('position', 'vec3');
  const mundo = pos.add(derecha.mul(pl.x.mul(Wq))).add(vec3(0, pl.y.mul(Hq).add(y0), 0));
  // Vista: ángulo entre hacia dónde mira la persona y hacia dónde está la cámara.
  let rel = atan(dir.x, dir.y).sub(a0.w);
  rel = rel.sub(round(rel.div(Math.PI * 2)).mul(Math.PI * 2));
  const vista = clamp(round(abs(rel).div(Math.PI / 4)), 0, 4);
  const espejo = step(0.0, rel);
  // Nivel de detalle del atlas según el tamaño en pantalla.
  const pxPant = Hq.mul(focal).div(max(length(aCam), 0.5));
  const nivel = clamp(floor(log2(max(float(H).div(pxPant), 1.0))), 0, NIVELES - 1);
  const vV = varying(vec4(vista, espejo, nivel, a1.y));
  const vM = varying(vec2(a1.z, a1.w));

  const mat = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide });
  mat.positionNode = mundo;
  mat.alphaTest = 0.5;
  const tinta = vec3(...new THREE.Color('#121014').toArray());
  const base = Fn(() => {
    const vi = int(vV.x.add(0.5)), lv = int(vV.z.add(0.5));
    const pc = int(vV.w.add(0.5)), poseI = pc.div(8), cuerpoI = pc.sub(poseI.mul(8));
    const masc = floor(vM.x.add(0.5)), quien = int(vM.y.add(0.5));   // redondeo: la interpolación puede desviar algún bit
    const u0 = mix(uv().x, float(1).sub(uv().x), vV.y);
    const py = float(1).sub(uv().y).mul(H);                 // píxel desde arriba
    const col = vec3(0).toVar(), alfa = float(0).toVar();
    const capa = (lista, cols, celdaH, celda, yLocal) => {
      // Muestra el atlas del nivel elegido: región exacta y tinta/cobertura suavizadas.
      const res = vec4(0).toVar();
      for (let l = 0; l < NIVELES; l++) {
        If(lv.equal(l), () => {
          const { t, w, h } = lista[l];
          const k = 1 / (1 << l);
          const cx = celda.sub(celda.div(cols).mul(cols)), cy = celda.div(cols);
          const tx = float(cx).mul(W).add(u0.mul(W)).mul(k), ty = float(cy).mul(celdaH).add(yLocal).mul(k);
          const lin = texture(t, vec2(tx.div(w), ty.div(h)));
          const exacto = textureLoad(t, ivec2(int(clamp(tx, 0, w - 1)), int(clamp(ty, 0, h - 1))));
          res.assign(vec4(exacto.x.mul(255), lin.y, 0, lin.w));
        });
      }
      return res;
    };
    const pon = (s, visible) => {
      const reg = int(s.x.add(0.5));
      const c = textureLoad(pal, ivec2(reg, quien)).rgb;
      const cc = mix(c, tinta, s.y);
      const a = s.w.mul(visible);
      col.assign(mix(col, cc, a));
      alfa.assign(max(alfa, a));
    };
    // Solo se leen las capas que lleva cada persona.
    const capaSi = (vis, fn) => If(vis.greaterThan(0.5), fn);
    const bit = i => mod(floor(masc.add(0.25).div(exp2(float(i)))), 2);
    const colsA = atlas.A.cols, colsB = atlas.B.cols;
    // Cuerpo
    pon(capa(TA, colsA, H, cuerpoI.mul(POSES).add(poseI).mul(VISTAS).add(vi), py), float(1));
    // Complementos de cuerpo (delantal, bolso, cámara, falda)
    const esGordo = cuerpoI.equal(1);
    CAPAS_CUERPO.forEach((nombre, c) => {
      const g = CAPAS_GORDO.indexOf(nombre);
      let base0 = int((CUERPOS.length + c) * POSES * VISTAS);
      if (g >= 0) base0 = esGordo.select(int((CUERPOS.length + CAPAS_CUERPO.length + g) * POSES * VISTAS), base0);
      const celda = base0.add(poseI.mul(VISTAS)).add(vi);
      capaSi(bit(c), () => pon(capa(TA, colsA, H, celda, py), float(1)));
    });
    // Capas de la cabeza (solo en la franja de arriba)
    const enCabeza = step(py, float(CABEZA_H - 1));
    for (const nombre of ORDEN_CABEZA) {
      const c = CAPAS_CABEZA.indexOf(nombre);
      const celda = int(c * POSES * VISTAS).add(poseI.mul(VISTAS)).add(vi);
      capaSi(bit(CAPAS_CUERPO.length + c).mul(enCabeza), () => pon(capa(TB, colsB, CABEZA_H, celda, min(py, float(CABEZA_H - 1))), float(1)));
    }
    if (DBG === 1) return vec4(vV.x.div(4), vV.y, vV.z.div(2), 1);
    if (DBG === 2) { const s0 = capa(TA, colsA, H, cuerpoI.mul(POSES).add(poseI).mul(VISTAS).add(vi), py); return vec4(s0.x.div(20), s0.y, s0.w, 1); }
    return vec4(col, alfa);
  })();
  mat.colorNode = base.xyz;
  mat.opacityNode = base.w;
  mat.mrtNode = mrt({ pintable: float(0) });

  const malla = new THREE.Mesh(g, mat);
  malla.frustumCulled = false; malla.castShadow = false; malla.receiveShadow = false;

  // Sombra redonda en el suelo.
  const gS = new THREE.InstancedBufferGeometry();
  const disco = new THREE.CircleGeometry(0.5, 20); disco.rotateX(-Math.PI / 2);
  gS.index = disco.index; gS.setAttribute('position', disco.getAttribute('position')); gS.setAttribute('uv', disco.getAttribute('uv'));
  gS.setAttribute('inst0', i0); gS.setAttribute('inst1', i1); gS.instanceCount = 0;
  const matS = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, color: new THREE.Color('#3a3f5a') });
  const ps = attribute('position', 'vec3');
  matS.positionNode = a0.xyz.add(vec3(ps.x.mul(esc.mul(0.75)), 0.03, ps.z.mul(esc.mul(0.38))));
  const r = length(uv().sub(0.5)).mul(2);
  matS.opacityNode = float(0.32).mul(float(1).sub(r.mul(r)));
  matS.mrtNode = mrt({ pintable: float(0) });
  const sombras = new THREE.Mesh(gS, matS); sombras.frustumCulled = false; sombras.renderOrder = -1;

  const grupo = new THREE.Group(); grupo.name = 'gente2d'; grupo.add(sombras, malla);
  const col = new THREE.Color();
  let cuenta = 0;
  return {
    grupo, focal, estilo,
    colores(k, mapa) {
      REGIONES.forEach((nombre, j) => {
        col.set(nombre === 'vacio' ? '#121014' : mapa[nombre] || '#ff00ff');   // bordes sin región: tinta
        pal.image.data.set([col.r, col.g, col.b, 1], (k * NR + j) * 4);
      });
      pal.needsUpdate = true;
    },
    empezar() { cuenta = 0; },
    poner(k, x, y, z, yaw, escala, pose, cuerpo, mascara) {
      const j = cuenta++;
      i0.array.set([x, y, z, yaw], j * 4);
      i1.array.set([escala, pose * 8 + cuerpo, mascara, k], j * 4);
    },
    subir(camara, alto) {
      g.instanceCount = gS.instanceCount = cuenta;
      i0.needsUpdate = i1.needsUpdate = true;
      if (camara) focal.value = alto / (2 * Math.tan(THREE.MathUtils.degToRad(camara.fov) / 2));
    },
  };
}
