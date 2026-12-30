// Coches genéricos (sin marcas) que circulan por las calzadas reales de OpenStreetMap.
// Con E el jugador se sube al más cercano y lo conduce; con E otra vez se baja y el coche queda aparcado.
import * as THREE from '../lib/three.js';
import { azar } from './util.js';

const COLORES = ['#f2f2f0', '#f2f2f0', '#c9ccd1', '#9ea3a8', '#1c1d20', '#2d3036', '#1f2d4a', '#7a1b1f', '#c7bfae', '#3f4a3c', '#b8352b', '#e8e4da'];

// ---------- Modelo: carrocería extruida de un perfil lateral, con pasos de rueda, cristales y ruedas ----------
let piezas = null;
function crearPiezas(entorno) {
  const p = {};
  p.goma = new THREE.MeshStandardNodeMaterial({ color: '#141416', roughness: 0.92 });
  p.llanta = new THREE.MeshStandardNodeMaterial({ color: '#b9bcc0', roughness: 0.3, metalness: 0.9, envMap: entorno });
  p.plastico = new THREE.MeshStandardNodeMaterial({ color: '#1d1e21', roughness: 0.7 });
  p.cristal = new THREE.MeshPhysicalNodeMaterial({ color: '#0d1218', roughness: 0.04, metalness: 0.1, clearcoat: 1, envMap: entorno, envMapIntensity: 1.2, side: THREE.DoubleSide });
  p.faro = new THREE.MeshStandardNodeMaterial({ color: '#f6f4ec', emissive: new THREE.Color('#fff6dc'), emissiveIntensity: 0.6, roughness: 0.15 });
  p.piloto = new THREE.MeshStandardNodeMaterial({ color: '#8a0f12', emissive: new THREE.Color('#ff1a1a'), emissiveIntensity: 0.35, roughness: 0.2 });
  p.matricula = new THREE.MeshStandardNodeMaterial({ color: '#f4f4f0', roughness: 0.5 });
  p.pinturas = new Map();
  p.pintura = color => {
    if (!p.pinturas.has(color)) p.pinturas.set(color, new THREE.MeshPhysicalNodeMaterial({ color, roughness: 0.32, metalness: 0.45, clearcoat: 1, clearcoatRoughness: 0.06, envMap: entorno }));
    return p.pinturas.get(color);
  };
  // Rueda: neumático (cilindro con canto redondeado) y llanta de 5 radios.
  const r = 0.33, anchoR = 0.22;
  const perfilN = [];
  for (let i = 0; i <= 12; i++) { const a = -Math.PI / 2 + i / 12 * Math.PI; perfilN.push(new THREE.Vector2(r - 0.05 + Math.cos(a) * 0.05, Math.sin(a) * anchoR / 2)); }
  perfilN.unshift(new THREE.Vector2(0.2, -anchoR / 2)); perfilN.push(new THREE.Vector2(0.2, anchoR / 2));
  p.gNeum = new THREE.LatheGeometry(perfilN, 28); p.gNeum.rotateZ(Math.PI / 2);
  const llanta = [new THREE.CylinderGeometry(0.215, 0.215, 0.05, 24)];
  for (let k = 0; k < 5; k++) { const b = new THREE.BoxGeometry(0.05, 0.36, 0.05); b.rotateX(k / 5 * Math.PI * 2); llanta.push(b); }
  llanta[0].rotateZ(Math.PI / 2);
  p.gLlanta = juntar(llanta);
  return p;
}
function juntar(lista) {
  const g = lista.map(x => x.index ? x.toNonIndexed() : x);
  const n = g.reduce((s, x) => s + x.attributes.position.count, 0);
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3);
  let o = 0;
  for (const x of g) { pos.set(x.attributes.position.array, o * 3); nor.set(x.attributes.normal.array, o * 3); o += x.attributes.position.count; }
  const r = new THREE.BufferGeometry();
  r.setAttribute('position', new THREE.BufferAttribute(pos, 3)); r.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  return r;
}

