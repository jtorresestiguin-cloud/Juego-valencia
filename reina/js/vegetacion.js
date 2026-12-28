// Árboles del inventario municipal (posición, tipo, altura y copa reales), construidos como en los juegos:
// tronco con corteza escaneada y copa de «tarjetas» con hojas reales recortadas; palmeras con hojas arqueadas.
import * as THREE from '../lib/three.js';
import { R, textura, azar, mezclarGeometrias } from './util.js';

const { texture, uv, vec2, vec3, float, mix, normalMap, positionLocal, hash, instanceIndex } = THREE.TSL;

// Copa unitaria: unas 26 tarjetas cruzadas dentro de una esfera de radio 1, con normales «esféricas»
// (apuntan hacia fuera desde el centro) para que la luz caiga en la copa como una masa y no carta a carta.
function geoCopa(semilla, nCartas = 26) {
  const r = azar(semilla), lista = [];
  for (let i = 0; i < nCartas; i++) {
    const g = new THREE.PlaneGeometry(1.25, 1.25);
    g.rotateX(r() * Math.PI); g.rotateY(r() * Math.PI * 2); g.rotateZ((r() - 0.5) * 1.2);
    const d = Math.cbrt(r()) * 0.55, a = r() * Math.PI * 2, b = Math.acos(2 * r() - 1);
    g.translate(Math.sin(b) * Math.cos(a) * d, Math.cos(b) * d * 0.8, Math.sin(b) * Math.sin(a) * d);
    lista.push(g);
  }
  const g = mezclarGeometrias(lista);
  const p = g.attributes.position, n = g.attributes.normal, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).multiply(new THREE.Vector3(1, 1.25, 1)).normalize(); n.setXYZ(i, v.x, v.y, v.z); }
  return g;
}

function geoTronco(alto = 1, radio = 0.06, ramas = true) {
  const lista = [];
  const t = new THREE.CylinderGeometry(radio * 0.7, radio, alto, 8, 1, true); t.translate(0, alto / 2, 0); lista.push(t);
  if (ramas) {
    const r = azar(7);
    for (let i = 0; i < 4; i++) {
      const b = new THREE.CylinderGeometry(radio * 0.25, radio * 0.45, alto * 0.45, 5, 1, true);
      b.translate(0, alto * 0.22, 0); b.rotateZ(0.6 + r() * 0.3); b.rotateY(i * Math.PI / 2 + r()); b.translate(0, alto * 0.82, 0);
      lista.push(b);
    }
  }
  return mezclarGeometrias(lista);
}

// Palmera: penacho de 22 hojas arqueadas (tiras de 4 tramos) y unas hojas secas colgando.
function geoPenacho() {
  const r = azar(99), lista = [];
  for (let i = 0; i < 26; i++) {
    const seca = i >= 20;
    const largo = seca ? 2.2 : 3.2 + r() * 1.0, ancho = seca ? 0.5 : 0.85;
    const g = new THREE.PlaneGeometry(ancho, largo, 1, 6);
    g.translate(0, largo / 2, 0);
    const p = g.attributes.position;
    const subida = seca ? -1.4 : 0.9 - r() * 1.3; // inclinación inicial
    for (let k = 0; k < p.count; k++) {
      const yy = p.getY(k), t = yy / largo;
      const ang = subida - t * t * (seca ? 0.6 : 2.4);
      // la hoja se dobla en V a lo largo del raquis
      const x = p.getX(k), z = Math.abs(x) * 0.35;
      p.setXYZ(k, x, Math.sin(ang) * yy * 0.9, Math.cos(ang) * yy + z);
    }
    g.rotateY((i / 20) * Math.PI * 2 + r() * 0.3);
    lista.push(g);
  }
  const g = mezclarGeometrias(lista);
  g.computeVertexNormals();
  return g;
}

