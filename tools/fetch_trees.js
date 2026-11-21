// Descarga el inventario municipal de arbolado (Geoportal del Ajuntament de València) para la zona
// del juego y genera data/arbolado.js. Mismo criterio que el modo realista del Gemelo Digital VLC.
'use strict';
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const BBOX = { s: 39.4505, w: -0.3925, n: 39.4860, e: -0.3175 };
const ORIGIN = { lat: 39.4744, lon: -0.3758 };
const MLAT = 111132.954 - 559.822 * Math.cos(2 * ORIGIN.lat * Math.PI / 180);
const MLON = 111412.84 * Math.cos(ORIGIN.lat * Math.PI / 180);
const URL = 'https://geoportal.valencia.es/server/rest/services/OPENDATA/MedioAmbiente/MapServer/151/query';
const PALMS = /phoenix|washingtonia|chamaerops|trachycarpus|syagrus|butia|livistona|palm/i;
const CONIFERS = /pinus|cupressus|cedrus|araucaria|abies|juniperus|taxus|thuja|conif/i;
const CITRUS = /citrus|naranj|taronj/i;
function classMid(v, fb) {
  const m = String(v ?? '').match(/(\d+(?:[.,]\d+)?)\s*\/\s*(\d+(?:[.,]\d+)?)/);
  if (m) return (parseFloat(m[1].replace(',', '.')) + parseFloat(m[2].replace(',', '.'))) / 2;
  const o = String(v ?? '').match(/(\d+(?:[.,]\d+)?)/); return o ? parseFloat(o[1].replace(',', '.')) : fb;
}
const out = [];
for (let off = 0; off < 200000; off += 2000) {
  const q = new URLSearchParams({ where: '1=1', outFields: 'altura,copa,grupo,nom_botanico', outSR: '4326', f: 'geojson',
    geometry: `${BBOX.w},${BBOX.s},${BBOX.e},${BBOX.n}`, geometryType: 'esriGeometryEnvelope', inSR: '4326',
    spatialRel: 'esriSpatialRelIntersects', resultOffset: String(off), resultRecordCount: '2000', orderByFields: 'OBJECTID' });
  let j;
  for (let t = 0; t < 5; t++) { try { j = JSON.parse(execFileSync('curl', ['-sS', '-m', '120', URL + '?' + q], { maxBuffer: 1e9 }).toString()); break; } catch (e) { if (t === 4) throw e; } }
  const fs_ = j.features || [];
  for (const f of fs_) {
    if (!f.geometry) continue; const p = f.properties || {}, [lon, lat] = f.geometry.coordinates;
    const name = `${p.nom_botanico ?? ''} ${p.grupo ?? ''}`;
    const kind = PALMS.test(name) || /palmera/i.test(String(p.grupo)) ? 2 : CONIFERS.test(name) ? 1 : CITRUS.test(name) ? 3 : 0;
    const h = Math.min(30, Math.max(3, classMid(p.altura, kind === 2 ? 9 : 7)));
    const c = Math.min(16, Math.max(1.6, classMid(p.copa, kind === 2 ? 4 : 4.5)));
    out.push(kind, Math.round(h * 10), Math.round(c * 10), Math.round((lon - ORIGIN.lon) * MLON * 10), Math.round(-(lat - ORIGIN.lat) * MLAT * 10));
  }
  process.stdout.write(`\r${out.length / 5} árboles`);
  if (!(j.exceededTransferLimit || (j.properties && j.properties.exceededTransferLimit)) || !fs_.length) break;
}
const file = path.join(__dirname, '..', 'data', 'arbolado.js');
fs.writeFileSync(file, '// Inventario municipal de arbolado © Ajuntament de València (Geoportal, datos abiertos)\n// [tipo(0 frondosa,1 conífera,2 palmera,3 cítrico), altura dm, copa dm, x dm, z dm]...\nwindow.VLC_TREES=' + JSON.stringify(out) + ';\n');
console.log('\nEscrito', file, (fs.statSync(file).size / 1e6).toFixed(1), 'MB');
