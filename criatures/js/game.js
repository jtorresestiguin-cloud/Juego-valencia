'use strict';
// ---------- Juego: exploración, historia, menús y bucle principal ----------
const G = { scene: 'boot', name: 'VICENT', rival: 'QUIQUE', look: null, team: [], box: [], bag: {}, money: 3000, dex: { seen: [], caught: [] }, medals: [], flags: {}, beaten: [], visited: [], bike: false, onBike: false, lastHeal: null, time: 0 };
const P = { i: 0, j: 0, x: 0, y: 0, dir: 'down', moving: false, phase: 0, turnT: 0 };
const F = { i: 0, j: 0, x: 0, y: 0, dir: 'down', moving: false, phase: 0 };
const PROF_SPEC = { pal: ['#ffffff', '#f8d0a8', '#f0f0f0', '#383838'], hat: 'bun', hairCol: 1 };
const RIVAL_SPEC = { pal: ['#ffffff', '#f8d0a8', '#3868d0', '#181818'], hat: 'hair', hairCol: 3 };
let NPCS = [], CARS = [], nearNPC = [], locked = 0, zoneShow = null, zoneT = 0, lastZone = '', bumpT = 0, extraSprites = [];
const LOOKS = { chico: { pal: ['#ffffff', '#f8d0a8', '#e03830', '#181818'], hat: 'cap' }, chica: { pal: ['#ffffff', '#f8d0a8', '#e8a020', '#181818'], hat: 'long', hairCol: 3 } };
const BARRIOS = [['Ciutat Vella', 39.4745, -0.3768], ["L'Eixample", 39.4660, -0.3700], ['Russafa', 39.4615, -0.3745], ['Extramurs', 39.4700, -0.3880], ['El Pla del Real', 39.4762, -0.3600], ['Benimaclet', 39.4850, -0.3600], ['Algirós', 39.4735, -0.3470], ['Camins al Grau', 39.4640, -0.3500], ['Quatre Carreres', 39.4560, -0.3650], ['El Cabanyal', 39.4690, -0.3310], ['La Malva-rosa', 39.4790, -0.3280], ['La Trinitat', 39.4825, -0.3745], ['Campanar', 39.4805, -0.3890], ['El Grau', 39.4600, -0.3310]];

// ===== Utilidades de celdas y entidades =====
const DIRV = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
const OPP = { up: 'down', down: 'up', left: 'right', right: 'left' };
function npcAt(i, j) { for (const n of nearNPC) if ((n.i === i && n.j === j) || (n.moving && n.ti === i && n.tj === j)) return n; return null; }
function carAt(i, j) { for (const c of CARS) if ((c.i === i && c.j === j) || (c.moving && c.ti === i && c.tj === j)) return c; return null; }
function followerOn() { return G.flags.starter && !G.onBike && G.team.some(m => [1, 2, 3].includes(m.id)); }
function canEnter(i, j) { return WALKABLE.has(cellT(i, j)) && !npcAt(i, j) && !carAt(i, j); }
function startMove(e, i, j, dir) { e.ti = i; e.tj = j; e.dir = dir; e.moving = true; }
function stepEntity(e, speed) {
  if (!e.moving) return false;
  const tx = e.ti * 16, ty = e.tj * 16; e.x += Math.sign(tx - e.x) * Math.min(speed, Math.abs(tx - e.x)); e.y += Math.sign(ty - e.y) * Math.min(speed, Math.abs(ty - e.y));
  e.phase += speed;
  if (e.x === tx && e.y === ty) { e.i = e.ti; e.j = e.tj; e.moving = false; return true; }
  return false;
}
function placeAt(e, i, j) { e.i = i; e.j = j; e.x = i * 16; e.y = j * 16; e.moving = false; }
function frameOf(e) { return e.moving ? (Math.floor(e.phase / 8) % 2 ? 1 : 2) : 0; }

// ===== Inicio =====
function boot() {
  fitScreen();
  ctx.fillStyle = PAPER; ctx.fillRect(0, 0, SW, SH); text('Generando València…', 22, 66);
  setTimeout(() => {
    buildMap();
    NPCS = MAP.npcs.map(n => Object.assign({ x: n.i * 16, y: n.j * 16, moving: false, phase: 0, t: Math.random() * 200 }, n));
    G.scene = 'title'; requestAnimationFrame(loop); titleScreen();
  }, 30);
}
async function titleScreen() {
  Snd.music('title'); G.scene = 'title';
  G.titleWait = true;
  await UI.push({ update() { if (Input.pressed.start || Input.pressed.a) { Snd.init(); Snd.music('title'); Snd.sfx('select'); this.resolve(); } }, draw() {} });
  G.titleWait = false;
  const has = !!localStorage.getItem(SAVE_KEY);
  const c = has ? await menu(['CONTINUAR', 'NUEVA PARTIDA'], { x: 30, y: 90, w: 100 }) : 1;
  if (c === 0 && loadGame()) { G.scene = 'overworld'; playAreaMusic(); await say('Partida cargada. ¡Bienvenido de nuevo, ' + G.name + '!'); return; }
  if (c < 0) return titleScreen();
  await intro();
}
async function intro() {
  G.scene = 'intro'; G.introArt = null; Snd.music('route');
  await say('¡Hola! ¡Bienvenido al mundo de las CRIATURAS de València!');
  await say('Me llamo GARCIA, pero todos me llaman la PROFESSORA.');
  G.introArt = 6; await say('Esta ciudad está llena de criaturas: cotorras en las palmeras, gaviotas en la playa, lagartijas en las murallas…');
  await say('Para algunos son mascotas. Otros las entrenan para luchar. Yo las estudio.');
  G.introArt = 'player';
  const look = await menu(['CHICO', 'CHICA'], { x: 100, y: 10, w: 60, cancel: false, under: () => {} }); G.look = look === 0 ? LOOKS.chico : LOOKS.chica;
  await say('Primero, dime: ¿cómo te llamas?');
  const nm = await menu(['NUEVO NOMBRE', look === 0 ? 'VICENT' : 'AMPARO', look === 0 ? 'XIMO' : 'LOLA', look === 0 ? 'NELO' : 'REMEI'], { x: 64, y: 0, w: 96, cancel: false });
  G.name = nm === 0 ? (await nameEntry('¿TU NOMBRE?', 'VICENT')).toUpperCase() : ['', look === 0 ? 'VICENT' : 'AMPARO', look === 0 ? 'XIMO' : 'LOLA', look === 0 ? 'NELO' : 'REMEI'][nm];
  await say('¡Así que te llamas ' + G.name + '!');
  G.introArt = 'rival'; await say('Este es mi nieto. Habéis sido rivales desde pequeños. ¿Cómo se llamaba?');
  const rn = await menu(['NUEVO NOMBRE', 'QUIQUE', 'PEPET', 'TONET'], { x: 64, y: 0, w: 96, cancel: false });
  G.rival = rn === 0 ? (await nameEntry('¿SU NOMBRE?', 'QUIQUE')).toUpperCase() : ['', 'QUIQUE', 'PEPET', 'TONET'][rn];
  await say('¡Eso! ¡Se llamaba ' + G.rival + '!');
  G.introArt = 'player'; await say(G.name + ', ¡tu aventura por València está a punto de empezar! ¡Un mundo de criaturas te espera!');
  G.introArt = null;
  newGame(); G.scene = 'overworld'; playAreaMusic();
  await say('Estás en el barrio de El Carmen, junto a las Torres de Serrans. El Túria queda al norte.');
}
function newGame() {
  Object.assign(G, { team: [], box: [], bag: {}, money: 3000, dex: { seen: [], caught: [] }, medals: [], flags: {}, beaten: [], visited: [], bike: false, onBike: false, time: 0 });
  placeAt(P, MAP.spawn.i, MAP.spawn.j); P.dir = 'up'; placeAt(F, P.i, P.j); G.lastHeal = { i: P.i, j: P.j };
}

