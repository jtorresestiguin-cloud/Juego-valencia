'use strict';
// ---------- La ciudad: calles, edificios, monumentos, playa ----------
const CELL = 60, HALF_BLOCK = 23, INNER = 19, N = 6, LANE = 3.5;
const CITY_MIN = -N * CELL, CITY_MAX = N * CELL;   // -360 .. 360
const BEACH_X0 = 367, SEA_X = 445;
const BOUND_MIN = CITY_MIN - 6, BOUND_Z = CITY_MAX + 6;
const TURIA_J = -1;

const LANDMARKS = {
  '-2,0': 'serranos', '-1,0': 'catedral', '-2,1': 'mercado', '-1,2': 'ayuntamiento',
  '0,3': 'toros', '1,1': 'paelleria', '-3,0': 'horchateria', '5,1': 'horchateria2',
  '4,-1': 'arts1', '5,-1': 'arts2', '1,-1': 'gulliver',
};
function blockType(i, j) {
  const k = i + ',' + j;
  if (LANDMARKS[k]) return LANDMARKS[k];
  if (j === TURIA_J) return 'turia';
  return null;
}
function blockCenter(i) { return (i + 0.5) * CELL; }
function inCity(i, j) { return i >= -N && i < N && j >= -N && j < N; }

// ---------- Colisiones ----------
const colliders = [];
const colGrid = new Map();
function _insertCol(c) {
  colliders.push(c);
  const i0 = Math.floor(c.minX / CELL), i1 = Math.floor(c.maxX / CELL);
  const j0 = Math.floor(c.minZ / CELL), j1 = Math.floor(c.maxZ / CELL);
  for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
    const k = i + ',' + j; let a = colGrid.get(k); if (!a) { a = []; colGrid.set(k, a); } a.push(c);
  }
}
function addBoxCol(minX, maxX, minZ, maxZ) { _insertCol({ minX, maxX, minZ, maxZ }); }
function addCircleCol(x, z, r) { _insertCol({ circle: true, x, z, r, minX: x - r, maxX: x + r, minZ: z - r, maxZ: z + r }); }

// Empuja un círculo fuera de los obstáculos. Devuelve true si chocó.
function resolveCircle(p, r) {
  let hit = false;
  const ci = Math.floor(p.x / CELL), cj = Math.floor(p.z / CELL);
  for (let a = ci - 1; a <= ci + 1; a++) for (let b = cj - 1; b <= cj + 1; b++) {
    const arr = colGrid.get(a + ',' + b); if (!arr) continue;
    for (const c of arr) {
      if (p.x + r < c.minX || p.x - r > c.maxX || p.z + r < c.minZ || p.z - r > c.maxZ) continue;
      if (c.circle) {
        const dx = p.x - c.x, dz = p.z - c.z, d = Math.hypot(dx, dz), m = c.r + r;
        if (d < m) { const k = d > 1e-5 ? 1 / d : 0; p.x = c.x + (k ? dx * k : 1) * m; p.z = c.z + dz * k * m; hit = true; }
      } else {
        const cx = clamp(p.x, c.minX, c.maxX), cz = clamp(p.z, c.minZ, c.maxZ);
        const dx = p.x - cx, dz = p.z - cz, d2 = dx * dx + dz * dz;
        if (d2 < r * r) {
          if (d2 > 1e-8) { const d = Math.sqrt(d2); p.x = cx + dx / d * r; p.z = cz + dz / d * r; }
          else {
            const l = p.x - c.minX, rr = c.maxX - p.x, t = p.z - c.minZ, bt = c.maxZ - p.z, m = Math.min(l, rr, t, bt);
            if (m === l) p.x = c.minX - r; else if (m === rr) p.x = c.maxX + r; else if (m === t) p.z = c.minZ - r; else p.z = c.maxZ + r;
          }
          hit = true;
        }
      }
    }
  }
  if (p.x < BOUND_MIN) { p.x = BOUND_MIN; hit = true; }
  if (p.x > SEA_X + 4) { p.x = SEA_X + 4; hit = true; }
  if (p.z < -BOUND_Z) { p.z = -BOUND_Z; hit = true; }
  if (p.z > BOUND_Z) { p.z = BOUND_Z; hit = true; }
  return hit;
}
// ¿Está el punto dentro de un edificio grande? (para la cámara)
function pointInBuilding(x, z, pad = 0.3) {
  const arr = colGrid.get(Math.floor(x / CELL) + ',' + Math.floor(z / CELL)); if (!arr) return false;
  for (const c of arr) {
    if (c.circle) { if (c.r > 3 && dist2(x, z, c.x, c.z) < (c.r + pad) ** 2) return true; continue; }
    if (c.maxX - c.minX < 3 && c.maxZ - c.minZ < 3) continue;
    if (x > c.minX - pad && x < c.maxX + pad && z > c.minZ - pad && z < c.maxZ + pad) return true;
  }
  return false;
}
function groundY(x, z) {
  if (x > BEACH_X0 - 0.5) return x < SEA_X ? 0.15 : 0.15 - Math.min(1.2, (x - SEA_X) * 0.15);
  const i = Math.floor(x / CELL), j = Math.floor(z / CELL);
  const cx = blockCenter(i), cz = blockCenter(j);
  if (Math.abs(x - cx) < HALF_BLOCK && Math.abs(z - cz) < HALF_BLOCK) return 0.3;
  return 0;
}
function onRoad(x, z) {
  if (x > CITY_MAX + 7) return false;
  const i = Math.floor(x / CELL), j = Math.floor(z / CELL);
  return !(Math.abs(x - blockCenter(i)) < HALF_BLOCK && Math.abs(z - blockCenter(j)) < HALF_BLOCK);
}
function zoneName(x, z) {
  if (x > BEACH_X0) return 'Platja de la Malva-rosa';
  const j = Math.floor(z / CELL), i = Math.floor(x / CELL);
  if (j === TURIA_J) return i >= 4 ? 'Ciutat de les Arts' : 'Jardí del Túria';
  if (x > 200) return 'El Cabanyal';
  if (z < -60 && x < 0) return 'Campanar';
  if (z < -60) return 'Benimaclet';
  if (x < -60 && z > 120) return 'Extramurs';
  if (z > 120) return 'Russafa';
  if (x < 60 && z < 120) return 'Ciutat Vella';
  return "L'Eixample";
}

