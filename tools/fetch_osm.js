// Descarga calles, edificios, parques y árboles reales de València desde OpenStreetMap
// y genera data/valencia.js (cargado por el juego).
//   node tools/fetch_osm.js            -> descarga (necesita curl y acceso a overpass-api.de)
//   node tools/fetch_osm.js raw.json   -> procesa un JSON de Overpass ya descargado
// Datos © colaboradores de OpenStreetMap, licencia ODbL.
'use strict';
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');

const BBOX = { s: 39.4505, w: -0.3925, n: 39.4860, e: -0.3175 };
const ORIGIN = { lat: 39.4744, lon: -0.3758 }; // Plaça de la Reina
const MLAT = 111132.954 - 559.822 * Math.cos(2 * ORIGIN.lat * Math.PI / 180);
const MLON = 111412.84 * Math.cos(ORIGIN.lat * Math.PI / 180);
const proj = (lat, lon) => [Math.round((lon - ORIGIN.lon) * MLON * 10), Math.round(-(lat - ORIGIN.lat) * MLAT * 10)]; // decímetros

function download() {
  const b = `${BBOX.s},${BBOX.w},${BBOX.n},${BBOX.e}`;
  const q = `[out:json][timeout:600][maxsize:1073741824][bbox:${b}];
(
  way["building"];
  way["building:part"];
  relation["building"]["type"="multipolygon"];
  way["highway"];
  way["leisure"~"^(park|garden|playground|pitch|nature_reserve)$"];
  relation["leisure"~"^(park|garden)$"];
  way["landuse"~"^(grass|recreation_ground|village_green|meadow|forest)$"];
  way["natural"~"^(beach|water|sand|scrub|wood|grassland|coastline)$"];
  relation["natural"="water"];
  way["water"];
  node["natural"="tree"];
);
out body geom qt;`;
  const tmp = path.join(require('os').tmpdir(), 'overpass_query.txt');
  fs.writeFileSync(tmp, q);
  console.log('Descargando de Overpass… (puede tardar un par de minutos)');
  const out = execFileSync('curl', ['-sS', '-m', '900', '--data-urlencode', 'data@' + tmp, process.env.OVERPASS || 'https://overpass-api.de/api/interpreter'], { maxBuffer: 2 ** 31 - 1 });
  return JSON.parse(out.toString());
}

// Alternativa sin Overpass: un .geojsonseq generado con osmium a partir de un extracto .pbf
//   osmium extract -b -0.3925,39.4505,-0.3175,39.4860 valencia-latest.osm.pbf -o vlc.pbf
//   osmium export vlc.pbf -f geojsonseq -a type,id -o vlc.geojsonseq
function fromGeojsonSeq(file) {
  const out = [];
  const g2 = (c) => c.map(p => ({ lon: p[0], lat: p[1] }));
  for (let line of fs.readFileSync(file, 'utf8').split('\n')) {
    line = line.replace(/^\x1e/, '').trim(); if (!line) continue;
    const f = JSON.parse(line), t = Object.assign({}, f.properties), g = f.geometry; if (!g) continue;
    const id = +t['@id'] || 0; const typ = t['@type']; delete t['@id']; delete t['@type'];
    if (g.type === 'Point') out.push({ type: 'node', id, tags: t, lon: g.coordinates[0], lat: g.coordinates[1] });
    else if (g.type === 'LineString') out.push({ type: 'way', id, tags: t, geometry: g2(g.coordinates) });
    else if (g.type === 'Polygon') {
      if (typ === 'relation') out.push({ type: 'relation', id, tags: t, members: [{ role: 'outer', geometry: g2(g.coordinates[0]) }] });
      else out.push({ type: 'way', id, tags: t, geometry: g2(g.coordinates[0]) });
    } else if (g.type === 'MultiPolygon') out.push({ type: 'relation', id, tags: t, members: g.coordinates.map(pc => ({ role: 'outer', geometry: g2(pc[0]) })) });
  }
  return { elements: out };
}
const arg = process.argv[2];
const raw = arg ? (arg.endsWith('.geojsonseq') ? fromGeojsonSeq(arg) : JSON.parse(fs.readFileSync(arg))) : download();
if (!arg) fs.writeFileSync(path.join(require('os').tmpdir(), 'valencia_raw.json'), JSON.stringify(raw));
const els = raw.elements;
console.log('Elementos:', els.length);