// ===== Bucle principal =====
let lastT = performance.now(), acc = 0;
function loop(now) {
  acc += Math.min(100, now - lastT); lastT = now;
  while (acc >= 1000 / 60) { update(); acc -= 1000 / 60; }
  render();
  requestAnimationFrame(loop);
}
function update() {
  if (Input.pressed.mute) Snd.toggleMute();
  UI.update();
  if (G.scene === 'overworld') { G.time++; overworldUpdate(); }
  clearPressed();
}
function render() {
  if (G.scene === 'overworld') drawOverworld();
  else if (G.scene === 'battle') drawBattle();
  else if (G.scene === 'evo') G.evoDraw && G.evoDraw();
  else if (G.scene === 'title') drawTitle();
  else if (G.scene === 'intro') drawIntro();
  else { ctx.fillStyle = PAPER; ctx.fillRect(0, 0, SW, SH); }
  UI.draw();
}
function drawTitle() {
  ctx.fillStyle = '#f8f0a0'; ctx.fillRect(0, 0, SW, SH); ctx.fillStyle = '#f8d838'; ctx.fillRect(0, 0, SW, 52);
  const big = (t, x, y, col, s) => { ctx.save(); ctx.translate(x, y); ctx.scale(s, s); drawText(ctx, t, 0, 0, col); ctx.restore(); };
  big('CRIATURES', 14 + 1, 8 + 1, '#a06010', 2.4); big('CRIATURES', 14, 8, '#e03828', 2.4);
  big('de VALÈNCIA', 32, 30, '#101018', 1.4);
  text('· EDICIÓ GROGA ·', 32, 44, '#a06010');
  ctx.drawImage(creatureArt(1, false), 52, 56);
  ctx.drawImage(charSprite(LOOKS.chico, 'down', 0), 30, 92); ctx.drawImage(turtleSprite('down', (UI.frame >> 4) % 2), 112, 96);
  if (G.titleWait && (UI.frame >> 5) % 2) text('PULSA START', 47, 124);
  text('Datos: OpenStreetMap', 20, 136, '#a08030');
}
function drawIntro() {
  ctx.fillStyle = PAPER; ctx.fillRect(0, 0, SW, SH);
  const a = G.introArt;
  if (a === null || a === undefined) ctx.drawImage(charSprite(PROF_SPEC, 'down', 0), 56, 24, 48, 48);
  else if (a === 'player') ctx.drawImage(charSprite(G.look || LOOKS.chico, 'down', 0), 56, 24, 48, 48);
  else if (a === 'rival') ctx.drawImage(charSprite(RIVAL_SPEC, 'down', 0), 56, 24, 48, 48);
  else ctx.drawImage(creatureArt(a, false), 52, 20);
}