// ---------- Lotes de geometría (muchos edificios = pocas draw calls) ----------
const batches = new Map();
function getBatch(key, sideMat, topMat) {
  let b = batches.get(key);
  if (!b) { b = { sideMat, topMat: topMat || sideMat, s: { p: [], n: [], u: [], i: [] }, t: { p: [], n: [], u: [], i: [] } }; batches.set(key, b); }
  return b;
}
function _quad(buf, a, b, c, d, n, uw, vh, v0 = 0) {
  const base = buf.p.length / 3;
  buf.p.push(...a, ...b, ...c, ...d);
  for (let k = 0; k < 4; k++) buf.n.push(n[0], n[1], n[2]);
  buf.u.push(0, v0, uw, v0, uw, v0 + vh, 0, v0 + vh);
  buf.i.push(base, base + 1, base + 2, base, base + 2, base + 3);
}
function boxToBatch(b, x, z, w, d, y0, h, us = 1 / 16) {
  const x0 = x - w / 2, x1 = x + w / 2, z0 = z - d / 2, z1 = z + d / 2, y1 = y0 + h, v0 = y0 * us;
  _quad(b.s, [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1], w * us, h * us, v0);
  _quad(b.s, [x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1], w * us, h * us, v0);
  _quad(b.s, [x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0], d * us, h * us, v0);
  _quad(b.s, [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0], d * us, h * us, v0);
  _quad(b.t, [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0], w * us, d * us);
}
function flushBatches(parent) {
  for (const b of batches.values()) {
    const sp = b.s.p, tp = b.t.p, off = sp.length / 3;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(sp.concat(tp), 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(b.s.n.concat(b.t.n), 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(b.s.u.concat(b.t.u), 2));
    const idx = new Uint32Array(b.s.i.length + b.t.i.length);
    idx.set(b.s.i, 0); for (let k = 0; k < b.t.i.length; k++) idx[b.s.i.length + k] = b.t.i[k] + off;
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    g.addGroup(0, b.s.i.length, 0); g.addGroup(b.s.i.length, b.t.i.length, 1);
    g.computeBoundingSphere();
    const m = new THREE.Mesh(g, [b.sideMat, b.topMat]);
    m.castShadow = true; m.receiveShadow = true;
    parent.add(m);
  }
  batches.clear();
}

// ---------- Materiales y texturas ----------
const FACADE_COLORS = ['#f2d7a7', '#e9b48a', '#f4e1c1', '#d9a07b', '#f0c9c0', '#cfe0d8', '#f3e6a1', '#e8cfa8', '#c9d6e8', '#f6efe2', '#e7a98f', '#d7c4e0'];
const SHUTTERS = ['#3f7a4a', '#6b4a2f', '#2f5d7a', '#7a3f3f', '#3f6f5f'];
const MAT = {};
let litTexture;
function initMaterials() {
  const L = (c, o = {}) => new THREE.MeshLambertMaterial(Object.assign({ color: c }, o));
  MAT.asphalt = L('#4a4b50'); MAT.sidewalk = L('#cdbfa6'); MAT.grass = L('#73b153'); MAT.sand = L('#efd9a2');
  MAT.path = L('#dccaa0'); MAT.roof = L('#b9674c'); MAT.roofGray = L('#9c9a96'); MAT.trim = L('#f4efe4');
  MAT.stone = L('#d8c39a'); MAT.white = L('#f7f7f3'); MAT.brick = L('#c47a50'); MAT.plaza = L('#e6d6c4');
  MAT.dark = L('#2d3436'); MAT.blueTile = L('#2f6fb8'); MAT.glass = L('#2b4a6a');
  MAT.water = new THREE.MeshLambertMaterial({ color: '#3aa8dc', transparent: true, opacity: 0.85 });
  MAT.vc = new THREE.MeshLambertMaterial({ vertexColors: true });
  MAT.vcWhite = new THREE.MeshLambertMaterial({ color: '#ffffff' });
  MAT.lampHead = new THREE.MeshLambertMaterial({ color: '#fff4cf', emissive: '#ffd27a', emissiveIntensity: 0 });
  MAT.mark = new THREE.MeshBasicMaterial({ color: '#f2f2f2' });
  MAT.markY = new THREE.MeshBasicMaterial({ color: '#f5c542' });
  // Textura de luces nocturnas de ventanas
  litTexture = canvasTex(256, 256, (ctx) => {
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, 256, 256);
    for (let ux = 0; ux < 4; ux++) for (let uy = 0; uy < 4; uy++) {
      if (srandFn() < 0.42) { ctx.fillStyle = srandFn() < 0.7 ? '#ffd27a' : '#bfe3ff'; ctx.fillRect(ux * 64 + 20, uy * 64 + 12, 24, 38); }
    }
  }, true);
  MAT.facades = FACADE_COLORS.map((wall) => {
    const tex = canvasTex(256, 256, (ctx) => drawFacade(ctx, wall), true);
    return new THREE.MeshLambertMaterial({ map: tex, emissive: '#ffffff', emissiveMap: litTexture, emissiveIntensity: 0 });
  });
}
function drawFacade(ctx, wall) {
  ctx.fillStyle = wall; ctx.fillRect(0, 0, 256, 256);
  const shutter = spick(SHUTTERS);
  for (let ux = 0; ux < 4; ux++) for (let uy = 0; uy < 4; uy++) {
    const x = ux * 64, y = uy * 64;
    ctx.fillStyle = 'rgba(0,0,0,0.07)'; ctx.fillRect(x, y + 60, 64, 4);
    ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.fillRect(x + 16, y + 8, 32, 46);
    ctx.fillStyle = '#2f4256'; ctx.fillRect(x + 20, y + 12, 24, 38);
    ctx.fillStyle = 'rgba(160,200,230,0.35)'; ctx.fillRect(x + 22, y + 14, 8, 16);
    if (srandFn() < 0.55) {
      const hh = 8 + srandFn() * 30; ctx.fillStyle = shutter; ctx.fillRect(x + 20, y + 12, 24, hh);
      ctx.fillStyle = 'rgba(0,0,0,0.25)'; for (let s = y + 15; s < y + 12 + hh; s += 4) ctx.fillRect(x + 20, s, 24, 1);
    }
    if (uy !== 3 && (uy % 2 === 0 || srandFn() < 0.35)) {
      ctx.fillStyle = 'rgba(0,0,0,0.18)'; ctx.fillRect(x + 10, y + 54, 44, 3);
      ctx.fillStyle = '#2a2a2a'; ctx.fillRect(x + 10, y + 40, 44, 2);
      for (let k = 0; k <= 8; k++) ctx.fillRect(x + 10 + k * 5.4, y + 40, 1.5, 14);
      if (srandFn() < 0.4) { ctx.fillStyle = '#d64545'; ctx.beginPath(); ctx.arc(x + 14, y + 38, 3, 0, TAU); ctx.fill(); ctx.fillStyle = '#4a9a3a'; ctx.fillRect(x + 11, y + 38, 7, 3); }
    }
  }
}

