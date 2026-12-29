// Personajes dibujados en 2D, estilo dibujos de la tele: color plano, línea negra fina y limpia, ojos grandes
// que se tocan, hocico, nariz alargada y cuatro dedos. Personajes originales.
//
// Se dibuja con curvas (canvas 2D) en dos lienzos a la vez: uno guarda de qué «región» es cada píxel (piel,
// camisa, pantalón...) y otro la tinta. Así el color lo pone el juego con la paleta de cada persona y con pocas
// capas salen cientos de personajes distintos. Cada capa (cuerpo, peinados, barba, gafas, bolso...) se dibuja en
// 5 vistas (frente, tres cuartos, perfil, tres cuartos de espaldas, espaldas; el otro lado es el espejo) y
// 7 poses (quieto, 4 de andar, 2 de saludar).

export const W = 128, H = 256, SUELO = 249, CABEZA_H = 112;
export const VISTAS = 5, POSES = 7;
export const REGIONES = ['vacio', 'piel', 'camisa', 'ribete', 'pantalon', 'zapato', 'pelo', 'barba', 'gorra', 'antebrazo',
  'blanco', 'boca', 'lengua', 'delantal', 'bolso', 'sombra', 'piernas', 'falda', 'montura', 'metal', 'calcetin', 'oro', 'mejillas', 'tarjeta', 'sombrero'];
const R = Object.fromEntries(REGIONES.map((n, i) => [n, i]));
export const CUERPOS = ['normal', 'gordo', 'mujer'];
export const CAPAS_CUERPO = ['falda', 'bermudas', 'delantal', 'bolso', 'camara', 'acreditacion'];   // en orden de composición
// Capas que tienen además una versión para el cuerpo grueso (van al final del atlas A).
export const CAPAS_GORDO = ['delantal', 'falda', 'bermudas'];   // capas de tamaño completo
export const CAPAS_CABEZA = ['pelo0', 'pelo1', 'pelo2', 'pelo3', 'pelo4', 'pelo5', 'barba', 'gafas', 'gorra', 'ojos_cerrados', 'hablar', 'parpado', 'pelo6', 'sombrero', 'pendientes', 'mofletes'];
// Orden de composición de las capas de cabeza (de abajo arriba).
export const ORDEN_CABEZA = ['mofletes', 'barba', 'hablar', 'parpado', 'ojos_cerrados', 'gafas', 'pelo0', 'pelo1', 'pelo2', 'pelo3', 'pelo4', 'pelo5', 'pelo6', 'pendientes', 'gorra', 'sombrero'];

let LW = 1.9;  // grosor de la tinta (px)
// Estilo de dibujo: 'familia' (piel natural, ojos ovalados, nariz pequeña, barbilla marcada) o 'amarillo'
// (piel amarilla, ojos grandes que se tocan y hocico).
let ESTILO = 'familia';
const FAM = () => ESTILO === 'familia';

// ------------------------------------------------------------------ pintor de doble lienzo
class Pintor {
  constructor(w, h) {
    this.w = w; this.h = h;
    this.F = new OffscreenCanvas(w, h); this.f = this.F.getContext('2d', { willReadFrequently: true });
    this.L = new OffscreenCanvas(w, h); this.l = this.L.getContext('2d', { willReadFrequently: true });
    for (const c of [this.f, this.l]) { c.lineCap = 'round'; c.lineJoin = 'round'; }
  }
  limpiar() { this.f.clearRect(0, 0, this.w, this.h); this.l.clearRect(0, 0, this.w, this.h); }
  reg(n) { return `rgb(${R[n] * 10},0,0)`; }
  // Forma cerrada con relleno de una región y contorno; tapa la tinta de lo que haya detrás.
  forma(p, reg, linea = true, grosor = LW) {
    const { f, l } = this;
    f.fillStyle = this.reg(reg); f.fill(p);
    l.globalCompositeOperation = 'destination-out'; l.fill(p);
    l.globalCompositeOperation = 'source-over';
    if (linea) { l.lineWidth = grosor; l.strokeStyle = '#000'; l.stroke(p); }
  }
  // Tubo (brazos, piernas, dedos): trazo grueso de color con su contorno alrededor.
  tubo(p, ancho, reg, grosor = LW) {
    const { f, l } = this;
    f.strokeStyle = this.reg(reg); f.lineWidth = ancho; f.stroke(p);
    l.globalCompositeOperation = 'destination-out'; l.lineWidth = ancho + grosor * 2; l.stroke(p);
    l.globalCompositeOperation = 'source-over'; l.strokeStyle = '#000'; l.stroke(p);
    l.globalCompositeOperation = 'destination-out'; l.lineWidth = ancho; l.stroke(p);
    l.globalCompositeOperation = 'source-over';
  }
  // Tinta sola: líneas interiores (boca, pliegues) o manchas negras (pupilas).
  linea(p, grosor = LW) { const { l } = this; l.lineWidth = grosor; l.strokeStyle = '#000'; l.stroke(p); }
  mancha(p) { this.l.fillStyle = '#000'; this.l.fill(p); }
  // Relleno sin contorno (sombra en el suelo).
  plano(p, reg) {
    const { f, l } = this;
    f.fillStyle = this.reg(reg); f.fill(p);
    l.globalCompositeOperation = 'destination-out'; l.fill(p); l.globalCompositeOperation = 'source-over';
  }
  // Píxeles combinados: R = región, G = tinta, A = cobertura.
  leer(dst, ancho, ox, oy) {
    const a = this.f.getImageData(0, 0, this.w, this.h).data, b = this.l.getImageData(0, 0, this.w, this.h).data;
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
      const i = (y * this.w + x) * 4, j = ((oy + y) * ancho + ox + x) * 4;
      const fa = a[i + 3], la = b[i + 3];
      dst[j] = fa > 0 ? Math.round(a[i] / 10) : 0;
      dst[j + 1] = la; dst[j + 2] = 0; dst[j + 3] = Math.max(fa, la);
    }
  }
}

// ------------------------------------------------------------------ utilidades de trazado
const P = () => new Path2D();
const elipse = (x, y, rx, ry, rot = 0) => { const p = P(); p.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2); return p; };
// Curva suave que pasa por los puntos (Catmull-Rom a Bézier).
function curva(pts, cerrada = false) {
  const p = P(), n = pts.length;
  if (n < 2) return p;
  p.moveTo(pts[0][0], pts[0][1]);
  const g = i => cerrada ? pts[(i + n) % n] : pts[Math.max(0, Math.min(n - 1, i))];
  const lim = cerrada ? n : n - 1;
  for (let i = 0; i < lim; i++) {
    const p0 = g(i - 1), p1 = g(i), p2 = g(i + 1), p3 = g(i + 2);
    p.bezierCurveTo(p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6, p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6, p2[0], p2[1]);
  }
  if (cerrada) p.closePath();
  return p;
}
const linea2 = (pts) => { const p = P(); p.moveTo(...pts[0]); for (const q of pts.slice(1)) p.lineTo(...q); return p; };
const rota = (x, y, cx, cy, a) => { const c = Math.cos(a), s = Math.sin(a); return [cx + (x - cx) * c - (y - cy) * s, cy + (x - cx) * s + (y - cy) * c]; };
const sum = (a, b) => [a[0] + b[0], a[1] + b[1]];
const dirA = (a, l) => [Math.sin(a) * l, Math.cos(a) * l];   // ángulo desde la vertical hacia abajo (+ = hacia delante/derecha)

// ------------------------------------------------------------------ pose
// Ángulos de piernas y brazos (radianes desde la vertical; + hacia delante, que en perfil es la derecha).
function pose(n) {
  const r = { bote: 0, piernaC: 0, piernaL: 0, rodC: 0, rodL: 0, brazoC: 0.12, brazoL: 0.12, codoC: 0.15, codoL: 0.15, saluda: 0, anda: false };
  if (n >= 1 && n <= 4) {
    const f = (n - 1) / 4 * Math.PI * 2, s = Math.sin(f), c = Math.cos(f);
    r.anda = true; r.fase = f;
    r.piernaC = 0.42 * c; r.piernaL = -0.42 * c;            // pierna cercana / lejana
    r.rodC = Math.max(0, -s) * 0.6; r.rodL = Math.max(0, s) * 0.6;
    r.brazoC = -0.45 * c; r.brazoL = 0.45 * c; r.codoC = 0.35 + Math.max(0, -c) * 0.2; r.codoL = 0.35 + Math.max(0, c) * 0.2;
    r.bote = Math.abs(s) * -3;
  } else if (n >= 5) { r.saluda = n - 4; }
  return r;
}

