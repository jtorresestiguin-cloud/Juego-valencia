// Exterior de los comercios (modo realista): toldos de lona en 3D, terrazas de bar con mesas, sillas y sombrillas,
// pizarras con el menú y género expuesto en la acera (cajas de fruta, expositores de recuerdos).
// Todo instanciado: una malla por pieza para toda la ciudad.
import * as THREE from '../lib/three.js';
import { Rejilla, caja, mezclarGeometrias } from './util.js';
import { hash } from './catalogo.js';

const COMIDA = ['bar', 'cafeteria', 'restaurante', 'heladeria', 'pizzeria', 'asiatico', 'rapida'];
const CON_TOLDO = ['bar', 'cafeteria', 'restaurante', 'heladeria', 'horno', 'ultramarinos', 'dulceria', 'recuerdos', 'pizzeria'];
const LONAS = ['#7a1f24', '#1f4a3a', '#24395e', '#b8862e', '#5b2a1e', '#2d2d2f', '#8a5a2b', '#3b5a2a', '#a63a2a'].map(c => new THREE.Color(c));

export function crearExteriores(locales, zona, libre) {
  const grupo = new THREE.Group(); grupo.name = 'exteriores';
  const postes = [];
  // Distancia a la calzada (para no poner mesas encima de los coches).
  const rejC = new Rejilla(20);
  for (const c of zona.calles || []) if (c.tipo === 'calzada') for (let i = 0; i < c.p.length - 1; i++) rejC.meter([c.p[i], c.p[i + 1], (c.ancho || 6) / 2], caja([c.p[i], c.p[i + 1]]));
  const enCalzada = (x, z, margen) => {
    for (const [[ax, az], [bx, bz], m] of rejC.cerca(x, z, 8)) {
      const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L2));
      if (Math.hypot(x - ax - dx * t, z - az - dz * t) < m + margen) return true;
    }
    return false;
  };
  const ocupados = new Rejilla(8);
  const ocupado = (x, z, r) => { for (const [cx, cz, cr] of ocupados.cerca(x, z, 3)) if (Math.hypot(cx - x, cz - z) < r + cr) return true; return false; };
  const ocupar = (x, z, r) => ocupados.meter([x, z, r], [x, z, x, z]);

  const items = { toldo: [], mesa: [], silla: [], sombrilla: [], pizarra: [], cajon: [], expositor: [] };
  for (const l of locales) {
    if (l.cartel || !l.nx && !l.nz) continue;         // puestos del Mercat: no
    const h = hash(l.nombre + l.x.toFixed(1)), r = k => ((h >>> k) & 255) / 255;
    const w = l.w || 2.5, alto = l.h || 2.84, ang = Math.atan2(l.nx, l.nz);
    const rx = l.nz, rz = -l.nx;                      // derecha de quien mira el escaparate
    const P = (d, s) => [l.x + l.nx * d + rx * s, l.z + l.nz * d + rz * s];
    // Toldo
    if (r(0) < (CON_TOLDO.includes(l.grupo) ? 0.55 : 0.15)) items.toldo.push({ x: l.x, z: l.z, y: alto + 0.06, ang, w: w + 0.3, color: LONAS[h % LONAS.length] });
    // Terraza: 1 o 2 mesas con dos sillas, en la acera si cabe y no es calzada.
    if (COMIDA.includes(l.grupo) && r(8) < 0.7) {
      const n = r(16) < 0.5 ? 2 : 1;
      for (let k = 0; k < n; k++) {
        const s = n === 1 ? 0 : (k ? 0.85 : -0.85) * Math.min(1.4, w / 2 + 0.3);
        const [x, z] = P(1.9, s);
        if (!libre(x, z, 0.75) || enCalzada(x, z, 0.9) || ocupado(x, z, 0.75)) continue;
        ocupar(x, z, 0.8); postes.push({ x, z, r: 0.75 });
        items.mesa.push({ x, z, ang: ang + r(24) * 0.3 });
        for (const lado of [-1, 1]) {
          const [cx, cz] = [x + rx * lado * 0.6, z + rz * lado * 0.6];
          items.silla.push({ x: cx, z: cz, ang: ang + (lado > 0 ? -Math.PI / 2 : Math.PI / 2) + (r(28 - lado * 3) - 0.5) * 0.5 });
        }
        if (r(4) < 0.3) items.sombrilla.push({ x, z, ang, color: LONAS[(h >>> 5) % LONAS.length] });
      }
      // pizarra con el menú junto a la puerta
      const [px, pz] = P(0.6, (r(12) < 0.5 ? -1 : 1) * (w / 2 + 0.25));
      if (r(20) < 0.6 && libre(px, pz, 0.3) && !ocupado(px, pz, 0.3)) { ocupar(px, pz, 0.35); postes.push({ x: px, z: pz, r: 0.3 }); items.pizarra.push({ x: px, z: pz, ang: ang + (r(2) - 0.5) * 0.6 }); }
    }
    // Género en la acera
    if ((l.grupo === 'ultramarinos' || l.grupo === 'm_fruta') && r(10) < 0.7) {
      const [x, z] = P(0.55, 0);
      if (libre(x, z, 0.5) && !ocupado(x, z, 0.6)) { ocupar(x, z, 0.7); postes.push({ x, z, r: 0.5 }); for (let k = -1; k <= 1; k++) items.cajon.push({ x: x + rx * k * 0.52, z: z + rz * k * 0.52, ang, fruta: (h + k * 7 + 9) % 4 }); }
    }
    if (l.grupo === 'recuerdos' && r(10) < 0.6) {
      const [x, z] = P(0.55, (r(14) < 0.5 ? -1 : 1) * (w / 2 - 0.3));
      if (libre(x, z, 0.35) && !ocupado(x, z, 0.4)) { ocupar(x, z, 0.4); postes.push({ x, z, r: 0.35 }); items.expositor.push({ x, z, ang }); }
    }
  }

  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(), v = new THREE.Vector3();
  const instanciar = (geo, mat, lista, poner, color) => {
    if (!lista.length) return;
    const im = new THREE.InstancedMesh(geo, mat, lista.length);
    lista.forEach((it, i) => { s.set(1, 1, 1); poner(it); q.setFromEuler(e.set(0, it.ang, 0)); m.compose(v, q, s); im.setMatrixAt(i, m); if (color) im.setColorAt(i, color(it)); });
    im.castShadow = true; im.receiveShadow = true; im.computeBoundingSphere(); grupo.add(im);
  };
  const T = THREE.TSL;
  const metal = new THREE.MeshStandardNodeMaterial({ color: '#9ea3a8', roughness: 0.35, metalness: 0.85 });
  const negro = new THREE.MeshStandardNodeMaterial({ color: '#1c1d1f', roughness: 0.5, metalness: 0.5 });

  // ---- Toldo: lona inclinada de 1,1 m de vuelo con faldón delantero, a rayas o lisa ----
  {
    const lona = new THREE.PlaneGeometry(1, 1.15, 1, 4); lona.rotateX(-Math.PI / 2 + 0.42); lona.translate(0, -0.23, 0.53);
    const pos = lona.attributes.position;                 // pequeña comba de la lona
    for (let i = 0; i < pos.count; i++) { const zz = pos.getZ(i); pos.setY(i, pos.getY(i) - Math.sin(Math.min(1, zz / 1.05) * Math.PI) * 0.04); }
    const faldon = new THREE.PlaneGeometry(1, 0.24); faldon.translate(0, -0.6, 1.05);
    const g = mezclarGeometrias([lona, faldon]); g.computeVertexNormals();
    const mat = new THREE.MeshStandardNodeMaterial({ roughness: 0.9, side: THREE.DoubleSide });
    // rayas: la mitad de los toldos a rayas blancas (según la posición, para variar)
    const raya = T.step(0.5, T.fract(T.uv().x.mul(9)));
    const conRayas = T.step(0.5, T.fract(T.positionWorld.x.mul(0.37).add(T.positionWorld.z.mul(0.61))));
    const cols = new Float32Array(Math.max(1, items.toldo.length) * 3);
    items.toldo.forEach((t, i) => t.color.toArray(cols, i * 3));
    const colLona = T.instancedBufferAttribute(new THREE.InstancedBufferAttribute(cols, 3));
    mat.colorNode = T.mix(colLona, T.vec3(0.93, 0.9, 0.84), raya.mul(conRayas));
    // borde ondulado del faldón
    const onda = T.step(T.uv().y, T.abs(T.sin(T.uv().x.mul(60))).mul(0.18).add(0.0));
    mat.opacityNode = T.float(1).sub(onda.mul(T.step(T.positionLocal.z, 1.06)).mul(T.step(1.04, T.positionLocal.z)));
    mat.alphaTest = 0.5;
    const brazo = new THREE.BoxGeometry(0.03, 0.03, 1.12); brazo.rotateX(0.42); brazo.translate(0, -0.25, 0.52);
    const gB = mezclarGeometrias([brazo.clone().translate(-0.5, 0, 0), brazo.clone().translate(0.5, 0, 0)]);
    const toldos = items.toldo;
    instanciar(g, mat, toldos, t => { v.set(t.x, t.y, t.z); s.set(t.w, 1, 1); });
    instanciar(gB, negro, toldos, t => { v.set(t.x, t.y, t.z); s.set(t.w * 0.96, 1, 1); });
  }
  // ---- Mesa de bar: tablero redondo de aluminio, pie y base ----
  {
    const tab = new THREE.CylinderGeometry(0.36, 0.36, 0.03, 20); tab.translate(0, 0.74, 0);
    const pie = new THREE.CylinderGeometry(0.025, 0.025, 0.72, 8); pie.translate(0, 0.37, 0);
    const base = new THREE.CylinderGeometry(0.22, 0.24, 0.03, 16); base.translate(0, 0.015, 0);
    instanciar(mezclarGeometrias([tab, pie, base]), metal, items.mesa, t => v.set(t.x, 0, t.z));
    // servilletero y vaso encima de algunas
    const vaso = new THREE.CylinderGeometry(0.035, 0.03, 0.11, 10); vaso.translate(0.1, 0.81, 0.05);
    const vidrio = new THREE.MeshPhysicalNodeMaterial({ color: '#d9c48a', roughness: 0.05, transmission: 0, metalness: 0, clearcoat: 1, transparent: true, opacity: 0.75 });
    instanciar(vaso, vidrio, items.mesa.filter((_, i) => i % 3 !== 0), t => v.set(t.x, 0, t.z));
  }
  // ---- Silla de bistró: estructura de aluminio, asiento y respaldo de lamas ----
  {
    const piezas = [];
    const bx = (w, h, d, x, y, z, rx = 0) => { const b = new THREE.BoxGeometry(w, h, d); b.rotateX(rx); b.translate(x, y, z); piezas.push(b); };
    bx(0.42, 0.03, 0.42, 0, 0.45, 0);
    for (const sx of [-0.19, 0.19]) for (const sz of [-0.19, 0.19]) bx(0.025, 0.45, 0.025, sx, 0.225, sz);
    for (const sx of [-0.19, 0.19]) bx(0.025, 0.42, 0.025, sx, 0.66, -0.2, -0.12);
    for (const yy of [0.62, 0.72, 0.82]) bx(0.4, 0.06, 0.015, 0, yy, -0.21 - (yy - 0.45) * 0.12, -0.12);
    instanciar(mezclarGeometrias(piezas), metal, items.silla, t => v.set(t.x, 0, t.z));
  }
  // ---- Sombrilla: mástil y lona octogonal ----
  {
    const mastil = new THREE.CylinderGeometry(0.025, 0.025, 2.3, 8); mastil.translate(0, 1.15, 0);
    instanciar(mastil, negro, items.sombrilla, t => v.set(t.x, 0, t.z));
    const lona = new THREE.ConeGeometry(1.25, 0.45, 8, 1, true); lona.translate(0, 2.35, 0);
    const mat = new THREE.MeshStandardNodeMaterial({ roughness: 0.9, side: THREE.DoubleSide });
    instanciar(lona, mat, items.sombrilla, t => v.set(t.x, 0, t.z), t => t.color.clone().lerp(new THREE.Color('#efe6d2'), 0.35));
  }
  // ---- Pizarra de caballete con el menú escrito a tiza ----
  {
    const c = document.createElement('canvas'); c.width = 128; c.height = 192; const x = c.getContext('2d');
    x.fillStyle = '#6b4a2e'; x.fillRect(0, 0, 128, 192); x.fillStyle = '#1f2622'; x.fillRect(8, 8, 112, 176);
    x.fillStyle = 'rgba(240,240,230,0.85)'; x.font = 'italic 600 17px Georgia, serif'; x.textAlign = 'center';
    x.fillText('Menú', 64, 34); x.font = '13px Georgia, serif';
    ['Esmorzaret', 'Paella', 'Clòtxines', 'Orxata', 'Café'].forEach((t, i) => { x.textAlign = 'left'; x.fillText(t, 16, 62 + i * 24); x.textAlign = 'right'; x.fillText(`${(4 + i * 2.5).toFixed(1)}€`, 112, 62 + i * 24); });
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    const tabla = new THREE.PlaneGeometry(0.5, 0.75); tabla.rotateX(-0.2); tabla.translate(0, 0.5, 0.08);
    const atras = new THREE.PlaneGeometry(0.5, 0.75); atras.rotateY(Math.PI); atras.rotateX(0.2); atras.translate(0, 0.5, -0.08);
    instanciar(mezclarGeometrias([tabla, atras]), new THREE.MeshStandardNodeMaterial({ map: tex, roughness: 0.9, side: THREE.DoubleSide }), items.pizarra, t => v.set(t.x, 0, t.z));
  }
  // ---- Cajas de fruta sobre un caballete inclinado ----
  {
    const pata = new THREE.BoxGeometry(1.6, 0.6, 0.5); pata.translate(0, 0.3, 0);
    instanciar(pata, new THREE.MeshStandardNodeMaterial({ color: '#4a3a2c', roughness: 0.9 }), items.cajon.filter((_, i) => i % 3 === 1), t => v.set(t.x, 0, t.z));
    const cajon = new THREE.BoxGeometry(0.48, 0.12, 0.4); cajon.rotateX(0.25); cajon.translate(0, 0.68, 0);
    instanciar(cajon, new THREE.MeshStandardNodeMaterial({ color: '#b48a58', roughness: 0.9 }), items.cajon, t => v.set(t.x, 0, t.z));
    // fruta: montón de esferas achatadas del color de la fruta
    const bolas = []; for (let i = 0; i < 12; i++) { const b = new THREE.SphereGeometry(0.05, 7, 5); b.translate(-0.18 + (i % 4) * 0.12, 0.76 + Math.floor(i / 4) * 0.01, -0.12 + Math.floor(i / 4) * 0.12 - (i % 2) * 0.02); bolas.push(b); }
    const gF = mezclarGeometrias(bolas); gF.rotateX(0.25); gF.translate(0, -0.18, 0.17);
    const tonos = ['#f08a12', '#d8261c', '#e9d23a', '#4f9a2a'].map(c => new THREE.Color(c));
    instanciar(gF, new THREE.MeshStandardNodeMaterial({ roughness: 0.5 }), items.cajon, t => v.set(t.x, 0, t.z), t => tonos[t.fruta]);
  }
  // ---- Expositor giratorio de postales y abanicos ----
  {
    const eje = new THREE.CylinderGeometry(0.02, 0.02, 1.6, 6); eje.translate(0, 0.8, 0);
    const base = new THREE.CylinderGeometry(0.2, 0.22, 0.04, 12); base.translate(0, 0.02, 0);
    instanciar(mezclarGeometrias([eje, base]), negro, items.expositor, t => v.set(t.x, 0, t.z));
    const c = document.createElement('canvas'); c.width = 256; c.height = 128; const x = c.getContext('2d');
    for (let i = 0; i < 8; i++) for (let j = 0; j < 3; j++) { x.fillStyle = ['#2a6ab0', '#f2c23a', '#c2185b', '#3a9a5a', '#e86a2a', '#f6f0e0'][(i * 3 + j) % 6]; x.fillRect(i * 32 + 2, j * 42 + 2, 28, 38); x.fillStyle = 'rgba(255,255,255,0.6)'; x.fillRect(i * 32 + 5, j * 42 + 26, 22, 4); }
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    const caras = new THREE.CylinderGeometry(0.24, 0.24, 0.9, 4, 1, true); caras.translate(0, 1.1, 0);
    instanciar(caras, new THREE.MeshStandardNodeMaterial({ map: tex, roughness: 0.7, side: THREE.DoubleSide }), items.expositor, t => v.set(t.x, 0, t.z));
  }
  console.log(`[Reina] exteriores: ${items.toldo.length} toldos, ${items.mesa.length} mesas, ${items.sombrilla.length} sombrillas, ${items.pizarra.length} pizarras, ${items.cajon.length / 3 | 0} fruterías, ${items.expositor.length} expositores`);
  return { grupo, postes, items };
}
