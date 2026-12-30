// Gente de dibujo: paseantes que andan por las calles reales de OSM alrededor del jugador, vendedores
// detrás de cada puesto del Mercat, clientes en los mostradores y personajes que encargan misiones.
// Estética de ilustración de dibujos de la tele: piel amarilla plana, contorno negro grueso (casco invertido
// por pieza), sombra muy suave y lavanda, ojos grandes que se tocan con pupila de punto y párpado, nariz
// alargada, hocico, cuello largo, brazos con codo, manos grandes de cuatro dedos, tronco redondeado y ropa de colores planos. Personajes originales.
// Con el modelo de Blender (persona3d.js) todos son una sola malla instanciada con poses horneadas; sin él
// (o con ?piezas) se usan figuras de piezas simples con un esqueleto mínimo para andar y saludar.
import * as THREE from '../lib/three.js';
import { azar, Rejilla, mezclarGeometrias } from './util.js';
import { mallaGente } from './persona3d.js';
import { CAPAS } from './gente2d.js';

const { normalWorld, positionLocal, normalLocal, vec3, mix, smoothstep, dot, float, distance, clamp, cameraPosition, mrt } = THREE.TSL;
// Los personajes van «en celuloide»: se marcan para que el filtro de gouache del fondo no los pinte.
const CEL = () => mrt({ pintable: float(0) });

const AMARILLO = '#fed90f';
const PIEL_CLARA = ['#f6cfae', '#f2c29c', '#f8d9bd', '#eab894', '#f4c8a6'];
const PIEL = [AMARILLO, AMARILLO, AMARILLO, AMARILLO, AMARILLO, AMARILLO, AMARILLO, '#a8693f', '#7c4a2c', '#c98d5a'];
const PELO = ['#3a2a1e', '#4a2f1b', '#5a3d27', '#1c1b22', '#7a4a25', '#c9893a', '#2a3550', '#9a9a9a'];
const CANAS = ['#c8c8cc', '#a9a9ae', '#e2e2e6'];
const CAMISA = ['#f7f7f4', '#f7f7f4', '#e8402f', '#3b7fd1', '#4fae5a', '#f2b53a', '#9b59b6', '#f08bb4', '#26b5b0', '#ff8a3d', '#7fc6e8', '#d9cfb8'];
const PANTALON = ['#4b5d2a', '#4b5d2a', '#2d4a7a', '#3b3b46', '#6b4a2f', '#8a8f9a', '#1f2f55', '#c7b28a'];

const ni = g => g.index ? g.toNonIndexed() : g;
const une = lista => mezclarGeometrias(lista.map(g => { const h = ni(g); for (const k of Object.keys(h.attributes)) if (!['position', 'normal'].includes(k)) h.deleteAttribute(k); return h; }));
const esf = (r, x, y, z, sx = 1, sy = 1, sz = 1, w = 18, h = 12) => { const g = new THREE.SphereGeometry(r, w, h); g.scale(sx, sy, sz); g.translate(x, y, z); return g; };
const cap = (r, l, x, y, z, seg = 12) => { const g = new THREE.CapsuleGeometry(r, l, 4, seg); g.translate(x, y, z); return g; };
const tubo = (r0, r1, l, x, y, z, seg = 14) => { const g = new THREE.CylinderGeometry(r0, r1, l, seg); g.translate(x, y, z); return g; };

// Medidas (persona de ~1,80 m). Cabeza alta: centro CY, radio RH, estirada en vertical SY.
const CY = 1.71, RH = 0.125, SY = 1.42;
const OX = 0.056, OY = CY + 0.045, OZ = 0.098, OR = 0.06; // ojos
const HOMBRO = [0.225, 1.38], CADERA = [0.1, 0.9];