// ---------- Geometrías reutilizables (árboles, farolas...) ----------
const GEO = {};
function initGeometries() {
  // Palmera
  const palm = [P(new THREE.CylinderGeometry(0.22, 0.38, 9, 7), '#8b6b4a', M(0, 4.5, 0))];
  for (let k = 0; k < 8; k++) {
    const a = k * TAU / 8;
    const m = new THREE.Matrix4().makeTranslation(0, 9, 0).multiply(new THREE.Matrix4().makeRotationY(a))
      .multiply(new THREE.Matrix4().makeRotationX(0.5 + (k % 2) * 0.25)).multiply(new THREE.Matrix4().makeTranslation(0, 0, 2.1));
    palm.push(P(new THREE.BoxGeometry(0.9, 0.08, 4.4), k % 2 ? '#3e8e3a' : '#4fa244', m));
  }
  for (let k = 0; k < 3; k++) palm.push(P(new THREE.SphereGeometry(0.22, 6, 5), '#6b4a2a', M(Math.cos(k * 2.1) * 0.35, 8.7, Math.sin(k * 2.1) * 0.35)));
  GEO.palm = mergeColored(palm);
  // Naranjo
  const orange = [P(new THREE.CylinderGeometry(0.14, 0.2, 1.5, 6), '#7a5a3a', M(0, 0.75, 0)),
  P(new THREE.SphereGeometry(1.4, 10, 8), '#2f7d32', M(0, 2.3, 0, 0, 0, 0, 1, 0.9, 1))];
  for (let k = 0; k < 10; k++) {
    const a = k * 2.4, e = (k % 3) * 0.4 - 0.2;
    orange.push(P(new THREE.SphereGeometry(0.16, 6, 5), '#ff8c1a', M(Math.cos(a) * 1.3 * Math.cos(e), 2.3 + Math.sin(e) * 1.2, Math.sin(a) * 1.3 * Math.cos(e))));
  }
  GEO.orangeTree = mergeColored(orange);
  // Árbol grande (plátano de sombra)
  GEO.tree = mergeColored([P(new THREE.CylinderGeometry(0.25, 0.35, 3.5, 6), '#6e5640', M(0, 1.75, 0)),
  P(new THREE.IcosahedronGeometry(2.6, 1), '#4f9a3a', M(0, 4.6, 0)), P(new THREE.IcosahedronGeometry(1.8, 1), '#5fae46', M(0.9, 5.6, 0.5))]);
  // Farola
  GEO.lamp = mergeColored([P(new THREE.CylinderGeometry(0.08, 0.13, 6, 6), '#2d3436', M(0, 3, 0)),
  P(new THREE.BoxGeometry(1.2, 0.1, 0.1), '#2d3436', M(0.55, 6, 0))]);
  GEO.lampHead = new THREE.BoxGeometry(0.6, 0.22, 0.4); GEO.lampHead.translate(1.1, 5.9, 0);
  // Banco
  GEO.bench = mergeColored([P(new THREE.BoxGeometry(2, 0.12, 0.6), '#9b6b3e', M(0, 0.5, 0)), P(new THREE.BoxGeometry(2, 0.5, 0.1), '#9b6b3e', M(0, 0.85, -0.28)),
  P(new THREE.BoxGeometry(0.1, 0.5, 0.5), '#333', M(-0.85, 0.25, 0)), P(new THREE.BoxGeometry(0.1, 0.5, 0.5), '#333', M(0.85, 0.25, 0))]);
  // Sombrilla (blanca, se tiñe por instancia)
  GEO.umbrella = mergeColored([P(new THREE.CylinderGeometry(0.05, 0.05, 2.4, 5), '#eeeeee', M(0, 1.2, 0)), P(new THREE.ConeGeometry(1.7, 0.6, 10), '#ffffff', M(0, 2.4, 0))]);
  GEO.towel = new THREE.BoxGeometry(1, 0.04, 1.9);
  // Mesa de terraza
  GEO.table = mergeColored([P(new THREE.CylinderGeometry(0.6, 0.6, 0.06, 10), '#f0f0f0', M(0, 0.8, 0)), P(new THREE.CylinderGeometry(0.05, 0.05, 0.8, 5), '#555', M(0, 0.4, 0)),
  P(new THREE.BoxGeometry(0.45, 0.45, 0.45), '#2e86de', M(0.9, 0.23, 0)), P(new THREE.BoxGeometry(0.45, 0.45, 0.45), '#2e86de', M(-0.9, 0.23, 0))]);
  GEO.dash = new THREE.BoxGeometry(0.3, 0.02, 3);
  GEO.stripe = new THREE.BoxGeometry(0.7, 0.02, 3.2);
  GEO.merlon = new THREE.BoxGeometry(1, 1.2, 1);
  GEO.flower = mergeColored([P(new THREE.BoxGeometry(1.6, 0.5, 1.6), '#a57c52', M(0, 0.25, 0)), P(new THREE.SphereGeometry(0.75, 7, 5), '#3f8f3a', M(0, 0.8, 0, 0, 0, 0, 1, 0.6, 1)),
  P(new THREE.SphereGeometry(0.2, 5, 4), '#e84a5f', M(0.3, 1.1, 0.2)), P(new THREE.SphereGeometry(0.2, 5, 4), '#f9d342', M(-0.3, 1.05, -0.1)), P(new THREE.SphereGeometry(0.2, 5, 4), '#e84a5f', M(0, 1.1, -0.35))]);
}

