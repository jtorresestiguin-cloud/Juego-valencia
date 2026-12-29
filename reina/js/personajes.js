// Gente de dibujo: paseantes que andan por las calles reales de OSM alrededor del jugador, vendedores
// detrás de cada puesto del Mercat, clientes en los mostradores y personajes que encargan misiones.
// Personajes originales y sencillos: cabeza grande, ojos de dibujo, ropa de colores; todo instanciado
// por piezas (una malla por pieza), con un esqueleto mínimo (cuerpo, brazos y piernas) para andar y saludar.
import * as THREE from '../lib/three.js';
import { toon, azar, Rejilla, mezclarGeometrias } from './util.js';

// Piel de dibujo: amarillo de la tele en casi todos y algunos tonos marrones.
const PIEL = ['#ffd90f', '#ffd90f', '#ffd90f', '#ffd90f', '#ffd90f', '#ffd90f', '#fcd21c', '#ffdc2e', '#b5764a', '#8a5432', '#d39a62'];
const PELO = ['#2b1d14', '#4a2f1b', '#7a4a25', '#c9893a', '#e8c46a', '#1c1b22', '#b0442a', '#5b3a29'];
const CANAS = ['#d8d8d8', '#b9b9b9', '#eeeeee'];
const CAMISA = ['#e8402f', '#2f86c4', '#3aa36a', '#f2b53a', '#8e44ad', '#e86fa6', '#f6f1e4', '#16a2a2', '#ff8a3d', '#5468d4', '#c0392b', '#7fc6e8'];
const PANTALON = ['#2d4a7a', '#3b3b46', '#6b4a2f', '#2f6d4a', '#8a8f9a', '#1f2f55', '#c7b28a', '#a83f3f'];

const ni = g => g.index ? g.toNonIndexed() : g;
const une = lista => mezclarGeometrias(lista.map(g => { const h = ni(g); for (const k of Object.keys(h.attributes)) if (!['position', 'normal'].includes(k)) h.deleteAttribute(k); return h; }));
const esf = (r, x, y, z, sx = 1, sy = 1, sz = 1, w = 12, h = 8) => { const g = new THREE.SphereGeometry(r, w, h); g.scale(sx, sy, sz); g.translate(x, y, z); return g; };
const cap = (r, l, x, y, z) => { const g = new THREE.CapsuleGeometry(r, l, 3, 10); g.translate(x, y, z); return g; };

