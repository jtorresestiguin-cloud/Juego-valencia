// Personaje modelado y animado en Blender (tools/reina/personaje_blender.py) y horneado en una textura de
// animación por vértice: cada pose (a 12 por segundo, como los dibujos «en dos») es una fila de posiciones y
// normales. Todos los paseantes son UNA malla instanciada: cada instancia lleva su sitio, giro, escala, pose,
// las piezas que se le ven (peinado, barba, gafas...) y su fila de la paleta de colores.
import * as THREE from '../lib/three.js';

const { attribute, textureLoad, ivec2, int, float, vec3, vec4, varying, instanceIndex, floor, exp2, mod, cos, sin,
  dot, normalize, smoothstep, mix, clamp, distance, cameraPosition, mrt } = THREE.TSL;

const ANCHO = 4096;

export async function cargarPersona(url = 'modelos/persona.bin') {
  const r = await fetch(url);
  if (!r.ok) throw new Error('No se pudo cargar ' + url);
  const buf = await r.arrayBuffer();
  const dv = new DataView(buf);
  if (String.fromCharCode(...new Uint8Array(buf, 0, 4)) !== 'PERS') throw new Error('Formato de personaje desconocido');
  const lj = dv.getUint32(4, true);
  const cab = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, lj)));
  let o = 8 + lj;
  const V = cab.v, F = cab.marcos;
  const indices = new Uint32Array(buf.slice(o, o + cab.t * 3 * 4)); o += cab.t * 3 * 4;
  const region = new Uint8Array(buf, o, V); o += V;
  const grupo = new Uint8Array(buf, o, V); o += V;
  const contorno = new Uint8Array(buf, o, V); o += V;
  const gordo8 = new Int8Array(buf, o, V * 3); o += V * 3;
  o += (4 - o % 4) % 4;
  const pos16 = new Uint16Array(buf.slice(o, o + V * F * 6)); o += V * F * 6;
  const nor8 = new Int8Array(buf, o, V * F * 3);
  const filas = Math.ceil(V * F / ANCHO);
  const P = new Float32Array(ANCHO * filas * 4), N = new Uint8Array(ANCHO * filas * 4);
  const { min: mn, max: mx } = cab;
  for (let i = 0; i < V * F; i++) {
    for (let k = 0; k < 3; k++) {
      P[i * 4 + k] = mn[k] + pos16[i * 3 + k] / 65535 * (mx[k] - mn[k]);
      N[i * 4 + k] = Math.round(nor8[i * 3 + k] / 127 * 127.5 + 127.5);
    }
    P[i * 4 + 3] = 1; N[i * 4 + 3] = 255;
  }
  const texP = new THREE.DataTexture(P, ANCHO, filas, THREE.RGBAFormat, THREE.FloatType);
  const texN = new THREE.DataTexture(N, ANCHO, filas, THREE.RGBAFormat, THREE.UnsignedByteType);
  for (const t of [texP, texN]) { t.minFilter = t.magFilter = THREE.NearestFilter; t.generateMipmaps = false; t.needsUpdate = true; }
  // Geometría base: la pose 0 (de reposo) y los datos de cada vértice.
  const g = new THREE.InstancedBufferGeometry();
  const p0 = new Float32Array(V * 3), vid = new Float32Array(V);
  for (let i = 0; i < V; i++) { p0[i * 3] = P[i * 4]; p0[i * 3 + 1] = P[i * 4 + 1]; p0[i * 3 + 2] = P[i * 4 + 2]; vid[i] = i; }
  g.setIndex(new THREE.BufferAttribute(indices, 1));
  g.setAttribute('position', new THREE.BufferAttribute(p0, 3));
  g.setAttribute('vid', new THREE.BufferAttribute(vid, 1));
  g.setAttribute('region', new THREE.BufferAttribute(Float32Array.from(region), 1));
  g.setAttribute('grupo', new THREE.BufferAttribute(Float32Array.from(grupo), 1));
  g.setAttribute('contorno', new THREE.BufferAttribute(Float32Array.from(contorno), 1));
  g.setAttribute('gordo', new THREE.BufferAttribute(Float32Array.from(gordo8, x => x / 1000), 3));
  return { cab, V, F, geo: g, texP, texN, clips: cab.clips, regiones: cab.regiones, grupos: cab.grupos };
}

