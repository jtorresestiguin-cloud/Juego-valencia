'use strict';
// ---------- Muñecos animados (estilo "sim" de dibujos) ----------
const SKIN = ['#f7d4b5', '#eab896', '#d29a72', '#a8704a', '#7b4a2c', '#f3caa4'];
const HAIR = ['#2b1b10', '#5a3a1e', '#8b5a2b', '#d8b25a', '#1a1a1a', '#b04a2a', '#cfcfcf', '#e07bb0'];
const SHIRT = ['#e74c3c', '#3498db', '#2ecc71', '#f39c12', '#9b59b6', '#1abc9c', '#ff6fa8', '#f1c40f', '#ffffff', '#34495e', '#ff8c42', '#6c5ce7'];
const PANTS = ['#2c3e50', '#34495e', '#5d4037', '#1f3a5f', '#7f8c8d', '#3b3b3b', '#c0a080', '#2d6a4f'];
const PHRASES = ['Bon dia!', 'Xe, què passa?', 'Mare meua!', 'Ai, xe!', '¡Qué calor hace!', 'Anem a la platja?', '¿Has comido paella?', 'Bona vesprada!',
  'Vols orxata?', '¡Me encanta València!', 'Quina festa!', '¡Esta noche hay mascletà!', 'Adéu!', '¡Hola, guapa/o!', 'Ai, que bo!'];

let personMat;
function initPeopleMaterial() {
  const g = new THREE.DataTexture(new Uint8Array([90, 170, 255]), 3, 1, THREE.RedFormat);
  g.minFilter = g.magFilter = THREE.NearestFilter; g.needsUpdate = true;
  personMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, metalness: 0 });
}