// Geometría de cada pieza en el espacio de su hueso (las extremidades cuelgan de la articulación).
// Estilo de dibujo animado de la tele: cabeza alta y grande, ojos enormes y saltones que sobresalen de la
// cara con la pupila como un punto, hocico marcado alrededor de la boca, nariz alargada, orejas en C y
// brazos finos. El contorno negro lo pone el post-proceso; los colores son planos (toon de 3 tonos).
const VIVO = 1.22; // los colores de la gente, algo más saturados y luminosos que el decorado
const CY = 1.67; // centro de la cabeza
const RH = 0.135; // radio de la cabeza
function geometrias() {
  const SY = 1.32, SZ = 1.0;
  const casquete = (abre, inclina, sx = 1.06, sy = SY * 1.02, sz = 1.07, dy = 0.004) => {
    const g = new THREE.SphereGeometry(RH, 16, 8, 0, Math.PI * 2, 0, Math.PI * abre);
    g.rotateX(inclina); g.scale(sx, sy, sz); g.translate(0, CY + dy, -0.004); return g;
  };
  // Ojos saltones: la esfera blanca asoma por delante de la cara; párpado del color de la piel (algunos).
  const OX = 0.054, OY = CY + 0.045, OZ = 0.108, OR = 0.056;
  const parpados = [-1, 1].map(s => { const g = new THREE.SphereGeometry(OR * 1.04, 14, 6, 0, Math.PI * 2, 0, Math.PI * 0.3); g.rotateX(0.3); g.translate(s * OX, OY, OZ); return g; });
  const nariz = new THREE.CapsuleGeometry(0.021, 0.07, 3, 8); nariz.rotateX(Math.PI / 2 - 0.25); nariz.translate(0, CY - 0.015, 0.15);
  const hocico = esf(0.078, 0, CY - 0.088, 0.072, 1.28, 0.78, 1.0, 16, 10);
  const boca = new THREE.TorusGeometry(0.04, 0.007, 4, 12, Math.PI * 0.85); boca.rotateZ(Math.PI + Math.PI * 0.075); boca.translate(0, CY - 0.088, 0.148);
  const barba = new THREE.SphereGeometry(RH * 1.03, 16, 8, -0.3, Math.PI + 0.6, Math.PI * 0.55, Math.PI * 0.4); barba.scale(1.05, SY, 1.08); barba.translate(0, CY, 0);
  const gafas = [];
  for (const s of [-1, 1]) {
    const aro = new THREE.TorusGeometry(OR * 1.05, 0.007, 5, 20); aro.translate(s * OX, OY, OZ + OR * 0.78); gafas.push(aro);
    const pat = new THREE.BoxGeometry(0.008, 0.008, 0.15); pat.translate(s * (RH + 0.006), OY, 0.04); gafas.push(pat);
  }
  const puente = new THREE.BoxGeometry(0.03, 0.007, 0.007); puente.translate(0, OY + 0.01, OZ + OR * 0.8); gafas.push(puente);
  const torso = new THREE.CylinderGeometry(0.19, 0.18, 0.52, 16); torso.scale(1, 1, 0.62); torso.translate(0, 1.17, 0);
  const hombros = new THREE.CapsuleGeometry(0.07, 0.29, 4, 10); hombros.rotateZ(Math.PI / 2); hombros.scale(1, 1, 0.85); hombros.translate(0, 1.39, 0);
  const cuelloV = [-1, 1].map(s => { const b = new THREE.BoxGeometry(0.024, 0.13, 0.012); b.rotateZ(s * 0.5); b.translate(s * 0.032, 1.4, 0.123); return b; });
  const cuelloR = new THREE.TorusGeometry(0.06, 0.012, 4, 14); cuelloR.rotateX(Math.PI / 2); cuelloR.scale(1, 1, 0.8); cuelloR.translate(0, 1.455, 0.0);
  const puno = new THREE.TorusGeometry(0.064, 0.013, 4, 12); puno.rotateX(Math.PI / 2); puno.translate(0, -0.2, 0);
  const falda = new THREE.CylinderGeometry(0.19, 0.31, 0.44, 14, 1, true); falda.translate(0, 0.84, 0);
  const delantal = new THREE.BoxGeometry(0.34, 0.6, 0.02); delantal.translate(0, 1.02, 0.115);
  const gorra = new THREE.SphereGeometry(RH * 1.08, 14, 6, 0, Math.PI * 2, 0, Math.PI * 0.4); gorra.scale(1.04, 1.2, 1.06); gorra.translate(0, CY + 0.045, 0);
  const visera = new THREE.CylinderGeometry(0.12, 0.12, 0.018, 14, 1, false, -Math.PI / 2, Math.PI); visera.translate(0, CY + 0.11, 0.1);
  // Pelo de punta (picos) y tupé, para variar siluetas.
  const picos = [];
  for (let i = 0; i < 7; i++) { const c = new THREE.ConeGeometry(0.035, 0.11, 6); const a = -0.9 + i * 0.3; c.rotateX(-0.5); c.rotateZ(-a * 0.8); c.translate(Math.sin(a) * 0.09, CY + RH * SY * 0.88 + Math.cos(a) * 0.02, -0.02 + Math.cos(a) * 0.02); picos.push(c); }
  return {
    cabeza: une([esf(RH, 0, CY, 0, 1, SY, SZ, 20, 16), hocico, nariz, cap(0.05, 0.08, 0, 1.49, 0),
      esf(0.032, -RH, CY - 0.01, -0.01, 0.4, 1.05, 0.9), esf(0.032, RH, CY - 0.01, -0.01, 0.4, 1.05, 0.9)]),
    ojos: une([esf(OR, -OX, OY, OZ, 1, 1.05, 1, 16, 12), esf(OR, OX, OY, OZ, 1, 1.05, 1, 16, 12)]),
    pupilas: une([esf(0.011, -OX * 0.92, OY - 0.004, OZ + OR * 0.97, 1, 1, 0.5, 8, 6), esf(0.011, OX * 0.92, OY - 0.004, OZ + OR * 0.97, 1, 1, 0.5, 8, 6)]),
    parpados: une(parpados),
    labios: une([boca]),
    torso: une([torso, hombros]),
    ribete: une([...cuelloV, cuelloR]),
    cadera: une([esf(0.17, 0, 0.92, 0, 1.06, 0.5, 0.66)]),
    manga: une([cap(0.064, 0.13, 0, -0.11, 0)]),
    puno: une([puno]),
    antebrazo: une([cap(0.04, 0.42, 0, -0.38, 0)]),
    mano: une([esf(0.05, 0, -0.66, 0.008, 0.85, 1.35, 0.62), cap(0.016, 0.04, 0.03, -0.6, 0.035)]),
    pierna: une([cap(0.072, 0.72, 0, -0.44, 0)]),
    zapato: une([esf(0.072, 0, -0.85, 0.05, 1.05, 0.55, 1.8)]),
    pelo0: une([casquete(0.42, -0.4)]),                                             // corto
    pelo1: une([casquete(0.5, -1.05, 1.07, SY * 1.02, 1.07, 0)]),                   // rapado con entradas
    pelo2: une([casquete(0.46, -0.3), (() => { const b = new THREE.CapsuleGeometry(0.11, 0.2, 4, 10); b.scale(1.3, 1, 0.55); b.translate(0, CY - 0.06, -0.085); return b; })()]), // melena
    pelo3: une([casquete(0.44, -0.3), esf(0.06, 0, CY + RH * SY + 0.02, -0.07)]),    // moño
    pelo4: une([casquete(0.4, -0.4), ...picos]),                                    // de punta
    barba: une([barba]),
    gafas: une(gafas),
    gorra: une([gorra, visera]),
    falda: une([falda]),
    delantal: une([delantal]),
  };
}