// ===== Exploración =====
function overworldUpdate() {
  // vecinos cercanos (cada medio segundo)
  if (G.time % 30 === 0) nearNPC = NPCS.filter(n => Math.abs(n.i - P.i) < 16 && Math.abs(n.j - P.j) < 14 && !(n.hidden));
  updateCars();
  for (const n of nearNPC) { if (n.moving) stepEntity(n, 1); else if (n.wander && !locked && !UI.busy()) wanderNPC(n); }
  const spd = G.onBike ? 2 : 1;
  if (P.moving) {
    const fol = followerOn(); if (fol && F.moving) stepEntity(F, spd);
    if (stepEntity(P, spd)) onArrive();
    return;
  }
  if (F.moving) stepEntity(F, spd);
  if (locked || UI.busy()) return;
  if (zoneT > 0) zoneT--;
  if (Input.pressed.start) { Snd.sfx('select'); startMenu(); return; }
  if (Input.pressed.select) { toggleBike(); return; }
  if (Input.pressed.a) { interact(); return; }
  const d = dirHeld();
  if (!d) { P.turnT = 0; return; }
  if (d !== P.dir && Input.pressed[d]) { P.dir = d; P.turnT = 5; return; }
  if (P.turnT > 0) { P.turnT--; return; }
  P.dir = d; const [ni, nj] = [P.i + DIRV[d][0], P.j + DIRV[d][1]];
  if (!canEnter(ni, nj)) { if (bumpT-- <= 0) { Snd.sfx('bump'); bumpT = 16; } return; }
  const fol = followerOn();
  if (fol) { if (Math.abs(F.i - P.i) + Math.abs(F.j - P.j) <= 1 && !(F.i === P.i && F.j === P.j)) startMove(F, P.i, P.j, dirTo(F, P)); else placeAt(F, P.i, P.j); }
  startMove(P, ni, nj, d);
}
function dirTo(a, b) { const dx = b.i - a.i, dy = b.j - a.j; return Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up'); }
function wanderNPC(n) {
  if ((n.t -= 1) > 0) return; n.t = 90 + Math.random() * 200;
  const d = pick(['up', 'down', 'left', 'right']); n.dir = d;
  if (Math.random() < 0.5) { const ni = n.i + DIRV[d][0], nj = n.j + DIRV[d][1]; if (Math.abs(ni - n.home[0]) <= 3 && Math.abs(nj - n.home[1]) <= 3 && canEnter(ni, nj) && !(ni === P.i && nj === P.j) && !(ni === F.i && nj === F.j)) startMove(n, ni, nj, d); }
}
async function onArrive() {
  const v = cellT(P.i, P.j);
  checkZone();
  if (v === T.DOOR) { const ev = MAP.events.get(P.j * MAP.W + P.i); if (ev) { locked++; try { await doorEvent(ev); } finally { locked--; } return; } }
  // encuentro de inicio (como en la edición amarilla)
  if (!G.flags.starter && v === T.TALL) { locked++; try { await starterEvent(); } finally { locked--; } return; }
  if (await checkTrainers()) return;
  if (G.team.some(m => m.hp > 0) && (v === T.TALL && Math.random() < 1 / 9 || v === T.SAND && Math.random() < 1 / 16)) {
    const z = zoneAt(P.i, P.j), w = rollWild(z);
    locked++; try { await wildBattle(makeMon(w.id, w.lvl)); } finally { locked--; }
  }
}
function checkZone() {
  const v = cellT(P.i, P.j); let name;
  if (v === T.TALL || v === T.GRASS || v === T.SAND || v === T.FLOWER) name = zoneAt(P.i, P.j).name;
  else { let best = null, bd = 1e18; for (const b of BARRIOS) { if (!b.c) b.c = MAP.toCell(b[1], b[2]); const d = (b.c[0] - P.i) ** 2 + (b.c[1] - P.j) ** 2; if (d < bd) { bd = d; best = b; } } name = best[0]; }
  if (name !== lastZone) { lastZone = name; zoneShow = name; zoneT = 120; playAreaMusic(); }
}
function playAreaMusic() {
  if (G.scene !== 'overworld') return;
  const v = cellT(P.i, P.j); Snd.music(v === T.TALL || v === T.GRASS || v === T.SAND || v === T.PATH || v === T.FLOWER ? 'route' : 'town');
}
function toggleBike() {
  if (!G.bike) { say('Necesitas el abono de Valenbisi para ir en bici.'); return; }
  G.onBike = !G.onBike; Snd.sfx('select');
  if (!G.onBike) placeAt(F, P.i, P.j); // la tortuga vuelve
}

// ===== Tráfico de ambiente =====
const CAR_COLORS = ['#e04040', '#4070e0', '#f0f0f0', '#303038', '#e0c030', '#40a050', '#f08030'];
function updateCars() {
  if (G.time % 20 === 0 && CARS.length < 7) {
    const i = P.i + randi(-12, 12), j = P.j + randi(-10, 10);
    if (Math.abs(i - P.i) > 6 || Math.abs(j - P.j) > 5) if (cellT(i, j) === T.ROAD && !carAt(i, j) && !npcAt(i, j)) {
      const dirs = Object.keys(DIRV).filter(d => cellT(i + DIRV[d][0], j + DIRV[d][1]) === T.ROAD);
      if (dirs.length) CARS.push({ i, j, x: i * 16, y: j * 16, dir: pick(dirs), moving: false, color: pick(CAR_COLORS), phase: 0, wait: 0 });
    }
  }
  for (let k = CARS.length - 1; k >= 0; k--) {
    const c = CARS[k];
    if (Math.abs(c.i - P.i) > 16 || Math.abs(c.j - P.j) > 14) { CARS.splice(k, 1); continue; }
    if (c.moving) { stepEntity(c, 2); continue; }
    let d = c.dir, ni = c.i + DIRV[d][0], nj = c.j + DIRV[d][1], nv = cellT(ni, nj);
    if (nv !== T.ROAD && nv !== T.ZEBRA || Math.random() < 0.08) {
      const opts = Object.keys(DIRV).filter(q => q !== OPP[c.dir] && [T.ROAD, T.ZEBRA].includes(cellT(c.i + DIRV[q][0], c.j + DIRV[q][1])));
      if (!opts.length) { d = OPP[c.dir]; } else d = pick(opts);
      ni = c.i + DIRV[d][0]; nj = c.j + DIRV[d][1]; c.dir = d;
      if (![T.ROAD, T.ZEBRA].includes(cellT(ni, nj))) continue;
    }
    const blocked = (ni === P.i && nj === P.j) || (P.moving && P.ti === ni && P.tj === nj) || (ni === F.i && nj === F.j) || npcAt(ni, nj) || CARS.some(o => o !== c && ((o.i === ni && o.j === nj) || (o.moving && o.ti === ni && o.tj === nj)));
    if (!blocked) startMove(c, ni, nj, d);
  }
}

// ===== Dibujo del mundo =====
const ROADISH = new Set([T.ROAD, T.ZEBRA]);
function drawCell(i, j, sx, sy) {
  const v = cellT(i, j), anim = (UI.frame >> 5) % 2;
  switch (v) {
    case T.PAVE: case T.STAMP: case T.DOOR: ctx.drawImage(T_PAVE(), sx, sy); break;
    case T.PATH: ctx.drawImage(T_PATH(), sx, sy); break;
    case T.GRASS: ctx.drawImage(T_GRASS((i * 7 + j * 3) % 3), sx, sy); break;
    case T.TALL: ctx.drawImage(T_TALL((i + j) % 2), sx, sy); break;
    case T.FLOWER: ctx.drawImage(T_GRASS(1), sx, sy); ctx.drawImage(flowerTile(anim), sx, sy); break;
    case T.TREE: ctx.drawImage(treeTile(), sx, sy); break;
    case T.PALM: ctx.drawImage(palmTile(), sx, sy); break;
    case T.SAND: ctx.drawImage(T_SAND(), sx, sy); break;
    case T.SIGN: ctx.drawImage(T_GRASS(0), sx, sy); ctx.drawImage(signTile(), sx, sy); break;
    case T.WATER: case T.SEA: {
      const isW = (a, b) => { const q = cellT(a, b); return q === T.WATER || q === T.SEA; };
      const m = (isW(i, j - 1) ? 0 : 1) | (isW(i + 1, j) ? 0 : 2) | (isW(i, j + 1) ? 0 : 4) | (isW(i - 1, j) ? 0 : 8);
      ctx.drawImage(T_WATER((anim + i) % 2, m), sx, sy); break;
    }
    case T.ROAD: case T.ZEBRA: {
      const m = (ROADISH.has(cellT(i, j - 1)) ? 0 : 1) | (ROADISH.has(cellT(i + 1, j)) ? 0 : 2) | (ROADISH.has(cellT(i, j + 1)) ? 0 : 4) | (ROADISH.has(cellT(i - 1, j)) ? 0 : 8);
      if (v === T.ZEBRA) ctx.drawImage(T_ZEBRA(ROADISH.has(cellT(i, j - 1)) ? 1 : 0), sx, sy); else ctx.drawImage(T_ROAD(m), sx, sy); break;
    }
    case T.BLD: {
      const k = j * MAP.W + i, id = MAP.b[k], same = (a, b) => cellT(a, b) === T.BLD && MAP.b[b * MAP.W + a] === id, pi = id % PAL.roofs.length;
      if (cellT(i, j + 1) === T.BLD) { const m = (same(i, j - 1) ? 0 : 1) | (same(i + 1, j) ? 0 : 2) | (same(i - 1, j) ? 0 : 8); ctx.drawImage(T_ROOF(pi, m), sx, sy); }
      else { const m = (same(i + 1, j) ? 0 : 2) | (same(i - 1, j) ? 0 : 8), h = hash2(i, id); ctx.drawImage(T_WALL(pi, h < 0.12 ? 2 : (id % 2), m), sx, sy); }
      break;
    }
    default: ctx.drawImage(T_PAVE(), sx, sy);
  }
}
function treeTile() { return tileCanvas('treeG', ['#a8e070', '#78c048', '#2c7428', '#0c200c'], (r) => { r.rect(0, 0, 16, 16, 0); r.ellipse(8, 6.5, 7, 6.5, 2); r.ellipse(6, 5, 3.5, 3, 1); r.ellipse(11, 8.5, 2.2, 1.8, 1); r.rect(6, 12, 4, 3, 3); for (let y = 0; y < 13; y++) for (let x = 0; x < 16; x++) { const q = ((x + 0.5 - 8) / 7) ** 2 + ((y + 0.5 - 6.5) / 6.5) ** 2; if (q > 0.72 && q <= 1) r.set(x, y, 3); } r.rect(5, 15, 6, 1, 1); }); }
function palmTile() { return tileCanvas('palmG', ['#a8e070', '#78c048', '#2c7428', '#0c200c'], (r) => { r.rect(0, 0, 16, 16, 0); const g = new Raster(16, 16); g.rect(7, 5, 2, 11, 3); for (const [dx, dy] of [[-7, 2], [7, 2], [-5, -3], [5, -3], [-6, 5], [6, 5]]) g.line(8, 4, 8 + dx, 4 + dy, 2, 2); g.ellipse(8, 4, 2.4, 2, 1); g.outline(3); for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) if (g.get(x, y) >= 0) r.set(x, y, g.get(x, y)); }); }
function flowerTile(f) { return tileCanvas('flowerT' + f, ['#a8e070', '#ffffff', '#f05878', '#381018'], (r) => { for (const [x, y] of [[4, 4], [11, 10]]) { const o = f ? 1 : 0; r.ellipse(x + o, y, 2.2, 2.2, 2); r.set(x + o, y, 1); } r.outline(3); }); }
function signTile() { return tileCanvas('sign', ['#fff8e0', '#e0b070', '#a06830', '#302010'], (r) => { r.rect(3, 3, 10, 7, 1); r.rect(4, 5, 8, 1, 2); r.rect(4, 7, 6, 1, 2); r.rect(7, 10, 2, 5, 2); r.outline(3); }); }

