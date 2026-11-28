'use strict';
// ---------- Aspecto realista (portado del modo «Realista» del Gemelo Digital VLC) ----------
// · Ortofoto PNOA del IGN (máxima actualidad) proyectada desde arriba sobre el suelo y los tejados.
// · Fachadas con ventanas por planta, bajos comerciales, cornisas y luces de noche.
// · Sol en su posición real en València según la hora y el día.

const PNOA_URL = (z, x, y) => `https://www.ign.es/wmts/pnoa-ma?layer=OI.OrthoimageCoverage&style=default&tilematrixset=GoogleMapsCompatible&Service=WMTS&Request=GetTile&Version=1.0.0&Format=image/jpeg&TileMatrix=${z}&TileCol=${x}&TileRow=${y}`;
function lngLatToTile(lon, lat, z) { const n = 2 ** z, r = lat * Math.PI / 180; return [(lon + 180) / 360 * n, (1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * n]; }
function tileToLngLat(x, y, z) { const n = 2 ** z; return [x / n * 360 - 180, Math.atan(Math.sinh(Math.PI * (1 - 2 * y / n))) * 180 / Math.PI]; }
function toLonLat(x, z) { return [D.origin[1] + x / D.mlon, D.origin[0] - z / D.mlat]; }

const _tileCache = new Map();
function loadTile(url) {
  let p = _tileCache.get(url);
  if (!p) {
    p = new Promise((res) => { const img = new Image(); img.crossOrigin = 'anonymous'; img.onload = () => res(img); img.onerror = () => res(null); img.src = url; });
    _tileCache.set(url, p); if (_tileCache.size > 1200) _tileCache.delete(_tileCache.keys().next().value);
  }
  return p;
}
class OrthoMosaic {
  constructor(zoom, across) {
    this.zoom = zoom; this.across = across; this.key = ''; this.gen = 0; this.ok = 0; this.fail = 0;
    const c = document.createElement('canvas'); c.width = c.height = across * 256;
    this.ctx = c.getContext('2d'); this.ctx.fillStyle = '#7d8277'; this.ctx.fillRect(0, 0, c.width, c.height);
    this.texture = new THREE.CanvasTexture(c); this.texture.colorSpace = THREE.SRGBColorSpace; this.texture.anisotropy = 8;
    this.texture.minFilter = THREE.LinearMipmapLinearFilter;
    this.bounds = new THREE.Vector4(0, 0, 0, 0);
  }
  center(x, z) {
    const [lon, lat] = toLonLat(x, z), [fx, fy] = lngLatToTile(lon, lat, this.zoom), half = this.across / 2;
    const x0 = Math.round(fx - half), y0 = Math.round(fy - half), key = x0 + '/' + y0;
    if (key === this.key) return; this.key = key; const gen = ++this.gen;
    const nw = tileToLngLat(x0, y0, this.zoom), se = tileToLngLat(x0 + this.across, y0 + this.across, this.zoom);
    const a = ll(nw[1], nw[0]), b = ll(se[1], se[0]); this.bounds.set(a.x, a.z, b.x, b.z);
    // conservar lo ya dibujado desplazándolo (evita parpadeos al recentrar)
    const ctx = this.ctx, old = this.prev; this.prev = { x0, y0 };
    if (old) { const tmp = document.createElement('canvas'); tmp.width = tmp.height = ctx.canvas.width; tmp.getContext('2d').drawImage(ctx.canvas, 0, 0); ctx.fillStyle = '#7d8277'; ctx.fillRect(0, 0, tmp.width, tmp.height); ctx.drawImage(tmp, (old.x0 - x0) * 256, (old.y0 - y0) * 256); }
    this.texture.needsUpdate = true;
    const order = []; for (let j = 0; j < this.across; j++) for (let i = 0; i < this.across; i++) order.push([i, j]);
    order.sort((p, q) => Math.hypot(p[0] - half, p[1] - half) - Math.hypot(q[0] - half, q[1] - half));
    let pending = order.length;
    for (const [i, j] of order) loadTile(PNOA_URL(this.zoom, x0 + i, y0 + j)).then((img) => {
      if (gen !== this.gen) return;
      if (img) { ctx.drawImage(img, i * 256, j * 256); this.ok++; } else this.fail++;
      pending--; if (pending % 6 === 0) this.texture.needsUpdate = true;
    });
  }
}

// Inyecta en un MeshStandardMaterial la ortofoto proyectada desde arriba (varios niveles de detalle)
function orthoProjected(mat, mosaics, enabled, amount = 1, far = false) {
  mat.onBeforeCompile = (shader) => {
    mosaics.forEach((m, i) => { shader.uniforms['uOrtho' + i] = { value: m.texture }; shader.uniforms['uBounds' + i] = { value: m.bounds }; });
    shader.uniforms.uOrthoOn = enabled; shader.uniforms.uOrthoAmt = { value: amount };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vOrthoXZ;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvOrthoXZ = (modelMatrix * vec4(transformed, 1.0)).xz;');
    const decl = mosaics.map((_, i) => `uniform sampler2D uOrtho${i};\nuniform vec4 uBounds${i};`).join('\n');
    const sample = mosaics.map((_, i) => `
      { vec2 uv = (vOrthoXZ - uBounds${i}.xy) / (uBounds${i}.zw - uBounds${i}.xy);
        vec2 edge = min(uv, 1.0 - uv); float w = smoothstep(0.0, 0.03, min(edge.x, edge.y));
        ortho = mix(ortho, texture2D(uOrtho${i}, vec2(uv.x, 1.0 - uv.y)).rgb, w); }`).join('');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec2 vOrthoXZ;\nuniform float uOrthoOn;\nuniform float uOrthoAmt;\n${decl}`)
      .replace('#include <map_fragment>', `#include <map_fragment>\nvec3 ortho = vec3(0.42, 0.43, 0.40);${sample}\ndiffuseColor.rgb = mix(diffuseColor.rgb, ortho, uOrthoOn * uOrthoAmt${far ? ' * mix(0.22, 1.0, smoothstep(60.0, 300.0, distance(vOrthoXZ, cameraPosition.xz)))' : ''});`);
  };
  mat.customProgramCacheKey = () => 'ortho-' + mosaics.length + '-' + (amount < 0.99 ? 'mix' : 'full') + (far ? '-far' : '');
}

// Fachadas: ventanas por planta, bajos comerciales, cornisas y luces de noche.
// Atributo "facade" = (metros a lo largo del muro, metros de altura); y < -50 => fachada lisa (monumentos)
function facadeMaterial(night) {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0 });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uNight = night;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 facade;\nattribute float fheight;\nvarying vec2 vFacade;\nvarying float vH;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFacade = facade; vH = fheight;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec2 vFacade;
varying float vH;
uniform float uNight;
float hash12(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float box(vec2 c, vec2 lo, vec2 hi, vec2 aa) { vec2 a = smoothstep(lo - aa, lo + aa, c) * (1.0 - smoothstep(hi - aa, hi + aa, c)); return a.x * a.y; }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
  float plain = step(vFacade.y, -50.0);
  float floorH = 3.15; float bayW = 3.3;
  vec2 g = vec2(vFacade.x / bayW, vFacade.y / floorH);
  vec2 cell = fract(g);
  vec2 aa = max(fwidth(g), vec2(1e-4)) * 0.8;
  float row = floor(g.y); float bay = floor(g.x);
  float upper = step(0.5, row);
  float lod = (1.0 - smoothstep(0.10, 0.32, max(aa.x, aa.y))) * (1.0 - plain);
  float win = box(cell, vec2(0.24, 0.30), vec2(0.76, 0.86), aa) * upper * lod;
  float shop = box(cell, vec2(0.10, 0.06), vec2(0.92, 0.80), aa) * (1.0 - upper) * lod;
  float balcony = box(cell, vec2(0.16, 0.22), vec2(0.84, 0.30), aa) * upper * lod * step(0.45, hash12(vec2(bay * 0.31, row * 0.7)));
  diffuseColor.rgb *= mix(0.86, 1.0, max(lod, plain));
  float rnd = hash12(vec2(bay, row));
  diffuseColor.rgb *= 0.92 + 0.16 * hash12(vec2(bay * 0.13, 7.0));
  diffuseColor.rgb *= 1.0 - 0.10 * box(cell, vec2(-0.1, 0.94), vec2(1.1, 1.1), aa) * (1.0 - plain);
  vec3 glass = ${STYLE === 'toon' ? 'mix(vec3(0.38, 0.66, 0.92), vec3(0.62, 0.84, 1.0), step(0.55, cell.x - cell.y * 0.35 + 0.1))' : 'mix(vec3(0.08, 0.11, 0.15), vec3(0.22, 0.27, 0.32), rnd * 0.5)'};
  // persianas valencianas (verdes o marrones) medio bajadas en algunas ventanas
  float blindH = step(0.55, hash12(vec2(bay * 1.7, row * 2.3))) * hash12(vec2(bay, row * 3.1));
  float blind = win * step(0.86 - blindH * 0.56, cell.y);
  vec3 blindCol = mix(vec3(0.24, 0.36, 0.25), vec3(0.42, 0.30, 0.20), step(0.5, hash12(vec2(bay * 0.7, 3.0))));
  // relieve: zócalo, cornisa, impostas entre plantas, alféizares y marcos
  float yb = vFacade.y;
  diffuseColor.rgb *= mix(1.0, 0.72, (1.0 - step(0.6, yb)) * (1.0 - plain));                       // zócalo
  float corn = smoothstep(vH - 0.75, vH - 0.7, yb) * (1.0 - plain);
  float cornSh = (smoothstep(vH - 1.05, vH - 1.0, yb) - corn) * (1.0 - plain);
  diffuseColor.rgb *= 1.0 + 0.18 * corn - 0.35 * max(cornSh, 0.0);
  float ledge = box(cell, vec2(-0.1, 0.955), vec2(1.1, 0.985), aa) * upper * lod, ledgeSh = box(cell, vec2(-0.1, 0.925), vec2(1.1, 0.955), aa) * upper * lod;
  diffuseColor.rgb *= 1.0 + 0.12 * ledge - 0.22 * ledgeSh;
  float frame = (box(cell, vec2(0.21, 0.27), vec2(0.79, 0.89), aa) - box(cell, vec2(0.24, 0.30), vec2(0.76, 0.86), aa)) * upper * lod;
  float sill = box(cell, vec2(0.19, 0.24), vec2(0.81, 0.29), aa) * upper * lod;
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.93, 0.91, 0.86), max(frame * 0.85, sill));
  // hueco de la ventana: sombra del dintel y de la jamba
  float recess = smoothstep(0.86, 0.70, cell.y) * 0.45 + 0.55; recess *= mix(0.7, 1.0, smoothstep(0.24, 0.34, cell.x));
  glass *= recess;
  // rótulos de los bajos comerciales
  float hasSign = step(0.6, hash12(vec2(bay * 0.71, 11.0)));
  float signB = box(cell, vec2(0.06, 0.82), vec2(0.94, 0.95), aa) * (1.0 - upper) * lod * hasSign;
  vec3 signCol = 0.5 + 0.5 * cos(6.2832 * (hash12(vec2(bay, 5.0)) + vec3(0.0, 0.33, 0.67)));
  diffuseColor.rgb = mix(diffuseColor.rgb, signCol * 0.55 + 0.1, signB);
  diffuseColor.rgb = mix(diffuseColor.rgb, glass, win * 0.9);
  diffuseColor.rgb = mix(diffuseColor.rgb, blindCol, blind * 0.85);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.10, 0.10, 0.10), balcony * 0.8);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.12, 0.12, 0.12), shop * 0.75);
  float vWin = win * (1.0 - blind);
  float vLit = (step(0.72, rnd) * (vWin + shop * 0.8) + (1.0 - lod) * 0.10 * (1.0 - plain));
  float vSign = signB;`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
  roughnessFactor = mix(roughnessFactor, 0.15, vWin);`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
  totalEmissiveRadiance += signCol * vSign * uNight * 1.6;
  totalEmissiveRadiance += mix(vec3(1.0, 0.74, 0.42), vec3(0.85, 0.9, 1.0), step(0.86, rnd)) * vLit * uNight * (0.55 + 0.5 * hash12(vec2(row, bay * 1.3)));`);
  };
  mat.customProgramCacheKey = () => 'facade';
  return mat;
}

// Posición del sol (algoritmo simplificado de la NOAA). Grados.
function sunPosition(date, lat, lng) {
  const rad = Math.PI / 180, jd = date.getTime() / 86400000 + 2440587.5, n = jd - 2451545.0;
  const L = (280.46 + 0.9856474 * n) % 360, g = ((357.528 + 0.9856003 * n) % 360) * rad;
  const lambda = (L + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * rad, eps = (23.439 - 0.0000004 * n) * rad;
  const ra = Math.atan2(Math.cos(eps) * Math.sin(lambda), Math.cos(lambda)), dec = Math.asin(Math.sin(eps) * Math.sin(lambda));
  const gmst = (18.697374558 + 24.06570982441908 * n) % 24, ha = (gmst * 15 + lng) * rad - ra, phi = lat * rad;
  const alt = Math.asin(Math.sin(phi) * Math.sin(dec) + Math.cos(phi) * Math.cos(dec) * Math.cos(ha));
  const az = Math.atan2(-Math.sin(ha), Math.tan(dec) * Math.cos(phi) - Math.sin(phi) * Math.cos(ha));
  return { altitude: alt / rad, azimuth: ((az / rad) + 360) % 360 };
}
function madridOffsetMs(at) {
  try {
    const parts = new Intl.DateTimeFormat('en-US', { timeZone: 'Europe/Madrid', hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' }).formatToParts(at);
    const get = (t) => Number(parts.find((p) => p.type === t).value);
    return Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'), get('second')) - Math.floor(at.getTime() / 1000) * 1000;
  } catch (e) { return 3600000; }
}
function madridLocalToDate(day, hour) {
  const off = madridOffsetMs(day), local = new Date(day.getTime() + off);
  return new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate()) + hour * 3600000 - off);
}
function madridHourNow() { const now = new Date(), l = new Date(now.getTime() + madridOffsetMs(now)); return l.getUTCHours() + l.getUTCMinutes() / 60; }

// Cielo: degradado con brillo alrededor del sol
function makeSky() {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { uTop: { value: new THREE.Color('#5b8fd6') }, uHorizon: { value: new THREE.Color('#cfdbe6') }, uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color('#fff2d0') }, uSunVis: { value: 1 } },
    vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); vec4 p = modelViewMatrix * vec4(position,1.0); gl_Position = projectionMatrix * p; gl_Position.z = gl_Position.w; }',
    fragmentShader: `uniform vec3 uTop, uHorizon, uSunCol, uSunDir; uniform float uSunVis; varying vec3 vDir;
      void main(){ float h = max(vDir.y, 0.0); vec3 c = mix(uHorizon, uTop, pow(h, 0.55));
        if (vDir.y < 0.0) c = uHorizon * 0.92;
        float s = max(dot(normalize(vDir), normalize(uSunDir)), 0.0);
        c += uSunCol * (pow(s, 600.0) * 4.0 + pow(s, 12.0) * 0.35) * uSunVis;
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const m = new THREE.Mesh(new THREE.SphereGeometry(5000, 32, 16), mat); m.frustumCulled = false; m.renderOrder = -1;
  return m;
}