// ------------------------------------------------------------------ medidas del cuerpo
const TIPO = {
  normal: { hom: 27, pec: 27, cin: 26, cad: 24, prof: 17, barr: 0 },
  gordo: { hom: 27, pec: 30, cin: 34, cad: 28, prof: 18, barr: 12 },
  mujer: { hom: 23, pec: 24, cin: 20, cad: 23, prof: 15, barr: 0 },
};
const CX = 64;
const Y = { cabT: 14, ojo: 40, nariz: 56, hocT: 58, cabB: 90, cuello: 86, hombro: 101, cintura: 160, cadera: 166, tobillo: 237 };

// Tronco (camisa) de frente: trapecio redondeado, hombros caídos.
function troncoFrente(t, k, b) {
  const a = t.hom * k, p = t.pec * k, c = t.cin * k;
  return curva([[CX - 9 * k, Y.cuello + 8 + b], [CX - a + 4, Y.hombro - 2 + b], [CX - a - 1, Y.hombro + 8 + b], [CX - p, Y.hombro + 30 + b],
    [CX - c - 1, Y.cintura - 8 + b], [CX - c, Y.cintura + 6 + b], [CX, Y.cintura + 9 + b], [CX + c, Y.cintura + 6 + b], [CX + c + 1, Y.cintura - 8 + b],
    [CX + p, Y.hombro + 30 + b], [CX + a + 1, Y.hombro + 8 + b], [CX + a - 4, Y.hombro - 2 + b], [CX + 9 * k, Y.cuello + 8 + b]], true);
}
// Tronco de perfil (mirando a la derecha): espalda recta, barriga delante.
function troncoPerfil(t, b, giro) {
  const d = t.prof, br = t.barr;
  const dx = giro * 6;  // en tres cuartos se ve algo más ancho
  return curva([[CX - 6, Y.cuello + 8 + b], [CX - d - dx + 2, Y.hombro + b], [CX - d - dx, Y.hombro + 30 + b], [CX - d - dx + 1, Y.cintura + 6 + b],
    [CX + 2, Y.cintura + 9 + b], [CX + d + dx + br * 0.6, Y.cintura + 4 + b], [CX + d + dx + br, Y.cintura - 22 + b], [CX + d + dx + br * 0.4, Y.hombro + 22 + b],
    [CX + d + dx - 2, Y.hombro + 2 + b], [CX + 7, Y.cuello + 7 + b]], true);
}

// Mano de dibujo: palma y tres dedos más pulgar, en la punta del brazo, orientada por el ángulo del antebrazo.
function mano(pn, x, y, ang, frente, lado) {
  const fd = dirA(ang, 1);
  const px = x + fd[0] * 4, py = y + fd[1] * 4;
  // dedos
  for (let i = -1; i <= 1; i++) {
    const base = [px + Math.cos(ang) * i * 3.6, py - Math.sin(ang) * i * 3.6];
    const punta = sum(base, dirA(ang + i * 0.12, 7));
    pn.tubo(linea2([base, punta]), 3.6, 'piel', 1.5);
  }
  // pulgar hacia dentro/delante
  const pul = sum([px, py], dirA(ang + (frente ? -lado * 1.2 : 1.1), 1));
  pn.tubo(linea2([[px, py], sum(pul, dirA(ang + (frente ? -lado * 1.1 : 1.0), 6))]), 3.6, 'piel', 1.5);
  pn.forma(elipse(px, py, 5.4, 5.8, -ang), 'piel', true, 1.6);
}

// Brazo: manga corta (o larga), antebrazo fino con codo, mano.
function brazo(pn, hx, hy, ang, codo, frente, lado, larga) {
  const L1 = 30, L2 = 33;
  const c = sum([hx, hy], dirA(ang, L1));
  const m = sum(c, dirA(ang + codo * (frente ? 0.3 : 1) * (frente ? lado : 1), L2));
  pn.tubo(curva([[hx, hy + 4], c, m]), FAM() ? 8.8 : 7.4, larga ? 'camisa' : 'antebrazo');
  mano(pn, m[0], m[1], ang + codo * (frente ? 0.3 * lado : 1), frente, lado);
  // Manga acampanada con ribete
  const mg = sum([hx, hy], dirA(ang, 22));
  const n = dirA(ang + Math.PI / 2, 1);
  const w0 = 8, w1 = 10.5;
  const manga = curva([[hx - n[0] * w0, hy - n[1] * w0 - 2], [hx, hy - 5], [hx + n[0] * w0, hy + n[1] * w0 - 2],
    [mg[0] + n[0] * w1, mg[1] + n[1] * w1], [mg[0] - n[0] * w1, mg[1] - n[1] * w1]], true);
  pn.forma(manga, 'camisa');
  pn.forma(curva([[mg[0] + n[0] * w1, mg[1] + n[1] * w1], [mg[0] - n[0] * w1, mg[1] - n[1] * w1],
    sum([mg[0] - n[0] * w1, mg[1] - n[1] * w1], dirA(ang, 3.2)), sum([mg[0] + n[0] * w1, mg[1] + n[1] * w1], dirA(ang, 3.2))], true), 'ribete', true, 1.6);
}

// Pierna (pernera) con rodilla y zapato.
// Geometría de las piernas (cadera, rodilla, tobillo, zapato) en el orden de dibujo; la usan el cuerpo
// y las capas que visten las piernas (bermudas y calcetines).
function geoPiernas(tipo, v, n) {
  const t = TIPO[tipo], q = pose(n), b = q.bote, l = [];
  if (v === 0 || v === 4) {
    const lift = q.anda ? [Math.max(0, Math.sin(q.fase)) * 6, Math.max(0, -Math.sin(q.fase)) * 6] : [0, 0];
    for (const [s, li] of [[-1, 0], [1, 1]]) {
      const hx = CX + s * 11 * (t.cad / 23), hy = Y.cadera + b;
      l.push({ ancho: 18, pts: [[hx, hy - 6], [hx + s * 1, hy + 36], [hx + s * 1.5, Y.tobillo - lift[li]]], zap: [hx + s * 2, SUELO - 5 - lift[li], 11, 6.2] });
    }
  } else {
    const giro = v === 1 || v === 3 ? 1 : 0, hy = Y.cadera + b;
    for (const [hx, ang, rod, lado] of [[CX - 3 + giro * 6 * (v === 1 ? 1 : -1), q.piernaL, q.rodL, 1], [CX + 3 - giro * 6 * (v === 1 ? 1 : -1), q.piernaC, q.rodC, -1]]) {
      const k = sum([hx, hy], dirA(ang, 38)), tob = sum(k, dirA(ang - rod, 36));
      l.push({ ancho: 17, pts: [[hx, hy - 6], k, tob], zap: [tob[0] + 6, Math.min(SUELO - 5, tob[1] + 4), 13, 6.2] });
    }
  }
  return l;
}
function pierna(pn, g, reg = 'piernas') {
  pn.tubo(curva(g.pts), g.ancho, reg);
  pn.forma(elipse(...g.zap, 0), 'zapato');
}

// ------------------------------------------------------------------ cabeza
// Silueta de la cabeza según la vista (0 frente ... 4 espaldas), centrada en cx.
function siluetaCabeza(v, cx, b) {
  const t = Y.cabT + b, bt = Y.cabB + b;
  const w = 27;
  // De lados casi rectos con la cúpula redonda (la parte baja la tapa el hocico).
  return curva([[cx - w + 1, bt - 6], [cx - w, t + 34], [cx - w + 3, t + 12], [cx - w + 12, t + 1], [cx, t - 1], [cx + w - 12, t + 1], [cx + w - 3, t + 12],
    [cx + w, t + 34], [cx + w - 1, bt - 6], [cx, bt]], true);
}
const OREJA = (pn, x, y, lado) => {
  pn.forma(curva([[x, y - 8], [x + lado * 6, y - 7], [x + lado * 7.5, y], [x + lado * 5, y + 7], [x, y + 7]], false), 'piel');
  pn.linea(curva([[x + lado * 2, y - 3], [x + lado * 4.5, y - 1], [x + lado * 3.5, y + 3]]), 1.5);
};