function drawOverworld() {
  const camX = Math.round(P.x - 64), camY = Math.round(P.y - 60);
  const i0 = Math.floor(camX / 16), j0 = Math.floor(camY / 16);
  for (let j = j0; j <= j0 + 9; j++) for (let i = i0; i <= i0 + 10; i++) drawCell(i, j, i * 16 - camX, j * 16 - camY);
  for (const s of MAP.stamps) {
    const sx = s.i * 16 - camX, sy = s.j * 16 - camY; if (sx > SW || sy > SH || sx + s.w * 16 < 0 || sy + s.h * 16 < 0) continue;
    ctx.drawImage(s.canvas, sx, sy);
  }
  // entidades ordenadas por profundidad
  const ents = [];
  for (const n of nearNPC) ents.push([n.y, () => ctx.drawImage(charSprite(n.spec, n.dir, frameOf(n)), n.x - camX, n.y - camY - 4), n]);
  for (const c of CARS) ents.push([c.y, () => ctx.drawImage(carSprite(c.color, c.dir === 'left' || c.dir === 'right'), c.x - camX, c.y - camY)]);
  for (const e of extraSprites) ents.push([e.y, () => ctx.drawImage(e.sprite(), e.x - camX, e.y - camY - 4)]);
  if (followerOn()) ents.push([F.y, () => ctx.drawImage(turtleSprite(F.dir, frameOf(F) ? 1 : 0), F.x - camX, F.y - camY - 2), F]);
  ents.push([P.y, () => { if (G.onBike) drawBike(P.x - camX, P.y - camY); ctx.drawImage(charSprite(G.look, P.dir, G.onBike ? 0 : frameOf(P)), P.x - camX, P.y - camY - 4 - (G.onBike ? 2 : 0)); }, P]);
  ents.sort((a, b) => a[0] - b[0]);
  for (const [, fn, e] of ents) { fn(); if (e && !e.moving && cellT(e.i, e.j) === T.TALL) ctx.drawImage(T_TALL((e.i + e.j) % 2), 0, 10, 16, 6, e.x - camX, e.y - camY + 10, 16, 6); }
  for (const n of nearNPC) if (n.exclaim) { box(n.x - camX + 2, n.y - camY - 20, 12, 14); text('!', n.x - camX + 6, n.y - camY - 16); }
  if (zoneT > 0 && zoneShow) { const w = textWidth(zoneShow) + 16; box(0, 0, w, 20); text(zoneShow, 8, 7); }
}
function drawBike(x, y) { ctx.fillStyle = INK; ctx.fillRect(x + 2, y + 11, 4, 4); ctx.fillRect(x + 10, y + 11, 4, 4); ctx.fillStyle = '#e03828'; ctx.fillRect(x + 4, y + 11, 8, 2); }

