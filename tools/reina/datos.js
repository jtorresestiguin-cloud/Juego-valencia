// Prepara los datos del prototipo «Plaça de la Reina» (receta tipo Last Berm: zona pequeña, datos reales).
//   node tools/reina/datos.js
// Salida en reina/datos/: zona.json (edificios, suelo, mobiliario, árboles), orto.jpg (PNOA) y mascara.png.
// Fuentes: © colaboradores de OpenStreetMap (ODbL) · PNOA © Instituto Geográfico Nacional (CC BY 4.0)
//          · Inventario de arbolado © Ajuntament de València.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import sharp from 'sharp';

const RAIZ = path.resolve(import.meta.dirname, '../..');
const CACHE = path.join(import.meta.dirname, 'cache');
const SALIDA = path.join(RAIZ, 'reina/datos');
fs.mkdirSync(CACHE, { recursive: true });
fs.mkdirSync(SALIDA, { recursive: true });

// Mismo origen que el resto del proyecto: centro de la Plaça de la Reina.
const O = { lat: 39.4744, lon: -0.3758 };
const MLAT = 111025.6438987815, MLON = 86000.5414718883;
// Ciutat Vella de la Llotja y el Mercat Central (oeste) a las Torres de Serranos y el cauce del Turia (norte).
const BBOX = { s: 39.4718, w: -0.3808, n: 39.4808, e: -0.3722 };
const aXZ = (lat, lon) => [+((lon - O.lon) * MLON).toFixed(2), +(-(lat - O.lat) * MLAT).toFixed(2)];

// ---------- OpenStreetMap ----------
async function overpass() {
  const f = path.join(CACHE, 'osm.json');
  if (fs.existsSync(f)) return JSON.parse(fs.readFileSync(f, 'utf8'));
  const b = `(${BBOX.s},${BBOX.w},${BBOX.n},${BBOX.e})`;
  const q = `[out:json][timeout:180];(way["building"]${b};relation["building"]${b};way["building:part"]${b};relation["building:part"]${b};
    way["highway"]${b};way["area:highway"]${b};way["leisure"]${b};way["landuse"]${b};way["amenity"="fountain"]${b};
    node${b}[~"^(natural|amenity|highway|leisure|tourism|historic|shop|craft)$"~"."];way["shop"]${b};way["amenity"~"^(restaurant|cafe|bar|pub|ice_cream|fast_food|marketplace)$"]${b};);out geom;`;
  for (const h of ['overpass.private.coffee/api/interpreter', 'maps.mail.ru/osm/tools/overpass/api/interpreter', 'overpass-api.de/api/interpreter', 'overpass.kumi.systems/api/interpreter']) {
    try {
      const r = await fetch('https://' + h, { method: 'POST', body: new URLSearchParams({ data: q }) });
      if (!r.ok) throw new Error(r.status);
      const t = await r.text(); fs.writeFileSync(f, t); return JSON.parse(t);
    } catch (e) { console.warn('Overpass', h, e.message); }
  }
  throw new Error('Sin datos de Overpass');
}

const num = v => { if (v == null) return NaN; const m = String(v).replace(',', '.').match(/-?[\d.]+/); return m ? +m[0] : NaN; };
const area = p => { let a = 0; for (let i = 0, j = p.length - 1; i < p.length; j = i++) a += (p[j][0] + p[i][0]) * (p[j][1] - p[i][1]); return a / 2; };
const centro = p => { let x = 0, z = 0; for (const q of p) { x += q[0]; z += q[1]; } return [x / p.length, z / p.length]; };
function dentro(x, z, p) { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const [xi, zi] = p[i], [xj, zj] = p[j]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) c = !c; } return c; }
const anillo = g => { const p = g.map(q => aXZ(q.lat, q.lon)); if (p.length > 1 && p[0][0] === p.at(-1)[0] && p[0][1] === p.at(-1)[1]) p.pop(); return p; };
// Une los tramos de un multipolígono en anillos cerrados.
function unirAnillos(miembros) {
  const tramos = miembros.map(m => m.geometry.map(q => aXZ(q.lat, q.lon)));
  const out = [];
  while (tramos.length) {
    let a = tramos.shift();
    let cambio = true;
    while (cambio && (a[0][0] !== a.at(-1)[0] || a[0][1] !== a.at(-1)[1])) {
      cambio = false;
      for (let i = 0; i < tramos.length; i++) {
        const t = tramos[i], fin = a.at(-1), ini = a[0];
        const eq = (p, q) => p[0] === q[0] && p[1] === q[1];
        if (eq(fin, t[0])) a = a.concat(t.slice(1));
        else if (eq(fin, t.at(-1))) a = a.concat(t.slice(0, -1).reverse());
        else if (eq(ini, t.at(-1))) a = t.concat(a.slice(1));
        else if (eq(ini, t[0])) a = t.slice().reverse().concat(a.slice(1));
        else continue;
        tramos.splice(i, 1); cambio = true; break;
      }
    }
    if (eq2(a[0], a.at(-1))) a.pop();
    if (a.length >= 3) out.push(a);
  }
  return out;
}
const eq2 = (p, q) => p[0] === q[0] && p[1] === q[1];