// Ojos: círculos blancos grandes; mirada al frente.
function ojos(pn, v, cx, b, cerrados = false) {
  const y = Y.ojo + b, r = 12.5;
  const pares = v === 0 ? [[cx - 11.5, 0], [cx + 11.5, 0]] : v === 1 ? [[cx + 1, -1], [cx + 20, 1]] : v === 2 ? [[cx + 24, 1]] : [];
  for (const [x] of pares) {
    pn.forma(elipse(x, y, r, r * 1.04), 'blanco');
    if (cerrados) {
      pn.forma(elipse(x, y, r, r * 1.04), 'piel');
      pn.linea(curva([[x - r + 1, y + 1], [x, y + 4], [x + r - 1, y + 1]]), 1.6);
    } else {
      const ox = v === 0 ? 0 : 3;
      pn.mancha(elipse(x + ox, y + 0.5, 2.3, 2.4));
    }
  }
}

// Párpado a medias (rasgo de algunos personajes): media luna de piel sobre el ojo.
function parpado(pn, v, cx, b) {
  const y = Y.ojo + b, r = 12.5;
  const pares = v === 0 ? [cx - 11.5, cx + 11.5] : v === 1 ? [cx + 1, cx + 20] : v === 2 ? [cx + 24] : [];
  for (const x of pares) {
    const p = P(); p.ellipse(x, y, r, r * 1.04, 0, Math.PI, Math.PI * 2); p.quadraticCurveTo(x, y - 3, x - r, y); p.closePath();
    pn.forma(p, 'piel', true, 1.6);
  }
}

function hocico(pn, v, cx, b, reg = 'piel', boca = true) {
  const t = Y.hocT + b, bt = Y.cabB + 5 + b;
  let p;
  if (v === 0) p = curva([[cx - 26, t + 10], [cx - 29, t + 22], [cx - 20, bt], [cx, bt + 2], [cx + 20, bt], [cx + 29, t + 22], [cx + 26, t + 10], [cx + 12, t + 1], [cx, t + 3], [cx - 12, t + 1]], true);
  else if (v === 1) p = curva([[cx - 18, t + 12], [cx - 20, t + 24], [cx - 6, bt], [cx + 16, bt + 1], [cx + 30, t + 22], [cx + 31, t + 9], [cx + 20, t], [cx + 4, t + 4]], true);
  else if (v === 2) p = curva([[cx - 6, t + 14], [cx - 4, bt - 2], [cx + 12, bt + 1], [cx + 28, t + 24], [cx + 32, t + 12], [cx + 26, t + 1], [cx + 10, t + 4]], true);
  else return;
  pn.forma(p, reg);
  if (!boca) return;
  // Boca: línea de sonrisa en la parte baja del hocico.
  const yb = t + 23;
  if (v === 0) pn.linea(curva([[cx - 15, yb - 2], [cx - 7, yb + 2], [cx + 7, yb + 2], [cx + 15, yb - 2]]), 1.8);
  else if (v === 1) pn.linea(curva([[cx + 2, yb], [cx + 14, yb + 2], [cx + 25, yb - 3]]), 1.8);
  else if (v === 2) pn.linea(curva([[cx + 18, yb + 1], [cx + 25, yb], [cx + 30, yb - 4]]), 1.8);
}

function nariz(pn, v, cx, b) {
  const y = Y.nariz + b;
  if (v === 0) pn.forma(curva([[cx - 5, y - 4], [cx - 6, y + 4], [cx, y + 8], [cx + 6, y + 4], [cx + 5, y - 4], [cx, y - 6]], true), 'piel');
  else if (v === 1) pn.tubo(curva([[cx + 12, y - 4], [cx + 24, y - 1], [cx + 33, y + 3]]), 10, 'piel');
  else if (v === 2) pn.tubo(curva([[cx + 22, y - 3], [cx + 34, y], [cx + 44, y + 4]]), 10, 'piel');
  else if (v === 3) pn.forma(elipse(cx + 30, y + 1, 4, 4.6), 'piel');
}

// Cabeza completa sobre el cuello.
function cabeza(pn, v, b, opc = {}) {
  if (FAM()) return caraF(pn, v, b, opc);
  const cx = CX + [0, 3, 2, -2, 0][v];
  // cuello fino
  pn.tubo(linea2([[CX + [0, 2, 2, -1, 0][v], Y.cabB - 8 + b], [CX + [0, 2, 1, 0, 0][v], Y.hombro + 4 + b]]), 12.5, 'piel');
  const yo = Y.ojo + 12 + b;
  if (v === 0) { OREJA(pn, cx - 26, yo, -1); OREJA(pn, cx + 26, yo, 1); }
  if (v === 4) { OREJA(pn, cx - 26, yo, -1); OREJA(pn, cx + 26, yo, 1); }
  if (v === 3) OREJA(pn, cx + 22, yo, 1);
  pn.forma(siluetaCabeza(v, cx, b), 'piel');
  if (v === 1) OREJA(pn, cx - 20, yo, -1);
  if (v === 2) OREJA(pn, cx - 6, yo, -1);
  if (v === 3) nariz(pn, v, cx, b);
  if (v <= 2) {
    hocico(pn, v, cx, b);
    ojos(pn, v, cx, b);
    if (opc.parpado) parpado(pn, v, cx, b);
    nariz(pn, v, cx, b);
  }
  return cx;
}