// ===== Interacción =====
async function interact() {
  const [di, dj] = DIRV[P.dir], ti = P.i + di, tj = P.j + dj;
  const n = npcAt(ti, tj);
  locked++;
  try {
    if (n) { n.dir = OPP[P.dir]; await talkNPC(n); return; }
    if (followerOn() && F.i === ti && F.j === tj) { F.dir = OPP[P.dir]; await talkFollower(); return; }
    const v = cellT(ti, tj);
    if (v === T.SIGN) await say('▶ ' + MAP.signs.get(tj * MAP.W + ti));
    else if (v === T.WATER || v === T.SEA) await say('El agua brilla con el sol. Algo se mueve bajo la superficie…');
    else if (v === T.STAMP) await say('Es un edificio muy famoso de València.');
    else if (v === T.BLD) await say(pick(['La puerta está cerrada.', 'Huele a paella desde la ventana…', 'Se oye una tele dentro.']));
  } finally { locked--; }
}
async function talkFollower() {
  const m = G.team.find(x => [1, 2, 3].includes(x.id)), nm = monName(m).toUpperCase();
  Snd.sfx('cry', m.id);
  const happy = m.hp / m.maxhp;
  extraSprites.push({ x: F.x, y: F.y - 14, sprite: () => heartSprite() });
  await say(happy < 0.3 ? nm + ' parece muy cansada…' : pick([nm + ' te mira y mueve las aletas.', '¡' + nm + ' está muy contenta!', nm + ' quiere ir a la playa.', nm + ' olfatea la orxata.', nm + ' se ríe a su manera.']));
  extraSprites.length = 0;
}
function heartSprite() { return tileCanvas('heart', ['#ffffff', '#f898b8', '#e03868', '#301018'], (r) => { r.ellipse(6, 6, 3, 3, 2); r.ellipse(10, 6, 3, 3, 2); r.poly([[3, 7], [13, 7], [8, 13]], 2); r.set(6, 5, 1); r.outline(3); }); }
async function talkNPC(n) {
  if (n.master !== undefined) return masterTalk(n);
  if (n.trainer) {
    if (G.beaten.includes(n.id)) { await say(pick(['¡Me has dado una buena lección!', 'Seguiré entrenando en el Túria.', '¡Qué fuerte eres!'])); return; }
    return trainerBattle(n);
  }
  if (n.special) return n.special(n);
  await say(n.line);
}
async function checkTrainers() {
  for (const n of nearNPC) {
    if (!n.trainer || G.beaten.includes(n.id) || n.moving) continue;
    const [dx, dy] = DIRV[n.dir]; let i = n.i, j = n.j, seenP = false;
    for (let k = 1; k <= 4; k++) { i += dx; j += dy; if (i === P.i && j === P.j) { seenP = true; break; } if (!WALKABLE.has(cellT(i, j)) || npcAt(i, j)) break; }
    if (!seenP) continue;
    locked++;
    try {
      Snd.sfx('exclaim'); n.exclaim = true; await wait(40); n.exclaim = false;
      while (Math.abs(n.i - P.i) + Math.abs(n.j - P.j) > 1) { startMove(n, n.i + dx, n.j + dy, n.dir); await UI.push({ update() { if (!n.moving) this.resolve(); else stepEntity(n, 1); }, draw() {} }); }
      P.dir = OPP[n.dir]; await trainerBattle(n);
    } finally { locked--; }
    return true;
  }
  return false;
}
async function trainerBattle(n) {
  const t = n.trainer; await say(t.line);
  const r = await battle({ trainer: { cls: t.cls, name: t.name, team: t.team.map(([id, l]) => makeMon(id, l)), money: t.money, spec: n.spec, lose: '¡Vaya! ¡Me has ganado!' } });
  if (r === 'win') G.beaten.push(n.id); else if (r === 'lose') await blackout();
}
async function wildBattle(mon) { const r = await battle({ wild: mon }); if (r === 'lose') await blackout(); }
async function blackout() {
  for (const m of G.team) { m.hp = m.maxhp; m.status = null; for (const x of m.moves) x.pp = MOVES[x.k][4]; }
  placeAt(P, G.lastHeal.i, G.lastHeal.j); P.dir = 'down'; placeAt(F, P.i, P.j); CARS.length = 0;
  nearNPC = NPCS.filter(n => Math.abs(n.i - P.i) < 16 && Math.abs(n.j - P.j) < 14);
  G.scene = 'overworld'; playAreaMusic();
  await say('Has despertado en el Centro de Salud. Tus criaturas se han recuperado.');
}