function semilla(id) { let s = id % 2147483647; return () => (s = s * 16807 % 2147483647) / 2147483647; }

function alturaDe(t, id, esParte) {
  const r = semilla(id * 7 + 3);
  let h = num(t.height), base = num(t.min_height);
  const niv = num(t['building:levels']), nivBase = num(t['building:min_level']);
  let techo = num(t['roof:height']);
  const forma = t['roof:shape'] || 'flat';
  if (!isFinite(base)) base = isFinite(nivBase) ? nivBase * 3.4 : 0;
  if (!isFinite(h)) {
    const tipo = t.building || t['building:part'];
    let n = isFinite(niv) ? niv : (tipo === 'church' || tipo === 'cathedral' ? 6 : tipo === 'roof' ? 1 : esParte ? 3 : 3 + Math.floor(r() * 3));
    if (isFinite(niv) && isFinite(nivBase)) n = niv; // building:levels ya cuenta desde el suelo
    h = n * 3.4 + (n > 0 ? 1.2 : 0);
    if (forma !== 'flat' && isFinite(techo)) h += techo;
  }
  if (!isFinite(techo)) techo = forma === 'dome' ? Math.min(14, (h - base) * 0.45) : forma === 'pyramidal' ? Math.min(10, (h - base) * 0.3) : forma === 'gabled' || forma === 'hipped' ? 3 : 0;
  return { h: +h.toFixed(1), base: +base.toFixed(1), techo: +Math.min(techo, Math.max(0, h - base - 1)).toFixed(1), forma };
}

const TIPOS_HISTORICOS = new Set(['church', 'cathedral', 'chapel', 'basilica', 'monastery', 'public', 'civic', 'government', 'palace', 'castle', 'tower']);