// Perfil lateral (x a lo largo, y altura) de la parte baja con los pasos de rueda recortados.
function perfilBajo(L, ejeD, ejeT, rArco) {
  const s = new THREE.Shape();
  const h0 = 0.2, hb = 0.95; // bajos y línea de cintura
  const f = L / 2, t = -L / 2;
  s.moveTo(t + 0.15, h0);
  // pasos de rueda: arco por encima de cada rueda, de donde corta la línea de los bajos
  const a0 = Math.asin((0.33 - h0) / rArco), dx = Math.cos(a0) * rArco;
  for (const eje of [ejeT, ejeD]) {
    s.lineTo(eje - dx, h0);
    s.absarc(eje, 0.33, rArco, Math.PI + a0, -a0, true);
  }
  s.lineTo(f - 0.12, h0);
  s.quadraticCurveTo(f + 0.02, h0 + 0.05, f, 0.5);         // paragolpes delantero
  s.quadraticCurveTo(f - 0.02, 0.78, f - 0.35, 0.82);       // morro
  s.lineTo(f - 1.05, hb);                                   // capó hasta el parabrisas
  s.lineTo(t + 0.25, hb);
  s.quadraticCurveTo(t - 0.02, hb, t, 0.7);                 // portón
  s.quadraticCurveTo(t - 0.02, h0 + 0.05, t + 0.15, h0);
  return s;
}
function perfilCabina(L, hTecho, larga) {
  const s = new THREE.Shape();
  const f = L / 2, t = -L / 2, hb = 0.94;
  s.moveTo(f - 1.05, hb);
  s.lineTo(f - 1.85, hTecho);
  s.lineTo(t + (larga ? 0.55 : 0.75), hTecho);
  s.lineTo(t + 0.18, hb);
  s.lineTo(f - 1.05, hb);
  return s;
}