const PIEZAS = [
  ['cabeza', 'cuerpo', 'piel'], ['ojos', 'cuerpo', '#ffffff'], ['pupilas', 'cuerpo', '#141218'], ['labios', 'cuerpo', '#5a2a22'],
  ['parpados', 'cuerpo', 'piel', a => a.parpado],
  ['torso', 'cuerpo', 'camisa'], ['cadera', 'cuerpo', 'pantalon'], ['ribete', 'cuerpo', 'ribete', a => a.ribete],
  ['manga', 'brazoI', 'camisa'], ['manga', 'brazoD', 'camisa'],
  ['puno', 'brazoI', 'ribete', a => a.ribete], ['puno', 'brazoD', 'ribete', a => a.ribete],
  ['antebrazo', 'brazoI', 'antebrazo'], ['antebrazo', 'brazoD', 'antebrazo'], ['mano', 'brazoI', 'piel'], ['mano', 'brazoD', 'piel'],
  ['pierna', 'piernaI', 'pantalon'], ['pierna', 'piernaD', 'pantalon'], ['zapato', 'piernaI', 'zapato'], ['zapato', 'piernaD', 'zapato'],
  ['pelo0', 'cuerpo', 'pelo', a => a.estilo === 0 && !a.gorra], ['pelo1', 'cuerpo', 'pelo', a => a.estilo === 1 && !a.gorra],
  ['pelo2', 'cuerpo', 'pelo', a => a.estilo === 2 && !a.gorra], ['pelo3', 'cuerpo', 'pelo', a => a.estilo === 3 && !a.gorra], ['pelo4', 'cuerpo', 'pelo', a => a.estilo === 4 && !a.gorra],
  ['gorra', 'cuerpo', 'gorraC', a => a.gorra], ['barba', 'cuerpo', 'barbaC', a => a.barba], ['gafas', 'cuerpo', 'montura', a => a.gafas],
  ['falda', 'cuerpo', 'pantalon', a => a.falda], ['delantal', 'cuerpo', '#fbfaf4', a => a.delantal],
];

