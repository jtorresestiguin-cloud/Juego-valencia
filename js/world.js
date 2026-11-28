'use strict';
// ---------- La ciudad REAL de València (datos de OpenStreetMap) ----------
// Coordenadas del juego en metros: x = este, z = sur. Origen: Plaça de la Reina.
const D = window.VLC_DATA;
const BOUNDS = { x0: D.bbox[0] / 10 + 20, z0: D.bbox[1] / 10 + 20, x1: D.bbox[2] / 10 - 20, z1: D.bbox[3] / 10 - 20 };
function ll(lat, lon) { return { x: (lon - D.origin[1]) * D.mlon, z: -(lat - D.origin[0]) * D.mlat }; }
const dm = (a, s = 0) => { const r = []; for (let i = s; i < a.length; i += 2) r.push(a[i] / 10, a[i + 1] / 10); return r; };

// ---------- Colisiones: paredes reales de los edificios ----------
const CS = 16;
const colGrid = new Map();   // celda -> [{seg|box|circle}]
const bldGrid = new Map();   // celda -> [edificio] (para saber si un punto está dentro)
function _cells(minX, maxX, minZ, maxZ, fn) {
  for (let i = Math.floor(minX / CS); i <= Math.floor(maxX / CS); i++) for (let j = Math.floor(minZ / CS); j <= Math.floor(maxZ / CS); j++) fn(i + ',' + j);
}
function _ins(map, k, v) { let a = map.get(k); if (!a) { a = []; map.set(k, a); } a.push(v); }
function addSegCol(ax, az, bx, bz, nx, nz) {
  const s = { seg: true, ax, az, bx, bz, nx, nz };
  _cells(Math.min(ax, bx), Math.max(ax, bx), Math.min(az, bz), Math.max(az, bz), k => _ins(colGrid, k, s));
}
function addBoxCol(minX, maxX, minZ, maxZ) { const c = { minX, maxX, minZ, maxZ }; _cells(minX, maxX, minZ, maxZ, k => _ins(colGrid, k, c)); }
function addCircleCol(x, z, r) { const c = { circle: true, x, z, r }; _cells(x - r, x + r, z - r, z + r, k => _ins(colGrid, k, c)); }
// Paredes de un polígono (anillo CCW => normales hacia fuera)
function addPolyCol(r) {
  const n = r.length / 2;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, ax = r[i * 2], az = r[i * 2 + 1], bx = r[j * 2], bz = r[j * 2 + 1];
    const dx = bx - ax, dz = bz - az, l = Math.hypot(dx, dz); if (l < 0.05) continue;
    addSegCol(ax, az, bx, bz, dz / l, -dx / l);
  }
}
function resolveCircle(p, r) {
  let hit = false;
  const ci = Math.floor(p.x / CS), cj = Math.floor(p.z / CS);
  for (let a = ci - 1; a <= ci + 1; a++) for (let b = cj - 1; b <= cj + 1; b++) {
    const arr = colGrid.get(a + ',' + b); if (!arr) continue;
    for (const c of arr) {
      if (c.seg) {
        const dx = c.bx - c.ax, dz = c.bz - c.az, l2 = dx * dx + dz * dz;
        let t = ((p.x - c.ax) * dx + (p.z - c.az) * dz) / l2; t = t < 0 ? 0 : t > 1 ? 1 : t;
        const qx = c.ax + dx * t, qz = c.az + dz * t;
        const s = (p.x - qx) * c.nx + (p.z - qz) * c.nz; // distancia con signo (fuera > 0)
        const ex = p.x - qx, ez = p.z - qz, d = Math.hypot(ex, ez);
        if (d >= r) continue;
        if (s >= 0) { if (d > 1e-6) { p.x = qx + ex / d * r; p.z = qz + ez / d * r; } else { p.x = qx + c.nx * r; p.z = qz + c.nz * r; } }
        else if (t > 0 && t < 1) { p.x = qx + c.nx * r; p.z = qz + c.nz * r; }
        else continue;
        hit = true;
      } else if (c.circle) {
        const dx = p.x - c.x, dz = p.z - c.z, d = Math.hypot(dx, dz), m = c.r + r;
        if (d < m) { if (d > 1e-5) { p.x = c.x + dx / d * m; p.z = c.z + dz / d * m; } else p.x += m; hit = true; }
      } else {
        const cx = clamp(p.x, c.minX, c.maxX), cz = clamp(p.z, c.minZ, c.maxZ);
        const dx = p.x - cx, dz = p.z - cz, d2 = dx * dx + dz * dz;
        if (d2 < r * r) {
          if (d2 > 1e-8) { const d = Math.sqrt(d2); p.x = cx + dx / d * r; p.z = cz + dz / d * r; }
          else { const l = p.x - c.minX, rr = c.maxX - p.x, t = p.z - c.minZ, bt = c.maxZ - p.z, m = Math.min(l, rr, t, bt); if (m === l) p.x = c.minX - r; else if (m === rr) p.x = c.maxX + r; else if (m === t) p.z = c.minZ - r; else p.z = c.maxZ + r; }
          hit = true;
        }
      }
    }
  }
  if (p.x < BOUNDS.x0) { p.x = BOUNDS.x0; hit = true; } if (p.x > BOUNDS.x1) { p.x = BOUNDS.x1; hit = true; }
  if (p.z < BOUNDS.z0) { p.z = BOUNDS.z0; hit = true; } if (p.z > BOUNDS.z1) { p.z = BOUNDS.z1; hit = true; }
  return hit;
}
function pip(x, z, r) {
  let c = false; const n = r.length / 2;
  for (let i = 0, j = n - 1; i < n; j = i++) { const xi = r[i * 2], zi = r[i * 2 + 1], xj = r[j * 2], zj = r[j * 2 + 1]; if (((zi > z) !== (zj > z)) && (x < (xj - xi) * (z - zi) / (zj - zi) + xi)) c = !c; }
  return c;
}
// Altura del edificio que contiene el punto (0 si está en la calle)
function buildingHeightAt(x, z) {
  const arr = bldGrid.get(Math.floor(x / CS) + ',' + Math.floor(z / CS)); if (!arr) return 0;
  let h = 0; for (const b of arr) if (b.h > h && x >= b.bb[0] && x <= b.bb[1] && z >= b.bb[2] && z <= b.bb[3] && pip(x, z, b.r)) h = b.h;
  return h;
}
function pointInBuilding(x, z, y = 0) { const h = buildingHeightAt(x, z); return h > 0 && y < h + 0.5; }
function groundY(x, z) { return 0; }

// ---------- Barrios ----------
const ZONES = [['Ciutat Vella', 39.4745, -0.3768], ["L'Eixample", 39.4660, -0.3700], ['Russafa', 39.4615, -0.3745], ['Extramurs', 39.4700, -0.3880],
['El Pla del Real', 39.4762, -0.3600], ['Benimaclet', 39.4850, -0.3600], ['Algirós', 39.4735, -0.3470], ['Camins al Grau', 39.4640, -0.3500],
['Ciutat de les Arts', 39.4560, -0.3530], ['El Cabanyal', 39.4690, -0.3310], ['La Malva-rosa', 39.4790, -0.3280], ['La Trinitat', 39.4825, -0.3745],
['Campanar', 39.4805, -0.3890], ['Jardí del Túria', 39.4720, -0.3650], ['Mont-Olivet', 39.4560, -0.3650], ['El Grau', 39.4600, -0.3310]].map(z => Object.assign(ll(z[1], z[2]), { name: z[0] }));
function zoneName(x, z) { let b = ZONES[0], bd = 1e18; for (const q of ZONES) { const d = dist2(x, z, q.x, q.z); if (d < bd) { bd = d; b = q; } } return b.name; }