const ring = (geom) => { const r = []; for (const g of geom) if (g) r.push(...proj(g.lat, g.lon)); return r; };
function area2(r) { let a = 0; for (let i = 0, n = r.length / 2; i < n; i++) { const j = (i + 1) % n; a += r[i * 2] * r[j * 2 + 1] - r[j * 2] * r[i * 2 + 1]; } return a / 2; }
function dedupe(r) { // quitar el punto de cierre repetido
  const n = r.length / 2; if (n > 1 && r[0] === r[(n - 1) * 2] && r[1] === r[(n - 1) * 2 + 1]) return r.slice(0, -2); return r;
}
function centroid(r) { let x = 0, z = 0; const n = r.length / 2; for (let i = 0; i < n; i++) { x += r[i * 2]; z += r[i * 2 + 1]; } return [x / n, z / n]; }
function pip(x, z, r) { let c = false; const n = r.length / 2; for (let i = 0, j = n - 1; i < n; j = i++) { const xi = r[i * 2], zi = r[i * 2 + 1], xj = r[j * 2], zj = r[j * 2 + 1]; if (((zi > z) !== (zj > z)) && (x < (xj - xi) * (z - zi) / (zj - zi) + xi)) c = !c; } return c; }
const num = (v) => { if (v === undefined) return NaN; const m = String(v).replace(',', '.').match(/-?[\d.]+/); return m ? parseFloat(m[0]) : NaN; };