// ===== Historia =====
async function starterEvent() {
  Snd.music('battle');
  const prof = { x: P.x, y: (P.j + 3) * 16, sprite: () => charSprite(PROF_SPEC, 'up', 0) }; extraSprites.push(prof);
  await say('PROFESSORA: ¡Eh! ¡Espera! ¡No entres en la hierba alta!');
  for (let k = 0; k < 2; k++) { await UI.push({ t: 0, update() { prof.y -= 1; if (++this.t >= 16) this.resolve(); }, draw() {} }); }
  P.dir = 'down';
  await say('PROFESSORA: ¡Las criaturas salvajes viven ahí! Sin una criatura propia es peligroso…');
  G.scene = 'evo'; G.evoDraw = () => { ctx.fillStyle = PAPER; ctx.fillRect(0, 0, SW, SH); ctx.drawImage(creatureArt(1, false), 52, 20); };
  Snd.sfx('cry', 1); await say('¡Una CARETETA salvaje ha salido del Túria!');
  await say('¡La PROFESSORA lanzó un CÀNTER!'); Snd.sfx('throw'); await wait(30); Snd.sfx('shake'); await wait(20); Snd.sfx('shake'); await wait(20); Snd.sfx('caught');
  await say('¡Ya está! ¡CARETETA atrapada!');
  G.scene = 'overworld'; Snd.music('route');
  await say('PROFESSORA: Esta tortuga boba nació en la playa y ha subido por el cauce del Túria. Qué raro…');
  await say('PROFESSORA: ¿Sabes qué? ¡Quédatela tú, ' + G.name + '!');
  const m = makeMon(1, 5); G.team.push(m); caught(1);
  Snd.music('item'); await say(G.name + ' ha recibido una CARETETA.'); await wait(60); Snd.music('route');
  await say('PROFESSORA: Parece que no le gusta estar dentro del cànter… ¡Te va a seguir a todas partes!');
  placeAt(F, P.i, P.j);
  const rival = { x: P.x + 32, y: P.y, sprite: () => charSprite(RIVAL_SPEC, 'left', 0) }; extraSprites.push(rival);
  await say(G.rival + ': ¡Yaya! ¡Yo también quiero una criatura!');
  await say('PROFESSORA: ¡' + G.rival + '! Bueno… toma este GATET, que se coló esta mañana en el laboratorio.');
  await say(G.rival + ': ¡Genial! ' + G.name + ', ¡vamos a ver cuál es mejor! ¡Lucha conmigo!');
  const r = await battle({ trainer: { cls: 'Rival', name: G.rival, team: [makeMon(4, 5)], money: 175, spec: RIVAL_SPEC, champion: false, friendly: true, lose: '¡Bah! ¡He tenido mala suerte!' } });
  extraSprites.length = 0; extraSprites.push(prof);
  for (const x of G.team) { x.hp = x.maxhp; x.status = null; }
  if (r !== 'win') await say(G.rival + ': ¡Ja! ¡Mi GATET es el mejor!');
  await say('PROFESSORA: ¡Qué combate! Toma, esto os será útil.');
  G.bag.canter = 5; G.bag.orxata = 3; Snd.music('item');
  await say(G.name + ' ha recibido 5 CÀNTERS y 3 ORXATAS.'); await wait(40); Snd.music('route');
  await say('PROFESSORA: Con los cànters puedes capturar criaturas salvajes. ¡Primero debilítalas!');
  await say('PROFESSORA: En la ciudad hay 8 MAESTROS que esperan delante de los monumentos. Vence a todos y podrás entrar en la LLIGA de la Ciutat de les Arts.');
  await say('PROFESSORA: La primera es VICENTA, en las Torres de Serrans, aquí al lado. ¡Suerte!');
  await say('PROFESSORA: Y si tus criaturas se cansan, ve a un CENTRO DE SALUD: los tiene la cruz roja.');
  G.flags.starter = true; extraSprites.length = 0; playAreaMusic(); save();
}
async function masterTalk(n) {
  const k = n.master, m = PLACES.masters[k];
  if (G.medals.includes(k)) { await say(m.name.toUpperCase() + ': ¡Sigue así! ' + (k < 7 ? 'El siguiente maestro te espera.' : '¡Ve a la LLIGA de la Ciutat de les Arts!')); return; }
  if (G.medals.length < k) { await say(m.name.toUpperCase() + ': Soy ' + m.title.toUpperCase() + '. Vuelve cuando tengas ' + k + ' medalla' + (k > 1 ? 's' : '') + '.'); return; }
  await say(m.name.toUpperCase() + ': ¡Hola! Soy ' + m.title.toUpperCase() + '. Mis criaturas son de tipo ' + TYPE_NAME[m.type] + '.');
  await say(m.name.toUpperCase() + ': ¿Quieres mi ' + m.medal.toUpperCase() + '? ¡Tendrás que vencerme!');
  const r = await battle({ trainer: { cls: MASTER_F[k] ? 'Maestra' : 'Maestro', name: m.name.toUpperCase(), team: m.team.map(([id, l]) => makeMon(id, l)), money: m.team[m.team.length - 1][1] * 100, spec: n.spec, master: k, lose: '¡Increíble! ¡Me has vencido!' } });
  if (r !== 'win') { if (r === 'lose') await blackout(); return; }
  G.medals.push(k); Snd.music('item');
  await say('¡' + G.name + ' ha recibido la ' + m.medal.toUpperCase() + '!'); await wait(50); playAreaMusic();
  if (k === 0) { G.bike = true; Snd.music('item'); await say(m.name.toUpperCase() + ': Y toma esto: ¡un ABONO de VALENBISI! Pulsa SELECT para subir a la bici.'); await wait(40); playAreaMusic(); }
  if (k === 7) await say(m.name.toUpperCase() + ': ¡Tienes las 8 medallas! La LLIGA te espera en la Ciutat de les Arts, junto al Museu de les Ciències.');
  save();
}

