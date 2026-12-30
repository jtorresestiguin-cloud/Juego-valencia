// Árboles del inventario municipal (posición, tipo, altura y copa reales) en estilo de dibujo:
// copas de «bolas» redondeadas con sombreado de 3 tonos, naranjos con naranjas, palmeras de hojas planas.
import * as THREE from '../lib/three.js';
import { azar, mezclarGeometrias, toon, esRealista } from './util.js';
import { geoCopaReal, matHojasReal, matCorteza, geoPalmaReal, matPalmaReal } from './arbolreal.js';

const { vec3, mix, hash, instanceIndex, positionLocal, step, fract } = THREE.TSL;

// Copa unitaria (radio ≈ 1): racimo de esferas achatadas.
function geoCopa(semilla, n = 7) {
  const r = azar(semilla), lista = [];
  for (let i = 0; i < n; i++) {
    const g = new THREE.IcosahedronGeometry(0.45 + r() * 0.25, 2);
    const a = (i / n) * Math.PI * 2 + r(), d = i === 0 ? 0 : 0.45 + r() * 0.15;
    g.translate(Math.cos(a) * d, (i === 0 ? 0.25 : (r() - 0.35) * 0.5), Math.sin(a) * d);
    lista.push(g);
  }
  return mezclarGeometrias(lista);
}

function geoTronco() {
  const t = new THREE.CylinderGeometry(0.14, 0.2, 1, 7, 1); t.translate(0, 0.5, 0);
  const b1 = new THREE.CylinderGeometry(0.05, 0.1, 0.45, 5); b1.translate(0, 0.2, 0); b1.rotateZ(0.7); b1.translate(0, 0.85, 0);
  const b2 = b1.clone(); b2.rotateY(2.2);
  return mezclarGeometrias([t, b1, b2]);
}

// Naranjas: puntitos en la superficie de la copa.
function geoNaranjas() {
  const r = azar(5), lista = [];
  for (let i = 0; i < 14; i++) {
    const g = new THREE.IcosahedronGeometry(0.07, 1);
    const a = r() * Math.PI * 2, b = Math.acos(2 * r() - 1) * 0.8;
    g.translate(Math.sin(b) * Math.cos(a) * 0.98, Math.cos(b) * 0.7, Math.sin(b) * Math.sin(a) * 0.98);
    lista.push(g);
  }
  return mezclarGeometrias(lista);
}

// Palmera: penacho de hojas planas arqueadas con dientes, y el racimo de dátiles.
function geoPenacho() {
  const r = azar(99), lista = [];
  const n = 16;
  for (let i = 0; i < n; i++) {
    const largo = 3.0 + r() * 0.9;
    const forma = new THREE.Shape();
    // Hoja lanceolada con dientes a los lados.
    forma.moveTo(-0.08, 0);
    const dientes = 9;
    for (let k = 1; k <= dientes; k++) { const t = k / dientes, w = 0.42 * Math.sin(Math.PI * Math.min(1, t * 1.05)); forma.lineTo(-w, t * largo - largo / dientes * 0.5); forma.lineTo(-w * 0.55, t * largo); }
    forma.lineTo(0, largo * 1.02);
    for (let k = dientes; k >= 1; k--) { const t = k / dientes, w = 0.42 * Math.sin(Math.PI * Math.min(1, t * 1.05)); forma.lineTo(w * 0.55, t * largo); forma.lineTo(w, t * largo - largo / dientes * 0.5); }
    forma.lineTo(0.08, 0);
    const g = new THREE.ShapeGeometry(forma, 2);
    const p = g.attributes.position;
    const subida = 0.3 + r() * 0.8;
    for (let k = 0; k < p.count; k++) {
      const yy = p.getY(k), t = yy / largo, x = p.getX(k);
      const ang = subida - t * t * 1.5;
      p.setXYZ(k, x, Math.sin(ang) * yy, Math.cos(ang) * yy + Math.abs(x) * 0.3);
    }
    g.rotateY((i / n) * Math.PI * 2 + r() * 0.25);
    lista.push(g);
  }
  const datiles = new THREE.IcosahedronGeometry(0.35, 1); datiles.scale(1, 1.3, 1); datiles.translate(0.25, -0.35, 0);
  const g = mezclarGeometrias([...lista.map(x => x.toNonIndexed()), datiles.toNonIndexed()]);
  g.computeVertexNormals();
  return g;
}