// ------------------------------------------------------------------ cara estilo «familia»
// Cabeza ovalada, ojos ovalados juntos, nariz pequeña, boca fina y barbilla redonda que asoma bajo la cara.
const TF = 16;  // arriba de la cabeza
const OJOS_F = [
  [[-7.4, 30, 7, 9.6], [7.4, 30, 7, 9.6]],
  [[5, 30, 6.4, 9.6], [17.5, 30, 5, 9.4]],
  [[19, 30, 4.6, 9.4]],
];
const BOCA_F = [[0, 57, 11], [17, 57, 8], [22.5, 56.5, 3.5]];
function cabezaF(v, cx, t, chica = false) {
  const pts = [
    [[-24, 40], [-25, 18], [-14, 2], [0, 0], [14, 2], [25, 18], [24, 40], [21, 58], [13, 68], [0, 71], [-13, 68], [-21, 58]],
    [[-24, 40], [-25, 16], [-12, 1], [4, 0], [18, 4], [25, 18], [26, 36], [26, 48], [26, 58], [27, 66], [21, 74], [9, 75], [-3, 71], [-14, 65], [-21, 57]],
    [[-24, 42], [-25, 18], [-12, 2], [4, 0], [17, 5], [23, 18], [24, 30], [24, 40], [25, 50], [26, 57], [28, 64], [26, 72], [16, 74], [5, 70], [-7, 64], [-18, 56]],
    [[-24, 40], [-25, 18], [-14, 2], [0, 0], [14, 2], [25, 18], [25, 40], [23, 58], [14, 68], [0, 70], [-14, 66], [-22, 56]],
    [[-24, 40], [-25, 18], [-14, 2], [0, 0], [14, 2], [25, 18], [24, 40], [21, 58], [13, 67], [0, 69], [-13, 67], [-21, 58]],
  ][v];
  // Mujeres: barbilla más suave (menos adelantada y menos baja).
  const suave = ([x, y]) => (chica && (v === 1 || v === 2) && y > 60 ? [x - (y - 60) * 0.18, 60 + (y - 60) * 0.7] : [x, y]);
  return curva(pts.map(suave).map(([x, y]) => [cx + x, t + y]), true);
}
function barbillaF(v, cx, t, chica) {
  const k = chica ? 0.55 : 1;
  const pts = [
    [[-14, 62], [-15, 70], [-9, 78], [0, 80], [9, 78], [15, 70], [14, 62]],
  ][v];
  if (!pts) return null;
  return curva(pts.map(([x, y]) => [cx + x, t + 62 + (y - 62) * k]), true);
}
const orejaF = (pn, v, cx, t) => {
  const y = t + 38;
  if (v === 0 || v === 4) { OREJA(pn, cx - 23, y, -1); OREJA(pn, cx + 23, y, 1); }
  else if (v === 1) OREJA(pn, cx - 15, y, -1);
  else if (v === 2) OREJA(pn, cx - 4, y, -1);
  else OREJA(pn, cx + 20, y, 1);
};
function bocaF(pn, v, cx, t) {
  const [x, y, w] = BOCA_F[v];
  if (v === 0) pn.linea(curva([[cx + x - w, t + y - 1], [cx + x - w * 0.4, t + y + 1.6], [cx + x + w * 0.4, t + y + 1.6], [cx + x + w, t + y - 1]]), 1.8);
  else if (v === 1) pn.linea(curva([[cx + x - w, t + y], [cx + x, t + y + 1.8], [cx + x + w, t + y - 1.5]]), 1.8);
  else pn.linea(curva([[cx + x - w, t + y + 1], [cx + x + w, t + y - 0.5]]), 1.8);
  // comisuras
  if (v === 0) { pn.linea(curva([[cx + x - w - 1.5, t + y - 3], [cx + x - w, t + y - 1], [cx + x - w - 1, t + y + 1.5]]), 1.4); pn.linea(curva([[cx + x + w + 1.5, t + y - 3], [cx + x + w, t + y - 1], [cx + x + w + 1, t + y + 1.5]]), 1.4); }
}
function narizF(pn, v, cx, t) {
  if (v === 0) pn.linea(curva([[cx - 2.5, t + 41], [cx - 4, t + 46], [cx, t + 48], [cx + 4, t + 46], [cx + 2.5, t + 41]]), 1.6);
  else if (v === 1) pn.forma(curva([[cx + 18, t + 38], [cx + 26, t + 44], [cx + 25, t + 48], [cx + 18, t + 48]], true), 'piel', true, 1.7);
  else if (v === 2) pn.forma(curva([[cx + 24, t + 36], [cx + 32, t + 43], [cx + 31, t + 47.5], [cx + 24, t + 48]], true), 'piel', true, 1.7);
}
function ojosF(pn, v, cx, t, modo = 'abiertos') {
  const l = OJOS_F[v]; if (!l) return;
  for (const [x, y, rx, ry] of l) {
    const X = cx + x, Yy = t + y;
    if (modo === 'abiertos') {
      pn.forma(elipse(X, Yy, rx, ry), 'blanco', true, 1.7);
      const dx = v === 0 ? (x < 0 ? 1.6 : -1.6) : 2.2;
      pn.mancha(elipse(X + dx, Yy + 1, 1.7, 1.9));
    } else if (modo === 'cerrados') {
      pn.forma(elipse(X, Yy, rx, ry), 'piel', true, 1.7);
      pn.linea(curva([[X - rx + 1, Yy + 1.5], [X, Yy + 4], [X + rx - 1, Yy + 1.5]]), 1.6);
    } else {   // párpado a medias
      const p = P(); p.ellipse(X, Yy, rx, ry, 0, Math.PI, Math.PI * 2); p.quadraticCurveTo(X, Yy - 2, X - rx, Yy); p.closePath();
      pn.forma(p, 'piel', true, 1.6);
    }
  }
}
function caraF(pn, v, b, opc) {
  const cx = CX + [0, 2, 1, -1, 0][v], t = TF + b;
  pn.tubo(linea2([[CX + [0, 2, 1, -1, 0][v], t + 60], [CX + [0, 2, 1, 0, 0][v], Y.hombro + 4 + b]]), opc.mujer ? 13 : 16, 'piel');
  if (v === 0 || v === 3 || v === 4) orejaF(pn, v, cx, t);
  const ch = v === 0 ? barbillaF(v, cx, t, opc.mujer) : null;
  if (ch) pn.forma(ch, 'piel');
  pn.forma(cabezaF(v, cx, t, opc.mujer), 'piel');
  if (v === 1 || v === 2) orejaF(pn, v, cx, t);
  if (v <= 2) {
    ojosF(pn, v, cx, t);
    if (opc.parpado) ojosF(pn, v, cx, t, 'parpado');
    narizF(pn, v, cx, t);
    bocaF(pn, v, cx, t);
    if (v === 0 && !opc.mujer) pn.linea(curva([[cx - 3, t + 75], [cx, t + 76.5], [cx + 3, t + 75]]), 1.3);   // hoyuelo
  }
  return cx;
}
function barbaF(pn, v, b) {
  const cx = CX + [0, 2, 1, -1, 0][v], t = TF + b;
  const pts = [
    [[-24, 38], [-23, 52], [-17, 66], [-9, 79], [0, 82], [9, 79], [17, 66], [23, 52], [24, 38], [19, 47], [12, 51], [0, 50], [-12, 51], [-19, 47]],
    [[-16, 40], [-15, 56], [-4, 70], [9, 78], [23, 77], [29, 66], [28, 54], [22, 50], [12, 51], [2, 49], [-6, 46]],
    [[-6, 42], [-3, 58], [4, 68], [15, 76], [28, 75], [30, 63], [27.5, 53], [20, 50], [10, 46]],
    [[16, 44], [24, 52], [22, 66], [12, 62]],
  ][v];
  if (!pts) return;
  pn.forma(curva(pts.map(([x, y]) => [cx + x, t + y]), true), 'barba');
  if (v <= 2) {
    bocaF(pn, v, cx, t);
    // bigote: línea sobre la boca
    const [x, y, w] = BOCA_F[v];
    pn.linea(curva([[cx + x - w * 0.8, t + y - 3], [cx + x, t + y - 5], [cx + x + w * 0.8, t + y - 3]]), 1.4);
  }
}
function gafasF(pn, v, b) {
  const cx = CX + [0, 2, 1, -1, 0][v], t = TF + b;
  const l = OJOS_F[v];
  if (l) for (const [x, y, rx, ry] of l) pn.linea(elipse(cx + x, t + y, rx + 2.2, ry + 1.6), 2.4);
  if (v === 0) { pn.linea(linea2([[cx - 16.5, t + 28], [cx - 24, t + 30]]), 2.2); pn.linea(linea2([[cx + 16.5, t + 28], [cx + 24, t + 30]]), 2.2); }
  else if (v === 1) pn.linea(linea2([[cx - 3.5, t + 29], [cx - 15, t + 34]]), 2.2);
  else if (v === 2) pn.linea(linea2([[cx + 13, t + 29], [cx - 4, t + 35]]), 2.2);
  else if (v === 3) pn.linea(linea2([[cx + 25, t + 29], [cx + 14, t + 35]]), 2.2);
}
function bocaAbiertaF(pn, v, b) {
  if (v > 2) return;
  const cx = CX + [0, 2, 1][v], t = TF + b, [x, y, w] = BOCA_F[v];
  const X = cx + x, Yb = t + y;
  pn.forma(curva([[X - w, Yb - 1], [X, Yb + 0.5], [X + w, Yb - 1], [X + w * 0.6, Yb + 6], [X, Yb + 8], [X - w * 0.6, Yb + 6]], true), 'boca');
  pn.forma(curva([[X - w * 0.45, Yb + 5.5], [X, Yb + 3], [X + w * 0.45, Yb + 5.5], [X, Yb + 7.5]], true), 'lengua', false);
}