async function main() {
  const osm = (await overpass()).elements;
  console.log('Elementos OSM:', osm.length);

  // ---- Edificios y partes ----
  const edificios = [], partes = [];
  for (const e of osm) {
    const t = e.tags || {};
    const esParte = !!t['building:part'] && !t.building;
    if (!t.building && !t['building:part']) continue;
    if (t.building === 'no' || t['building:part'] === 'no') continue;
    let anillos = [];
    if (e.type === 'way' && e.geometry) anillos = [anillo(e.geometry)];
    else if (e.type === 'relation' && e.members) anillos = unirAnillos(e.members.filter(m => m.role === 'outer' && m.geometry));
    for (const p of anillos) {
      if (p.length < 3) continue;
      if (area(p) < 0) p.reverse(); // sentido antihorario en (x, z)
      const a = Math.abs(area(p));
      if (a < 4) continue;
      const alt = alturaDe(t, e.id, esParte);
      const historico = TIPOS_HISTORICOS.has(t.building) || TIPOS_HISTORICOS.has(t['building:part']) || !!t.historic || !!t.heritage || /palau|palacio|església|iglesia|catedral|basílica|llotja|almodí/i.test(t.name || '');
      const obj = { id: e.id, p, ...alt, nombre: t.name || undefined, tipo: t.building || t['building:part'], historico: historico || undefined,
        color: t['building:colour'] || t['colour'] || undefined, material: t['building:material'] || undefined, techoColor: t['roof:colour'] || undefined };
      (esParte ? partes : edificios).push(obj);
    }
  }
  // Regla de los edificios 3D simples de OSM: si un edificio tiene partes dentro, se dibujan las partes.
  for (const b of edificios) {
    const conPartes = partes.some(pt => { const [cx, cz] = centro(pt.p); return dentro(cx, cz, b.p); });
    if (conPartes) b.soloContorno = true;
  }
  console.log('Edificios:', edificios.length, 'partes:', partes.length, 'con partes:', edificios.filter(b => b.soloContorno).length);

  // ---- Calles (líneas) y superficies ----
  const calles = [], superficies = [];
  const ANCHO = { primary: 10, secondary: 9, tertiary: 8, residential: 6, living_street: 5, service: 4, unclassified: 6, pedestrian: 6, footway: 2.5, cycleway: 2, steps: 2.5 };
  for (const e of osm) {
    const t = e.tags || {};
    if (e.type !== 'way' || !e.geometry) continue;
    const p = e.geometry.map(q => aXZ(q.lat, q.lon));
    const cerrado = p.length > 3 && eq2(p[0], p.at(-1));
    if (t['area:highway']) { superficies.push({ tipo: /footway|pedestrian/.test(t['area:highway']) ? 'peatonal' : 'calzada', p: anillo(e.geometry) }); continue; }
    if (t.highway && (t.area === 'yes' || (cerrado && t.highway === 'pedestrian'))) { superficies.push({ tipo: 'peatonal', p: anillo(e.geometry) }); continue; }
    if (t.highway && ANCHO[t.highway] && t.layer !== '-1' && t.tunnel !== 'yes' && t.indoor !== 'yes') {
      const peatonal = /pedestrian|footway|steps|living_street/.test(t.highway);
      calles.push({ tipo: peatonal ? 'peatonal' : 'calzada', ancho: num(t.width) || ANCHO[t.highway], p, nombre: t.name || undefined });
    }
    if (t.landuse === 'grass' || t.leisure === 'park' || t.leisure === 'garden') superficies.push({ tipo: 'cesped', p: anillo(e.geometry) });
    if (t.amenity === 'fountain' && cerrado) superficies.push({ tipo: 'agua', p: anillo(e.geometry) });
  }

  // ---- Mobiliario urbano ----
  const objetos = [];
  for (const e of osm) {
    if (e.type !== 'node') continue;
    const t = e.tags || {};
    const [x, z] = aXZ(e.lat, e.lon);
    const add = tipo => objetos.push({ tipo, x, z, nombre: t.name || undefined });
    if (t.amenity === 'bench') add('banco');
    else if (t.highway === 'street_lamp') add('farola');
    else if (t.amenity === 'waste_basket') add('papelera');
    else if (t.amenity === 'fountain' || t.amenity === 'drinking_water') add('fuente');
    else if (['restaurant', 'cafe', 'bar', 'pub', 'ice_cream'].includes(t.amenity) && t.outdoor_seating !== 'no') add('terraza');
    else if (t.amenity === 'bicycle_rental') add('bici');
    else if (t.natural === 'shrub') add('arbusto');
  }

  // ---- Locales abiertos: tiendas, bares y restaurantes reales (con su nombre) ----
  const COMIDA = ['restaurant', 'cafe', 'bar', 'pub', 'ice_cream', 'fast_food'];
  const locales = [];
  for (const e of osm) {
    const t = e.tags || {};
    const clase = t.shop || (COMIDA.includes(t.amenity) ? t.amenity : (t.amenity === 'atm' || t.amenity === 'bank') ? 'cajero' : null);
    if (!clase || ['vacant', 'cannabis', 'tattoo', 'estate_agent', 'gold_buyer'].includes(t.shop)) continue;
    if (!t.name && clase !== 'cajero') continue;
    let x, z;
    if (e.type === 'node') [x, z] = aXZ(e.lat, e.lon);
    else if (e.geometry) [x, z] = centro(anillo(e.geometry));
    else continue;
    locales.push({ x, z, nombre: t.name || t.operator || t.brand || 'Caixer automàtic', clase, cocina: t.cuisine || undefined, horario: t.opening_hours || undefined });
  }
  console.log('Locales con nombre:', locales.length);

  // ---- Árboles: inventario municipal (tipo, altura y copa reales) ----
  const ctx = { window: {} }; vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(RAIZ, 'data/arbolado.js'), 'utf8'), ctx);
  const T = ctx.window.VLC_TREES, arboles = [];
  const [x0, z1] = aXZ(BBOX.s, BBOX.w), [x1, z0] = aXZ(BBOX.n, BBOX.e);
  for (let i = 0; i < T.length; i += 5) {
    const x = T[i + 3] / 10, z = T[i + 4] / 10;
    if (x < x0 || x > x1 || z < z0 || z > z1) continue;
    arboles.push([T[i], T[i + 1] / 10, T[i + 2] / 10, x, z]);
  }
  console.log('Árboles municipales en la zona:', arboles.length, 'objetos:', objetos.length);

  // ---- Ortofoto PNOA (WMTS GoogleMapsCompatible, nivel 19 ≈ 23 cm/píxel) ----
  const Z = 19, N = 2 ** Z;
  const tx = lon => (lon + 180) / 360 * N;
  const ty = lat => { const r = lat * Math.PI / 180; return (1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * N; };
  const lonDe = x => x / N * 360 - 180;
  const latDe = y => { const n = Math.PI - 2 * Math.PI * y / N; return 180 / Math.PI * Math.atan(Math.sinh(n)); };
  const X0 = Math.floor(tx(BBOX.w)), X1 = Math.floor(tx(BBOX.e)), Y0 = Math.floor(ty(BBOX.n)), Y1 = Math.floor(ty(BBOX.s));
  const tiles = [];
  for (let y = Y0; y <= Y1; y++) for (let x = X0; x <= X1; x++) tiles.push([x, y]);
  console.log('Teselas PNOA:', tiles.length);
  const dirT = path.join(CACHE, 'pnoa'); fs.mkdirSync(dirT, { recursive: true });
  let hechas = 0;
  await Promise.all(Array.from({ length: 6 }, async () => {
    while (tiles.length) {
      const [x, y] = tiles.pop();
      const f = path.join(dirT, `${Z}_${x}_${y}.jpg`);
      if (!fs.existsSync(f)) {
        const url = `https://www.ign.es/wmts/pnoa-ma?layer=OI.OrthoimageCoverage&style=default&tilematrixset=GoogleMapsCompatible&Service=WMTS&Request=GetTile&Version=1.0.0&Format=image/jpeg&TileMatrix=${Z}&TileCol=${x}&TileRow=${y}`;
        for (let k = 0; k < 4; k++) {
          try { const r = await fetch(url); if (!r.ok) throw new Error(r.status); fs.writeFileSync(f, Buffer.from(await r.arrayBuffer())); break; }
          catch (e) { if (k === 3) throw e; await new Promise(r => setTimeout(r, 1000 * (k + 1))); }
        }
      }
      if (++hechas % 40 === 0) console.log('  ', hechas);
    }
  }));
  const W = (X1 - X0 + 1) * 256, H = (Y1 - Y0 + 1) * 256;
  const comp = [];
  for (let y = Y0; y <= Y1; y++) for (let x = X0; x <= X1; x++) comp.push({ input: path.join(dirT, `${Z}_${x}_${y}.jpg`), left: (x - X0) * 256, top: (y - Y0) * 256 });
  // Límites de la imagen en metros locales (la variación de escala de Mercator en 600 m es despreciable).
  const [ox0, oz0] = aXZ(latDe(Y0), lonDe(X0)), [ox1, oz1] = aXZ(latDe(Y1 + 1), lonDe(X1 + 1));
  // Se reduce a 4096 px como máximo (límite seguro de textura en móviles).
  const esc = Math.min(1, 4096 / Math.max(W, H));
  await sharp({ create: { width: W, height: H, channels: 3, background: '#808080' } }).composite(comp).jpeg().toBuffer()
    .then(b => sharp(b).resize(Math.round(W * esc), Math.round(H * esc)).jpeg({ quality: 84, mozjpeg: true }).toFile(path.join(SALIDA, 'orto.jpg')));
  const orto = { x0: ox0, z0: oz0, x1: ox1, z1: oz1 };
  console.log('Ortofoto', W, 'x', H, '→', Math.round(W * esc), 'px; límites', orto);

  // ---- Máscara de suelo (R = calzada/asfalto, G = césped, B = agua) a 0,5 m/píxel ----
  const MW = Math.round((ox1 - ox0) / 0.5), MH = Math.round((oz1 - oz0) / 0.5);
  const px = ([x, z]) => `${((x - ox0) / 0.5).toFixed(1)},${((z - oz0) / 0.5).toFixed(1)}`;
  let svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${MW}" height="${MH}"><rect width="100%" height="100%" fill="#000"/>`;
  for (const c of calles.filter(c => c.tipo === 'calzada')) svg += `<polyline points="${c.p.map(px).join(' ')}" fill="none" stroke="#f00" stroke-width="${c.ancho / 0.5}" stroke-linecap="round" stroke-linejoin="round"/>`;
  for (const s of superficies) {
    const col = s.tipo === 'calzada' ? '#f00' : s.tipo === 'cesped' ? '#0f0' : s.tipo === 'agua' ? '#00f' : '#000';
    svg += `<polygon points="${s.p.map(px).join(' ')}" fill="${col}"/>`;
  }
  svg += '</svg>';
  await sharp(Buffer.from(svg)).blur(1.2).png().toFile(path.join(SALIDA, 'mascara.png'));

  const r1 = a => a.map(([x, z]) => [Math.round(x * 10) / 10, Math.round(z * 10) / 10]);
  const zona = {
    fuente: 'OpenStreetMap (ODbL) · PNOA IGN (CC BY 4.0) · Arbolado Ajuntament de València',
    origen: O, orto,
    edificios: edificios.map(b => ({ ...b, p: r1(b.p) })),
    partes: partes.map(b => ({ ...b, p: r1(b.p) })),
    calles: calles.map(c => ({ ...c, p: r1(c.p) })),
    superficies: superficies.map(s => ({ ...s, p: r1(s.p) })),
    objetos, arboles, locales,
  };
  fs.writeFileSync(path.join(SALIDA, 'zona.json'), JSON.stringify(zona));
  console.log('zona.json', (fs.statSync(path.join(SALIDA, 'zona.json')).size / 1e6).toFixed(2), 'MB');
}
main().catch(e => { console.error(e); process.exit(1); });