export function aspectoAzar(r, extra = {}) {
  const p = a => a[Math.floor(r() * a.length)];
  const mayor = r() < 0.16, nino = !mayor && r() < 0.1;
  const mujer = r() < 0.5;
  const piel = p(PIEL);
  const a = {
    piel, pelo: mayor ? p(CANAS) : p(PELO), camisa: p(CAMISA), pantalon: p(PANTALON), zapato: r() < 0.5 ? '#2b2b33' : '#f2f2f2',
    estilo: mujer ? (r() < 0.55 ? 2 : r() < 0.5 ? 3 : 0) : (r() < 0.45 ? 0 : r() < 0.55 ? 1 : 4),
    falda: mujer && r() < 0.4, gorra: r() < 0.1, gorraC: p(CAMISA), delantal: false,
    barba: !mujer && !nino && r() < 0.4, parpado: mayor || r() < 0.25, gafas: r() < (mayor ? 0.6 : 0.25), montura: r() < 0.7 ? '#24222a' : '#b08d57',
    ribete: r() < 0.25 ? p(['#1c1b22', '#f6f1e4', '#e8402f', '#f2b53a']) : null,
    labios: mujer && r() < 0.5 ? '#c4566a' : '#c98a7a',
    escala: nino ? 0.62 + r() * 0.08 : (mujer ? 0.93 : 0.98) + r() * 0.08, mayor,
  };
  // De vez en cuando, aficionados con camiseta blanca ribeteada de negro (sin escudos ni marcas).
  if (!mujer && !nino && r() < 0.1) Object.assign(a, { camisa: '#f7f7f2', ribete: '#1c1b22', pantalon: '#5a6b2f', estilo: 1, barba: true });
  a.barbaC = r() < 0.5 ? a.pelo : (a.piel === '#ffd90f' || a.piel.startsWith('#f') ? '#c9a35a' : '#5e3b24'); // barba o sombra de afeitar
  a.mangaLarga = r() < 0.25;
  a.antebrazo = a.mangaLarga ? a.camisa : a.piel;
  Object.assign(a, extra);
  if (extra.pelo && !extra.barbaC) a.barbaC = a.pelo;
  if (extra.camisa && !('antebrazo' in extra)) a.antebrazo = a.mangaLarga ? a.camisa : a.piel;
  return a;
}