// ---------- Personaje chibi de dibujo animado (cabeza grande y ojos de anime) ----------
const TOON_SHIRT = ['#ff5a5f', '#3d8bfd', '#2ec27e', '#ffb020', '#9b5de5', '#00bbf9', '#f15bb5', '#fee440', '#ffffff', '#ff8c42', '#43aa8b', '#577590'];
const TOON_PANTS = ['#2b3a67', '#3c4f76', '#5d4037', '#264653', '#e9c46a', '#3d405b', '#6d597a', '#1d3557'];
const TOON_HAIR = ['#3b2416', '#6b3e1f', '#c98b3a', '#f3d27a', '#1e1e28', '#c0392b', '#e07bb0', '#4a7bd0', '#f0f0f0'];
function createPersonToon(o = {}) {
  const skin = o.skin || pick(SKIN), hair = o.hair || pick(TOON_HAIR), shirt = o.shirt || pick(TOON_SHIRT), pants = o.pants || pick(TOON_PANTS);
  const female = o.female !== undefined ? o.female : Math.random() < 0.5;
  const shoe = pick(['#ff3b3b', '#ffffff', '#2d2d2d', '#3d8bfd', '#ffb020']);
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const mk = (geo, x, y, z) => { const m = new THREE.Mesh(geo, personMat); m.position.set(x, y, z); m.castShadow = true; return m; };
  // Cuerpo
  const tp = [P(new THREE.CapsuleGeometry(0.16, 0.16, 8, 16), shirt, M(0, 0, 0, 0, 0, 0, 1.08, 1, 0.82)),
    P(new THREE.CylinderGeometry(0.168, 0.17, 0.1, 16), pants, M(0, -0.16, 0, 0, 0, 0, 1.06, 1, 0.84)),
    P(new THREE.CylinderGeometry(0.05, 0.055, 0.08, 10), skin, M(0, 0.24, 0))];
  if (female && Math.random() < 0.5) tp.push(P(new THREE.CylinderGeometry(0.15, 0.26, 0.26, 18, 1, true), pants, M(0, -0.27, 0, 0, 0, 0, 1, 1, 0.85)));
  if (o.backpack) tp.push(P(new THREE.CapsuleGeometry(0.12, 0.1, 6, 12), o.backpack, M(0, 0.02, -0.19, 0, 0, 0, 1.05, 1, 0.65)), P(new THREE.BoxGeometry(0.2, 0.08, 0.06), '#ffffff', M(0, -0.04, -0.27)));
  const torso = mk(mergeColored(tp), 0, 0.74, 0); body.add(torso);
  // Cabeza grande con ojos de anime
  const hp = [P(new THREE.SphereGeometry(0.25, 28, 22), skin, M(0, 0, 0, 0, 0, 0, 1, 0.94, 0.96))];
  for (const s of [-1, 1]) {
    hp.push(P(new THREE.SphereGeometry(0.058, 16, 12), '#2a1e3a', M(s * 0.092, -0.01, 0.208, 0, s * 0.35, 0, 0.72, 1.12, 0.42)));
    hp.push(P(new THREE.SphereGeometry(0.03, 12, 10), o.eyes || pick(['#3b6fd8', '#5a3a22', '#2e8b57', '#6a3fb5']), M(s * 0.094, -0.022, 0.226, 0, s * 0.35, 0, 0.8, 1.0, 0.4)));
    hp.push(P(new THREE.SphereGeometry(0.016, 8, 6), '#ffffff', M(s * 0.094 + 0.014, 0.018, 0.236)));
    hp.push(P(new THREE.SphereGeometry(0.035, 10, 8), '#ff9aa8', M(s * 0.15, -0.075, 0.18, 0, 0, 0, 1, 0.55, 0.35)));
    hp.push(P(new THREE.BoxGeometry(0.06, 0.012, 0.01), hair, M(s * 0.092, 0.08, 0.222, 0, 0, s * -0.12)));
  }
  hp.push(P(new THREE.SphereGeometry(0.03, 10, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), '#b8434f', M(0, -0.105, 0.21, 0, 0, 0, 1, 0.6, 0.6)));
  // Pelo por mechones
  const style = o.hairStyle !== undefined ? o.hairStyle : (female ? pick([1, 2, 3]) : pick([0, 0, 1, 4]));
  hp.push(P(new THREE.SphereGeometry(0.265, 24, 16, 0, TAU, 0, Math.PI * 0.52), hair, M(0, 0.02, -0.015, -0.3, 0, 0)));
  for (let k = -2; k <= 2; k++) hp.push(P(new THREE.ConeGeometry(0.06, 0.16, 8), hair, M(k * 0.075, 0.13 - Math.abs(k) * 0.02, 0.18, -2.4, 0, k * 0.25)));
  if (style === 0 || style === 4) for (let k = 0; k < 6; k++) { const a = k / 6 * TAU; hp.push(P(new THREE.ConeGeometry(0.06, 0.18, 8), hair, M(Math.cos(a) * 0.15, 0.2, Math.sin(a) * 0.15 - 0.05, Math.sin(a) * -0.7, 0, Math.cos(a) * 0.7))); }
  if (style === 2) hp.push(P(new THREE.CapsuleGeometry(0.11, 0.3, 6, 12), hair, M(0, -0.2, -0.13, 0, 0, 0, 1.6, 1, 0.7)));
  if (style === 3) { hp.push(P(new THREE.SphereGeometry(0.09, 12, 10), hair, M(0.2, 0.17, -0.06)), P(new THREE.SphereGeometry(0.09, 12, 10), hair, M(-0.2, 0.17, -0.06))); }
  if (style === 1) hp.push(P(new THREE.CapsuleGeometry(0.06, 0.2, 6, 10), hair, M(0, -0.05, -0.27, 0.5, 0, 0)));
  if (o.cap) { // gorra de aventurero
    hp.push(P(new THREE.SphereGeometry(0.27, 24, 14, 0, TAU, 0, Math.PI * 0.42), o.cap, M(0, 0.03, -0.01, -0.12, 0, 0)));
    hp.push(P(new THREE.CylinderGeometry(0.2, 0.2, 0.025, 20, 1, false, -Math.PI / 2, Math.PI), o.cap, M(0, 0.07, 0.17, 0.05, 0, 0, 1, 1, 1.15)));
    hp.push(P(new THREE.SphereGeometry(0.276, 24, 6, 0, TAU, Math.PI * 0.3, 0.08), '#ffffff', M(0, 0.03, -0.01, -0.12, 0, 0)));
  }
  const head = mk(mergeColored(hp), 0, 1.13, 0); body.add(head);
  // Brazos y piernas cortos y redondeados
  const armGeo = mergeColored([P(new THREE.CapsuleGeometry(0.052, 0.14, 6, 10), shirt, M(0, -0.1, 0)), P(new THREE.CapsuleGeometry(0.045, 0.08, 6, 10), skin, M(0, -0.24, 0.005)), P(new THREE.SphereGeometry(0.058, 12, 10), skin, M(0, -0.32, 0.01))]);
  const lArm = new THREE.Group(), rArm = new THREE.Group(); lArm.position.set(0.2, 0.86, 0); rArm.position.set(-0.2, 0.86, 0);
  lArm.add(mk(armGeo, 0, 0, 0)); rArm.add(mk(armGeo, 0, 0, 0)); body.add(lArm, rArm);
  const legGeo = mergeColored([P(new THREE.CapsuleGeometry(0.068, 0.22, 6, 10), pants, M(0, -0.17, 0)), P(new THREE.CapsuleGeometry(0.07, 0.08, 6, 12), shoe, M(0, -0.38, 0.04, Math.PI / 2, 0, 0, 1.15, 1, 0.85))]);
  const lLeg = new THREE.Group(), rLeg = new THREE.Group(); lLeg.position.set(0.085, 0.46, 0); rLeg.position.set(-0.085, 0.46, 0);
  lLeg.add(mk(legGeo, 0, 0, 0)); rLeg.add(mk(legGeo, 0, 0, 0)); body.add(lLeg, rLeg);
  root.scale.setScalar(o.scale || (female ? rand(0.98, 1.05) : rand(1.0, 1.1)));
  toonify(root);
  return { root, body, torso, head, lArm, rArm, lLeg, rLeg, phase: Math.random() * 6, t: Math.random() * 10, female };
}

