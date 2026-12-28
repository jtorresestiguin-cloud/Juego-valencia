// Mobiliario urbano escaneado (Poly Haven) en las posiciones reales de OpenStreetMap:
// bancos, farolas, papeleras, terrazas de bares y cafés, macetas y arbustos. Todo instanciado.
import * as THREE from '../lib/three.js';
import { R, azar, dentro, toon } from './util.js';

// Colores de dibujo por modelo (las hojas conservan su silueta recortada).
const COLORES = { farola: '#2c3e50', banco: '#a0612f', terraza: '#f2f2ee', papelera: '#2e7d4f', maceta: '#d0703c', arbusto: '#4f9a32' };

const MODELOS = ['farola', 'banco', 'terraza', 'papelera', 'maceta', 'arbusto'];

async function cargarModelos() {
  const loader = new THREE.GLTFLoader();
  loader.setMeshoptDecoder(THREE.MeshoptDecoder);
  const out = {};
  await Promise.all(MODELOS.map(n => new Promise(ok => loader.load(`${R}mod/${n}.glb`, g => {
    g.scene.updateMatrixWorld(true);
    const piezas = [];
    g.scene.traverse(o => {
      if (!o.isMesh) return;
      const old = o.material, hoja = /leaf|leaves|foliage|plant/i.test(old.name || '') || (old.alphaTest > 0 || old.transparent);
      const mat = hoja ? toon('#5aa83a', { map: old.map, alphaTest: 0.5, side: THREE.DoubleSide }) : toon(COLORES[n]);
      piezas.push({ geo: o.geometry, mat, m: o.matrixWorld.clone() });
    });
    const bb = new THREE.Box3().setFromObject(g.scene);
    out[n] = { piezas, bb };
    ok();
  }, undefined, e => { console.warn('No se pudo cargar', n, e); ok(); }))));
  return out;
}

// Si un punto cae dentro de un edificio, lo saca a la acera por el lado más cercano.
function sacarFuera(x, z, cerca, margen) {
  for (const p of cerca(x, z)) {
    if (!dentro(x, z, p)) continue;
    let mejor = null, dmin = Infinity;
    for (let i = 0, n = p.length; i < n; i++) {
      const a = p[i], b = p[(i + 1) % n];
      const dx = b[0] - a[0], dz = b[1] - a[1], L2 = dx * dx + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / L2));
      const px = a[0] + dx * t, pz = a[1] + dz * t, d = Math.hypot(x - px, z - pz);
      if (d < dmin) { dmin = d; mejor = [px, pz, dx, dz]; }
    }
    if (!mejor || dmin > 12) return null;
    const [px, pz, dx, dz] = mejor, L = Math.hypot(dx, dz) || 1;
    let nx = dz / L, nz = -dx / L;
    if (dentro(px + nx * 0.1, pz + nz * 0.1, p)) { nx = -nx; nz = -nz; }
    return { x: px + nx * margen, z: pz + nz * margen, ang: Math.atan2(nx, nz) };
  }
  return { x, z, ang: null };
}

export async function crearMobiliario(zona, cerca, libre) {
  const mods = await cargarModelos();
  const sitios = Object.fromEntries(MODELOS.map(n => [n, []]));
  const r = azar(2024);

  for (const o of zona.objetos) {
    const tipo = { banco: 'banco', farola: 'farola', papelera: 'papelera', terraza: 'terraza', arbusto: 'arbusto', fuente: null, bici: null }[o.tipo];
    if (!tipo) continue;
    const margen = tipo === 'terraza' ? 2.6 : 0.8;
    const s = sacarFuera(o.x, o.z, cerca, margen);
    if (!s) continue;
    if (tipo === 'terraza') {
      // Dos o tres mesas delante del local, en paralelo a la fachada.
      const ang = s.ang ?? r() * 6.28, tx = Math.cos(ang), tz = -Math.sin(ang);
      const n = 1 + Math.floor(r() * 2);
      for (let k = 0; k < n; k++) {
        const d = (k - (n - 1) / 2) * 2.3;
        const x = s.x + tx * d, z = s.z + tz * d;
        if (libre(x, z, 0.9)) sitios.terraza.push({ x, z, ang: ang + (r() - 0.5) * 0.4 });
      }
      if (r() < 0.5 && libre(s.x + tx * 3.6, s.z + tz * 3.6, 0.5)) sitios.maceta.push({ x: s.x + tx * 3.6, z: s.z + tz * 3.6, ang: r() * 6.28 });
    } else if (libre(s.x, s.z, 0.3) || tipo === 'farola') {
      sitios[tipo].push({ x: s.x, z: s.z, ang: s.ang ?? r() * 6.28 });
    }
  }

  const grupo = new THREE.Group();
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), uno = new THREE.Vector3(1, 1, 1), v = new THREE.Vector3();
  for (const [nombre, lista] of Object.entries(sitios)) {
    const mod = mods[nombre];
    if (!mod || !lista.length) continue;
    for (const pz of mod.piezas) {
      const im = new THREE.InstancedMesh(pz.geo, pz.mat, lista.length);
      lista.forEach((s, i) => {
        q.setFromEuler(e.set(0, s.ang, 0)); v.set(s.x, -mod.bb.min.y, s.z);
        m.compose(v, q, uno).multiply(pz.m);
        im.setMatrixAt(i, m);
      });
      im.castShadow = im.receiveShadow = true;
      im.computeBoundingSphere();
      grupo.add(im);
    }
  }
  console.log('[Reina] mobiliario:', Object.entries(sitios).map(([k, l]) => `${k} ${l.length}`).join(', '));
  // Obstáculos pequeños para el jugador (círculos).
  const postes = [];
  for (const [n, l] of Object.entries(sitios)) for (const s of l) postes.push({ x: s.x, z: s.z, r: { farola: 0.25, banco: 0.6, terraza: 0.9, papelera: 0.3, maceta: 0.4, arbusto: 0.8 }[n] });
  return { grupo, postes };
}
