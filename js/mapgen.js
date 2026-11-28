'use strict';
// ---------- Mapa de baldosas generado a partir de la València real (OpenStreetMap) ----------
const D = window.VLC_DATA;
const T = { PAVE: 0, ROAD: 1, PATH: 2, GRASS: 3, TALL: 4, TREE: 5, WATER: 6, SAND: 7, SEA: 8, BLD: 9, FLOWER: 10, STAMP: 11, DOOR: 12, PALM: 13, SIGN: 14, ZEBRA: 15 };
const WALKABLE = new Set([T.PAVE, T.ROAD, T.PATH, T.GRASS, T.TALL, T.SAND, T.FLOWER, T.DOOR, T.ZEBRA]);
const CELLM = 5;
const MAP = {};
function ll(lat, lon) { return { x: (lon - D.origin[1]) * D.mlon, z: -(lat - D.origin[0]) * D.mlat }; }
function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

function buildMap() {
  const X0 = D.bbox[0] / 10, Z0 = D.bbox[1] / 10, X1 = D.bbox[2] / 10, Z1 = D.bbox[3] / 10;
  const W = Math.ceil((X1 - X0) / CELLM), H = Math.ceil((Z1 - Z0) / CELLM);
  Object.assign(MAP, { W, H, X0, Z0, t: new Uint8Array(W * H), b: new Uint16Array(W * H), stamps: [], events: new Map(), npcs: [], signs: new Map(), zoneCache: null });
  const t = MAP.t, b = MAP.b, idx = (i, j) => j * W + i;
  const toCell = (x, z) => [Math.floor((x - X0) / CELLM), Math.floor((z - Z0) / CELLM)];
  MAP.toCell = (lat, lon) => { const p = ll(lat, lon); return toCell(p.x, p.z); };
  // rellenar polígono (anillo en decímetros)
  const fillPoly = (a, start, code, test) => {
    let minx = 1e9, maxx = -1e9, minz = 1e9, maxz = -1e9; const n = (a.length - start) / 2; if (n < 3) return;
    const xs = new Float64Array(n), zs = new Float64Array(n);
    for (let k = 0; k < n; k++) { xs[k] = a[start + k * 2] / 10; zs[k] = a[start + k * 2 + 1] / 10; minx = Math.min(minx, xs[k]); maxx = Math.max(maxx, xs[k]); minz = Math.min(minz, zs[k]); maxz = Math.max(maxz, zs[k]); }
    const [i0, j0] = toCell(minx, minz), [i1, j1] = toCell(maxx, maxz);
    for (let j = Math.max(0, j0); j <= Math.min(H - 1, j1); j++) {
      const cz = Z0 + (j + 0.5) * CELLM;
      for (let i = Math.max(0, i0); i <= Math.min(W - 1, i1); i++) {
        const cx = X0 + (i + 0.5) * CELLM; let inside = false;
        for (let p = 0, q = n - 1; p < n; q = p++) if ((zs[p] > cz) !== (zs[q] > cz) && cx < (xs[q] - xs[p]) * (cz - zs[p]) / (zs[q] - zs[p]) + xs[p]) inside = !inside;
        if (inside && (!test || test(t[idx(i, j)]))) code(idx(i, j));
      }
    }
  };
  const fillPolyM = (pts, code) => { const a = []; for (let k = 0; k < pts.length; k++) a.push(pts[k] * 10); fillPoly(a, 0, code); };
  // trazar segmento con grosor
  const stroke = (ax, az, bx, bz, rad, code) => {
    const [i0, j0] = toCell(Math.min(ax, bx) - rad, Math.min(az, bz) - rad), [i1, j1] = toCell(Math.max(ax, bx) + rad, Math.max(az, bz) + rad);
    const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1;
    for (let j = Math.max(0, j0); j <= Math.min(H - 1, j1); j++) for (let i = Math.max(0, i0); i <= Math.min(W - 1, i1); i++) {
      const cx = X0 + (i + 0.5) * CELLM, cz = Z0 + (j + 0.5) * CELLM; let u = ((cx - ax) * dx + (cz - az) * dz) / l2; u = u < 0 ? 0 : u > 1 ? 1 : u;
      const ex = ax + dx * u - cx, ez = az + dz * u - cz; if (ex * ex + ez * ez <= rad * rad) code(idx(i, j));
    }
  };
  t.fill(T.PAVE);
  for (const r of D.g) fillPoly(r, 0, (k) => { t[k] = T.GRASS; });
  for (const r of D.s) fillPoly(r, 0, (k) => { t[k] = T.SAND; });
  for (const r of D.w) fillPoly(r, 0, (k) => { t[k] = T.WATER; });
  // mar a partir de la línea de costa (tierra a la izquierda)
  const sea = seaPolygon(); if (sea) fillPolyM(sea, (k) => { t[k] = T.SEA; });
  // edificios
  let bid = 0;
  for (const bd of D.b) { bid++; fillPoly(bd, 2, (k) => { if (t[k] !== T.SEA) { t[k] = T.BLD; b[k] = bid; } }); }
  // calles (encima de todo, para que siempre se pueda pasar)
  for (const w of D.r) {
    const cls = w[0], width = w[2] / 10, car = cls <= 6;
    const rad = car ? Math.max(width / 2, 3.2) : Math.max(width / 2, 2.6);
    for (let k = 5; k + 3 < w.length; k += 2) stroke(w[k] / 10, w[k + 1] / 10, w[k + 2] / 10, w[k + 3] / 10, rad, (c) => {
      if (t[c] === T.SEA) return;
      if (car) t[c] = T.ROAD; else if (t[c] !== T.ROAD) t[c] = t[c] === T.PAVE ? T.PAVE : T.PATH;
    });
  }
  const R = mulberry32(2026);
  // árboles del inventario municipal (sólo sobre césped, sin cerrar caminos)
  const TREES = window.VLC_TREES || [];
  for (let k = 0; k < TREES.length; k += 5) {
    const [i, j] = toCell(TREES[k + 3] / 10, TREES[k + 4] / 10); if (i < 1 || j < 1 || i >= W - 1 || j >= H - 1) continue;
    const c = idx(i, j); if (t[c] !== T.GRASS) continue;
    if (R() < 0.45) t[c] = TREES[k] === 2 ? T.PALM : T.TREE;
  }
  // hierba alta en manchas grandes de césped y flores
  const noise = (i, j) => { const s = (x, y) => hash2(x, y, 7); const fi = i / 6, fj = j / 6, x = Math.floor(fi), y = Math.floor(fj), u = fi - x, v = fj - y; return (s(x, y) * (1 - u) + s(x + 1, y) * u) * (1 - v) + (s(x, y + 1) * (1 - u) + s(x + 1, y + 1) * u) * v; };
  for (let j = 2; j < H - 2; j++) for (let i = 2; i < W - 2; i++) {
    const c = idx(i, j); if (t[c] !== T.GRASS) continue;
    let g = 0, bad = false;
    for (let dj = -2; dj <= 2; dj++) for (let di = -2; di <= 2; di++) { const v = t[idx(i + di, j + dj)]; if (v === T.GRASS || v === T.TALL || v === T.TREE || v === T.PALM) g++; if (Math.abs(di) <= 1 && Math.abs(dj) <= 1 && (v === T.PATH || v === T.ROAD || v === T.PAVE)) bad = true; }
    if (!bad && g >= 20 && noise(i, j) > 0.45) t[c] = T.TALL;
    else if (R() < 0.03) t[c] = T.FLOWER;
  }
  // pasos de cebra donde una acera cruza una calle estrecha
  for (let j = 1; j < H - 1; j++) for (let i = 1; i < W - 1; i++) {
    const c = idx(i, j); if (t[c] !== T.ROAD) continue;
    const l = t[c - 1], r = t[c + 1], u = t[c - W], d = t[c + W];
    if ((l === T.PAVE || l === T.PATH) && (r === T.PAVE || r === T.PATH) && u === T.ROAD && d === T.ROAD && R() < 0.12) t[c] = T.ZEBRA;
  }
  placeContent(R);
  return MAP;
}
function seaPolygon() {
  const segs = D.c.map(a => { const r = []; for (let k = 0; k < a.length; k++) r.push(a[k] / 10); return r; }).filter(s => s.length >= 4);
  if (!segs.length) return null;
  const key = (x, z) => Math.round(x * 2) + ',' + Math.round(z * 2), byStart = new Map(); segs.forEach((s, i) => byStart.set(key(s[0], s[1]), i));
  const used = new Set(); let best = [];
  for (let i = 0; i < segs.length; i++) { if (used.has(i)) continue; let ch = segs[i].slice(); used.add(i); for (let g = 0; g < 500; g++) { const j = byStart.get(key(ch[ch.length - 2], ch[ch.length - 1])); if (j === undefined || used.has(j)) break; used.add(j); ch = ch.concat(segs[j].slice(2)); } if (ch.length > best.length) best = ch; }
  if (best[best.length - 1] > best[1]) { const r = []; for (let i = best.length - 2; i >= 0; i -= 2) r.push(best[i], best[i + 1]); best = r; }
  const sx = best[0], sz = best[1], ex = best[best.length - 2], ez = best[best.length - 1], far = 6000;
  return best.concat([ex, ez - far, Math.max(ex, sx) + far, ez - far, Math.max(ex, sx) + far, sz + far, sx, sz + far]);
}
function cellT(i, j) { return i < 0 || j < 0 || i >= MAP.W || j >= MAP.H ? T.BLD : MAP.t[j * MAP.W + i]; }
function setT(i, j, v) { if (i >= 0 && j >= 0 && i < MAP.W && j < MAP.H) MAP.t[j * MAP.W + i] = v; }
const FREE = new Set([T.PAVE, T.PATH, T.GRASS, T.TALL, T.FLOWER, T.SAND, T.TREE, T.PALM]);

