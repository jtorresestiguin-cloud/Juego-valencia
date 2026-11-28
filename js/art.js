'use strict';
// ---------- Arte pixelado estilo Game Boy Color: paletas de 4 tonos dibujadas por código ----------
const TILE = 16;
const PAL = {
  grass: ['#f0fcd8', '#a8e070', '#58a838', '#183818'],
  tall: ['#e8f8c8', '#88d058', '#3c8c30', '#0c2810'],
  tree: ['#f0fcd8', '#78c048', '#2c7428', '#0c200c'],
  flower: ['#fff8f8', '#f8a0b8', '#e04868', '#381018'],
  water: ['#e8fcff', '#88d0f8', '#3888d0', '#0c2a58'],
  sand: ['#fffbe8', '#f8e4a8', '#d8ac60', '#483018'],
  road: ['#f4f4f0', '#b4b8c0', '#7c8090', '#24242c'],
  pave: ['#fffaf0', '#ecdcbc', '#bca070', '#383020'],
  path: ['#fff8e8', '#f4e4b8', '#c8a868', '#3c3020'],
  wall: ['#ffffff', '#ece4d4', '#a89478', '#282018'],
  stone: ['#fffaf0', '#e8d4a8', '#b09060', '#302818'],
  white: ['#ffffff', '#e8eef4', '#a8b4c4', '#202838'],
  ui: ['#ffffff', '#c8c8c8', '#686868', '#101018'],
  roofs: [
    ['#fff0e4', '#f89878', '#c83c2c', '#381010'], ['#f0f8ff', '#90bcf8', '#3c64c8', '#101838'],
    ['#f0fff0', '#98d880', '#3c9450', '#102010'], ['#f8f0ff', '#c8a4f0', '#7c4cbc', '#201030'],
    ['#fff8e0', '#f8c868', '#d07828', '#382010'], ['#fff4f4', '#e8a0a0', '#a85050', '#301818'],
  ],
};
// ---- Rasterizador mínimo: índices 0..3 (claro → oscuro), -1 transparente ----
class Raster {
  constructor(w, h) { this.w = w; this.h = h; this.d = new Int8Array(w * h).fill(-1); }
  set(x, y, c) { x = Math.floor(x); y = Math.floor(y); if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.d[y * this.w + x] = c; }
  get(x, y) { return x < 0 || y < 0 || x >= this.w || y >= this.h ? -1 : this.d[y * this.w + x]; }
  rect(x, y, w, h, c) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, c); return this; }
  ellipse(cx, cy, rx, ry, c, fn) {
    for (let y = Math.floor(cy - ry - 1); y <= cy + ry + 1; y++) for (let x = Math.floor(cx - rx - 1); x <= cx + rx + 1; x++) {
      const dx = (x + 0.5 - cx) / rx, dy = (y + 0.5 - cy) / ry, d = dx * dx + dy * dy;
      if (d <= 1) this.set(x, y, fn ? fn(x, y, dx, dy, d) : c);
    }
    return this;
  }
  poly(pts, c) {
    let minY = 1e9, maxY = -1e9; for (const p of pts) { minY = Math.min(minY, p[1]); maxY = Math.max(maxY, p[1]); }
    for (let y = Math.floor(minY); y <= maxY; y++) for (let x = 0; x < this.w; x++) {
      const px = x + 0.5, py = y + 0.5; let inside = false;
      for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const [xi, yi] = pts[i], [xj, yj] = pts[j]; if ((yi > py) !== (yj > py) && px < (xj - xi) * (py - yi) / (yj - yi) + xi) inside = !inside; }
      if (inside) this.set(x, y, c);
    }
    return this;
  }
  line(x0, y0, x1, y1, c, t = 1) {
    const n = Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))) + 1;
    for (let i = 0; i <= n; i++) { const x = x0 + (x1 - x0) * i / n, y = y0 + (y1 - y0) * i / n; if (t <= 1) this.set(x, y, c); else this.ellipse(x, y, t / 2, t / 2, c); }
    return this;
  }
  // Contorno oscuro alrededor de lo dibujado (estilo Game Boy)
  outline(c = 3, diag = false) {
    const src = this.d.slice();
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
      if (src[y * this.w + x] !== -1) continue;
      const n = (i, j) => i >= 0 && j >= 0 && i < this.w && j < this.h && src[j * this.w + i] !== -1 && src[j * this.w + i] !== c;
      if (n(x - 1, y) || n(x + 1, y) || n(x, y - 1) || n(x, y + 1) || (diag && (n(x - 1, y - 1) || n(x + 1, y + 1) || n(x + 1, y - 1) || n(x - 1, y + 1)))) this.d[y * this.w + x] = c;
    }
    return this;
  }
  mirror() { const r = new Raster(this.w, this.h); for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) r.d[y * this.w + x] = this.d[y * this.w + (this.w - 1 - x)]; return r; }
  toCanvas(pal) {
    const c = document.createElement('canvas'); c.width = this.w; c.height = this.h; const ctx = c.getContext('2d'), img = ctx.createImageData(this.w, this.h);
    const rgb = pal.map(h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]);
    for (let i = 0; i < this.d.length; i++) { const v = this.d[i]; if (v < 0) continue; const [r, g, b] = rgb[v]; img.data[i * 4] = r; img.data[i * 4 + 1] = g; img.data[i * 4 + 2] = b; img.data[i * 4 + 3] = 255; }
    ctx.putImageData(img, 0, 0); return c;
  }
}
function hash2(x, y, s = 0) { let h = (x * 374761393 + y * 668265263 + s * 2246822519) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }

// ===================== Baldosas =====================
const TILES = {};
function tileCanvas(key, pal, draw) { if (TILES[key]) return TILES[key]; const r = new Raster(TILE, TILE); draw(r); return (TILES[key] = r.toCanvas(pal)); }
const T_GRASS = (v = 0) => tileCanvas('grass' + v, PAL.grass, (r) => {
  r.rect(0, 0, 16, 16, 1);
  const pts = [[3, 4], [11, 2], [7, 10], [13, 12], [1, 13]]; for (const [x, y] of pts) if (hash2(x, y, v) < 0.8) { r.set(x, y, 2); r.set(x + 2, y, 2); r.set(x + 1, y - 1, 2); }
});
const T_TALL = (f = 0) => tileCanvas('tall' + f, PAL.tall, (r) => {
  r.rect(0, 0, 16, 16, 1);
  for (const [bx, by] of [[0, 0], [8, 0], [0, 8], [8, 8]]) {
    const o = f ? 1 : 0;
    r.poly([[bx + 0, by + 8], [bx + 2 + o, by + 1], [bx + 4, by + 8]], 2); r.poly([[bx + 3, by + 8], [bx + 5 + o, by + 2], [bx + 8, by + 8]], 2);
    r.line(bx + 2 + o, by + 1, bx + 1, by + 7, 3); r.line(bx + 5 + o, by + 2, bx + 4, by + 7, 3); r.line(bx, by + 7, bx + 7, by + 7, 3);
    r.set(bx + 2 + o, by + 3, 0); r.set(bx + 5 + o, by + 4, 0);
  }
});
const T_TREE = () => tileCanvas('tree', PAL.tree, (r) => {
  r.rect(0, 0, 16, 16, 0); const g = new Raster(16, 16);
  g.ellipse(8, 6.5, 7, 6.5, 2); g.ellipse(6, 5, 3.5, 3, 1); g.ellipse(11, 8, 2.5, 2, 1); g.rect(6, 12, 4, 4, 3); g.rect(7, 12, 2, 3, 2);
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) if (g.get(x, y) >= 0) r.set(x, y, g.get(x, y));
  for (let y = 0; y < 13; y++) for (let x = 0; x < 16; x++) { const inside = ((x + 0.5 - 8) / 7) ** 2 + ((y + 0.5 - 6.5) / 6.5) ** 2; if (inside > 0.75 && inside <= 1) r.set(x, y, 3); }
  r.set(5, 4, 0); r.set(6, 3, 0); r.set(10, 7, 0);
  // fondo de hierba bajo el árbol
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) if (r.get(x, y) === 0 && !(x >= 5 && x <= 7 && y < 5)) r.set(x, y, 0);
});
const T_PALM = () => tileCanvas('palm', PAL.tree, (r) => {
  r.rect(0, 0, 16, 16, 0); r.rect(7, 5, 2, 11, 3); r.rect(7, 6, 1, 10, 2);
  for (const [dx, dy] of [[-7, 2], [7, 2], [-5, -3], [5, -3], [-6, 5], [6, 5]]) r.line(8, 4, 8 + dx, 4 + dy, 2, 2);
  r.ellipse(8, 4, 2.5, 2, 1); r.outline(3);
});
const T_FLOWER = (f = 0) => tileCanvas('flower' + f, PAL.flower, (r) => {
  const g = T_GRASS(1); r.rect(0, 0, 16, 16, 0);
  for (const [x, y] of [[4, 4], [11, 9]]) { const o = f ? 1 : 0; r.ellipse(x + o, y, 2, 2, 2); r.set(x + o, y, 1); r.outline(3); }
});
const T_WATER = (f = 0, edges = 0) => tileCanvas('water' + f + '_' + edges, PAL.water, (r) => {
  r.rect(0, 0, 16, 16, 2);
  for (const [x, y] of [[2, 3], [9, 6], [4, 11], [12, 13]]) { const o = f ? 2 : 0; r.line(x + o, y, x + o + 3, y, 1); r.set(x + o + 1, y - 1, 0); }
  if (edges & 1) r.rect(0, 0, 16, 2, 1); if (edges & 2) r.rect(14, 0, 2, 16, 1); if (edges & 4) r.rect(0, 14, 16, 2, 1); if (edges & 8) r.rect(0, 0, 2, 16, 1);
  if (edges & 1) r.rect(0, 0, 16, 1, 0); if (edges & 4) r.rect(0, 15, 16, 1, 0);
});
const T_SAND = () => tileCanvas('sand', PAL.sand, (r) => { r.rect(0, 0, 16, 16, 1); for (let i = 0; i < 9; i++) r.set(hash2(i, 1) * 16, hash2(i, 2) * 16, 2); r.set(5, 5, 0); r.set(12, 10, 0); });
const T_ROAD = (edges = 0, mark = 0) => tileCanvas('road' + edges + '_' + mark, PAL.road, (r) => {
  r.rect(0, 0, 16, 16, 2);
  for (let i = 0; i < 6; i++) r.set(hash2(i, 7) * 16, hash2(i, 8) * 16, 3);
  if (mark === 1) r.rect(7, 2, 2, 6, 0); if (mark === 2) r.rect(2, 7, 6, 2, 0);
  if (edges & 1) { r.rect(0, 0, 16, 2, 1); r.rect(0, 2, 16, 1, 3); } if (edges & 4) { r.rect(0, 14, 16, 2, 1); r.rect(0, 13, 16, 1, 3); }
  if (edges & 8) { r.rect(0, 0, 2, 16, 1); r.rect(2, 0, 1, 16, 3); } if (edges & 2) { r.rect(14, 0, 2, 16, 1); r.rect(13, 0, 1, 16, 3); }
});
const T_ZEBRA = (vert) => tileCanvas('zebra' + vert, PAL.road, (r) => { r.rect(0, 0, 16, 16, 2); for (let i = 1; i < 16; i += 4) vert ? r.rect(0, i, 16, 2, 0) : r.rect(i, 0, 2, 16, 0); });
const T_PAVE = () => tileCanvas('pave', PAL.pave, (r) => { r.rect(0, 0, 16, 16, 1); r.rect(0, 7, 16, 1, 2); r.rect(0, 15, 16, 1, 2); r.rect(7, 0, 1, 7, 2); r.rect(15, 8, 1, 7, 2); r.set(3, 3, 0); r.set(11, 11, 0); });
const T_PATH = () => tileCanvas('path', PAL.path, (r) => { r.rect(0, 0, 16, 16, 1); for (let i = 0; i < 7; i++) r.set(hash2(i, 3) * 16, hash2(i, 4) * 16, 2); });
// Edificios vistos en 3/4: tejado (con bordes) o fachada (con ventanas)
const T_ROOF = (pi, mask) => tileCanvas('roof' + pi + '_' + mask, PAL.roofs[pi], (r) => {
  r.rect(0, 0, 16, 16, 1);
  for (let y = 3; y < 16; y += 4) r.rect(0, y, 16, 1, 2);
  for (let y = 0; y < 16; y += 4) for (let x = (y / 4 % 2) * 4; x < 16; x += 8) r.set(x, y + 1, 2);
  if (mask & 1) { r.rect(0, 0, 16, 2, 3); r.rect(0, 2, 16, 1, 0); } if (mask & 8) r.rect(0, 0, 1, 16, 3); if (mask & 2) r.rect(15, 0, 1, 16, 3);
  if (mask & 4) r.rect(0, 14, 16, 2, 3);
});
const T_WALL = (pi, variant, mask) => tileCanvas('wall' + pi + '_' + variant + '_' + mask, PAL.wall, (r) => {
  r.rect(0, 0, 16, 16, 1); r.rect(0, 0, 16, 2, 3); r.rect(0, 14, 16, 2, 2); r.rect(0, 15, 16, 1, 3);
  if (variant === 0) { r.rect(3, 4, 4, 6, 3); r.rect(4, 5, 2, 4, 2); r.set(4, 5, 0); r.rect(9, 4, 4, 6, 3); r.rect(10, 5, 2, 4, 2); r.set(10, 5, 0); }
  else if (variant === 1) { r.rect(4, 4, 8, 6, 3); r.rect(5, 5, 6, 4, 2); r.rect(5, 5, 2, 1, 0); }
  else if (variant === 2) { r.rect(5, 5, 6, 11, 3); r.rect(6, 6, 4, 10, 2); r.set(9, 11, 0); } // puerta
  if (mask & 8) r.rect(0, 0, 1, 16, 3); if (mask & 2) r.rect(15, 0, 1, 16, 3);
});
// Puerta para edificios especiales
function wallDoor() { return T_WALL(0, 2, 0); }