export async function crearVegetacion(zona, enEdificio) {
  // Variación de verde por árbol.
  const verde = mix(vec3(0.24, 0.6, 0.18), vec3(0.42, 0.74, 0.22), hash(instanceIndex.add(3)));
  const REAL = esRealista();
  const matHoja = REAL ? matHojasReal([0.85, 0.95, 0.8], [1.15, 1.15, 0.95]) : toon(verde);
  const matNaranjo = REAL ? matHojasReal([0.85, 0.9, 0.85], [1.05, 1.05, 1.0]) : toon(mix(vec3(0.16, 0.48, 0.16), vec3(0.24, 0.56, 0.18), hash(instanceIndex)));
  const matNaranja = toon('#ff9f1c');
  const matTronco = REAL ? matCorteza('bark_brown_02', null, [1.5, 2]) : toon('#8a5a3b');
  const matPalma = REAL ? matPalmaReal() : toon(mix(vec3(0.3, 0.62, 0.22), vec3(0.45, 0.7, 0.26), hash(instanceIndex.add(9))), { side: THREE.DoubleSide });
  // Estípite con los anillos de las hojas caídas dibujados.
  const matEstipe = REAL ? matCorteza('palm_tree_bark', null, [1, 4], [0.55, 0.47, 0.38]) : toon(mix(vec3(0.55, 0.4, 0.27), vec3(0.68, 0.52, 0.34), step(0.5, fract(positionLocal.y.mul(10)))));

  const frondosas = [], naranjos = [], palmeras = [];
  for (const [tipo, alto, copa, x, z] of zona.arboles) {
    if (enEdificio && enEdificio(x, z)) continue; // árboles de patios interiores: fuera
    const h = Math.max(3, alto || 6), c = Math.max(2, copa || h * 0.55);
    (tipo === 2 ? palmeras : tipo === 3 ? naranjos : frondosas).push({ x, z, h, c, tipo });
  }

  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(), v = new THREE.Vector3();
  const grupo = new THREE.Group();
  const tronco = geoTronco();

  function arboles(lista, matCopa, conNaranjas) {
    const celdas = conNaranjas ? [2] : [0, 1, 3];
    const copas = REAL ? [geoCopaReal(1, celdas), geoCopaReal(2, celdas), geoCopaReal(3, celdas)] : [geoCopa(1), geoCopa(2), geoCopa(3)];
    if (REAL) conNaranjas = false; // las naranjas ya van dibujadas en los ramilletes
    const mT = new THREE.InstancedMesh(tronco, matTronco, lista.length);
    const mC = copas.map(g => new THREE.InstancedMesh(g, matCopa, lista.length));
    const mN = conNaranjas ? new THREE.InstancedMesh(geoNaranjas(), matNaranja, lista.length) : null;
    const cuenta = [0, 0, 0];
    lista.forEach((a, i) => {
      const r = azar(Math.round(a.x * 100 + a.z * 7));
      const altoTronco = conNaranjas ? a.h * 0.35 : a.h * 0.45;
      const radio = Math.min(a.c / 2, a.h * 0.55);
      const conifera = a.tipo === 1;
      q.setFromEuler(e.set(0, r() * 6.28, 0));
      const grosor = 0.9 + a.h * 0.08;
      s.set(grosor, altoTronco + radio * 0.4, grosor); v.set(a.x, 0, a.z); m.compose(v, q, s); mT.setMatrixAt(i, m);
      s.set(radio, radio * (conifera ? 1.7 : 0.95), radio); v.set(a.x, altoTronco + radio * (conifera ? 1.3 : 0.75), a.z);
      m.compose(v, q, s);
      const k = Math.floor(r() * 3); mC[k].setMatrixAt(cuenta[k]++, m);
      if (mN) mN.setMatrixAt(i, m);
    });
    mC.forEach((x, k) => { x.count = cuenta[k]; });
    grupo.add(mT, ...mC); if (mN) grupo.add(mN);
  }
  arboles(frondosas, matHoja, false);
  arboles(naranjos, matNaranjo, true);

  // Realista: tronco grueso de datilera con un ensanche (la «piña») bajo las hojas.
  const estipe = REAL ? new THREE.LatheGeometry([[0, 0], [0.4, 0], [0.36, 0.08], [0.32, 0.5], [0.3, 0.92], [0.42, 0.98], [0.3, 1.03], [0, 1.03]].map(([a, b]) => new THREE.Vector2(a, b)), 14) : new THREE.CylinderGeometry(0.22, 0.3, 1, 9, 1);
  if (!REAL) estipe.translate(0, 0.5, 0);
  const penacho = REAL ? geoPalmaReal() : geoPenacho();
  const mE = new THREE.InstancedMesh(estipe, matEstipe, palmeras.length);
  const mP = new THREE.InstancedMesh(penacho, matPalma, palmeras.length);
  palmeras.forEach((a, i) => {
    const r = azar(Math.round(a.x * 100 + a.z * 7));
    const alto = Math.max(3, a.h - 1.5), g = 0.85 + r() * 0.35;
    q.setFromEuler(e.set((r() - 0.5) * 0.08, r() * 6.28, (r() - 0.5) * 0.08));
    s.set(g, alto, g); v.set(a.x, 0, a.z); m.compose(v, q, s); mE.setMatrixAt(i, m);
    s.set(g, g, g); v.set(a.x, alto - 0.1, a.z); m.compose(v, q, s); mP.setMatrixAt(i, m);
  });
  grupo.add(mE, mP);

  grupo.traverse(o => { if (o.isInstancedMesh) { o.castShadow = true; o.receiveShadow = true; o.computeBoundingSphere(); } });
  console.log(`[Reina] ${frondosas.length} árboles, ${naranjos.length} naranjos y ${palmeras.length} palmeras`);
  return { grupo, troncos: [...frondosas, ...naranjos, ...palmeras] };
}