export function crearCoche(entorno, color, tipo = 0) {
  piezas ||= crearPiezas(entorno);
  const P = piezas;
  const L = [4.1, 4.5, 3.7][tipo], A = [1.78, 1.82, 1.68][tipo], hT = [1.46, 1.44, 1.5][tipo];
  const ejeD = L / 2 - 0.85, ejeT = -L / 2 + 0.8, rArco = 0.4;
  const coche = new THREE.Group();
  const cuerpo = new THREE.Group(); coche.add(cuerpo);
  const ext = (forma, ancho, bisel) => {
    const g = new THREE.ExtrudeGeometry(forma, { depth: ancho - bisel * 2, bevelEnabled: true, bevelThickness: bisel, bevelSize: bisel * 0.8, bevelSegments: 3, curveSegments: 10 });
    g.translate(0, 0, -(ancho - bisel * 2) / 2);
    g.rotateY(-Math.PI / 2); // el largo queda en z (+z delante)
    return g;
  };
  const pintura = P.pintura(color);
  // Cabina del color del coche, más estrecha arriba; encima, ventanillas, parabrisas y luna trasera.
  const k = 0.16, hb = 0.94, Ac = A - 0.16;
  const estrechar = (g, y0, y1, kk) => {
    const a = g.attributes.position;
    for (let i = 0; i < a.count; i++) { const t = THREE.MathUtils.clamp((a.getY(i) - y0) / (y1 - y0), 0, 1); a.setX(i, a.getX(i) * (1 - kk * t)); }
    return g;
  };
  const bajo = new THREE.Mesh(ext(perfilBajo(L, ejeD, ejeT, rArco), A, 0.09), pintura);
  const cab = new THREE.Mesh(estrechar(ext(perfilCabina(L, hT, tipo === 1), Ac, 0.04), hb, hT + 0.04, k), pintura);
  cuerpo.add(bajo, cab);
  // Esquinas del perfil de la cabina (z a lo largo, y altura).
  const f = L / 2, t = -L / 2, tr = t + (tipo === 1 ? 0.55 : 0.75);
  const Pf = [f - 1.05, hb], Pft = [f - 1.85, hT], Ptt = [tr, hT], Pt = [t + 0.18, hb];
  const semi = y => (Ac / 2) * (1 - k * THREE.MathUtils.clamp((y - hb) / (hT + 0.04 - hb), 0, 1));
  const lerp2 = (a, b, u) => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u];
  const cristal = [];
  const quad = (a, b, c, d) => cristal.push(...a, ...b, ...c, ...a, ...c, ...d);
  // Ventanillas: el contorno de la cabina, metido 7 cm, partido por el montante B; un poco por fuera del costado.
  const m = 0.07, yb = hb + 0.06, yt = hT - 0.06;
  const zEn = (A1, A2, y) => A1[0] + (A2[0] - A1[0]) * (y - A1[1]) / (A2[1] - A1[1]);
  const zFb = zEn(Pf, Pft, yb) - m, zFt = zEn(Pf, Pft, yt) - m, zTb = zEn(Pt, Ptt, yb) + m, zTt = zEn(Pt, Ptt, yt) + m;
  const zB = (ejeD + ejeT) / 2 + 0.15;
  for (const s of [-1, 1]) {
    const xb = s * (semi(yb) + 0.012), xt = s * (semi(yt) + 0.012);
    const v = (z, y, x) => [x, y, z];
    const tramos = tipo === 1 ? [[zFb, zFt, zB + 0.06], [zB - 0.06, zB - 0.06, zTb, zTt]] : [[zFb, zFt, zB + 0.06], [zB - 0.06, zB - 0.06, zTb, zTt]];
    // delantera
    const [a, b, c] = tramos[0];
    s > 0 ? quad(v(a, yb, xb), v(c, yb, xb), v(c, yt, xt), v(b, yt, xt)) : quad(v(c, yb, xb), v(a, yb, xb), v(b, yt, xt), v(c, yt, xt));
    const [d, , e, g] = tramos[1];
    s > 0 ? quad(v(d, yb, xb), v(e, yb, xb), v(g, yt, xt), v(d, yt, xt)) : quad(v(e, yb, xb), v(d, yb, xb), v(d, yt, xt), v(g, yt, xt));
  }
  // Parabrisas y luna trasera: siguen la pendiente de la cabina, 1 cm por fuera.
  const luna = (A1, A2, haciaFuera) => {
    const u0 = 0.05, u1 = 0.94;
    const p0 = lerp2(A1, A2, u0), p1 = lerp2(A1, A2, u1);
    const dz = A2[0] - A1[0], dy = A2[1] - A1[1], l = Math.hypot(dz, dy);
    let nz = dy / l, ny = -dz / l; if (nz * haciaFuera < 0) { nz = -nz; ny = -ny; }
    const o = 0.046, w0 = semi(p0[1]) - 0.08, w1 = semi(p1[1]) - 0.08; // 1 cm por fuera del bisel
    const P = (pz, py, x) => [x, py + ny * o, pz + nz * o];
    const a = P(p0[0], p0[1], -w0), b = P(p0[0], p0[1], w0), c = P(p1[0], p1[1], w1), d = P(p1[0], p1[1], -w1);
    haciaFuera > 0 ? quad(a, b, c, d) : quad(b, a, d, c);
  };
  luna(Pf, Pft, 1); luna(Pt, Ptt, -1);
  const gC = new THREE.BufferGeometry();
  gC.setAttribute('position', new THREE.Float32BufferAttribute(cristal, 3));
  gC.computeVertexNormals();
  const vidrios = new THREE.Mesh(gC, P.cristal);
  cuerpo.add(vidrios);
  // Paragolpes, faros, pilotos y matrículas.
  const caja = (w, h, d, m, x, y, z) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); cuerpo.add(b); return b; };
  caja(A - 0.1, 0.16, 0.12, P.plastico, 0, 0.3, L / 2 + 0.04);
  caja(A - 0.1, 0.16, 0.12, P.plastico, 0, 0.3, -L / 2 - 0.04);
  for (const s of [-1, 1]) {
    caja(0.36, 0.11, 0.06, P.faro, s * (A / 2 - 0.3), 0.7, L / 2 + 0.02).rotation.x = -0.35;
    caja(0.3, 0.12, 0.05, P.piloto, s * (A / 2 - 0.25), 0.8, -L / 2 - 0.06);
    // retrovisores
    caja(0.2, 0.12, 0.08, pintura, s * (A / 2 + 0.06), 1.0, L / 2 - 1.15);
  }
  caja(0.52, 0.11, 0.02, P.matricula, 0, 0.45, L / 2 + 0.11);
  caja(0.52, 0.11, 0.02, P.matricula, 0, 0.55, -L / 2 - 0.085);
  // Ruedas
  const ruedas = [];
  for (const [z, delante] of [[ejeD, true], [ejeT, false]]) for (const s of [-1, 1]) {
    const eje = new THREE.Group(); eje.position.set(s * (A / 2 - 0.16), 0.33, z);
    const giro = new THREE.Group(); eje.add(giro);
    const n = new THREE.Mesh(P.gNeum, P.goma), ll = new THREE.Mesh(P.gLlanta, P.llanta);
    ll.position.x = s * 0.06;
    giro.add(n, ll);
    coche.add(eje); ruedas.push({ eje, giro, delante });
  }
  coche.traverse(o => { if (o.isMesh) { o.castShadow = true; } });
  return { obj: coche, ruedas, largo: L, ancho: A, color };
}