// ---------- Materiales ----------
const MAT = {}; let litTexture;
// Estado del modo realista (compartido con game.js)
const REAL = { night: { value: 0 }, orthoOn: { value: 1 }, mosaics: [] };
// Colores de fachada habituales en València (paleta del Gemelo Digital): crema, ocre, blanco roto, teja, gris piedra
// Paleta de dibujo: fachadas en tonos pastel vivos y tejados de colores
const TOON_WALLS = ['#fff1c9', '#ffd8b0', '#ffe9a8', '#cdeccf', '#cfe6ff', '#ffd1d6', '#e8dcff', '#fff8ec', '#ffcf9e', '#d8f1ef'];
const TOON_ROOFS = ['#e85b4f', '#3f7fd8', '#f2a33a', '#57b05a', '#9b62c9', '#e9774a', '#3aa6a0', '#d9475f'];
const FACADE_PALETTE = [[0.92, 0.86, 0.74], [0.86, 0.72, 0.54], [0.95, 0.93, 0.88], [0.80, 0.60, 0.46], [0.80, 0.79, 0.76], [0.90, 0.80, 0.66], [0.72, 0.68, 0.62], [0.96, 0.93, 0.84]];
const FACADE_COLORS = ['#f2d7a7', '#e9b48a', '#f4e1c1', '#d9a07b', '#f0c9c0', '#cfe0d8', '#f3e6a1', '#e8cfa8', '#c9d6e8', '#f6efe2', '#e7a98f', '#d7c4e0', '#ece6da', '#e3d3b8'];
function initMaterials() {
  const L = (c, o = {}) => new THREE.MeshLambertMaterial(Object.assign({ color: c }, o));
  MAT.roof = L('#b9674c'); MAT.roofGray = L('#9c9a96'); MAT.trim = L('#f4efe4'); MAT.stone = L('#d8c39a'); MAT.white = L('#f7f7f3');
  MAT.brick = L('#c47a50'); MAT.plaza = L('#e6d6c4'); MAT.dark = L('#2d3436'); MAT.blueTile = L('#2f6fb8'); MAT.glass = L('#2b4a6a'); MAT.sand = L('#efd9a2');
  MAT.water = new THREE.MeshLambertMaterial({ color: '#3aa8dc', transparent: true, opacity: 0.85 });
  MAT.vc = new THREE.MeshLambertMaterial({ vertexColors: true });
  MAT.vcWhite = new THREE.MeshLambertMaterial({ color: '#ffffff' });
  MAT.ground = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
  MAT.lampHead = new THREE.MeshLambertMaterial({ color: '#fff4cf', emissive: '#ffd27a', emissiveIntensity: 0 });
  MAT.mark = new THREE.MeshBasicMaterial({ color: '#f2f2f2', polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  litTexture = canvasTex(256, 256, (ctx) => {
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, 256, 256);
    for (let ux = 0; ux < 4; ux++) for (let uy = 0; uy < 4; uy++) if (srandFn() < 0.42) { ctx.fillStyle = srandFn() < 0.7 ? '#ffd27a' : '#bfe3ff'; ctx.fillRect(ux * 64 + 20, uy * 64 + 12, 24, 38); }
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, 8, 8);
  }, true);
  const facadeTex = canvasTex(256, 256, (ctx) => drawFacade(ctx, '#ffffff'), true);
  MAT.facadeStyl = new THREE.MeshLambertMaterial({ map: facadeTex, vertexColors: true, emissive: '#ffffff', emissiveMap: litTexture, emissiveIntensity: 0 });
  MAT.facades = [MAT.facadeStyl];
  REAL.mosaics = [new OrthoMosaic(15, 8), new OrthoMosaic(17, 10), new OrthoMosaic(19, 10)];
  MAT.facade = facadeMaterial(REAL.night);
  MAT.roofVC = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0 }); orthoProjected(MAT.roofVC, REAL.mosaics, REAL.orthoOn);
  MAT.veg = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.9 });
  initTextures(); if (TOON.on) initToonTextures();
  REAL.orthoOn.value = TOON.on ? 0 : 1;
  MAT.base = groundMaterial('paving', { scale: 2.4 });
  MAT.gr = { asphalt: groundMaterial('asphalt', { scale: 9 }), paving: groundMaterial('paving', { scale: 2.4 }), plaza: groundMaterial('plaza', { scale: 3.6 }), grass: groundMaterial('grass', { scale: 7, orthoAmt: 0.7 }), sand: groundMaterial('sand', { scale: 9 }) };
  MAT.gr.water = new THREE.MeshPhysicalMaterial({ color: 0x1d4f5f, roughness: 0.06, metalness: 0.1, normalMap: GFX.tex.water.normalMap, normalScale: new THREE.Vector2(0.5, 0.5), envMapIntensity: 1.3, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
  if (TOON.on) MAT.gr.water = new THREE.MeshStandardMaterial({ color: 0x45c1f5, map: GFX.tex.water.map, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
  MAT.gr.curb = new THREE.MeshStandardMaterial({ color: TOON.on ? 0xf4f1ea : 0xc2bdb4, roughness: 0.8 });
  MAT.gr.lines = new THREE.MeshStandardMaterial({ color: 0xe9e9e4, roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 });
  const zt = canvasTex(64, 16, (ctx) => { ctx.clearRect(0, 0, 64, 16); ctx.fillStyle = '#f0f0ea'; ctx.fillRect(0, 0, 34, 16); }, true);
  MAT.gr.zebra = new THREE.MeshStandardMaterial({ map: zt, alphaTest: 0.5, roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 });
  MAT.tlA = new THREE.MeshStandardMaterial({ color: 0x330000, emissive: 0xff2a1a, emissiveIntensity: 3 });
  MAT.tlB = new THREE.MeshStandardMaterial({ color: 0x002208, emissive: 0x18ff6a, emissiveIntensity: 0.1 });
  MAT.binMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.55 });
  MAT.trunk = new THREE.MeshStandardMaterial({ color: 0x5b4636, roughness: 0.95 });
  MAT.crown = new THREE.MeshStandardMaterial({ roughness: 0.9, flatShading: true });
}
function drawFacade(ctx, wall) {
  ctx.fillStyle = wall; ctx.fillRect(0, 0, 256, 256);
  for (let ux = 0; ux < 4; ux++) for (let uy = 0; uy < 4; uy++) {
    const x = ux * 64, y = uy * 64;
    ctx.fillStyle = 'rgba(0,0,0,0.07)'; ctx.fillRect(x, y + 60, 64, 4);
    ctx.fillStyle = 'rgba(255,255,255,1)'; ctx.fillRect(x + 16, y + 8, 32, 46);
    ctx.fillStyle = '#34485c'; ctx.fillRect(x + 20, y + 12, 24, 38);
    ctx.fillStyle = 'rgba(160,200,230,0.35)'; ctx.fillRect(x + 22, y + 14, 8, 16);
    if (srandFn() < 0.55) {
      const hh = 8 + srandFn() * 30; ctx.fillStyle = srandFn() < 0.5 ? '#4f7f58' : '#7c6a58'; ctx.fillRect(x + 20, y + 12, 24, hh);
      ctx.fillStyle = 'rgba(0,0,0,0.25)'; for (let s = y + 15; s < y + 12 + hh; s += 4) ctx.fillRect(x + 20, s, 24, 1);
    }
    if (uy !== 3 && (uy % 2 === 0 || srandFn() < 0.35)) {
      ctx.fillStyle = 'rgba(0,0,0,0.18)'; ctx.fillRect(x + 10, y + 54, 44, 3);
      ctx.fillStyle = '#2a2a2a'; ctx.fillRect(x + 10, y + 40, 44, 2);
      for (let k = 0; k <= 8; k++) ctx.fillRect(x + 10 + k * 5.4, y + 40, 1.5, 14);
      if (srandFn() < 0.4) { ctx.fillStyle = '#d64545'; ctx.beginPath(); ctx.arc(x + 14, y + 38, 3, 0, TAU); ctx.fill(); ctx.fillStyle = '#4a9a3a'; ctx.fillRect(x + 11, y + 38, 7, 3); }
    }
  }
  ctx.fillStyle = wall; ctx.fillRect(0, 0, 8, 8); // píxel liso para fachadas sin ventanas
}

// ---------- Geometrías reutilizables ----------
const GEO = {};
function initGeometries() {
  const palm = [P(new THREE.CylinderGeometry(0.22, 0.38, 9, 5), '#8b6b4a', M(0, 4.5, 0))];
  for (let k = 0; k < 8; k++) {
    const a = k * TAU / 8;
    const m = new THREE.Matrix4().makeTranslation(0, 9, 0).multiply(new THREE.Matrix4().makeRotationY(a)).multiply(new THREE.Matrix4().makeRotationX(0.5 + (k % 2) * 0.25)).multiply(new THREE.Matrix4().makeTranslation(0, 0, 2.1));
    palm.push(P(new THREE.PlaneGeometry(0.9, 4.4).rotateX(-Math.PI / 2), k % 2 ? '#3e8e3a' : '#4fa244', m));
  }
  GEO.palm = mergeColored(palm);
  const orange = [P(new THREE.CylinderGeometry(0.14, 0.2, 1.5, 6), '#7a5a3a', M(0, 0.75, 0)), P(new THREE.IcosahedronGeometry(1.45, 0), '#2f7d32', M(0, 2.3, 0, 0, 0, 0, 1, 0.9, 1))];
  for (let k = 0; k < 7; k++) { const a = k * 2.4, e = (k % 3) * 0.4 - 0.2; orange.push(P(new THREE.OctahedronGeometry(0.18, 0), '#ff8c1a', M(Math.cos(a) * 1.3 * Math.cos(e), 2.3 + Math.sin(e) * 1.2, Math.sin(a) * 1.3 * Math.cos(e)))); }
  GEO.orangeTree = mergeColored(orange);
  GEO.tree = mergeColored([P(new THREE.CylinderGeometry(0.25, 0.35, 3.5, 5), '#6e5640', M(0, 1.75, 0)), P(new THREE.IcosahedronGeometry(2.7, 0), '#4f9a3a', M(0, 4.6, 0)), P(new THREE.IcosahedronGeometry(1.9, 0), '#5fae46', M(0.9, 5.6, 0.5, 0.5, 0.3, 0))]);
  GEO.lamp = mergeColored([P(new THREE.CylinderGeometry(0.08, 0.13, 7, 6), '#2d3436', M(0, 3.5, 0)), P(new THREE.BoxGeometry(1.4, 0.1, 0.1), '#2d3436', M(-0.65, 7, 0))]);
  GEO.lampHead = new THREE.BoxGeometry(0.6, 0.22, 0.4); GEO.lampHead.translate(-1.3, 6.9, 0);
  GEO.bench = mergeColored([P(new THREE.BoxGeometry(2, 0.12, 0.6), '#9b6b3e', M(0, 0.5, 0)), P(new THREE.BoxGeometry(2, 0.5, 0.1), '#9b6b3e', M(0, 0.85, -0.28)), P(new THREE.BoxGeometry(0.1, 0.5, 0.5), '#333', M(-0.85, 0.25, 0)), P(new THREE.BoxGeometry(0.1, 0.5, 0.5), '#333', M(0.85, 0.25, 0))]);
  GEO.umbrella = mergeColored([P(new THREE.CylinderGeometry(0.05, 0.05, 2.4, 5), '#eeeeee', M(0, 1.2, 0)), P(new THREE.ConeGeometry(1.7, 0.6, 10), '#ffffff', M(0, 2.4, 0))]);
  GEO.towel = new THREE.BoxGeometry(1, 0.04, 1.9);
  GEO.table = mergeColored([P(new THREE.CylinderGeometry(0.6, 0.6, 0.06, 10), '#f0f0f0', M(0, 0.8, 0)), P(new THREE.CylinderGeometry(0.05, 0.05, 0.8, 5), '#555', M(0, 0.4, 0)), P(new THREE.BoxGeometry(0.45, 0.45, 0.45), '#2e86de', M(0.9, 0.23, 0)), P(new THREE.BoxGeometry(0.45, 0.45, 0.45), '#2e86de', M(-0.9, 0.23, 0))]);
  GEO.dash = new THREE.BoxGeometry(0.25, 0.02, 3);
  GEO.tlPole = mergeColored([P(new THREE.CylinderGeometry(0.07, 0.09, 3.4, 8), '#2b2d2f', M(0, 1.7, 0)), P(new THREE.BoxGeometry(0.32, 0.95, 0.26), '#1d1f21', M(0, 3.2, 0)), P(new THREE.BoxGeometry(0.36, 0.06, 0.3), '#1d1f21', M(0, 3.7, 0))]);
  GEO.tlRed = new THREE.SphereGeometry(0.085, 10, 8).translate(0, 3.46, 0.14);
  GEO.tlGreen = new THREE.SphereGeometry(0.085, 10, 8).translate(0, 2.94, 0.14);
  GEO.bin = new THREE.RoundedBoxGeometry(1.4, 1.35, 1.05, 2, 0.1).translate(0, 0.68, 0);
  GEO.merlon = new THREE.BoxGeometry(1, 1.2, 1);
  GEO.flower = mergeColored([P(new THREE.BoxGeometry(1.6, 0.5, 1.6), '#a57c52', M(0, 0.25, 0)), P(new THREE.SphereGeometry(0.75, 7, 5), '#3f8f3a', M(0, 0.8, 0, 0, 0, 0, 1, 0.6, 1)), P(new THREE.SphereGeometry(0.2, 5, 4), '#e84a5f', M(0.3, 1.1, 0.2)), P(new THREE.SphereGeometry(0.2, 5, 4), '#f9d342', M(-0.3, 1.05, -0.1))]);
}

// ---------- Trozos de ciudad (chunks) ----------
const CHUNK = 250;
function makeBuf() { return { p: [], n: [], c: [], u: [] }; }
function pushV(b, x, y, z, nx, ny, nz, col, u, v) { b.p.push(x, y, z); b.n.push(nx, ny, nz); b.c.push(col.r, col.g, col.b); if (u !== undefined) b.u.push(u, v); }
// Triángulos en el plano con la cara hacia arriba
function flatPoly(b, r, y, col) {
  const n = r.length / 2; if (n < 3) return;
  const pts = []; for (let i = 0; i < n; i++) pts.push(new THREE.Vector2(r[i * 2], r[i * 2 + 1]));
  let tris; try { tris = THREE.ShapeUtils.triangulateShape(pts, []); } catch (e) { return; }
  for (const t of tris) {
    let [a, c2, d] = t; const A = pts[a], B = pts[c2], C = pts[d];
    if ((B.y - A.y) * (C.x - A.x) - (B.x - A.x) * (C.y - A.y) < 0) [c2, d] = [d, c2];
    for (const k of [a, c2, d]) pushV(b, pts[k].x, y, pts[k].y, 0, 1, 0, col);
  }
}
function ribbon(b, pts, w, y, col) { // calle: tiras + discos en las uniones
  const h = w / 2;
  for (let i = 0; i + 3 < pts.length; i += 2) {
    const ax = pts[i], az = pts[i + 1], bx = pts[i + 2], bz = pts[i + 3];
    const dx = bx - ax, dz = bz - az, l = Math.hypot(dx, dz); if (l < 0.01) continue;
    const ox = -dz / l * h, oz = dx / l * h;
    // cuadrilátero (a-o, a+o, b+o, b-o), cara arriba
    const q = [[ax - ox, az - oz], [bx - ox, bz - oz], [bx + ox, bz + oz], [ax + ox, az + oz]];
    const tri = (p0, p1, p2) => { if ((p1[1] - p0[1]) * (p2[0] - p0[0]) - (p1[0] - p0[0]) * (p2[1] - p0[1]) < 0) [p1, p2] = [p2, p1]; for (const p of [p0, p1, p2]) pushV(b, p[0], y, p[1], 0, 1, 0, col); };
    tri(q[0], q[1], q[2]); tri(q[0], q[2], q[3]);
  }
  for (let i = 2; i + 3 < pts.length; i += 2) { // juntas interiores
    const cx = pts[i], cz = pts[i + 1], S = 8;
    for (let k = 0; k < S; k++) {
      const a0 = k / S * TAU, a1 = (k + 1) / S * TAU;
      pushV(b, cx, y, cz, 0, 1, 0, col); pushV(b, cx + Math.cos(a1) * h, y, cz + Math.sin(a1) * h, 0, 1, 0, col); pushV(b, cx + Math.cos(a0) * h, y, cz + Math.sin(a0) * h, 0, 1, 0, col);
    }
  }
}
function signedArea(r) { let a = 0; const n = r.length / 2; for (let i = 0; i < n; i++) { const j = (i + 1) % n; a += r[i * 2] * r[j * 2 + 1] - r[j * 2] * r[i * 2 + 1]; } return a / 2; }
function bufToGeo(b, uvName = 'uv') {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(b.p, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(b.n, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(b.c, 3));
  if (b.u.length) g.setAttribute(uvName, new THREE.Float32BufferAttribute(b.u, 2));
  if (b.hh && b.hh.length) g.setAttribute('fheight', new THREE.Float32BufferAttribute(b.hh, 1));
  g.computeBoundingSphere(); return g;
}

// ---------- Construcción ----------
const POI = {};
function buildWorld(scene, onProgress) {
  initMaterials(); initGeometries();
  const inst = new Instancer();
  const root = new THREE.Group(); scene.add(root);
  const world = { root, labels: [], chunks: [], groundMeshes: [], wallMeshes: [] };
  const chunks = new Map();
  const chunk = (x, z) => { const k = Math.floor(x / CHUNK) + ',' + Math.floor(z / CHUNK); let c = chunks.get(k); if (!c) { c = { walls: makeBuf(), roofs: makeBuf(), ground: makeBuf() }; chunks.set(k, c); } return c; };
  const C = (h) => new THREE.Color(h);
  const ckey = (x, z) => Math.floor(x / 500) + ',' + Math.floor(z / 500);

  // Suelo base (aceras/pavimento)
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(BOUNDS.x1 - BOUNDS.x0 + 6000, BOUNDS.z1 - BOUNDS.z0 + 6000), MAT.base);
  ground.rotation.x = -Math.PI / 2; ground.position.set((BOUNDS.x0 + BOUNDS.x1) / 2, 0, (BOUNDS.z0 + BOUNDS.z1) / 2); ground.receiveShadow = true; root.add(ground);

  // ---- Monumentos propios: zonas donde se quitan los edificios de OSM ----
  const L = {
    micalet: ll(39.47532, -0.37562), serranos: ll(39.47924, -0.37603), toros: ll(39.46645, -0.37570), mercat: ll(39.47365, -0.37900),
    ajuntament: ll(39.46985, -0.37645), hemisferic: ll(39.45667, -0.35388), palau: ll(39.45808, -0.35592), museu: ll(39.45558, -0.35185),
    gulliver: ll(39.46256, -0.35941), reina: ll(39.47440, -0.37580), santaCatalina: ll(39.47480, -0.37660), virgen: ll(39.47618, -0.37520),
    beachN: ll(39.48000, -0.32350), beachS: ll(39.46700, -0.32330), chiringuito: ll(39.47450, -0.32400), orxBeach: ll(39.47740, -0.32520),
  };
  POI.L = L;
  { // centrar la Plaça de Bous sobre la huella real de OSM (el edificio grande y redondo más cercano)
    let best = null, ba = 0;
    for (const b of D.b) { const r = dm(b, 2), n = r.length / 2; if (n < 12) continue; let cx = 0, cz = 0; for (let i = 0; i < n; i++) { cx += r[i * 2]; cz += r[i * 2 + 1]; } cx /= n; cz /= n; if (dist2(cx, cz, L.toros.x, L.toros.z) > 90 * 90) continue; const a = Math.abs(signedArea(r)); if (a > ba && a > 1200) { ba = a; best = { x: cx, z: cz, r: Math.sqrt(a / Math.PI) }; } }
    if (best) { L.toros = { x: best.x, z: best.z }; L.torosR = best.r; }
  }
  const ARTS_ANG = Math.atan2(-(L.museu.z - L.palau.z), L.museu.x - L.palau.x); // rotación del eje de la Ciutat de les Arts
  const excl = [
    { c: L.toros, r: (L.torosR || 26) + 6 }, { c: L.serranos, r: 20 }, { c: L.micalet, r: 6 },
    { c: L.hemisferic, r: 70 }, { c: L.palau, r: 95 }, { c: L.museu, r: 115 }, { c: L.gulliver, r: 45 },
  ];
  const excluded = (x, z) => excl.some(e => dist2(x, z, e.c.x, e.c.z) < e.r * e.r);

  // ---- Edificios ----
  const roofA = C('#b9674c'), roofB = C('#a9a39a'), roofC = C('#c9b9a0');
  let seed = 1;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  world.mercat = null;
  for (const b of D.b) {
    const h = b[0] / 10, kind = b[1];
    let r = dm(b, 2);
    const n = r.length / 2; if (n < 3) continue;
    let cx = 0, cz = 0; for (let i = 0; i < n; i++) { cx += r[i * 2]; cz += r[i * 2 + 1]; } cx /= n; cz /= n;
    if (excluded(cx, cz)) continue;
    if (signedArea(r) < 0) { const rr = []; for (let i = n - 1; i >= 0; i--) rr.push(r[i * 2], r[i * 2 + 1]); r = rr; }
    const ch = chunk(cx, cz);
    let wall;
    if (kind === 2 || kind === 4) wall = C('#d8c39a').offsetHSL(0, 0, (rnd() - 0.5) * 0.06);
    else if (kind === 3) wall = C('#c98a5a');
    else if (TOON.on) wall = C(TOON_WALLS[Math.floor(rnd() * TOON_WALLS.length)]);
    else { const f = FACADE_PALETTE[Math.floor(rnd() * FACADE_PALETTE.length)]; wall = new THREE.Color().setRGB(f[0], f[1], f[2], THREE.SRGBColorSpace); }
    const windows = kind === 0 && h > 4;
    let u = 0;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, ax = r[i * 2], az = r[i * 2 + 1], bx = r[j * 2], bz = r[j * 2 + 1];
      const dx = bx - ax, dz = bz - az, l = Math.hypot(dx, dz); if (l < 0.05) continue;
      const nx = dz / l, nz = -dx / l;
      const u0 = u, u1 = u + l, v1 = windows ? h : -100, v0 = windows ? 0 : -100;
      const V = (x, y, z, uu, vv) => { pushV(ch.walls, x, y, z, nx, 0, nz, wall, uu, vv); (ch.walls.hh || (ch.walls.hh = [])).push(h); };
      V(ax, 0, az, u0, v0); V(bx, h, bz, u1, v1); V(bx, 0, bz, u1, v0);
      V(ax, 0, az, u0, v0); V(ax, h, az, u0, v1); V(bx, h, bz, u1, v1);
      u += l;
    }
    const roof = TOON.on ? C(TOON_ROOFS[Math.floor(rnd() * TOON_ROOFS.length)]) : h < 9 ? roofA : (rnd() < 0.7 ? roofB : roofC);
    flatPoly(ch.roofs, r, h, roof);
    addPolyCol(r);
    let minX = 1e9, maxX = -1e9, minZ = 1e9, maxZ = -1e9;
    for (let i = 0; i < n; i++) { minX = Math.min(minX, r[i * 2]); maxX = Math.max(maxX, r[i * 2]); minZ = Math.min(minZ, r[i * 2 + 1]); maxZ = Math.max(maxZ, r[i * 2 + 1]); }
    const rec = { r, h, bb: [minX, maxX, minZ, maxZ], kind, cx, cz };
    _cells(minX, maxX, minZ, maxZ, k => _ins(bldGrid, k, rec));
    if (kind === 3 && (!world.mercat || (maxX - minX) * (maxZ - minZ) > world.mercat.area)) world.mercat = { x: cx, z: cz, h, area: (maxX - minX) * (maxZ - minZ) };
  }

  // ---- Suelo urbano con materiales PBR (asfalto, baldosa, losas, césped, arena, agua) ----
  const gb = (x, z, name) => { const c = chunk(x, z); c.gr = c.gr || {}; return c.gr[name] || (c.gr[name] = makeBuf()); };
  const WHITE = new THREE.Color(1, 1, 1);
  const flat2 = (list, y, name) => { for (const a of list) { const r = dm(a); if (r.length < 6) continue; const n = r.length / 2; let cx = 0, cz = 0; for (let i = 0; i < n; i++) { cx += r[i * 2]; cz += r[i * 2 + 1]; } flatPoly(gb(cx / n, cz / n, name), r, y, WHITE); } };
  flat2(D.s, 0.02, 'sand'); flat2(D.p, 0.03, 'plaza'); flat2(D.g, 0.05, 'grass'); flat2(D.w, 0.08, 'water');
  // cruces: vértices compartidos por varias calles con coches
  const useCount = new Map(), vkey = (x, z) => Math.round(x * 10) + ',' + Math.round(z * 10);
  for (const w of D.r) if (w[0] <= 6) { const seen = new Set(); for (let i = 5; i < w.length; i += 2) { const k = w[i] + ',' + w[i + 1]; if (seen.has(k)) continue; seen.add(k); useCount.set(k, (useCount.get(k) || 0) + 1); } }
  const isNode = (x, z) => (useCount.get(vkey(x, z)) || 0) > 1;
  // cuadrilátero vertical/horizontal con normal dada (corrige el orden si hace falta)
  const quadN = (b, p0, p1, p2, p3, n) => {
    const tri = (a, c, d) => { const ux = c[0] - a[0], uy = c[1] - a[1], uz = c[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2]; const cx = uy * vz - uz * vy, cy = uz * vx - ux * vz, cz = ux * vy - uy * vx; if (cx * n[0] + cy * n[1] + cz * n[2] < 0) [c, d] = [d, c]; for (const p of [a, c, d]) pushV(b, p[0], p[1], p[2], n[0], n[1], n[2], WHITE, p[3] || 0, p[4] || 0); };
    tri(p0, p1, p2); tri(p0, p2, p3);
  };
  const flatQuad = (b, cx, cz, dx, dz, along0, along1, off0, off1, y, uvAcross) => { // tramo de calle entre "along" y "off" (desplazamiento lateral)
    const rx = -dz, rz = dx, P_ = (a, o, u, v) => [cx + dx * a + rx * o, y, cz + dz * a + rz * o, u, v];
    quadN(b, P_(along0, off0, uvAcross ? 0 : 0, 0), P_(along1, off0, 0, 1), P_(along1, off1, uvAcross || 0, 1), P_(along0, off1, uvAcross || 0, 0), [0, 1, 0]);
  };
  let nCross = 0;
  for (const w of D.r) {
    const cls = w[0], width = w[2] / 10, pts = dm(w, 5), oneway = w[1] !== 0;
    if (pts.length < 4) continue;
    const mid = Math.floor(pts.length / 4) * 2, car = cls <= 6;
    ribbon(gb(pts[mid], pts[mid + 1], car ? 'asphalt' : 'paving'), pts, width, car ? 0.07 : 0.04, WHITE);
    if (cls > 4) continue;
    let acc = 0, lampAcc = 12 + (w[3] % 10), binAcc = 30 + (w[3] % 40);
    const nodeR = Math.max(6.5, width * 0.8);
    for (let i = 0; i + 3 < pts.length; i += 2) {
      const ax = pts[i], az = pts[i + 1], bx = pts[i + 2], bz = pts[i + 3], dx0 = bx - ax, dz0 = bz - az, l = Math.hypot(dx0, dz0); if (l < 0.01) continue;
      const dx = dx0 / l, dz = dz0 / l, ang = Math.atan2(dx, dz), nA = isNode(ax, az), nB = isNode(bx, bz);
      const a0 = nA ? Math.min(l, nodeR) : 0, a1 = nB ? Math.max(0, l - nodeR) : l;
      const lb = gb(ax, az, 'lines'), cb = gb(ax, az, 'curb');
      if (a1 - a0 > 0.5) {
        // bordillos a ambos lados
        for (const s of [-1, 1]) {
          const o0 = s * width / 2, o1 = s * (width / 2 + 0.3), rx = -dz, rz = dx;
          const P_ = (a, o, y) => [ax + dx * a + rx * o, y, az + dz * a + rz * o];
          quadN(cb, P_(a0, o0, 0.2), P_(a1, o0, 0.2), P_(a1, o1, 0.2), P_(a0, o1, 0.2), [0, 1, 0]);
          quadN(cb, P_(a0, o0, 0.05), P_(a1, o0, 0.05), P_(a1, o0, 0.2), P_(a0, o0, 0.2), [-rx * s, 0, -rz * s]);
        }
        // líneas de borde y central discontinua
        if (cls <= 3 && width >= 7) for (const s of [-1, 1]) flatQuad(lb, ax, az, dx, dz, a0, a1, s * (width / 2 - 0.55), s * (width / 2 - 0.4), 0.09);
        if (!oneway && width >= 7) { for (let s = a0 + ((6 - (acc + a0) % 6) % 6); s < a1 - 0.5; s += 6) flatQuad(lb, ax, az, dx, dz, s, Math.min(a1, s + 3), -0.08, 0.08, 0.09); }
        else if (oneway && width >= 10) { for (const lane of [-1, 1]) for (let s = a0 + ((6 - (acc + a0) % 6) % 6); s < a1 - 0.5; s += 6) flatQuad(lb, ax, az, dx, dz, s, Math.min(a1, s + 3), lane * width / 6 - 0.07, lane * width / 6 + 0.07, 0.09); }
      }
      // pasos de cebra junto a los cruces
      if (width >= 5.5) for (const [isN, at] of [[nA, a0], [nB, a1]]) if (isN && l > nodeR * 1.5) {
        const zb = gb(ax, az, 'zebra'), c0 = isN === nA && at === a0 ? at - 0.2 : at - 3.2;
        flatQuad(zb, ax, az, dx, dz, c0, c0 + 3, -width / 2 + 0.4, width / 2 - 0.4, 0.095, (width - 0.8) / 1.0); nCross++;
        // semáforo en avenidas
        if (cls <= 2) {
          const side = isN === nA && at === a0 ? -1 : 1, rx = -dz, rz = dx, o = (width / 2 + 0.7) * side;
          const tx = ax + dx * (c0 + 1.5) + rx * o, tz = az + dz * (c0 + 1.5) + rz * o;
          if (buildingHeightAt(tx, tz) === 0) { const m = M(tx, 0, tz, 0, ang + (side < 0 ? Math.PI : 0), 0); inst.add(GEO.tlPole, MAT.vc, m, null, true, ckey(tx, tz)); inst.add(GEO.tlRed, MAT.tlA, m, null, false, ckey(tx, tz)); inst.add(GEO.tlGreen, MAT.tlB, m, null, false, ckey(tx, tz)); }
        }
      }
      // farolas
      for (let s = lampAcc; s < l; s += 38) {
        const side = (Math.floor((acc + s) / 38) % 2) ? 1 : -1, off = width / 2 + 0.9;
        const x = ax + dx * s - dz * off * side, z = az + dz * s + dx * off * side;
        if (buildingHeightAt(x, z) > 0) continue;
        const m = M(x, 0, z, 0, ang + (side > 0 ? Math.PI / 2 : -Math.PI / 2), 0);
        inst.add(GEO.lamp, MAT.vc, m, null, false, ckey(x, z)); inst.add(GEO.lampHead, MAT.lampHead, m, null, false, ckey(x, z));
      }
      lampAcc = (lampAcc - l) % 38; if (lampAcc < 0) lampAcc += 38;
      // contenedores de basura (gris, amarillo, azul, verde) junto al bordillo
      if (cls >= 3) for (let s = binAcc; s < l - 3; s += 110) {
        const off = width / 2 - 0.9, x = ax + dx * s - dz * off, z = az + dz * s + dx * off;
        if (s < a0 + 3 || s > a1 - 3 || buildingHeightAt(x, z) > 0) continue;
        ['#5a5e5a', '#f2c40c', '#1d5fae', '#2f7d3a'].forEach((col, k) => inst.add(GEO.bin, MAT.binMat, M(x + dx * (k - 1.5) * 1.6, 0.07, z + dz * (k - 1.5) * 1.6, 0, ang, 0), col, true, ckey(x, z)));
      }
      binAcc = (binAcc - l) % 110; if (binAcc < 0) binAcc += 110;
      acc += l;
    }
  }
  world.crossings = nCross;

  // ---- Mar (desde la línea de costa) ----
  buildSea(world, root);

  // ---- Árboles: inventario municipal (altura, copa y tipo reales), como en el Gemelo Digital ----
  const TREES = window.VLC_TREES;
  const nearLandmark = (x, z) => excluded(x, z) && dist2(x, z, L.gulliver.x, L.gulliver.z) > 2025;
  if (TREES && TREES.length) {
    GEO.trunk = new THREE.CylinderGeometry(0.5, 0.65, 1, 6, 1, true).translate(0, 0.5, 0);
    GEO.crownCards = crownCards(); GEO.palmTrunk = palmGeometry(); GEO.palmFronds = palmFronds();
    GEO.toonCrown = THREE.mergeGeometries([new THREE.IcosahedronGeometry(0.5, 2), new THREE.IcosahedronGeometry(0.32, 2).translate(0.28, 0.18, 0.1), new THREE.IcosahedronGeometry(0.3, 2).translate(-0.25, 0.12, -0.15), new THREE.IcosahedronGeometry(0.28, 2).translate(0.05, 0.3, -0.25)]);
    MAT.toonLeaf = new THREE.MeshStandardMaterial({ color: 0xffffff });
    const leafMat = (k) => new THREE.MeshStandardMaterial({ map: leafTexture(k), alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.85, metalness: 0 });
    MAT.leafBroad = leafMat('broad'); MAT.leafConifer = leafMat('conifer'); MAT.leafPalm = leafMat('palm');
    MAT.palmTrunk = new THREE.MeshStandardMaterial({ color: 0x8a7558, roughness: 0.95 });
    const col = new THREE.Color();
    for (let i = 0; i < TREES.length; i += 5) {
      const kind = TREES[i], h = TREES[i + 1] / 10, cr = TREES[i + 2] / 10, x = TREES[i + 3] / 10, z = TREES[i + 4] / 10, k = i / 5;
      if (nearLandmark(x, z) || buildingHeightAt(x, z) > 0) continue;
      const ck = ckey(x, z), rot = (k * 2.399) % TAU, tint = 0.85 + ((k * 0.37) % 1) * 0.3;
      if (kind === 2) {
        const th = h * 0.92, fs = clamp(cr / 4.2, 0.8, 1.4);
        inst.add(GEO.palmTrunk, MAT.palmTrunk, M(x, 0, z, ((k * 0.13) % 0.12) - 0.06, rot, 0, 1, th, 1), null, true, ck);
        inst.add(GEO.palmFronds, MAT.leafPalm, M(x, th, z, 0, rot, 0, fs, fs, fs), col.setRGB(tint, tint, tint * 0.95).clone(), true, ck);
        continue;
      }
      if (kind === 3) { const sc = Math.max(0.8, h / 3.4); inst.add(GEO.orangeTree, MAT.veg, M(x, 0, z, 0, rot, 0, sc, sc, sc), null, true, ck); continue; }
      const trunkH = h * (kind === 1 ? 0.25 : 0.42), trunkR = 0.12 + h * 0.012;
      inst.add(GEO.trunk, MAT.trunk, M(x, 0, z, 0, 0, 0, trunkR, trunkH + 1, trunkR), null, true, ck);
      const crownH = Math.max(2, h - trunkH), lm = kind === 1 ? MAT.leafConifer : MAT.leafBroad;
      col.setRGB(tint * 0.95, tint, tint * 0.9);
      if (TOON.on) { // copa redonda de dibujo animado
        col.setHSL(0.27 + ((k * 0.618) % 1) * 0.06, 0.62, 0.42 + ((k * 0.37) % 1) * 0.1);
        inst.add(GEO.toonCrown, MAT.toonLeaf, M(x, trunkH + crownH * 0.5, z, 0, rot, 0, cr * 1.05, crownH * 1.05, cr * 1.05), col.clone(), true, ck);
        continue;
      }
      inst.add(GEO.crownCards, lm, M(x, trunkH + crownH * 0.5, z, 0, rot, 0, cr * 1.15, crownH * 1.1, cr * 1.15), col.clone(), true, ck);
      if (h > 6) inst.add(GEO.crownCards, lm, M(x + Math.cos(rot) * cr * 0.15, trunkH + crownH * 0.62, z + Math.sin(rot) * cr * 0.15, 0, rot + 0.8, 0, cr * 0.8, crownH * 0.75, cr * 0.8), col.clone().multiplyScalar(1.08), true, ck);
    }
  } else {
    for (let i = 0; i < D.t.length; i += 3) {
      const k = D.t[i], x = D.t[i + 1] / 10, z = D.t[i + 2] / 10;
      if (nearLandmark(x, z)) continue;
      const g = k === 1 ? GEO.palm : k === 2 ? GEO.orangeTree : GEO.tree;
      inst.add(g, MAT.veg, M(x, 0, z, 0, (i * 7.13) % TAU, 0, 1, 0.85 + (i % 7) * 0.05, 1), null, true, ckey(x, z));
    }
  }

  // ---- Monumentos ----
  const label = (text, x, y, z, bg, scale = 1) => { const l = makeLabel(text, bg, '#fff', scale); l.position.set(x, y, z); root.add(l); world.labels.push(l); return l; };
  buildMicalet(root, L.micalet, label);
  const vh = buildingHeightAt(L.virgen.x, L.virgen.z) || 18;
  const dome = new THREE.Mesh(new THREE.SphereGeometry(7, 20, 10, 0, TAU, 0, Math.PI / 2), MAT.blueTile); dome.position.set(L.virgen.x, vh + 3, L.virgen.z); dome.castShadow = true; root.add(dome);
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(7, 7, 3.2, 12), MAT.stone); drum.position.set(L.virgen.x, vh + 1.5, L.virgen.z); root.add(drum);
  buildSerranos(root, inst, L.serranos, label);
  buildToros(root, L.toros, label, L.torosR);
  if (world.mercat) {
    const m = world.mercat, d = new THREE.Mesh(new THREE.SphereGeometry(10, 22, 12, 0, TAU, 0, Math.PI / 2), MAT.blueTile); d.position.set(m.x, m.h, m.z); d.castShadow = true; root.add(d);
    const lan = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.4, 4, 8), MAT.white); lan.position.set(m.x, m.h + 11.5, m.z); root.add(lan);
    const parrot = new THREE.Mesh(new THREE.BoxGeometry(0.8, 1.2, 1.8), new THREE.MeshLambertMaterial({ color: '#27ae60' })); parrot.position.set(m.x, m.h + 14.2, m.z); root.add(parrot);
    label('Mercat Central', m.x, m.h + 20, m.z, 'rgba(142,68,173,0.9)');
  }
  // Plaça de l'Ajuntament + falla
  const pa = findOpen(L.ajuntament.x, L.ajuntament.z, 6);
  const falla = buildFalla(); falla.scale.setScalar(1.4); falla.position.set(pa.x, 0.1, pa.z); root.add(falla);
  addCircleCol(pa.x, pa.z, 5.8); world.falla = falla; world.fallaScale = 1.4; POI.falla = { x: pa.x, z: pa.z }; POI.plaza = { x: pa.x, z: pa.z };
  label("Plaça de l'Ajuntament", pa.x, 26, pa.z, 'rgba(142,68,173,0.9)');
  // Ciutat de les Arts i les Ciències
  buildArts(root, L, ARTS_ANG, label);
  POI.gulliver = { x: L.gulliver.x, z: L.gulliver.z, ang: ARTS_ANG };
  label('Parc Gulliver', L.gulliver.x, 22, L.gulliver.z, 'rgba(46,134,222,0.9)');
  // Paelleria a la Plaça de la Reina
  const pr = findOpen(L.reina.x, L.reina.z, 9);
  world.paellaSign = buildPaelleria(root, inst, pr.x, pr.z, label);
  POI.paellaEat = { x: pr.x, z: pr.z + 4 }; POI.paellaJob = findOpen(pr.x - 14, pr.z + 4, 2.5);
  // Orxateries
  POI.horchata = [];
  for (const [p, name] of [[L.santaCatalina, 'Orxateria Santa Caterina'], [L.orxBeach, 'Orxateria de la Platja']]) {
    const q = findOpen(p.x, p.z, 5); buildKiosk(root, inst, q.x, q.z, name, label); POI.horchata.push({ x: q.x, z: q.z + 4 });
  }
  const ch = findOpen(L.chiringuito.x, L.chiringuito.z, 7);
  buildKiosk(root, inst, ch.x, ch.z, 'Xiringuito', label, '#ff7f11'); POI.chiringuito = { x: ch.x, z: ch.z + 4 };
  // Playa: sombrillas
  const beachRings = D.s.map(dm).filter(r => r.length >= 6);
  for (const r of beachRings) {
    const n = r.length / 2, area = Math.abs(signedArea(r)); if (area < 2000) continue;
    let minX = 1e9, maxX = -1e9, minZ = 1e9, maxZ = -1e9; for (let i = 0; i < n; i++) { minX = Math.min(minX, r[i * 2]); maxX = Math.max(maxX, r[i * 2]); minZ = Math.min(minZ, r[i * 2 + 1]); maxZ = Math.max(maxZ, r[i * 2 + 1]); }
    for (let t = 0, got = 0; t < area / 60 && got < 220; t++) {
      const x = minX + rnd() * (maxX - minX), z = minZ + rnd() * (maxZ - minZ); if (!pip(x, z, r)) continue;
      const c = ['#e74c3c', '#f1c40f', '#3498db', '#ffffff', '#2ecc71', '#ff7f11'][Math.floor(rnd() * 6)];
      inst.add(GEO.umbrella, MAT.vc, M(x, 0.05, z, rnd() * 0.2 - 0.1, 0, rnd() * 0.2 - 0.1), c);
      inst.add(GEO.towel, MAT.vcWhite, M(x + 1.2, 0.08, z + 0.5, 0, rnd() - 0.5, 0), ['#ff6fa8', '#1abc9c', '#f39c12', '#9b59b6'][Math.floor(rnd() * 4)], false);
      got++;
    }
  }
  world.beachRings = beachRings;
  label('Platja de la Malva-rosa', L.beachN.x, 12, L.beachN.z, 'rgba(41,128,185,0.95)');

  // ---- Generar mallas por trozos ----
  for (const c of chunks.values()) {
    const g = new THREE.Group();
    if (c.walls.p.length) { const m = new THREE.Mesh(bufToGeo(c.walls, 'facade'), MAT.facade); world.wallMeshes.push(m); m.castShadow = true; m.receiveShadow = true; g.add(m); }
    if (c.roofs.p.length) { const m = new THREE.Mesh(bufToGeo(c.roofs), MAT.roofVC); m.receiveShadow = true; m.castShadow = true; g.add(m); }
    if (c.ground.p.length) { const m = new THREE.Mesh(bufToGeo(c.ground), MAT.ground); m.receiveShadow = true; g.add(m); world.groundMeshes.push(m); }
    for (const [name, b] of Object.entries(c.gr || {})) if (b.p.length) { const m = new THREE.Mesh(bufToGeo(b), MAT.gr[name]); m.receiveShadow = true; m.castShadow = name === 'curb'; g.add(m); }
    root.add(g); world.chunks.push(g);
  }
  const ims = inst.build(root);
  if (TOON.on) { toonify(root); MAT.lampHead = toonMat(MAT.lampHead); MAT.tlA = toonMat(MAT.tlA); MAT.tlB = toonMat(MAT.tlB); }
  world.instanced = ims; for (const im of ims) world.chunks.push(im);
  for (const im of ims) if (im.material.alphaTest > 0 && im.material.map) im.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: im.material.map, alphaTest: im.material.alphaTest });
  world.dashMeshes = ims.filter(im => im.geometry === GEO.dash);

  // ---- Cielo: montañas, nubes, estrellas ----
  for (let k = 0; k < 14; k++) {
    const m = new THREE.Mesh(new THREE.ConeGeometry(srand(250, 450), srand(150, 320), 6), new THREE.MeshLambertMaterial({ color: '#8aa38a' }));
    const a = Math.PI * 0.5 + srand(-1.0, 1.0); m.position.set(BOUNDS.x0 - 1500 + Math.cos(a) * 600, 0, Math.sin(a) * 2500); root.add(m);
  }
  world.clouds = [];
  const cloudMat = new THREE.MeshLambertMaterial({ color: '#ffffff', transparent: true, opacity: 0.9 });
  for (let k = 0; k < 30; k++) {
    const c = new THREE.Group();
    for (let s = 0; s < 4; s++) { const b = new THREE.Mesh(new THREE.SphereGeometry(srand(15, 28), 8, 6), cloudMat); b.position.set(s * 20 - 30, srand(-4, 6), srand(-10, 10)); b.scale.y = 0.5; c.add(b); }
    c.position.set(srand(BOUNDS.x0 - 500, BOUNDS.x1 + 800), srand(180, 260), srand(BOUNDS.z0 - 500, BOUNDS.z1 + 500)); root.add(c); world.clouds.push(c);
  }
  const sp = [];
  for (let k = 0; k < 1500; k++) { const th = srand(0, TAU), ph = srand(0.05, 1.4); sp.push(Math.cos(th) * Math.cos(ph) * 3000, Math.sin(ph) * 3000, Math.sin(th) * Math.cos(ph) * 3000); }
  const starGeo = new THREE.BufferGeometry(); starGeo.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
  world.stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ color: '#ffffff', size: 2.2, sizeAttenuation: false, transparent: true, opacity: 0, fog: false }));
  scene.add(world.stars);

  // ---- Grafos de calles ----
  world.carGraph = new RoadGraph(D.r, w => w[4] === 1, (cls, w, ow) => ow ? (w > 9 ? 1.8 : 0) : Math.min(w / 4, 2.8));
  world.pedGraph = new RoadGraph(D.r, w => w[0] >= 1, (cls, w, ow) => cls <= 4 ? w / 2 + 1.4 : cls <= 6 ? Math.max(0, w / 2 - 0.8) : 0);

  POI.spawn = findOpen(L.reina.x + 6, L.reina.z - 14, 1);
  return world;
}