function geometrias() {
  // Casquete de pelo: trozo de esfera alrededor del cráneo entre dos ángulos polares (desde arriba).
  const pelo = (desde, hasta, inclina = 0, extra = 1.06, frente = 1) => {
    const g = new THREE.SphereGeometry(RH * extra, 20, 10, 0, Math.PI * 2, Math.PI * desde, Math.PI * (hasta - desde));
    g.rotateX(inclina); g.scale(1, SY, frente); g.translate(0, CY, -0.006); return g;
  };
  const parpados = [-1, 1].map(s => { const g = new THREE.SphereGeometry(OR * 1.06, 18, 8, 0, Math.PI * 2, 0, Math.PI * 0.3); g.rotateX(0.28); g.translate(s * OX, OY, OZ); return g; });
  const nariz = new THREE.CapsuleGeometry(0.024, 0.075, 4, 10); nariz.rotateX(Math.PI / 2 - 0.3); nariz.translate(0, CY - 0.01, 0.145);
  const hocico = esf(0.085, 0, CY - 0.1, 0.055, 1.22, 0.9, 1.0);
  const boca = new THREE.TorusGeometry(0.038, 0.006, 4, 14, Math.PI * 0.8); boca.rotateZ(Math.PI * 1.1); boca.translate(0, CY - 0.105, 0.142);
  const oreja = s => { const t = new THREE.TorusGeometry(0.03, 0.012, 6, 12, Math.PI * 1.5); t.rotateY(s * Math.PI / 2); t.rotateX(Math.PI * 0.25); t.translate(s * (RH + 0.004), CY - 0.02, -0.005); return t; };
  // Barba: cubre hocico y mandíbula, con bigote encima de la boca y perilla.
  const barba = [
    (() => { const g = new THREE.SphereGeometry(0.09, 18, 10, -Math.PI * 0.1, Math.PI * 1.2, Math.PI * 0.6, Math.PI * 0.4); g.scale(1.26, 0.98, 1.05); g.translate(0, CY - 0.1, 0.055); return g; })(),
    (() => { const g = new THREE.SphereGeometry(RH * 1.02, 18, 10, -0.6, Math.PI + 1.2, Math.PI * 0.6, Math.PI * 0.32); g.scale(1, SY, 1.02); g.translate(0, CY, 0); return g; })(),
    esf(0.042, 0, CY - 0.075, 0.13, 1.55, 0.42, 0.55),
    esf(0.03, 0, CY - 0.2, 0.09, 1, 1.4, 0.8),
  ];
  const gafas = [];
  for (const s of [-1, 1]) {
    const aro = new THREE.TorusGeometry(OR * 1.08, 0.006, 5, 24); aro.translate(s * OX * 1.05, OY, OZ + OR * 0.72); gafas.push(aro);
    const pat = new THREE.BoxGeometry(0.007, 0.007, 0.15); pat.translate(s * (RH + 0.004), OY, 0.04); gafas.push(pat);
  }
  const puente = new THREE.BoxGeometry(0.028, 0.006, 0.006); puente.translate(0, OY + 0.02, OZ + OR * 0.85); gafas.push(puente);

  // Camiseta ancha y algo acampanada, hombros redondeados, cuello en pico y bajo con ribete.
  // Tronco de perfil redondeado (torneado): hombros caídos, pecho y algo de barriga, como en los dibujos.
  const perfil = [[0.001, 0.9], [0.17, 0.9], [0.2, 0.95], [0.215, 1.04], [0.222, 1.14], [0.214, 1.25], [0.2, 1.33], [0.175, 1.39], [0.13, 1.44], [0.075, 1.475], [0.001, 1.49]];
  const torso = new THREE.LatheGeometry(perfil.map(([r, y]) => new THREE.Vector2(r, y)), 24); torso.scale(1, 1, 0.64);
  const hombros = new THREE.CapsuleGeometry(0.075, 0.26, 4, 12); hombros.rotateZ(Math.PI / 2); hombros.scale(1, 0.9, 0.8); hombros.translate(0, 1.37, 0);
  const cuelloV = [-1, 1].map(s => { const b = new THREE.BoxGeometry(0.028, 0.13, 0.016); b.rotateZ(-s * 0.42); b.translate(s * 0.03, 1.41, 0.122); return b; });
  const cuelloR = new THREE.TorusGeometry(0.062, 0.013, 5, 16); cuelloR.rotateX(Math.PI / 2); cuelloR.scale(1, 1, 0.8); cuelloR.translate(0, 1.455, 0);
  const manga = tubo(0.07, 0.092, 0.24, 0, -0.1, 0, 18);
  const puno = new THREE.TorusGeometry(0.088, 0.013, 5, 14); puno.rotateX(Math.PI / 2); puno.translate(0, -0.22, 0);
  const curvaBrazo = new THREE.CatmullRomCurve3([[0, -0.1, 0], [0, -0.38, -0.025], [0.004, -0.5, 0.0], [0.008, -0.64, 0.03]].map(v => new THREE.Vector3(...v)));
  const brazoG = new THREE.TubeGeometry(curvaBrazo, 12, 0.043, 10, false);
  const dedos = [];
  for (let i = 0; i < 3; i++) { const d = cap(0.02, 0.055, -0.03 + i * 0.03, -0.76, 0.035, 6); dedos.push(d); }
  const pulgar = cap(0.019, 0.04, 0, 0, 0, 6); pulgar.rotateZ(0.5); pulgar.rotateX(-0.5); pulgar.translate(-0.005, -0.69, 0.075);
  const falda = tubo(0.2, 0.32, 0.44, 0, 0.84, 0, 16);
  const delantal = new THREE.BoxGeometry(0.36, 0.62, 0.02); delantal.translate(0, 1.02, 0.13);
  const gorra = new THREE.SphereGeometry(RH * 1.1, 18, 8, 0, Math.PI * 2, 0, Math.PI * 0.36); gorra.scale(1, SY * 0.9, 1.04); gorra.translate(0, CY + 0.04, 0);
  const visera = tubo(0.11, 0.11, 0.016, 0, CY + 0.12, 0.09); visera.scale(1, 1, 0.8);
  const picos = [];
  for (let i = 0; i < 9; i++) { const c = new THREE.ConeGeometry(0.03, 0.09, 6); const a = -1.2 + i * 0.3; c.rotateZ(-a * 0.7); c.rotateX(-0.3); c.translate(Math.sin(a) * 0.08, CY + RH * SY * 0.93 + Math.cos(a) * 0.01, -0.01); picos.push(c); }
  return {
    cabeza: une([esf(RH, 0, CY, 0, 1, SY, 1, 22, 16), hocico, nariz, tubo(0.05, 0.055, 0.2, 0, 1.5, 0, 12), oreja(-1), oreja(1)]),
    ojos: une([esf(OR, -OX, OY, OZ), esf(OR, OX, OY, OZ)]),
    pupilas: une([esf(0.012, -OX * 0.9, OY - 0.008, OZ + OR * 0.96, 1, 1, 0.5, 8, 6), esf(0.012, OX * 0.9, OY - 0.008, OZ + OR * 0.96, 1, 1, 0.5, 8, 6)]),
    parpados: une(parpados),
    labios: une([boca]),
    torso: une([torso, hombros]),
    ribete: une([...cuelloV, cuelloR]),
    cadera: une([esf(0.205, 0, 0.9, 0, 1.0, 0.42, 0.64, 22, 12)]),
    manga: une([manga]),
    puno: une([puno]),
    brazo: une([brazoG, esf(0.043, 0, -0.1, 0, 1, 1, 1, 10, 6)]),
    mano: une([esf(0.058, 0, -0.7, 0.035, 0.95, 1.05, 0.72), ...dedos, pulgar]),
    pierna: une([tubo(0.104, 0.098, 0.8, 0, -0.4, 0, 16), esf(0.104, 0, -0.02, 0, 1, 0.5, 1, 16, 8)]),
    zapato: une([esf(0.092, 0, -0.84, 0.06, 1.1, 0.6, 1.7), tubo(0.1, 0.1, 0.03, 0, -0.875, 0.035, 16).scale(1, 1, 1.6)]),
    pelo0: une([pelo(0, 0.52, -0.35)]),                                         // corto
    pelo1: une([pelo(0.3, 0.62, -0.75, 1.05)]),                                 // coronilla calva, pelo corto por los lados
    pelo2: une([pelo(0, 0.5, -0.3), (() => { const g = new THREE.CapsuleGeometry(0.095, 0.18, 4, 12); g.scale(1.3, 1, 0.5); g.translate(0, CY - 0.06, -0.09); return g; })()]), // melena
    pelo3: une([pelo(0, 0.5, -0.3), esf(0.065, 0, CY + RH * SY + 0.03, -0.06)]),  // moño
    pelo4: une([pelo(0, 0.45, -0.4), ...picos]),                                // de punta
    barba: une(barba),
    gafas: une(gafas),
    gorra: une([gorra, visera]),
    falda: une([falda]),
    delantal: une([delantal]),
  };
}