function createPerson(o = {}) {
  if (TOON.on) return createPersonToon(o);
  const skin = o.skin || pick(SKIN), hair = o.hair || pick(HAIR), shirt = o.shirt || pick(SHIRT), pants = o.pants || pick(PANTS);
  const female = o.female !== undefined ? o.female : Math.random() < 0.5;
  const shoe = pick(['#222222', '#ffffff', '#7a4a2a', '#c0392b']);
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const mk = (geo, x, y, z) => { const m = new THREE.Mesh(geo, personMat); m.position.set(x, y, z); m.castShadow = true; return m; };

  // Proporciones humanas reales (~1,75 m, 7,5 cabezas)
  // Torso: pecho + abdomen + cadera, con forma de V
  const torsoParts = [
    P(new THREE.CapsuleGeometry(0.155, 0.2, 6, 14), shirt, M(0, 0.08, 0, 0, 0, 0, female ? 1.05 : 1.22, 1, 0.68)),
    P(new THREE.CapsuleGeometry(0.135, 0.16, 6, 14), shirt, M(0, -0.12, 0, 0, 0, 0, female ? 1.0 : 1.05, 1, 0.66)),
    P(new THREE.CapsuleGeometry(0.15, 0.06, 6, 14), pants, M(0, -0.3, 0, 0, 0, 0, female ? 1.15 : 1.08, 1, 0.7)),
    P(new THREE.CylinderGeometry(0.048, 0.056, 0.12, 10), skin, M(0, 0.34, 0)),
    P(new THREE.SphereGeometry(0.075, 10, 8), shirt, M(0.19, 0.2, 0, 0, 0, 0, 1, 0.8, 1)), P(new THREE.SphereGeometry(0.075, 10, 8), shirt, M(-0.19, 0.2, 0, 0, 0, 0, 1, 0.8, 1))];
  if (female && Math.random() < 0.45) torsoParts.push(P(new THREE.CylinderGeometry(0.17, 0.27, 0.48, 16, 1, true), pants, M(0, -0.52, 0, 0, 0, 0, 1, 1, 0.8)));
  const torso = mk(mergeColored(torsoParts), 0, 1.15, 0); body.add(torso);

  // Cabeza
  const hp = [P(new THREE.SphereGeometry(0.105, 20, 16), skin, M(0, 0, 0, 0, 0, 0, 0.88, 1.12, 0.98)),
  P(new THREE.SphereGeometry(0.06, 12, 8), skin, M(0, -0.06, 0.03, 0, 0, 0, 1.15, 0.8, 1.05)),          // mandíbula
  P(new THREE.SphereGeometry(0.016, 8, 6), '#f4f1ea', M(-0.034, 0.012, 0.088)), P(new THREE.SphereGeometry(0.016, 8, 6), '#f4f1ea', M(0.034, 0.012, 0.088)),
  P(new THREE.SphereGeometry(0.009, 8, 6), '#2a1d14', M(-0.034, 0.012, 0.101)), P(new THREE.SphereGeometry(0.009, 8, 6), '#2a1d14', M(0.034, 0.012, 0.101)),
  P(new THREE.ConeGeometry(0.014, 0.04, 6), skin, M(0, -0.012, 0.104, Math.PI / 2 + 0.3, 0, 0)),
  P(new THREE.BoxGeometry(0.04, 0.008, 0.01), '#9c5a4c', M(0, -0.058, 0.09)),
  P(new THREE.BoxGeometry(0.035, 0.007, 0.01), hair, M(-0.035, 0.04, 0.094, 0, 0, 0.1)), P(new THREE.BoxGeometry(0.035, 0.007, 0.01), hair, M(0.035, 0.04, 0.094, 0, 0, -0.1)),
  P(new THREE.SphereGeometry(0.02, 6, 6), skin, M(-0.093, 0, 0, 0, 0, 0, 0.5, 1, 0.8)), P(new THREE.SphereGeometry(0.02, 6, 6), skin, M(0.093, 0, 0, 0, 0, 0, 0.5, 1, 0.8))];
  const style = o.hairStyle !== undefined ? o.hairStyle : (female ? pick([1, 2, 3]) : pick([0, 0, 1, 4]));
  if (style !== 4) hp.push(P(new THREE.SphereGeometry(0.112, 16, 10, 0, TAU, 0, Math.PI * 0.55), hair, M(0, 0.014, -0.01, -0.35, 0, 0, 0.92, 1.1, 1.02)));
  if (style === 2) hp.push(P(new THREE.CapsuleGeometry(0.075, 0.18, 4, 10), hair, M(0, -0.09, -0.06, 0, 0, 0, 1.3, 1, 0.65)));
  if (style === 3) hp.push(P(new THREE.SphereGeometry(0.05, 10, 8), hair, M(0, 0.1, -0.07)));
  if (style === 1) hp.push(P(new THREE.SphereGeometry(0.11, 12, 8, 0, TAU, 0, Math.PI * 0.4), hair, M(0, 0.03, 0.012, 0.25, 0, 0, 0.95, 1, 1)));
  if (style === 0 && Math.random() < 0.3) hp.push(P(new THREE.SphereGeometry(0.114, 14, 8, 0, TAU, 0, Math.PI / 2), shirt, M(0, 0.03, 0)), P(new THREE.CylinderGeometry(0.06, 0.06, 0.012, 14), shirt, M(0, 0.04, 0.1, 0.2, 0, 0, 1, 1, 1.4)));
  if (o.glasses || Math.random() < 0.15) hp.push(P(new THREE.BoxGeometry(0.12, 0.025, 0.012), '#111', M(0, 0.014, 0.103)));
  const head = mk(mergeColored(hp), 0, 1.6, 0); body.add(head);

  // Brazos (pivote en el hombro): manga, antebrazo, mano
  const longSleeve = Math.random() < 0.35;
  const armGeo = mergeColored([P(new THREE.CapsuleGeometry(0.048, 0.2, 4, 10), shirt, M(0, -0.13, 0)),
  P(new THREE.CapsuleGeometry(0.04, 0.2, 4, 10), longSleeve ? shirt : skin, M(0, -0.38, 0.01)),
  P(new THREE.BoxGeometry(0.06, 0.09, 0.03), skin, M(0, -0.54, 0.01)), P(new THREE.CapsuleGeometry(0.012, 0.03, 3, 6), skin, M(0.025, -0.52, 0.03, 0.4, 0, 0))]);
  const lArm = new THREE.Group(), rArm = new THREE.Group();
  lArm.position.set(0.21, 1.37, 0); rArm.position.set(-0.21, 1.37, 0);
  lArm.add(mk(armGeo, 0, 0, 0)); rArm.add(mk(armGeo, 0, 0, 0)); body.add(lArm, rArm);
  // Piernas (pivote en la cadera): muslo, pierna, zapato
  const legGeo = mergeColored([P(new THREE.CapsuleGeometry(0.07, 0.36, 4, 10), pants, M(0, -0.22, 0)),
  P(new THREE.CapsuleGeometry(0.055, 0.36, 4, 10), pants, M(0, -0.62, 0)),
  P(new THREE.CapsuleGeometry(0.045, 0.14, 4, 8), shoe, M(0, -0.85, 0.05, Math.PI / 2, 0, 0, 1.15, 1, 0.75))]);
  const lLeg = new THREE.Group(), rLeg = new THREE.Group();
  lLeg.position.set(0.09, 0.9, 0); rLeg.position.set(-0.09, 0.9, 0);
  lLeg.add(mk(legGeo, 0, 0, 0)); rLeg.add(mk(legGeo, 0, 0, 0)); body.add(lLeg, rLeg);

  root.scale.setScalar(o.scale || (female ? rand(0.92, 1.0) : rand(0.97, 1.06)));
  return { root, body, torso, head, lArm, rArm, lLeg, rLeg, phase: Math.random() * 6, t: Math.random() * 10, female };
}

