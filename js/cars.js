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
const geoCache = new Map();
let lightMat;
function carGeometry(type, color) {
  const key = type + color; if (geoCache.has(key)) return geoCache.get(key);
  const d = CAR_TYPES[type], L = d.len, W = d.wid, H = d.h;
  const parts = [], lights = [];
  const glass = '#1f3347', tire = '#1b1b1b', trim = '#555';
  if (type === 'bus') {
    parts.push(P(new THREE.BoxGeometry(W, H - 0.5, L), color, M(0, 0.5 + (H - 0.5) / 2, 0)));
    parts.push(P(new THREE.BoxGeometry(W + 0.02, 0.9, L - 1.2), glass, M(0, 2.3, -0.2)));
    parts.push(P(new THREE.BoxGeometry(W - 0.1, 1.1, 0.05), glass, M(0, 2.1, L / 2 + 0.01)));
    parts.push(P(new THREE.BoxGeometry(W - 0.2, 0.15, L - 0.4), '#f5f5f5', M(0, H + 0.08, 0)));
    parts.push(P(new THREE.BoxGeometry(W + 0.04, 0.3, L), '#f5f5f5', M(0, 1.4, 0)));
  } else {
    const bodyH = type === 'van' ? 1.5 : type === 'sport' ? 0.48 : 0.62, cabL = type === 'van' ? L * 0.75 : type === 'sport' ? L * 0.38 : L * 0.5;
    parts.push(P(new THREE.BoxGeometry(W, bodyH, L), color, M(0, 0.45 + bodyH / 2, 0)));
    const cabH = H - 0.45 - bodyH, cz = type === 'van' ? -L * 0.1 : -L * 0.06;
    if (cabH > 0.1) {
      parts.push(P(new THREE.BoxGeometry(W - 0.2, cabH, cabL), glass, M(0, 0.45 + bodyH + cabH / 2, cz)));
      parts.push(P(new THREE.BoxGeometry(W - 0.14, 0.09, cabL * 0.86), color, M(0, 0.45 + bodyH + cabH, cz)));
      parts.push(P(new THREE.BoxGeometry(0.1, cabH, 0.12), color, M(W / 2 - 0.12, 0.45 + bodyH + cabH / 2, cz)));
      parts.push(P(new THREE.BoxGeometry(0.1, cabH, 0.12), color, M(-W / 2 + 0.12, 0.45 + bodyH + cabH / 2, cz)));
    } else {
      parts.push(P(new THREE.BoxGeometry(W - 0.1, 0.6, 0.06), glass, M(0, 0.45 + bodyH + 0.25, L * 0.32, -0.3, 0, 0)));
    }
    parts.push(P(new THREE.BoxGeometry(W + 0.05, 0.22, 0.25), trim, M(0, 0.5, L / 2)), P(new THREE.BoxGeometry(W + 0.05, 0.22, 0.25), trim, M(0, 0.5, -L / 2)));
    if (type === 'police') {
      parts.push(P(new THREE.BoxGeometry(W + 0.02, 0.3, L * 0.6), '#1e5bb8', M(0, 0.85, 0)));
      parts.push(P(new THREE.BoxGeometry(W * 0.98, 0.05, L * 0.35), '#1e5bb8', M(0, H + 0.01, cz)));
    }
    if (type === 'taxi') {
      parts.push(P(new THREE.BoxGeometry(0.2, 0.2, 0.5), '#2ecc71', M(0.5, H + 0.12, cz)));
      parts.push(P(new THREE.BoxGeometry(W + 0.02, 0.12, L * 0.55), '#2a7f3e', M(0, 0.9, 0)));
    }
    if (type === 'sport') parts.push(P(new THREE.BoxGeometry(W, 0.08, 0.4), '#111', M(0, 1.25, -L / 2 + 0.2)));
  }
  const wr = type === 'bus' ? 0.55 : 0.36, wz = L / 2 - (type === 'bus' ? 1.8 : 0.85);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    parts.push(P(new THREE.CylinderGeometry(wr, wr, 0.28, 12), tire, M(sx * (W / 2 - 0.08), wr, sz * wz, 0, 0, Math.PI / 2)));
    parts.push(P(new THREE.CylinderGeometry(wr * 0.5, wr * 0.5, 0.3, 8), '#c8c8c8', M(sx * (W / 2 - 0.07), wr, sz * wz, 0, 0, Math.PI / 2)));
  }
  // faros y pilotos (siempre brillan)
  const fy = type === 'bus' ? 0.9 : 0.75;
  for (const sx of [-1, 1]) {
    lights.push(P(new THREE.BoxGeometry(0.42, 0.2, 0.06), '#fff6d5', M(sx * (W / 2 - 0.35), fy, L / 2 + 0.02)));
    lights.push(P(new THREE.BoxGeometry(0.42, 0.18, 0.06), '#ff2a2a', M(sx * (W / 2 - 0.35), fy, -L / 2 - 0.02)));
  }
  const res = { body: mergeColored(parts), lights: mergeColored(lights) };
  geoCache.set(key, res); return res;
}

