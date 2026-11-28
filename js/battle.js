'use strict';
// ---------- Combates por turnos (estilo primera generación) ----------
const ITEMS = {
  canter: { name: 'Cànter', price: 200, ball: 1, desc: 'Cántaro de cerámica de Manises. Sirve para capturar criaturas salvajes.' },
  supercanter: { name: 'Supercànter', price: 600, ball: 1.6, desc: 'Cántaro esmaltado. Captura mejor que el normal.' },
  orxata: { name: 'Orxata', price: 300, heal: 20, desc: 'Orxata fresquita. Recupera 20 PS.' },
  fartons: { name: 'Fartons', price: 700, heal: 50, desc: 'Bollos para mojar. Recuperan 50 PS.' },
  paella: { name: 'Paella', price: 1500, heal: 999, desc: 'Una paella de verdad. Recupera todos los PS.' },
  antidot: { name: 'Antídoto', price: 100, cure: 'psn', desc: 'Cura el envenenamiento.' },
  linimento: { name: 'Linimento', price: 200, cure: 'par', desc: 'Cura la parálisis.' },
  despertador: { name: 'Despertador', price: 250, cure: 'slp', desc: 'Despierta a una criatura dormida.' },
  bunyols: { name: 'Buñuelos', price: 1500, revive: 0.5, desc: 'Buñuelos de calabaza. Reaniman a una criatura debilitada.' },
};
const SPECIAL_TYPES = new Set(['AGU', 'FUE', 'PLA', 'ELE', 'PSI']);
const STATUS_TXT = { psn: 'ENV', par: 'PAR', slp: 'DOR' };
const B = { on: false };
const stageMul = (s) => s >= 0 ? (2 + s) / 2 : 2 / (2 - s);
const accMul = (s) => s >= 0 ? (3 + s) / 3 : 3 / (3 - s);

// ===== Iconos pequeños de las criaturas =====
const ICON_CACHE = new Map();
function creatureIcon(id) {
  let c = ICON_CACHE.get(id); if (c) return c;
  const r = new Raster(16, 16); PLANS[SPECIES[id].art.plan](artG(r, 16 / 56), SPECIES[id].art, false); r.outline(3);
  c = r.toCanvas(SPECIES[id].art.pal); ICON_CACHE.set(id, c); return c;
}