// ===== Puertas =====
async function doorEvent(ev) {
  Snd.sfx('door');
  const back = () => { placeAt(P, P.i, P.j + 1); P.dir = 'down'; if (followerOn()) placeAt(F, P.i, P.j + 1 < MAP.H && canEnter(P.i, P.j + 1) ? P.j + 1 : P.j); };
  if (ev.type === 'salud') {
    await say('¡Bienvenido al CENTRO DE SALUD! Aquí cuidamos de tus criaturas.');
    for (;;) {
      const c = await menu(['CURAR', 'ORDENADOR', 'SALIR'], { x: 96, y: 40, w: 64 });
      if (c === 0) { for (const m of G.team) { m.hp = m.maxhp; m.status = null; for (const x of m.moves) x.pp = MOVES[x.k][4]; } Snd.music('heal'); await say('Un momento…'); await wait(80); await say('¡Listo! Tus criaturas están como nuevas.'); playAreaMusic(); G.lastHeal = { i: P.i, j: P.j + 1 }; }
      else if (c === 1) await pcMenu(); else break;
    }
    await say('¡Vuelve cuando quieras!'); back(); return;
  }
  if (ev.type === 'mercat') { await shop(ev.name); back(); return; }
  if (ev.type === 'metro') { await metro(ev); back(); return; }
  if (ev.type === 'lab') { await labTalk(); back(); return; }
  if (ev.type === 'lliga') { await lliga(); back(); return; }
  if (ev.type === 'monument') { await say('Está cerrado. ' + (PLACES.masters[ev.master] ? 'El maestro espera fuera.' : '')); back(); return; }
  back();
}
async function labTalk() {
  if (!G.flags.starter) { await say('El laboratorio de la PROFESSORA está vacío. Ha salido hacia el Túria…'); return; }
  const c = G.dex.caught.length;
  await say('PROFESSORA: ¡Hola, ' + G.name + '! A ver tu GUÍA… ¡Has atrapado ' + c + ' tipos de criaturas!');
  await say(c < 10 ? 'PROFESSORA: Sigue buscando en el Túria y en los parques. ¡Cada zona tiene sus especies!' : c < 25 ? 'PROFESSORA: ¡Muy bien! Prueba en la playa de la Malva-rosa: allí viven criaturas marinas.' : c < 46 ? 'PROFESSORA: ¡Increíble! Ya conoces casi toda la fauna de València.' : 'PROFESSORA: ¡Has completado la GUÍA! ¡Eres una leyenda!');
}
async function shop(name) {
  await say('¡Bienvenido al ' + name.toUpperCase() + '! ¿Qué te pongo?');
  const stock = ['canter', 'supercanter', 'orxata', 'fartons', 'paella', 'antidot', 'linimento', 'despertador', 'bunyols'].filter(k => k !== 'supercanter' || G.medals.length >= 3);
  for (;;) {
    const i = await menu(stock.map(k => (ITEMS[k].name + '           ').slice(0, 11) + String(ITEMS[k].price).padStart(5) + '€'), { x: 0, y: 0, w: 160, h: stock.length * 16 + 10,
      extra: () => { box(96, 104, 64, 40); text('DINERO', 102, 112); text(G.money + '€', 102, 126); } });
    if (i < 0) break;
    const k = stock[i]; let q = 1;
    const ok = await UI.push({ update() { if (Input.pressed.up) q = Math.min(99, q + 1); if (Input.pressed.down) q = Math.max(1, q - 1); if (Input.pressed.right) q = Math.min(99, q + 10); if (Input.pressed.left) q = Math.max(1, q - 10); if (Input.pressed.a) this.resolve(true); if (Input.pressed.b) this.resolve(false); },
      draw() { box(40, 60, 120, 36); text('×' + q, 50, 68); text((ITEMS[k].price * q) + '€', 96, 68); text('▲▼ cantidad', 50, 82); } });
    if (!ok) continue;
    if (G.money < ITEMS[k].price * q) { await say('¡No tienes dinero suficiente!'); continue; }
    G.money -= ITEMS[k].price * q; G.bag[k] = (G.bag[k] || 0) + q; Snd.sfx('caught'); await say('¡Aquí tienes! ' + q + ' × ' + ITEMS[k].name.toUpperCase() + '.');
  }
  await say('¡Gracias! ¡Vuelve pronto!');
}
async function metro(ev) {
  const st = MAP.metros[ev.id];
  if (!G.visited.includes(ev.id)) { G.visited.push(ev.id); await say('Has descubierto la estación de metro ' + st.name.toUpperCase() + '.'); }
  const dests = G.visited.filter(k => k !== ev.id);
  if (!dests.length) { await say('Desde aquí podrás viajar a otras estaciones que descubras.'); return; }
  await say('METRO DE VALÈNCIA. ¿A qué estación quieres ir?');
  const c = await menu(dests.map(k => MAP.metros[k].name.toUpperCase()).concat(['SALIR']), { x: 40, y: 0, w: 120 });
  if (c < 0 || c >= dests.length) return;
  const d = MAP.metros[dests[c]];
  for (let k = 0; k < 2; k++) { G.scene = 'fade'; await wait(10); }
  placeAt(P, d.i, d.j - 1); CARS.length = 0; nearNPC = NPCS.filter(n => Math.abs(n.i - P.i) < 16 && Math.abs(n.j - P.j) < 14);
  G.scene = 'overworld'; await say('Has llegado a ' + d.name.toUpperCase() + '.');
}
async function pcMenu() {
  for (;;) {
    const c = await menu(['DEPOSITAR', 'RETIRAR', 'SALIR'], { x: 80, y: 0, w: 80 });
    if (c === 0) { if (G.team.length <= 1) { await say('¡Necesitas llevar al menos una criatura!'); continue; } const i = await partyMenu('menu'); if (i < 0) continue; const [m] = G.team.splice(i, 1); G.box.push(m); await say(monName(m).toUpperCase() + ' se ha guardado en el ordenador.'); }
    else if (c === 1) { if (!G.box.length) { await say('No hay criaturas guardadas.'); continue; } if (G.team.length >= 6) { await say('¡Tu equipo está lleno!'); continue; } const i = await menu(G.box.map(m => monName(m).toUpperCase() + ' Nv' + m.lvl), { x: 40, y: 0, w: 120, h: Math.min(136, G.box.length * 16 + 10) }); if (i < 0) continue; const [m] = G.box.splice(i, 1); G.team.push(m); await say('¡' + monName(m).toUpperCase() + ' vuelve a tu equipo!'); }
    else break;
  }
}
async function lliga() {
  if (G.medals.length < 8) { await say('LLIGA DE CRIATURES DE VALÈNCIA. Sólo pueden entrar quienes tengan las 8 medallas. Tienes ' + G.medals.length + '.'); return; }
  if (G.flags.champion) { await say('Tu nombre brilla en el MURO DE LA FAMA de la LLIGA.'); return; }
  await say('¡Bienvenido a la LLIGA! El campeón te espera dentro…');
  await say(G.rival + ': ¡' + G.name + '! ¡Llegas tarde! ¡Yo ya soy el CAMPEÓN de la LLIGA!');
  await say(G.rival + ': He entrenado sin parar desde aquel día en el Túria. ¡Prepárate!');
  const team = [[5, 47], [27, 46], [25, 46], [17, 47], [35, 48], [23, 49]].map(([id, l]) => makeMon(id, l));
  const r = await battle({ trainer: { cls: 'Campeón', name: G.rival, team, money: 5000, spec: RIVAL_SPEC, champion: true, lose: '¡No puede ser! ¡Mi reinado ha durado muy poco!' } });
  if (r !== 'win') { if (r === 'lose') await blackout(); return; }
  G.flags.champion = true; Snd.music('title');
  await say('PROFESSORA: ¡' + G.name + '! ¡Eres el nuevo CAMPEÓN de la LLIGA de València!');
  await say('PROFESSORA: Y fíjate en tu ' + monName(G.team.find(m => [1, 2, 3].includes(m.id)) || G.team[0]).toUpperCase() + ': ¡nunca se ha separado de ti!');
  await say('Tu equipo ha entrado en el MURO DE LA FAMA.');
  await say('PROFESSORA: Por cierto… unos pescadores dicen haber visto una FOCA MONJETA en la escollera del puerto. ¿Será verdad?');
  addFoca(); save(); playAreaMusic();
}
function addFoca() {
  if (G.flags.foca || NPCS.some(n => n.id === 'foca')) return;
  const [ci, cj] = MAP.toCell(39.4760, -0.3233); let p = null;
  for (let r = 0; r < 40 && !p; r++) for (let dj = -r; dj <= r && !p; dj++) for (let di = -r; di <= r && !p; di++) if (cellT(ci + di, cj + dj) === T.SAND) p = [ci + di, cj + dj];
  if (!p) return;
  const foca = { id: 'foca', i: p[0], j: p[1], x: p[0] * 16, y: p[1] * 16, dir: 'down', moving: false, phase: 0, spec: { pal: ['#ffffff', '#d0d8e0', '#687890', '#101820'], hat: 'bald' },
    special: async (n) => { Snd.sfx('cry', 47); await say('¡Auuu!'); const r = await battle({ wild: makeMon(47, 50) }); if (r === 'lose') await blackout(); G.flags.foca = true; n.hidden = true; NPCS.splice(NPCS.indexOf(n), 1); nearNPC = nearNPC.filter(x => x !== n); save(); } };
  NPCS.push(foca);
}