// Cielo simple para los reflejos de la pintura y los cristales.
export function entornoCielo(renderer) {
  const esc = new THREE.Scene();
  const g = new THREE.SphereGeometry(50, 32, 16);
  const { positionLocal, mix, vec3, smoothstep, normalize } = THREE.TSL;
  const m = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide });
  const y = normalize(positionLocal).y;
  m.colorNode = mix(mix(vec3(0.16, 0.15, 0.14), vec3(0.62, 0.6, 0.56), smoothstep(-0.3, 0.0, y)), mix(vec3(0.8, 0.86, 0.92), vec3(0.3, 0.5, 0.82), smoothstep(0.0, 0.7, y)), smoothstep(-0.02, 0.04, y));
  esc.add(new THREE.Mesh(g, m));
  const pm = new THREE.PMREMGenerator(renderer);
  const rt = pm.fromScene(esc, 0.02);
  return rt.texture;
}

// ---------- Tráfico ----------
export class Trafico {
  constructor(escena, zona, jugador, renderer, { n = 14, aviso = () => {} } = {}) {
    this.escena = escena; this.jug = jugador; this.aviso = aviso;
    this.r = azar(77);
    this.entorno = entornoCielo(renderer);
    this.grafo(zona);
    this.coches = [];
    for (let i = 0; i < n; i++) {
      const c = crearCoche(this.entorno, COLORES[Math.floor(this.r() * COLORES.length)], Math.floor(this.r() * 3));
      c.estado = 'ia'; c.v = 0; c.vmax = 6 + this.r() * 4; c.yaw = 0; c.giroRueda = 0; c.parado = 0;
      escena.add(c.obj);
      this.coches.push(c);
      this.colocar(c, true);
    }
    this.conduce = null;
    this.vel = document.getElementById('velocimetro');
    this.avisoE = document.getElementById('avisoCoche');
    this.avisoE?.addEventListener('click', () => { const c = this.cercano(3.2); if (c) this.subir(c); });
    // E: subir o bajar del coche (antes que las tiendas: escucha en captura y corta el evento).
    addEventListener('keydown', e => {
      if (e.code !== 'KeyE' || e.repeat || this.jug.pausa) return;
      if (this.conduce) { this.bajar(); e.stopImmediatePropagation(); return; }
      const c = this.cercano(3.2);
      if (c) { this.subir(c); e.stopImmediatePropagation(); }
    }, { capture: true });
  }