// Animación procedural: caminar, correr, saludar, sentarse, festejar
function animatePerson(p, dt, speed, mode) {
  p.t += dt;
  const k = Math.min(1, dt * 10);
  if (mode === 'ko') return;
  if (speed > 0.2) {
    p.phase += dt * (2.2 + speed * 1.6);
    const a = Math.min(1, 0.35 + speed / 6) * (speed > 4 ? 0.95 : 0.65);
    const s = Math.sin(p.phase);
    p.lLeg.rotation.x = s * a; p.rLeg.rotation.x = -s * a;
    p.lArm.rotation.x = -s * a * 0.9; p.rArm.rotation.x = s * a * 0.9;
    p.lArm.rotation.z = lerp(p.lArm.rotation.z, 0.1, k); p.rArm.rotation.z = lerp(p.rArm.rotation.z, -0.1, k);
    p.body.position.y = Math.abs(Math.cos(p.phase)) * (speed > 4 ? 0.1 : 0.05);
    p.body.rotation.x = lerp(p.body.rotation.x, speed > 4 ? 0.15 : 0.04, k);
    p.head.rotation.y = lerp(p.head.rotation.y, 0, k);
  } else {
    p.lLeg.rotation.x = lerp(p.lLeg.rotation.x, 0, k); p.rLeg.rotation.x = lerp(p.rLeg.rotation.x, 0, k);
    p.lArm.rotation.x = lerp(p.lArm.rotation.x, 0, k); p.rArm.rotation.x = lerp(p.rArm.rotation.x, 0, k);
    p.lArm.rotation.z = lerp(p.lArm.rotation.z, 0.08, k); p.rArm.rotation.z = lerp(p.rArm.rotation.z, -0.08, k);
    p.body.position.y = Math.sin(p.t * 2) * 0.012;
    p.body.rotation.x = lerp(p.body.rotation.x, 0, k);
    p.head.rotation.y = Math.sin(p.t * 0.6) * 0.35;
  }
  if (mode === 'wave') {
    p.rArm.rotation.z = -2.6 + Math.sin(p.t * 12) * 0.35; p.rArm.rotation.x = 0;
  } else if (mode === 'cheer') {
    p.rArm.rotation.z = -2.7 + Math.sin(p.t * 10) * 0.2; p.lArm.rotation.z = 2.7 - Math.sin(p.t * 10) * 0.2;
    p.rArm.rotation.x = p.lArm.rotation.x = 0; p.body.position.y = Math.abs(Math.sin(p.t * 8)) * 0.25;
  } else if (mode === 'carry') {
    p.lArm.rotation.x = p.rArm.rotation.x = -1.3; p.lArm.rotation.z = -0.25; p.rArm.rotation.z = 0.25;
  } else if (mode === 'talk') {
    p.lArm.rotation.x = -0.5 + Math.sin(p.t * 6) * 0.3; p.rArm.rotation.x = -0.4 + Math.cos(p.t * 5) * 0.3;
    p.head.rotation.y = Math.sin(p.t * 3) * 0.2;
  } else if (mode === 'sit') {
    p.lLeg.rotation.x = p.rLeg.rotation.x = -1.45; p.body.position.y = -0.45;
  }
}