// ---------- Edificios ----------
const SKIP_BUILD = new Set(['roof', 'no', 'ruins', 'construction', 'collapsed', 'carport', 'canopy']);
const outer = [], parts = [];
for (const e of els) {
  const t = e.tags || {};
  let rings = [];
  if (e.type === 'way' && e.geometry && (t.building || t['building:part'])) rings = [ring(e.geometry)];
  else if (e.type === 'relation' && t.building && e.members) rings = e.members.filter(m => m.role === 'outer' && m.geometry).map(m => ring(m.geometry));
  else continue;
  const isPart = !!t['building:part'] && !t.building;
  const kind = isPart ? t['building:part'] : t.building;
  if (SKIP_BUILD.has(kind)) continue;
  if ((num(t['min_level']) > 0 || num(t['building:min_level']) > 0) && !t.height) continue; // voladizos
  if (num(t.layer) < 0 || t.location === 'underground') continue;
  let lv = num(t['building:levels']);
  let h = num(t.height);
  if (!(h > 0)) h = lv > 0 ? lv * 3.3 + 0.8 : NaN;
  for (let r of rings) {
    r = dedupe(r); if (r.length < 6) continue;
    const a = area2(r) / 100; if (Math.abs(a) < 6) continue;
    if (a < 0) { const rr = []; for (let i = r.length / 2 - 1; i >= 0; i--) rr.push(r[i * 2], r[i * 2 + 1]); r = rr; } // orientación CCW (en x,z)
    const o = { r, h, kind, id: e.id, name: t.name || '', area: Math.abs(a), hist: !!(t.historic || t.heritage) };
    (isPart ? parts : outer).push(o);
  }
}
// Si un edificio tiene partes dentro y no tiene altura propia, usamos las partes
const grid = new Map(), GS = 500;
outer.forEach((o, i) => { const [x, z] = centroid(o.r); o.c = [x, z]; let minx = 1e9, maxx = -1e9, minz = 1e9, maxz = -1e9; for (let k = 0; k < o.r.length; k += 2) { minx = Math.min(minx, o.r[k]); maxx = Math.max(maxx, o.r[k]); minz = Math.min(minz, o.r[k + 1]); maxz = Math.max(maxz, o.r[k + 1]); } o.bb = [minx, maxx, minz, maxz]; for (let gx = Math.floor(minx / GS); gx <= Math.floor(maxx / GS); gx++) for (let gz = Math.floor(minz / GS); gz <= Math.floor(maxz / GS); gz++) { const k = gx + ',' + gz; if (!grid.has(k)) grid.set(k, []); grid.get(k).push(i); } });
for (const p of parts) {
  if (!(p.h > 0)) continue;
  const [x, z] = centroid(p.r);
  for (const i of grid.get(Math.floor(x / GS) + ',' + Math.floor(z / GS)) || []) { const o = outer[i]; if (x >= o.bb[0] && x <= o.bb[1] && z >= o.bb[2] && z <= o.bb[3] && pip(x, z, o.r)) { o.hasParts = true; p.parent = o; } }
}
const buildings = [];
let hash = 1;
function defaultHeight(o) {
  const k = o.kind, a = o.area;
  if (k === 'cathedral' || k === 'church') return 20;
  if (['garage', 'garages', 'shed', 'kiosk', 'hut', 'toilets', 'service', 'transformer_tower'].includes(k)) return 3.5;
  if (k === 'house' || k === 'detached' || k === 'terrace') return 7.5;
  hash = (hash * 1103515245 + 12345 + o.id) & 0x7fffffff;
  if (a < 60) return 10 + (hash % 3) * 3.3;
  return 13 + (hash % 5) * 3.3;
}
function kindCode(o) {
  const n = o.name.toLowerCase();
  if (/mercat central|mercado central/.test(n)) return 3;
  if (['cathedral', 'church', 'chapel', 'basilica', 'monastery', 'convent'].includes(o.kind) || /catedral|església|iglesia|basílica|parròquia|parroquia/.test(n)) return 2;
  if (o.hist || /palau|palacio|llotja|lonja|torre|torres|portal/.test(n)) return 4;
  return 0;
}
for (const o of outer) {
  if (o.hasParts && !(o.h > 0)) continue;
  if (o.hasParts && o.h > 0) { /* el edificio ya tiene altura; descartar sus partes más bajas */ }
  const h = o.h > 0 ? o.h : defaultHeight(o);
  buildings.push([Math.round(Math.min(h, 140) * 10), kindCode(o), ...o.r]);
}
for (const p of parts) {
  if (!(p.h > 0)) continue;
  if (p.parent && !p.parent.hasParts) continue;
  if (p.parent && p.parent.h > 0) continue;
  buildings.push([Math.round(Math.min(p.h, 140) * 10), p.parent ? kindCode(p.parent) : 0, ...p.r]);
}
console.log('Edificios:', buildings.length, '(contornos', outer.length, 'partes', parts.length + ')');

// ---------- Calles ----------
const ROAD = { motorway: 0, trunk: 0, primary: 1, secondary: 2, tertiary: 3, unclassified: 4, residential: 4, living_street: 5, service: 6, pedestrian: 7, footway: 8, path: 8, cycleway: 8, steps: 8, track: 8, motorway_link: 1, trunk_link: 1, primary_link: 1, secondary_link: 2, tertiary_link: 3 };
const names = [], nameIdx = new Map();
const roads = [], plazas = [];
for (const e of els) {
  const t = e.tags || {};
  if (e.type !== 'way' || !t.highway || !e.geometry) continue;
  const c = ROAD[t.highway]; if (c === undefined) continue;
  if (t.tunnel && t.tunnel !== 'no') continue;
  if (num(t.layer) < 0) continue;
  if (t.access === 'private' || t.access === 'no') { if (c < 7) continue; }
  if (t.area === 'yes' && (t.highway === 'pedestrian' || t.highway === 'footway')) { const r = dedupe(ring(e.geometry)); if (r.length >= 6) plazas.push(r); continue; }
  let ow = 0;
  if (t.oneway === 'yes' || t.oneway === 'true' || t.oneway === '1' || t.junction === 'roundabout' || t.junction === 'circular' || t.highway === 'motorway') ow = 1;
  if (t.oneway === '-1' || t.oneway === 'reverse') ow = -1;
  if (t.oneway === 'no') ow = 0;
  if (t.highway === 'service' && (t.service === 'parking_aisle' || t.service === 'driveway')) { /* se dibujan pero sin tráfico */ }
  const lanes = num(t.lanes);
  let w = [16, 14, 12, 10, 8, 6, 5, 7, 2.6][c];
  if (lanes > 0) w = Math.max(w * 0.6, lanes * 3.2 + 1.5);
  if (num(t.width) > 0 && c >= 7) w = Math.min(10, num(t.width));
  if (c === 8 && t.highway === 'cycleway') w = 2.2;
  const nm = t.name || '';
  let ni = -1; if (nm) { if (!nameIdx.has(nm)) { nameIdx.set(nm, names.length); names.push(nm); } ni = nameIdx.get(nm); }
  const traffic = c <= 5 && !(t.highway === 'service') && t.motor_vehicle !== 'no' && t.access !== 'destination' ? 1 : 0;
  roads.push([c, ow, Math.round(w * 10), ni, traffic, ...ring(e.geometry)]);
}
console.log('Calles:', roads.length, 'Plazas:', plazas.length, 'Nombres:', names.length);