  // Grafo de calzadas: nodos en los extremos compartidos de las vías; aristas en los dos sentidos.
  grafo(zona) {
    const nodos = new Map(), clave = q => `${Math.round(q[0])},${Math.round(q[1])}`;
    const nodo = q => { const k = clave(q); if (!nodos.has(k)) nodos.set(k, { x: q[0], z: q[1], sal: [] }); return nodos.get(k); };
    this.aristas = [];
    for (const c of zona.calles) {
      if (c.tipo !== 'calzada' || c.p.length < 2) continue;
      const a = nodo(c.p[0]), b = nodo(c.p[c.p.length - 1]);
      const ida = { p: c.p, de: a, a: b, ancho: c.ancho || 6 }, vuelta = { p: [...c.p].reverse(), de: b, a: a, ancho: c.ancho || 6 };
      for (const e of [ida, vuelta]) {
        e.L = []; let s = 0;
        for (let i = 0; i < e.p.length - 1; i++) { e.L.push(s); s += Math.hypot(e.p[i + 1][0] - e.p[i][0], e.p[i + 1][1] - e.p[i][1]); }
        e.L.push(s); e.largo = s;
      }
      ida.inv = vuelta; vuelta.inv = ida;
      a.sal.push(ida); b.sal.push(vuelta);
      this.aristas.push(ida, vuelta);
    }
    this.aristas = this.aristas.filter(e => e.largo > 4);
  }
  // Punto de una arista a la distancia s, desplazado al carril derecho.
  punto(e, s, out) {
    let i = 0; while (i < e.p.length - 2 && e.L[i + 1] < s) i++;
    const a = e.p[i], b = e.p[i + 1], l = (e.L[i + 1] - e.L[i]) || 1, t = Math.min(1, Math.max(0, (s - e.L[i]) / l));
    const dx = (b[0] - a[0]) / l, dz = (b[1] - a[1]) / l;
    const carril = Math.min(1.7, Math.max(0.9, e.ancho / 4));
    out.x = a[0] + (b[0] - a[0]) * t - dz * carril; out.z = a[1] + (b[1] - a[1]) * t + dx * carril;
    out.yaw = Math.atan2(dx, dz);
    return out;
  }
  colocar(c, inicio) {
    const jx = this.jug.pos.x, jz = this.jug.pos.z;
    const cx = this.jug.cam.position.x, cz = this.jug.cam.position.z, fx = -Math.sin(this.jug.yaw), fz = -Math.cos(this.jug.yaw);
    const q = {};
    for (let k = 0; k < 80; k++) {
      const e = this.aristas[Math.floor(this.r() * this.aristas.length)];
      const s = this.r() * e.largo;
      this.punto(e, s, q);
      const d = Math.hypot(q.x - jx, q.z - jz);
      if (d < (inicio ? 15 : 60) || d > 170) continue;
      if (!inicio && (q.x - cx) * fx + (q.z - cz) * fz > 0 && d < 120) continue; // que no aparezca a la vista
      if (this.coches.some(o => o !== c && o.obj.visible && Math.hypot(o.obj.position.x - q.x, o.obj.position.z - q.z) < 9)) continue;
      c.e = e; c.s = s; c.v = c.vmax * 0.6; c.yaw = q.yaw; c.parado = 0; c.obj.visible = true;
      c.obj.position.set(q.x, 0, q.z); c.obj.rotation.y = q.yaw;
      return true;
    }
    c.obj.visible = false; return false;
  }
  cercano(r) {
    let mejor = null, dm = r;
    for (const c of this.coches) {
      if (!c.obj.visible) continue;
      const d = Math.hypot(c.obj.position.x - this.jug.pos.x, c.obj.position.z - this.jug.pos.z) - c.ancho / 2;
      if (d < dm) { dm = d; mejor = c; }
    }
    return mejor;
  }
  subir(c) {
    c.estado = 'jugador'; this.conduce = c;
    this.jug.coche = c; c.v = 0;
    if (this.jug.cuerpo) this.jug.cuerpo.obj.visible = false;
    this.jug.yaw = c.yaw + Math.PI; this.jug.pitch = -0.12;
    if (this.vel) this.vel.hidden = false;
    this.aviso('Conduces · W/S acelerar y frenar · A/D girar · Espacio freno de mano · E bajar');
  }
  bajar() {
    const c = this.conduce; if (!c) return;
    if (Math.abs(c.v) > 3) { this.aviso('Frena antes de bajar'); return; }
    c.estado = 'aparcado'; c.v = 0;
    this.conduce = null; this.jug.coche = null;
    // Sale por la puerta del conductor (lado izquierdo) o por la otra si hay pared.
    const sx = Math.cos(c.yaw), sz = -Math.sin(c.yaw);
    const p = this.jug.pos;
    p.set(c.obj.position.x + sx * (c.ancho / 2 + 0.6), 0, c.obj.position.z + sz * (c.ancho / 2 + 0.6));
    this.jug.colisionar(p, 0.35);
    this.jug.vel.set(0, 0, 0); this.jug.rumbo = c.yaw;
    if (this.vel) this.vel.hidden = true;
  }