export class Gente {
  constructor(escena, zona, { paseantes = 100, puestos = [], especiales = [] } = {}) {
    this.r = azar(2024);
    this.personas = [];
    // Grafo de calles (vértices de OSM unidos por tramos) para que los paseantes sigan calles reales.
    const nodos = new Map(), clave = (x, z) => Math.round(x * 2) + ',' + Math.round(z * 2);
    const nodo = (x, z) => { const k = clave(x, z); let n = nodos.get(k); if (!n) nodos.set(k, n = { x, z, vec: [] }); return n; };
    for (const c of zona.calles) {
      const ancho = Math.max(2.2, Math.min(c.ancho || 4, 10));
      for (let i = 0; i < c.p.length - 1; i++) {
        const a = nodo(...c.p[i]), b = nodo(...c.p[i + 1]);
        if (a === b) continue;
        a.vec.push({ n: b, ancho }); b.vec.push({ n: a, ancho });
      }
    }
    this.nodos = [...nodos.values()].filter(n => n.vec.length);
    this.rejN = new Rejilla(25);
    for (const n of this.nodos) this.rejN.meter(n, [n.x, n.z, n.x, n.z]);

    for (let i = 0; i < paseantes; i++) this.personas.push({ tipo: 'paseante', x: 1e5, z: 1e5, yaw: 0, fase: this.r() * 6, a: aspectoAzar(this.r), v: 1.0 + this.r() * 0.5, viva: false });
    for (const p of this.personas) if (p.a.mayor) p.v *= 0.75;
    for (const s of puestos) {
      if (!s.vendedor) continue;
      this.personas.push({ tipo: 'vendedor', x: s.vendedor.x, z: s.vendedor.z, yaw: s.vendedor.ang, yaw0: s.vendedor.ang, fase: this.r() * 6, a: aspectoAzar(this.r, { delantal: true, escala: 0.97 + this.r() * 0.08 }), puesto: s });
      // Algún cliente esperando en el mostrador (a un lado, para no tapar el sitio del jugador).
      if (this.r() < 0.3) {
        const lado = this.r() < 0.5 ? -1 : 1, rx = s.nz, rz = -s.nx;
        this.personas.push({ tipo: 'cliente', x: s.x + rx * lado * 1.0 - s.nx * 0.15, z: s.z + rz * lado * 1.0 - s.nz * 0.15, yaw: s.vendedor.ang + Math.PI, fase: this.r() * 6, a: aspectoAzar(this.r) });
      }
    }
    for (const e of especiales) this.personas.push({ tipo: 'npc', fase: 0, yaw: e.yaw ?? 0, ...e, a: aspectoAzar(this.r, e.aspecto) });

    // Una malla instanciada por pieza.
    const G = geometrias();
    this.mallas = [];
    const grupo = new THREE.Group(); grupo.name = 'gente';
    const color = new THREE.Color();
    for (const [geo, hueso, fuente, filtro] of PIEZAS) {
      const quien = this.personas.map((p, i) => (!filtro || filtro(p.a)) ? i : -1).filter(i => i >= 0);
      if (!quien.length) continue;
      const fijo = fuente.startsWith('#');
      const m = new THREE.InstancedMesh(G[geo], toon(fijo ? fuente : '#ffffff', { emissive: new THREE.Color(fijo ? fuente : '#000000').multiplyScalar(0.15) }), quien.length);
      m.castShadow = true; m.receiveShadow = false; m.frustumCulled = false;
      if (!fijo) quien.forEach((pi, k) => m.setColorAt(k, color.set(this.personas[pi].a[fuente]).multiplyScalar(VIVO)));
      grupo.add(m);
      this.mallas.push({ m, hueso, quien });
    }
    this.grupo = grupo;
    escena.add(grupo);
    this.huesos = this.personas.map(() => ({ cuerpo: new THREE.Matrix4(), brazoI: new THREE.Matrix4(), brazoD: new THREE.Matrix4(), piernaI: new THREE.Matrix4(), piernaD: new THREE.Matrix4() }));
    this.t = 0;
    this._m = new THREE.Matrix4(); this._q = new THREE.Quaternion(); this._e = new THREE.Euler(); this._v = new THREE.Vector3(); this._s = new THREE.Vector3();
  }

  // Coloca un paseante en un tramo de calle a cierta distancia del jugador.
  aparecer(p, jx, jz, dmin, dmax) {
    const cand = [...this.rejN.cerca(jx, jz, dmax)].filter(n => { const d = Math.hypot(n.x - jx, n.z - jz); return d > dmin && d < dmax; });
    if (!cand.length) { p.viva = false; p.x = 1e5; return; }
    const n = cand[Math.floor(this.r() * cand.length)], e = n.vec[Math.floor(this.r() * n.vec.length)];
    p.A = n; p.B = e.n; p.ancho = e.ancho; p.t = this.r() * Math.hypot(e.n.x - n.x, e.n.z - n.z);
    p.off = (this.r() * 2 - 1); p.viva = true; p.espera = 0;
  }