// ---- Estampar edificios especiales y monumentos ----
function stamp(canvas, w, h, i0, j0, doors, ev) {
  for (let j = -1; j <= h; j++) for (let i = -1; i <= w; i++) {
    const inside = i >= 0 && j >= 0 && i < w && j < h;
    if (inside) setT(i0 + i, j0 + j, T.STAMP);
    else { const v = cellT(i0 + i, j0 + j); if (v === T.BLD || v === T.TREE || v === T.PALM || v === T.TALL || v === T.WATER) setT(i0 + i, j0 + j, T.PAVE); }
  }
  for (const [di, dj] of doors || []) { setT(i0 + di, j0 + dj, T.DOOR); if (ev) MAP.events.set((j0 + dj) * MAP.W + i0 + di, ev); const below = cellT(i0 + di, j0 + dj + 1); if (!WALKABLE.has(below)) setT(i0 + di, j0 + dj + 1, T.PAVE); }
  MAP.stamps.push({ canvas, i: i0, j: j0, w, h });
}
function findSpot(ci, cj, w, h, maxR = 40) {
  for (let r = 0; r <= maxR; r++) for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) {
    if (Math.max(Math.abs(di), Math.abs(dj)) !== r) continue;
    const i0 = ci + di - Math.floor(w / 2), j0 = cj + dj - Math.floor(h / 2); let ok = true;
    for (let j = -1; j <= h + 1 && ok; j++) for (let i = -1; i <= w && ok; i++) { const v = cellT(i0 + i, j0 + j); if (j === h + 1 ? !WALKABLE.has(v) && !FREE.has(v) : !FREE.has(v)) ok = false; }
    if (ok) return [i0, j0];
  }
  return [ci - Math.floor(w / 2), cj - Math.floor(h / 2)];
}
function placeHouse(kind, lat, lon, ev, name) {
  const [ci, cj] = MAP.toCell(lat, lon), cv = houseSprite(kind), w = cv.width / 16, h = cv.height / 16;
  const [i0, j0] = findSpot(ci, cj, w, h);
  const door = kind === 'metro' ? [[0, h - 1], [1, h - 1]] : [[Math.floor(w / 2), h - 1]];
  stamp(cv, w, h, i0, j0, door, Object.assign({ type: kind, name }, ev));
  return { i: i0 + door[0][0], j: j0 + h };
}
function placeMonument(k, lat, lon, ev) {
  const m = MONUMENTS[k], [ci, cj] = MAP.toCell(lat, lon), i0 = ci - Math.floor(m.w / 2), j0 = cj - Math.floor(m.h / 2);
  stamp(monumentCanvas(k), m.w, m.h, i0, j0, ev ? [[Math.floor(m.w / 2), m.h - 1]] : [], ev);
  return { i: i0 + Math.floor(m.w / 2), j: j0 + m.h };
}