  actualizar(dt) {
    const jug = this.jug, q = this.q ||= {};
    if (this.avisoE) { const ver = !this.conduce && jug.modo === 'pie' && !jug.pausa && !!this.cercano(3.2); if (this.avisoE.hidden === ver) this.avisoE.hidden = !ver; }
    for (const c of this.coches) {
      if (c.estado === 'jugador') { this.conducir(c, dt); continue; }
      if (c.estado === 'aparcado') {
        if (Math.hypot(c.obj.position.x - jug.pos.x, c.obj.position.z - jug.pos.z) > 260) { c.estado = 'ia'; c.vmax = 6 + this.r() * 4; this.colocar(c, false); }
        continue;
      }
      if (!c.obj.visible) { this.colocar(c, false); continue; }
      if (Math.hypot(c.obj.position.x - jug.pos.x, c.obj.position.z - jug.pos.z) > 220) { this.colocar(c, false); continue; }
      // ¿Algo delante? (coches, el jugador a pie o en coche): frena.
      const fx = Math.sin(c.yaw), fz = Math.cos(c.yaw);
      let libre = 99;
      const mira = (x, z, r) => {
        const dx = x - c.obj.position.x, dz = z - c.obj.position.z, ad = dx * fx + dz * fz, lat = Math.abs(dx * fz - dz * fx);
        if (ad > 0 && lat < r) libre = Math.min(libre, ad);
      };
      for (const o of this.coches) if (o !== c && o.obj.visible) mira(o.obj.position.x, o.obj.position.z, 1.6);
      mira(jug.pos.x, jug.pos.z, 1.5);
      const objetivo = libre < 5.5 ? 0 : libre < 14 ? c.vmax * (libre - 5.5) / 8.5 : c.vmax;
      c.v += Math.max(-8 * dt, Math.min(2.5 * dt, objetivo - c.v));
      if (c.v < 0.2 && libre < 6) c.parado += dt; else c.parado = 0;
      if (c.parado > 6) { this.colocar(c, false); continue; }
      c.s += c.v * dt;
      while (c.s > c.e.largo) {
        c.s -= c.e.largo;
        let op = c.e.a.sal.filter(e => e !== c.e.inv && e.largo > 4);
        if (!op.length) op = [c.e.inv];
        c.e = op[Math.floor(this.r() * op.length)];
      }
      this.punto(c.e, Math.min(c.s + 2.2, c.e.largo), q); // mira un poco adelante: curvas suaves
      const px = q.x, pz = q.z;
      this.punto(c.e, c.s, q);
      const objYaw = Math.atan2(px - q.x, pz - q.z);
      let d = objYaw - c.yaw; d = Math.atan2(Math.sin(d), Math.cos(d));
      c.yaw += d * Math.min(1, dt * 5);
      c.obj.position.x += (q.x - c.obj.position.x) * Math.min(1, dt * 6);
      c.obj.position.z += (q.z - c.obj.position.z) * Math.min(1, dt * 6);
      c.obj.rotation.y = c.yaw;
      c.giroRueda = THREE.MathUtils.clamp(d * 2, -0.5, 0.5);
      this.ruedas(c, dt);
    }
  }
  ruedas(c, dt) {
    for (const r of c.ruedas) {
      r.giro.rotation.x += c.v * dt / 0.33;
      r.eje.rotation.y = r.delante ? c.giroRueda : 0;
    }
  }

