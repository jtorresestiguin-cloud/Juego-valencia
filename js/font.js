'use strict';
// ---------- Fuente pixelada 5x7 (estilo Game Boy) con acentos, ñ, ç y símbolos ----------
// Cada glifo: 7 filas de 5 bits (bit 4 = columna izquierda).
const GLYPHS = {
  ' ': '00000000000000',
  A: '0E11111F111111', B: '1E11111E11111E', C: '0E11101010110E', D: '1C12111111121C', E: '1F10101E10101F', F: '1F10101E101010',
  G: '0E111017111 10F', H: '1111111F111111', I: '0E04040404040E', J: '0702020202120C', K: '11121418141211', L: '1010101010101F',
  M: '111B1515111111', N: '11111915131111', O: '0E11111111110E', P: '1E11111E101010', Q: '0E11111115120D', R: '1E11111E141211',
  S: '0F10100E01011E', T: '1F040404040404', U: '1111111111110E', V: '11111111110A04', W: '1111111515150A', X: '11110A040A1111',
  Y: '1111110A040404', Z: '1F01020408101F',
  a: '00000E010F110F', b: '10101619111 11E', c: '00000E1010110E', d: '01010D1311110F', e: '00000E111F100E', f: '0609081C080808',
  g: '000F11110F010E', h: '10101619111111', i: '04000C0404040E', j: '0200060202120C', k: '10101214181412', l: '0C04040404040E',
  m: '00001A15151111', n: '00001619111111', o: '00000E1111110E', p: '00001E111E1010', q: '00000D130F0101', r: '00001619101010',
  s: '00000E100E011E', t: '08081C08080906', u: '0000111111130D', v: '0000111111 0A04', w: '0000111115150A', x: '0000110A040A11',
  y: '000011110F010E', z: '00001F0204081F',
  0: '0E111315191 10E', 1: '040C040404040E', 2: '0E11010204081F', 3: '1F02040201110E', 4: '02060A121F0202', 5: '1F101E0101110E',
  6: '0608101E11110E', 7: '1F010204080808', 8: '0E11110E11110E', 9: '0E11110F01020C',
  '.': '0000000000 0C0C', ',': '00000000 0C0408', '!': '04040404040004', '?': '0E110102040004', '¡': '04000404040404', '¿': '0400040810110E',
  ':': '000C0C000C0C00', ';': '000C0C000C0408', '-': '0000001F000000', "'": '0C040800000000', '"': '0A0A0000000000', '(': '02040808080402',
  ')': '08040202020408', '/': '00010204081000', '+': '0004041F040400', '%': '18190204081303', '€': '07081E081E0807', '·': '0000000C0C0000',
  '×': '00110A040A1100', '=': '00001F001F0000', '&': '0C121408151 20D', '#': '0A0A1F0A1F0A0A', '*': '00150E1F0E1500', '_': '0000000000001F',
  '▶': '080C0E0F0E0C08', '●': '000E1F1F1F0E00', '▲': '0004040E0E1F00', '★': '04040E1F0E0A11', '▼': '00001F0E040000', '♥': '000A1F1F0E0400', '…': '00000000001500', '~': '0000081502000 0',
  'á': '02040E010F110F', 'é': '02040E111F100E', 'í': '02040C04040 40E', 'ó': '02040E1111110E', 'ú': '0204111111130D',
  'à': '08040E010F110F', 'è': '08040E111F100E', 'ò': '08040E1111110E', 'ñ': '0E001619111111', 'ç': '000E10100E0408',
  'ü': '0A00111111130D', 'ï': '0A000C0404040E', 'Ñ': '0E00111915131 1', 'Ç': '0E1110110E0408',
};
const FONT_MAP = { 'Á': 'A', 'É': 'E', 'Í': 'I', 'Ó': 'O', 'Ú': 'U', 'À': 'A', 'È': 'E', 'Ò': 'O', 'Ü': 'U', 'Ï': 'I', '’': "'", '“': '"', '”': '"' };
const GLYPH_W = 6, LINE_H = 10;
const _glyphCache = new Map();
function glyphCanvas(ch, color) {
  const k = ch + color; let c = _glyphCache.get(k); if (c) return c;
  let hex = GLYPHS[ch] !== undefined ? GLYPHS[ch] : GLYPHS[FONT_MAP[ch]] !== undefined ? GLYPHS[FONT_MAP[ch]] : GLYPHS['?'];
  hex = hex.replace(/ /g, '');
  c = document.createElement('canvas'); c.width = 5; c.height = 7; const x = c.getContext('2d'); x.fillStyle = color;
  for (let r = 0; r < 7; r++) { const v = parseInt(hex.substr(r * 2, 2), 16) || 0; for (let b = 0; b < 5; b++) if (v & (16 >> b)) x.fillRect(b, r, 1, 1); }
  _glyphCache.set(k, c); return c;
}
function drawText(ctx, text, x, y, color = '#101018') {
  let cx = x;
  for (const ch of String(text)) {
    if (ch === '\n') { cx = x; y += LINE_H; continue; }
    if (ch !== ' ') ctx.drawImage(glyphCanvas(ch, color), cx, y);
    cx += GLYPH_W;
  }
}
function textWidth(t) { return [...String(t)].length * GLYPH_W; }
// Parte un texto en líneas de como mucho n caracteres
function wrapText(text, n) {
  const out = [];
  for (const para of String(text).split('\n')) {
    let line = '';
    for (const w of para.split(' ')) {
      if (!line) line = w; else if ((line + ' ' + w).length <= n) line += ' ' + w; else { out.push(line); line = w; }
    }
    out.push(line);
  }
  return out;
}