// ---- Lugares del juego ----
const PLACES = {
  spawn: [39.47720, -0.37620], lab: [39.47640, -0.37700],
  masters: [
    { mon: 'serrans', at: [39.47924, -0.37603], type: 'TIE', name: 'Vicenta', title: 'Maestra de las Torres', medal: 'Medalla Muralla', team: [[14, 10], [22, 11], [15, 13]] },
    { mon: 'mercat', at: [39.47365, -0.37900], type: 'BIC', name: 'Amparo', title: 'Maestra del Mercat', medal: 'Medalla Panal', team: [[12, 14], [30, 15], [13, 17]] },
    { mon: 'micalet', at: [39.47532, -0.37562], type: 'VOL', name: 'Nelo', title: 'Maestro del Micalet', medal: 'Medalla Campanar', team: [[6, 18], [28, 19], [26, 20], [7, 21]] },
    { mon: 'ajuntament', at: [39.46985, -0.37645], type: 'FUE', name: 'Remei', title: 'Maestra de la Mascletà', medal: 'Medalla Falla', team: [[16, 22], [44, 24], [17, 26]] },
    { mon: 'nord', at: [39.46680, -0.37740], type: 'ELE', name: 'Xavi', title: 'Maestro de la Estació', medal: 'Medalla Raïl', team: [[40, 26], [24, 27], [41, 28], [25, 30]] },
    { mon: 'toros', at: [39.46645, -0.37500], type: 'VEN', name: 'Pepa', title: 'Maestra de la Plaça', medal: 'Medalla Arena', team: [[20, 30], [36, 31], [29, 32], [37, 34]] },
    { mon: 'gulliver', at: [39.46256, -0.35941], type: 'PLA', name: 'Toni', title: 'Maestro del Gulliver', medal: 'Medalla Gegant', team: [[38, 33], [32, 34], [42, 35], [43, 36], [39, 37]] },
    { mon: 'arenas', at: [39.46560, -0.32550], type: 'AGU', name: 'Lola', title: 'Maestra de la Malva-rosa', medal: 'Medalla Ona', team: [[8, 38], [22, 39], [18, 40], [9, 41], [23, 42]] },
  ],
  lliga: [39.45558, -0.35185], hemisferic: [39.45667, -0.35388], palau: [39.45808, -0.35592], falla: [39.47000, -0.37700],
  salud: [[39.47480, -0.37500], [39.47780, -0.37500], [39.47250, -0.37950], [39.46850, -0.37580], [39.46600, -0.37380], [39.46420, -0.36050], [39.47300, -0.32700], [39.45900, -0.35300], [39.48300, -0.36000], [39.46900, -0.38600]],
  mercats: [[39.47365, -0.37900, 'Mercat Central'], [39.46260, -0.37270, 'Mercat de Russafa'], [39.46930, -0.36810, 'Mercat de Colón'], [39.46880, -0.33110, 'Mercat del Cabanyal']],
  metro: [['Àngel Guimerà', 39.46830, -0.38870], ['Xàtiva', 39.46690, -0.37730], ['Colón', 39.46940, -0.37070], ['Alameda', 39.47170, -0.36440], ['Facultats', 39.47750, -0.35930], ['Benimaclet', 39.48480, -0.35850], ['Aiora', 39.47030, -0.34400], ['Marítim', 39.46140, -0.33350], ['Eugènia Viñes', 39.47480, -0.32680]],
};
function placeContent(R) {
  // monumentos con maestro delante
  MAP.masters = [];
  PLACES.masters.forEach((m, k) => {
    const front = placeMonument(m.mon, m.at[0], m.at[1], { type: 'monument', master: k });
    const pos = { i: front.i, j: front.j + 1 }; if (!WALKABLE.has(cellT(pos.i, pos.j))) setT(pos.i, pos.j, T.PAVE);
    MAP.masters.push(pos);
    MAP.npcs.push({ id: 'master' + k, i: pos.i, j: pos.j, dir: 'down', spec: masterSpec(k), master: k });
  });
  placeMonument('hemisferic', ...PLACES.hemisferic); placeMonument('palau', ...PLACES.palau);
  const lg = placeMonument('lliga', ...PLACES.lliga, { type: 'lliga' }); MAP.lliga = lg;
  placeMonument('falla', ...PLACES.falla);
  MAP.lab = placeHouse('lab', ...PLACES.lab, {}, 'Laboratorio');
  MAP.saluds = PLACES.salud.map(([la, lo], k) => placeHouse('salud', la, lo, { id: k }, 'Centro de Salud'));
  PLACES.mercats.forEach(([la, lo, n], k) => placeHouse('mercat', la, lo, { id: k }, n));
  MAP.metros = PLACES.metro.map(([n, la, lo], k) => Object.assign(placeHouse('metro', la, lo, { id: k }, 'Metro ' + n), { name: n }));
  // punto de salida
  const [si, sj] = MAP.toCell(...PLACES.spawn); let sp = [si, sj];
  for (let r = 0; r < 20 && !WALKABLE.has(cellT(sp[0], sp[1])); r++) sp = [si + randiR(R, -r, r), sj + randiR(R, -r, r)];
  MAP.spawn = { i: sp[0], j: sp[1] };
  placeTrainers(R); placeTownsfolk(R); placeSigns();
}
function randiR(R, a, b) { return Math.floor(a + R() * (b - a + 1)); }