// ===== Dibujo de la pantalla de combate =====
function drawBattle() {
  ctx.fillStyle = PAPER; ctx.fillRect(0, 0, SW, SH);
  const f = B.foe, m = B.me;
  // plataformas
  ctx.fillStyle = '#d8e0c8'; ctx.beginPath(); ctx.ellipse(124, 50, 30, 6, 0, 0, Math.PI * 2); ctx.fill(); ctx.beginPath(); ctx.ellipse(36, 92, 34, 6, 0, 0, Math.PI * 2); ctx.fill();
  // criatura rival
  if (f && B.foeVis && !(B.foeFlash && (UI.frame >> 2) % 2)) {
    const art = creatureArt(f.id, false), y = 0 + B.foeDrop; ctx.save(); ctx.beginPath(); ctx.rect(0, 0, SW, 56); ctx.clip();
    ctx.drawImage(art, 96 + B.foeX, y); ctx.restore();
  }
  if (B.trainerSprite && B.showTrainer) ctx.drawImage(B.trainerSprite, 104 + B.foeX, 2, 48, 48);
  // criatura propia (de espaldas, píxeles dobles)
  if (m && B.meVis && !(B.meFlash && (UI.frame >> 2) % 2)) { ctx.save(); ctx.beginPath(); ctx.rect(0, 40, 80, 56); ctx.clip(); ctx.drawImage(creatureArt(m.id, true), 8 + B.meX, 40 + B.meDrop, 56, 56); ctx.restore(); }
  if (B.playerSprite && B.showPlayer) ctx.drawImage(B.playerSprite, 12 + B.meX, 44, 48, 48);
  // marcadores
  if (f && B.foeVis) {
    text(monName(f).toUpperCase(), 6, 6); text('Nv' + f.lvl, 18, 16); if (f.status) text(STATUS_TXT[f.status], 52, 16);
    text('PS', 10, 26); hpBar(24, 27, 48, B.foeHp, f.maxhp); ctx.fillStyle = INK; ctx.fillRect(8, 33, 68, 1); ctx.fillRect(76, 26, 1, 8);
    if (G.dex.caught.includes(f.id) && B.wild) text('●', 76, 6);
  }
  if (m && B.meVis) {
    text(monName(m).toUpperCase(), 80, 58); text('Nv' + m.lvl, 104, 68); if (m.status) text(STATUS_TXT[m.status], 134, 68);
    text('PS', 84, 76); hpBar(98, 77, 48, B.meHp, m.maxhp); text(Math.ceil(B.meHp) + '/' + m.maxhp, 104, 84);
    ctx.fillStyle = INK; ctx.fillRect(152, 64, 1, 30); ctx.fillRect(82, 94, 71, 1);
  }
  if (B.ball) { const p = B.ball; drawCanter(p.x, p.y, p.shake); }
  if (B.flash) { ctx.fillStyle = B.flash; ctx.fillRect(0, 0, SW, SH); }
}
function drawCanter(x, y, shake = 0) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(shake * 0.35);
  ctx.fillStyle = INK; ctx.fillRect(-4, -5, 8, 10); ctx.fillStyle = '#d87838'; ctx.fillRect(-3, -4, 6, 8); ctx.fillStyle = '#3868c8'; ctx.fillRect(-3, -1, 6, 2); ctx.fillStyle = INK; ctx.fillRect(-2, -6, 4, 2); ctx.restore();
}
function battleTick(frames, fn) { return UI.push({ t: 0, update() { fn && fn(this.t / frames, this.t); if (++this.t > frames) this.resolve(); }, draw() {} }); }
async function animHP(side) {
  const mon = side === 'me' ? B.me : B.foe, key = side === 'me' ? 'meHp' : 'foeHp';
  await UI.push({ update() { const d = mon.hp - B[key]; if (Math.abs(d) < 0.5) { B[key] = mon.hp; this.resolve(); } else B[key] += Math.sign(d) * Math.max(0.5, Math.abs(d) / 12); }, draw() {} });
}
async function flash(side) { B[side + 'Flash'] = true; await battleTick(24); B[side + 'Flash'] = false; }

