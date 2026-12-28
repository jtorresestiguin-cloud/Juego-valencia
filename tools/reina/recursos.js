// Descarga y optimiza los recursos de Poly Haven (CC0) del prototipo «Plaça de la Reina».
//   NODE_USE_ENV_PROXY=1 node tools/reina/recursos.js   (la variable solo hace falta detrás de un proxy)
// Salida en reina/recursos/: texturas PBR (color, normal, ARM), cielo HDRI, modelos .glb ligeros y atlas de hojas.
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune, weld, simplify, textureCompress, quantize } from '@gltf-transform/functions';
import { MeshoptSimplifier, MeshoptEncoder } from 'meshoptimizer';

const RAIZ = path.resolve(import.meta.dirname, '../..');
const CACHE = path.join(import.meta.dirname, 'cache/polyhaven');
const OUT = path.join(RAIZ, 'reina/recursos');
for (const d of [CACHE, OUT, path.join(OUT, 'tex'), path.join(OUT, 'mod')]) fs.mkdirSync(d, { recursive: true });

const API = 'https://api.polyhaven.com';
const UA = { headers: { 'User-Agent': 'juego-valencia-prototipo' } };
async function bajar(url, dest) {
  if (fs.existsSync(dest)) return dest;
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  for (let k = 0; k < 4; k++) {
    try { const r = await fetch(url, UA); if (!r.ok) throw new Error(r.status + ' ' + url); fs.writeFileSync(dest, Buffer.from(await r.arrayBuffer())); return dest; }
    catch (e) { if (k === 3) throw e; await new Promise(r => setTimeout(r, 1500 * (k + 1))); }
  }
}
const ficheros = async id => (await fetch(`${API}/files/${id}`, UA)).json();

// Texturas: nombre en el juego → recurso de Poly Haven.
const TEXTURAS = {
  losa: 'granite_tile',              // losas de granito de la plaza
  asfalto: 'asphalt_02',
  cesped: 'leafy_grass',
  enlucido: 'white_plaster_rough_01', // fachadas (se tiñen por edificio)
  sillar: 'large_sandstone_blocks_01', // catedral, iglesias y palacios
  teja: 'clay_roof_tiles_02',
};
const CIELO = 'kloofendal_48d_partly_cloudy_puresky';
// Modelos y escala de reducción de triángulos (1 = sin simplificar).
const MODELOS = {
  farola: ['street_lamp_01', 0.35],
  banco: ['painted_wooden_bench', 1],
  terraza: ['outdoor_table_chair_set_01', 0.6],
  papelera: ['metal_trash_can', 0.3],
  maceta: ['potted_plant_02', 0.25],
  arbusto: ['shrub_02', 0.25],
};

async function texturas() {
  for (const [nombre, id] of Object.entries(TEXTURAS)) {
    const f = await ficheros(id);
    for (const [mapa, clave] of [['color', 'Diffuse'], ['normal', 'nor_gl'], ['arm', 'arm']]) {
      const src = f[clave]?.['1k']?.jpg?.url;
      if (!src) { console.warn('  falta', id, clave); continue; }
      const c = await bajar(src, path.join(CACHE, 'tex', path.basename(src)));
      await sharp(c).resize(1024, 1024).jpeg({ quality: mapa === 'color' ? 82 : 88, mozjpeg: true }).toFile(path.join(OUT, 'tex', `${nombre}_${mapa}.jpg`));
    }
    console.log('textura', nombre, '←', id);
  }
}

// Cielo HDR de 2k y posición de su sol (para alinear la luz direccional con el cielo).
async function cielo() {
  const f = await ficheros(CIELO);
  const url = f.hdri['2k'].hdr.url;
  const dest = path.join(OUT, 'cielo.hdr');
  await bajar(url, path.join(CACHE, path.basename(url)));
  fs.copyFileSync(path.join(CACHE, path.basename(url)), dest);
  // Busca el píxel más brillante en el RGBE (formato Radiance, filas planas o RLE).
  const buf = fs.readFileSync(dest);
  let i = buf.indexOf('\n\n') + 2; const linea = buf.toString('latin1', i, buf.indexOf('\n', i)); i = buf.indexOf('\n', i) + 1;
  const [, H, W] = linea.match(/-Y (\d+) \+X (\d+)/).map(Number);
  let mejor = -1, mx = 0, my = 0; const fila = new Uint8Array(W * 4);
  for (let y = 0; y < H; y++) {
    if (buf[i] === 2 && buf[i + 1] === 2) {
      i += 4;
      for (let c = 0; c < 4; c++) for (let x = 0; x < W;) {
        let n = buf[i++];
        if (n > 128) { n -= 128; const v = buf[i++]; while (n--) fila[(x++) * 4 + c] = v; } else while (n--) fila[(x++) * 4 + c] = buf[i++];
      }
    } else { for (let x = 0; x < W * 4; x++) fila[x] = buf[i++]; }
    for (let x = 0; x < W; x++) { const e = fila[x * 4 + 3]; if (!e) continue; const l = (fila[x * 4] + fila[x * 4 + 1] + fila[x * 4 + 2]) * 2 ** (e - 136); if (l > mejor) { mejor = l; mx = x; my = y; } }
  }
  const sol = { u: +(mx / W).toFixed(4), v: +(my / H).toFixed(4) };
  fs.writeFileSync(path.join(OUT, 'cielo.json'), JSON.stringify({ fuente: CIELO, sol }));
  console.log('cielo', CIELO, 'sol en', sol);
}