// ------------------------------------------------------------------ peinados y complementos de la cabeza
function pelo(pn, estilo, v, b) {
  peinado(pn, estilo, v, b);
  // Las orejas quedan por delante del pelo corto (no con la melena).
  if (estilo !== 2 && FAM()) { orejaF(pn, v, CX + [0, 2, 1, -1, 0][v], TF + b); return; }
  if (estilo !== 2) {
    const cx = CX + [0, 3, 2, -2, 0][v], yo = Y.ojo + 12 + b;
    if (v === 0 || v === 4) { OREJA(pn, cx - 26, yo, -1); OREJA(pn, cx + 26, yo, 1); }
    else if (v === 1) OREJA(pn, cx - 20, yo, -1);
    else if (v === 2) OREJA(pn, cx - 6, yo, -1);
    else OREJA(pn, cx + 22, yo, 1);
  }
}
function peinado(pn, estilo, v, b) {
  const cx = CX + [0, 3, 2, -2, 0][v], t = Y.cabT + b;
  const zig = (x0, x1, y, n, h) => { const pts = []; for (let i = 0; i <= n; i++) pts.push([x0 + (x1 - x0) * i / n, y + (i % 2 ? h : 0)]); return pts; };
  if (estilo === 0 || estilo === 3 || estilo === 4) {   // corto (moño y de punta parten de él)
    let pts;
    if (v === 0) pts = [[cx - 28, t + 30], [cx - 28, t + 10], [cx - 14, t - 3], [cx, t - 5], [cx + 14, t - 3], [cx + 28, t + 10], [cx + 28, t + 30], ...zig(cx + 26, cx - 26, t + 16, 8, 4)];
    else if (v === 1) pts = [[cx - 28, t + 46], [cx - 29, t + 14], [cx - 14, t - 3], [cx + 4, t - 5], [cx + 20, t - 1], [cx + 29, t + 12], ...zig(cx + 24, cx - 8, t + 13, 6, 4), [cx - 14, t + 30], [cx - 18, t + 46]];
    else if (v === 2) pts = [[cx - 29, t + 52], [cx - 29, t + 14], [cx - 14, t - 3], [cx + 4, t - 5], [cx + 22, t + 2], [cx + 28, t + 12], ...zig(cx + 22, cx + 2, t + 11, 4, 4), [cx - 4, t + 30], [cx - 12, t + 50]];
    else pts = [[cx - 29, t + 56], [cx - 29, t + 12], [cx - 14, t - 3], [cx, t - 5], [cx + 14, t - 3], [cx + 29, t + 12], [cx + 29, t + 56], [cx, t + 60]];
    pn.forma(curva(pts, true), 'pelo');
    if (estilo === 3) pn.forma(elipse(cx + (v === 2 ? -10 : v === 1 ? -6 : 0), t - 8, 13, 11), 'pelo');
    if (estilo === 4) {
      const p = P(); p.moveTo(cx - 20, t + 4);
      for (let i = 0; i < 7; i++) { const x = cx - 20 + i * 40 / 6; p.lineTo(x - 3, t - 10 - (i % 2) * 2); p.lineTo(x + 3, t + 2); }
      p.lineTo(cx + 22, t + 6); p.closePath(); pn.forma(p, 'pelo');
    }
  } else if (estilo === 1) {   // calvo por arriba: pelo de sien a sien por encima de las orejas y la nuca
    const yo = Y.ojo + 12 + b;
    const mechonF = (x, lado) => curva([[x - lado * 1, yo - 20], [x + lado * 3, yo - 24], [x + lado * 5, yo - 18], [x + lado * 7, yo - 20], [x + lado * 6.5, yo - 10],
      [x + lado * 7.5, yo - 4], [x + lado * 4, yo + 2], [x - lado * 1, yo - 2]], true);
    if (v === 0) { pn.forma(mechonF(cx - 26, -1), 'pelo'); pn.forma(mechonF(cx + 26, 1), 'pelo'); }
    else if (v === 1) pn.forma(curva([[cx - 27, yo - 20], [cx - 22, yo - 24], [cx - 16, yo - 19], [cx - 11, yo - 22], [cx - 10, yo - 8], [cx - 14, yo + 8], [cx - 22, yo + 14], [cx - 29, yo + 4]], true), 'pelo');
    else if (v === 2) pn.forma(curva([[cx - 28, yo - 18], [cx - 22, yo - 23], [cx - 15, yo - 18], [cx - 9, yo - 22], [cx - 2, yo - 16], [cx + 1, yo - 4], [cx - 4, yo + 8], [cx - 14, yo + 16], [cx - 25, yo + 18], [cx - 30, yo + 4]], true), 'pelo');
    else if (FAM()) pn.forma(curva([[cx - 26, yo - 10], [cx - 18, yo - 13], [cx - 9, yo - 9], [cx, yo - 13], [cx + 9, yo - 9], [cx + 18, yo - 13], [cx + 26, yo - 10], [cx + 26, yo + 10], [cx, yo + 18], [cx - 26, yo + 10]], true), 'pelo');
    else pn.forma(curva([[cx - 29, yo - 18], [cx - 20, yo - 22], [cx - 10, yo - 17], [cx, yo - 22], [cx + 10, yo - 17], [cx + 20, yo - 22], [cx + 29, yo - 18], [cx + 29, yo + 10], [cx, yo + 20], [cx - 29, yo + 10]], true), 'pelo');
  } else if (estilo === 2) {   // melena hasta la mandíbula con flequillo
    let pts;
    if (v === 0) pts = [[cx - 33, t + 74], [cx - 32, t + 10], [cx - 14, t - 5], [cx, t - 7], [cx + 14, t - 5], [cx + 32, t + 10], [cx + 33, t + 74], [cx + 24, t + 72], [cx + 25, t + 22], [cx + 8, t + 18], [cx - 8, t + 20], [cx - 25, t + 22], [cx - 24, t + 72]];
    else if (v === 1) pts = [[cx - 34, t + 74], [cx - 32, t + 10], [cx - 14, t - 5], [cx + 4, t - 7], [cx + 22, t - 2], [cx + 31, t + 12], [cx + 26, t + 22], [cx + 8, t + 18], [cx - 10, t + 26], [cx - 14, t + 74]];
    else if (v === 2) pts = [[cx - 34, t + 76], [cx - 32, t + 10], [cx - 14, t - 5], [cx + 4, t - 7], [cx + 22, t], [cx + 30, t + 12], [cx + 24, t + 20], [cx + 8, t + 16], [cx - 2, t + 30], [cx - 4, t + 76]];
    else pts = [[cx - 34, t + 78], [cx - 33, t + 10], [cx - 14, t - 6], [cx, t - 7], [cx + 14, t - 6], [cx + 33, t + 10], [cx + 34, t + 78], [cx, t + 80]];
    pn.forma(curva(pts, true), 'pelo');
  } else if (estilo === 5) {   // rizos: nube de bultos
    const pts = [], n = 13;
    const rx = 33, ry = 28, yc = t + 12;
    for (let i = 0; i <= n; i++) {
      const a = Math.PI * (1.05 + i / n * 0.9 * (v >= 3 ? 1 : 1)), r = (i % 2 ? 1.1 : 0.94);
      pts.push([cx + Math.cos(a) * rx * r, yc + Math.sin(a) * ry * r]);
    }
    if (v >= 3) { pts.push([cx + 32, t + 40], [cx + 20, t + 50], [cx - 20, t + 50], [cx - 32, t + 40]); }
    else pts.push([cx + 28, t + 26], [cx + 10, t + 14], [cx - 10, t + 16], [cx - 28, t + 26]);
    pn.forma(curva(pts, true), 'pelo');
  }
}

function barba(pn, v, b) {
  if (FAM()) return barbaF(pn, v, b);
  const cx = CX + [0, 3, 2, -2, 0][v];
  if (v >= 3) {   // de espaldas solo asoma la mandíbula
    if (v === 3) pn.forma(curva([[cx + 20, Y.cabB - 26 + b], [cx + 27, Y.cabB - 16 + b], [cx + 24, Y.cabB - 4 + b], [cx + 17, Y.cabB - 8 + b]], true), 'barba');
    return;
  }
  // Patillas y mandíbula hasta las orejas, y el hocico entero (bigote incluido) en color de barba.
  const yo = Y.ojo + 12 + b;
  if (v === 0) {
    for (const s of [-1, 1]) pn.forma(curva([[cx + s * 24, yo - 4], [cx + s * 28, yo + 6], [cx + s * 28, yo + 22], [cx + s * 20, yo + 30], [cx + s * 18, yo + 10]], true), 'barba');
  } else if (v === 1) pn.forma(curva([[cx - 16, yo - 4], [cx - 22, yo + 4], [cx - 22, yo + 22], [cx - 10, yo + 30], [cx - 10, yo + 8]], true), 'barba');
  else pn.forma(curva([[cx - 2, yo - 4], [cx - 8, yo + 6], [cx - 6, yo + 26], [cx + 8, yo + 32], [cx + 8, yo + 10]], true), 'barba');
  hocico(pn, v, cx, b, 'barba', true);
  // perilla
  const yp = Y.cabB + 6 + b;
  const xp = v === 0 ? cx : v === 1 ? cx + 10 : cx + 12;
  pn.forma(curva([[xp - 6, yp - 2], [xp - 4, yp + 6], [xp, yp + 9], [xp + 4, yp + 6], [xp + 6, yp - 2]], true), 'barba');
}

function gafas(pn, v, b) {
  if (FAM()) return gafasF(pn, v, b);
  const cx = CX + [0, 3, 2, -2, 0][v], y = Y.ojo + b, r = 14;
  const aro = (x, rx) => { const p = elipse(x, y, rx, r); pn.linea(p, 2.4); };
  if (v === 0) { aro(cx - 12, r); aro(cx + 12, r); pn.linea(linea2([[cx - 26, y - 2], [cx - 29, y - 1]]), 2.2); pn.linea(linea2([[cx + 26, y - 2], [cx + 29, y - 1]]), 2.2); }
  else if (v === 1) { aro(cx + 1, r * 0.92); aro(cx + 20, r); pn.linea(linea2([[cx - 12, y - 2], [cx - 22, y + 2]]), 2.2); }
  else if (v === 2) { aro(cx + 24, r * 0.55); pn.linea(linea2([[cx + 18, y - 1], [cx - 6, y + 6]]), 2.2); }
  else if (v === 3) pn.linea(linea2([[cx + 26, y - 1], [cx + 14, y + 6]]), 2.2);
}