// ---------- Peatones con IA (caminan por las aceras reales) ----------
class Ped {
  constructor(scene, graph, x, z) {
    this.p = createPerson(); scene.add(this.p.root);
    this.g = graph; this.f = new RouteFollower(graph); this.f.sideSign = Math.random() < 0.5 ? 1 : -1;
    this.x = x || 0; this.z = z || 0; this.y = 0; this.vy = 0; this.vx = 0; this.vz = 0; this.heading = 0;
    this.speed = rand(1.1, 1.7); this.state = 'walk'; this.timer = 0; this.mode = null;
    if (x === undefined) this.state = 'idle';
  }
  placeOn(e) { const dir = e.ow === -1 ? -1 : (Math.random() < 0.5 ? 1 : -1); const p = this.f.place(e, dir, Math.random()); this.x = p.x; this.z = p.z; this.heading = p.h; this.state = 'walk'; this.mode = null; this.p.root.visible = true; }
  // si se alejó de la ruta (huir, salir volando...), engancharse a la acera más cercana
  relocate() { const e = this.g.randomEdgeNear(this.x, this.z, 0, 60); if (e) { const sx = this.x, sz = this.z; this.placeOn(e); this.x = sx; this.z = sz; } }
  knock(vx, vz, power) {
    if (this.state === 'ko' || this.state === 'fly') return false;
    this.state = 'fly'; this.vx = vx; this.vz = vz; this.vy = 5 + power * 0.25; this.spin = rand(-8, 8); this.timer = 0;
    return true;
  }
  flee(fromX, fromZ) { if (this.state === 'fly' || this.state === 'ko') return; this.state = 'flee'; this.timer = 5; this.fx = fromX; this.fz = fromZ; }
  update(dt, player) {
    const p = this.p; let speed = 0;
    if (this.state === 'fly') {
      this.vy -= 22 * dt; this.x += this.vx * dt; this.z += this.vz * dt; this.y += this.vy * dt; this.vx *= 0.99; this.vz *= 0.99;
      p.body.rotation.x += this.spin * dt; p.body.rotation.z += this.spin * 0.5 * dt;
      const pp = { x: this.x, z: this.z }; if (resolveCircle(pp, 0.4)) { this.vx *= -0.3; this.vz *= -0.3; } this.x = pp.x; this.z = pp.z;
      if (this.y <= 0 && this.vy < 0) { this.y = 0; this.state = 'ko'; this.timer = 3; p.body.rotation.set(-Math.PI / 2, 0, 0); p.body.position.y = 0.25; }
    } else if (this.state === 'ko') {
      this.timer -= dt;
      if (this.timer <= 0) { this.state = 'walk'; p.body.rotation.set(0, 0, 0); p.body.position.y = 0; Bubbles.say(this, pick(['¡Ay, mare!', '¡Conductor loco!', '¡Ojo!', '¡Ostres!']), 2.5); this.relocate(); }
    } else if (this.state === 'idle' || this.state === 'social') {
      this.timer -= dt;
      if (this.state === 'social' && player) this.heading = lerpAngle(this.heading, Math.atan2(player.x - this.x, player.z - this.z), dt * 6);
      if (this.timer <= 0 && this.f.e) { this.state = 'walk'; this.mode = null; }
    } else if (this.state === 'flee') {
      this.timer -= dt;
      const dx = this.x - this.fx, dz = this.z - this.fz;
      speed = 5.5; this.heading = lerpAngle(this.heading, Math.atan2(dx, dz), dt * 8);
      this.x += Math.sin(this.heading) * speed * dt; this.z += Math.cos(this.heading) * speed * dt;
      const pp = { x: this.x, z: this.z }; resolveCircle(pp, 0.4); this.x = pp.x; this.z = pp.z;
      if (this.timer <= 0) { this.state = 'walk'; this.relocate(); }
    } else if (this.f.e) { // caminar
      let t = this.f.target();
      let dx = t.x - this.x, dz = t.z - this.z, d = Math.hypot(dx, dz);
      if (d < 0.8) { this.f.advance(); if (Math.random() < 0.01) { this.state = 'idle'; this.timer = rand(2, 5); this.mode = Math.random() < 0.5 ? 'talk' : null; } t = this.f.target(); dx = t.x - this.x; dz = t.z - this.z; d = Math.hypot(dx, dz) || 1; }
      speed = this.speed;
      this.heading = lerpAngle(this.heading, Math.atan2(dx, dz), dt * 6);
      this.x += dx / d * speed * dt; this.z += dz / d * speed * dt;
    }
    if (this.state !== 'fly' && this.state !== 'ko') this.y = 0.07;
    p.root.position.set(this.x, this.y, this.z);
    p.root.rotation.y = this.heading;
    if (p.root.visible) animatePerson(p, dt, speed, this.state === 'ko' || this.state === 'fly' ? 'ko' : this.mode);
  }
  get pos() { return { x: this.x, y: this.y + 2.0, z: this.z }; }
}
function lerpAngle(a, b, t) { return a + angDiff(a, b) * Math.min(1, t); }