// Piezas: geometría, hueso, de dónde sale el color, quién la lleva y si lleva contorno.
const PIEZAS = [
  ['cabeza', 'cuerpo', 'piel'], ['ojos', 'cuerpo', '#ffffff'], ['pupilas', 'cuerpo', '#121014', null, false], ['labios', 'cuerpo', '#121014', null, false],
  ['parpados', 'cuerpo', 'piel', a => a.parpado],
  ['torso', 'cuerpo', 'camisa'], ['cadera', 'cuerpo', 'pantalon'], ['ribete', 'cuerpo', 'ribete', a => a.ribete],
  ['manga', 'brazoI', 'manga'], ['manga', 'brazoD', 'manga'],
  ['puno', 'brazoI', 'ribete', a => a.ribete], ['puno', 'brazoD', 'ribete', a => a.ribete],
  ['brazo', 'brazoI', 'antebrazo'], ['brazo', 'brazoD', 'antebrazo'], ['mano', 'brazoI', 'piel'], ['mano', 'brazoD', 'piel'],
  ['pierna', 'piernaI', 'pantalon'], ['pierna', 'piernaD', 'pantalon'], ['zapato', 'piernaI', 'zapato'], ['zapato', 'piernaD', 'zapato'],
  ['pelo0', 'cuerpo', 'pelo', a => a.estilo === 0 && !a.gorra], ['pelo1', 'cuerpo', 'pelo', a => a.estilo === 1 && !a.gorra],
  ['pelo2', 'cuerpo', 'pelo', a => a.estilo === 2 && !a.gorra], ['pelo3', 'cuerpo', 'pelo', a => a.estilo === 3 && !a.gorra],
  ['pelo4', 'cuerpo', 'pelo', a => a.estilo === 4 && !a.gorra],
  ['gorra', 'cuerpo', 'gorraC', a => a.gorra], ['barba', 'cuerpo', 'barbaC', a => a.barba], ['gafas', 'cuerpo', 'montura', a => a.gafas, false],
  ['falda', 'cuerpo', 'pantalon', a => a.falda], ['delantal', 'cuerpo', '#fbfaf4', a => a.delantal],
];