// ---------- Construcción del mundo ----------
const POI = {};
function buildWorld(scene) {
  initMaterials(); initGeometries();
  const inst = new Instancer();
  const root = new THREE.Group(); scene.add(root);
  const world = { root, labels: [] };

  // Suelo (asfalto)
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(3000, 3000), MAT.asphalt);
  ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; root.add(ground);

  const sidewalkB = getBatch('sidewalk', MAT.sidewalk);
  const grassB = getBatch('grass', MAT.grass);
  const pathB = getBatch('path', MAT.path);
  const plazaB = getBatch('plaza', MAT.plaza);
  const trimB = getBatch('trim', MAT.trim);
  const roofDetB = getBatch('roofdet', MAT.roofGray);
  const stoneB = getBatch('stone', MAT.stone);
  const whiteB = getBatch('white', MAT.white);
  const facadeB = MAT.facades.map((m, k) => getBatch('f' + k, m, k % 3 === 0 ? MAT.roofGray : MAT.roof));

  function building(x, z, w, d, floors, ci, col = true) {
    const h = floors * 4;
    boxToBatch(facadeB[ci], x, z, w, d, 0.3, h - 0.3);
    boxToBatch(trimB, x, z, w + 0.5, d + 0.5, h, 0.6);
    if (srandFn() < 0.6) boxToBatch(roofDetB, x + srand(-w / 4, w / 4), z + srand(-d / 4, d / 4), srand(2, 4), srand(2, 4), h + 0.6, srand(1, 2.5));
    if (col) addBoxCol(x - w / 2, x + w / 2, z - d / 2, z + d / 2);
  }
  function genericBlock(i, j, col = true) {
    const cx = blockCenter(i), cz = blockCenter(j);
    boxToBatch(sidewalkB, cx, cz, HALF_BLOCK * 2, HALF_BLOCK * 2, 0, 0.3);
    const r = srandFn();
    if (col && r < 0.1) { parkBlock(i, j); return; }
    const fl = () => Math.floor(srand(4, 9.99)), cc = () => Math.floor(srandFn() * FACADE_COLORS.length);
    if (r < 0.45) { // manzana con patio interior (Eixample)
      building(cx, cz - 13, 38, 12, fl(), cc(), col); building(cx, cz + 13, 38, 12, fl(), cc(), col);
      building(cx - 13, cz, 12, 14, fl(), cc(), col); building(cx + 13, cz, 12, 14, fl(), cc(), col);
      inst.add(GEO.tree, MAT.vc, M(cx, 0.3, cz, 0, srand(0, 6), 0), null);
    } else if (r < 0.75) {
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) building(cx + sx * 9.5, cz + sz * 9.5, 18.5, 18.5, fl(), cc(), col);
    } else {
      building(cx, cz - 9.5, 38, 18.5, fl(), cc(), col); building(cx - 9.5, cz + 9.5, 18.5, 18.5, fl(), cc(), col); building(cx + 9.5, cz + 9.5, 18.5, 18.5, fl() - 1, cc(), col);
    }
  }
  function parkBlock(i, j) {
    const cx = blockCenter(i), cz = blockCenter(j);
    boxToBatch(grassB, cx, cz, 38, 38, 0.3, 0.05);
    boxToBatch(pathB, cx, cz, 38, 4, 0.31, 0.06); boxToBatch(pathB, cx, cz, 4, 38, 0.31, 0.06);
    for (let k = 0; k < 10; k++) {
      const x = cx + srand(-17, 17), z = cz + srand(-17, 17);
      if (Math.abs(x - cx) < 3 || Math.abs(z - cz) < 3) continue;
      inst.add(GEO.orangeTree, MAT.vc, M(x, 0.3, z, 0, srand(0, 6), 0)); addCircleCol(x, z, 0.4);
    }
    inst.add(GEO.bench, MAT.vc, M(cx + 4, 0.3, cz + 3.5, 0, Math.PI, 0));
    inst.add(GEO.bench, MAT.vc, M(cx - 4, 0.3, cz - 3.5, 0, 0, 0));
    fountain(cx, cz, 2.2);
  }
  function fountain(x, z, r) {
    boxToBatch(stoneB, x, z, r * 2, r * 2, 0.3, 0.7);
    const w = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.85, r * 0.85, 0.1, 16), MAT.water); w.position.set(x, 1.0, z); root.add(w);
    boxToBatch(stoneB, x, z, 0.6, 0.6, 1, 1.6);
    addCircleCol(x, z, r);
  }
  function lampsAround(i, j, trees) {
    const cx = blockCenter(i), cz = blockCenter(j);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const m = M(cx + sx * 21.8, 0.3, cz + sz * 21.8, 0, sx > 0 ? (sz > 0 ? -Math.PI / 4 : Math.PI / 4) : (sz > 0 ? -3 * Math.PI / 4 : 3 * Math.PI / 4), 0);
      inst.add(GEO.lamp, MAT.vc, m, null, false); inst.add(GEO.lampHead, MAT.lampHead, m, null, false);
    }
    if (trees) for (const s of [-1, 1]) { // árboles de alineación
      inst.add(GEO.tree, MAT.vc, M(cx + s * 21.5, 0.3, cz, 0, srand(0, 6), 0, 0.7, 0.8, 0.7));
      inst.add(GEO.tree, MAT.vc, M(cx, 0.3, cz + s * 21.5, 0, srand(0, 6), 0, 0.7, 0.8, 0.7));
    }
  }
  const label = (text, x, y, z, bg, scale = 1) => { const l = makeLabel(text, bg, '#fff', scale); l.position.set(x, y, z); root.add(l); world.labels.push(l); return l; };

  // ---- Recorremos las manzanas ----
  for (let i = -8; i <= 7; i++) for (let j = -8; j <= 7; j++) {
    const cx = blockCenter(i), cz = blockCenter(j);
    if (cx > CITY_MAX) continue;
    if (!inCity(i, j)) { genericBlock(i, j, false); continue; }
    const t = blockType(i, j);
    lampsAround(i, j, !t);
    if (!t) { genericBlock(i, j, true); continue; }
    boxToBatch(sidewalkB, cx, cz, HALF_BLOCK * 2, HALF_BLOCK * 2, 0, 0.3);
    switch (t) {
      case 'turia': case 'gulliver': turiaBlock(i, j, t === 'gulliver'); break;
      case 'arts1': artsBlock1(cx, cz); break;
      case 'arts2': artsBlock2(cx, cz); break;
      case 'catedral': catedral(cx, cz); break;
      case 'serranos': serranos(cx, cz); break;
      case 'mercado': mercado(cx, cz); break;
      case 'ayuntamiento': ayuntamiento(cx, cz); break;
      case 'toros': toros(cx, cz); break;
      case 'paelleria': paelleria(cx, cz); break;
      case 'horchateria': case 'horchateria2': horchateria(cx, cz, t); break;
    }
  }

  // ---- Jardín del Turia ----
  function turiaBlock(i, j, gulliver) {
    const cx = blockCenter(i), cz = blockCenter(j);
    boxToBatch(grassB, cx, cz, 46, 42, 0.3, 0.05);
    boxToBatch(pathB, cx, cz, 46, 5, 0.31, 0.06);
    if (gulliver) { POI.gulliver = { x: cx, z: cz + 9 }; label('Parc Gulliver', cx, 14, cz + 9, 'rgba(46,134,222,0.9)'); return; }
    for (let x = cx - 20; x <= cx + 20; x += 10) {
      inst.add(GEO.palm, MAT.vc, M(x, 0.3, cz - 5, 0, srand(0, 6), srand(-0.08, 0.08), 1, srand(0.85, 1.2), 1)); addCircleCol(x, cz - 5, 0.45);
      inst.add(GEO.palm, MAT.vc, M(x + 5, 0.3, cz + 5, 0, srand(0, 6), srand(-0.08, 0.08), 1, srand(0.85, 1.2), 1)); addCircleCol(x + 5, cz + 5, 0.45);
    }
    for (let k = 0; k < 7; k++) {
      const x = cx + srand(-19, 19), z = cz + (srandFn() < 0.5 ? -1 : 1) * srand(9, 18);
      const g = srandFn() < 0.5 ? GEO.orangeTree : GEO.tree;
      inst.add(g, MAT.vc, M(x, 0.3, z, 0, srand(0, 6), 0)); addCircleCol(x, z, 0.45);
    }
    inst.add(GEO.bench, MAT.vc, M(cx - 8, 0.3, cz - 3.3, 0, 0, 0)); inst.add(GEO.bench, MAT.vc, M(cx + 8, 0.3, cz + 3.3, 0, Math.PI, 0));
    if (i === -4) { // estanque
      const w = new THREE.Mesh(new THREE.CylinderGeometry(7, 7, 0.1, 24), MAT.water); w.position.set(cx, 0.4, cz + 13); root.add(w);
    }
  }

  // ---- Catedral y Micalet ----
  function catedral(cx, cz) {
    boxToBatch(plazaB, cx, cz, 46, 46, 0.3, 0.02);
    const nx = cx - 2, nz = cz + 6;
    boxToBatch(stoneB, nx, nz, 26, 16, 0.3, 13); addBoxCol(nx - 13, nx + 13, nz - 8, nz + 8);
    // tejado a dos aguas
    const sh = new THREE.Shape(); sh.moveTo(-8.4, 0); sh.lineTo(8.4, 0); sh.lineTo(0, 5); sh.lineTo(-8.4, 0);
    const roof = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: 26.4, bevelEnabled: false }), MAT.roof);
    roof.rotation.y = Math.PI / 2; roof.position.set(nx - 13.2, 13.3, nz); roof.castShadow = true; root.add(roof);
    // Micalet (torre octogonal)
    const tx = cx + 13, tz = cz - 8;
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 4.4, 40, 8), MAT.stone); tower.position.set(tx, 20.3, tz); tower.castShadow = true; root.add(tower);
    const bell = new THREE.Mesh(new THREE.CylinderGeometry(3, 3, 5, 8), MAT.stone); bell.position.set(tx, 42.8, tz); root.add(bell);
    const bellDark = new THREE.Mesh(new THREE.CylinderGeometry(3.05, 3.05, 2.4, 8), MAT.dark); bellDark.position.set(tx, 42.8, tz); root.add(bellDark);
    const spire = new THREE.Mesh(new THREE.ConeGeometry(1.2, 3, 8), MAT.stone); spire.position.set(tx, 46.8, tz); root.add(spire);
    addCircleCol(tx, tz, 4.5);
    // cúpula de tejas azules (como la Basílica de la Virgen)
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(4, 4, 4, 8), MAT.stone); drum.position.set(nx - 4, 15, nz); root.add(drum);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(4, 16, 8, 0, TAU, 0, Math.PI / 2), MAT.blueTile); dome.position.set(nx - 4, 17, nz); dome.castShadow = true; root.add(dome);
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.2, 6, 4), MAT.dark); door.position.set(nx + 13.05, 3.3, nz); root.add(door);
    fountain(cx - 6, cz - 12, 3);
    label('Catedral i Micalet', tx, 52, tz, 'rgba(142,68,173,0.9)');
    POI.catedral = { x: cx, z: cz };
  }

  // ---- Torres de Serranos ----
  function serranos(cx, cz) {
    boxToBatch(plazaB, cx, cz, 46, 46, 0.3, 0.02);
    const z = cz - 10;
    for (const s of [-1, 1]) {
      boxToBatch(stoneB, cx + s * 8, z, 8, 9, 0.3, 24);
      for (let k = 0; k < 4; k++) for (const e of [-1, 1]) {
        inst.add(GEO.merlon, MAT.stone, M(cx + s * 8 - 3.5 + k * 2.33, 24.9, z + e * 4.3));
        inst.add(GEO.merlon, MAT.stone, M(cx + s * 8 + e * 3.5, 24.9, z - 3.5 + k * 2.33));
      }
    }
    boxToBatch(stoneB, cx, z, 8, 7, 0.3, 19);
    for (let k = 0; k < 4; k++) inst.add(GEO.merlon, MAT.stone, M(cx - 3 + k * 2, 19.9, z - 3.3));
    const arch = new THREE.Mesh(new THREE.BoxGeometry(5, 9, 0.2), MAT.dark); arch.position.set(cx, 4.8, z - 3.6); root.add(arch);
    const arch2 = arch.clone(); arch2.position.z = z + 3.6; root.add(arch2);
    addBoxCol(cx - 12, cx + 12, z - 4.5, z + 4.5);
    for (let k = 0; k < 6; k++) { const x = cx - 15 + k * 6; inst.add(GEO.orangeTree, MAT.vc, M(x, 0.3, cz + 12)); addCircleCol(x, cz + 12, 0.4); }
    label('Torres de Serrans', cx, 31, z, 'rgba(142,68,173,0.9)');
  }

  // ---- Mercado Central ----
  function mercado(cx, cz) {
    boxToBatch(plazaB, cx, cz, 46, 46, 0.3, 0.02);
    const mb = getBatch('brick', MAT.brick, MAT.blueTile);
    boxToBatch(mb, cx, cz, 34, 26, 0.3, 9); addBoxCol(cx - 17, cx + 17, cz - 13, cz + 13);
    boxToBatch(getBatch('glassband', MAT.glass, MAT.blueTile), cx, cz, 28, 20, 9.3, 3.5);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(6, 18, 10, 0, TAU, 0, Math.PI / 2), MAT.blueTile); dome.position.set(cx, 12.8, cz); dome.castShadow = true; root.add(dome);
    const lantern = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 2.5, 8), MAT.white); lantern.position.set(cx, 19.8, cz); root.add(lantern);
    const parrot = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.8, 1.2), new THREE.MeshLambertMaterial({ color: '#27ae60' })); parrot.position.set(cx, 21.6, cz); root.add(parrot);
    for (const s of [-1, 1]) { const d = new THREE.Mesh(new THREE.SphereGeometry(3, 12, 8, 0, TAU, 0, Math.PI / 2), MAT.blueTile); d.position.set(cx + s * 12, 9.3, cz); root.add(d); }
    const door = new THREE.Mesh(new THREE.BoxGeometry(6, 7, 0.2), MAT.dark); door.position.set(cx, 3.8, cz - 13.1); root.add(door);
    label('Mercat Central', cx, 25, cz, 'rgba(142,68,173,0.9)');
  }

  // ---- Plaza del Ayuntamiento + Falla ----
  function ayuntamiento(cx, cz) {
    boxToBatch(plazaB, cx, cz, 46, 46, 0.3, 0.02);
    const hb = getBatch('cityhall', MAT.facades[2], MAT.roofGray);
    boxToBatch(hb, cx, cz + 13, 38, 12, 0.3, 16); addBoxCol(cx - 19, cx + 19, cz + 7, cz + 19);
    boxToBatch(stoneB, cx, cz + 7, 7, 4, 0.3, 26); addBoxCol(cx - 3.5, cx + 3.5, cz + 5, cz + 9);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(2.6, 12, 8, 0, TAU, 0, Math.PI / 2), MAT.roofGray); dome.position.set(cx, 26.3, cz + 7); root.add(dome);
    const clock = new THREE.Mesh(new THREE.CircleGeometry(1.6, 20), MAT.white); clock.position.set(cx, 22, cz + 4.95); clock.rotation.y = Math.PI; root.add(clock);
    world.clockHand = new THREE.Mesh(new THREE.BoxGeometry(0.15, 1.3, 0.05), MAT.dark);
    world.clockHand.geometry.translate(0, 0.6, 0); world.clockHand.position.set(cx, 22, cz + 4.88); world.clockHand.rotation.y = Math.PI; root.add(world.clockHand);
    for (let k = -3; k <= 3; k++) inst.add(GEO.flower, MAT.vc, M(cx + k * 5, 0.3, cz + 4));
    fountain(cx + 12, cz - 12, 4);
    // la falla
    const falla = buildFalla(); falla.position.set(cx - 6, 0.3, cz - 6); root.add(falla);
    addCircleCol(cx - 6, cz - 6, 4.2);
    world.falla = falla; POI.falla = { x: cx - 6, z: cz - 6 }; POI.plaza = { x: cx, z: cz };
    label("Plaça de l'Ajuntament", cx, 32, cz + 7, 'rgba(142,68,173,0.9)');
  }

  // ---- Plaza de Toros ----
  function toros(cx, cz) {
    boxToBatch(plazaB, cx, cz, 46, 46, 0.3, 0.02);
    const tex = canvasTex(512, 128, (ctx) => {
      ctx.fillStyle = '#b8603e'; ctx.fillRect(0, 0, 512, 128);
      for (let r = 0; r < 3; r++) for (let k = 0; k < 16; k++) {
        const x = k * 32 + 8, y = 10 + r * 40; ctx.fillStyle = '#f2e6cf'; ctx.fillRect(x - 2, y - 2, 20, 30);
        ctx.fillStyle = '#5a2a1a'; ctx.fillRect(x, y + 6, 16, 22); ctx.beginPath(); ctx.arc(x + 8, y + 6, 8, Math.PI, 0); ctx.fill();
      }
    }, true);
    tex.repeat.set(3, 1);
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(17, 17, 12, 40, 1, true), new THREE.MeshLambertMaterial({ map: tex, side: THREE.DoubleSide }));
    ring.position.set(cx, 6.3, cz); ring.castShadow = true; root.add(ring);
    const top = new THREE.Mesh(new THREE.RingGeometry(12, 17.3, 40), MAT.roof); top.rotation.x = -Math.PI / 2; top.position.set(cx, 12.3, cz); root.add(top);
    const sand = new THREE.Mesh(new THREE.CircleGeometry(12, 32), MAT.sand); sand.rotation.x = -Math.PI / 2; sand.position.set(cx, 0.35, cz); root.add(sand);
    const stands = new THREE.Mesh(new THREE.CylinderGeometry(16.8, 12, 11, 40, 1, true), new THREE.MeshLambertMaterial({ color: '#c9b79c', side: THREE.BackSide })); stands.position.set(cx, 6.3, cz); root.add(stands);
    addCircleCol(cx, cz, 17.3);
    label('Plaça de Bous', cx, 18, cz, 'rgba(142,68,173,0.9)');
  }

  // ---- Paellería ----
  function paelleria(cx, cz) {
    boxToBatch(plazaB, cx, cz, 46, 46, 0.3, 0.02);
    building(cx, cz + 10, 38, 18, 2, 6);
    building(cx - 13, cz - 11, 12, 16, 5, 1); building(cx + 13, cz - 11, 12, 16, 6, 4);
    // toldo a rayas
    const awn = canvasTex(64, 64, (ctx) => { for (let k = 0; k < 8; k++) { ctx.fillStyle = k % 2 ? '#ffffff' : '#ff7f11'; ctx.fillRect(k * 8, 0, 8, 64); } }, true);
    awn.repeat.set(6, 1);
    const aw = new THREE.Mesh(new THREE.BoxGeometry(30, 0.2, 4), new THREE.MeshLambertMaterial({ map: awn })); aw.position.set(cx, 5, cz - 1); aw.rotation.x = -0.25; aw.castShadow = true; root.add(aw);
    // paella gigante en el tejado
    const pan = new THREE.Group();
    pan.add(new THREE.Mesh(new THREE.CylinderGeometry(4.2, 4, 0.5, 28), MAT.dark));
    const rice = new THREE.Mesh(new THREE.CylinderGeometry(3.9, 3.9, 0.3, 28), new THREE.MeshLambertMaterial({ color: '#f2b632' })); rice.position.y = 0.2; pan.add(rice);
    const bits = [];
    for (let k = 0; k < 26; k++) { const a = k * 2.4, r = 0.6 + (k % 7) * 0.48; bits.push(P(new THREE.SphereGeometry(0.28, 6, 4), pick(['#e74c3c', '#2ecc71', '#f5f5dc', '#c0392b', '#ffe066']), M(Math.cos(a) * r, 0.4, Math.sin(a) * r, 0, 0, 0, 1, 0.5, 1))); }
    pan.add(new THREE.Mesh(mergeColored(bits), MAT.vc));
    pan.position.set(cx, 11.5, cz + 8); pan.rotation.x = -0.6; root.add(pan); world.paellaSign = pan;
    // terraza
    for (let k = 0; k < 4; k++) for (let r = 0; r < 2; r++) {
      const x = cx - 12 + k * 8, z = cz - 6 - r * 7;
      inst.add(GEO.table, MAT.vc, M(x, 0.3, z));
      inst.add(GEO.umbrella, MAT.vc, M(x, 0.3, z), (k + r) % 2 ? '#ff7f11' : '#ffffff');
    }
    POI.paellaEat = { x: cx, z: cz - 1 }; POI.paellaJob = { x: cx - 16, z: cz - 17 };
    label('Paelleria La Taronja', cx, 15, cz + 1, 'rgba(230,126,34,0.95)');
  }

  // ---- Horchatería ----
  function horchateria(cx, cz, t) {
    boxToBatch(plazaB, cx, cz, 46, 46, 0.3, 0.02);
    building(cx - 13, cz, 12, 38, 6, 3); building(cx + 13, cz, 12, 38, 5, 8);
    const kb = getBatch('kiosk', MAT.white, MAT.blueTile);
    boxToBatch(kb, cx, cz + 6, 10, 7, 0.3, 4.5); addBoxCol(cx - 5, cx + 5, cz + 2.5, cz + 9.5);
    const awn = canvasTex(64, 64, (ctx) => { for (let k = 0; k < 8; k++) { ctx.fillStyle = k % 2 ? '#ffffff' : '#2e86de'; ctx.fillRect(k * 8, 0, 8, 64); } }, true);
    awn.repeat.set(2, 1);
    const aw = new THREE.Mesh(new THREE.BoxGeometry(10.5, 0.15, 2.5), new THREE.MeshLambertMaterial({ map: awn })); aw.position.set(cx, 4, cz + 1.8); aw.rotation.x = -0.25; root.add(aw);
    for (let k = 0; k < 3; k++) { inst.add(GEO.table, MAT.vc, M(cx - 4 + k * 4, 0.3, cz - 6)); inst.add(GEO.umbrella, MAT.vc, M(cx - 4 + k * 4, 0.3, cz - 6), '#d6eaff'); }
    (POI.horchata = POI.horchata || []).push({ x: cx, z: cz });
    label('Orxateria', cx, 8, cz + 6, 'rgba(46,134,222,0.95)');
  }

  // ---- Ciudad de las Artes y las Ciencias ----
  function artsBlock1(cx, cz) {
    boxToBatch(getBatch('artsplaza', MAT.white), cx, cz, 46, 46, 0.3, 0.03);
    const pool = new THREE.Mesh(new THREE.BoxGeometry(40, 0.1, 22), MAT.water); pool.position.set(cx, 0.4, cz + 2); root.add(pool);
    // Hemisfèric: un "ojo"
    const shell = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16, 0, TAU, 0, Math.PI / 2), MAT.white);
    shell.scale.set(14, 6.5, 8); shell.position.set(cx, 0.4, cz + 2); shell.castShadow = true; root.add(shell);
    const glass = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16, 0, TAU, 0, Math.PI / 2), new THREE.MeshLambertMaterial({ color: '#7fb6d9', transparent: true, opacity: 0.7 }));
    glass.scale.set(14.4, 4.6, 8.4); glass.position.set(cx, 0.4, cz + 2); root.add(glass);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(3.4, 20, 14), MAT.white); pupil.position.set(cx, 3, cz + 2); root.add(pupil);
    addBoxCol(cx - 14, cx + 14, cz - 5, cz + 9);
    // L'Umbracle: arcos blancos
    for (let k = 0; k < 9; k++) {
      const a = new THREE.Mesh(new THREE.TorusGeometry(3.2, 0.25, 6, 14, Math.PI), MAT.white);
      a.position.set(cx - 20 + k * 5, 4.5, cz - 15); a.castShadow = true; root.add(a);
      const leg1 = new THREE.Mesh(new THREE.BoxGeometry(0.5, 4.2, 0.5), MAT.white); leg1.position.set(cx - 23.2 + k * 5, 2.4, cz - 15); root.add(leg1);
    }
    label("L'Hemisfèric", cx, 13, cz + 2, 'rgba(22,160,133,0.95)');
    POI.arts = { x: cx + 30, z: cz };
  }
  function artsBlock2(cx, cz) {
    boxToBatch(getBatch('artsplaza', MAT.white), cx, cz, 46, 46, 0.3, 0.03);
    // Palau de les Arts
    const body = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 16, 0, TAU, 0, Math.PI / 2), MAT.white);
    body.scale.set(9, 16, 12); body.position.set(cx - 7, 0.3, cz - 3); body.castShadow = true; root.add(body);
    const shellA = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 16, 0, Math.PI, 0, Math.PI / 2), new THREE.MeshLambertMaterial({ color: '#dfe6ea', side: THREE.DoubleSide }));
    shellA.scale.set(11, 13, 14); shellA.position.set(cx - 7, 0.3, cz - 3); shellA.rotation.y = Math.PI / 2; root.add(shellA);
    const plume = new THREE.Mesh(new THREE.TorusGeometry(13, 0.9, 8, 30, Math.PI * 0.85), MAT.white);
    plume.position.set(cx - 9, 6, cz - 3); plume.rotation.z = 0.25; plume.rotation.y = Math.PI / 2 - 0.0; plume.castShadow = true; root.add(plume);
    addBoxCol(cx - 17, cx + 3, cz - 15, cz + 9);
    // Museu de les Ciències: costillas
    for (let k = 0; k < 10; k++) {
      const rib = new THREE.Mesh(new THREE.BoxGeometry(0.7, 12, 2), MAT.white); rib.position.set(cx + 8 + (k % 2) * 0, 6.3, cz - 16 + k * 3.6); rib.rotation.z = 0.25; rib.castShadow = true; root.add(rib);
      const rib2 = rib.clone(); rib2.position.x = cx + 16; rib2.rotation.z = -0.25; root.add(rib2);
    }
    const mroof = new THREE.Mesh(new THREE.BoxGeometry(10, 0.6, 36), new THREE.MeshLambertMaterial({ color: '#cfe6f2', transparent: true, opacity: 0.8 })); mroof.position.set(cx + 12, 12, cz - 0); root.add(mroof);
    addBoxCol(cx + 6, cx + 18, cz - 18, cz + 18);
    label('Palau de les Arts', cx - 7, 22, cz - 3, 'rgba(22,160,133,0.95)');
    label('Museu de les Ciències', cx + 12, 16, cz, 'rgba(22,160,133,0.95)', 0.8);
  }

  // ---- Playa de la Malvarrosa ----
  const sand = new THREE.Mesh(new THREE.PlaneGeometry(SEA_X - BEACH_X0 + 40, 1100), MAT.sand);
  sand.rotation.x = -Math.PI / 2; sand.position.set((BEACH_X0 + SEA_X + 40) / 2, 0.15, 0); sand.receiveShadow = true; root.add(sand);
  const prom = new THREE.Mesh(new THREE.BoxGeometry(9, 0.3, 1100), MAT.plaza); prom.position.set(BEACH_X0 + 4.5, 0.15, 0); prom.receiveShadow = true; root.add(prom);
  for (let z = -470; z <= 470; z += 14) { inst.add(GEO.palm, MAT.vc, M(BEACH_X0 + 7.5, 0.3, z, 0, srand(0, 6), srand(-0.1, 0.1))); addCircleCol(BEACH_X0 + 7.5, z, 0.45); }
  for (let z = -440; z <= 440; z += 7 + srandFn() * 9) {
    const x = srand(385, 435); if (Math.abs(z) < 15 && x < 410) continue;
    const c = spick(['#e74c3c', '#f1c40f', '#3498db', '#ffffff', '#2ecc71', '#ff7f11']);
    inst.add(GEO.umbrella, MAT.vc, M(x, 0.15, z, srand(-0.1, 0.1), 0, srand(-0.1, 0.1)), c);
    inst.add(GEO.towel, MAT.vcWhite, M(x + 1.2, 0.2, z + 0.5, 0, srand(-0.4, 0.4), 0), spick(['#ff6fa8', '#1abc9c', '#f39c12', '#9b59b6']), false);
  }
  // chiringuito
  const chir = getBatch('chir', MAT.facades[9], MAT.roof);
  boxToBatch(chir, 395, 0, 12, 8, 0.15, 4); addBoxCol(389, 401, -4, 4);
  label('Xiringuito', 395, 7.5, 0, 'rgba(230,126,34,0.95)');
  // torre de socorrista
  for (const z of [-250, -80, 120, 300]) {
    const t = new THREE.Group();
    const legs = new THREE.Mesh(new THREE.BoxGeometry(2, 4, 2), new THREE.MeshLambertMaterial({ color: '#ffffff', wireframe: true })); legs.position.y = 2; t.add(legs);
    const cab = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.6, 2.4), new THREE.MeshLambertMaterial({ color: '#e74c3c' })); cab.position.y = 4.8; t.add(cab);
    t.position.set(425, 0.15, z); root.add(t);
  }
  POI.beach = { x: 410, z: 0 };
  label('Platja de la Malva-rosa', 400, 10, -40, 'rgba(41,128,185,0.95)');

  // Mar animado
  const seaGeo = new THREE.PlaneGeometry(1400, 2400, 60, 100); seaGeo.rotateX(-Math.PI / 2);
  const sea = new THREE.Mesh(seaGeo, new THREE.MeshLambertMaterial({ color: '#1e8fc6', transparent: true, opacity: 0.92 }));
  sea.position.set(SEA_X + 700 - 4, 0.05, 0); root.add(sea);
  world.sea = sea; world.seaBase = Float32Array.from(seaGeo.attributes.position.array);
  const foam = new THREE.Mesh(new THREE.PlaneGeometry(3, 2400), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.55 }));
  foam.rotation.x = -Math.PI / 2; foam.position.set(SEA_X, 0.2, 0); root.add(foam); world.foam = foam;

  // ---- Marcas viales ----
  for (let k = -N; k <= N; k++) for (let m = -N; m < N; m++) {
    for (let s = -18; s <= 18; s += 6) {
      inst.add(GEO.dash, MAT.mark, M(k * CELL, 0.02, (m + 0.5) * CELL + s), null, false);
      inst.add(GEO.dash, MAT.mark, M((m + 0.5) * CELL + s, 0.02, k * CELL, 0, Math.PI / 2, 0), null, false);
    }
  }
  for (let a = -N; a <= N; a++) for (let b = -N; b <= N; b++) {
    const x = a * CELL, z = b * CELL;
    for (let s = -5.6; s <= 5.7; s += 1.6) {
      if (b > -N) inst.add(GEO.stripe, MAT.mark, M(x + s, 0.025, z - 9.5), null, false);
      if (b < N) inst.add(GEO.stripe, MAT.mark, M(x + s, 0.025, z + 9.5), null, false);
      if (a > -N) inst.add(GEO.stripe, MAT.mark, M(x - 9.5, 0.025, z + s, 0, Math.PI / 2, 0), null, false);
      if (a < N) inst.add(GEO.stripe, MAT.mark, M(x + 9.5, 0.025, z + s, 0, Math.PI / 2, 0), null, false);
    }
  }

  // ---- Montañas lejanas, nubes y estrellas ----
  for (let k = 0; k < 14; k++) {
    const m = new THREE.Mesh(new THREE.ConeGeometry(srand(80, 160), srand(60, 130), 6), new THREE.MeshLambertMaterial({ color: '#7d9a7a' }));
    const a = Math.PI * 0.5 + srand(-1.2, 1.2); m.position.set(Math.cos(a) * -900 - 200, 0, Math.sin(a) * 900); root.add(m);
  }
  world.clouds = [];
  const cloudMat = new THREE.MeshLambertMaterial({ color: '#ffffff', transparent: true, opacity: 0.9 });
  for (let k = 0; k < 18; k++) {
    const c = new THREE.Group();
    for (let s = 0; s < 4; s++) { const b = new THREE.Mesh(new THREE.SphereGeometry(srand(8, 14), 8, 6), cloudMat); b.position.set(s * 10 - 15, srand(-2, 3), srand(-5, 5)); b.scale.y = 0.55; c.add(b); }
    c.position.set(srand(-700, 900), srand(110, 160), srand(-700, 700)); root.add(c); world.clouds.push(c);
  }
  const starGeo = new THREE.BufferGeometry(); const sp = [];
  for (let k = 0; k < 1200; k++) { const th = srand(0, TAU), ph = srand(0.05, 1.4); sp.push(Math.cos(th) * Math.cos(ph) * 1500, Math.sin(ph) * 1500, Math.sin(th) * Math.cos(ph) * 1500); }
  starGeo.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
  world.stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ color: '#ffffff', size: 2.2, sizeAttenuation: false, transparent: true, opacity: 0, fog: false }));
  scene.add(world.stars);

  flushBatches(root);
  inst.build(root);
  POI.spawn = { x: -20, z: blockCenter(0) - 21.3 };
  return world;
}

