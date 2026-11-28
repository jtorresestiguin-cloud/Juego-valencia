'use strict';
// ---------- Vehículos ----------
const CAR_TYPES = {
  compact: { len: 3.8, wid: 1.85, h: 1.45, max: 30, acc: 16, colors: ['#e74c3c', '#f1c40f', '#3498db', '#2ecc71', '#ecf0f1', '#ff8c42', '#9b59b6', '#1abc9c'] },
  sedan: { len: 4.6, wid: 2.0, h: 1.45, max: 36, acc: 18, colors: ['#2c3e50', '#bdc3c7', '#c0392b', '#2980b9', '#ecf0f1', '#16a085', '#8e44ad', '#7f8c8d'] },
  van: { len: 5.0, wid: 2.15, h: 2.3, max: 26, acc: 12, colors: ['#ecf0f1', '#f39c12', '#27ae60', '#95a5a6'] },
  taxi: { len: 4.6, wid: 2.0, h: 1.45, max: 34, acc: 18, colors: ['#ffffff'] },
  police: { len: 4.7, wid: 2.05, h: 1.5, max: 40, acc: 22, colors: ['#ffffff'] },
  bus: { len: 11, wid: 2.6, h: 3.3, max: 20, acc: 8, colors: ['#d7262e'] },
  sport: { len: 4.4, wid: 2.0, h: 1.3, max: 48, acc: 28, colors: ['#ff2d55', '#ffcc00', '#00c2a8'] },
};
// ===== Modelos de coche (carrocería extruida con biseles, cristal, ruedas y luces) =====
// Índices de material: 0 pintura, 1 cristal, 2 plástico, 3 cromo, 4 neumático, 5 faro, 6 piloto, 7 matrícula
const CAR_MATS = {};
function carSharedMats() {
  if (CAR_MATS.glass) return CAR_MATS;
  CAR_MATS.glass = new THREE.MeshPhysicalMaterial({ color: 0x0b1016, metalness: 0.1, roughness: 0.04, envMapIntensity: 1.6, clearcoat: 1 });
  CAR_MATS.plastic = new THREE.MeshStandardMaterial({ color: 0x18191b, roughness: 0.6, metalness: 0.1 });
  CAR_MATS.chrome = new THREE.MeshStandardMaterial({ color: 0xd9dadc, roughness: 0.18, metalness: 1 });
  CAR_MATS.tire = new THREE.MeshStandardMaterial({ color: 0x141414, roughness: 0.92, metalness: 0 });
  CAR_MATS.head = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff1d0, emissiveIntensity: 0.6, roughness: 0.1 });
  CAR_MATS.tail = new THREE.MeshStandardMaterial({ color: 0x550000, emissive: 0xff1a1a, emissiveIntensity: 0.6, roughness: 0.2 });
  CAR_MATS.plate = new THREE.MeshStandardMaterial({ color: 0xf4f4f0, roughness: 0.5 });
  if (TOON.on) { CAR_MATS.glass = new THREE.MeshStandardMaterial({ color: 0x8fd0f5 }); CAR_MATS.chrome = new THREE.MeshStandardMaterial({ color: 0xe8eef2 }); for (const k of Object.keys(CAR_MATS)) CAR_MATS[k] = toonMat(CAR_MATS[k]); }
  return CAR_MATS;
}
const _paintCache = new Map();
function paintMat(color) {
  let m = _paintCache.get(color);
  if (!m) { m = new THREE.MeshPhysicalMaterial({ color, metalness: 0.55, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.05, envMapIntensity: 1.2 }); if (TOON.on) m = toonMat(m); _paintCache.set(color, m); }
  return m;
}
function extrudeProfile(pts, width, bevel = 0.07) {
  const sh = new THREE.Shape(); sh.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) sh.lineTo(pts[i][0], pts[i][1]); sh.closePath();
  const g = new THREE.ExtrudeGeometry(sh, { depth: width - bevel * 2, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3, curveSegments: 4 });
  g.translate(0, 0, -(width - bevel * 2) / 2); g.rotateY(-Math.PI / 2); // x (largo) -> z, z (ancho) -> x
  return g;
}
// Perfiles laterales (x = largo desde la trasera, y = altura) por tipo
const CAR_SHAPES = {
  compact: (L) => ({ body: [[-L / 2, 0.32], [L / 2, 0.32], [L / 2, 0.72], [L / 2 - 0.25, 0.86], [L / 2 - 0.95, 0.96], [-L / 2 + 0.25, 1.0], [-L / 2, 0.92]], belt: 0.96, cab: [[-L / 2 + 0.15, 0.98], [-L / 2 + 0.3, 1.42], [L / 2 - 1.55, 1.45], [L / 2 - 0.95, 0.97]] }),
  sedan: (L) => ({ body: [[-L / 2, 0.32], [L / 2, 0.32], [L / 2, 0.7], [L / 2 - 0.2, 0.82], [L / 2 - 1.1, 0.95], [-L / 2 + 0.95, 0.98], [-L / 2 + 0.25, 0.93], [-L / 2, 0.84]], belt: 0.97, cab: [[-L / 2 + 0.95, 0.97], [-L / 2 + 1.55, 1.42], [L / 2 - 1.9, 1.45], [L / 2 - 1.1, 0.95]] }),
  sport: (L) => ({ body: [[-L / 2, 0.26], [L / 2, 0.26], [L / 2, 0.55], [L / 2 - 0.3, 0.66], [L / 2 - 1.5, 0.82], [-L / 2 + 0.6, 0.86], [-L / 2, 0.8]], belt: 0.84, cab: [[-L / 2 + 0.6, 0.85], [-L / 2 + 1.5, 1.2], [L / 2 - 2.2, 1.22], [L / 2 - 1.5, 0.82]] }),
  van: (L) => ({ body: [[-L / 2, 0.35], [L / 2, 0.35], [L / 2, 0.85], [L / 2 - 0.35, 1.05], [-L / 2, 1.1]], belt: 1.1, cab: [[-L / 2 + 0.05, 1.08], [-L / 2 + 0.05, 2.2], [L / 2 - 0.9, 2.22], [L / 2 - 0.35, 1.05]] }),
};
CAR_SHAPES.taxi = CAR_SHAPES.sedan; CAR_SHAPES.police = CAR_SHAPES.sedan;
const carGeoCache = new Map();
function carGeometry(type) {
  if (carGeoCache.has(type)) return carGeoCache.get(type);
  const d = CAR_TYPES[type], L = d.len, W = d.wid;
  const parts = [[], [], [], [], [], [], [], []];
  const add = (mi, g, m) => { if (m) g.applyMatrix4(m); parts[mi].push(g.index ? g.toNonIndexed() : g); };
  let wheelR = 0.36, wheelZ = L / 2 - 0.85, lightY = 0.72;
  if (type === 'bus') {
    add(0, new THREE.RoundedBoxGeometry(W, 2.9, L, 3, 0.25), M(0, 0.45 + 1.45, 0));
    add(1, new THREE.BoxGeometry(W + 0.02, 1.0, L - 1.6), M(0, 2.15, -0.3));
    add(1, new THREE.BoxGeometry(W - 0.2, 1.4, 0.05), M(0, 2.0, L / 2 + 0.01));
    add(2, new THREE.BoxGeometry(W + 0.04, 0.35, L + 0.04), M(0, 0.55, 0));
    wheelR = 0.52; wheelZ = L / 2 - 2.2; lightY = 0.9;
  } else {
    const s = CAR_SHAPES[type](L);
    add(0, extrudeProfile(s.body, W, 0.09));
    add(1, extrudeProfile(s.cab, W - 0.16, 0.05));
    // techo (color carrocería) sobre el habitáculo
    const top = s.cab.slice(1, 3), roof = [[top[0][0] + 0.06, top[0][1] - 0.05], [top[1][0] - 0.06, top[1][1] - 0.05], [top[1][0] - 0.02, top[1][1] + 0.03], [top[0][0] + 0.02, top[0][1] + 0.03]];
    add(0, extrudeProfile(roof, W - 0.12, 0.03));
    // pilar central
    const midX = (s.cab[0][0] + s.cab[3][0]) / 2;
    add(0, new THREE.BoxGeometry(W - 0.13, (top[0][1] - s.belt) * 0.95, 0.12), M(0, (top[0][1] + s.belt) / 2, midX));
    // parachoques, rejilla, bajos y retrovisores
    add(2, new THREE.BoxGeometry(W + 0.04, 0.22, 0.18), M(0, 0.42, L / 2 + 0.02)); add(2, new THREE.BoxGeometry(W + 0.04, 0.22, 0.18), M(0, 0.42, -L / 2 - 0.02));
    add(2, new THREE.BoxGeometry(W * 0.5, 0.14, 0.05), M(0, 0.62, L / 2 + 0.03));
    add(2, new THREE.BoxGeometry(W - 0.1, 0.12, L - 1.6), M(0, 0.3, 0));
    for (const sx of [-1, 1]) add(0, new THREE.BoxGeometry(0.22, 0.12, 0.1), M(sx * (W / 2 + 0.08), s.belt + 0.06, s.cab[3][0] - 0.1));
    // matrículas europeas
    add(7, new THREE.BoxGeometry(0.52, 0.12, 0.02), M(0, 0.45, L / 2 + 0.12)); add(7, new THREE.BoxGeometry(0.52, 0.12, 0.02), M(0, 0.6, -L / 2 - 0.02));
    lightY = type === 'sport' ? 0.5 : type === 'van' ? 0.75 : 0.66;
    if (type === 'sport') wheelR = 0.34;
    if (type === 'van') wheelR = 0.38;
  }
  // faros y pilotos
  for (const sx of [-1, 1]) {
    add(5, new THREE.BoxGeometry(0.38, 0.12, 0.06), M(sx * (W / 2 - 0.32), lightY, L / 2 + 0.01));
    add(6, new THREE.BoxGeometry(0.34, 0.12, 0.06), M(sx * (W / 2 - 0.3), lightY + 0.08, -L / 2 - 0.01));
  }
  // ruedas: neumático + llanta de radios + paso de rueda oscuro
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const x = sx * (W / 2 - 0.12), z = sz * wheelZ;
    add(4, new THREE.CylinderGeometry(wheelR, wheelR, 0.26, 18).rotateZ(Math.PI / 2), M(x, wheelR, z));
    add(3, new THREE.CylinderGeometry(wheelR * 0.62, wheelR * 0.62, 0.04, 14).rotateZ(Math.PI / 2), M(x + sx * 0.12, wheelR, z));
    for (let k = 0; k < 5; k++) add(3, new THREE.BoxGeometry(0.03, wheelR * 1.1, 0.07), M(x + sx * 0.13, wheelR, z, k * TAU / 5, 0, 0));
    add(2, new THREE.CylinderGeometry(wheelR * 0.22, wheelR * 0.22, 0.05, 8).rotateZ(Math.PI / 2), M(x + sx * 0.15, wheelR, z));
  }
  const geos = [], used = [];
  parts.forEach((list, i) => { if (!list.length) return; list.forEach(g => { for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k); if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2)); }); geos.push(THREE.mergeGeometries(list, false)); used.push(i); });
  const geo = THREE.mergeGeometries(geos, true); geo.computeBoundingSphere();
  const res = { geo, used };
  carGeoCache.set(type, res); return res;
}