// Coleta alta: pelo recogido pegado a la cabeza y la cola que cae por detrás.
function coleta(pn, v, b) {
  const cx = CX + [0, 2, 1, -1, 0][v], t = Y.cabT + b;
  const tail = [
    [[cx + 2, t - 2], [cx + 10, t - 12], [cx + 6, t - 18], [cx - 2, t - 14]],
    [[cx - 14, t + 2], [cx - 26, t + 2], [cx - 36, t + 18], [cx - 38, t + 46], [cx - 30, t + 40], [cx - 26, t + 20]],
    [[cx - 18, t + 4], [cx - 30, t + 4], [cx - 40, t + 22], [cx - 42, t + 50], [cx - 32, t + 44], [cx - 28, t + 22]],
    [[cx - 6, t + 2], [cx - 16, t + 8], [cx - 20, t + 36], [cx - 8, t + 60], [cx - 4, t + 30]],
    [[cx - 8, t + 4], [cx + 8, t + 4], [cx + 9, t + 30], [cx, t + 66], [cx - 9, t + 30]],
  ][v];
  if (v === 1 || v === 2) pn.forma(curva(tail, true), 'pelo');
  let pts;
  if (v === 0) pts = [[cx - 27, t + 30], [cx - 27, t + 10], [cx - 14, t - 1], [cx, t - 3], [cx + 14, t - 1], [cx + 27, t + 10], [cx + 27, t + 30], [cx + 22, t + 20], [cx + 6, t + 12], [cx - 6, t + 12], [cx - 22, t + 20]];
  else if (v === 1 || v === 2) pts = [[cx - 26, t + 40], [cx - 27, t + 12], [cx - 14, t - 1], [cx + 4, t - 3], [cx + 18, t + 2], [cx + 24, t + 12], [cx + 14, t + 12], [cx - 2, t + 18], [cx - 10, t + 34]];
  else pts = [[cx - 27, t + 46], [cx - 27, t + 12], [cx - 14, t - 1], [cx, t - 3], [cx + 14, t - 1], [cx + 27, t + 12], [cx + 27, t + 46], [cx, t + 50]];
  pn.forma(curva(pts, true), 'pelo');
  if (v === 0 || v >= 3) pn.forma(curva(tail, true), 'pelo');
  // goma del pelo
  const g = [[cx + 3, t - 6], [cx - 25, t + 5], [cx - 28, t + 7], [cx - 12, t + 6], [cx, t + 6]][v];
  pn.forma(elipse(g[0], g[1], 4, 3), 'bolso', true, 1.3);
}

// Sombrero de pescador (de turista): copa baja y ala que da toda la vuelta.
function sombrero(pn, v, b) {
  const cx = CX + [0, 2, 1, -1, 0][v], t = Y.cabT + b;
  const fr = v === 0 || v === 4;
  pn.forma(elipse(cx + (fr ? 0 : v === 1 ? 5 : v === 2 ? 4 : -4), t + 17, fr ? 38 : 40, fr ? 8 : 6), 'sombrero');
  pn.forma(curva([[cx - 25, t + 18], [cx - 24, t + 2], [cx - 12, t - 8], [cx, t - 9], [cx + 12, t - 8], [cx + 24, t + 2], [cx + 25, t + 18], [cx, t + 21]], true), 'sombrero');
  pn.forma(curva([[cx - 25, t + 10], [cx + 25, t + 10], [cx + 25, t + 16], [cx - 25, t + 16]], true), 'bolso', true, 1.4);
}

// Pendientes de aro bajo las orejas.
function pendientes(pn, v, b) {
  const cx = CX + [0, 2, 1, -1, 0][v], y = TF + b + 49;
  const xs = v === 0 || v === 4 ? [cx - 25, cx + 25] : v === 1 ? [cx - 16] : v === 2 ? [cx - 4] : [cx + 21];
  for (const x of xs) pn.tubo(elipse(x, y, 3.6, 4.6), 2, 'oro', 1.2);
}

// Mofletes sonrosados (o quemados por el sol).
function mofletes(pn, v, b) {
  if (v > 2) return;
  const cx = CX + [0, 2, 1][v], y = TF + b + 49;
  const xs = v === 0 ? [[cx - 15, 5.5], [cx + 15, 5.5]] : v === 1 ? [[cx + 1, 4.5], [cx + 22, 3.5]] : [[cx + 12, 5]];
  for (const [x, r] of xs) pn.forma(elipse(x, y, r, r * 0.7), 'mejillas', false);
  if (v === 0) pn.forma(elipse(cx, TF + b + 45, 3.2, 2.4), 'mejillas', false);   // punta de la nariz
}

function gorra(pn, v, b) {
  const cx = CX + [0, 3, 2, -2, 0][v], t = Y.cabT + b;
  pn.forma(curva([[cx - 29, t + 20], [cx - 27, t + 4], [cx - 12, t - 7], [cx, t - 9], [cx + 12, t - 7], [cx + 27, t + 4], [cx + 29, t + 20], [cx, t + 16]], true), 'gorra');
  if (v === 0) pn.forma(curva([[cx - 26, t + 18], [cx, t + 14], [cx + 26, t + 18], [cx + 20, t + 26], [cx, t + 24], [cx - 20, t + 26]], true), 'gorra');
  else if (v === 1) pn.forma(curva([[cx - 4, t + 16], [cx + 24, t + 12], [cx + 46, t + 20], [cx + 30, t + 26], [cx + 6, t + 24]], true), 'gorra');
  else if (v === 2) pn.forma(curva([[cx + 10, t + 16], [cx + 30, t + 14], [cx + 50, t + 20], [cx + 30, t + 24], [cx + 12, t + 22]], true), 'gorra');
  pn.forma(elipse(cx, t - 8, 3, 2), 'gorra', true, 1.4);
}

function bocaAbierta(pn, v, b) {
  if (FAM()) return bocaAbiertaF(pn, v, b);
  if (v > 2) return;
  const cx = CX + [0, 3, 2][v], yb = Y.hocT + 23 + b;
  const x = v === 0 ? cx : v === 1 ? cx + 14 : cx + 24, w = v === 0 ? 14 : v === 1 ? 11 : 7;
  pn.forma(curva([[x - w, yb - 4], [x, yb - 2], [x + w, yb - 5], [x + w * 0.7, yb + 6], [x, yb + 9], [x - w * 0.7, yb + 6]], true), 'boca');
  pn.forma(curva([[x - w * 0.5, yb + 6], [x, yb + 2], [x + w * 0.5, yb + 6], [x, yb + 8.5]], true), 'lengua', false);
}