// El personaje de la ilustración de referencia (camiseta blanca con ribete negro, pantalón oliva, gafas
// redondas, barba castaña y coronilla despejada; sin escudos ni marcas).
export const REFERENCIA = { piel: AMARILLO, camisa: '#f7f7f4', ribete: '#1c1b22', pantalon: '#4b5d2a', estilo: 1, pelo: '#8f8a86', barba: true, barbaC: '#5a3c26',
  gafas: true, parpado: true, mangaLarga: false, zapato: '#2b2b33', gorra: false, falda: false, delantal: false, bolso: false, camara: false, gordo: 0.15, escala: 1 };

export function aspectoAzar(r, extra = {}) {
  const p = a => a[Math.floor(r() * a.length)];
  const mayor = r() < 0.16, nino = !mayor && r() < 0.1;
  const mujer = r() < 0.5;
  const a = {
    piel: p(PIEL), pelo: mayor ? p(CANAS) : p(PELO), camisa: p(CAMISA), pantalon: p(PANTALON), zapato: r() < 0.6 ? '#2b2b33' : '#f2f2f2',
    estilo: mujer ? (r() < 0.5 ? 2 : r() < 0.4 ? 3 : r() < 0.5 ? 5 : 0) : (r() < 0.42 ? 0 : r() < 0.5 ? 1 : r() < 0.6 ? 4 : 5),
    falda: mujer && r() < 0.4, gorra: r() < 0.08, gorraC: p(CAMISA), delantal: false,
    barba: !mujer && !nino && r() < 0.45, gafas: r() < (mayor ? 0.65 : 0.3), montura: '#121014',
    parpado: r() < 0.35, ribete: r() < 0.35 ? p(['#1c1b22', '#1c1b22', '#f6f1e4', '#e8402f']) : null,
    mangaLarga: r() < 0.2,
    gordo: nino ? 0 : r() < 0.3 ? 0.35 + r() * 0.65 : r() < 0.25 ? -0.3 - r() * 0.15 : 0,
    bolso: r() < (mujer ? 0.35 : 0.07), bolsoC: p(['#7a4a25', '#2b2b33', '#c0392b', '#d9b26a', '#2a6f5e']), camara: r() < 0.04,
    escala: nino ? 0.62 + r() * 0.08 : (mujer ? 0.93 : 0.98) + r() * 0.08, mayor, mujer,
  };
  a.barbaC = a.pelo;
  // Como la ilustración de referencia: camiseta blanca con ribete negro, pantalón verde oliva, gafas
  // redondas, barba castaña y coronilla despejada (sin escudos ni marcas).
  if (!mujer && !nino && r() < 0.18) Object.assign(a, REFERENCIA);
  Object.assign(a, extra);
  if (extra.pelo && !extra.barbaC) a.barbaC = a.pelo;
  if (!('antebrazo' in extra)) a.antebrazo = a.mangaLarga ? a.camisa : a.piel;
  a.manga = a.camisa;
  return a;
}