// ===== Bucle de combate =====
// opts: { wild: mon } o { trainer: { name, cls, team:[mons], money, master, spec, lines } }
async function battle(opts) {
  Object.assign(B, { on: true, foe: null, me: null, showTrainer: false, trainerSprite: null, showPlayer: false, wild: !!opts.wild, trainer: opts.trainer || null, foeVis: false, meVis: false, foeX: 0, meX: 0, foeDrop: 0, meDrop: 0, flash: null, ball: null, runs: 0, participants: new Set() });
  B.st = { me: { atk: 0, def: 0, spd: 0, spc: 0, acc: 0 }, foe: { atk: 0, def: 0, spd: 0, spc: 0, acc: 0 } };
  B.sleep = { me: 0, foe: 0 };
  Snd.music(opts.trainer ? (opts.trainer.master !== undefined || opts.trainer.champion ? 'master' : 'battle') : 'battle');
  // transición
  for (let k = 0; k < 3; k++) { B.flash = '#101018'; await battleTick(5); B.flash = PAPER; await battleTick(5); }
  B.flash = null; G.scene = 'battle';
  const foeTeam = opts.wild ? [opts.wild] : opts.trainer.team;
  B.foe = foeTeam[0]; B.foeHp = B.foe.hp;
  B.playerSprite = charSprite(G.look, 'up', 0); B.showPlayer = true;
  if (opts.wild) {
    B.foeVis = true; B.foeX = 70; await battleTick(30, (p) => { B.foeX = 70 * (1 - p); });
    seen(B.foe.id); Snd.sfx('cry', B.foe.id);
    await say('¡Un ' + monName(B.foe).toUpperCase() + ' salvaje apareció!');
  } else {
    B.trainerSprite = charSprite(opts.trainer.spec, 'down', 0); B.showTrainer = true; B.foeX = 70; await battleTick(30, (p) => { B.foeX = 70 * (1 - p); });
    await say('¡' + opts.trainer.cls + ' ' + opts.trainer.name + ' quiere luchar!');
    B.showTrainer = false; await sendFoe(B.foe);
  }
  B.showPlayer = false;
  let me = G.team.find(m => m.hp > 0); await sendMine(me, true);
  let result = null;
  while (!result) {
    const act = await chooseAction();
    if (act.type === 'run') {
      if (!B.wild) { await say('¡No puedes huir de un combate contra un entrenador!'); continue; }
      B.runs++; const p = clamp(B.me.spd / Math.max(1, B.foe.spd) * 0.6 + 0.25 * B.runs, 0.3, 1);
      if (Math.random() < p) { Snd.sfx('flee'); await say('¡Escapaste sin problemas!'); result = 'run'; break; }
      await say('¡No puedes escapar!'); await foeTurn(); if (await checkFaints()) result = B.result; continue;
    }
    if (act.type === 'item') {
      const r = await useItem(act.item, act.target, true);
      if (r === 'caught') { result = 'caught'; break; }
      if (r === 'used') { await foeTurn(); if (await checkFaints()) result = B.result; }
      continue;
    }
    if (act.type === 'switch') { await withdraw(); await sendMine(G.team[act.idx]); await foeTurn(); if (await checkFaints()) result = B.result; continue; }
    // ataque: orden por prioridad y velocidad
    const myMove = act.move, foeMove = pickFoeMove();
    const pr = (mv) => (MOVES[mv][5] && MOVES[mv][5].priority) || 0;
    const sp = (mon, side) => mon.spd * stageMul(B.st[side].spd) * (mon.status === 'par' ? 0.25 : 1);
    const meFirst = pr(myMove) !== pr(foeMove) ? pr(myMove) > pr(foeMove) : sp(B.me, 'me') === sp(B.foe, 'foe') ? Math.random() < 0.5 : sp(B.me, 'me') > sp(B.foe, 'foe');
    const order = meFirst ? [['me', myMove], ['foe', foeMove]] : [['foe', foeMove], ['me', myMove]];
    for (const [side, mv] of order) {
      const att = side === 'me' ? B.me : B.foe; if (att.hp <= 0) continue;
      await doMove(side, mv);
      if (B.me.hp <= 0 || B.foe.hp <= 0) break;
    }
    if (B.me.hp > 0 && B.foe.hp > 0) for (const side of meFirst ? ['me', 'foe'] : ['foe', 'me']) await endTurn(side);
    if (await checkFaints()) result = B.result;
  }
  // final
  if (result === 'win' && B.trainer) {
    Snd.music('victory'); B.showTrainer = true; B.foeVis = false; B.foeX = 0;
    await say('¡Has vencido a ' + B.trainer.cls + ' ' + B.trainer.name + '!');
    if (B.trainer.lose) await say(B.trainer.lose);
    G.money += B.trainer.money; await say('¡Has ganado ' + B.trainer.money + ' €!');
  } else if (result === 'win') Snd.music('victory');
  if (result === 'lose' && !(opts.trainer && opts.trainer.friendly)) {
    await say('¡No te quedan criaturas que puedan luchar!'); await say(G.name + ' se ha desmayado…');
    G.money = Math.floor(G.money / 2);
  }
  for (const m of G.team) m.statusTurns = 0;
  B.on = false; G.scene = 'overworld';
  await checkEvolutions();
  return result;
}
async function sendFoe(mon) {
  B.foe = mon; B.foeHp = mon.hp; B.st.foe = { atk: 0, def: 0, spd: 0, spc: 0, acc: 0 }; B.foeVis = true; B.foeDrop = 0; B.foeX = 0;
  seen(mon.id); await say(B.trainer.cls + ' ' + B.trainer.name + ' envió a ' + monName(mon).toUpperCase() + '.', { auto: 50 }); Snd.sfx('cry', mon.id);
}
async function sendMine(mon, first) {
  B.me = mon; B.meHp = mon.hp; B.st.me = { atk: 0, def: 0, spd: 0, spc: 0, acc: 0 }; B.participants.add(mon);
  B.meVis = true; B.meDrop = 0; B.meX = -60; await battleTick(16, (p) => { B.meX = -60 * (1 - p); });
  Snd.sfx('cry', mon.id); await say('¡Adelante, ' + monName(mon).toUpperCase() + '!', { auto: 40 });
}
async function withdraw() { await say('¡' + monName(B.me).toUpperCase() + ', vuelve!', { auto: 40 }); await battleTick(14, (p) => { B.meX = -60 * p; }); B.meVis = false; }
async function chooseAction() {
  for (;;) {
    const c = await menu(['LUCHAR', 'EQUIPO', 'BOLSA', 'HUIR'], { cols: 2, x: 60, y: 96, w: 100, h: 48, colW: 46, cancel: false,
      under: () => { box(0, 96, 160, 48); text('¿Qué hará', 5, 106); text(monName(B.me).toUpperCase().slice(0, 8) + '?', 5, 122); } });
    if (c === 0) {
      const mv = await moveMenu(); if (!mv) continue;
      if (mv === 'nopp') { await say('¡No quedan PP para ese ataque!'); continue; }
      return { type: 'fight', move: mv };
    }
    if (c === 1) { const i = await partyMenu('battle'); if (i < 0) continue; if (G.team[i] === B.me) { await say('¡' + monName(B.me).toUpperCase() + ' ya está luchando!'); continue; } if (G.team[i].hp <= 0) { await say('¡No le quedan fuerzas para luchar!'); continue; } return { type: 'switch', idx: i }; }
    if (c === 2) { const it = await bagMenu(true); if (!it) continue; if (ITEMS[it].ball) return { type: 'item', item: it }; const t = await partyMenu('item'); if (t < 0) continue; return { type: 'item', item: it, target: t }; }
    if (c === 3) return { type: 'run' };
  }
}
async function moveMenu() {
  const mv = B.me.moves;
  if (mv.every(m => m.pp <= 0)) return 'forcejeo';
  const i = await menu(mv.map(m => MOVES[m.k][0].toUpperCase()), { x: 0, y: 64, w: 160, h: mv.length * 16 + 10, colW: 140,
    extra: (k) => { box(0, 40, 96, 26); const m = mv[k]; text('TIPO/' + TYPE_NAME[MOVES[m.k][1]], 6, 46); text('PP ' + m.pp + '/' + MOVES[m.k][4], 6, 56); } });
  if (i < 0) return null; if (mv[i].pp <= 0) return 'nopp'; return mv[i].k;
}
function pickFoeMove() {
  const f = B.foe, avail = f.moves.filter(m => m.pp > 0); if (!avail.length) return 'forcejeo';
  if (B.trainer && Math.random() < (B.trainer.master !== undefined || B.trainer.champion ? 0.75 : 0.4)) {
    let best = avail[0], bs = -1;
    for (const m of avail) { const [, ty, pw] = MOVES[m.k]; const s = (pw || 20) * typeMult(ty, SPECIES[B.me.id].types) * (SPECIES[f.id].types.includes(ty) ? 1.5 : 1); if (s > bs) { bs = s; best = m; } }
    return best.k;
  }
  return pick(avail).k;
}
async function foeTurn() { await doMove('foe', pickFoeMove()); }
MOVES.forcejeo = ['Forcejeo', 'NOR', 50, 100, 1];