// ---------- Zonas verdes, agua, playa ----------
const green = [], water = [], beach = [];
const coast = [];
for (const e of els) {
  const t = e.tags || {};
  const rings = e.type === 'way' && e.geometry ? [ring(e.geometry)] : e.type === 'relation' && e.members ? e.members.filter(m => m.role === 'outer' && m.geometry).map(m => ring(m.geometry)) : [];
  if (t.natural === 'coastline') { coast.push(ring(e.geometry)); continue; }
  let tgt = null;
  if (t.leisure && /park|garden|playground|nature_reserve/.test(t.leisure)) tgt = green;
  else if (t.leisure === 'pitch') tgt = green;
  else if (t.landuse && /grass|recreation_ground|village_green|meadow|forest/.test(t.landuse)) tgt = green;
  else if (t.natural && /scrub|wood|grassland/.test(t.natural)) tgt = green;
  else if (t.natural === 'water' || t.water) tgt = water;
  else if (t.natural === 'beach' || t.natural === 'sand') tgt = beach;
  if (!tgt) continue;
  for (let r of rings) { r = dedupe(r); if (r.length < 6) continue; const a = area2(r) / 100; if (Math.abs(a) < 20) continue; tgt.push(r); }
}
// Árboles
const trees = [];
for (const e of els) {
  if (e.type !== 'node' || !e.tags || e.tags.natural !== 'tree') continue;
  const g = ((e.tags.genus || '') + ' ' + (e.tags.species || '') + ' ' + (e.tags.taxon || '')).toLowerCase();
  const kind = /phoenix|washingtonia|palm|palmera|chamaerops|trachycarpus|syagrus/.test(g) ? 1 : /citrus|naranj|taronj/.test(g) ? 2 : 0;
  trees.push(kind, ...proj(e.lat, e.lon));
}
console.log('Verde:', green.length, 'Agua:', water.length, 'Playa:', beach.length, 'Árboles:', trees.length / 3, 'Costa:', coast.length);

const data = { origin: [ORIGIN.lat, ORIGIN.lon], mlat: MLAT, mlon: MLON, bbox: [proj(BBOX.n, BBOX.w), proj(BBOX.s, BBOX.e)].flat(),
  b: buildings, r: roads, n: names, p: plazas, g: green, w: water, s: beach, t: trees, c: coast };
const outFile = path.join(__dirname, '..', 'data', 'valencia.js');
fs.mkdirSync(path.dirname(outFile), { recursive: true });
fs.writeFileSync(outFile, '// Datos © colaboradores de OpenStreetMap (ODbL) — generado por tools/fetch_osm.js\nwindow.VLC_DATA=' + JSON.stringify(data) + ';\n');
console.log('Escrito', outFile, (fs.statSync(outFile).size / 1e6).toFixed(1), 'MB');