export async function crearVegetacion(zona, obstaculosRej) {
  const [copaT, palmaT, cortezaC, cortezaN] = await Promise.all([
    textura(`${R}tex/copa.png`, { color: true, repetir: false }),
    textura(`${R}tex/palma.png`, { color: true, repetir: false }),
    textura(`${R}tex/corteza_color.jpg`, { color: true }),
    textura(`${R}tex/corteza_normal.jpg`),
  ]);

  // Variación de tono por árbol (cada instancia, un verde algo distinto).
  const variacion = mix(vec3(0.85, 0.95, 0.8), vec3(1.15, 1.08, 0.95), hash(instanceIndex.add(3)));

  const matHoja = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide, alphaTest: 0.45 });
  const cH = texture(copaT, uv());
  matHoja.colorNode = cH.rgb.mul(variacion).mul(1.1);
  matHoja.opacityNode = cH.a;
  matHoja.roughnessNode = float(0.75);
  // Algo de luz que atraviesa las hojas (translucidez barata).
  matHoja.emissiveNode = cH.rgb.mul(variacion).mul(0.06);

  const matPalma = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide, alphaTest: 0.45 });
  const cP = texture(palmaT, uv());
  matPalma.colorNode = cP.rgb.mul(variacion).mul(1.05);
  matPalma.opacityNode = cP.a;
  matPalma.roughnessNode = float(0.7);
  matPalma.emissiveNode = cP.rgb.mul(0.05);

  const matCorteza = new THREE.MeshStandardNodeMaterial();
  const uvC = uv().mul(vec2(2, 6));
  matCorteza.colorNode = texture(cortezaC, uvC).rgb.mul(0.85);
  matCorteza.normalNode = normalMap(texture(cortezaN, uvC));
  matCorteza.roughnessNode = float(0.9);

  // Tronco de palmera: anillos de las bases de las hojas caídas.
  const matEstipe = new THREE.MeshStandardNodeMaterial();
  const anillo = positionLocal.y.mul(9).fract();
  matEstipe.colorNode = texture(cortezaC, uv().mul(vec2(1, 4))).rgb.mul(vec3(0.95, 0.85, 0.7)).mul(mix(float(0.65), float(1.05), anillo));
  matEstipe.normalNode = normalMap(texture(cortezaN, uv().mul(vec2(1, 4))));
  matEstipe.roughnessNode = float(0.95);

  const frondosas = [], palmeras = [];
  for (const [tipo, alto, copa, x, z] of zona.arboles) {
    if (obstaculosRej && obstaculosRej(x, z)) continue; // árboles de patios interiores: fuera
    const h = Math.max(3, alto || 6), c = Math.max(2, copa || h * 0.55);
    (tipo === 2 ? palmeras : frondosas).push({ x, z, h, c, tipo });
  }

  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(), v = new THREE.Vector3();
  const grupo = new THREE.Group();

  // Frondosas, cítricos (naranjos) y coníferas.
  const copas = [geoCopa(1), geoCopa(2), geoCopa(3)];
  const tronco = geoTronco(1, 0.06);
  const mT = new THREE.InstancedMesh(tronco, matCorteza, frondosas.length);
  const mC = copas.map(g => new THREE.InstancedMesh(g, matHoja, frondosas.length));
  const cuenta = [0, 0, 0];
  frondosas.forEach((a, i) => {
    const r = azar(Math.round(a.x * 100 + a.z * 7));
    const naranjo = a.tipo === 3, conifera = a.tipo === 1;
    const altoTronco = naranjo ? a.h * 0.35 : a.h * 0.48;
    const radioCopa = Math.min(a.c / 2, a.h * 0.55) * (naranjo ? 1.05 : 1);
    q.setFromEuler(e.set(0, r() * 6.28, 0));
    s.set(2 + a.h * 0.25, altoTronco + radioCopa * 0.5, 2 + a.h * 0.25); v.set(a.x, 0, a.z);
    m.compose(v, q, s); mT.setMatrixAt(i, m);
    const k = Math.floor(r() * 3);
    s.set(radioCopa, radioCopa * (conifera ? 1.8 : naranjo ? 0.9 : 1.0), radioCopa); v.set(a.x, altoTronco + radioCopa * (conifera ? 1.5 : 0.85), a.z);
    m.compose(v, q, s); mC[k].setMatrixAt(cuenta[k]++, m);
  });
  mC.forEach((x, k) => { x.count = cuenta[k]; });
  grupo.add(mT, ...mC);

  // Palmeras.
  const estipe = new THREE.CylinderGeometry(0.2, 0.28, 1, 10, 1, true); estipe.translate(0, 0.5, 0);
  const penacho = geoPenacho();
  const mE = new THREE.InstancedMesh(estipe, matEstipe, palmeras.length);
  const mP = new THREE.InstancedMesh(penacho, matPalma, palmeras.length);
  palmeras.forEach((a, i) => {
    const r = azar(Math.round(a.x * 100 + a.z * 7));
    const alto = Math.max(3, a.h - 1.5), g = 0.85 + r() * 0.35;
    q.setFromEuler(e.set((r() - 0.5) * 0.06, r() * 6.28, (r() - 0.5) * 0.06));
    s.set(g, alto, g); v.set(a.x, 0, a.z); m.compose(v, q, s); mE.setMatrixAt(i, m);
    s.set(g, g, g); v.set(a.x, alto - 0.2, a.z); m.compose(v, q, s); mP.setMatrixAt(i, m);
  });
  grupo.add(mE, mP);

  grupo.traverse(o => { if (o.isInstancedMesh) { o.castShadow = true; o.receiveShadow = true; o.computeBoundingSphere(); } });
  console.log(`[Reina] ${frondosas.length} árboles y ${palmeras.length} palmeras`);
  return { grupo, troncos: [...frondosas, ...palmeras] };
}