// ------------------------------------------------------------------ cuerpo entero
function cuerpo(pn, tipo, v, n, opc = {}) {
  const t = TIPO[tipo], q = pose(n), b = q.bote;
  const k = [1, 0.86, 0.7, 0.86, 1][v];
  const larga = !!opc.mangaLarga;
  const regPierna = 'piernas';
  if (v === 0 || v === 4) {
    // De frente / de espaldas: piernas separadas, brazos a los lados.
    for (const g of geoPiernas(tipo, v, n)) pierna(pn, g, regPierna);
    const brazos = () => {
      for (const s of [-1, 1]) {
        const ang = s === 1 && q.saluda ? 0 : 0.16 + (q.anda ? (s * Math.sin(q.fase)) * 0.06 : 0);
        if (s === 1 && q.saluda && v === 0) {
          // saludo con la mano derecha (a la izquierda de la imagen si mira de frente)
        }
        const hx = CX + s * (t.hom - 5), hy = Y.hombro + 3 + b;
        if (q.saluda && s === -1 && v === 0) {
          const sx = hx, sy = hy;
          const c = [sx - 24, sy - 8], m = [sx - 30 + (q.saluda === 1 ? -3 : 4), sy - 38];
          pn.tubo(curva([[sx, sy + 4], c, m]), 7.4, larga ? 'camisa' : 'antebrazo');
          mano(pn, m[0], m[1], Math.PI + (q.saluda === 1 ? 0.25 : -0.15), true, -1);
          const n2 = [0.3, -1];
          pn.forma(curva([[sx + 2, sy - 8], [sx - 10, sy - 9], [sx - 21, sy - 4], [sx - 19, sy + 10], [sx - 4, sy + 10]], true), 'camisa');
          continue;
        }
        brazo(pn, hx, hy, s * ang, s * 0.12, true, s, larga);
      }
    };
    pn.forma(troncoFrente(t, 1, b), 'camisa');
    if (v === 0 && opc.ribete !== false) {
      pn.forma(curva([[CX - 10, Y.cuello + 9 + b], [CX, Y.cuello + 24 + b], [CX + 10, Y.cuello + 9 + b], [CX + 6, Y.cuello + 8 + b], [CX, Y.cuello + 17 + b], [CX - 6, Y.cuello + 8 + b]], true), 'ribete', true, 1.5);
    }
    brazos();
  } else {
    // Perfil y tres cuartos (mirando a la derecha).
    const giro = v === 1 || v === 3 ? 1 : 0;
    const hy = Y.cadera + b;
    // brazo lejano detrás
    brazo(pn, CX - 4 + giro * 8 * (v === 1 ? 1 : -1), Y.hombro + 3 + b, q.brazoL, q.codoL, false, 1, larga);
    const gp = geoPiernas(tipo, v, n);
    pierna(pn, gp[0], regPierna);
    pierna(pn, gp[1], regPierna);
    pn.forma(troncoPerfil(t, b, giro), 'camisa');
    if (v === 1 && opc.ribete !== false) pn.forma(curva([[CX - 2, Y.cuello + 9 + b], [CX + 6, Y.cuello + 22 + b], [CX + 14, Y.cuello + 8 + b], [CX + 10, Y.cuello + 7 + b], [CX + 6, Y.cuello + 15 + b], [CX + 2, Y.cuello + 8 + b]], true), 'ribete', true, 1.5);
    if (q.saluda && v <= 2) {
      const sx = CX + 2, sy = Y.hombro + 3 + b;
      const c = [sx + 14, sy - 14], m = [sx + 12 + (q.saluda === 1 ? -3 : 4), sy - 44];
      pn.tubo(curva([[sx, sy + 4], c, m]), 7.4, larga ? 'camisa' : 'antebrazo');
      mano(pn, m[0], m[1], Math.PI + (q.saluda === 1 ? 0.2 : -0.2), false, 1);
      pn.forma(curva([[sx - 8, sy - 6], [sx + 4, sy - 10], [sx + 14, sy - 6], [sx + 12, sy + 8], [sx - 6, sy + 10]], true), 'camisa');
    } else brazo(pn, CX + 2 - giro * 6 * (v === 1 ? -1 : 1) * 0.3, Y.hombro + 3 + b, q.brazoC, q.codoC, false, -1, larga);
  }
  cabeza(pn, v, b, { ...opc, mujer: tipo === 'mujer' });
  return q;
}

// Brazo cercano para redibujar encima de bolso/delantal/falda (perfil y tres cuartos).
function brazoDelante(pn, v, n, opc = {}) {
  if (v === 0 || v === 4) return;
  const q = pose(n), b = q.bote, giro = v === 1 || v === 3 ? 1 : 0;
  if (q.saluda && v <= 2) return;
  brazo(pn, CX + 2 - giro * 6 * (v === 1 ? -1 : 1) * 0.3, Y.hombro + 3 + b, q.brazoC, q.codoC, false, -1, !!opc.mangaLarga);
}

function delantal(pn, tipo, v, n) {
  const t = TIPO[tipo], b = pose(n).bote;
  if (v === 4) return;
  // Peto con tirante al cuello y falda del delantal algo más ancha, de esquinas redondeadas.
  if (v === 0) {
    pn.linea(curva([[CX - 9, Y.hombro + 14 + b], [CX - 8, Y.cuello + 6 + b], [CX + 8, Y.cuello + 6 + b], [CX + 9, Y.hombro + 14 + b]]), 2.2);
    const p = P(), y0 = Y.hombro + 14 + b, y1 = Y.cintura - 2 + b, y2 = Y.cadera + 30 + b, a0 = 12, a1 = t.cin - 4;
    p.moveTo(CX - a0, y0); p.lineTo(CX + a0, y0); p.lineTo(CX + a0 + 1, y1); p.lineTo(CX + a1, y1 + 2); p.lineTo(CX + a1 + 1, y2 - 4);
    p.quadraticCurveTo(CX + a1 + 1, y2, CX + a1 - 4, y2); p.lineTo(CX - a1 + 4, y2); p.quadraticCurveTo(CX - a1 - 1, y2, CX - a1 - 1, y2 - 4);
    p.lineTo(CX - a1, y1 + 2); p.lineTo(CX - a0 - 1, y1); p.closePath();
    pn.forma(p, 'delantal');
    pn.linea(linea2([[CX - a1, y1 + 2], [CX + a1, y1 + 2]]), 1.4);
  } else {
    const f = CX + t.prof + (v === 1 ? 6 : 0) + t.barr * 0.8;
    pn.forma(curva([[f - 7, Y.hombro + 14 + b], [f, Y.hombro + 15 + b], [f + 2, Y.cintura - 14 + b], [f + 3, Y.cadera + 30 + b], [f - 10, Y.cadera + 30 + b], [f - 8, Y.cintura + b]], true), 'delantal');
  }
  brazoDelante(pn, v, n);
}

function bolso(pn, tipo, v, n) {
  const t = TIPO[tipo], b = pose(n).bote;
  // correa cruzada del hombro a la cadera contraria y bolso al costado
  if (v === 0) {
    pn.tubo(linea2([[CX + t.hom - 8, Y.hombro + 1 + b], [CX - t.cin + 4, Y.cintura + 2 + b]]), 3.2, 'bolso', 1.4);
    pn.forma(curva([[CX - t.cin - 10, Y.cintura - 4 + b], [CX - t.cin + 6, Y.cintura - 4 + b], [CX - t.cin + 6, Y.cintura + 16 + b], [CX - t.cin - 10, Y.cintura + 16 + b]], true), 'bolso');
  } else if (v === 4) {
    pn.tubo(linea2([[CX - t.hom + 8, Y.hombro + 1 + b], [CX + t.cin - 4, Y.cintura + 2 + b]]), 3.2, 'bolso', 1.4);
  } else {
    pn.tubo(linea2([[CX - 2, Y.hombro + b], [CX + 6, Y.cintura - 4 + b]]), 3.2, 'bolso', 1.4);
    pn.forma(curva([[CX - 4, Y.cintura - 6 + b], [CX + 14, Y.cintura - 6 + b], [CX + 14, Y.cintura + 14 + b], [CX - 4, Y.cintura + 14 + b]], true), 'bolso');
    brazoDelante(pn, v, n);
  }
}

function camara(pn, tipo, v, n) {
  const t = TIPO[tipo], b = pose(n).bote;
  if (v >= 3) return;
  const x = v === 0 ? CX : CX + t.prof + (v === 1 ? 4 : 0) + t.barr * 0.5, y = Y.hombro + 30 + b;
  pn.linea(curva([[CX - 8, Y.cuello + 8 + b], [x - 4, y - 6]]), 1.6);
  if (v === 0) pn.linea(curva([[CX + 8, Y.cuello + 8 + b], [x + 4, y - 6]]), 1.6);
  pn.forma(curva([[x - 11, y - 7], [x + 11, y - 7], [x + 11, y + 8], [x - 11, y + 8]], true), 'boca');
  pn.forma(elipse(v === 0 ? x : x + 9, y + 1, 5.5, 5.5), 'metal');
  brazoDelante(pn, v, n);
}

function falda(pn, tipo, v, n) {
  const t = TIPO[tipo], b = pose(n).bote;
  const w0 = t.cin, w1 = t.cin + 7, y0 = Y.cintura + 2 + b, y1 = Y.cadera + 32 + b;
  const p = P();
  if (v === 0 || v === 4) { p.moveTo(CX - w0, y0); p.lineTo(CX + w0, y0); p.lineTo(CX + w1, y1); p.quadraticCurveTo(CX, y1 + 3, CX - w1, y1); p.closePath(); }
  else { const d = t.prof + 1; p.moveTo(CX - d, y0); p.lineTo(CX + d + t.barr * 0.5, y0); p.lineTo(CX + d + 8, y1); p.quadraticCurveTo(CX, y1 + 3, CX - d - 6, y1); p.closePath(); }
  pn.forma(p, 'falda');
  brazoDelante(pn, v, n);
}