// Material de ilustración: color plano con una sombra suave lavanda (sin degradados ni brillos).
const DIR_SOL = new THREE.Vector3(0.45, 0.8, 0.4).normalize();
function plano(color) {
  const m = new THREE.MeshBasicNodeMaterial({ color: new THREE.Color(color) });
  const luz = smoothstep(-0.12, 0.05, dot(normalWorld, vec3(DIR_SOL.x, DIR_SOL.y, DIR_SOL.z)));
  m.colorNode = vec3(...new THREE.Color(color).toArray()).mul(mix(vec3(0.8, 0.78, 0.9), vec3(1, 1, 1), luz));
  m.mrtNode = CEL();
  return m;
}
// Contorno: copia de la pieza un poco inflada, negra y vista por dentro.
const GROSOR = 0.011;
const matContorno = (() => {
  const m = new THREE.MeshBasicNodeMaterial({ color: new THREE.Color('#121014'), side: THREE.BackSide });
  // Grosor proporcional a la distancia: el trazo mide casi lo mismo en pantalla de cerca y de lejos.
  m.mrtNode = CEL();
  m.positionNode = positionLocal.add(normalLocal.mul(clamp(distance(positionLocal, cameraPosition).mul(0.0019), GROSOR * 0.7, 0.05)));
  return m;
})();