// ---- Zonas de encuentros salvajes ----
const ZONES = [
  { id: 'turia_o', name: 'Túria (Campanar)', at: [39.4790, -0.3830], tab: [[45, 2, 5, 30], [6, 2, 5, 25], [14, 3, 5, 20], [32, 3, 6, 15], [12, 3, 6, 10]] },
  { id: 'turia_c', name: 'Túria (Serrans)', at: [39.4785, -0.3740], tab: [[45, 3, 6, 25], [6, 4, 7, 25], [14, 4, 7, 20], [10, 4, 7, 15], [32, 4, 7, 10], [12, 5, 7, 5]] },
  { id: 'turia_m', name: 'Túria (Alameda)', at: [39.4730, -0.3640], tab: [[6, 8, 12, 20], [30, 8, 12, 20], [38, 8, 12, 20], [10, 7, 11, 15], [42, 9, 12, 15], [26, 9, 12, 10]] },
  { id: 'vivers', name: 'Jardins del Real', at: [39.4790, -0.3660], tab: [[6, 10, 14, 30], [26, 11, 14, 25], [28, 11, 14, 25], [16, 12, 14, 10], [12, 10, 13, 10]] },
  { id: 'turia_e', name: 'Túria (Gulliver)', at: [39.4640, -0.3605], tab: [[38, 14, 18, 20], [42, 14, 18, 20], [40, 15, 18, 20], [28, 14, 18, 20], [32, 14, 17, 15], [44, 16, 16, 5]] },
  { id: 'arts', name: 'Ciutat de les Arts', at: [39.4570, -0.3530], tab: [[34, 22, 26, 30], [42, 22, 25, 25], [26, 22, 26, 25], [16, 22, 24, 15], [44, 24, 24, 5]] },
  { id: 'nord', name: 'Benimaclet', at: [39.4840, -0.3600], tab: [[14, 16, 20, 25], [36, 16, 20, 25], [12, 16, 20, 25], [30, 17, 20, 25]] },
  { id: 'ciudad', name: 'Parque', at: [39.4660, -0.3720], tab: [[45, 5, 9, 30], [4, 6, 9, 20], [10, 5, 9, 20], [6, 6, 9, 20], [16, 7, 7, 10]] },
  { id: 'playa', name: 'Platja de la Malva-rosa', at: [39.4740, -0.3240], tab: [[22, 26, 30, 25], [8, 26, 30, 25], [20, 27, 31, 20], [18, 27, 31, 15], [36, 26, 29, 10], [24, 28, 32, 5]] },
];
function zoneAt(i, j) {
  if (cellT(i, j) === T.SAND) return ZONES.find(z => z.id === 'playa');
  let best = null, bd = 1e18;
  for (const z of ZONES) { if (z.id === 'playa') continue; if (!z.c) z.c = MAP.toCell(z.at[0], z.at[1]); const d = (z.c[0] - i) ** 2 + (z.c[1] - j) ** 2; if (d < bd) { bd = d; best = z; } }
  return best;
}
function rollWild(z) {
  let tot = 0; for (const e of z.tab) tot += e[3]; let r = Math.random() * tot;
  for (const [id, a, b, w] of z.tab) { r -= w; if (r <= 0) return { id, lvl: randi(a, b) }; }
  const e = z.tab[0]; return { id: e[0], lvl: e[1] };
}