// Crea las mallas (relleno y contorno) de cada nivel de detalle para n personajes. Cada fotograma se rellenan
// con poner() los que se ven (cerca: modelo detallado; lejos: el ligero) y subir() fija cuántos dibuja cada uno.
export function mallaGente(modelos, n) {
  const NR = 16;
  const pal = new THREE.DataTexture(new Float32Array(NR * n * 4), NR, n, THREE.RGBAFormat, THREE.FloatType);
  pal.minFilter = pal.magFilter = THREE.NearestFilter; pal.generateMipmaps = false;
  const grupo = new THREE.Group(); grupo.name = 'gente';
  const niveles = modelos.map(modelo => {
    const g = modelo.geo.clone();
    const i0 = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); i0.setUsage(THREE.DynamicDrawUsage);
    const i1 = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); i1.setUsage(THREE.DynamicDrawUsage);
    const i2 = new THREE.InstancedBufferAttribute(new Float32Array(n), 1); i2.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('inst0', i0); g.setAttribute('inst1', i1); g.setAttribute('inst2', i2);
    g.instanceCount = 0;

    const a0 = attribute('inst0', 'vec4'), a1 = attribute('inst1', 'vec4'), quien = attribute('inst2', 'float');
    const vidN = attribute('vid', 'float'), reg = attribute('region', 'float'), grp = attribute('grupo', 'float'), cont = attribute('contorno', 'float');
    const idx = int(a1.y).mul(modelo.V).add(int(vidN));
    const fila = idx.div(ANCHO);
    const celda = ivec2(idx.sub(fila.mul(ANCHO)), fila);
    // Complexión: desplazamiento de barriga horneado en Blender por el factor de cada instancia (negativo, delgado).
    const pL = textureLoad(modelo.texP, celda).xyz.add(attribute('gordo', 'vec3').mul(a1.w));
    const nL = textureLoad(modelo.texN, celda).xyz.mul(2).sub(1);
    // Pieza visible si su bit está en la máscara de la instancia.
    const vis = mod(floor(a1.z.div(exp2(grp))), 2);
    const c = cos(a0.w), s = sin(a0.w);
    const gira = v => vec3(v.x.mul(c).add(v.z.mul(s)), v.y, v.z.mul(c).sub(v.x.mul(s)));
    const pW = gira(pL).mul(a1.x).add(a0.xyz);
    const nW = gira(nL);
    const DIR = new THREE.Vector3(0.45, 0.8, 0.4).normalize();

    const relleno = new THREE.MeshBasicNodeMaterial();
    relleno.positionNode = pW.mul(vis);
    const colV = varying(textureLoad(pal, ivec2(int(reg.add(0.5)), int(quien.add(0.5)))).rgb);
    const nV = varying(nW);
    const luz = smoothstep(-0.12, 0.05, dot(normalize(nV), vec3(DIR.x, DIR.y, DIR.z)));
    relleno.colorNode = colV.mul(mix(vec3(0.86, 0.84, 0.93), vec3(1, 1, 1), luz));
    relleno.mrtNode = mrt({ pintable: float(0) });

    const linea = new THREE.MeshBasicNodeMaterial({ color: new THREE.Color('#121014'), side: THREE.BackSide });
    const grosor = clamp(distance(pW, cameraPosition).mul(0.0019), 0.0077, 0.05);
    linea.positionNode = pW.add(nW.mul(grosor)).mul(vis.mul(cont));
    linea.mrtNode = mrt({ pintable: float(0) });

    const mR = new THREE.Mesh(g, relleno), mL = new THREE.Mesh(g, linea);
    for (const m of [mR, mL]) { m.frustumCulled = false; m.receiveShadow = false; }
    mR.castShadow = true; mL.castShadow = false;
    grupo.add(mR, mL);
    return { g, i0, i1, i2, cuenta: 0 };
  });

  const col = new THREE.Color();
  return {
    grupo,
    colores(k, lista) {
      for (let j = 0; j < lista.length; j++) {
        col.set(lista[j]);
        pal.image.data.set([col.r, col.g, col.b, 1], (k * NR + j) * 4);
      }
      pal.needsUpdate = true;
    },
    empezar() { for (const L of niveles) L.cuenta = 0; },
    poner(k, x, y, z, yaw, escala, marco, mascara, gordo = 0, nivel = 0) {
      const L = niveles[Math.min(nivel, niveles.length - 1)], j = L.cuenta++;
      L.i0.array.set([x, y, z, yaw], j * 4);
      L.i1.array.set([escala, marco, mascara, gordo], j * 4);
      L.i2.array[j] = k;
    },
    subir() {
      for (const L of niveles) { L.g.instanceCount = L.cuenta; L.i0.needsUpdate = L.i1.needsUpdate = L.i2.needsUpdate = true; }
    },
  };
}