// ===== Menú START =====
async function startMenu() {
  locked++;
  try {
    for (;;) {
      const items = (G.flags.starter ? ['GUÍA', 'CRIATURAS'] : []).concat(['MOCHILA', G.name, 'GUARDAR', 'SONIDO', 'SALIR']);
      const c = await menu(items, { x: 88, y: 0, w: 72, start: 0 }); if (c < 0) return;
      const it = items[c];
      if (it === 'GUÍA') await dexMenu();
      else if (it === 'CRIATURAS') await teamMenu();
      else if (it === 'MOCHILA') { const k = await bagMenu(false); if (k) { if (ITEMS[k].ball) await say('¡Ahora no se puede usar!'); else { const t = await partyMenu('item'); if (t >= 0) await useItem(k, t, false); } } }
      else if (it === G.name) await trainerCard();
      else if (it === 'GUARDAR') { if (await yesNo('¿Quieres guardar la partida?')) { save(); Snd.sfx('caught'); await say(G.name + ' ha guardado la partida.'); } }
      else if (it === 'SONIDO') await say(Snd.toggleMute() ? 'Sonido desactivado.' : 'Sonido activado.');
      else return;
    }
  } finally { locked--; }
}
async function teamMenu() {
  for (;;) {
    const i = await partyMenu('menu'); if (i < 0) return;
    const c = await menu(['DATOS', 'CAMBIAR', 'SALIR'], { x: 96, y: 60, w: 64 });
    if (c === 0) await summary(G.team[i]);
    else if (c === 1) { const j = await partyMenu('menu'); if (j >= 0 && j !== i) { [G.team[i], G.team[j]] = [G.team[j], G.team[i]]; Snd.sfx('select'); } }
  }
}
function trainerCard() {
  return UI.push({ update() { if (Input.pressed.a || Input.pressed.b) this.resolve(); }, draw() {
    box(0, 0, 160, 144); text('FICHA DE ENTRENADOR', 22, 8); ctx.drawImage(charSprite(G.look, 'down', 0), 120, 24, 32, 32);
    text('NOMBRE: ' + G.name, 10, 26); text('DINERO: ' + G.money + '€', 10, 38); text('GUÍA: ' + G.dex.caught.length + '/47', 10, 50);
    const mins = Math.floor(G.time / 3600); text('TIEMPO: ' + Math.floor(mins / 60) + 'h ' + (mins % 60) + 'min', 10, 62);
    text('MEDALLAS', 10, 80);
    for (let k = 0; k < 8; k++) { const x = 12 + k * 18, y = 94, has = G.medals.includes(k); ctx.fillStyle = has ? ['#a07040', '#d0a020', '#4080d0', '#e04020', '#e0c020', '#9040a0', '#40a040', '#2090d0'][k] : '#d8d8d0'; ctx.beginPath(); ctx.arc(x + 6, y + 6, 6, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = INK; ctx.stroke(); }
    if (G.flags.champion) text('★ CAMPEÓN DE LA LLIGA ★', 12, 118);
  } });
}
async function dexMenu() {
  const list = SPECIES.filter(Boolean);
  const i = await UI.push({ i: 0, top: 0, update() {
    if (Input.pressed.down && this.i < list.length - 1) this.i++; if (Input.pressed.up && this.i > 0) this.i--;
    if (Input.pressed.right) this.i = Math.min(list.length - 1, this.i + 7); if (Input.pressed.left) this.i = Math.max(0, this.i - 7);
    if (this.i < this.top) this.top = this.i; if (this.i > this.top + 6) this.top = this.i - 6;
    if (Input.pressed.a) this.resolve(this.i); if (Input.pressed.b) this.resolve(-1);
  }, draw() {
    box(0, 0, 160, 144); text('GUÍA  VISTAS ' + G.dex.seen.length + '  CAPT. ' + G.dex.caught.length, 6, 6);
    for (let k = 0; k < 7; k++) { const s = list[this.top + k]; if (!s) break; const y = 22 + k * 16, known = G.dex.seen.includes(s.id);
      text(String(s.id).padStart(3, '0'), 14, y); if (G.dex.caught.includes(s.id)) text('●', 36, y); text(known ? s.name.toUpperCase() : '----------', 46, y); }
    text('▶', 6, 22 + (this.i - this.top) * 16);
  } });
  if (i < 0) return;
  const s = list[i]; if (!G.dex.seen.includes(s.id)) { await say('Todavía no has visto esta criatura.'); return dexMenu(); }
  await UI.push({ update() { if (Input.pressed.a || Input.pressed.b) this.resolve(); }, draw() {
    box(0, 0, 160, 144); ctx.drawImage(creatureArt(s.id, false), 6, 6); text(s.name.toUpperCase(), 68, 10); text('Nº' + String(s.id).padStart(3, '0'), 68, 22);
    text(s.types.map(t => TYPE_NAME[t]).join('/'), 68, 34);
    if (G.dex.caught.includes(s.id)) wrapText(s.dex, 24).slice(0, 5).forEach((l, k) => text(l, 8, 70 + k * 12)); else text('Atrápala para saber más.', 8, 70);
  } });
  return dexMenu();
}

// ===== Guardado =====
const SAVE_KEY = 'criatures-vlc-groga';
function save() {
  try {
    const data = Object.assign({}, G, { scene: undefined, onBike: false, pos: { i: P.i, j: P.j, dir: P.dir }, team: G.team.map(m => Object.assign({}, m, { canEvolve: undefined })) });
    localStorage.setItem(SAVE_KEY, JSON.stringify(data));
  } catch (e) { }
}
function loadGame() {
  try {
    const d = JSON.parse(localStorage.getItem(SAVE_KEY)); if (!d) return false;
    Object.assign(G, d); G.scene = 'overworld'; G.onBike = false;
    placeAt(P, d.pos.i, d.pos.j); P.dir = d.pos.dir || 'down'; placeAt(F, P.i, P.j);
    if (G.flags.champion && !G.flags.foca) addFoca();
    nearNPC = NPCS.filter(n => Math.abs(n.i - P.i) < 16 && Math.abs(n.j - P.j) < 14);
    return true;
  } catch (e) { return false; }
}
setInterval(() => { if (G.scene === 'overworld' && G.flags.starter && !locked) save(); }, 30000);
window.__vlc = { G, P, MAP: () => MAP, T, battle, makeMon };
boot();
