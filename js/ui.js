'use strict';
// ---------- Pantalla, controles y cuadros de diálogo / menús estilo Game Boy ----------
const SW = 160, SH = 144;
const screen = document.getElementById('screen');
const ctx = screen.getContext('2d'); ctx.imageSmoothingEnabled = false;
const INK = '#101018', PAPER = '#f8f8f0';

// ===== Controles =====
const Input = { held: {}, pressed: {}, repeat: {} };
const KEYMAP = { ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
  KeyZ: 'a', KeyJ: 'a', Space: 'a', KeyX: 'b', KeyK: 'b', Backspace: 'b', Escape: 'b', Enter: 'start', ShiftLeft: 'select', ShiftRight: 'select', KeyC: 'select', KeyM: 'mute' };
function press(btn) { if (!Input.held[btn]) Input.pressed[btn] = true; Input.held[btn] = true; Snd.init(); }
function release(btn) { Input.held[btn] = false; }
window.addEventListener('keydown', (e) => { const b = KEYMAP[e.code]; if (!b) return; e.preventDefault(); if (!e.repeat) press(b); });
window.addEventListener('keyup', (e) => { const b = KEYMAP[e.code]; if (b) release(b); });
window.addEventListener('blur', () => { for (const k in Input.held) Input.held[k] = false; });
document.querySelectorAll('[data-btn]').forEach((el) => {
  const b = el.dataset.btn;
  const on = (e) => { e.preventDefault(); press(b); el.classList.add('down'); }, off = (e) => { e.preventDefault(); release(b); el.classList.remove('down'); };
  el.addEventListener('touchstart', on, { passive: false }); el.addEventListener('touchend', off, { passive: false }); el.addEventListener('touchcancel', off, { passive: false });
  el.addEventListener('mousedown', on); el.addEventListener('mouseup', off); el.addEventListener('mouseleave', (e) => { if (Input.held[b]) off(e); });
});
// cruceta táctil: se puede deslizar el dedo entre direcciones
const dpad = document.getElementById('dpad');
if (dpad) {
  const dirs = ['up', 'down', 'left', 'right'];
  const upd = (e) => {
    e.preventDefault(); const t = e.touches[0]; dirs.forEach(release);
    if (!t) return; const r = dpad.getBoundingClientRect(), dx = t.clientX - r.left - r.width / 2, dy = t.clientY - r.top - r.height / 2;
    if (Math.hypot(dx, dy) < 8) return; press(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up'));
  };
  dpad.addEventListener('touchstart', upd, { passive: false }); dpad.addEventListener('touchmove', upd, { passive: false });
  dpad.addEventListener('touchend', (e) => { e.preventDefault(); dirs.forEach(release); }, { passive: false });
}
function clearPressed() { for (const k in Input.pressed) delete Input.pressed[k]; }
function dirHeld() { for (const d of ['up', 'down', 'left', 'right']) if (Input.held[d]) return d; return null; }

// ===== Dibujo de cajas y textos =====
function box(x, y, w, h) {
  ctx.fillStyle = PAPER; ctx.fillRect(x, y, w, h);
  ctx.fillStyle = INK;
  ctx.fillRect(x + 1, y + 1, w - 2, 1); ctx.fillRect(x + 1, y + h - 2, w - 2, 1); ctx.fillRect(x + 1, y + 1, 1, h - 2); ctx.fillRect(x + w - 2, y + 1, 1, h - 2);
  ctx.fillRect(x + 3, y + 3, w - 6, 1); ctx.fillRect(x + 3, y + h - 4, w - 6, 1); ctx.fillRect(x + 3, y + 3, 1, h - 6); ctx.fillRect(x + w - 4, y + 3, 1, h - 6);
}
function text(t, x, y, col = INK) { drawText(ctx, t, x, y, col); }
function hpBar(x, y, w, hp, max) {
  const f = clamp(hp / max, 0, 1), col = f > 0.5 ? '#38b048' : f > 0.2 ? '#e8b820' : '#e03828';
  ctx.fillStyle = INK; ctx.fillRect(x, y, w + 2, 4); ctx.fillStyle = PAPER; ctx.fillRect(x + 1, y + 1, w, 2); ctx.fillStyle = col; ctx.fillRect(x + 1, y + 1, Math.ceil(w * f), 2);
}

// ===== Pila de elementos de interfaz (diálogos, menús) =====
const UI = {
  stack: [], frame: 0,
  busy() { return this.stack.length > 0; },
  push(w) { return new Promise((res) => { w.resolve = (v) => { this.stack.splice(this.stack.indexOf(w), 1); res(v); }; this.stack.push(w); }); },
  update() { this.frame++; const top = this.stack[this.stack.length - 1]; if (top) top.update(); },
  draw() { for (const w of this.stack) w.draw(); },
};
// Texto con efecto de máquina de escribir; A para avanzar
function say(msg, opts = {}) {
  const lines = wrapText(msg, 24), pages = [];
  for (let i = 0; i < lines.length; i += 2) pages.push(lines.slice(i, i + 2));
  const w = { page: 0, chars: 0, auto: opts.auto, t: 0,
    update() {
      const total = this.pages[this.page].join('').length;
      if (this.chars < total) { this.chars += Input.held.a || Input.held.b ? 3 : 1; if (this.chars >= total) this.t = 0; return; }
      this.t++;
      if ((this.auto && this.t > this.auto) || Input.pressed.a || Input.pressed.b) { Snd.sfx('blip'); if (this.page < this.pages.length - 1) { this.page++; this.chars = 0; } else this.resolve(); }
    },
    draw() {
      box(0, 96, 160, 48); let left = this.chars;
      this.pages[this.page].forEach((l, k) => { const s = [...l].slice(0, Math.max(0, left)).join(''); left -= [...l].length; text(s, 8, 106 + k * 16); });
      if (!this.auto && this.chars >= this.pages[this.page].join('').length && (UI.frame >> 4) % 2) text('▼', 146, 132);
    } };
  w.pages = pages.length ? pages : [['']];
  return UI.push(w);
}
// Menú vertical (o en rejilla). Devuelve el índice elegido o -1 si se cancela con B.
function menu(items, opts = {}) {
  const cols = opts.cols || 1, rows = Math.ceil(items.length / cols), colW = opts.colW || Math.max(...items.map(s => textWidth(s))) + 16;
  const w = opts.w || Math.min(160, colW * cols + 10), h = opts.h || rows * 16 + 10, x = opts.x !== undefined ? opts.x : 160 - w, y = opts.y !== undefined ? opts.y : 0;
  const m = { i: opts.start || 0,
    update() {
      const r = Math.floor(this.i / cols), c = this.i % cols;
      if (Input.pressed.up && r > 0) { this.i -= cols; Snd.sfx('blip'); } else if (Input.pressed.down && this.i + cols < items.length) { this.i += cols; Snd.sfx('blip'); }
      else if (Input.pressed.left && c > 0) { this.i--; Snd.sfx('blip'); } else if (Input.pressed.right && c < cols - 1 && this.i + 1 < items.length) { this.i++; Snd.sfx('blip'); }
      else if (Input.pressed.up && opts.wrap) { this.i = items.length - 1; } else if (Input.pressed.down && opts.wrap) { this.i = 0; }
      if (opts.onMove) opts.onMove(this.i);
      if (Input.pressed.a) { Snd.sfx('select'); this.resolve(this.i); } else if (Input.pressed.b && opts.cancel !== false) { Snd.sfx('blip'); this.resolve(-1); }
    },
    draw() {
      if (opts.under) opts.under();
      box(x, y, w, h);
      items.forEach((s, k) => { const r = Math.floor(k / cols), c = k % cols; text(s, x + 14 + c * colW, y + 8 + r * 16); });
      const r = Math.floor(this.i / cols), c = this.i % cols; text('▶', x + 7 + c * colW, y + 8 + r * 16);
      if (opts.extra) opts.extra(this.i);
    } };
  return UI.push(m);
}
async function yesNo(q) { if (q) { const p = say(q); await p; } return (await menu(['SÍ', 'NO'], { x: 112, y: 56, w: 48 })) === 0; }
// Esperar n fotogramas (para animaciones en guiones)
function wait(frames) { return UI.push({ t: 0, update() { if (++this.t >= frames) this.resolve(); }, draw() {} }); }
// Pantalla completa personalizada mientras se cumpla una condición
function overlay(drawFn, updateFn) { return UI.push({ update() { const r = updateFn.call(this); if (r !== undefined) this.resolve(r); }, draw: drawFn }); }

// ===== Teclado para escribir nombres =====
function nameEntry(title, def) {
  const rows = ['ABCDEFGHI', 'JKLMNOPQR', 'STUVWXYZÑ', 'abcdefghi', 'jklmnopqr', 'stuvwxyzç', 'àèéíòóú·-'];
  const keys = []; rows.forEach(r => keys.push(...r)); keys.push('BORRAR', 'FIN');
  const w = { name: '', i: 0,
    update() {
      const n = keys.length, c = this.i < 63 ? this.i % 9 : -1;
      if (Input.pressed.right) this.i = this.i < 63 ? (c < 8 ? this.i + 1 : this.i - 8) : (this.i === 63 ? 64 : 63);
      if (Input.pressed.left) this.i = this.i < 63 ? (c > 0 ? this.i - 1 : this.i + 8) : (this.i === 64 ? 63 : 64);
      if (Input.pressed.down) this.i = this.i < 54 ? this.i + 9 : this.i < 63 ? (c < 5 ? 63 : 64) : this.i - 63;
      if (Input.pressed.up) this.i = this.i >= 63 ? 54 + (this.i === 63 ? 0 : 6) : this.i >= 9 ? this.i - 9 : 63;
      if (Input.pressed.b) { this.name = this.name.slice(0, -1); Snd.sfx('blip'); }
      if (Input.pressed.start) { Snd.sfx('select'); this.resolve(this.name || def); }
      if (Input.pressed.a) {
        Snd.sfx('blip'); const k = keys[this.i];
        if (k === 'BORRAR') this.name = this.name.slice(0, -1); else if (k === 'FIN') this.resolve(this.name || def); else if (this.name.length < 10) this.name += k;
      }
    },
    draw() {
      box(0, 0, 160, 144); text(title, 10, 8); text(this.name + ((UI.frame >> 4) % 2 ? '_' : ''), 60, 22);
      keys.forEach((k, j) => { if (j < 63) text(k, 18 + (j % 9) * 15, 38 + Math.floor(j / 9) * 12); });
      text('BORRAR', 24, 126); text('FIN', 104, 126);
      if (this.i < 63) text('▶', 11 + (this.i % 9) * 15, 38 + Math.floor(this.i / 9) * 12); else text('▶', this.i === 63 ? 17 : 97, 126);
    } };
  return UI.push(w);
}
// Ajusta el tamaño de la pantalla a un múltiplo entero (píxeles nítidos)
function fitScreen() {
  const wrap = document.getElementById('screenwrap'); if (!wrap) return;
  const mobile = window.matchMedia('(pointer: coarse)').matches || window.innerWidth < 700;
  const availW = mobile ? window.innerWidth - 40 : window.innerWidth - 120, availH = mobile ? window.innerHeight * 0.52 : window.innerHeight - 160;
  const s = Math.max(1, Math.floor(Math.min(availW / SW, availH / SH) * 2) / 2);
  screen.style.width = SW * s + 'px'; screen.style.height = SH * s + 'px';
  document.body.classList.toggle('mobile', mobile);
}
window.addEventListener('resize', fitScreen);