  // Conducción arcade: tracción, frenos, dirección según la velocidad y choques contra fachadas y bolardos.
  conducir(c, dt) {
    const jug = this.jug, k = jug.teclas;
    let acel = (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) - (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0) - jug.toque.vz;
    let dir = (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0) - (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - jug.toque.vx;
    for (const gp of navigator.getGamepads?.() || []) {
      if (!gp) continue;
      const z = a => Math.abs(a) < 0.15 ? 0 : a;
      dir -= z(gp.axes[0] || 0); acel += (gp.buttons[7]?.value || 0) - (gp.buttons[6]?.value || 0);
    }
    if (jug.pausa) acel = dir = 0;
    const freno = k.has('Space');
    const vmax = 19, vatras = -5;
    if (acel > 0) c.v += (c.v < 0 ? 9 : 5.5 * (1 - c.v / vmax)) * acel * dt;
    else if (acel < 0) c.v += (c.v > 0 ? -9 : -3 * (1 - c.v / vatras)) * -acel * dt;
    else c.v -= Math.sign(c.v) * Math.min(Math.abs(c.v), 1.6 * dt);
    if (freno) c.v -= Math.sign(c.v) * Math.min(Math.abs(c.v), 14 * dt);
    c.v = THREE.MathUtils.clamp(c.v, vatras, vmax);
    const maxG = 0.55 / (1 + Math.abs(c.v) / 9);
    c.giroRueda += (THREE.MathUtils.clamp(dir, -1, 1) * maxG - c.giroRueda) * Math.min(1, dt * 8);
    const batalla = c.largo * 0.6;
    c.yaw += c.v * Math.tan(c.giroRueda) / batalla * dt * (freno ? 1.5 : 1);
    const p = c.obj.position;
    p.x += Math.sin(c.yaw) * c.v * dt; p.z += Math.cos(c.yaw) * c.v * dt;
    // Choques: tres círculos a lo largo del coche contra los edificios, los postes y los otros coches.
    const fx = Math.sin(c.yaw), fz = Math.cos(c.yaw), rad = c.ancho / 2;
    let golpe = 0;
    for (const t of [-0.32, 0, 0.32]) {
      const cx = p.x + fx * t * c.largo, cz = p.z + fz * t * c.largo;
      const q = { x: cx, z: cz };
      jug.colisionar(q, rad);
      for (const o of this.coches) {
        if (o === c || !o.obj.visible) continue;
        const ex = q.x - o.obj.position.x, ez = q.z - o.obj.position.z, d = Math.hypot(ex, ez), m = rad + o.ancho / 2 + 0.2;
        if (d < m && d > 1e-4) { q.x = o.obj.position.x + ex / d * m; q.z = o.obj.position.z + ez / d * m; if (o.estado === 'ia') o.v = 0; }
      }
      const mx = q.x - cx, mz = q.z - cz;
      if (mx || mz) { p.x += mx; p.z += mz; golpe = Math.max(golpe, Math.hypot(mx, mz)); }
    }
    if (golpe > 0.02) c.v *= Math.max(0.2, 1 - golpe * 4);
    c.obj.rotation.y = c.yaw;
    // Inclinación leve de la carrocería al girar y frenar.
    c.obj.children[0].rotation.z = THREE.MathUtils.lerp(c.obj.children[0].rotation.z, -c.giroRueda * c.v * 0.006, Math.min(1, dt * 5));
    this.ruedas(c, dt);
    jug.pos.set(p.x, 0, p.z);
    jug.vel.set(fx * c.v, 0, fz * c.v);
    if (this.vel) this.vel.textContent = `${Math.round(Math.abs(c.v) * 3.6)} km/h`;
  }
  // Cámara de persecución: detrás del coche; el ratón la gira y vuelve sola detrás al conducir.
  camara(dt) {
    const c = this.conduce, jug = this.jug; if (!c) return;
    const detras = c.yaw + Math.PI;
    if (Math.abs(c.v) > 2 && performance.now() - (jug.ultimoRaton || 0) > 1200) {
      let d = detras - jug.yaw; d = Math.atan2(Math.sin(d), Math.cos(d));
      jug.yaw += d * Math.min(1, dt * 2.5);
    }
    const pitch = THREE.MathUtils.clamp(jug.pitch, -0.6, 0.3);
    const dist = 6.2 + Math.abs(c.v) * 0.08;
    const hx = -Math.sin(jug.yaw) * Math.cos(pitch), hz = -Math.cos(jug.yaw) * Math.cos(pitch);
    let d = dist;
    const ox = c.obj.position.x, oz = c.obj.position.z;
    for (const [ax, az, bx, bz] of jug.rej.cerca(ox - hx * d / 2, oz - hz * d / 2, d / 2 + 1)) {
      const rx = -hx * d, rz = -hz * d, sx = bx - ax, sz = bz - az, den = rx * sz - rz * sx;
      if (Math.abs(den) < 1e-9) continue;
      const t = ((ax - ox) * sz - (az - oz) * sx) / den, u = ((ax - ox) * rz - (az - oz) * rx) / den;
      if (t >= 0 && t <= 1 && u >= 0 && u <= 1) d = Math.min(d, Math.max(1.5, t * d - 0.4));
    }
    jug.cam.position.set(ox - hx * d, 1.9 + Math.sin(-pitch) * d * 0.5 + 0.4, oz - hz * d);
    jug.cam.rotation.set(pitch - 0.08, jug.yaw, 0, 'YXZ');
  }
}