// ---------- Bocadillos de diálogo (HTML sobre el 3D) ----------
const Bubbles = {
  list: [], layer: null,
  init(layer) { this.layer = layer; },
  say(owner, text, ttl = 3, cls = '') {
    const old = this.list.find(b => b.owner === owner); if (old) { old.el.remove(); this.list.splice(this.list.indexOf(old), 1); }
    const el = document.createElement('div'); el.className = 'bubble ' + cls; el.textContent = text; this.layer.appendChild(el);
    this.list.push({ owner, el, ttl });
  },
  update(dt, camera) {
    const v = new THREE.Vector3(), w = window.innerWidth, h = window.innerHeight;
    for (let k = this.list.length - 1; k >= 0; k--) {
      const b = this.list[k]; b.ttl -= dt;
      if (b.ttl <= 0) { b.el.remove(); this.list.splice(k, 1); continue; }
      const p = b.owner.pos; v.set(p.x, p.y, p.z);
      const d = v.distanceTo(camera.position);
      v.project(camera);
      if (v.z > 1 || d > 90) { b.el.style.display = 'none'; continue; }
      b.el.style.display = 'block';
      b.el.style.transform = `translate(-50%,-100%) translate(${(v.x * 0.5 + 0.5) * w}px,${(-v.y * 0.5 + 0.5) * h}px)`;
      b.el.style.opacity = Math.min(1, b.ttl * 2);
    }
  },
};