async function doMove(side, mvKey) {
  const att = side === 'me' ? B.me : B.foe, def = side === 'me' ? B.foe : B.me, other = side === 'me' ? 'foe' : 'me';
  const pre = side === 'foe' && B.wild ? 'El ' + monName(att).toUpperCase() + ' salvaje' : side === 'foe' ? 'El ' + monName(att).toUpperCase() + ' rival' : monName(att).toUpperCase();
  const defName = side === 'me' && B.wild ? 'el ' + monName(def).toUpperCase() + ' salvaje' : monName(def).toUpperCase();
  // estados que impiden actuar
  if (att.status === 'slp') {
    if (B.sleep[side] > 0) { B.sleep[side]--; await say(pre + ' está dormido.'); return; }
    att.status = null; await say('¡' + pre + ' se despertó!');
  }
  if (att.status === 'par' && Math.random() < 0.25) { await say('¡' + pre + ' está paralizado! No puede moverse.'); return; }
  const mv = MOVES[mvKey], [name, type, power, acc, , eff] = mv;
  const slot = att.moves.find(m => m.k === mvKey); if (slot) slot.pp--;
  await say(pre + ' usó ' + name.toUpperCase() + '.', { auto: 45 });
  const accOk = Math.random() * 100 < acc * accMul(B.st[side].acc);
  if (!accOk) { await say('¡Pero falló!'); return; }
  if (power > 0) {
    const mult = typeMult(type, SPECIES[def.id].types);
    if (mult === 0) { await say('No afecta a ' + defName + '…'); return; }
    const special = SPECIAL_TYPES.has(type), crit = Math.random() < SPECIES[att.id].base[3] / 512;
    let A = special ? att.spc : att.atk, Dd = special ? def.spc : def.def;
    if (!crit) { A *= stageMul(B.st[side][special ? 'spc' : 'atk']); Dd *= stageMul(B.st[other][special ? 'spc' : 'def']); }
    const L = att.lvl * (crit ? 2 : 1);
    let dmg = Math.floor(Math.floor(Math.floor(2 * L / 5 + 2) * A * power / Math.max(1, Dd)) / 50) + 2;
    if (SPECIES[att.id].types.includes(type)) dmg = Math.floor(dmg * 1.5);
    dmg = Math.max(1, Math.floor(dmg * mult * randi(217, 255) / 255));
    Snd.sfx(mult > 1 ? 'superhit' : 'hit');
    await flash(other);
    def.hp = Math.max(0, def.hp - dmg); await animHP(other);
    if (crit) await say('¡Un golpe crítico!', { auto: 40 });
    if (mult > 1) await say('¡Es muy eficaz!', { auto: 40 }); else if (mult < 1) await say('No es muy eficaz…', { auto: 40 });
    if (mvKey === 'forcejeo') { att.hp = Math.max(0, att.hp - Math.max(1, Math.floor(dmg / 4))); await animHP(side); await say(pre + ' se ha hecho daño.'); }
    if (eff && eff.chance && def.hp > 0 && Math.random() * 100 < eff.chance) await applyEffect(eff, side, other, att, def, pre, defName, true);
  } else if (eff) await applyEffect(eff, side, other, att, def, pre, defName, false);
}
const STAT_NAME = { atk: 'ATAQUE', def: 'DEFENSA', spd: 'VELOCIDAD', spc: 'ESPECIAL', acc: 'PRECISIÓN' };
async function applyEffect(eff, side, other, att, def, pre, defName, secondary) {
  if (eff.stat) {
    const tgt = eff.self ? side : other, mon = eff.self ? att : def, nm = eff.self ? pre : defName, cur = B.st[tgt][eff.stat];
    const nv = clamp(cur + eff.n, -6, 6);
    if (nv === cur) { if (!secondary) await say('¡No tiene ningún efecto!'); return; }
    B.st[tgt][eff.stat] = nv;
    await say('¡' + (eff.stat === 'acc' ? 'La ' : eff.stat === 'def' ? 'La ' : eff.stat === 'spd' ? 'La ' : 'El ') + STAT_NAME[eff.stat] + ' de ' + nm + (eff.n > 0 ? ' subió' : ' bajó') + (Math.abs(eff.n) > 1 ? ' mucho!' : '!'));
  }
  if (eff.status) {
    if (def.status) { if (!secondary) await say('¡Pero falló!'); return; }
    if (eff.status === 'psn' && SPECIES[def.id].types.includes('VEN')) { if (!secondary) await say('No afecta a ' + defName + '…'); return; }
    def.status = eff.status;
    if (eff.status === 'slp') B.sleep[other] = randi(1, 3);
    await say({ psn: '¡' + defName + ' fue envenenado!', par: '¡' + defName + ' está paralizado! Puede que no se mueva.', slp: '¡' + defName + ' se quedó dormido!' }[eff.status]);
  }
}
async function endTurn(side) {
  const mon = side === 'me' ? B.me : B.foe;
  if (mon.status === 'psn' && mon.hp > 0) { mon.hp = Math.max(0, mon.hp - Math.max(1, Math.floor(mon.maxhp / 16))); await animHP(side); await say(monName(mon).toUpperCase() + ' sufre por el veneno.', { auto: 40 }); }
}
// Comprueba debilitados. Devuelve true si el combate termina (B.result)
async function checkFaints() {
  if (B.foe.hp <= 0) {
    Snd.sfx('faint'); await battleTick(20, (p) => { B.foeDrop = p * 56; }); B.foeVis = false;
    await say('¡' + (B.wild ? 'El ' + monName(B.foe).toUpperCase() + ' salvaje' : 'El ' + monName(B.foe).toUpperCase() + ' rival') + ' se debilitó!');
    // experiencia para quien ha luchado
    const sp = SPECIES[B.foe.id], total = Math.floor(sp.exp * B.foe.lvl / 7 * (B.trainer ? 1.5 : 1));
    const parts = [...B.participants].filter(m => m.hp > 0 && G.team.includes(m));
    for (const m of parts) await gainExp(m, Math.max(1, Math.floor(total / parts.length)));
    if (B.trainer) { const next = B.trainer.team.find(m => m.hp > 0); if (next) { await sendFoe(next); return false; } }
    B.result = 'win'; return true;
  }
  if (B.me.hp <= 0) {
    Snd.sfx('faint'); await battleTick(20, (p) => { B.meDrop = p * 56; }); B.meVis = false;
    await say('¡' + monName(B.me).toUpperCase() + ' se debilitó!');
    B.participants.delete(B.me);
    if (!G.team.some(m => m.hp > 0)) { B.result = 'lose'; return true; }
    if (B.wild && await yesNo('¿Quieres usar otra criatura?') === false) {
      const p = clamp(0.5 + 0.25 * B.runs, 0, 1); if (Math.random() < p) { await say('¡Escapaste sin problemas!'); B.result = 'run'; return true; } await say('¡No puedes escapar!');
    }
    let i; do { i = await partyMenu('forced'); } while (i < 0 || G.team[i].hp <= 0);
    await sendMine(G.team[i]); return false;
  }
  return false;
}
async function gainExp(m, n) {
  m.exp += n; await say(monName(m).toUpperCase() + ' ganó ' + n + ' puntos de experiencia.', { auto: 50 });
  while (m.lvl < 100 && m.exp >= expForLevel(m.lvl + 1)) {
    const oldMax = m.maxhp; m.lvl++; recalcMon(m); m.hp = Math.min(m.maxhp, m.hp + (m.maxhp - oldMax)); m.canEvolve = true;
    if (m === B.me) B.meHp = m.hp;
    Snd.sfx('levelup'); await say('¡' + monName(m).toUpperCase() + ' subió al nivel ' + m.lvl + '!');
    for (const [l, mv] of SPECIES[m.id].learn) if (l === m.lvl) await learnMove(m, mv);
  }
}
async function learnMove(m, mv) {
  if (m.moves.some(x => x.k === mv)) return;
  const nm = monName(m).toUpperCase(), mvn = MOVES[mv][0].toUpperCase();
  if (m.moves.length < 4) { m.moves.push({ k: mv, pp: MOVES[mv][4] }); Snd.sfx('levelup'); await say('¡' + nm + ' aprendió ' + mvn + '!'); return; }
  await say(nm + ' quiere aprender ' + mvn + ', pero ya conoce cuatro ataques.');
  if (!await yesNo('¿Olvidar un ataque para aprender ' + mvn + '?')) { await say(nm + ' no aprendió ' + mvn + '.'); return; }
  const i = await menu(m.moves.map(x => MOVES[x.k][0].toUpperCase()), { x: 30, y: 20, w: 130 });
  if (i < 0) { await say(nm + ' no aprendió ' + mvn + '.'); return; }
  const old = MOVES[m.moves[i].k][0].toUpperCase(); m.moves[i] = { k: mv, pp: MOVES[mv][4] };
  await say('1, 2 y… ¡Pum! ' + nm + ' olvidó ' + old + ' y aprendió ' + mvn + '.');
}
async function checkEvolutions() {
  for (const m of G.team) {
    const s = SPECIES[m.id]; if (!m.canEvolve) continue; m.canEvolve = false;
    if (!s.evo || m.lvl < s.evo[0]) continue;
    const to = s.evo[1], nm = monName(m).toUpperCase();
    G.scene = 'evo'; let showNew = false, cancelled = false;
    const drawEvo = () => { ctx.fillStyle = PAPER; ctx.fillRect(0, 0, SW, SH); const a = creatureArt(showNew ? to : m.id, false); ctx.drawImage(a, 52, 24); };
    G.evoDraw = drawEvo; Snd.music('title');
    await say('¿Eh? ¡' + nm + ' está evolucionando!');
    await UI.push({ t: 0, update() { this.t++; const sp = Math.max(4, 30 - this.t / 8); showNew = Math.floor(this.t / sp) % 2 === 1; if (Input.pressed.b) { cancelled = true; this.resolve(); } if (this.t > 220) { showNew = true; this.resolve(); } }, draw() {} });
    if (cancelled) { showNew = false; await say('¿Eh? ' + nm + ' ha dejado de evolucionar.'); }
    else { const keepNick = m.nick; m.id = to; recalcMon(m); seen(to); caught(to); Snd.sfx('caught'); await say('¡Enhorabuena! ¡' + nm + ' evolucionó a ' + SPECIES[to].name.toUpperCase() + '!'); m.nick = keepNick; for (const [l, mv] of SPECIES[to].learn) if (l === m.lvl) await learnMove(m, mv); }
    G.scene = 'overworld'; G.evoDraw = null;
  }
  playAreaMusic();
}

