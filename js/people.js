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
  personMat = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: g });
}

function createPerson(o = {}) {
  const skin = o.skin || pick(SKIN), hair = o.hair || pick(HAIR), shirt = o.shirt || pick(SHIRT), pants = o.pants || pick(PANTS);
  const female = o.female !== undefined ? o.female : Math.random() < 0.5;
  const shoe = pick(['#222222', '#ffffff', '#7a4a2a', '#c0392b']);
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const mk = (geo, x, y, z) => { const m = new THREE.Mesh(geo, personMat); m.position.set(x, y, z); m.castShadow = true; return m; };

  // Torso
  const torsoParts = [P(new THREE.CapsuleGeometry(0.27, 0.36, 4, 10), shirt, M(0, 0, 0, 0, 0, 0, 1.08, 1, 0.74)),
  P(new THREE.CylinderGeometry(0.08, 0.09, 0.16, 8), skin, M(0, 0.38, 0)),
  P(new THREE.CylinderGeometry(0.25, 0.25, 0.16, 10), pants, M(0, -0.3, 0, 0, 0, 0, 1.05, 1, 0.78))];
  if (female && Math.random() < 0.5) torsoParts.push(P(new THREE.ConeGeometry(0.42, 0.55, 12, 1, true), pants, M(0, -0.5, 0)));
  const torso = mk(mergeColored(torsoParts), 0, 1.2, 0); body.add(torso);

  // Cabeza (grande, estilo muñeco)
  const hp = [P(new THREE.SphereGeometry(0.27, 16, 12), skin, M(0, 0, 0, 0, 0, 0, 1, 1.05, 1)),
  P(new THREE.SphereGeometry(0.06, 8, 6), '#ffffff', M(-0.095, 0.03, 0.225)), P(new THREE.SphereGeometry(0.06, 8, 6), '#ffffff', M(0.095, 0.03, 0.225)),
  P(new THREE.SphereGeometry(0.036, 8, 6), '#1e272e', M(-0.095, 0.03, 0.275)), P(new THREE.SphereGeometry(0.036, 8, 6), '#1e272e', M(0.095, 0.03, 0.275)),
  P(new THREE.SphereGeometry(0.045, 8, 6), skin, M(0, -0.04, 0.27)),
  P(new THREE.BoxGeometry(0.1, 0.025, 0.03), '#a5463a', M(0, -0.12, 0.245)),
  P(new THREE.BoxGeometry(0.09, 0.022, 0.03), hair, M(-0.095, 0.115, 0.25, 0, 0, 0.12)), P(new THREE.BoxGeometry(0.09, 0.022, 0.03), hair, M(0.095, 0.115, 0.25, 0, 0, -0.12)),
  P(new THREE.SphereGeometry(0.045, 6, 4), '#f19a9a', M(-0.17, -0.06, 0.2, 0, 0, 0, 1, 0.6, 0.4)), P(new THREE.SphereGeometry(0.045, 6, 4), '#f19a9a', M(0.17, -0.06, 0.2, 0, 0, 0, 1, 0.6, 0.4))];
  const style = o.hairStyle !== undefined ? o.hairStyle : (female ? pick([1, 2, 3]) : pick([0, 0, 1, 4]));
  if (style !== 4) hp.push(P(new THREE.SphereGeometry(0.29, 16, 10, 0, TAU, 0, Math.PI * 0.55), hair, M(0, 0.02, -0.02, -0.35, 0, 0)));
  if (style === 2) hp.push(P(new THREE.CapsuleGeometry(0.2, 0.3, 4, 10), hair, M(0, -0.2, -0.13, 0, 0, 0, 1.25, 1, 0.7)));
  if (style === 3) hp.push(P(new THREE.SphereGeometry(0.13, 10, 8), hair, M(0, 0.27, -0.12)));
  if (style === 0 && Math.random() < 0.3) hp.push(P(new THREE.CylinderGeometry(0.3, 0.3, 0.06, 14), shirt, M(0, 0.12, 0.05, 0.25, 0, 0)), P(new THREE.SphereGeometry(0.27, 14, 8, 0, TAU, 0, Math.PI / 2), shirt, M(0, 0.1, 0)));
  if (o.glasses || Math.random() < 0.15) hp.push(P(new THREE.BoxGeometry(0.34, 0.06, 0.03), '#111', M(0, 0.04, 0.29)));
  const head = mk(mergeColored(hp), 0, 1.84, 0); body.add(head);

  // Brazos (pivote en el hombro)
  const armGeo = mergeColored([P(new THREE.CapsuleGeometry(0.085, 0.2, 4, 8), shirt, M(0, -0.16, 0)),
  P(new THREE.CapsuleGeometry(0.072, 0.22, 4, 8), skin, M(0, -0.42, 0)), P(new THREE.SphereGeometry(0.085, 8, 6), skin, M(0, -0.6, 0))]);
  const lArm = new THREE.Group(), rArm = new THREE.Group();
  lArm.position.set(0.37, 1.48, 0); rArm.position.set(-0.37, 1.48, 0);
  lArm.add(mk(armGeo, 0, 0, 0)); rArm.add(mk(armGeo, 0, 0, 0)); body.add(lArm, rArm);
  // Piernas (pivote en la cadera)
  const legGeo = mergeColored([P(new THREE.CapsuleGeometry(0.11, 0.55, 4, 8), pants, M(0, -0.4, 0)),
  P(new THREE.BoxGeometry(0.17, 0.11, 0.32), shoe, M(0, -0.82, 0.05))]);
  const lLeg = new THREE.Group(), rLeg = new THREE.Group();
  lLeg.position.set(0.13, 0.92, 0); rLeg.position.set(-0.13, 0.92, 0);
  lLeg.add(mk(legGeo, 0, 0, 0)); rLeg.add(mk(legGeo, 0, 0, 0)); body.add(lLeg, rLeg);

  root.scale.setScalar(o.scale || rand(0.84, 0.95));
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

// ---------- Peatones con IA ----------
class Ped {
  constructor(scene, i, j) {
    this.p = createPerson(); scene.add(this.p.root);
    this.bi = i; this.bj = j; this.c = randi(0, 3); this.dir = Math.random() < 0.5 ? 1 : -1;
    const s = this.corner(i, j, this.c); this.x = s.x + rand(-3, 3) * (this.c % 2); this.z = s.z;
    this.y = 0.3; this.vy = 0; this.vx = 0; this.vz = 0; this.heading = 0;
    this.speed = rand(1.1, 1.7); this.state = 'walk'; this.timer = 0; this.mode = null;
    this.pickNext();
  }
  corner(i, j, c) {
    const cx = blockCenter(i), cz = blockCenter(j), s = 21.2;
    return { x: cx + [-1, 1, 1, -1][c] * s, z: cz + [-1, -1, 1, 1][c] * s };
  }
  pickNext() {
    const sx = [-1, 1, 1, -1][this.c], sz = [-1, -1, 1, 1][this.c];
    if (Math.random() < 0.3) { // cruzar la calle
      const opts = [];
      if (inCity(this.bi + sx, this.bj)) opts.push([this.bi + sx, this.bj, -sx, sz]);
      if (inCity(this.bi, this.bj + sz)) opts.push([this.bi, this.bj + sz, sx, -sz]);
      if (opts.length) {
        const o = pick(opts); this.bi = o[0]; this.bj = o[1];
        this.c = [[-1, -1], [1, -1], [1, 1], [-1, 1]].findIndex(v => v[0] === o[2] && v[1] === o[3]);
        this.target = this.corner(this.bi, this.bj, this.c); return;
      }
    }
    if (Math.random() < 0.08) { this.state = 'idle'; this.timer = rand(2, 5); }
    this.c = (this.c + this.dir + 4) % 4;
    this.target = this.corner(this.bi, this.bj, this.c);
  }
  knock(vx, vz, power) {
    if (this.state === 'ko' || this.state === 'fly') return false;
    this.state = 'fly'; this.vx = vx; this.vz = vz; this.vy = 5 + power * 0.25; this.spin = rand(-8, 8); this.timer = 0;
    return true;
  }
  flee(fromX, fromZ) {
    if (this.state === 'fly' || this.state === 'ko') return;
    this.state = 'flee'; this.timer = 5; this.fx = fromX; this.fz = fromZ;
  }
  update(dt, player) {
    const p = this.p;
    let speed = 0;
    if (this.state === 'fly') {
      this.vy -= 22 * dt; this.x += this.vx * dt; this.z += this.vz * dt; this.y += this.vy * dt;
      this.vx *= 0.99; this.vz *= 0.99;
      p.body.rotation.x += this.spin * dt; p.body.rotation.z += this.spin * 0.5 * dt;
      const pp = { x: this.x, z: this.z }; if (resolveCircle(pp, 0.4)) { this.vx *= -0.3; this.vz *= -0.3; } this.x = pp.x; this.z = pp.z;
      const g = groundY(this.x, this.z);
      if (this.y <= g && this.vy < 0) { this.y = g; this.state = 'ko'; this.timer = 3; p.body.rotation.set(-Math.PI / 2, 0, 0); p.body.position.y = 0.25; }
    } else if (this.state === 'ko') {
      this.timer -= dt;
      if (this.timer <= 0) { this.state = 'walk'; p.body.rotation.set(0, 0, 0); p.body.position.y = 0; Bubbles.say(this, pick(['¡Ay, mare!', '¡Conductor loco!', '¡Ojo!', '¡Ostres!']), 2.5); this.speed = rand(1.1, 1.7); }
    } else if (this.state === 'idle' || this.state === 'social') {
      this.timer -= dt;
      if (this.state === 'social' && player) this.heading = lerpAngle(this.heading, Math.atan2(player.x - this.x, player.z - this.z), dt * 6);
      if (this.timer <= 0) { this.state = 'walk'; this.mode = null; }
    } else if (this.state === 'flee') {
      this.timer -= dt;
      const dx = this.x - this.fx, dz = this.z - this.fz, d = Math.hypot(dx, dz) || 1;
      speed = 5.5; const h = Math.atan2(dx / d, dz / d); this.heading = lerpAngle(this.heading, h, dt * 8);
      this.x += Math.sin(this.heading) * speed * dt; this.z += Math.cos(this.heading) * speed * dt;
      const pp = { x: this.x, z: this.z }; resolveCircle(pp, 0.4); this.x = pp.x; this.z = pp.z;
      if (this.timer <= 0) { this.state = 'walk'; this.relocate(); }
    } else { // walk
      const dx = this.target.x - this.x, dz = this.target.z - this.z, d = Math.hypot(dx, dz);
      if (d < 0.6) this.pickNext();
      else {
        speed = this.speed * (this.blocked ? 0 : 1);
        this.heading = lerpAngle(this.heading, Math.atan2(dx, dz), dt * 6);
        this.x += dx / d * speed * dt; this.z += dz / d * speed * dt;
      }
    }
    if (this.state !== 'fly' && this.state !== 'ko') this.y = lerp(this.y, groundY(this.x, this.z), Math.min(1, dt * 12));
    p.root.position.set(this.x, this.y, this.z);
    p.root.rotation.y = this.heading;
    if (p.root.visible) animatePerson(p, dt, speed, this.state === 'ko' || this.state === 'fly' ? 'ko' : this.mode);
  }
  relocate() { // vuelve a la acera más cercana
    this.bi = clamp(Math.floor(this.x / CELL), -N, N - 1); this.bj = clamp(Math.floor(this.z / CELL), -N, N - 1);
    this.c = randi(0, 3); this.target = this.corner(this.bi, this.bj, this.c);
  }
  get pos() { return { x: this.x, y: this.y + 2.2, z: this.z }; }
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