// ---- Personajes ----
const CLOTHES = ['#e03838', '#3868d0', '#38a048', '#e09028', '#9048c0', '#20a0b0', '#d84898', '#606878'];
function npcSpec(R, kind) {
  const pal = ['#ffffff', '#f8d0a8', CLOTHES[Math.floor(R() * CLOTHES.length)], '#181818'];
  const hats = { kid: 'cap', woman: R() < 0.5 ? 'long' : 'bun', man: R() < 0.7 ? 'hair' : 'bald', old: 'bald' };
  return { pal, hat: hats[kind] || 'hair', hairCol: kind === 'old' ? 1 : 3 };
}
const MASTER_F = [true, true, false, true, false, true, false, true];
function masterSpec(k) { const cols = ['#a07040', '#d0a020', '#4080d0', '#e04020', '#e0c020', '#9040a0', '#40a040', '#2090d0']; return { pal: ['#ffffff', '#f8d0a8', cols[k], '#181818'], hat: MASTER_F[k] ? 'long' : 'hair', hairCol: 3 }; }
const TRAINER_CLASSES = [['Estudiante', 'kid'], ['Paseante', 'man'], ['Corredora', 'woman'], ['Ciclista', 'man'], ['Fallera', 'woman'], ['Abuelo', 'old'], ['Jugador de pilota', 'man'], ['Pescador', 'old'], ['Turista', 'woman'], ['Huertana', 'woman']];
const TRAINER_NAMES = ['Paco', 'Pilar', 'Quique', 'Maria', 'Jordi', 'Lucía', 'Vicent', 'Carmen', 'Joan', 'Marta', 'Pau', 'Inma', 'Sergio', 'Rosa', 'Iván', 'Núria', 'Toni', 'Elena', 'Ximo', 'Laura'];
const TRAINER_LINES = ['¡Eh! ¡Tú! ¡Vamos a ver qué tal entrenas!', '¡Nadie pasa por aquí sin luchar!', '¡Xe! ¡Te reto!', 'Mis criaturas han comido paella. ¡Prepárate!', '¡He visto tu mirada! ¡Luchemos!', '¿Vienes de El Carmen? ¡A ver qué sabes hacer!'];
function placeTrainers(R) {
  let n = 0;
  for (const z of ZONES) {
    const [ci, cj] = MAP.toCell(z.at[0], z.at[1]), want = z.id === 'ciudad' ? 3 : 5;
    for (let tries = 0, got = 0; tries < 800 && got < want; tries++) {
      const i = ci + randiR(R, -70, 70), j = cj + randiR(R, -50, 50), v = cellT(i, j);
      if (z.id === 'playa' ? v !== T.SAND : v !== T.PATH) continue;
      if (MAP.npcs.some(p => Math.abs(p.i - i) + Math.abs(p.j - j) < 10)) continue;
      const [cls, kind] = TRAINER_CLASSES[Math.floor(R() * TRAINER_CLASSES.length)];
      const size = 1 + Math.floor(R() * 3), team = [];
      for (let k = 0; k < size; k++) { const e = z.tab[Math.floor(R() * z.tab.length)]; team.push([e[0], e[2] + 1 + Math.floor(R() * 2)]); }
      MAP.npcs.push({ id: 'tr' + n, i, j, dir: ['down', 'up', 'left', 'right'][Math.floor(R() * 4)], spec: npcSpec(R, kind), trainer: { cls, name: TRAINER_NAMES[n % TRAINER_NAMES.length], team, line: TRAINER_LINES[n % TRAINER_LINES.length], money: 20 * (team[0][1] + 2) } });
      n++; got++;
    }
  }
}
const TOWN_LINES = [
  'Bon dia! ¿Sabías que en el Túria antes había un río? Ahora es el jardín más largo de España.',
  'Las criaturas salvajes se esconden en la hierba alta. Ten cuidado si no llevas ninguna.',
  'En los Centros de Salud curan a tus criaturas gratis. ¡Busca la cruz roja!',
  'Si te cansas de andar, el metro te lleva rápido a las estaciones que ya conoces.',
  'Dicen que las gaviotas de la Malva-rosa roban bocadillos. ¡Ojo con el tuyo!',
  'Con la orxata se recuperan 20 PS. ¡Y está buenísima con fartons!',
  'En marzo, la ciudad huele a pólvora. ¡Es la época de las Fallas!',
  'Los maestros esperan delante de los monumentos. Hay que vencerlos en orden.',
  'El Cànter de Manises sirve para capturar criaturas. ¡Lánzalo cuando estén débiles!',
  'Mi abuela dice que vio una foca en la escollera. ¡Seguro que se lo ha inventado!',
  'Xe, ¡qué calor hace hoy! Me voy a la playa.',
  'Las criaturas de tipo Agua resisten el fuego. Las de Planta no tanto…',
];
function placeTownsfolk(R) {
  let n = 0;
  for (let tries = 0; tries < 20000 && n < 160; tries++) {
    const i = Math.floor(R() * MAP.W), j = Math.floor(R() * MAP.H), v = cellT(i, j);
    if (v !== T.PAVE && v !== T.PATH) continue;
    if (MAP.npcs.some(p => Math.abs(p.i - i) + Math.abs(p.j - j) < 14)) continue;
    const kind = ['kid', 'man', 'woman', 'old'][Math.floor(R() * 4)];
    MAP.npcs.push({ id: 'np' + n, i, j, dir: 'down', spec: npcSpec(R, kind), line: TOWN_LINES[n % TOWN_LINES.length], wander: true, home: [i, j] });
    n++;
  }
}
function placeSigns() {
  // carteles con el nombre de la zona junto a algunos caminos de los parques
  for (const z of ZONES) {
    const [ci, cj] = MAP.toCell(z.at[0], z.at[1]);
    for (let r = 0; r < 30; r++) { const i = ci + r, j = cj; if (cellT(i, j) === T.GRASS || cellT(i, j) === T.FLOWER) { setT(i, j, T.SIGN); MAP.signs.set(j * MAP.W + i, z.name); break; } }
  }
}