// Bermudas con calcetines blancos y sandalias: las piernas del cuerpo van en color piel y esta capa pone
// el pantalón corto (hasta la rodilla), los calcetines y el calzado encima.
function bermudas(pn, tipo, v, n) {
  const gl = geoPiernas(tipo, v, n), b = pose(n).bote;
  const lerp = (a, c, f) => [a[0] + (c[0] - a[0]) * f, a[1] + (c[1] - a[1]) * f];
  for (const g of gl) {
    const [c, r, tb] = g.pts;
    pn.f.lineCap = pn.l.lineCap = 'butt';
    pn.tubo(curva([c, lerp(c, r, 0.5), lerp(c, r, 1.08)]), g.ancho + 5, 'pantalon');
    pn.tubo(linea2([lerp(r, tb, 0.66), lerp(r, tb, 1.02)]), g.ancho - 1, 'calcetin');
    pn.f.lineCap = pn.l.lineCap = 'round';
    pn.forma(elipse(...g.zap, 0), 'zapato');
    // tiras de la sandalia
    const [zx, zy, rx] = g.zap;
    pn.linea(linea2([[zx - rx * 0.5, zy - 5], [zx - rx * 0.1, zy + 1]]), 1.4);
  }
  if (v === 0 || v === 4) {
    // De frente las manos caen junto a las perneras: se vuelven a dibujar encima (no la que saluda).
    const q = pose(n), t = TIPO[tipo];
    for (const s of [-1, 1]) {
      if (q.saluda && s === -1 && v === 0) continue;
      const ang = 0.16 + (q.anda ? (s * Math.sin(q.fase)) * 0.06 : 0);
      brazo(pn, CX + s * (t.hom - 5), Y.hombro + 3 + b, s * ang, s * 0.12, true, s, false);
    }
  }
  brazoDelante(pn, v, n);
}

// Acreditación de guía: cordón al cuello y tarjeta sobre el pecho.
function acreditacion(pn, tipo, v, n) {
  if (v >= 3) return;
  const t = TIPO[tipo], b = pose(n).bote;
  const x = v === 0 ? CX : v === 1 ? CX + 10 : CX + t.prof + 1, y = Y.hombro + 26 + b;
  pn.linea(curva([[x - (v === 2 ? 14 : 8), Y.cuello + 8 + b], [x - 3, y - 6], [x, y - 2]]), 1.4);
  if (v < 2) pn.linea(curva([[x + 8, Y.cuello + 8 + b], [x + 3, y - 6], [x, y - 2]]), 1.4);
  const w = v === 2 ? 3 : 7;
  pn.forma(curva([[x - w, y - 2], [x + w, y - 2], [x + w, y + 14], [x - w, y + 14]], true), 'tarjeta', true, 1.5);
  if (v < 2) { pn.forma(curva([[x - w, y - 2], [x + w, y - 2], [x + w, y + 3], [x - w, y + 3]], true), 'bolso', true, 1.2); pn.linea(linea2([[x - 4, y + 8], [x + 4, y + 8]]), 1.2); }
  brazoDelante(pn, v, n);
}

// ------------------------------------------------------------------ atlas
// Construye las texturas: cuerpos y capas de cuerpo (celdas W×H) y capas de cabeza (celdas W×CABEZA_H).
export function construirAtlas(estilo = 'familia') {
  ESTILO = estilo; LW = FAM() ? 2.2 : 1.9;
  const pn = new Pintor(W, H);
  const celdasA = (CUERPOS.length + CAPAS_CUERPO.length + CAPAS_GORDO.length) * VISTAS * POSES;
  const colsA = 32, filasA = Math.ceil(celdasA / colsA);
  const A = { w: colsA * W, h: filasA * H, cols: colsA };
  A.datos = new Uint8Array(A.w * A.h * 4);
  const celdasB = CAPAS_CABEZA.length * VISTAS * POSES;
  const colsB = 32, filasB = Math.ceil(celdasB / colsB);
  const B = { w: colsB * W, h: filasB * CABEZA_H, cols: colsB };
  B.datos = new Uint8Array(B.w * B.h * 4);
  let ia = 0, ib = 0;
  const celdaA = () => { const i = ia++; return [(i % colsA) * W, Math.floor(i / colsA) * H]; };
  const pnB = new Pintor(W, CABEZA_H);
  for (const tipo of CUERPOS) for (let n = 0; n < POSES; n++) for (let v = 0; v < VISTAS; v++) {
    pn.limpiar(); cuerpo(pn, tipo, v, n); const [x, y] = celdaA(); pn.leer(A.datos, A.w, x, y);
  }
  const fCapa = { delantal, bolso, camara, falda, bermudas, acreditacion };
  for (const capa of CAPAS_CUERPO) for (let n = 0; n < POSES; n++) for (let v = 0; v < VISTAS; v++) {
    pn.limpiar(); fCapa[capa](pn, 'normal', v, n); const [x, y] = celdaA(); pn.leer(A.datos, A.w, x, y);
  }
  for (const capa of CAPAS_GORDO) for (let n = 0; n < POSES; n++) for (let v = 0; v < VISTAS; v++) {
    pn.limpiar(); fCapa[capa](pn, 'gordo', v, n); const [x, y] = celdaA(); pn.leer(A.datos, A.w, x, y);
  }
  for (const capa of CAPAS_CABEZA) for (let n = 0; n < POSES; n++) for (let v = 0; v < VISTAS; v++) {
    pnB.limpiar();
    const b = pose(n).bote;
    if (capa === 'pelo6') coleta(pnB, v, b);
    else if (capa === 'sombrero') sombrero(pnB, v, b);
    else if (capa === 'pendientes') pendientes(pnB, v, b);
    else if (capa === 'mofletes') mofletes(pnB, v, b);
    else if (capa.startsWith('pelo')) pelo(pnB, +capa[4], v, b);
    else if (capa === 'barba') barba(pnB, v, b);
    else if (capa === 'gafas') gafas(pnB, v, b);
    else if (capa === 'gorra') gorra(pnB, v, b);
    else if (capa === 'ojos_cerrados') { if (FAM()) ojosF(pnB, v, CX + [0, 2, 1, -1, 0][v], TF + b, 'cerrados'); else ojos(pnB, v, CX + [0, 3, 2, -2, 0][v], b, true); }
    else if (capa === 'hablar') bocaAbierta(pnB, v, b);
    else if (capa === 'parpado') { if (FAM()) ojosF(pnB, v, CX + [0, 2, 1, -1, 0][v], TF + b, 'parpado'); else parpado(pnB, v, CX + [0, 3, 2, -2, 0][v], b); }
    const i = ib++;
    pnB.leer(B.datos, B.w, (i % colsB) * W, Math.floor(i / colsB) * CABEZA_H);
  }
  return { A, B };
}

// Índices de celda: cuerpo tipo t; capa de cuerpo c; capa de cabeza c.
export const celdaCuerpo = (t, n, v) => (t * POSES + n) * VISTAS + v;
export const celdaCapaCuerpo = (c, n, v) => ((CUERPOS.length + c) * POSES + n) * VISTAS + v;
export const celdaCabeza = (c, n, v) => (c * POSES + n) * VISTAS + v;

// Vista previa en color (para revisar el dibujo): compone capas con una paleta en un canvas normal.
export function previa(atlas, paleta, capas, n, v, escala = 2) {
  const c = new OffscreenCanvas(W * escala, H * escala), g = c.getContext('2d');
  const img = new ImageData(W, H);
  const pon = (src, ancho, ox, oy, h) => {
    for (let y = 0; y < h; y++) for (let x = 0; x < W; x++) {
      const i = ((oy + y) * ancho + ox + x) * 4, j = (y * W + x) * 4;
      const a = src[i + 3] / 255; if (!a) continue;
      const col = paleta[REGIONES[src[i]]] || [255, 0, 255];
      const tl = src[i + 1] / 255;
      const rgb = col.map((q, k) => q * (1 - tl) + 18 * tl);
      for (let k = 0; k < 3; k++) img.data[j + k] = img.data[j + k] * (1 - a) + rgb[k] * a;
      img.data[j + 3] = Math.max(img.data[j + 3], src[i + 3]);
    }
  };
  for (const [tipo, idx] of capas) {
    if (tipo === 'A') { const i = idx; pon(atlas.A.datos, atlas.A.w, (i % atlas.A.cols) * W, Math.floor(i / atlas.A.cols) * H, H); }
    else { const i = idx; pon(atlas.B.datos, atlas.B.w, (i % atlas.B.cols) * W, Math.floor(i / atlas.B.cols) * CABEZA_H, CABEZA_H); }
  }
  const t = new OffscreenCanvas(W, H); t.getContext('2d').putImageData(img, 0, 0);
  g.imageSmoothingEnabled = true; g.drawImage(t, 0, 0, W * escala, H * escala);
  return c;
}