// Busca un punto libre (sin edificios ni calles con coches) cerca de (x,z)
function findOpen(x, z, r) {
  for (let rad = 0; rad < 80; rad += 2) for (let k = 0; k < Math.max(1, rad * 2); k++) {
    const a = k / Math.max(1, rad * 2) * TAU, px = x + Math.cos(a) * rad, pz = z + Math.sin(a) * rad;
    let ok = true;
    for (let t = 0; t < 8 && ok; t++) { const qx = px + Math.cos(t * TAU / 8) * r, qz = pz + Math.sin(t * TAU / 8) * r; if (buildingHeightAt(qx, qz) > 0) ok = false; }
    if (ok && buildingHeightAt(px, pz) === 0) return { x: px, z: pz };
  }
  return { x, z };
}

// ---------- Mar ----------
function buildSea(world, root) {
  const segs = D.c.map(dm).filter(s => s.length >= 4);
  if (!segs.length) return;
  // unir los tramos de costa por sus extremos
  const key = (x, z) => Math.round(x * 2) + ',' + Math.round(z * 2);
  const byStart = new Map(); segs.forEach((s, i) => byStart.set(key(s[0], s[1]), i));
  const used = new Set(); let best = [];
  for (let i = 0; i < segs.length; i++) {
    if (used.has(i)) continue;
    // retroceder hasta el inicio de la cadena
    let chain = segs[i].slice(); used.add(i);
    let guard = 0;
    while (guard++ < 500) { const k = key(chain[chain.length - 2], chain[chain.length - 1]); const j = byStart.get(k); if (j === undefined || used.has(j)) break; used.add(j); chain = chain.concat(segs[j].slice(2)); }
    if (chain.length > best.length) best = chain;
  }
  const n = best.length / 2; if (n < 2) return;
  // la costa va de sur a norte con la tierra a la izquierda (oeste): el mar queda al este
  if (best[best.length - 1] > best[1]) { const r = []; for (let i = best.length - 2; i >= 0; i -= 2) r.push(best[i], best[i + 1]); best = r; }
  const sx = best[0], sz = best[1], ex = best[best.length - 2], ez = best[best.length - 1], far = 6000;
  const poly = best.slice();
  poly.push(ex, ez - far, Math.max(ex, sx) + far, ez - far, Math.max(ex, sx) + far, sz + far, sx, sz + far);
  world.seaPoly = poly; const b = makeBuf(); flatPoly(b, poly, 0.06, new THREE.Color(TOON.on ? '#39b8f2' : '#1b6f9c'));
  const sea = new THREE.Mesh(bufToGeo(b), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.18, metalness: 0.2, transparent: true, opacity: 0.6, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }));
  sea.receiveShadow = true; root.add(sea); world.sea = sea;
  // espuma en la orilla
  const fb = makeBuf(); ribbon(fb, best, 2.5, 0.09, new THREE.Color('#ffffff'));
  world.foam = new THREE.Mesh(bufToGeo(fb), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.5, depthWrite: false }));
  root.add(world.foam);
  // la costa es una pared para quien va a pie o en coche
  for (let i = 0; i + 3 < best.length; i += 2) {
    const ax = best[i], az = best[i + 1], bx = best[i + 2], bz = best[i + 3], dx = bx - ax, dz = bz - az, l = Math.hypot(dx, dz); if (l < 0.05) continue;
    addSegCol(ax, az, bx, bz, dz / l, -dx / l);
  }
  world.coast = best;
}
function distToCoast(world, x, z) {
  const c = world.coast; if (!c) return 1e9; let best = 1e18;
  for (let i = 0; i < c.length; i += 8) { const d = dist2(x, z, c[i], c[i + 1]); if (d < best) best = d; }
  return Math.sqrt(best);
}