async function modelos() {
  await MeshoptSimplifier.ready; await MeshoptEncoder.ready;
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
  for (const [nombre, [id, ratio]] of Object.entries(MODELOS)) {
    const f = await ficheros(id);
    const g = f.gltf['1k'].gltf;
    const dir = path.join(CACHE, 'mod', id);
    const principal = await bajar(g.url, path.join(dir, path.basename(g.url)));
    for (const [rel, v] of Object.entries(g.include)) await bajar(v.url, path.join(dir, rel));
    const doc = await io.read(principal);
    const ops = [dedup(), weld()];
    if (ratio < 1) ops.push(simplify({ simplifier: MeshoptSimplifier, ratio, error: 0.002 }));
    ops.push(prune(), quantize(), textureCompress({ encoder: sharp, targetFormat: 'jpeg', resize: [512, 512], quality: 82 }));
    await doc.transform(...ops);
    await io.write(path.join(OUT, 'mod', `${nombre}.glb`), doc);
    console.log('modelo', nombre, '←', id, (fs.statSync(path.join(OUT, 'mod', `${nombre}.glb`)).size / 1e6).toFixed(2), 'MB');
  }
}

// Atlas de hojas con transparencia: formas de hoja dibujadas por código y rellenas con la foto de hojas real.
function rnd(s) { return () => (s = s * 16807 % 2147483647) / 2147483647; }
async function hojas() {
  const f = await ficheros('island_tree_02');
  const inc = f.gltf['1k'].gltf.include;
  const c = {};
  for (const k of ['leaves_diff', 'leaves_nor_gl', 'diff', 'nor_gl']) {
    const rel = Object.keys(inc).find(r => r.endsWith(`island_tree_02_${k}_1k.jpg`));
    c[k] = await bajar(inc[rel].url, path.join(CACHE, 'mod/island_tree_02', rel));
  }
  // Corteza (tronco del árbol) reutilizada como textura de troncos y palmeras.
  await sharp(c.diff).resize(512, 512).jpeg({ quality: 82 }).toFile(path.join(OUT, 'tex', 'corteza_color.jpg'));
  await sharp(c.nor_gl).resize(512, 512).jpeg({ quality: 88 }).toFile(path.join(OUT, 'tex', 'corteza_normal.jpg'));

  // Recorta cada hoja escaneada (fondo negro → transparente) buscando sus manchas conexas.
  const img = sharp(c.leaves_diff).removeAlpha();
  const { data: px, info } = await img.clone().raw().toBuffer({ resolveWithObject: true });
  const IW = info.width, IH = info.height, alfa = Buffer.alloc(IW * IH);
  for (let i = 0; i < IW * IH; i++) { const m = Math.max(px[i * 3], px[i * 3 + 1], px[i * 3 + 2]); alfa[i] = m < 14 ? 0 : m > 34 ? 255 : (m - 14) * 12; }
  const visto = new Uint8Array(IW * IH), cajas = [];
  for (let i = 0; i < IW * IH; i++) {
    if (visto[i] || !alfa[i]) continue;
    let x0 = IW, y0 = IH, x1 = 0, y1 = 0, n = 0; const pila = [i]; visto[i] = 1;
    while (pila.length) {
      const k = pila.pop(), x = k % IW, y = (k / IW) | 0; n++;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      for (const v of [k - 1, k + 1, k - IW, k + IW]) if (v >= 0 && v < IW * IH && !visto[v] && alfa[v]) { visto[v] = 1; pila.push(v); }
    }
    if (n > 3000) cajas.push({ left: x0, top: y0, width: x1 - x0 + 1, height: y1 - y0 + 1 });
  }
  const rgba = await sharp(px, { raw: { width: IW, height: IH, channels: 3 } }).joinChannel(alfa, { raw: { width: IW, height: IH, channels: 1 } }).png().toBuffer();
  const hojasSueltas = await Promise.all(cajas.map(b => sharp(rgba).extract(b).png().toBuffer()));
  console.log('  hojas recortadas:', hojasSueltas.length);

  // Ramillete de copa: unas 150 hojas reales giradas y escaladas en un disco.
  const S = 1024, r = rnd(12345), capas = [];
  for (let k = 0; k < 260; k++) {
    const h = hojasSueltas[k % hojasSueltas.length];
    const largo = Math.round(70 + r() * 60);
    const a = r() * Math.PI * 2, d = Math.sqrt(r()) * S * 0.4;
    const rot = await sharp(h).resize({ height: largo }).rotate(Math.round(r() * 360), { background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .modulate({ brightness: 0.8 + r() * 0.45 }).png().toBuffer();
    const m = await sharp(rot).metadata();
    capas.push({ input: rot, left: Math.round(S / 2 + Math.cos(a) * d - m.width / 2), top: Math.round(S / 2 + Math.sin(a) * d - m.height / 2) });
  }
  await sharp({ create: { width: S, height: S, channels: 4, background: { r: 40, g: 52, b: 20, alpha: 0 } } }).composite(capas).png().toBuffer()
    .then(b => sharp(b).resize(512, 512).png({ compressionLevel: 9 }).toFile(path.join(OUT, 'tex', 'copa.png')));

  // Hoja de palmera (Phoenix/Washingtonia): raquis central y foliolos estrechos, con el color de las hojas reales.
  const PW = 256, PH = 1024;
  let p = `<svg xmlns="http://www.w3.org/2000/svg" width="${PW}" height="${PH}"><path d="M${PW / 2 - 4},${PH} L${PW / 2 + 4},${PH} L${PW / 2 + 1},0 L${PW / 2 - 1},0Z" fill="#fff"/>`;
  for (let y = 40; y < PH - 30; y += 9) {
    const t = y / PH, largo = (PW / 2 - 6) * Math.sin(Math.PI * Math.min(1, (1 - t) * 1.15 + 0.08)) * (0.85 + r() * 0.15);
    for (const s of [-1, 1]) {
      const x0 = PW / 2, y0 = y, x1 = x0 + s * largo, y1 = y0 - largo * 0.55;
      p += `<path d="M${x0},${y0} Q${(x0 + x1) / 2 + s * 2},${(y0 + y1) / 2 + 6} ${x1.toFixed(1)},${y1.toFixed(1)} Q${(x0 + x1) / 2},${(y0 + y1) / 2 - 2} ${x0},${y0 - 6}Z" fill="#fff"/>`;
    }
  }
  p += '</svg>';
  const mp = await sharp(Buffer.from(p)).resize(PW, PH).extractChannel(0).raw().toBuffer();
  const trozo = await sharp(hojasSueltas[0]).extract({ left: 20, top: 60, width: 60, height: 120 }).flatten({ background: '#3b4a1c' }).modulate({ saturation: 0.8, brightness: 1.1 }).png().toBuffer();
  const bp = await sharp(trozo).resize(PW, PH, { fit: 'fill' }).removeAlpha().raw().toBuffer();
  await sharp(bp, { raw: { width: PW, height: PH, channels: 3 } }).joinChannel(mp, { raw: { width: PW, height: PH, channels: 1 } })
    .png().toBuffer().then(b => sharp(b).resize(128, 512).png({ compressionLevel: 9 }).toFile(path.join(OUT, 'tex', 'palma.png')));
  console.log('atlas de hojas y palma listos');
}

const AVISO = `Recursos de Poly Haven (https://polyhaven.com), licencia CC0 1.0 (dominio público).
Texturas: ${Object.values(TEXTURAS).join(', ')}, island_tree_02 (corteza y hojas).
Cielo: ${CIELO}. Modelos: ${Object.values(MODELOS).map(m => m[0]).join(', ')}.
Las formas de las hojas y la palmera están dibujadas por código; los modelos se han simplificado para la web.
`;

// Sin argumentos hace todo; con argumentos solo esos pasos (texturas, cielo, modelos, hojas).
const pasos = process.argv.slice(2), hacer = p => !pasos.length || pasos.includes(p);
if (hacer('texturas')) await texturas();
if (hacer('cielo')) await cielo();
if (hacer('modelos')) await modelos();
if (hacer('hojas')) await hojas();
fs.writeFileSync(path.join(OUT, 'LEEME.txt'), AVISO);
let tot = 0; const walk = d => { for (const f of fs.readdirSync(d)) { const p = path.join(d, f); fs.statSync(p).isDirectory() ? walk(p) : tot += fs.statSync(p).size; } }; walk(OUT);
console.log('Total recursos:', (tot / 1e6).toFixed(1), 'MB');
