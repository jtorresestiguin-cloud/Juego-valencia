'use strict';
// ---------- Bucle principal, jugador, policía, misiones y HUD ----------
(function () {
  const $ = (id) => document.getElementById(id);
  let renderer, scene, camera, world, sun, hemi, headlight, sky, realistic = true;
  const keys = {}, pressed = {};
  let started = false, paused = false;
  const peds = [], cars = [], police = [], oranges = [];
  let player, playerLook;
  const cam = { yaw: Math.PI, pitch: 0.32, zoom: 1, lastMouse: 0, shake: 0, drag: false };
  let gameTime = (() => { const h = madridHourNow(); return h > 6.5 && h < 21 ? h : 11; })(); const HOUR_SECONDS = 30;
  let mission = null;
  const S = { money: 150, wanted: 0, seenT: 0, crimeCd: 0, bustT: 0, mascleta: 0, nitFoc: 0, fallaBurn: 0, fallaBurned: false, got: [], bigT: 0, warnT: 0 };
  const markers = {};
  let mapImg, mapX0, mapZ0; const MAP_S = 0.5;
  const joy = { x: 0, y: 0, active: false, id: null };

  // ===== Partículas =====
  class PSys {
    constructor(max, size, additive) {
      this.max = max; this.i = 0;
      this.pos = new Float32Array(max * 3).fill(-9999); this.col = new Float32Array(max * 4);
      this.vel = new Float32Array(max * 3); this.life = new Float32Array(max); this.maxLife = new Float32Array(max); this.grav = new Float32Array(max); this.base = new Float32Array(max * 3);
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(this.col, 4));
      g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5);
      const tex = canvasTex(64, 64, (ctx) => { const gr = ctx.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.4, 'rgba(255,255,255,.7)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); ctx.fillStyle = gr; ctx.fillRect(0, 0, 64, 64); });
      this.mat = new THREE.PointsMaterial({ size, map: tex, vertexColors: true, transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending });
      this.points = new THREE.Points(g, this.mat); this.points.frustumCulled = false; this.geo = g;
    }
    spawn(x, y, z, vx, vy, vz, color, life, grav = 0) {
      const i = this.i; this.i = (this.i + 1) % this.max;
      this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z;
      this.vel[i * 3] = vx; this.vel[i * 3 + 1] = vy; this.vel[i * 3 + 2] = vz;
      const c = color.isColor ? color : new THREE.Color(color);
      this.base[i * 3] = c.r; this.base[i * 3 + 1] = c.g; this.base[i * 3 + 2] = c.b;
      this.life[i] = life; this.maxLife[i] = life; this.grav[i] = grav;
    }
    update(dt) {
      for (let i = 0; i < this.max; i++) {
        if (this.life[i] <= 0) { if (this.col[i * 4 + 3] !== 0) { this.col[i * 4 + 3] = 0; this.pos[i * 3 + 1] = -9999; } continue; }
        this.life[i] -= dt;
        this.vel[i * 3 + 1] -= this.grav[i] * dt;
        const dr = 1 - 0.8 * dt;
        this.vel[i * 3] *= dr; this.vel[i * 3 + 2] *= dr;
        this.pos[i * 3] += this.vel[i * 3] * dt; this.pos[i * 3 + 1] += this.vel[i * 3 + 1] * dt; this.pos[i * 3 + 2] += this.vel[i * 3 + 2] * dt;
        const f = Math.max(0, this.life[i] / this.maxLife[i]);
        this.col[i * 4] = this.base[i * 3]; this.col[i * 4 + 1] = this.base[i * 3 + 1]; this.col[i * 4 + 2] = this.base[i * 3 + 2]; this.col[i * 4 + 3] = f;
      }
      this.geo.attributes.position.needsUpdate = true; this.geo.attributes.color.needsUpdate = true;
    }
  }
  let fx, smoke;
  function firework(x, y, z) {
    const c = new THREE.Color().setHSL(Math.random(), 1, 0.6), c2 = new THREE.Color().setHSL(Math.random(), 1, 0.7);
    const n = 90, sp = rand(14, 22);
    for (let k = 0; k < n; k++) {
      const u = rand(-1, 1), th = rand(0, TAU), r = Math.sqrt(1 - u * u);
      fx.spawn(x, y, z, Math.cos(th) * r * sp, u * sp, Math.sin(th) * r * sp, k % 3 ? c : c2, rand(1.2, 2.0), 6);
    }
    setTimeout(() => Sfx.pop(), Math.min(1500, Math.hypot(x - camera.position.x, z - camera.position.z) * 2));
  }
  function explosion(x, y, z, big = 1) {
    for (let k = 0; k < 70 * big; k++) fx.spawn(x, y, z, rand(-9, 9) * big, rand(2, 14) * big, rand(-9, 9) * big, pick(['#ffdd55', '#ff8c1a', '#ff4a1a', '#ffffff']), rand(0.4, 1.1), 10);
    for (let k = 0; k < 25 * big; k++) smoke.spawn(x + rand(-2, 2), y + rand(0, 2), z + rand(-2, 2), rand(-2, 2), rand(2, 5), rand(-2, 2), '#555555', rand(1.5, 3), -0.5);
  }

  // ===== Inicialización =====
  function init() {
    const canvas = $('game');
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.6));
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.toneMapping = TOON.on ? THREE.NoToneMapping : THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
    if (TOON.on) document.body.classList.add('toon');
    scene = new THREE.Scene();
    scene.background = new THREE.Color('#87c8f0'); scene.fog = new THREE.Fog('#cfdbe6', 450, 2400);
    camera = new THREE.PerspectiveCamera(TOON.on ? 50 : 62, window.innerWidth / window.innerHeight, 0.4, 6000);
    hemi = new THREE.HemisphereLight(0xcfe3ff, 0x6b6250, 0.9); scene.add(hemi);
    if (TOON.on) { GFX.sky = makeSky(); scene.add(GFX.sky); hemi.color.set('#d6ecff'); hemi.groundColor.set('#a8d08a'); } else initSky(scene, renderer);
    sun = new THREE.DirectionalLight('#fff3df', 2.4); sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -110, right: 110, top: 110, bottom: -110, near: 10, far: 900 });
    sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.3;
    scene.add(sun, sun.target);

    initPeopleMaterial();
    world = buildWorld(scene);
    Bubbles.init($('bubbles'));
    fx = new PSys(4000, 1.1, true); smoke = new PSys(1500, 3.2, false); scene.add(fx.points, smoke.points);

    buildGulliver();
    load();
    // jugador
    player = { x: POI.spawn.x, y: 0, z: POI.spawn.z, vy: 0, heading: Math.PI, inCar: null, health: 100, hunger: 85, energy: 85, fun: 70, ko: 0, carrying: false, speedNow: 0, name: 'Vicent', hurtCd: 0 };
    playerLook = TOON.on ? { female: false, hairStyle: 0, hair: '#3b2416', skin: '#f3caa4', shirt: '#3d8bfd', pants: '#2b3a67', cap: '#e63946', backpack: '#ffb020', eyes: '#5a3a22' }
      : { female: false, hairStyle: 0, hair: '#2b1b10', skin: '#eab896', shirt: '#ff8c1a', pants: '#1f3a5f' };
    rebuildPlayer();
    // indicador: una naranja flotante
    const ind = new THREE.Group();
    const om = new THREE.Mesh(new THREE.SphereGeometry(0.18, 14, 10), new THREE.MeshLambertMaterial({ color: '#ff9f1a', emissive: '#ff7a00', emissiveIntensity: 0.5 }));
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), new THREE.MeshLambertMaterial({ color: '#2ecc71', emissive: '#1e8449', emissiveIntensity: 0.5 }));
    leaf.scale.set(1.6, 0.4, 0.8); leaf.position.set(0.08, 0.17, 0);
    ind.add(om, leaf); scene.add(ind); player.indicator = ind; player.indMat = om.material;

    // faro del coche del jugador (de noche)
    headlight = new THREE.SpotLight('#fff2cc', 0, 70, 0.55, 0.5, 0); scene.add(headlight, headlight.target);

    // peatones
    for (let k = 0; k < 120; k++) { const p = new Ped(scene, world.pedGraph); const e = world.pedGraph.randomEdgeNear(POI.spawn.x, POI.spawn.z, 0, 260); if (e) p.placeOn(e); peds.push(p); }
    // niños jugando en el Gulliver
    for (let k = 0; k < 8; k++) { const p = new Ped(scene, world.pedGraph, POI.gulliver.x + rand(-40, 40), POI.gulliver.z + rand(-40, 40)); p.relocate(); p.p.root.scale.setScalar(0.6); peds.push(p); }
    // coche deportivo y taxi junto al punto de salida
    parkNear('sport', POI.spawn.x, POI.spawn.z, '#ff2d55');
    parkNear('taxi', POI.spawn.x, POI.spawn.z);
    spawnTraffic(45);
    spawnParked(35);

    makeOranges();
    markers.job = makeMarker('#ffd23f', POI.paellaJob.x, POI.paellaJob.z);
    markers.eat = makeMarker('#ff7f11', POI.paellaEat.x, POI.paellaEat.z, true);
    markers.horchata = POI.horchata.map(h => makeMarker('#5dade2', h.x, h.z, true));
    markers.chir = makeMarker('#5dade2', POI.chiringuito.x, POI.chiringuito.z, true);
    markers.falla = makeMarker('#ff4757', POI.falla.x, POI.falla.z + 8, true);
    markers.dest = makeMarker('#2ecc71', 0, 0); markers.dest.visible = false;

    buildMinimap();
    const qp = new URLSearchParams(location.search).get('q');
    GFX.quality = ['alta', 'media', 'baja'].includes(qp) ? qp : /Mobi|Android/i.test(navigator.userAgent) ? 'baja' : 'alta';
    if (TOON.on) { initToonPost(renderer); setQuality(GFX.quality, renderer); } else initPost(renderer, scene, camera);
    for (const m of REAL.mosaics) m.center(POI.spawn.x, POI.spawn.z);
    bindInput();
    window.addEventListener('resize', onResize);
    $('loading').classList.add('hidden'); $('cas').classList.remove('hidden');
    renderer.setAnimationLoop(loop);
  }

  function buildGulliver() {
    const g = POI.gulliver; if (!g) return;
    const p = createPerson({ shirt: '#2e86de', pants: '#8e5a2b', hair: '#5a3a1e', skin: '#f3caa4', female: false, hairStyle: 0, scale: 1 });
    const S_ = 34, yaw = Math.PI / 2 + g.ang, dx = Math.sin(yaw), dz = Math.cos(yaw);
    p.root.scale.setScalar(S_); p.root.rotation.set(-Math.PI / 2, yaw, 0, 'YXZ');
    p.root.position.set(g.x + dx * 35, 4.6, g.z + dz * 35);
    p.lArm.rotation.z = 1.1; p.rArm.rotation.z = -1.1; p.lLeg.rotation.z = 0.15; p.rLeg.rotation.z = -0.15; p.head.rotation.y = 0.3;
    scene.add(p.root);
    for (let s = 2; s <= 68; s += 6) addCircleCol(g.x + dx * (35 - s), g.z + dz * (35 - s), s > 50 ? 9 : 7);
    const ox = dz, oz = -dx;
    for (const side of [-1, 1]) for (let s = 8; s <= 26; s += 6) addCircleCol(g.x + dx * -10 + ox * side * s, g.z + dz * -10 + oz * side * s, 3.5);
  }

  function rebuildPlayer() {
    if (player.person) scene.remove(player.person.root);
    player.person = createPerson(Object.assign({ scale: 1.0, glasses: false }, playerLook));
    scene.add(player.person.root);
  }

  function makeMarker(color, x, z, small = false) {
    const g = new THREE.Group();
    const r = small ? 1.4 : 2.4;
    const cyl = new THREE.Mesh(new THREE.CylinderGeometry(r, r, small ? 1.6 : 3.2, 24, 1, true), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.33, side: THREE.DoubleSide, depthWrite: false }));
    cyl.position.y = small ? 0.8 : 1.6; g.add(cyl);
    const ring = new THREE.Mesh(new THREE.RingGeometry(r - 0.3, r, 32), new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.06; g.add(ring);
    const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.6, 1.3, 4), new THREE.MeshBasicMaterial({ color }));
    arrow.rotation.x = Math.PI; arrow.position.y = small ? 3 : 5.2; g.add(arrow); g.userData.arrow = arrow; g.userData.color = color;
    g.position.set(x, 0, z); scene.add(g);
    return g;
  }

  // ===== Tráfico (por las calles reales) =====
  function pickType() { const r = Math.random(); return r < 0.34 ? 'compact' : r < 0.64 ? 'sedan' : r < 0.77 ? 'van' : r < 0.93 ? 'taxi' : 'sport'; }
  function spawnTrafficCar(type, minR, maxR, mode = 'traffic') {
    const p = player.inCar || player;
    for (let t = 0; t < 12; t++) {
      const e = world.carGraph.randomEdgeNear(p.x, p.z, minR, maxR, e => e.len > 15 && (type !== 'bus' || e.cls <= 3)); if (!e) return null;
      const dir = e.ow === -1 ? -1 : e.ow === 1 ? 1 : (Math.random() < 0.5 ? 1 : -1);
      const c = new Car(scene, type, 0, 0, 0, mode);
      c.setRoute(world.carGraph, e, dir, rand(0.1, 0.9));
      if (cars.some(o => dist2(o.x, o.z, c.x, c.z) < 100)) { c.remove(scene); continue; }
      c.sync(); return c;
    }
    return null;
  }
  function spawnTraffic(n, minR = 20, maxR = 450) {
    for (let k = 0; k < n; k++) {
      const c = spawnTrafficCar(cars.filter(c => c.type === 'bus').length < 3 && Math.random() < 0.3 ? 'bus' : pickType(), minR, maxR); if (!c) continue;
      c.cruise = c.type === 'bus' ? 11 : rand(12, 17); cars.push(c);
    }
  }
  function parkAt(type, e, t, color) {
    const f = new RouteFollower(world.carGraph); f.sideSign = 1;
    const dir = e.ow === -1 ? -1 : 1, p0 = f.place(e, dir, t);
    const off = Math.max(0, e.w / 2 - 1.3) - (e.side || 0);
    const x = p0.x - Math.cos(p0.h) * off, z = p0.z + Math.sin(p0.h) * off;
    if (buildingHeightAt(x, z) > 0 || cars.some(o => dist2(o.x, o.z, x, z) < 36)) return null;
    const c = new Car(scene, type, x, z, p0.h, 'parked', color); cars.push(c); return c;
  }
  function parkNear(type, x, z, color) {
    const list = world.carGraph.edgesNear(x, z, 0, 150, e => e.len > 20 && e.cls >= 3).sort((a, b) => dist2(a.pts[0], a.pts[1], x, z) - dist2(b.pts[0], b.pts[1], x, z));
    for (const e of list) for (const t of [0.5, 0.3, 0.7]) { const c = parkAt(type, e, t, color); if (c) return c; }
  }
  function spawnParked(n, minR = 0, maxR = 350) {
    const p = player.inCar || player;
    for (let k = 0; k < n; k++) { const e = world.carGraph.randomEdgeNear(p.x, p.z, minR, maxR, e => e.cls >= 3 && e.len > 20); if (e) parkAt(pickType(), e, rand(0.2, 0.8)); }
  }

  // ===== Naranjas coleccionables =====
  function makeOranges() {
    const geo = new THREE.SphereGeometry(0.45, 14, 10), mat = new THREE.MeshLambertMaterial({ color: '#ff9f1a', emissive: '#ff6a00', emissiveIntensity: 0.6 });
    const leafGeo = new THREE.SphereGeometry(0.2, 8, 6), leafMat = new THREE.MeshLambertMaterial({ color: '#2ecc71', emissive: '#145a32', emissiveIntensity: 0.6 });
    const rnd = mulberry32(77);
    const spots = [], edges = world.pedGraph.edges;
    for (let t = 0; spots.length < 30 && t < 20000; t++) {
      const e = edges[Math.floor(rnd() * edges.length)]; if (e.len < 10) continue;
      const k = Math.floor(rnd() * (e.pts.length / 2)), x = e.pts[k * 2], z = e.pts[k * 2 + 1];
      const p = { x, z }; if (resolveCircle(p, 0.8) || buildingHeightAt(p.x, p.z) > 0) continue;
      if (spots.some(s => dist2(s.x, s.z, p.x, p.z) < 300 * 300)) continue;
      spots.push(p);
    }
    spots.forEach((s, i) => {
      const g = new THREE.Group(); g.add(new THREE.Mesh(geo, mat)); const l = new THREE.Mesh(leafGeo, leafMat); l.scale.set(1.5, 0.4, 0.8); l.position.set(0.15, 0.43, 0); g.add(l);
      g.position.set(s.x, 1.2, s.z); scene.add(g);
      const o = { g, x: s.x, z: s.z, got: S.got.includes(i), i }; g.visible = !o.got; oranges.push(o);
    });
  }

  // ===== Entrada =====
  function bindInput() {
    window.addEventListener('keydown', (e) => {
      if (e.target.tagName === 'INPUT') return;
      if (['Space', 'ArrowUp', 'ArrowDown', 'Tab'].includes(e.code)) e.preventDefault();
      if (!keys[e.code]) pressed[e.code] = true;
      keys[e.code] = true;
      Sfx.init();
    });
    window.addEventListener('keyup', (e) => { keys[e.code] = false; });
    window.addEventListener('blur', () => { for (const k in keys) keys[k] = false; });
    const canvas = renderer.domElement;
    canvas.addEventListener('mousedown', (e) => {
      if (!started) return; Sfx.init();
      if (!('ontouchstart' in window) && document.pointerLockElement !== canvas && canvas.requestPointerLock) canvas.requestPointerLock();
      cam.drag = true;
    });
    window.addEventListener('mouseup', () => cam.drag = false);
    window.addEventListener('mousemove', (e) => {
      if (!started) return;
      if (document.pointerLockElement === canvas || cam.drag) {
        cam.yaw -= e.movementX * 0.0026; cam.pitch = clamp(cam.pitch + e.movementY * 0.002, cam.fp ? -1.1 : -0.15, cam.fp ? 1.6 : 1.25); cam.lastMouse = performance.now();
      }
    });
    window.addEventListener('wheel', (e) => { cam.zoom = clamp(cam.zoom * (e.deltaY > 0 ? 1.1 : 0.9), 0.5, 2.2); }, { passive: true });

    // Crea tu personaje
    const cycles = { skin: SKIN, hair: HAIR, shirt: SHIRT, pants: PANTS, hairStyle: [0, 1, 2, 3, 4], female: [false, true] };
    document.querySelectorAll('#cas button[data-c]').forEach(b => b.addEventListener('click', () => {
      const k = b.dataset.c, arr = cycles[k];
      playerLook[k] = arr[(arr.indexOf(playerLook[k]) + 1) % arr.length];
      if (k === 'female') playerLook.hairStyle = playerLook.female ? 2 : 0;
      rebuildPlayer(); Sfx.init(); Sfx.tone(660, 0.08, 'triangle', 0.15);
    }));
    $('play').addEventListener('click', () => {
      player.name = ($('name').value || 'Vicent').trim(); $('pname').textContent = player.name;
      $('start').classList.add('hidden'); $('hud').classList.remove('hidden'); started = true; Sfx.init();
      cam.yaw = player.heading + Math.PI; cam.pitch = TOON.on ? 0.55 : 0.32;
      toast('Bienvenido/a a València, ' + player.name + '! 🍊');
      setTimeout(() => toast('Ve al marcador amarillo 🥘 de la Paelleria para trabajar de repartidor.'), 2500);
      setTimeout(() => toast('Hay un deportivo rojo aparcado justo al lado. Pulsa E para subir.'), 5500);
      if ('ontouchstart' in window) $('touch').classList.remove('hidden');
    });

    // Controles táctiles
    const joyEl = $('joy'), knob = $('knob');
    joyEl.addEventListener('touchstart', (e) => { const t = e.changedTouches[0]; joy.active = true; joy.id = t.identifier; e.preventDefault(); Sfx.init(); }, { passive: false });
    window.addEventListener('touchmove', (e) => {
      for (const t of e.changedTouches) {
        if (joy.active && t.identifier === joy.id) {
          const r = joyEl.getBoundingClientRect(); let dx = (t.clientX - r.left - r.width / 2) / 50, dy = (t.clientY - r.top - r.height / 2) / 50;
          const l = Math.hypot(dx, dy); if (l > 1) { dx /= l; dy /= l; }
          joy.x = dx; joy.y = dy; knob.style.transform = `translate(${dx * 40}px,${dy * 40}px)`;
        } else if (t.identifier === cam.touchId) {
          cam.yaw -= (t.clientX - cam.tx) * 0.006; cam.pitch = clamp(cam.pitch + (t.clientY - cam.ty) * 0.004, -0.15, 1.25);
          cam.tx = t.clientX; cam.ty = t.clientY; cam.lastMouse = performance.now();
        }
      }
    }, { passive: false });
    window.addEventListener('touchend', (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier === joy.id) { joy.active = false; joy.x = joy.y = 0; knob.style.transform = ''; }
        if (t.identifier === cam.touchId) cam.touchId = null;
      }
    });
    canvas.addEventListener('touchstart', (e) => { const t = e.changedTouches[0]; cam.touchId = t.identifier; cam.tx = t.clientX; cam.ty = t.clientY; }, { passive: true });
    document.querySelectorAll('#tbtns button').forEach(b => {
      const k = b.dataset.k;
      b.addEventListener('touchstart', (e) => { e.preventDefault(); keys[k] = true; pressed[k] = true; Sfx.init(); }, { passive: false });
      b.addEventListener('touchend', (e) => { e.preventDefault(); keys[k] = false; }, { passive: false });
    });
  }
  function onResize() { camera.aspect = window.innerWidth / window.innerHeight; camera.updateProjectionMatrix(); renderer.setSize(window.innerWidth, window.innerHeight); onPostResize(renderer); }
  function getInput() {
    let f = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0);
    let r = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0);
    if (joy.active) { f = -joy.y; r = joy.x; }
    return { f, r, run: keys.ShiftLeft || keys.ShiftRight, jump: keys.Space };
  }

  // ===== HUD =====
  function toast(text, color) {
    const el = document.createElement('div'); el.className = 'toast'; el.innerHTML = text; if (color) el.style.borderLeftColor = color;
    $('toasts').appendChild(el); setTimeout(() => el.remove(), 5000);
    while ($('toasts').children.length > 4) $('toasts').firstChild.remove();
  }
  function bigMsg(text, sub = '', color = '#ffd23f', t = 3) {
    const el = $('bigmsg'); el.innerHTML = text + (sub ? '<small>' + sub + '</small>' : ''); el.style.color = color; el.style.opacity = 1; S.bigT = t;
  }
  function addMoney(v, why) {
    S.money = Math.max(0, Math.round(S.money + v));
    if (why) toast((v >= 0 ? '+' : '') + v + ' € · ' + why, v >= 0 ? '#7dff8a' : '#ff6b6b');
    save();
  }
  function setBar(id, v) { const el = $(id); el.style.width = clamp(v, 0, 100) + '%'; el.style.background = v > 60 ? '#5be35b' : v > 30 ? '#f5c542' : '#ff5c5c'; }
  function fmtTime(t) { const h = Math.floor(t) % 24, m = Math.floor((t % 1) * 60); return String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0'); }
  let hudT = 0;
  function updateHUD(dt) {
    hudT -= dt; if (hudT > 0) return; hudT = 0.12;
    $('hud-money').textContent = '€ ' + S.money.toLocaleString('es-ES');
    $('hud-oranges').textContent = '🍊 ' + S.got.length + '/30';
    $('hud-time').textContent = (gameTime % 24 >= 20 || gameTime % 24 < 7 ? '🌙 ' : '☀️ ') + fmtTime(gameTime);
    let st = ''; for (let k = 0; k < 5; k++) st += k < S.wanted ? '<b>★</b>' : '★';
    $('hud-stars').innerHTML = st; $('hud-stars').classList.toggle('flash', S.seenT < 1 && S.wanted > 0);
    setBar('n-hunger', player.hunger); setBar('n-energy', player.energy); setBar('n-fun', player.fun); setBar('n-health', player.health);
    const mood = (player.hunger + player.energy + player.fun) / 3;
    $('mood-icon').textContent = mood > 70 ? '😄' : mood > 45 ? '🙂' : mood > 25 ? '😐' : '😫';
    const car = player.inCar;
    $('speedo').classList.toggle('hidden', !car);
    if (car) { $('kmh').textContent = Math.round(Math.abs(car.speed) * 3.6); setBar('car-hp', car.hp); }
    if (mission) {
      $('mission').classList.remove('hidden');
      $('mission').innerHTML = mission.text + (mission.time !== undefined ? '<div class="timer">⏱ ' + Math.max(0, Math.ceil(mission.time)) + ' s</div>' : '');
    } else $('mission').classList.add('hidden');
  }

  // ===== Minimapa =====
  function buildMinimap() {
    mapX0 = BOUNDS.x0 - 40; mapZ0 = BOUNDS.z0 - 40;
    const W = Math.ceil((BOUNDS.x1 - BOUNDS.x0 + 80) * MAP_S), H = Math.ceil((BOUNDS.z1 - BOUNDS.z0 + 80) * MAP_S);
    const c = document.createElement('canvas'); c.width = W; c.height = H; const ctx = c.getContext('2d');
    const poly = (r, fill) => { ctx.beginPath(); for (let i = 0; i < r.length; i += 2) { const x = (r[i] / 10 - mapX0) * MAP_S, z = (r[i + 1] / 10 - mapZ0) * MAP_S; i ? ctx.lineTo(x, z) : ctx.moveTo(x, z); } ctx.closePath(); ctx.fillStyle = fill; ctx.fill(); };
    ctx.fillStyle = '#3a3d42'; ctx.fillRect(0, 0, W, H);
    if (world.seaPoly) { ctx.beginPath(); const r = world.seaPoly; for (let i = 0; i < r.length; i += 2) { const x = (r[i] - mapX0) * MAP_S, z = (r[i + 1] - mapZ0) * MAP_S; i ? ctx.lineTo(x, z) : ctx.moveTo(x, z); } ctx.closePath(); ctx.fillStyle = '#4a7fa8'; ctx.fill(); }
    for (const r of D.s) poly(r, '#a99a72');
    for (const r of D.g) poly(r, '#4f6e45');
    for (const r of D.w) poly(r, '#4a7fa8');
    for (const r of D.p) poly(r, '#55585e');
    for (const b of D.b) poly(b.slice(2), b[1] === 0 ? '#53565c' : '#7d6a8c');
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for (const pass of [0, 1]) for (const w of D.r) {
      if (w[0] >= 8) continue;
      ctx.beginPath(); for (let i = 5; i < w.length; i += 2) { const x = (w[i] / 10 - mapX0) * MAP_S, z = (w[i + 1] / 10 - mapZ0) * MAP_S; i > 5 ? ctx.lineTo(x, z) : ctx.moveTo(x, z); }
      ctx.lineWidth = Math.max(1, w[2] / 10 * MAP_S) + (pass ? 0 : 1.5);
      ctx.strokeStyle = pass ? (w[0] <= 2 ? '#c9c9c9' : w[0] === 7 ? '#77797e' : '#a3a5a9') : '#2c2e32'; ctx.stroke();
    }
    mapImg = c;
  }
  function drawMinimap() {
    const cv = $('minimap'), ctx = cv.getContext('2d'), R = cv.height / 2, CXm = cv.width / 2;
    const p = player.inCar || player;
    const zoom = (player.inCar ? 0.45 + 0.75 / (1 + Math.abs(player.inCar.speed) / 15) : 1.25) / MAP_S;
    const fwx = -Math.sin(cam.yaw), fwz = -Math.cos(cam.yaw);
    const th = -Math.PI / 2 - Math.atan2(fwz, fwx);
    ctx.save(); ctx.clearRect(0, 0, cv.width, cv.height);
    ctx.beginPath(); ctx.rect(0, 0, cv.width, cv.height); ctx.clip();
    ctx.fillStyle = '#2a2d33'; ctx.fillRect(0, 0, cv.width, cv.height);
    ctx.translate(CXm, R); ctx.rotate(th); ctx.scale(zoom, zoom);
    ctx.drawImage(mapImg, -(p.x - mapX0) * MAP_S, -(p.z - mapZ0) * MAP_S);
    ctx.scale(MAP_S, MAP_S);
    const k = 1 / (zoom * MAP_S), lim = (R - 8) * k;
    const dot = (x, z, col, r, clampEdge, shape) => {
      let dx = x - p.x, dz = z - p.z; const d = Math.hypot(dx, dz);
      if (d > lim) { if (!clampEdge) return; dx *= lim / d; dz *= lim / d; }
      ctx.fillStyle = col; ctx.beginPath();
      if (shape === 'sq') ctx.rect(dx - r * k, dz - r * k, r * 2 * k, r * 2 * k); else ctx.arc(dx, dz, r * k, 0, TAU);
      ctx.fill(); ctx.lineWidth = 1.5 * k; ctx.strokeStyle = '#000'; ctx.stroke();
    };
    for (const o of oranges) if (!o.got) dot(o.x, o.z, '#ff9f1a', 3, false);
    for (const c of police) dot(c.x, c.z, Math.floor(performance.now() / 250) % 2 ? '#ff3b3b' : '#3b6bff', 4.5, true);
    if (!mission) dot(POI.paellaJob.x, POI.paellaJob.z, '#ffd23f', 6, true, 'sq');
    dot(POI.paellaEat.x, POI.paellaEat.z, '#ff7f11', 4, false, 'sq');
    for (const h of POI.horchata) dot(h.x, h.z, '#5dade2', 4, false, 'sq');
    if (isNight() && !S.fallaBurned) dot(POI.falla.x, POI.falla.z, '#ff4757', 6, true, 'sq');
    if (mission && mission.target) dot(mission.target.x, mission.target.z, '#2ecc71', 7, true);
    ctx.restore();
    // jugador
    const ph = player.inCar ? player.inCar.heading : player.heading;
    const a = Math.atan2(Math.cos(ph), Math.sin(ph)) + th;
    ctx.save(); ctx.translate(CXm, R); ctx.rotate(a);
    ctx.fillStyle = '#fff'; ctx.strokeStyle = '#000'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(9, 0); ctx.lineTo(-6, 6); ctx.lineTo(-3, 0); ctx.lineTo(-6, -6); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore();
    const na = -Math.PI / 2 + th; ctx.fillStyle = '#fff'; ctx.font = 'bold 15px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('N', CXm + Math.cos(na) * (R - 13), R + Math.sin(na) * (R - 13));
  }

  // ===== Guardado =====
  function save() { try { localStorage.setItem('vlc-save', JSON.stringify({ money: S.money, got: S.got })); } catch (e) { } }
  function load() { try { const d = JSON.parse(localStorage.getItem('vlc-save') || 'null'); if (d) { S.money = d.money || 150; S.got = d.got || []; } } catch (e) { } }

  // ===== Delitos y policía =====
  function crime(stars, why) {
    if (S.crimeCd > 0) return; S.crimeCd = 2.5;
    const before = S.wanted; S.wanted = Math.min(5, S.wanted + stars); S.seenT = 0;
    if (S.wanted > before) toast('🚨 ' + why + ' — ¡Nivel de búsqueda ' + S.wanted + '!', '#ff4d4d');
  }
  function spawnPolice() {
    const c = spawnTrafficCar('police', 150, 280, 'police'); if (!c) return;
    cars.push(c); police.push(c);
  }
  function updatePolice(dt) {
    const p = player.inCar || player;
    const want = [0, 1, 2, 3, 4, 6][S.wanted];
    S.policeT = (S.policeT || 0) - dt;
    if (police.length < want && S.policeT <= 0) { spawnPolice(); S.policeT = 2.5; }
    let near = 99999;
    for (let k = police.length - 1; k >= 0; k--) {
      const c = police[k]; const d = Math.hypot(c.x - p.x, c.z - p.z); near = Math.min(near, d);
      // luces
      const on = Math.floor(performance.now() / 180) % 2 === 0;
      c.sirenA.material.color.set(on ? '#ff2020' : '#550000'); c.sirenB.material.color.set(on ? '#000055' : '#2050ff');
      if (S.wanted === 0) {
        if (c.chasing) { c.chasing = false; c.initRoute(); }
        c.blockFactor = 1; c.driveAI(dt, 12); c.collideWorld();
        if (d > 160) { c.remove(scene); police.splice(k, 1); cars.splice(cars.indexOf(c), 1); }
        continue;
      }
      if (d < 50) { c.chasing = true; c.chase(dt, p.x, p.z, 34 + S.wanted * 2); }
      else {
        if (c.chasing) { c.chasing = false; c.initRoute(); }
        c.blockFactor = 1; c.driveAI(dt, 26 + S.wanted * 2, p); c.collideWorld();
      }
      if (d > 360) { c.remove(scene); police.splice(k, 1); cars.splice(cars.indexOf(c), 1); }
    }
    Sfx.setSiren(police.length > 0 && S.wanted > 0 && near < 200, performance.now() / 1000);
    if (S.wanted > 0) {
      if (near < 75) S.seenT = 0; else S.seenT += dt;
      if (S.seenT > 12) { S.wanted--; S.seenT = 0; toast(S.wanted ? 'Les has despistado un poco… ★' + S.wanted : '😎 ¡Has despistado a la policía!', '#7dff8a'); }
      // detención
      const slow = player.inCar ? Math.abs(player.inCar.speed) < 4 : player.speedNow < 5;
      if (near < 11 && slow) S.bustT += dt; else S.bustT = Math.max(0, S.bustT - dt * 0.7);
      $('bust').classList.toggle('hidden', S.bustT <= 0.05);
      $('bust-fill').style.width = (S.bustT / 3 * 100) + '%'; $('bust-fill').style.background = '#ff5c5c';
      if (S.bustT > 3) busted();
    } else { $('bust').classList.add('hidden'); S.bustT = 0; }
  }
  function busted() {
    const fine = Math.min(S.money, 100 + Math.round(S.money * 0.1));
    bigMsg('¡DETINGUT!', 'Multa de ' + fine + ' €', '#5aa9ff', 4); Sfx.fail();
    S.money -= fine; S.wanted = 0; S.bustT = 0; save();
    respawn(POI.spawn.x, POI.spawn.z);
  }
  function wasted() {
    bigMsg('¡K.O.!', 'Te despiertas en el hospital (-50 €)', '#ff5c5c', 4); Sfx.fail();
    S.money = Math.max(0, S.money - 50); S.wanted = 0; save();
    const hp = ll(39.4776, -0.3614), h = findOpen(hp.x, hp.z, 1); respawn(h.x, h.z);
  }
  function respawn(x, z) {
    if (player.inCar) exitCar(true);
    if (mission) failMission('');
    player.x = x; player.z = z; player.y = 0; player.health = 100; player.ko = 0;
    for (const c of police) { c.remove(scene); cars.splice(cars.indexOf(c), 1); } police.length = 0;
  }

  // ===== Coches: entrar / salir =====
  function nearestCar(maxD) {
    let best = null, bd = maxD * maxD;
    for (const c of cars) { if (c.dead || c.burnt) continue; const d = dist2(c.x, c.z, player.x, player.z) - (c.def.len / 2) ** 2 * 0.3; if (d < bd) { bd = d; best = c; } }
    return best;
  }
  function enterCar(c) {
    if (c.mode === 'traffic' || c.mode === 'police') {
      const side = { x: c.x + Math.cos(c.heading) * (c.def.wid / 2 + 0.8), z: c.z - Math.sin(c.heading) * (c.def.wid / 2 + 0.8) };
      const d = new Ped(scene, world.pedGraph, side.x, side.z); peds.push(d);
      d.flee(player.x, player.z); Bubbles.say(d, pick(['¡Mi coche!', '¡Ladrón!', '¡Socorro!', 'Mare meua!']), 3);
      const witnesses = police.some(p => dist2(p.x, p.z, c.x, c.z) < 120 * 120);
      if (c.mode === 'police') { crime(2, 'Robo de coche patrulla'); police.splice(police.indexOf(c), 1); }
      else if (witnesses || Math.random() < 0.35) crime(1, 'Robo de vehículo');
      c.speed *= 0.3;
    }
    c.mode = 'player'; c.setDriverVisible(false); player.inCar = c; player.person.root.visible = false;
    Sfx.door();
    if (c.type === 'taxi' && !mission) startTaxi();
    if (c.type === 'bus') toast('🚌 ¡Conduces un autobús de la EMT!');
  }
  function exitCar(force) {
    const c = player.inCar; if (!c) return;
    if (!force && Math.abs(c.speed) > 12) { toast('Frena un poco antes de bajar (S)'); return; }
    const off = c.def.wid / 2 + 0.9;
    const p = { x: c.x + Math.cos(c.heading) * off, z: c.z - Math.sin(c.heading) * off };
    resolveCircle(p, 0.45);
    player.x = p.x; player.z = p.z; player.y = 0; player.heading = c.heading;
    c.mode = 'parked'; player.inCar = null; player.person.root.visible = true;
    headlight.intensity = 0; Sfx.setEngine(false, 0); Sfx.door();
    if (mission && mission.type === 'taxi') failMission('Has abandonado el taxi.');
  }

  // ===== Misiones =====
  const STREETS = ['Carrer de Colón', 'Gran Via del Marqués del Túria', 'Carrer de Cuba', 'Avinguda del Port', 'Carrer de la Pau', 'Carrer de Sueca', 'Avinguda de Blasco Ibáñez',
    'Carrer de Cavallers', 'Carrer de Russafa', 'Carrer del Doctor Sumsi', 'Carrer de la Reina', 'Avinguda de Aragó', 'Carrer de Xàtiva', 'Carrer del Mar'];
  function streetName(e, x, z) {
    if (e && e.name >= 0) return D.n[e.name];
    let best = null, bd = 1e18;
    for (const o of world.pedGraph.edgesNear(x, z, 0, 120, o => o.name >= 0)) { const d = dist2(o.pts[0], o.pts[1], x, z); if (d < bd) { bd = d; best = o; } }
    return best ? D.n[best.name] : 'un carrer';
  }
  function randomDest(minD, from, car) {
    const g = car ? world.carGraph : world.pedGraph;
    for (let t = 0; t < 60; t++) {
      const e = g.randomEdgeNear(from.x, from.z, minD, minD + 650, e => e.len > 12); if (!e) continue;
      const f = new RouteFollower(g); f.sideSign = 1; const p = f.place(e, 1, rand(0.3, 0.7));
      let x = p.x, z = p.z;
      if (car) { const off = e.w / 2 + 1.5 - (e.side || 0); x = p.x - Math.cos(p.h) * off; z = p.z + Math.sin(p.h) * off; }
      if (buildingHeightAt(x, z) > 0) continue;
      const q = { x, z }; resolveCircle(q, 0.6);
      return { x: q.x, z: q.z, name: streetName(e, x, z) + ' (' + zoneName(x, z) + ')' };
    }
    return { x: POI.spawn.x, z: POI.spawn.z, name: 'Plaça de la Reina (Ciutat Vella)' };
  }
  function startDelivery() {
    const d = randomDest(150, player);
    const dist = Math.hypot(d.x - player.x, d.z - player.z);
    mission = { type: 'delivery', target: d, time: Math.round(dist / 6 + 35), reward: Math.round(40 + dist / 5), text: '🥘 Lleva la paella a <b>' + d.name + '</b>' };
    player.carrying = true; markers.dest.visible = true; markers.dest.position.set(d.x, 0, d.z);
    bigMsg('REPARTO DE PAELLA', '¡Que no se enfríe!', '#ffd23f', 2.5); Sfx.cash();
  }
  function startTaxi() {
    const d = randomDest(80, player, true);
    mission = { type: 'taxi', phase: 'pickup', target: d, text: '🚕 Recoge al cliente en <b>' + d.name + '</b>' };
    markers.dest.visible = true; markers.dest.position.set(d.x, 0, d.z);
    const c = new Ped(scene, world.pedGraph, d.x, d.z); c.state = 'idle'; c.timer = 9999; c.mode = 'wave'; peds.push(c); mission.client = c;
    toast('🚕 Modo taxi activado. Sal del taxi para cancelar.');
  }
  function completeMission() {
    Sfx.cash();
    if (mission.type === 'delivery') {
      const bonus = Math.round(mission.time * 1.5);
      bigMsg('¡BON PROFIT!', '+' + (mission.reward + bonus) + ' € (propina ' + bonus + ' €)', '#7dff8a', 3);
      addMoney(mission.reward + bonus); player.fun = Math.min(100, player.fun + 10);
      const cl = new Ped(scene, world.pedGraph, mission.target.x, mission.target.z); cl.state = 'idle'; cl.timer = 4; cl.mode = 'cheer'; peds.push(cl);
      Bubbles.say(cl, pick(['¡Qué buena pinta!', '¡Por fin! ¡Tengo hambre!', 'Moltes gràcies!', '¡Con garrofó, como debe ser!']), 4);
    } else if (mission.type === 'taxi') {
      bigMsg('¡CARRERA COMPLETADA!', '+' + mission.reward + ' €', '#7dff8a', 2.5); addMoney(mission.reward);
      const cl = mission.client; cl.x = player.inCar.x + Math.cos(player.inCar.heading) * 2.5; cl.z = player.inCar.z - Math.sin(player.inCar.heading) * 2.5;
      cl.p.root.visible = true; cl.state = 'walk'; cl.mode = null; cl.relocate(); Bubbles.say(cl, pick(['¡Gracias, xe!', 'Adéu!', '¡Qué rápido!']), 3);
    }
    endMission();
  }
  function failMission(why) {
    if (!mission) return;
    if (why) { bigMsg('MISIÓN FALLIDA', why, '#ff5c5c', 3); Sfx.fail(); }
    if (mission.client) { mission.client.p.root.visible = true; mission.client.state = 'walk'; mission.client.mode = null; mission.client.relocate(); }
    endMission();
  }
  function endMission() { mission = null; player.carrying = false; markers.dest.visible = false; }
  function updateMission(dt) {
    if (!mission) return;
    const p = player.inCar || player, t = mission.target;
    if (mission.time !== undefined) { mission.time -= dt; if (mission.time <= 0) { failMission(mission.type === 'delivery' ? 'La paella se ha enfriado… 🥶' : 'El cliente se ha cansado de esperar.'); return; } }
    const d = Math.hypot(p.x - t.x, p.z - t.z);
    if (mission.type === 'delivery') {
      if (d < 4.5) completeMission();
    } else if (mission.type === 'taxi') {
      const car = player.inCar; if (!car) return;
      if (d < 8 && Math.abs(car.speed) < 3) {
        if (mission.phase === 'pickup') {
          mission.client.p.root.visible = false; mission.client.state = 'idle'; mission.client.x = -9999;
          const dest = randomDest(250, p, true), dist = Math.hypot(dest.x - p.x, dest.z - p.z);
          mission.phase = 'drop'; mission.target = dest; mission.time = Math.round(dist / 8 + 30); mission.reward = Math.round(30 + dist / 6);
          mission.text = '🚕 Lleva al cliente a <b>' + dest.name + '</b>'; markers.dest.position.set(dest.x, 0, dest.z);
          Sfx.door(); Bubbles.say(car, pick(['¡A ' + dest.name.split(' (')[0] + ', por favor!', 'Tengo prisa, ¡vamos!', 'Bon dia! ¿Me lleva?']), 3);
        } else completeMission();
      }
    }
  }

  // ===== Interacciones (tecla E) =====
  function isNight() { const h = gameTime % 24; return h >= 20 || h < 6; }
  function currentInteraction() {
    if (player.inCar) return { label: 'Bajar del coche', act: () => exitCar() };
    const near = (o, r) => dist2(player.x, player.z, o.x, o.z) < r * r;
    if (near(POI.paellaEat, 3)) return { label: 'Comer paella (12 €)', act: () => buy(12, () => { player.hunger = Math.min(100, player.hunger + 60); player.fun = Math.min(100, player.fun + 10); }, '¡Bon profit! 🥘') };
    for (const h of POI.horchata) if (near(h, 3)) return { label: 'Tomar orxata con fartons (4 €)', act: () => buy(4, () => { player.energy = Math.min(100, player.energy + 50); player.hunger = Math.min(100, player.hunger + 10); }, '¡Qué fresquita! 🥤') };
    if (near(POI.chiringuito, 3)) return { label: 'Granizado de limón (3 €)', act: () => buy(3, () => { player.energy = Math.min(100, player.energy + 25); player.fun = Math.min(100, player.fun + 15); }, '¡Qué frescor! 🍋') };
    if (near({ x: POI.falla.x, z: POI.falla.z + 8 }, 3.2) && !S.fallaBurned) {
      if (isNight()) return { label: '🔥 ¡Hacer la cremà de la falla!', act: burnFalla };
      return { label: 'La cremà sólo se hace de noche (20:00 - 6:00)', act: () => { } };
    }
    const c = nearestCar(4.2);
    if (c) return { label: c.mode === 'traffic' ? 'Robar el coche 😈' : c.mode === 'police' ? 'Robar el coche patrulla 🚓' : 'Subir al ' + ({ compact: 'utilitario', sedan: 'coche', van: 'furgoneta', taxi: 'taxi', bus: 'autobús', sport: 'deportivo', police: 'coche patrulla' })[c.type], act: () => enterCar(c) };
    return null;
  }
  function buy(cost, fn, msg) {
    if (S.money < cost) { toast('No tienes dinero suficiente 😢', '#ff6b6b'); return; }
    addMoney(-cost); fn(); Sfx.slurp(); Bubbles.say(playerProxy, msg, 2.5, 'me');
  }
  const playerProxy = { get pos() { const p = player.inCar || player; return { x: p.x, y: (player.inCar ? player.inCar.def.h + 1.5 : player.y + 2.3), z: p.z }; } };
  function greet() {
    if (player.inCar) return;
    let best = null, bd = 25;
    for (const p of peds) { if (p.state === 'ko' || p.state === 'fly' || p.state === 'flee') continue; const d = dist2(p.x, p.z, player.x, player.z); if (d < bd) { bd = d; best = p; } }
    player.waveT = 1.2;
    const myLine = pick(['¡Hola!', 'Bon dia!', '¿Qué tal?', '¡Ey!']);
    Bubbles.say(playerProxy, myLine, 1.8, 'me'); Sfx.talk(1.1);
    if (best) {
      best.state = 'social'; best.timer = 3; best.mode = Math.random() < 0.5 ? 'wave' : 'talk';
      const friendly = player.fun > 20 || Math.random() < 0.5;
      setTimeout(() => {
        if (friendly) { Bubbles.say(best, pick(PHRASES), 2.8); Sfx.talk(rand(0.8, 1.3)); player.fun = Math.min(100, player.fun + 8); if (Math.random() < 0.25) Bubbles.say(playerProxy, '❤️ ¡Nuevo amigo!', 2, 'heart'); }
        else { Bubbles.say(best, pick(['Hmpf.', 'Ahora no, xe.', 'Tengo prisa…']), 2.5); player.fun = Math.max(0, player.fun - 3); }
      }, 600);
    }
  }
  function burnFalla() {
    S.fallaBurn = 22; S.fallaBurned = true; Sfx.boom(0.8);
    bigMsg('¡LA CREMÀ!', 'Visca València! 🔥', '#ff9f1a', 4);
    addMoney(150, 'Premio de la comisión fallera'); player.fun = 100;
    for (const p of peds) if (dist2(p.x, p.z, POI.falla.x, POI.falla.z) < 3600) { p.state = 'social'; p.timer = 8; p.mode = 'cheer'; }
  }

  // ===== Eventos de la ciudad: mascletà y fuegos =====
  let lastHour = 11;
  function cityEvents(dt) {
    const h = gameTime % 24;
    if (lastHour < 13.5 && h >= 13.5 && h < 14) toast('💥 ¡A las 14:00 hay mascletà en la Plaça de l\'Ajuntament!', '#ffd23f');
    if (lastHour < 14 && h >= 14 && h < 15) { S.mascleta = 16; toast('💥💥 ¡Comienza la mascletà!', '#ff4d4d'); }
    if (lastHour > h && h < 1) { S.nitFoc = 35; toast('🎆 ¡Fuegos artificiales sobre el Túria!', '#b388ff'); }
    if (lastHour < 8 && h >= 8 && S.fallaBurned && S.fallaBurn <= 0) { S.fallaBurned = false; world.falla.visible = true; world.falla.scale.setScalar(world.fallaScale); toast('🎭 ¡Han plantado una falla nueva!'); }
    lastHour = h;
    const p = player.inCar || player;
    if (S.mascleta > 0) {
      S.mascleta -= dt;
      const intensity = 1 - S.mascleta / 16; // crescendo
      S.mtimer = (S.mtimer || 0) - dt;
      if (S.mtimer <= 0) {
        S.mtimer = lerp(0.35, 0.05, intensity);
        const a = rand(0, TAU), x = POI.plaza.x + Math.cos(a) * rand(12, 30), z = POI.plaza.z + Math.sin(a) * rand(12, 30);
        for (let k = 0; k < 12; k++) fx.spawn(x, 1, z, rand(-5, 5), rand(2, 9), rand(-5, 5), pick(['#ffffff', '#ffe08a', '#ff9f1a']), 0.35, 8);
        smoke.spawn(x, 1.5, z, rand(-1, 1), rand(1, 3), rand(-1, 1), '#cfcfcf', rand(3, 6), -0.3);
        const d = Math.hypot(p.x - x, p.z - z);
        if (d < 300) { Sfx.noise(0.25, clamp(1.2 - d / 250, 0.05, 0.9), 1400); cam.shake = Math.max(cam.shake, clamp(0.6 - d / 200, 0, 0.6) * (0.4 + intensity)); }
        if (d < 80) player.fun = Math.min(100, player.fun + 0.6);
      }
      if (S.mascleta <= 0 && Math.hypot(p.x - POI.plaza.x, p.z - POI.plaza.z) < 120) { Sfx.boom(1); explosion(POI.plaza.x, 2, POI.plaza.z + 20, 1.5); toast('👏 ¡Qué mascletà más buena!'); }
    }
    if (S.nitFoc > 0) {
      S.nitFoc -= dt; S.ftimer = (S.ftimer || 0) - dt;
      if (S.ftimer <= 0) { S.ftimer = rand(0.25, 0.8); { const a = pick(TURIA_PTS); firework(a.x + rand(-60, 60), rand(80, 130), a.z + rand(-60, 60)); } }
    }
    if (S.fallaBurn > 0) {
      S.fallaBurn -= dt; const f = world.falla, fp = POI.falla;
      const k = clamp(S.fallaBurn / 22, 0, 1);
      f.scale.setScalar(Math.max(0.01, k) * world.fallaScale); f.position.y = 0.1;
      for (let n = 0; n < 14; n++) fx.spawn(fp.x + rand(-4, 4) * k, rand(0.5, 14 * k + 1), fp.z + rand(-4, 4) * k, rand(-1, 1), rand(4, 10), rand(-1, 1), pick(['#ff4a1a', '#ff8c1a', '#ffd23f']), rand(0.5, 1.2), -2);
      if (Math.random() < 0.5) smoke.spawn(fp.x + rand(-3, 3), 14 * k + 3, fp.z + rand(-3, 3), rand(-1, 1), rand(3, 6), rand(-1, 1), '#3d3d3d', rand(3, 5), -0.3);
      if (Math.random() < dt * 2) firework(fp.x + rand(-20, 20), rand(40, 60), fp.z + rand(-20, 20));
      if (S.fallaBurn <= 0) f.visible = false;
    }
  }

  // ===== Ciclo día / noche =====
  const cNight = new THREE.Color('#0b1030'), cDay = new THREE.Color('#87c8f0'), cSet = new THREE.Color('#f6a26b'), tmpC = new THREE.Color();
  // Sol en su posición real (día de hoy en València a la hora del juego), luz y niebla como el Gemelo Digital
  const _skyTop = new THREE.Color(), _fog = new THREE.Color(), _dir = new THREE.Vector3(), _today = new Date();
  function updateSky() {
    const t = gameTime % 24, { altitude, azimuth } = sunPosition(madridLocalToDate(_today, t), 39.4744, -0.3758);
    const alt = altitude * Math.PI / 180, az = azimuth * Math.PI / 180;
    _dir.set(Math.sin(az) * Math.cos(alt), Math.sin(alt), -Math.cos(az) * Math.cos(alt));
    const day = smoothstep(-6, 10, altitude), golden = day > 0 ? 1 - smoothstep(0, 18, altitude) : 0, night = 1 - day;
    const l = altitude > -3 ? _dir.clone() : new THREE.Vector3(-_dir.x, Math.max(0.4, -_dir.y), -_dir.z);
    l.y = Math.max(l.y, 0.09); l.normalize();
    const p = camTarget.lengthSq() ? camTarget : (player.inCar || player);
    sun.position.set(p.x + l.x * 400, l.y * 400, p.z + l.z * 400); sun.target.position.set(p.x, 0, p.z);
    if (altitude > -3) { sun.intensity = 0.1 + 2.3 * day; sun.color.setRGB(1, 0.93 - 0.25 * golden, 0.85 - 0.45 * golden); }
    else { sun.intensity = 0.22; sun.color.set('#9db4ff'); }
    if (TOON.on) { // cielo de dibujo animado: azul intenso, horizonte claro y atardeceres rosados
      if (altitude > -3) sun.intensity = 0.5 + 2.0 * day;
      hemi.intensity = 0.35 + 0.9 * day;
      _fog.setRGB(0.78 * day + 0.06, 0.9 * day + 0.07, 1.0 * day + 0.16);
      if (golden > 0.5 && day > 0) _fog.lerp(new THREE.Color(1.0, 0.7, 0.62), (golden - 0.5) * 1.4);
      _skyTop.setRGB(0.12 * day + 0.03, 0.45 * day + 0.04, 0.98 * day + 0.16);
      scene.fog.color.copy(_fog); scene.background.copy(_fog);
      const su = GFX.sky.material.uniforms; su.uTop.value.copy(_skyTop); su.uHorizon.value.copy(_fog); su.uSunDir.value.copy(_dir);
      su.uSunVis.value = smoothstep(-2, 2, altitude); su.uSunCol.value.setRGB(1, 0.95 - 0.3 * golden, 0.8 - 0.4 * golden);
      scene.environment = null;
      if (TOON.post) TOON.post.outline.uniforms.uNight.value = night;
    } else {
    hemi.intensity = 0.1 + 0.3 * day;
    _fog.setRGB(0.62 * day + 0.04, 0.70 * day + 0.06, 0.80 * day + 0.10);
    if (golden > 0.6 && day > 0) _fog.lerp(new THREE.Color(0.95, 0.72, 0.52), (golden - 0.6) * 1.5);
    scene.fog.color.copy(_fog); scene.background.copy(_fog);
    _skyTop.setRGB(0.30 * day + 0.02, 0.50 * day + 0.04, 0.85 * day + 0.10);
    updateSkyEnv(scene, _dir, night);
    }
    GFX.sky.position.copy(camera.position);
    // luces: faros y pilotos más intensos de noche, semáforos alternando
    const cm = carSharedMats(); cm.head.emissiveIntensity = 0.4 + night * 6; cm.tail.emissiveIntensity = 0.5 + night * 3;
    const phase = Math.floor(performance.now() / 9000) % 2; MAT.tlA.emissiveIntensity = phase ? 3 : 0.08; MAT.tlB.emissiveIntensity = phase ? 0.08 : 3;
    if (GFX.post) { GFX.post.bloom.strength = 0.18 + night * 0.6; GFX.post.bloom.threshold = lerp(1.6, 0.85, night); }
    REAL.night.value = night;
    for (const m of MAT.facades) m.emissiveIntensity = night * 0.85;
    MAT.lampHead.emissiveIntensity = night * 3;
    world.stars.material.opacity = night; world.stars.position.copy(camera.position);
    renderer.toneMappingExposure = 0.82 + night * 0.35;
  }
  // Modo realista (ortofoto + fachadas del gemelo) o modo estilizado (dibujos)
  function setRealistic(on, quiet) {
    realistic = on; REAL.orthoOn.value = on ? 1 : 0;
    for (const m of world.dashMeshes || []) m.visible = !on;
    for (const m of world.wallMeshes) {
      if (!on && !m.geometry.attributes.uv) { const f = m.geometry.attributes.facade.array, uv = new Float32Array(f.length); for (let i = 0; i < f.length; i += 2) { const plain = f[i + 1] < -50; uv[i] = plain ? 0.005 : f[i] / 16; uv[i + 1] = plain ? 0.005 : f[i + 1] / 16; } m.geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); }
      m.material = on ? MAT.facade : MAT.facadeStyl;
    }
    if (!quiet) toast(on ? '🛰️ Modo realista (ortofoto PNOA del IGN, como el gemelo digital)' : '🎨 Modo dibujos');
  }

  // ===== Actualización del jugador a pie =====
  function updatePlayerOnFoot(dt) {
    const inp = getInput();
    if (player.ko > 0) {
      player.ko -= dt; if (player.ko <= 0) { player.person.body.rotation.set(0, 0, 0); player.person.body.position.y = 0; }
      player.person.root.position.set(player.x, player.y, player.z); return;
    }
    const fwX = -Math.sin(cam.yaw), fwZ = -Math.cos(cam.yaw), rx = -fwZ, rz = fwX;
    let mx = fwX * inp.f + rx * inp.r, mz = fwZ * inp.f + rz * inp.r; const len = Math.hypot(mx, mz);
    if (len > 1) { mx /= len; mz /= len; }
    const canRun = player.energy > 3;
    let sp = len > 0.05 ? (inp.run && canRun ? 7.5 : 3.3) * Math.min(1, len) : 0;
    if (player.carrying) sp *= 0.85; if (player.energy < 3) sp *= 0.7;
    player.x += mx * sp * dt; player.z += mz * sp * dt;
    if (len > 0.05) player.heading = lerpAngle(player.heading, Math.atan2(mx, mz), dt * 12);
    resolveCircle(player, 0.45);
    // empujar contra coches
    for (const c of cars) {
      if (dist2(c.x, c.z, player.x, player.z) > 64) continue;
      for (const s of c.circles()) {
        const dx = player.x - s.x, dz = player.z - s.z, d = Math.hypot(dx, dz), m = s.r + 0.45;
        if (d < m && d > 0.001) {
          if (Math.abs(c.speed) > 6 && c.mode !== 'parked' && player.hurtCd <= 0) { // atropellado
            player.health -= Math.abs(c.speed) * 1.5; player.ko = 2.5; player.hurtCd = 3; player.vy = 6;
            player.person.body.rotation.set(-Math.PI / 2, 0, 0); player.person.body.position.y = 0.25;
            Sfx.thud(0.6); Bubbles.say(playerProxy, '¡Ay!', 1.5, 'me'); c.speed *= 0.3;
          }
          player.x = s.x + dx / d * m; player.z = s.z + dz / d * m;
        }
      }
    }
    player.speedNow = sp;
    // salto y gravedad
    const g = 0.07;
    if (inp.jump && player.y <= g + 0.02) player.vy = 6.5;
    player.vy -= 20 * dt; player.y += player.vy * dt;
    if (player.y < g) { player.y = g; player.vy = 0; }
    // necesidades
    if (sp > 5) player.energy = Math.max(0, player.energy - dt * 0.9);
    player.person.root.position.set(player.x, player.y, player.z);
    player.person.root.rotation.y = player.heading;
    let mode = player.carrying ? 'carry' : null;
    if (player.waveT > 0) { player.waveT -= dt; mode = 'wave'; }
    if (S.fallaBurn > 0 && dist2(player.x, player.z, POI.falla.x, POI.falla.z) < 900 && sp < 0.1) mode = 'cheer';
    animatePerson(player.person, dt, sp, mode);
    // paella en las manos
    if (!player.panMesh) {
      const pan = mergeColored([P(new THREE.CylinderGeometry(0.35, 0.32, 0.06, 16), '#333333', M()), P(new THREE.CylinderGeometry(0.31, 0.31, 0.05, 16), '#f2b632', M(0, 0.03, 0)),
      P(new THREE.SphereGeometry(0.05, 5, 4), '#e74c3c', M(0.1, 0.06, 0.05)), P(new THREE.SphereGeometry(0.05, 5, 4), '#2ecc71', M(-0.1, 0.06, -0.08)), P(new THREE.SphereGeometry(0.05, 5, 4), '#e74c3c', M(-0.05, 0.06, 0.15))]);
      player.panMesh = new THREE.Mesh(pan, MAT.vc);
    }
    if (player.carrying && player.panMesh.parent !== player.person.body) { player.person.body.add(player.panMesh); player.panMesh.position.set(0, TOON.on ? 0.78 : 1.08, TOON.on ? 0.3 : 0.42); }
    if (!player.carrying && player.panMesh.parent) player.panMesh.parent.remove(player.panMesh);
  }

  // ===== Conducción del jugador =====
  function updatePlayerCar(c, dt) {
    const inp = getInput(), d = c.def;
    const hand = keys.Space;
    if (inp.f > 0) c.speed += (c.speed < -0.5 ? d.acc * 2.5 : d.acc) * inp.f * dt;
    else if (inp.f < 0) c.speed += (c.speed > 0.5 ? -d.acc * 2.5 : -d.acc * 0.6) * -inp.f * dt;
    else c.speed *= 1 - 0.55 * dt;
    if (hand) c.speed *= 1 - 2.2 * dt;
    if (c.hp < 30) c.speed = Math.min(c.speed, d.max * 0.5);
    c.speed = clamp(c.speed, -11, d.max);
    c.steer = lerp(c.steer, -inp.r, Math.min(1, dt * 7));
    const sp = c.speed, grip = 1 - Math.min(0.5, Math.abs(sp) / d.max * 0.5);
    c.heading += c.steer * dt * 2.0 * clamp(sp / 9, -1, 1) * grip * (hand ? 1.6 : 1);
    if (c.moveWithCollision(sp * dt)) {
      const impact = Math.abs(c.speed);
      if (impact > 7) { Sfx.thud(clamp(impact / 40, 0.15, 0.8)); c.hp -= impact * 0.7; cam.shake = Math.max(cam.shake, impact / 60); }
      c.speed *= -0.25;
    }
    if (Math.abs(sp) > 25) player.fun = Math.min(100, player.fun + dt * 0.8);
    Sfx.setEngine(true, c.speed);
    // faro
    const night = isNight() || (gameTime % 24) > 19.3 || (gameTime % 24) < 6.7;
    headlight.intensity = night ? 3.5 : 0;
    headlight.position.set(c.x + c.fx * 2, 1.2, c.z + c.fz * 2); headlight.target.position.set(c.x + c.fx * 22, 0, c.z + c.fz * 22);
    if (pressed.KeyH) { Sfx.horn(); for (const p of peds) if (dist2(p.x, p.z, c.x, c.z) < 300 && p.state === 'walk') { p.state = 'social'; p.timer = 1.2; p.mode = 'talk'; if (Math.random() < 0.3) Bubbles.say(p, pick(['¡Qué susto!', '¡Tranquilo, xe!', '¡Pesado!']), 2); } }
  }

  // ===== Colisiones entre coches y atropellos =====
  function carCollisions(dt) {
    for (let a = 0; a < cars.length; a++) {
      const A = cars[a]; if (A.dead) continue;
      for (let b = a + 1; b < cars.length; b++) {
        const B = cars[b]; if (B.dead) continue;
        const lim = (A.def.len + B.def.len) / 2 + 0.5; if (dist2(A.x, A.z, B.x, B.z) > lim * lim) continue;
        // los coches de tráfico se esquivan entre ellos (no chocan)
        if (A.mode === 'traffic' && B.mode === 'traffic') continue;
        for (const ca of A.circles()) for (const cb of B.circles()) {
          const dx = cb.x - ca.x, dz = cb.z - ca.z, dd = Math.hypot(dx, dz), m = ca.r + cb.r;
          if (dd >= m || dd < 1e-4) continue;
          const nx = dx / dd, nz = dz / dd, push = (m - dd);
          const wa = A.mode === 'parked' && B.mode !== 'parked' ? 0.3 : 0.5;
          A.x -= nx * push * wa; A.z -= nz * push * wa; B.x += nx * push * (1 - wa); B.z += nz * push * (1 - wa);
          const rel = (A.fx * A.speed - B.fx * B.speed) * nx + (A.fz * A.speed - B.fz * B.speed) * nz;
          if (rel > 4) {
            const isPlayer = A.mode === 'player' || B.mode === 'player';
            if (isPlayer) { Sfx.thud(clamp(rel / 35, 0.15, 0.8)); cam.shake = Math.max(cam.shake, rel / 60); }
            A.hp -= rel * 0.5; B.hp -= rel * 0.5;
            const other = A.mode === 'player' ? B : B.mode === 'player' ? A : null;
            if (other && other.mode === 'police' && S.wanted === 0) crime(1, 'Embestir a la policía');
            if (other && other.mode === 'police' && S.wanted > 0) crime(1, 'Embestir a la policía');
            if (other && other.mode === 'traffic') { other.waitT = 2.5; if (Math.random() < 0.5) Bubbles.say(other, pick(['¡Animal!', '¡Mi coche!', '¡Pero qué haces!', '¡Burro!']), 2); }
            A.speed *= 0.4; B.speed *= 0.4;
          }
        }
      }
    }
    // atropellos
    for (const c of cars) {
      if (Math.abs(c.speed) < 5 || c.mode === 'traffic') continue;
      for (const p of peds) {
        if (dist2(c.x, c.z, p.x, p.z) > 36) continue;
        for (const s of c.circles()) {
          if (dist2(s.x, s.z, p.x, p.z) < (s.r + 0.4) ** 2) {
            if (p.knock(c.fx * c.speed * 0.7 + rand(-2, 2), c.fz * c.speed * 0.7 + rand(-2, 2), Math.abs(c.speed))) {
              Sfx.thud(0.5); Bubbles.say(p, pick(['¡Ay!', '¡Uaaah!', '¡Mare!']), 1.5);
              if (c.mode === 'player') crime(1, 'Atropello');
              for (const q of peds) if (q !== p && dist2(q.x, q.z, p.x, p.z) < 400) q.flee(c.x, c.z);
            }
            break;
          }
        }
      }
    }
  }

  // ===== Coches: daños, humo y explosión =====
  function updateCarDamage(c, dt) {
    if (c.burnt) { c.burnT -= dt; if (Math.random() < 0.3) smoke.spawn(c.x, c.y + 1.5, c.z, rand(-0.5, 0.5), rand(2, 4), rand(-0.5, 0.5), '#333', 2.5, -0.3); return; }
    if (c.hp < 40 && Math.random() < (c.hp < 20 ? 0.7 : 0.3)) smoke.spawn(c.x + c.fx * c.def.len * 0.4, c.y + 1.2, c.z + c.fz * c.def.len * 0.4, rand(-0.5, 0.5), rand(2, 4), rand(-0.5, 0.5), c.hp < 20 ? '#444' : '#aaa', 1.6, -0.3);
    if (c.hp < 18 && Math.random() < 0.4) fx.spawn(c.x + c.fx * c.def.len * 0.4, c.y + 1.2, c.z + c.fz * c.def.len * 0.4, rand(-0.5, 0.5), rand(2, 4), rand(-0.5, 0.5), '#ff7a1a', 0.5, -1);
    if (c.hp <= 0) {
      c.burnt = true; c.burnT = 25; c.speed = 0; explosion(c.x, c.y + 1, c.z); Sfx.boom();
      c.body.material = new THREE.MeshLambertMaterial({ color: '#2a2a2a' }); c.setDriverVisible(false);
      if (c.mode === 'police') police.splice(police.indexOf(c), 1);
      if (c === player.inCar) { exitCar(true); player.health -= 35; toast('💥 ¡Tu coche ha explotado!', '#ff4d4d'); }
      const d = Math.hypot(c.x - player.x, c.z - player.z); if (d < 8 && !player.inCar) player.health -= 30 * (1 - d / 8);
      for (const p of peds) if (dist2(p.x, p.z, c.x, c.z) < 900) p.flee(c.x, c.z);
      cam.shake = Math.max(cam.shake, clamp(1 - d / 60, 0, 1));
      c.mode = 'burnt';
    }
  }

  // ===== IA de tráfico =====
  function updateTraffic(dt) {
    const pc = player.inCar;
    for (const c of cars) {
      if (c.dead) continue;
      if (c.mode === 'traffic') {
        // ¿hay algo delante?
        const fx_ = c.fx, fz_ = c.fz, rx = -fz_, rz = fx_;
        let bf = 1, byPlayer = false;
        const look = (x, z, w) => {
          const dx = x - c.x, dz = z - c.z; const f = dx * fx_ + dz * fz_; if (f <= 0 || f > 12 + c.def.len / 2) return;
          const l = Math.abs(dx * rx + dz * rz); if (l > w) return;
          const v = clamp((f - c.def.len / 2 - 2.5) / 8, 0, 1); if (v < bf) { bf = v; return true; }
        };
        for (const o of cars) if (o !== c && !o.dead && dist2(o.x, o.z, c.x, c.z) < 400) { if (look(o.x, o.z, 2.3) && o === pc) byPlayer = true; }
        for (const p of peds) if (p.state !== 'ko' && dist2(p.x, p.z, c.x, c.z) < 300) look(p.x, p.z, 1.8);
        if (!pc && look(player.x, player.z, 1.9)) byPlayer = true;
        if (c.waitT > 0) { c.waitT -= dt; bf = 0; }
        c.blockFactor = bf; c.driveAI(dt, c.cruise);
        if (bf < 0.05 && byPlayer) {
          c.honkT += dt;
          if (c.honkT > 2) { c.honkT = -3; if (dist2(c.x, c.z, player.x, player.z) < 2500) Sfx.horn(); Bubbles.say(c, pick(['¡Muévete!', '¡Xe, que tengo prisa!', '¡Venga ya!', 'Piiiii!']), 2); }
        } else c.honkT = Math.max(0, c.honkT - dt);
      } else if (c.mode === 'parked' || c.mode === 'burnt') {
        if (Math.abs(c.speed) > 0.05) { c.speed *= 1 - 2 * dt; c.x += c.fx * c.speed * dt; c.z += c.fz * c.speed * dt; if (c.collideWorld()) c.speed *= -0.3; }
      } else if (c.mode === 'player') updatePlayerCar(c, dt);
      updateCarDamage(c, dt);
      c.sync();
    }
    // limpiar coches quemados
    for (let k = cars.length - 1; k >= 0; k--) {
      const c = cars[k];
      if (c.burnt && c.burnT <= 0 && c !== player.inCar) { c.remove(scene); cars.splice(k, 1); }
    }
    // mantener el tráfico
    // el mundo es grande: los coches lejanos reaparecen cerca del jugador
    const pp = player.inCar || player;
    for (let k = cars.length - 1; k >= 0; k--) {
      const c = cars[k]; if (c === player.inCar || c.mode === 'police' || c.mode === 'player') continue;
      const d2 = dist2(c.x, c.z, pp.x, pp.z);
      if ((c.mode === 'traffic' && d2 > 560 * 560) || (c.mode === 'parked' && d2 > 420 * 420) || (c.burnt && d2 > 300 * 300)) { c.remove(scene); cars.splice(k, 1); }
    }
    const traffic = cars.filter(c => c.mode === 'traffic').length, parked = cars.filter(c => c.mode === 'parked').length;
    if (traffic < 45 && Math.random() < dt * 4) spawnTraffic(1, 260, 520);
    if (parked < 35 && Math.random() < dt * 3) spawnParked(1, 200, 400);
    if (cars.length > 85) {
      const p = player.inCar || player; let far = null, fd = 0;
      for (const c of cars) if (c.mode === 'parked' && c !== player.inCar) { const d = dist2(c.x, c.z, p.x, p.z); if (d > fd) { fd = d; far = c; } }
      if (far && fd > 150 * 150) { far.remove(scene); cars.splice(cars.indexOf(far), 1); }
    }
  }

  // ===== Cámara =====
  const camTarget = new THREE.Vector3();
  function updateCamera(dt) {
    const c = player.inCar;
    if (cam.fp) { // primera persona
      let ex, ey, ez, yaw = cam.yaw, pitch = cam.pitch - 0.25;
      if (c) {
        const sx = Math.cos(c.heading) * 0.42, sz = -Math.sin(c.heading) * 0.42;
        ex = c.x + sx - c.fx * 0.2; ey = c.y + (c.type === 'bus' ? 2.6 : c.type === 'van' ? 2.0 : 1.25); ez = c.z + sz - c.fz * 0.2;
        if (performance.now() - cam.lastMouse > 1200) { cam.yaw = lerpAngle(cam.yaw, c.heading + Math.PI, dt * 4); cam.pitch = lerp(cam.pitch, 0.3, dt * 2); }
      } else {
        const bob = player.speedNow > 0.5 ? Math.sin(performance.now() / (player.speedNow > 5 ? 90 : 150)) * 0.04 : 0;
        ex = player.x - Math.sin(yaw) * 0.15; ey = player.y + 1.62 + bob; ez = player.z - Math.cos(yaw) * 0.15;
      }
      camTarget.set(ex, ey, ez);
      camera.position.set(ex, ey, ez);
      camera.lookAt(ex - Math.sin(yaw) * Math.cos(pitch) * 10, ey - Math.sin(pitch) * 10, ez - Math.cos(yaw) * Math.cos(pitch) * 10);
      if (cam.shake > 0) { camera.position.x += rand(-0.3, 0.3) * cam.shake; cam.shake = Math.max(0, cam.shake - dt * 1.5); }
      return;
    }
    let tx, ty, tz, dist;
    if (c) {
      tx = c.x; ty = c.y + c.def.h + 0.8; tz = c.z; dist = (c.type === 'bus' ? 17 : TOON.on ? 12 : 10) * cam.zoom;
      if (performance.now() - cam.lastMouse > 1200 && Math.abs(c.speed) > 2) {
        cam.yaw = lerpAngle(cam.yaw, c.heading + (c.speed < -1 ? 0 : Math.PI), dt * 2.5);
        cam.pitch = lerp(cam.pitch, 0.26, dt * 1.5);
      }
      dist *= 1 + Math.min(0.3, Math.abs(c.speed) / 120);
    } else { tx = player.x; ty = player.y + (TOON.on ? 1.0 : 1.6); tz = player.z; dist = (TOON.on ? 9 : 6.5) * cam.zoom; }
    camTarget.lerp(new THREE.Vector3(tx, ty, tz), Math.min(1, dt * 12));
    if (camTarget.distanceTo(new THREE.Vector3(tx, ty, tz)) > 20) camTarget.set(tx, ty, tz);
    const cp = Math.cos(cam.pitch);
    let px = camTarget.x + Math.sin(cam.yaw) * cp * dist, py = camTarget.y + Math.sin(cam.pitch) * dist, pz = camTarget.z + Math.cos(cam.yaw) * cp * dist;
    // evitar atravesar edificios: acercar la cámara si choca
    for (let k = 1; k <= 8; k++) {
      const t = k / 8, sx = lerp(camTarget.x, px, t), sz = lerp(camTarget.z, pz, t), sy = lerp(camTarget.y, py, t);
      if (pointInBuilding(sx, sz, sy)) { const tt = Math.max(0.2, (k - 1) / 8); px = lerp(camTarget.x, px, tt); py = lerp(camTarget.y, py, tt); pz = lerp(camTarget.z, pz, tt); break; }
    }
    py = Math.max(py, 0.5);
    if (cam.shake > 0) { px += rand(-1, 1) * cam.shake; py += rand(-1, 1) * cam.shake; pz += rand(-1, 1) * cam.shake; cam.shake = Math.max(0, cam.shake - dt * 1.5); }
    camera.position.set(px, py, pz);
    camera.lookAt(camTarget);
  }

  // ===== Bucle =====
  let last = performance.now(), saveT = 0, lowNeedT = 0, beachT = 0, onBeach = false;
  const TURIA_PTS = [ll(39.4790, -0.3830), ll(39.4775, -0.3700), ll(39.4730, -0.3640), ll(39.4660, -0.3610), ll(39.4600, -0.3580)];
  let orthoCheckT = performance.now();
  function orthoCheck() { // sin conexión con el IGN: pasar al modo dibujos
    if (!realistic || orthoCheckT === 0 || performance.now() - orthoCheckT < 12000) return;
    orthoCheckT = 0; const ok = REAL.mosaics.reduce((a, m) => a + m.ok, 0), fail = REAL.mosaics.reduce((a, m) => a + m.fail, 0);
    if (ok === 0 && fail > 0) { setRealistic(false, true); toast('Sin conexión con la ortofoto del IGN: modo dibujos (pulsa O para reintentar)'); }
  }
  function updateChunks() {
    const cp = camera.position, R = 1900;
    for (const g of world.chunks) { let sph; if (g.isInstancedMesh) sph = g.boundingSphere; else { const m = g.children[0]; if (!m) continue; sph = m.geometry.boundingSphere; } if (sph) g.visible = cp.distanceTo(sph.center) - sph.radius < R; }
  }
  function loop() {
    const now = performance.now(); let dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (pressed.KeyP || pressed.Escape) { if (started && (pressed.KeyP || !paused)) { paused = !paused; $('pause').classList.toggle('hidden', !paused); if (paused && document.exitPointerLock) document.exitPointerLock(); } }
    if (pressed.KeyM) toast(Sfx.toggleMute() ? '🔇 Sonido desactivado' : '🔊 Sonido activado');
    if (started && pressed.KeyV) { cam.fp = !cam.fp; cam.pitch = cam.fp ? 0.25 : 0.32; toast(cam.fp ? '👁️ Primera persona' : '🎥 Tercera persona'); }
    if (started && pressed.KeyO) setRealistic(!realistic);
    if (started && pressed.KeyQ) { const order = ['alta', 'media', 'baja']; setQuality(order[(order.indexOf(GFX.quality) + 1) % 3], renderer); toast('⚙️ Calidad gráfica: ' + GFX.quality); }
    if (started && pressed.KeyU) { $('hud').classList.toggle('cinema'); }
    if (!started) { // vista de "crea tu personaje"
      const t = now / 1000;
      player.person.root.position.set(player.x, 0.3, player.z); player.person.root.rotation.y = Math.sin(t * 0.5) * 0.5;
      animatePerson(player.person, dt, 0, Math.floor(t / 4) % 3 === 1 ? 'wave' : null);
      if (TOON.on) { camera.position.set(player.x - 1.0, 1.5, player.z + 3.4); camera.lookAt(player.x - 1.0, 0.85, player.z); } else { camera.position.set(player.x - 1.5, 1.9, player.z + 4.8); camera.lookAt(player.x - 1.5, 1.25, player.z); }
      updateSky(); updateWorldAnim(dt);
      for (const p of peds) p.update(dt, null);
      fx.update(dt); smoke.update(dt);
      renderFrame(renderer, scene, camera, now / 1000); clearPressed(); return;
    }
    if (paused) { renderFrame(renderer, scene, camera, now / 1000); clearPressed(); return; }

    gameTime += dt / HOUR_SECONDS;
    S.crimeCd -= dt; player.hurtCd -= dt;

    // acciones
    const inter = currentInteraction();
    if (pressed.KeyE || pressed.KeyF) { if (inter) inter.act(); }
    if (pressed.KeyG) greet();
    if (pressed.KeyH && !player.inCar) { Bubbles.say(playerProxy, pick(['¡Eeeeh!', '¡Xeee!', '¡Hola!']), 1.5, 'me'); Sfx.talk(1.2); }
    const pr = $('prompt');
    if (inter && !(player.inCar && Math.abs(player.inCar.speed) > 1)) { pr.classList.remove('hidden'); pr.innerHTML = '<b>E</b> ' + inter.label; } else pr.classList.add('hidden');

    if (player.inCar) {
      const c = player.inCar;
      player.x = c.x; player.z = c.z; player.y = c.y; player.speedNow = Math.abs(c.speed);
    } else updatePlayerOnFoot(dt);
    updateTraffic(dt);
    if (!player.inCar) Sfx.setEngine(false, 0);
    for (const p of peds) {
      let d2 = dist2(p.x, p.z, player.x, player.z);
      if (d2 > 300 * 300 && p.state !== 'idle' && p.x > -9000 && !(mission && mission.client === p)) { const e = world.pedGraph.randomEdgeNear(player.x, player.z, 140, 290); if (e) { p.placeOn(e); p.p.body.rotation.set(0, 0, 0); d2 = dist2(p.x, p.z, player.x, player.z); } }
      p.p.root.visible = p.x > -9000 && d2 < 240 * 240;
      p.update(dt, player);
    }
    carCollisions(dt);
    updatePolice(dt);
    updateMission(dt);
    cityEvents(dt);

    // marcador de trabajo
    if (!mission && dist2(player.x, player.z, POI.paellaJob.x, POI.paellaJob.z) < 9) startDelivery();
    markers.job.visible = !mission;
    markers.falla.visible = isNight() && !S.fallaBurned;

    // naranjas
    for (const o of oranges) {
      if (o.got) continue;
      o.g.rotation.y += dt * 2; o.g.position.y = 1.2 + Math.sin(now / 400 + o.i) * 0.2;
      if (dist2(o.x, o.z, player.x, player.z) < (player.inCar ? 9 : 2.6)) {
        o.got = true; o.g.visible = false; S.got.push(o.i); Sfx.coin();
        for (let k = 0; k < 20; k++) fx.spawn(o.x, o.g.position.y, o.z, rand(-4, 4), rand(1, 6), rand(-4, 4), '#ff9f1a', 0.8, 6);
        addMoney(10, 'Naranja ' + S.got.length + '/30 🍊');
        if (S.got.length === 30) { bigMsg('¡TODAS LAS NARANJAS!', '+500 €', '#ff9f1a', 4); addMoney(500); }
      }
    }

    // necesidades (estilo sim)
    player.hunger = Math.max(0, player.hunger - dt * 0.22);
    player.energy = Math.max(0, player.energy - dt * 0.12);
    player.fun = Math.max(0, player.fun - dt * 0.15);
    beachT -= dt;
    if (beachT <= 0) { beachT = 0.5; for (const m of REAL.mosaics) m.center(camTarget.x, camTarget.z); orthoCheck(); onBeach = !player.inCar && world.beachRings.some(r => pip(player.x, player.z, r)); Sfx.setSea(clamp(1 - distToCoast(world, player.x, player.z) / 150, 0, 1)); updateChunks(); }
    if (onBeach) player.fun = Math.min(100, player.fun + dt * 2.5);
    if (player.hunger <= 0) player.health -= dt * 1.2;
    else if (player.health < 100) player.health = Math.min(100, player.health + dt * 0.8);
    lowNeedT -= dt;
    if (lowNeedT <= 0) {
      lowNeedT = 20;
      if (player.hunger < 25) toast('🍽️ Tienes hambre… ¡Ve a comer una paella!', '#f5c542');
      else if (player.energy < 20) toast('⚡ Estás agotado/a. Tómate una orxata.', '#f5c542');
      else if (player.fun < 20) toast('🎉 Te aburres. Saluda a la gente (G) o ve a la playa.', '#f5c542');
    }
    if (player.health <= 0) wasted();

    // indicador sobre la cabeza
    const mood = (player.hunger + player.energy + player.fun) / 300;
    const ind = player.indicator; const base = player.inCar ? player.inCar.def.h + 1.4 : player.y + 2.1;
    ind.position.set(player.x, base + Math.sin(now / 300) * 0.08, player.z); ind.rotation.y += dt * 2;
    player.indMat.color.setHSL(mood * 0.085, 0.95, 0.5); player.indMat.emissive.setHSL(mood * 0.07, 1, 0.3);

    updateSky(); updateWorldAnim(dt);
    fx.update(dt); smoke.update(dt);
    updateCamera(dt);
    if (!player.inCar) player.person.root.visible = !cam.fp; player.indicator.visible = false;
    if (window.__dbgCam) { const d = window.__dbgCam; camera.position.set(d[0], d[1], d[2]); camera.lookAt(d[3], d[4], d[5]); updateChunks(); }
    Bubbles.update(dt, camera);
    updateHUD(dt); drawMinimap();
    if (S.bigT > 0) { S.bigT -= dt; if (S.bigT <= 0) $('bigmsg').style.opacity = 0; }
    saveT += dt; if (saveT > 10) { saveT = 0; save(); }
    if (MAT.gr && MAT.gr.water.normalMap) MAT.gr.water.normalMap.offset.set(now / 60000, now / 90000);
    renderFrame(renderer, scene, camera, now / 1000);
    clearPressed();
  }
  function clearPressed() { for (const k in pressed) delete pressed[k]; }

  function updateWorldAnim(dt) {
    const t = performance.now() / 1000;
    if (world.foam) world.foam.material.opacity = 0.35 + Math.sin(t * 1.3) * 0.2;
    for (const c of world.clouds) { c.position.x += dt * 3; if (c.position.x > 1000) c.position.x = -800; }
    if (world.paellaSign) world.paellaSign.rotation.y = Math.sin(t) * 0.2;
    if (world.clockHand) world.clockHand.rotation.z = -((gameTime % 12) / 12) * TAU;
    for (const k of ['job', 'eat', 'chir', 'falla', 'dest']) { const m = markers[k]; if (m) m.userData.arrow.position.y = (m.userData.arrow.position.y > 4 ? 5.2 : 3) + Math.sin(t * 3) * 0.3; }
    for (const m of markers.horchata || []) m.userData.arrow.position.y = 3 + Math.sin(t * 3) * 0.3;
  }

  window.addEventListener('load', () => setTimeout(() => {
    try { init(); } catch (e) { console.error(e); $('loading').textContent = 'Error al cargar: ' + e.message; }
  }, 50));
  window.__poi = POI; window.__real = REAL;
  window.__setCam = (y, p) => { cam.yaw = y; cam.pitch = p; cam.lastMouse = performance.now() + 1e6; };
  window.__game = { get player() { return player; }, get S() { return S; }, get cars() { return cars; }, get peds() { return peds; }, setTime: (h) => { gameTime = h; }, get camera() { return camera; }, get renderer() { return renderer; } };
})();