// ===================== Personajes (16x16) =====================
const CHAR_CACHE = new Map();
// spec: { pal: [blanco, piel, ropa, oscuro], hat: 'cap'|'hair'|'long'|'bald'|'bun', hairCol: 2|3 }
function charSprite(spec, dir, frame) {
  const key = JSON.stringify(spec) + dir + frame; let c = CHAR_CACHE.get(key); if (c) return c;
  const r = new Raster(16, 16), side = dir === 'left' || dir === 'right', up = dir === 'up';
  const bob = frame === 1 ? 1 : 0;
  // piernas
  if (side) { if (frame === 1) { r.rect(5, 13, 2, 2, 3); r.rect(9, 12, 2, 2, 3); } else r.rect(6, 13, 4, 2, 3); }
  else if (frame === 1) { r.rect(5, 13, 2, 2, 3); r.rect(9, 12, 2, 2, 3); } else if (frame === 2) { r.rect(5, 12, 2, 2, 3); r.rect(9, 13, 2, 2, 3); } else { r.rect(5, 13, 2, 2, 3); r.rect(9, 13, 2, 2, 3); }
  // cuerpo
  r.rect(4, 9 - bob, 8, 4, 2); r.rect(5, 12 - bob, 6, 1, 3);
  if (!side) { r.rect(3, 9 - bob, 1, 3, 1); r.rect(12, 9 - bob, 1, 3, 1); } else r.rect(frame ? 6 : 7, 10 - bob, 2, 2, 1);
  // cabeza
  r.ellipse(8, 5.2 - bob, 4.6, 4.3, 1);
  const hc = spec.hairCol || 3;
  if (spec.hat === 'cap') { r.ellipse(8, 3.6 - bob, 4.8, 3.2, 2); r.rect(3, 3 - bob, 10, 2, 2); r.rect(7, 1 - bob, 2, 1, 0);
    if (dir === 'down') r.rect(4, 5 - bob, 8, 1, 3); else if (dir === 'right') r.rect(9, 5 - bob, 5, 1, 3); else if (dir === 'left') r.rect(2, 5 - bob, 5, 1, 3); }
  else if (spec.hat !== 'bald') { r.ellipse(8, 3.4 - bob, 4.8, 3, hc); if (spec.hat === 'long') { r.rect(3, 4 - bob, 2, 6, hc); r.rect(11, 4 - bob, 2, 6, hc); } if (spec.hat === 'bun') r.ellipse(8, 0.8 - bob, 2, 1.5, hc); }
  if (up) { r.ellipse(8, 5 - bob, 4.4, 3.8, spec.hat === 'cap' ? 2 : hc); }
  // cara
  if (dir === 'down') { r.set(6, 6 - bob, 3); r.set(10, 6 - bob, 3); }
  else if (dir === 'right') { r.set(10, 6 - bob, 3); r.set(12, 7 - bob, 1); }
  else if (dir === 'left') { r.set(5, 6 - bob, 3); r.set(3, 7 - bob, 1); }
  r.outline(3);
  c = r.toCanvas(spec.pal); CHAR_CACHE.set(key, c); return c;
}
// La compañera: una tortuga marina pequeña que te sigue
const TURTLE_PAL = ['#ffffff', '#f8e8a0', '#58b060', '#183018'];
function turtleSprite(dir, frame) {
  const key = 'turtle' + dir + frame; let c = CHAR_CACHE.get(key); if (c) return c;
  const r = new Raster(16, 16), f = frame === 1 ? 1 : 0;
  const hx = dir === 'right' ? 13 : dir === 'left' ? 3 : 8, hy = dir === 'down' ? 12 : dir === 'up' ? 4 : 9;
  // aletas
  for (const [x, y] of [[3, 7 + f], [13, 7 - f], [4, 13 - f], [12, 13 + f]]) r.ellipse(x, y, 2, 1.4, 1);
  if (dir !== 'up') r.ellipse(hx, hy, 2.6, 2.4, 1);
  r.ellipse(8, 9, 5.6, 4.6, 2);
  for (const [x, y] of [[8, 9], [5.5, 8], [10.5, 8], [6.5, 11], [9.5, 11]]) r.ellipse(x, y, 1.2, 1, 1);
  if (dir === 'up') r.ellipse(hx, hy, 2.4, 2.2, 1);
  if (dir === 'down') { r.set(7, 12, 3); r.set(9, 12, 3); } else if (dir === 'right') r.set(14, 8, 3); else if (dir === 'left') r.set(2, 8, 3);
  r.outline(3);
  c = r.toCanvas(TURTLE_PAL); CHAR_CACHE.set(key, c); return c;
}
// Coches del tráfico (vista cenital)
function carSprite(color, horiz) {
  const key = 'car' + color + horiz; let c = CHAR_CACHE.get(key); if (c) return c;
  const r = new Raster(16, 16);
  if (horiz) { r.rect(1, 4, 14, 9, 2); r.rect(4, 5, 7, 7, 1); r.rect(5, 6, 5, 5, 0); r.rect(2, 3, 3, 1, 3); r.rect(11, 3, 3, 1, 3); r.rect(2, 13, 3, 1, 3); r.rect(11, 13, 3, 1, 3); }
  else { r.rect(4, 1, 9, 14, 2); r.rect(5, 4, 7, 7, 1); r.rect(6, 5, 5, 5, 0); r.rect(3, 2, 1, 3, 3); r.rect(3, 11, 1, 3, 3); r.rect(13, 2, 1, 3, 3); r.rect(13, 11, 1, 3, 3); }
  r.outline(3); c = r.toCanvas(['#e8f4ff', '#a8c8e8', color, '#181820']); CHAR_CACHE.set(key, c); return c;
}