let carIdSeq = 0;
class Car {
  constructor(scene, type, x, z, heading, mode = 'traffic', color) {
    this.id = carIdSeq++;
    this.type = type; this.def = CAR_TYPES[type];
    this.color = color || pick(this.def.colors);
    if (!lightMat) lightMat = new THREE.MeshBasicMaterial({ vertexColors: true });
    const g = carGeometry(type, this.color);
    this.mesh = new THREE.Group();
    this.body = new THREE.Mesh(g.body, MAT.vc); this.body.castShadow = true; this.body.receiveShadow = true;
    this.mesh.add(this.body, new THREE.Mesh(g.lights, lightMat));
    if (type === 'police') {
      this.sirenA = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.18, 0.3), new THREE.MeshBasicMaterial({ color: '#550000' }));
      this.sirenB = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.18, 0.3), new THREE.MeshBasicMaterial({ color: '#000055' }));
      this.sirenA.position.set(0.32, this.def.h + 0.12, -0.25); this.sirenB.position.set(-0.32, this.def.h + 0.12, -0.25);
      this.mesh.add(this.sirenA, this.sirenB);
    }
    // conductor (sólo la cabeza y hombros se ven)
    if (type !== 'sport') {
      const dh = mergeColored([P(new THREE.SphereGeometry(0.24, 10, 8), pick(SKIN), M(0, 0, 0)), P(new THREE.SphereGeometry(0.26, 10, 6, 0, TAU, 0, 1.7), pick(HAIR), M(0, 0.03, -0.02, -0.3, 0, 0)),
      P(new THREE.CapsuleGeometry(0.22, 0.2, 3, 8), type === 'police' ? '#1e3a8a' : pick(SHIRT), M(0, -0.45, 0))]);
      this.driverMesh = new THREE.Mesh(dh, personMat);
      this.driverMesh.position.set(type === 'bus' ? 0.6 : 0.42, type === 'bus' ? 2.4 : (type === 'van' ? 2.0 : 1.35), type === 'bus' ? this.def.len / 2 - 1.2 : -0.1);
      this.mesh.add(this.driverMesh);
    }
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
    this.y = lerp(this.y, groundY(this.x, this.z), 0.3);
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

  // ---- IA de tráfico por la cuadrícula de calles ----
  initRoute() {
    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    // elegir la dirección del eje más cercana al rumbo actual
    let best = null, bd = 9;
    for (const d of dirs) { const h = Math.atan2(d[0], d[1]), a = Math.abs(angDiff(this.heading, h)); if (a < bd) { bd = a; best = d; } }
    this.dx = best[0]; this.dz = best[1];
    // siguiente intersección hacia delante
    if (this.dx) { this.ni = this.dx > 0 ? Math.floor(this.x / CELL + 0.2) + 1 : Math.ceil(this.x / CELL - 0.2) - 1; this.nj = Math.round(this.z / CELL); }
    else { this.nj = this.dz > 0 ? Math.floor(this.z / CELL + 0.2) + 1 : Math.ceil(this.z / CELL - 0.2) - 1; this.ni = Math.round(this.x / CELL); }
    this.ni = clamp(this.ni, -N, N); this.nj = clamp(this.nj, -N, N);
  }
  laneTarget() { const rx = -this.dz, rz = this.dx; return { x: this.ni * CELL + rx * LANE, z: this.nj * CELL + rz * LANE }; }
  chooseTurn(towards) {
    const opts = [[this.dx, this.dz], [-this.dz, this.dx], [this.dz, -this.dx]]
      .filter(d => Math.abs(this.ni + d[0]) <= N && Math.abs(this.nj + d[1]) <= N);
    let d;
    if (!opts.length) d = [-this.dx, -this.dz];
    else if (towards) { // policía: ir hacia el objetivo
      let bs = 1e9;
      for (const o of opts) { const s = Math.hypot((this.ni + o[0]) * CELL - towards.x, (this.nj + o[1]) * CELL - towards.z) + Math.random() * 5; if (s < bs) { bs = s; d = o; } }
    } else d = Math.random() < 0.55 && opts[0][0] === this.dx && opts[0][1] === this.dz ? opts[0] : pick(opts);
    this.dx = d[0]; this.dz = d[1]; this.ni += d[0]; this.nj += d[1];
  }
  driveAI(dt, cruise, towards) {
    if (this.ni === undefined) this.initRoute();
    let t = this.laneTarget();
    if (dist2(this.x, this.z, t.x, t.z) < 30) { this.chooseTurn(towards); t = this.laneTarget(); }
    const want = Math.atan2(t.x - this.x, t.z - this.z);
    const diff = angDiff(this.heading, want);
    const turn = clamp(diff, -2.2 * dt, 2.2 * dt);
    this.heading += turn; this.steer = clamp(diff * 2, -1, 1);
    const targetSpeed = cruise * (Math.abs(diff) > 0.5 ? 0.45 : 1) * (this.blockFactor === undefined ? 1 : this.blockFactor);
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
    this.x += this.fx * this.speed * dt; this.z += this.fz * this.speed * dt;
    if (this.collideWorld()) { this.stuck += dt; this.speed *= 0.5; } else this.stuck = Math.max(0, this.stuck - dt);
    if (this.stuck > 1.0 && !(this.reverseT > 0)) { this.reverseT = 1.2; this.stuck = 0; }
  }
  remove(scene) { scene.remove(this.mesh); this.dead = true; }
}