export class Gente {
  constructor(escena, zona, { paseantes = 100, puestos = [], especiales = [], modelo = null, dibujo = null, real = null } = {}) {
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

    this.t = 0;
    this._m = new THREE.Matrix4(); this._q = new THREE.Quaternion(); this._e = new THREE.Euler(); this._v = new THREE.Vector3(); this._s = new THREE.Vector3();
    if (real) { this.real = real; return; }   // personas realistas (gentereal.js)
    if (dibujo) {
      // Personajes dibujados en 2D (gente2d.js): un recorte por persona con sus capas y su paleta.
      this.spr = dibujo;
      const bit = n => 2 ** CAPAS.indexOf(n);
      this.bits2 = { hablar: bit('hablar'), cerrados: bit('ojos_cerrados'), parpado: bit('parpado') };
      this.personas.forEach((p, k) => {
        const a = p.a;
        let m = 0;
        if (a.gorra) m += bit('gorra'); else if (a.coleta) m += bit('pelo6'); else m += bit('pelo' + (a.estilo ?? 0));
        for (const c of ['sombrero', 'pendientes', 'mofletes', 'bermudas', 'acreditacion']) if (a[c]) m += bit(c);
        if (a.barba) m += bit('barba');
        if (a.gafas) m += bit('gafas');
        if (a.falda) m += bit('falda');
        if (a.delantal) m += bit('delantal');
        if (a.parpado) m += bit('parpado');
        if (a.bolso) m += bit('bolso');
        if (a.camara) m += bit('camara');
        p.mascara = m;
        p.cuerpo = (a.gordo || 0) > 0.3 ? 1 : a.mujer || a.falda ? 2 : 0;
        // En el estilo «familia» la piel amarilla pasa a tonos claros naturales (variados por persona).
        const piel = dibujo.estilo === 'familia' && /^#f[ef]d90f$/i.test(a.piel) ? a.pielF ||  PIEL_CLARA[k % PIEL_CLARA.length] : a.piel;
        const ante = a.antebrazo === a.piel ? piel : a.antebrazo;
        dibujo.colores(k, { piel, camisa: a.camisa, ribete: a.ribete || a.camisa, pantalon: a.pantalon, zapato: a.zapato, pelo: a.pelo,
          barba: a.barbaC || a.pelo, gorra: a.gorraC, antebrazo: ante, blanco: '#ffffff', boca: '#4a1c1c', lengua: '#d4554a', delantal: '#fbfaf4',
          bolso: a.bolsoC || '#7a4a25', sombra: '#3a3f5a', piernas: a.falda || a.bermudas ? piel : a.pantalon, falda: a.pantalon,
          calcetin: '#ffffff', oro: a.oroC || '#e2b33c', mejillas: a.mejillasC || '#f2958a', tarjeta: '#ffffff', sombrero: a.sombreroC || '#d8cfa6', montura: a.montura || '#121014', metal: '#9aa3ad' });
      });
      this.grupo = dibujo.grupo;
      escena.add(this.grupo);
      return;
    }
    if (modelo) {
      // Personaje de Blender: una sola malla instanciada con poses horneadas.
      this.vat = mallaGente(Array.isArray(modelo) ? modelo : [modelo], this.personas.length);
      modelo = Array.isArray(modelo) ? modelo[0] : modelo;
      this.modelo = modelo;
      this.bits = { boca: 2 ** modelo.grupos.indexOf('boca'), hablar: 2 ** modelo.grupos.indexOf('hablar'), cerrados: 2 ** modelo.grupos.indexOf('ojos_cerrados'), parpado: 2 ** modelo.grupos.indexOf('parpado') };
      const bit = n => 2 ** modelo.grupos.indexOf(n);
      this.personas.forEach((p, k) => {
        const a = p.a;
        let m = bit('siempre');
        if (a.gorra) m += bit('gorra'); else m += bit('pelo' + (a.estilo ?? 0));
        if (a.barba) m += bit('barba');
        if (a.gafas) m += bit('gafas');
        if (a.falda) m += bit('falda');
        if (a.delantal) m += bit('delantal');
        if (a.parpado) m += bit('parpado');
        if (a.ribete) m += bit('ribete');
        if (a.bolso) m += bit('bolso');
        if (a.camara) m += bit('camara');
        p.mascara = m;
        const c = { piel: a.piel, camisa: a.camisa, ribete: a.ribete || a.camisa, pantalon: a.pantalon, zapato: a.zapato, pelo: a.pelo,
          barba: a.barbaC || a.pelo, gorra: a.gorraC, antebrazo: a.antebrazo, blanco: '#ffffff', negro: '#121014', montura: a.montura || '#121014', delantal: '#fbfaf4', bolso: a.bolsoC || '#7a4a25', lengua: '#c4453c' };
        this.vat.colores(k, modelo.regiones.map(r => c[r] || '#ff00ff'));
      });
      this.grupo = this.vat.grupo;
      escena.add(this.grupo);
      return;
    }
    // Sin modelo: figuras de piezas simples, una malla instanciada por pieza.
    const G = geometrias();
    this.mallas = [];
    const grupo = new THREE.Group(); grupo.name = 'gente';
    const color = new THREE.Color();
    for (const [geo, hueso, fuente, filtro, contorno] of PIEZAS) {
      const quien = this.personas.map((p, i) => (!filtro || filtro(p.a)) ? i : -1).filter(i => i >= 0);
      if (!quien.length) continue;
      const fijo = fuente.startsWith('#');
      const m = new THREE.InstancedMesh(G[geo], plano(fijo ? fuente : '#ffffff'), quien.length);
      m.castShadow = true; m.receiveShadow = false; m.frustumCulled = false;
      if (!fijo) quien.forEach((pi, k) => m.setColorAt(k, color.set(this.personas[pi].a[fuente])));
      grupo.add(m);
      this.mallas.push({ m, hueso, quien });
      if (contorno !== false) {
        const c = new THREE.InstancedMesh(G[geo], matContorno, quien.length);
        c.frustumCulled = false; c.castShadow = false;
        grupo.add(c);
        this.mallas.push({ m: c, hueso, quien });
      }
    }
    this.grupo = grupo;
    escena.add(grupo);
    this.huesos = this.personas.map(() => ({ cuerpo: new THREE.Matrix4(), brazoI: new THREE.Matrix4(), brazoD: new THREE.Matrix4(), piernaI: new THREE.Matrix4(), piernaD: new THREE.Matrix4() }));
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
    const tic = Math.floor(this.t * 12); this.paso12 = tic !== this.tic; this.tic = tic;
    const jx = jugador.pos.x, jz = jugador.pos.z;
    this._jx = jx; this._jz = jz;
    if (this.vat) this.vat.empezar();
    if (this.spr) this.spr.empezar();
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
      if (this.real) p._anda = anda; else if (this.spr) this.pose2d(i, p, anda); else if (this.vat) this.pose(i, p, anda); else this.esqueleto(i, p, anda);
    }
    if (this.real) { this.real.actualizar(dt, this.personas, jx, jz, this.camara); return; }
    if (this.spr) { this.spr.subir(this.camara, this.altoPantalla); return; }
    if (this.vat) { this.vat.subir(); return; }
    for (const { m, hueso, quien } of this.mallas) {
      for (let k = 0; k < quien.length; k++) m.setMatrixAt(k, this.huesos[quien[k]][hueso]);
      m.instanceMatrix.needsUpdate = true;
    }
  }

  // Pose del dibujo 2D: quieto, cuatro pasos de andar o saludo; parpadeo y boca al hablar como capas.
  pose2d(i, p, anda) {
    let n = 0;
    if (anda) n = 1 + (((Math.floor(p.fase / (2 * Math.PI) * 4) % 4) + 4) % 4);
    else if ((p.tipo === 'vendedor' || p.tipo === 'npc') && p.saluda) n = 5 + (Math.floor(this.t * 4 + i) % 2);
    const B = this.bits2;
    let m = p.mascara;
    const ciclo = 3.2 + (i % 7) * 0.45;
    if ((this.t + i * 1.37) % ciclo < 0.13) { m += B.cerrados; if (p.a.parpado) m -= B.parpado; }
    if ((p.tipo === 'vendedor' || p.tipo === 'npc') && p.saluda && Math.floor(this.t * 7 + i) % 3 !== 0 && Math.floor(this.t * 1.3 + i) % 4 !== 3) m += B.hablar;
    if (Math.hypot(p.x - this._jx, p.z - this._jz) > 170) return;
    this.spr.poner(i, p.x, 0, p.z, p.yaw, p.a.escala, n, p.cuerpo, m);
  }

  // Pose horneada: elige el ciclo según lo que hace cada uno y el fotograma (a 12 por segundo).
  pose(i, p, anda) {
    const C = this.modelo.clips;
    let clip, f;
    if (anda) { clip = C.andar; f = Math.floor(p.fase / (2 * Math.PI) * clip[1]); }
    else if (p.tipo === 'vendedor' || p.tipo === 'npc') { clip = p.saluda ? C.saludo : C.gesto; f = Math.floor((this.t + i * 0.37) * (p.saluda ? 10 : 8)); }
    else if (p.tipo === 'cliente') { clip = C.mostrador; f = Math.floor((this.t + i * 0.5) * 3); }
    else { clip = C.quieto; f = Math.floor((this.t + i * 0.41) * 6); }
    const marco = clip[0] + ((f % clip[1]) + clip[1]) % clip[1];
    // Cara viva: parpadeo de vez en cuando y boca que se mueve al hablar con el jugador.
    const B = this.bits;
    let m = p.mascara;
    const ciclo = 3.2 + (i % 7) * 0.45;
    if ((this.t + i * 1.37) % ciclo < 0.13) { m += B.cerrados; if (p.a.parpado) m -= B.parpado; }
    const habla = (p.tipo === 'vendedor' || p.tipo === 'npc') && p.saluda && Math.floor(this.t * 7 + i) % 3 !== 0 && Math.floor(this.t * 1.3 + i) % 4 !== 3;
    m += habla ? B.hablar : B.boca;
    // Detalle según la distancia al jugador: de cerca el modelo completo, de lejos el ligero.
    const d = Math.hypot(p.x - this._jx, p.z - this._jz);
    if (d > 160) return;
    this.vat.poner(i, p.x, 0, p.z, p.yaw, p.a.escala, marco, m, p.a.gordo || 0, d < 16 ? 0 : 1);
  }

  esqueleto(i, p, anda) {
    // Poses a 12 por segundo, como la animación de dibujos «en dos»; el desplazamiento sigue siendo suave.
    if (this.paso12 || p.fq === undefined) { p.fq = p.fase; p.saludaT = this.t; }
    const h = this.huesos[i], s = p.a.escala, f = p.fq;
    const paso = anda ? Math.sin(f) : 0;
    const bote = anda ? Math.abs(Math.cos(f)) * 0.035 : Math.sin(f) * 0.008;
    this._q.setFromAxisAngle(this._v.set(0, 1, 0), p.yaw);
    h.cuerpo.compose(this._s.set(p.x, bote * s, p.z), this._q, this._v.set(s, s, s));
    const articula = (M, x, y, rx, rz) => {
      this._e.set(rx, 0, rz); this._q.setFromEuler(this._e);
      this._m.compose(this._s.set(x, y, 0), this._q, this._v.set(1, 1, 1));
      M.multiplyMatrices(h.cuerpo, this._m);
    };
    let bI = -paso * 0.5, bD = paso * 0.5, zI = -0.11, zD = 0.11;
    if (p.tipo === 'vendedor' || p.tipo === 'npc') {
      // Gestos: el vendedor mueve las manos; si el jugador se acerca, saluda con la derecha.
      bI = -0.35 + Math.sin(f * 1.3) * 0.12; bD = -0.35 + Math.cos(f * 1.1) * 0.12;
      if (p.saluda) { bD = -2.7; zD = 0.25 + Math.sin(p.saludaT * 9 + i) * 0.35; }
    } else if (p.tipo === 'cliente') { bI = -0.25; bD = -0.6 + Math.sin(f) * 0.1; }
    articula(h.brazoI, -HOMBRO[0], HOMBRO[1], bI, zI);
    articula(h.brazoD, HOMBRO[0], HOMBRO[1], bD, zD);
    articula(h.piernaI, -CADERA[0], CADERA[1], paso * 0.55, 0);
    articula(h.piernaD, CADERA[0], CADERA[1], -paso * 0.55, 0);
  }
}