let carIdSeq = 0;
class Car {
  constructor(scene, type, x, z, heading, mode = 'traffic', color) {
    this.id = carIdSeq++;
    this.type = type; this.def = CAR_TYPES[type];
    this.color = color || pick(this.def.colors);
    const g = carGeometry(type), cm = carSharedMats();
    const all = [paintMat(this.color), cm.glass, cm.plastic, cm.chrome, cm.tire, cm.head, cm.tail, cm.plate];
    this.mesh = new THREE.Group();
    this.body = new THREE.Mesh(g.geo, g.used.map(i => all[i])); this.body.castShadow = true; this.body.receiveShadow = true;
    this.mesh.add(this.body);
    if (type === 'police') { // franjas azules de la Policía Local
      for (const sx of [-1, 1]) { const st = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.18, this.def.len * 0.75), paintMat('#1e5bb8')); st.position.set(sx * (this.def.wid / 2 + 0.005), 0.7, 0); this.mesh.add(st); }
    }
    if (type === 'taxi') { const tl = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.16, 0.22), new THREE.MeshStandardMaterial({ color: 0x1a7a2e, emissive: 0x2ecc71, emissiveIntensity: 1.5 })); tl.position.set(0, 1.53, -0.2); this.mesh.add(tl); }
    if (type === 'police') {
      this.sirenA = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.14, 0.26), new THREE.MeshBasicMaterial({ color: '#550000' }));
      this.sirenB = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.14, 0.26), new THREE.MeshBasicMaterial({ color: '#000055' }));
      this.sirenA.position.set(0.3, 1.52, -0.25); this.sirenB.position.set(-0.3, 1.52, -0.25);
      this.mesh.add(this.sirenA, this.sirenB);
    }
    // conductor (sólo la cabeza y hombros se ven)
    {
      const dh = mergeColored([P(new THREE.SphereGeometry(0.11, 10, 8), pick(SKIN), M(0, 0, 0, 0, 0, 0, 0.92, 1.08, 1)), P(new THREE.SphereGeometry(0.118, 10, 6, 0, TAU, 0, 1.7), pick(HAIR), M(0, 0.02, -0.01, -0.3, 0, 0)),
      P(new THREE.CapsuleGeometry(0.17, 0.2, 3, 8), type === 'police' ? '#1e3a8a' : pick(SHIRT), M(0, -0.33, 0, 0, 0, 0, 1.15, 1, 0.7))]);
      this.driverMesh = new THREE.Mesh(dh, personMat);
      this.driverMesh.position.set(type === 'bus' ? 0.6 : 0.4, type === 'bus' ? 2.3 : (type === 'van' ? 1.75 : type === 'sport' ? 1.0 : 1.18), type === 'bus' ? this.def.len / 2 - 1.2 : -0.15);
      this.mesh.add(this.driverMesh);
    }
    toonify(this.mesh);
    scene.add(this.mesh);
    this.x = x; this.z = z; this.y = 0; this.heading = heading; this.speed = 0; this.steer = 0;
    this.mode = mode; this.hp = 100; this.stuck = 0; this.honkT = 0; this.waitT = 0; this.dead = false;
    this.r = this.def.wid / 2 + 0.1; this.off = this.def.len / 2 - this.r;
    this.setDriverVisible(mode === 'traffic' || mode === 'police');
    this.sync();
  }
  setDriverVisible(v) { if (this.driverMesh) this.driverMesh.visible = v; }
  get fx() { return Math.sin(this.heading); }
  get fz() { return Math.cos(this.heading); }
  get pos() { return { x: this.x, y: this.def.h + 2.2, z: this.z }; }
  circles() { // dos círculos (delante/detrás) para colisiones
    const fx = this.fx, fz = this.fz, o = this.off;
    return [{ x: this.x + fx * o, z: this.z + fz * o, r: this.r }, { x: this.x - fx * o, z: this.z - fz * o, r: this.r }];
  }
  sync() {
    this.y = 0.07;
    this.mesh.position.set(this.x, this.y, this.z);
    this.mesh.rotation.y = this.heading;
    this.body.rotation.z = lerp(this.body.rotation.z, -this.steer * Math.min(1, Math.abs(this.speed) / 20) * 0.06, 0.2);
  }
  // Resolver colisiones con edificios usando los dos círculos
  collideWorld() {
    let hit = false; const fx = this.fx, fz = this.fz;
    for (const s of [1, -1]) {
      const c = { x: this.x + fx * this.off * s, z: this.z + fz * this.off * s };
      const ox = c.x, oz = c.z;
      if (resolveCircle(c, this.r)) { this.x += c.x - ox; this.z += c.z - oz; hit = true; }
    }
    return hit;
  }
  // Mover con subpasos para no atravesar paredes a gran velocidad
  moveWithCollision(dist) {
    const steps = Math.max(1, Math.ceil(Math.abs(dist) / 0.6)); let hit = false;
    for (let k = 0; k < steps; k++) { this.x += this.fx * dist / steps; this.z += this.fz * dist / steps; if (this.collideWorld()) { hit = true; break; } }
    return hit;
  }

  // ---- IA de tráfico por el grafo real de calles ----
  setRoute(graph, e, dir, t) {
    this.route = new RouteFollower(graph);
    const p = this.route.place(e, dir, t); this.x = p.x; this.z = p.z; this.heading = p.h;
  }
  initRoute(graph) { // engancharse a la calle más cercana
    graph = graph || (this.route && this.route.g); if (!graph) return;
    let best = null, bd = 1e18;
    for (const e of graph.edgesNear(this.x, this.z, 0, 150)) for (let i = 0; i < e.pts.length; i += 2) { const d = dist2(e.pts[i], e.pts[i + 1], this.x, this.z); if (d < bd) { bd = d; best = { e, i: i / 2 }; } }
    if (!best) return;
    const e = best.e, n = edgeN(e);
    let dir = e.ow === -1 ? -1 : e.ow === 1 ? 1 : 0;
    if (!dir) { const a = edgePt(e, 1, Math.max(0, best.i - 1)), b = edgePt(e, 1, Math.min(n - 1, best.i + 1)); dir = Math.abs(angDiff(this.heading, Math.atan2(b[0] - a[0], b[1] - a[1]))) < Math.PI / 2 ? 1 : -1; }
    this.route = this.route || new RouteFollower(graph); this.route.g = graph;
    this.route.e = e; this.route.dir = dir;
    const iDir = dir > 0 ? best.i : n - 1 - best.i;
    this.route.i = Math.min(n - 1, Math.max(1, iDir + 1));
  }
  driveAI(dt, cruise, towards) {
    if (!this.route || !this.route.e) return;
    let t = this.route.target();
    if (dist2(this.x, this.z, t.x, t.z) < (t.last ? 16 : 9)) { this.route.advance(towards); t = this.route.target(); }
    const want = Math.atan2(t.x - this.x, t.z - this.z);
    const diff = angDiff(this.heading, want);
    this.heading += clamp(diff, -2.4 * dt, 2.4 * dt); this.steer = clamp(diff * 2, -1, 1);
    const cls = this.route.e.cls, lim = [22, 17, 15, 13, 11, 6, 6][cls] || 10;
    const targetSpeed = Math.min(cruise, lim * (cruise > 20 ? 1.8 : 1)) * (Math.abs(diff) > 0.5 ? 0.45 : 1) * (this.blockFactor === undefined ? 1 : this.blockFactor);
    this.speed = lerp(this.speed, targetSpeed, Math.min(1, dt * (targetSpeed < this.speed ? 4 : 1.2)));
    this.x += this.fx * this.speed * dt; this.z += this.fz * this.speed * dt;
  }
  // Persecución directa (policía cerca del jugador)
  chase(dt, tx, tz, maxSpeed) {
    const want = Math.atan2(tx - this.x, tz - this.z), diff = angDiff(this.heading, want), d = Math.hypot(tx - this.x, tz - this.z);
    if (this.reverseT > 0) {
      this.reverseT -= dt; this.speed = lerp(this.speed, -8, dt * 3); this.heading -= clamp(diff, -1, 1) * dt * 1.5;
    } else {
      this.heading += clamp(diff, -2.4 * dt, 2.4 * dt); this.steer = clamp(diff * 2, -1, 1);
      const ts = d < 9 ? 0 : Math.min(maxSpeed, d * 1.2) * (Math.abs(diff) > 1.2 ? 0.4 : 1);
      this.speed = lerp(this.speed, ts, Math.min(1, dt * (ts < this.speed ? 3 : 1.5)));
    }
    if (this.moveWithCollision(this.speed * dt)) { this.stuck += dt; this.speed *= 0.5; } else this.stuck = Math.max(0, this.stuck - dt);
    if (this.stuck > 1.0 && !(this.reverseT > 0)) { this.reverseT = 1.2; this.stuck = 0; }
  }
  remove(scene) { scene.remove(this.mesh); this.dead = true; }
}