// ===================== Edificios especiales y monumentos =====================
// Devuelven un canvas de (w*16)x(h*16); se estampan en el mapa ocupando esas celdas.
function bigSprite(key, w, h, pal, draw) { if (TILES[key]) return TILES[key]; const r = new Raster(w * 16, h * 16); draw(r, w * 16, h * 16); return (TILES[key] = r.toCanvas(pal)); }
function houseSprite(kind) { // centro de salud, mercado, laboratorio, metro, estación de taxis
  const conf = { salud: [4, 3, ['#ffffff', '#f8b8c0', '#e03848', '#281018']], mercat: [4, 3, ['#fffbe8', '#f8d890', '#d88830', '#382010']], lab: [5, 3, ['#ffffff', '#c8e0f8', '#4878c8', '#101830']], metro: [2, 2, ['#ffffff', '#f8c8c8', '#d02828', '#201010']] }[kind];
  const [w, h, pal] = conf;
  return bigSprite('house_' + kind, w, h, pal, (r, W, H) => {
    if (kind === 'metro') { r.rect(2, 6, W - 4, H - 6, 1); r.rect(4, 14, W - 8, H - 14, 3); for (let y = 16; y < H; y += 3) r.rect(5, y, W - 10, 1, 2); r.ellipse(W / 2, 6, 6, 6, 2); r.rect(W / 2 - 3, 3, 1, 6, 0); r.rect(W / 2 + 2, 3, 1, 6, 0); r.rect(W / 2 - 2, 4, 1, 1, 0); r.rect(W / 2 + 1, 4, 1, 1, 0); r.rect(W / 2 - 1, 5, 2, 1, 0); r.outline(3); return; }
    const roofH = 22;
    r.poly([[0, roofH], [8, 2], [W - 8, 2], [W, roofH]], 2); for (let y = 6; y < roofH; y += 4) r.rect(4, y, W - 8, 1, 3);
    r.rect(2, roofH, W - 4, H - roofH, 0); r.rect(2, roofH, W - 4, 3, 1);
    for (let x = 8; x < W - 8; x += 14) if (Math.abs(x + 3 - W / 2) > 8) { r.rect(x, roofH + 7, 8, 7, 3); r.rect(x + 1, roofH + 8, 6, 5, 1); }
    r.rect(W / 2 - 5, H - 14, 10, 14, 3); r.rect(W / 2 - 4, H - 13, 8, 13, 2);
    if (kind === 'salud') { r.rect(W / 2 - 5, 6, 10, 3, 0); r.rect(W / 2 - 1.5, 3, 3, 9, 0); }
    if (kind === 'mercat') for (let x = 0; x < W; x += 8) r.rect(x, roofH, 4, 4, 2);
    if (kind === 'lab') { r.rect(W / 2 - 8, 6, 16, 8, 0); r.rect(W / 2 - 6, 8, 12, 4, 1); }
    r.outline(3);
  });
}
// Monumentos de València (pixel art propio)
const MONUMENTS = {
  serrans: { w: 6, h: 4, pal: PAL.stone, draw(r, W, H) { for (const x of [0, W - 32]) { r.rect(x + 2, 8, 28, H - 8, 1); for (let i = 0; i < 28; i += 6) r.rect(x + 2 + i, 4, 4, 4, 1); r.rect(x + 8, 18, 4, 8, 3); r.rect(x + 20, 18, 4, 8, 3); } r.rect(32, 18, W - 64, H - 18, 1); r.rect(W / 2 - 8, H - 24, 16, 24, 3); r.ellipse(W / 2, H - 24, 8, 6, 3); for (let y = 30; y < H; y += 8) r.rect(2, y, W - 4, 1, 2); r.outline(3); } },
  micalet: { w: 3, h: 6, pal: PAL.stone, draw(r, W, H) { r.rect(8, 22, W - 16, H - 22, 1); r.rect(12, 8, W - 24, 16, 1); r.rect(14, 10, W - 28, 8, 3); r.poly([[W / 2, 0], [W / 2 - 5, 8], [W / 2 + 5, 8]], 2); for (let y = 32; y < H - 4; y += 12) { r.rect(W / 2 - 3, y, 6, 7, 3); } r.rect(8, 22, W - 16, 2, 2); r.rect(W / 2 - 5, H - 12, 10, 12, 3); r.outline(3); } },
  mercat: { w: 7, h: 4, pal: ['#fffbe8', '#f8c890', '#c86838', '#301810'], draw(r, W, H) { r.rect(4, 26, W - 8, H - 26, 1); r.ellipse(W / 2, 26, 22, 18, 2); r.ellipse(W / 2, 22, 14, 11, 1); r.rect(W / 2 - 1, 2, 2, 8, 3); r.ellipse(20, 30, 10, 8, 2); r.ellipse(W - 20, 30, 10, 8, 2); for (let x = 10; x < W - 10; x += 12) r.rect(x, 40, 6, 10, 3); r.rect(W / 2 - 6, H - 16, 12, 16, 3); r.outline(3); } },
  toros: { w: 6, h: 6, pal: ['#fff4e8', '#e8a878', '#b05830', '#301008'], draw(r, W, H) { r.ellipse(W / 2, H / 2, W / 2 - 1, H / 2 - 1, 2); r.ellipse(W / 2, H / 2, W / 2 - 10, H / 2 - 10, 0, (x, y) => 1); r.ellipse(W / 2, H / 2, W / 2 - 16, H / 2 - 16, 0); for (let a = 0; a < 24; a++) { const t = a / 24 * Math.PI * 2; r.rect(W / 2 + Math.cos(t) * (W / 2 - 5) - 1, H / 2 + Math.sin(t) * (H / 2 - 5) - 1, 2, 2, 3); } r.outline(3); } },
  ajuntament: { w: 6, h: 4, pal: PAL.stone, draw(r, W, H) { r.rect(0, 20, W, H - 20, 1); r.rect(W / 2 - 10, 4, 20, H - 4, 0); r.ellipse(W / 2, 6, 8, 6, 2); r.ellipse(W / 2, 16, 5, 5, 0); r.ellipse(W / 2, 16, 3.5, 3.5, 3); r.rect(W / 2, 13, 1, 3, 1); for (let x = 4; x < W - 4; x += 10) if (Math.abs(x - W / 2) > 12) { r.rect(x, 28, 5, 9, 3); r.rect(x, 44, 5, 9, 3); } r.rect(W / 2 - 6, H - 16, 12, 16, 3); r.outline(3); } },
  nord: { w: 7, h: 4, pal: ['#fffbe8', '#f8d878', '#d88838', '#381808'], draw(r, W, H) { r.rect(0, 22, W, H - 22, 1); r.rect(W / 2 - 18, 6, 36, 18, 1); r.ellipse(W / 2, 8, 10, 6, 2); for (let x = 2; x < W; x += 8) r.ellipse(x + 3, 22, 3, 3, 2); for (let x = 6; x < W - 6; x += 12) r.rect(x, 34, 6, 12, 3); r.rect(W / 2 - 8, H - 18, 16, 18, 3); r.ellipse(W / 2, H - 18, 8, 5, 3); r.outline(3); } },
  hemisferic: { w: 8, h: 4, pal: PAL.white, draw(r, W, H) { r.rect(0, H - 14, W, 14, 2); for (let x = 0; x < W; x += 6) r.rect(x, H - 9, 3, 1, 0); r.ellipse(W / 2, H - 14, W / 2 - 2, 30, 0); r.ellipse(W / 2, H - 14, W / 2 - 10, 20, 1); r.ellipse(W / 2, H - 18, 12, 12, 0); r.rect(0, H - 13, W, 13, 2); for (let x = 2; x < W; x += 8) r.rect(x, H - 8, 4, 1, 0); r.outline(3); } },
  palau: { w: 8, h: 5, pal: PAL.white, draw(r, W, H) { r.ellipse(W / 2, H - 4, W / 2 - 6, H - 12, 0); r.ellipse(W / 2 + 6, H - 4, W / 2 - 20, H - 26, 1); r.line(10, H - 10, W / 2, 4, 3, 2); r.line(W / 2, 4, W - 6, 30, 3, 2); r.line(W / 2 + 2, 6, W - 10, 30, 0, 2); r.rect(0, H - 6, W, 6, 2); r.outline(3); } },
  gulliver: { w: 6, h: 8, pal: ['#ffffff', '#f8d0a8', '#4878c8', '#182030'], draw(r, W, H) { r.ellipse(W / 2, 12, 11, 11, 1); r.ellipse(W / 2, 8, 11, 7, 3); r.rect(W / 2 - 11, 24, 22, 40, 2); r.line(W / 2 - 11, 28, 4, 60, 1, 6); r.line(W / 2 + 11, 28, W - 4, 60, 1, 6); r.rect(W / 2 - 10, 64, 8, 58, 3); r.rect(W / 2 + 2, 64, 8, 58, 3); r.set(W / 2 - 4, 13, 3); r.set(W / 2 + 4, 13, 3); r.outline(3); } },
  falla: { w: 3, h: 4, pal: ['#fff8f0', '#f8c8a0', '#e85838', '#381818'], draw(r, W, H) { r.rect(4, H - 14, W - 8, 14, 2); r.rect(8, H - 24, W - 16, 10, 1); r.ellipse(W / 2, 22, 11, 11, 1); r.rect(W / 2 - 12, 8, 24, 4, 3); r.rect(W / 2 - 7, 2, 14, 7, 3); r.set(W / 2 - 4, 22, 3); r.set(W / 2 + 4, 22, 3); r.ellipse(W / 2, 27, 3, 2, 2); r.outline(3); } },
  arenas: { w: 7, h: 4, pal: ['#ffffff', '#f0f0e8', '#68a8d8', '#182838'], draw(r, W, H) { r.rect(0, 18, W, H - 18, 0); r.rect(0, 14, W, 6, 2); for (let x = 4; x < W - 4; x += 9) { r.rect(x, 22, 4, H - 26, 1); r.rect(x, 22, 1, H - 26, 2); } r.rect(W / 2 - 16, 4, 32, 12, 0); r.ellipse(W / 2, 6, 10, 5, 2); r.rect(W / 2 - 6, H - 16, 12, 16, 3); r.rect(0, H - 4, W, 4, 2); r.outline(3); } },
  lliga: { w: 8, h: 5, pal: ['#ffffff', '#d8f0f8', '#58a8d0', '#102838'], draw(r, W, H) { r.rect(2, 20, W - 4, H - 20, 1); for (let x = 4; x < W - 4; x += 6) r.rect(x, 10, 3, 12, 0); r.poly([[0, 22], [W / 2, 0], [W, 22]], 2); r.rect(W / 2 - 10, H - 20, 20, 20, 3); r.rect(W / 2 - 14, 30, 28, 6, 0); r.outline(3); } },
};
function monumentCanvas(k) { const m = MONUMENTS[k]; return bigSprite('mon_' + k, m.w, m.h, m.pal, m.draw); }