// ---------- Monumentos (modelos propios, a escala real aproximada) ----------
function buildMicalet(root, p, label) {
  const tower = new THREE.Mesh(new THREE.CylinderGeometry(5.2, 5.4, 46, 8), MAT.stone); tower.position.set(p.x, 23, p.z); tower.castShadow = true; root.add(tower);
  const bell = new THREE.Mesh(new THREE.CylinderGeometry(3.6, 3.6, 6, 8), MAT.stone); bell.position.set(p.x, 49, p.z); root.add(bell);
  const bd = new THREE.Mesh(new THREE.CylinderGeometry(3.65, 3.65, 2.8, 8), MAT.dark); bd.position.set(p.x, 49, p.z); root.add(bd);
  const sp = new THREE.Mesh(new THREE.ConeGeometry(1.4, 4, 8), MAT.stone); sp.position.set(p.x, 54, p.z); root.add(sp);
  addCircleCol(p.x, p.z, 5.6);
  label('Micalet · Catedral', p.x, 62, p.z, 'rgba(142,68,173,0.9)');
}
function buildSerranos(root, inst, p, label) {
  const g = new THREE.Group(); g.position.set(p.x, 0, p.z); g.rotation.y = -0.18; root.add(g);
  const box = (w, h, d, x, y, z, m = MAT.stone) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); b.castShadow = true; b.receiveShadow = true; g.add(b); return b; };
  for (const s of [-1, 1]) {
    box(13, 33, 14, s * 12, 16.5, 0);
    for (let k = 0; k < 5; k++) for (const e of [-1, 1]) { box(1.4, 1.6, 1.4, s * 12 - 5.6 + k * 2.8, 33.8, e * 6.4); box(1.4, 1.6, 1.4, s * 12 + e * 5.8, 33.8, -5.6 + k * 2.8); }
  }
  box(11, 26, 10, 0, 13, 0);
  for (let k = 0; k < 4; k++) box(1.4, 1.6, 1.4, -4.2 + k * 2.8, 26.8, -4.5);
  box(6, 11, 0.3, 0, 5.5, -5.05, MAT.dark); box(6, 11, 0.3, 0, 5.5, 5.05, MAT.dark);
  g.updateMatrixWorld();
  // colisiones: dos torres y el arco (dejando pasar por debajo)
  for (const s of [-1, 1]) { const v = new THREE.Vector3(s * 12, 0, 0).applyMatrix4(g.matrixWorld); addCircleCol(v.x, v.z, 7.5); }
  label('Torres de Serrans', p.x, 42, p.z, 'rgba(142,68,173,0.9)');
}
function buildToros(root, p, label, realR) {
  const tex = canvasTex(512, 128, (ctx) => {
    ctx.fillStyle = '#b8603e'; ctx.fillRect(0, 0, 512, 128);
    for (let r = 0; r < 3; r++) for (let k = 0; k < 16; k++) { const x = k * 32 + 8, y = 10 + r * 40; ctx.fillStyle = '#f2e6cf'; ctx.fillRect(x - 2, y - 2, 20, 30); ctx.fillStyle = '#5a2a1a'; ctx.fillRect(x, y + 6, 16, 22); ctx.beginPath(); ctx.arc(x + 8, y + 6, 8, Math.PI, 0); ctx.fill(); }
  }, true);
  tex.repeat.set(6, 1);
  const R = clamp(realR || 26, 20, 40);
  const ring = new THREE.Mesh(new THREE.CylinderGeometry(R, R, 17, 48, 1, true), new THREE.MeshLambertMaterial({ map: tex, side: THREE.DoubleSide }));
  ring.position.set(p.x, 8.5, p.z); ring.castShadow = true; root.add(ring);
  const top = new THREE.Mesh(new THREE.RingGeometry(R * 0.68, R + 0.3, 48), MAT.roof); top.rotation.x = -Math.PI / 2; top.position.set(p.x, 17, p.z); root.add(top);
  const sand = new THREE.Mesh(new THREE.CircleGeometry(R * 0.65, 32), MAT.sand); sand.rotation.x = -Math.PI / 2; sand.position.set(p.x, 0.25, p.z); root.add(sand);
  const stands = new THREE.Mesh(new THREE.CylinderGeometry(R - 0.3, R * 0.65, 15, 48, 1, true), new THREE.MeshLambertMaterial({ color: '#c9b79c', side: THREE.BackSide })); stands.position.set(p.x, 8.5, p.z); root.add(stands);
  addCircleCol(p.x, p.z, R + 0.3);
  label('Plaça de Bous', p.x, 24, p.z, 'rgba(142,68,173,0.9)');
}
function buildArts(root, L, ang, label) {
  const grp = (p) => { const g = new THREE.Group(); g.position.set(p.x, 0, p.z); g.rotation.y = ang; root.add(g); return g; };
  const shadow = (m) => { m.castShadow = true; m.receiveShadow = true; return m; };
  // Hemisfèric (el "ojo") con su estanque
  const h = grp(L.hemisferic);
  const shell = shadow(new THREE.Mesh(new THREE.SphereGeometry(1, 40, 16, 0, TAU, 0, Math.PI / 2), MAT.white)); shell.scale.set(55, 24, 28); h.add(shell);
  const glass = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 16, 0, TAU, 0, Math.PI / 2), new THREE.MeshLambertMaterial({ color: '#7fb6d9', transparent: true, opacity: 0.7 })); glass.scale.set(56.5, 17, 29.5); h.add(glass);
  const pupil = shadow(new THREE.Mesh(new THREE.SphereGeometry(13, 24, 16), MAT.white)); pupil.position.y = 9; h.add(pupil);
  // Palau de les Arts
  const pa = grp(L.palau);
  const body = shadow(new THREE.Mesh(new THREE.SphereGeometry(1, 36, 18, 0, TAU, 0, Math.PI / 2), MAT.white)); body.scale.set(85, 55, 38); pa.add(body);
  const shellA = shadow(new THREE.Mesh(new THREE.SphereGeometry(1, 36, 18, 0, Math.PI, 0, Math.PI / 2), new THREE.MeshLambertMaterial({ color: '#dfe6ea', side: THREE.DoubleSide }))); shellA.scale.set(100, 46, 46); pa.add(shellA);
  const plume = shadow(new THREE.Mesh(new THREE.TorusGeometry(70, 4, 10, 40, Math.PI * 0.85), MAT.white)); plume.position.set(-15, 18, 0); plume.rotation.z = 0.25; pa.add(plume);
  // Museu de les Ciències
  const mu = grp(L.museu);
  for (let k = 0; k < 24; k++) {
    const x = -105 + k * 9.1;
    const r1 = shadow(new THREE.Mesh(new THREE.BoxGeometry(2.5, 40, 6), MAT.white)); r1.position.set(x, 20, -22); r1.rotation.x = 0.28; mu.add(r1);
    const r2 = shadow(new THREE.Mesh(new THREE.BoxGeometry(2.5, 36, 6), MAT.white)); r2.position.set(x, 18, 22); r2.rotation.x = -0.28; mu.add(r2);
  }
  const mroof = new THREE.Mesh(new THREE.BoxGeometry(220, 1.2, 40), new THREE.MeshLambertMaterial({ color: '#cfe6f2', transparent: true, opacity: 0.85 })); mroof.position.y = 36; mu.add(mroof);
  const mfloor = new THREE.Mesh(new THREE.BoxGeometry(220, 12, 36), new THREE.MeshLambertMaterial({ color: '#dfeaf0' })); mfloor.position.y = 6; mu.add(mfloor);
  // colisiones (elipses aproximadas con círculos a lo largo del eje)
  const ax = Math.cos(ang), az = -Math.sin(ang);
  for (let s = -45; s <= 45; s += 15) addCircleCol(L.hemisferic.x + ax * s, L.hemisferic.z + az * s, 18);
  for (let s = -70; s <= 70; s += 14) addCircleCol(L.palau.x + ax * s, L.palau.z + az * s, 30 * Math.sqrt(1 - (s / 90) ** 2) + 4);
  for (let s = -105; s <= 105; s += 15) addCircleCol(L.museu.x + ax * s, L.museu.z + az * s, 21);
  label("L'Hemisfèric", L.hemisferic.x, 34, L.hemisferic.z, 'rgba(22,160,133,0.95)', 1.4);
  label('Palau de les Arts', L.palau.x, 66, L.palau.z, 'rgba(22,160,133,0.95)', 1.4);
  label('Museu de les Ciències', L.museu.x, 46, L.museu.z, 'rgba(22,160,133,0.95)', 1.4);
}
function buildPaelleria(root, inst, x, z, label) {
  const awn = canvasTex(64, 64, (ctx) => { for (let k = 0; k < 8; k++) { ctx.fillStyle = k % 2 ? '#ffffff' : '#ff7f11'; ctx.fillRect(k * 8, 0, 8, 64); } }, true); awn.repeat.set(3, 1);
  const kiosk = new THREE.Mesh(new THREE.BoxGeometry(10, 4, 5), MAT.trim); kiosk.position.set(x, 2, z - 2); kiosk.castShadow = true; root.add(kiosk);
  const aw = new THREE.Mesh(new THREE.BoxGeometry(11, 0.2, 3), new THREE.MeshLambertMaterial({ map: awn })); aw.position.set(x, 3.8, z + 1.3); aw.rotation.x = -0.25; root.add(aw);
  addBoxCol(x - 5, x + 5, z - 4.5, z + 0.5);
  const pan = new THREE.Group();
  pan.add(new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.5, 0.35, 28), MAT.dark));
  const rice = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.4, 0.2, 28), new THREE.MeshLambertMaterial({ color: '#f2b632' })); rice.position.y = 0.15; pan.add(rice);
  const bits = []; for (let k = 0; k < 22; k++) { const a = k * 2.4, r = 0.4 + (k % 7) * 0.3; bits.push(P(new THREE.SphereGeometry(0.18, 6, 4), pick(['#e74c3c', '#2ecc71', '#f5f5dc', '#c0392b', '#ffe066']), M(Math.cos(a) * r, 0.3, Math.sin(a) * r, 0, 0, 0, 1, 0.5, 1))); }
  pan.add(new THREE.Mesh(mergeColored(bits), MAT.vc));
  pan.position.set(x, 6.5, z - 2); pan.rotation.x = 0.6; root.add(pan);
  for (let k = 0; k < 4; k++) for (let r = 0; r < 2; r++) { const tx = x - 9 + k * 6, tz = z + 6 + r * 5; inst.add(GEO.table, MAT.vc, M(tx, 0, tz)); inst.add(GEO.umbrella, MAT.vc, M(tx, 0, tz), (k + r) % 2 ? '#ff7f11' : '#ffffff'); }
  label('Paelleria La Taronja', x, 11, z - 2, 'rgba(230,126,34,0.95)');
  return pan;
}
function buildKiosk(root, inst, x, z, name, label, color = '#2e86de') {
  const awn = canvasTex(64, 64, (ctx) => { for (let k = 0; k < 8; k++) { ctx.fillStyle = k % 2 ? '#ffffff' : color; ctx.fillRect(k * 8, 0, 8, 64); } }, true); awn.repeat.set(2, 1);
  const k = new THREE.Mesh(new THREE.BoxGeometry(7, 3.5, 4), MAT.white); k.position.set(x, 1.75, z - 1); k.castShadow = true; root.add(k);
  const aw = new THREE.Mesh(new THREE.BoxGeometry(7.5, 0.15, 2.2), new THREE.MeshLambertMaterial({ map: awn })); aw.position.set(x, 3.2, z + 1.8); aw.rotation.x = -0.25; root.add(aw);
  addBoxCol(x - 3.5, x + 3.5, z - 3, z + 1);
  for (let t = 0; t < 3; t++) { inst.add(GEO.table, MAT.vc, M(x - 4 + t * 4, 0, z + 7)); }
  label(name, x, 6.5, z - 1, color === '#2e86de' ? 'rgba(46,134,222,0.95)' : 'rgba(230,126,34,0.95)', 0.8);
}

// ---------- La Falla ----------
function buildFalla() {
  const g = new THREE.Group();
  const T = (c) => new THREE.MeshLambertMaterial({ color: c });
  const add = (geo, c, x, y, z, sx = 1, sy = 1, sz = 1, rx = 0, rz = 0) => { const m = new THREE.Mesh(geo, T(c)); m.position.set(x, y, z); m.scale.set(sx, sy, sz); m.rotation.set(rx, 0, rz); m.castShadow = true; g.add(m); return m; };
  add(new THREE.CylinderGeometry(4, 4.4, 2.5, 8), '#8e44ad', 0, 1.25, 0);
  add(new THREE.CylinderGeometry(3.2, 3.6, 1.5, 8), '#f1c40f', 0, 3.2, 0);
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
  for (let k = 0; k < 5; k++) {
    const a = k * TAU / 5;
    add(new THREE.SphereGeometry(0.9, 10, 8), pick(['#3498db', '#2ecc71', '#e67e22', '#9b59b6']), Math.cos(a) * 3.4, 3.3, Math.sin(a) * 3.4);
    add(new THREE.SphereGeometry(0.6, 10, 8), '#f5cba7', Math.cos(a) * 3.4, 4.6, Math.sin(a) * 3.4);
  }
  return g;
}