  actualizar(dt, jugador) {
    this.t += dt;
    const jx = jugador.pos.x, jz = jugador.pos.z;
    for (let i = 0; i < this.personas.length; i++) {
      const p = this.personas[i];
      let anda = 0;
      if (p.tipo === 'paseante') {
        if (!p.viva || Math.hypot(p.x - jx, p.z - jz) > 140) this.aparecer(p, jx, jz, p.viva ? 45 : 8, p.viva ? 110 : 100);
        if (!p.viva) continue;
        const dx = p.B.x - p.A.x, dz = p.B.z - p.A.z, L = Math.hypot(dx, dz) || 1;
        const ux = dx / L, uz = dz / L;
        // Si el jugador está justo delante, se para un momento.
        const fx = jx - p.x, fz = jz - p.z, dj = Math.hypot(fx, fz);
        if (dj < 1.6 && (fx * ux + fz * uz) > 0) p.espera = 0.8;
        if (p.espera > 0) p.espera -= dt; else { p.t += p.v * dt; anda = 1; }
        if (p.t >= L) {
          const prev = p.A; p.A = p.B; p.t -= L;
          let op = p.A.vec.filter(e => e.n !== prev); if (!op.length) op = p.A.vec;
          const e = op[Math.floor(this.r() * op.length)]; p.B = e.n; p.ancho = e.ancho;
        }
        const lat = p.off * Math.max(0.3, Math.min(p.ancho / 2 - 0.7, 2.6));
        p.x = p.A.x + ux * p.t - uz * lat; p.z = p.A.z + uz * p.t + ux * lat;
        const objetivo = Math.atan2(ux, uz);
        let d = objetivo - p.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); p.yaw += d * Math.min(1, dt * 6);
        if (anda) p.fase += dt * p.v * 5.2;
      } else if (p.tipo === 'vendedor' || p.tipo === 'npc') {
        // Miran al jugador si está cerca y le saludan.
        const dj = Math.hypot(jx - p.x, jz - p.z);
        const objetivo = dj < 6 ? Math.atan2(jx - p.x, jz - p.z) : (p.yaw0 ?? p.yaw);
        let d = objetivo - p.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); p.yaw += d * Math.min(1, dt * 4);
        p.saluda = dj < 4.5;
        p.fase += dt * 2;
      } else p.fase += dt * 1.5;

      // Empuja al jugador para que no atraviese a nadie.
      if (jugador.modo === 'pie') {
        const ex = jx - p.x, ez = jz - p.z, d = Math.hypot(ex, ez), m = 0.55 * p.a.escala;
        if (d < m && d > 1e-4) { jugador.pos.x = p.x + ex / d * m; jugador.pos.z = p.z + ez / d * m; }
      }
      this.esqueleto(i, p, anda);
    }
    for (const { m, hueso, quien } of this.mallas) {
      for (let k = 0; k < quien.length; k++) m.setMatrixAt(k, this.huesos[quien[k]][hueso]);
      m.instanceMatrix.needsUpdate = true;
    }
  }

  esqueleto(i, p, anda) {
    const h = this.huesos[i], s = p.a.escala, f = p.fase;
    const paso = anda ? Math.sin(f) : 0;
    const bote = anda ? Math.abs(Math.cos(f)) * 0.035 : Math.sin(f) * 0.008;
    this._q.setFromAxisAngle(this._v.set(0, 1, 0), p.yaw);
    h.cuerpo.compose(this._s.set(p.x, bote * s, p.z), this._q, this._v.set(s, s, s));
    const articula = (M, x, y, rx, rz) => {
      this._e.set(rx, 0, rz); this._q.setFromEuler(this._e);
      this._m.compose(this._s.set(x, y, 0), this._q, this._v.set(1, 1, 1));
      M.multiplyMatrices(h.cuerpo, this._m);
    };
    let bI = -paso * 0.5, bD = paso * 0.5, zI = -0.07, zD = 0.07;
    if (p.tipo === 'vendedor' || p.tipo === 'npc') {
      // Gestos: el vendedor mueve las manos; si el jugador se acerca, saluda con la derecha.
      bI = -0.35 + Math.sin(f * 1.3) * 0.12; bD = -0.35 + Math.cos(f * 1.1) * 0.12;
      if (p.saluda) { bD = -2.7; zD = 0.25 + Math.sin(this.t * 9 + i) * 0.35; }
    } else if (p.tipo === 'cliente') { bI = -0.25; bD = -0.6 + Math.sin(f) * 0.1; }
    articula(h.brazoI, -0.235, 1.41, bI, zI);
    articula(h.brazoD, 0.235, 1.41, bD, zD);
    articula(h.piernaI, -0.09, 0.9, paso * 0.55, 0);
    articula(h.piernaD, 0.09, 0.9, -paso * 0.55, 0);
  }
}