// ===== Objetos =====
async function useItem(key, target, inBattle) {
  const it = ITEMS[key];
  if (it.ball) {
    if (!inBattle) { await say('¡Ahora no se puede usar!'); return 'no'; }
    if (!B.wild) { await say('¡No puedes capturar la criatura de otro entrenador!'); return 'no'; }
    G.bag[key]--; await say(G.name + ' lanzó un ' + it.name.toUpperCase() + '.', { auto: 30 });
    Snd.sfx('throw');
    await battleTick(26, (p) => { B.ball = { x: 30 + p * 95, y: 80 - Math.sin(p * Math.PI) * 60 - p * 40, shake: p * 8 }; });
    B.flash = '#ffffff'; await battleTick(4); B.flash = null; B.foeVis = false; B.ball = { x: 125, y: 44, shake: 0 };
    const f = B.foe, sp = SPECIES[f.id];
    let a = (3 * f.maxhp - 2 * f.hp) * sp.catchRate * it.ball / (3 * f.maxhp); if (f.status === 'slp') a *= 2; else if (f.status) a *= 1.5;
    const p = clamp(a / 255, 0, 1), ok = Math.random() < p, shakes = ok ? 3 : p > 0.6 ? 3 : p > 0.3 ? 2 : p > 0.1 ? 1 : 0;
    for (let s = 0; s < shakes; s++) { await battleTick(16); Snd.sfx('shake'); await battleTick(16, (q) => { B.ball.shake = Math.sin(q * Math.PI * 2); }); B.ball.shake = 0; }
    await battleTick(16);
    if (ok) {
      Snd.sfx('caught'); await say('¡Ya está! ¡' + monName(f).toUpperCase() + ' atrapado!');
      const isNew = !G.dex.caught.includes(f.id); caught(f.id);
      if (isNew) await say('Se han añadido los datos de ' + monName(f).toUpperCase() + ' a la GUÍA.');
      f.status = null; B.ball = null;
      if (G.team.length < 6) G.team.push(f); else { G.box.push(f); await say(monName(f).toUpperCase() + ' se ha enviado al ordenador del Centro de Salud.'); }
      B.on = false; G.scene = 'overworld'; playAreaMusic(); return 'caught';
    }
    B.ball = null; B.foeVis = true;
    await say(['¡Oh, no! ¡Se ha escapado!', '¡Vaya! ¡Parecía que lo tenías!', '¡Argh! ¡Casi!', '¡Qué pena! ¡Por muy poco!'][shakes]);
    return 'used';
  }
  const m = G.team[target];
  if (it.revive) { if (m.hp > 0) { await say('¡No tendría ningún efecto!'); return 'no'; } m.hp = Math.floor(m.maxhp * it.revive); G.bag[key]--; await say('¡' + monName(m).toUpperCase() + ' se ha reanimado!'); return 'used'; }
  if (m.hp <= 0) { await say('¡No tendría ningún efecto!'); return 'no'; }
  if (it.heal) {
    if (m.hp >= m.maxhp) { await say('¡No tendría ningún efecto!'); return 'no'; }
    const before = m.hp; m.hp = Math.min(m.maxhp, m.hp + it.heal); G.bag[key]--;
    if (inBattle && m === B.me) await animHP('me');
    await say(monName(m).toUpperCase() + ' recuperó ' + (m.hp - before) + ' PS.'); return 'used';
  }
  if (it.cure) { if (m.status !== it.cure) { await say('¡No tendría ningún efecto!'); return 'no'; } m.status = null; G.bag[key]--; await say('¡' + monName(m).toUpperCase() + ' se ha curado!'); return 'used'; }
  return 'no';
}