// ---------- La Falla (monumento satírico de cartón) ----------
function buildFalla() {
  const g = new THREE.Group();
  const T = (c) => new THREE.MeshLambertMaterial({ color: c });
  const add = (geo, c, x, y, z, sx = 1, sy = 1, sz = 1, rx = 0, rz = 0) => { const m = new THREE.Mesh(geo, T(c)); m.position.set(x, y, z); m.scale.set(sx, sy, sz); m.rotation.set(rx, 0, rz); m.castShadow = true; g.add(m); return m; };
  add(new THREE.CylinderGeometry(4, 4.4, 2.5, 8), '#8e44ad', 0, 1.25, 0);
  add(new THREE.CylinderGeometry(3.2, 3.6, 1.5, 8), '#f1c40f', 0, 3.2, 0);
  // ninot gigante: un turista con gafas y helado
  add(new THREE.CylinderGeometry(1.6, 2.4, 5, 12), '#e74c3c', 0, 6.5, 0);
  add(new THREE.SphereGeometry(2.3, 16, 12), '#f5cba7', 0, 11, 0);
  add(new THREE.SphereGeometry(0.7, 10, 8), '#f1948a', 0, 10.8, 2.2);
  add(new THREE.BoxGeometry(3.2, 0.6, 0.3), '#222', 0, 11.8, 2.05);
  add(new THREE.CylinderGeometry(2.6, 2.6, 0.3, 16), '#f9e79f', 0, 13, 0);
  add(new THREE.CylinderGeometry(1.4, 1.6, 1.6, 16), '#f9e79f', 0, 13.9, 0);
  add(new THREE.CapsuleGeometry(0.5, 3, 4, 8), '#f5cba7', 2.4, 8, 0, 1, 1, 1, 0, -0.9);
  add(new THREE.ConeGeometry(0.8, 2, 10), '#d4a373', 4.4, 9.5, 0, 1, 1, 1, Math.PI, 0);
  add(new THREE.SphereGeometry(0.9, 10, 8), '#ff9ff3', 4.4, 10.8, 0);
  add(new THREE.CapsuleGeometry(0.5, 3, 4, 8), '#f5cba7', -2.4, 8, 0, 1, 1, 1, 0, 0.9);
  // ninots pequeños alrededor
  for (let k = 0; k < 5; k++) {
    const a = k * TAU / 5;
    add(new THREE.SphereGeometry(0.9, 10, 8), pick(['#3498db', '#2ecc71', '#e67e22', '#9b59b6']), Math.cos(a) * 3.4, 3.3, Math.sin(a) * 3.4);
    add(new THREE.SphereGeometry(0.6, 10, 8), '#f5cba7', Math.cos(a) * 3.4, 4.6, Math.sin(a) * 3.4);
  }
  return g;
}
