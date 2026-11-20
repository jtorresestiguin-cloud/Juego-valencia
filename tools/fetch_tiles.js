// Descarga la zona por trozos pequeños (para servidores Overpass con límite de tiempo) y los une.
// Uso: OVERPASS=https://maps.mail.ru/osm/tools/overpass/api/interpreter node tools/fetch_tiles.js salida.json
'use strict';
const fs = require('fs'), path = require('path'), { execFile } = require('child_process');
const URL = process.env.OVERPASS || 'https://overpass-api.de/api/interpreter';
const BBOX = { s: 39.4505, w: -0.3925, n: 39.4860, e: -0.3175 }, STEP = 0.0065;
const out = process.argv[2] || 'valencia_raw.json', cache = path.join(path.dirname(out), 'tiles'); fs.mkdirSync(cache, { recursive: true });
const tiles = [];
for (let la = BBOX.s; la < BBOX.n - 1e-9; la += STEP) for (let lo = BBOX.w; lo < BBOX.e - 1e-9; lo += STEP) tiles.push([la, lo, Math.min(la + STEP, BBOX.n), Math.min(lo + STEP, BBOX.e)]);
const q = (b) => { const bb = b.map(v => v.toFixed(5)).join(','); return `[out:json][timeout:55];(
way["building"](${bb});way["building:part"](${bb});relation["building"]["type"="multipolygon"](${bb});way["highway"](${bb});
way["leisure"~"^(park|garden|playground|pitch|nature_reserve)$"](${bb});relation["leisure"~"^(park|garden)$"](${bb});
way["landuse"~"^(grass|recreation_ground|village_green|meadow|forest)$"](${bb});way["natural"~"^(beach|water|sand|scrub|wood|grassland|coastline)$"](${bb});
relation["natural"="water"](${bb});way["water"](${bb});node["natural"="tree"](${bb}););out body geom qt;`; };
function get(i) {
  return new Promise((res) => {
    const f = path.join(cache, i + '.json');
    if (fs.existsSync(f)) return res(true);
    execFile('curl', ['-sS', '-m', '90', '-o', f + '.tmp', '-w', '%{http_code}', '-G', '--data-urlencode', 'data=' + q(tiles[i]), URL], { maxBuffer: 1e7 }, (err, so) => {
      if (!err && so.trim() === '200') { try { JSON.parse(fs.readFileSync(f + '.tmp')); fs.renameSync(f + '.tmp', f); return res(true); } catch (e) { } }
      res(false);
    });
  });
}
(async () => {
  console.log('Trozos:', tiles.length);
  let pending = tiles.map((_, i) => i), round = 0;
  while (pending.length && round < 40) {
    round++; const failed = [];
    const work = pending.slice(); const run = async () => { while (work.length) { const i = work.shift(); if (!(await get(i))) failed.push(i); } };
    await Promise.all([run(), run(), run()]);
    console.log('Ronda', round, 'ok', tiles.length - failed.length, 'fallan', failed.length);
    pending = failed;
  }
  if (pending.length) { console.log('No se pudieron bajar', pending.length, 'trozos'); process.exit(1); }
  const seen = new Set(), els = [];
  for (let i = 0; i < tiles.length; i++) for (const e of JSON.parse(fs.readFileSync(path.join(cache, i + '.json'))).elements) { const k = e.type + e.id; if (!seen.has(k)) { seen.add(k); els.push(e); } }
  fs.writeFileSync(out, JSON.stringify({ elements: els }));
  console.log('Elementos únicos:', els.length);
})();