// ===== Pantallas de equipo, mochila y ficha =====
function drawParty(sel, msg) {
  ctx.fillStyle = PAPER; ctx.fillRect(0, 0, SW, SH);
  G.team.forEach((m, k) => {
    const y = 2 + k * 16; ctx.drawImage(creatureIcon(m.id), 8, y);
    text(monName(m).toUpperCase(), 28, y + 1); text('Nv' + m.lvl, 104, y + 1); if (m.status) text(STATUS_TXT[m.status], 134, y + 1);
    hpBar(44, y + 10, 48, m.hp, m.maxhp); text(m.hp + '/' + m.maxhp, 104, y + 9 > 0 ? y + 9 : 0);
  });
  if (sel >= 0) text('▶', 1, 3 + sel * 16);
  box(0, 104, 160, 40); text(msg, 8, 114);
}
function partyMenu(mode) {
  const msg = { battle: '¿Qué criatura?', item: '¿Usar con cuál?', forced: 'Elige la siguiente.', menu: 'Elige una criatura.', give: '¿Cuál?' }[mode] || 'Elige.';
  return UI.push({ i: 0, update() {
    if (Input.pressed.up && this.i > 0) { this.i--; Snd.sfx('blip'); } if (Input.pressed.down && this.i < G.team.length - 1) { this.i++; Snd.sfx('blip'); }
    if (Input.pressed.a) { Snd.sfx('select'); this.resolve(this.i); } else if (Input.pressed.b && mode !== 'forced') { Snd.sfx('blip'); this.resolve(-1); }
  }, draw() { drawParty(this.i, msg); } });
}
function bagMenu(inBattle) {
  const keys = Object.keys(ITEMS).filter(k => G.bag[k] > 0);
  if (!keys.length) return say('¡La mochila está vacía!').then(() => null);
  const items = keys.map(k => (ITEMS[k].name + '            ').slice(0, 12) + '×' + G.bag[k]);
  return menu(items, { x: 8, y: 0, w: 152, h: Math.min(96, items.length * 16 + 10),
    extra: (i) => { box(0, 96, 160, 48); wrapText(ITEMS[keys[i]].desc, 24).slice(0, 2).forEach((l, k) => text(l, 8, 106 + k * 16)); } }).then(i => i < 0 ? null : keys[i]);
}
function summary(m) {
  return UI.push({ update() { if (Input.pressed.a || Input.pressed.b) { Snd.sfx('blip'); this.resolve(); } }, draw() {
    ctx.fillStyle = PAPER; ctx.fillRect(0, 0, SW, SH); const s = SPECIES[m.id];
    ctx.drawImage(creatureArt(m.id, false), 4, 4); text(monName(m).toUpperCase(), 66, 6); text('Nº' + String(m.id).padStart(3, '0') + '  Nv' + m.lvl, 66, 16);
    text(s.types.map(t => TYPE_NAME[t]).join('/'), 66, 26); text('PS ' + m.hp + '/' + m.maxhp, 66, 36); hpBar(66, 46, 60, m.hp, m.maxhp);
    text('ATQ ' + m.atk, 4, 64); text('DEF ' + m.def, 4, 74); text('VEL ' + m.spd, 4, 84); text('ESP ' + m.spc, 4, 94);
    m.moves.forEach((x, k) => { text(MOVES[x.k][0].toUpperCase(), 64, 64 + k * 10); text(x.pp + '', 146, 64 + k * 10); });
    const nxt = m.lvl < 100 ? expForLevel(m.lvl + 1) - m.exp : 0; text('EXP siguiente nivel: ' + nxt, 4, 112); text('Estado: ' + (m.status ? STATUS_TXT[m.status] : 'OK'), 4, 124);
  } });
}
function seen(id) { if (!G.dex.seen.includes(id)) G.dex.seen.push(id); }
function caught(id) { seen(id); if (!G.dex.caught.includes(id)) G.dex.caught.push(id); }
