'use strict';
// ---------- Motor gráfico "estilo GTA": texturas PBR, cielo físico, reflejos y postproceso ----------
const GFX = { quality: 'alta', tex: {}, mats: {} };

// ===== Texturas procedurales (albedo + normal + rugosidad) =====
function _noiseGen(seed) {
  const R = mulberry32(seed), N = 256, p = new Float32Array(N * N);
  for (let i = 0; i < p.length; i++) p[i] = R();
  const smp = (x, y) => { const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, a = (xi & 255) + (yi & 255) * N, b = ((xi + 1) & 255) + (yi & 255) * N, c = (xi & 255) + ((yi + 1) & 255) * N, d = ((xi + 1) & 255) + ((yi + 1) & 255) * N; const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy); return lerp(lerp(p[a], p[b], sx), lerp(p[c], p[d], sx), sy); };
  return (x, y, oct = 4) => { let v = 0, amp = 0.5, f = 1; for (let o = 0; o < oct; o++) { v += smp(x * f, y * f) * amp; amp *= 0.5; f *= 2; } return v; };
}
// Crea albedo/normal/rugosidad a partir de una función por píxel que devuelve [r,g,b,altura,rugosidad]
function makePBR(size, fn, normalStrength = 2) {
  const alb = document.createElement('canvas'); alb.width = alb.height = size;
  const actx = alb.getContext('2d'), aimg = actx.createImageData(size, size);
  const H = new Float32Array(size * size), Rg = new Float32Array(size * size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const [r, g, b, h, ro] = fn(x / size, y / size, x, y), i = y * size + x;
    aimg.data[i * 4] = r; aimg.data[i * 4 + 1] = g; aimg.data[i * 4 + 2] = b; aimg.data[i * 4 + 3] = 255; H[i] = h; Rg[i] = ro;
  }
  actx.putImageData(aimg, 0, 0);
  const nrm = document.createElement('canvas'); nrm.width = nrm.height = size; const nctx = nrm.getContext('2d'), nimg = nctx.createImageData(size, size);
  const rgh = document.createElement('canvas'); rgh.width = rgh.height = size; const rctx = rgh.getContext('2d'), rimg = rctx.createImageData(size, size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = y * size + x, l = H[y * size + (x - 1 + size) % size], r = H[y * size + (x + 1) % size], u = H[((y - 1 + size) % size) * size + x], d = H[((y + 1) % size) * size + x];
    let nx = (l - r) * normalStrength, ny = (u - d) * normalStrength, nz = 1; const len = Math.hypot(nx, ny, nz); nx /= len; ny /= len; nz /= len;
    nimg.data[i * 4] = (nx * 0.5 + 0.5) * 255; nimg.data[i * 4 + 1] = (ny * 0.5 + 0.5) * 255; nimg.data[i * 4 + 2] = (nz * 0.5 + 0.5) * 255; nimg.data[i * 4 + 3] = 255;
    const rv = clamp(Rg[i], 0, 1) * 255; rimg.data[i * 4] = rimg.data[i * 4 + 1] = rimg.data[i * 4 + 2] = rv; rimg.data[i * 4 + 3] = 255;
  }
  nctx.putImageData(nimg, 0, 0); rctx.putImageData(rimg, 0, 0);
  const T = (c, srgb) => { const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
  return { map: T(alb, true), normalMap: T(nrm), roughnessMap: T(rgh) };
}
function initTextures() {
  const n1 = _noiseGen(11), n2 = _noiseGen(29), n3 = _noiseGen(57);
  // Asfalto con áridos, manchas de aceite, parches y grietas (escala: 8 m por repetición)
  GFX.tex.asphalt = makePBR(512, (u, v) => {
    const g = n1(u * 180, v * 180, 2), m = n1(u * 6, v * 6, 4), patch = smoothstep(0.62, 0.66, n2(u * 3, v * 3, 3));
    const crack = Math.pow(1 - Math.min(1, Math.abs(n3(u * 10, v * 10, 3) - 0.5) * 40), 6) * smoothstep(0.5, 0.6, n2(u * 4 + 3, v * 4, 2));
    let c = 52 + g * 34 + (m - 0.5) * 24 - patch * 8 - crack * 22; const oil = smoothstep(0.7, 0.8, n3(u * 5 + 9, v * 5 + 1, 3)) * 10; c -= oil;
    return [c, c + 1, c + 4, g * 0.6 - crack * 0.8 + patch * 0.1, 0.82 + g * 0.12 - oil * 0.02];
  }, 3);
  // Acera: baldosa hidráulica de 4 pastillas (típica de València), 40 cm
  GFX.tex.paving = makePBR(512, (u, v) => {
    const t = 5, fu = (u * t) % 1, fv = (v * t) % 1, ti = Math.floor(u * t), tj = Math.floor(v * t);
    const grout = (fu < 0.03 || fv < 0.03) ? 1 : 0;
    const q = (Math.abs(fu - 0.5) < 0.02 || Math.abs(fv - 0.5) < 0.02) ? 0.5 : 0; // ranuras de las pastillas
    const tone = (mulberry32(ti * 131 + tj * 7)() - 0.5) * 14, g = n1(u * 90, v * 90, 2), dirt = n2(u * 4, v * 4, 3);
    let c = 150 + tone + g * 16 - dirt * 30 - grout * 55 - q * 28;
    return [c + 4, c, c - 8, 1 - grout * 0.9 - q * 0.4 + g * 0.08, 0.75 + grout * 0.2];
  }, 4);
  // Losas de piedra para plazas (60x40 cm, a matajunta)
  GFX.tex.plaza = makePBR(512, (u, v) => {
    const rows = 6, rv = v * rows, row = Math.floor(rv), cols = 4, cu = u * cols + (row % 2) * 0.5, col = Math.floor(cu);
    const fu = cu % 1, fv = rv % 1, grout = (fu < 0.015 || fv < 0.02) ? 1 : 0, tone = (mulberry32(row * 97 + col * 13)() - 0.5) * 22, g = n1(u * 120, v * 120, 3);
    let c = 168 + tone + g * 18 - grout * 60 - n2(u * 3, v * 3, 3) * 25;
    return [c + 6, c + 2, c - 8, 1 - grout + g * 0.15, 0.68 + g * 0.15];
  }, 3);
  GFX.tex.grass = makePBR(512, (u, v) => {
    const g = n1(u * 200, v * 200, 2), m = n2(u * 8, v * 8, 4), dry = smoothstep(0.55, 0.75, n3(u * 5, v * 5, 3));
    return [lerp(62, 140, dry) + g * 30 - m * 20, lerp(110, 132, dry) + g * 40 - m * 20, lerp(40, 70, dry) + g * 10, g, 0.95];
  }, 3);
  GFX.tex.sand = makePBR(512, (u, v) => { const g = n1(u * 220, v * 220, 2), r = n2(u * 18, v * 18, 3); const c = 205 + g * 22 + (r - 0.5) * 18; return [c + 18, c + 4, c - 30, g * 0.4 + r * 0.6, 0.95]; }, 2);
  GFX.tex.water = makePBR(256, (u, v) => { const h = n1(u * 8, v * 8, 4) + n2(u * 24, v * 24, 3) * 0.4; return [40, 90, 120, h, 0.05]; }, 6);
  GFX.tex.water.normalMap.repeat.set(1, 1);
}

// ===== Materiales del suelo (textura cerca, ortofoto lejos) =====
function groundMaterial(name, opts = {}) {
  const t = GFX.tex[name];
  const o2 = Object.assign({}, opts); delete o2.scale; delete o2.orthoAmt;
  const m = new THREE.MeshStandardMaterial(Object.assign({ map: t.map, normalMap: t.normalMap, roughnessMap: t.roughnessMap, roughness: 1, metalness: 0, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }, o2));
  m.normalScale.set(0.5, 0.5); m.envMapIntensity = 0.3;
  orthoProjected(m, REAL.mosaics, REAL.orthoOn, opts.orthoAmt || 1, true);
  const prev = m.onBeforeCompile, scale = { value: opts.scale || 8 };
  m.onBeforeCompile = (sh) => {
    prev(sh); sh.uniforms.uTexScale = scale;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTexScale;')
      .replace('#include <uv_vertex>', `#include <uv_vertex>
        vec2 wuv = (modelMatrix * vec4(position, 1.0)).xz / uTexScale;
        #ifdef USE_MAP
          vMapUv = wuv;
        #endif
        #ifdef USE_NORMALMAP
          vNormalMapUv = wuv;
        #endif
        #ifdef USE_ROUGHNESSMAP
          vRoughnessMapUv = wuv;
        #endif`);
  };
  const key = m.customProgramCacheKey(); m.customProgramCacheKey = () => key + '-ground';
  return m;
}

// ===== Cielo físico + mapa de entorno (reflejos) =====
function initSky(scene, renderer) {
  const sky = new THREE.Sky(); sky.scale.setScalar(20000);
  const u = sky.material.uniforms; u.turbidity.value = 4.5; u.rayleigh.value = 1.6; u.mieCoefficient.value = 0.004; u.mieDirectionalG.value = 0.82;
  scene.add(sky); GFX.sky = sky;
  GFX.pmrem = new THREE.PMREMGenerator(renderer);
  GFX.envScene = new THREE.Scene(); GFX.envSky = new THREE.Sky(); GFX.envSky.scale.setScalar(1000); GFX.envScene.add(GFX.envSky);
  // suelo de la escena de entorno (para que los reflejos no sean solo cielo)
  const g = new THREE.Mesh(new THREE.CircleGeometry(900, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x6b6862 })); g.position.y = -2; GFX.envScene.add(g); GFX.envGround = g;
  GFX.envT = 0;
}
function updateSkyEnv(scene, sunDir, night, force) {
  const u = GFX.sky.material.uniforms; u.sunPosition.value.copy(sunDir);
  const e = GFX.envSky.material.uniforms; for (const k of ['turbidity', 'rayleigh', 'mieCoefficient', 'mieDirectionalG']) e[k].value = u[k].value; e.sunPosition.value.copy(sunDir);
  GFX.envGround.material.color.setRGB(0.42 * (1 - night) + 0.03, 0.41 * (1 - night) + 0.03, 0.39 * (1 - night) + 0.05);
  const now = performance.now();
  if (force || now - GFX.envT > 4000) {
    GFX.envT = now;
    if (GFX.envRT) GFX.envRT.dispose();
    GFX.envRT = GFX.pmrem.fromScene(GFX.envScene, 0.02);
    scene.environment = GFX.envRT.texture;
  }
  scene.environmentIntensity = 0.15 + 0.45 * (1 - night);
}

// ===== Postproceso =====
const GradeShader = {
  uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uVignette: { value: 0.32 }, uSat: { value: 1.12 }, uWarm: { value: 0.04 }, uGrain: { value: 0.035 }, uContrast: { value: 1.06 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float uTime, uVignette, uSat, uWarm, uGrain, uContrast; varying vec2 vUv;
    float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    void main(){
      vec4 c = texture2D(tDiffuse, vUv); vec3 col = c.rgb;
      float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(l), col, uSat);                        // saturación
      col *= vec3(1.0 + uWarm, 1.0, 1.0 - uWarm);           // tono cálido mediterráneo
      col = (col - 0.18) * uContrast + 0.18;                // contraste alrededor del gris medio
      col = max(col, 0.0);
      float d = distance(vUv, vec2(0.5)); col *= 1.0 - uVignette * smoothstep(0.35, 0.85, d);
      col += (h(vUv * 1000.0 + uTime) - 0.5) * uGrain * (0.4 + l);
      gl_FragColor = vec4(col, c.a);
    }`,
};
function initPost(renderer, scene, camera) {
  const w = window.innerWidth, h = window.innerHeight;
  const comp = new THREE.EffectComposer(renderer);
  comp.addPass(new THREE.RenderPass(scene, camera));
  const ao = new THREE.GTAOPass(scene, camera, w, h);
  ao.updateGtaoMaterial({ radius: 2.5, distanceExponent: 1.5, thickness: 2.5, scale: 1.4, samples: 12 });
  ao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 12 });
  ao.blendIntensity = 0.85;
  comp.addPass(ao);
  const bloom = new THREE.UnrealBloomPass(new THREE.Vector2(w, h), 0.35, 0.55, 0.88);
  comp.addPass(bloom);
  const grade = new THREE.ShaderPass(GradeShader); comp.addPass(grade);
  comp.addPass(new THREE.OutputPass());
  const smaa = new THREE.SMAAPass(w * renderer.getPixelRatio(), h * renderer.getPixelRatio()); comp.addPass(smaa);
  GFX.post = { comp, ao, bloom, grade, smaa };
  setQuality(GFX.quality, renderer);
}
function setQuality(q, renderer) {
  GFX.quality = q;
  if (TOON.on) { renderer.setPixelRatio(Math.min(window.devicePixelRatio, q === 'alta' ? 1.5 : q === 'media' ? 1.15 : 1)); renderer.shadowMap.enabled = q !== 'baja'; resizeToon(renderer); return; }
  const p = GFX.post; if (!p) return;
  p.ao.enabled = q === 'alta'; p.bloom.enabled = q !== 'baja'; p.smaa.enabled = q !== 'baja'; p.grade.enabled = q !== 'baja';
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, q === 'alta' ? 1.5 : q === 'media' ? 1.25 : 1));
  renderer.shadowMap.enabled = q !== 'baja';
  onPostResize(renderer);
}
function onPostResize(renderer) {
  if (TOON.on) { resizeToon(renderer); return; }
  const p = GFX.post; if (!p) return; const w = window.innerWidth, h = window.innerHeight;
  p.comp.setPixelRatio(renderer.getPixelRatio()); p.comp.setSize(w, h);
}
function renderFrame(renderer, scene, camera, t) {
  if (TOON.on) { if (TOON.post && GFX.quality !== 'baja') renderToon(renderer, scene, camera); else renderer.render(scene, camera); return; }
  if (GFX.post && GFX.quality !== 'baja') { GFX.post.grade.uniforms.uTime.value = t % 100; GFX.post.comp.render(); }
  else renderer.render(scene, camera);
}

// ===== Follaje con tarjetas de hojas (alpha test), como en los juegos de mundo abierto =====
function leafTexture(kind) {
  const R = mulberry32(kind === 'palm' ? 5 : kind === 'conifer' ? 9 : 3);
  return canvasTex(256, 256, (ctx) => {
    ctx.clearRect(0, 0, 256, 256);
    if (kind === 'palm') { // hoja pinnada: nervio central y foliolos
      ctx.strokeStyle = '#6b7a3a'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(128, 0); ctx.lineTo(128, 256); ctx.stroke();
      for (let y = 6; y < 250; y += 7) { const w = 120 * Math.sin(Math.PI * y / 256) + 10; for (const s of [-1, 1]) { ctx.strokeStyle = STYLE === 'toon' ? `hsl(${98 + R() * 22},${62 + R() * 18}%,${36 + R() * 14}%)` : `hsl(${78 + R() * 20},${40 + R() * 20}%,${24 + R() * 14}%)`; ctx.lineWidth = 3 + R() * 2; ctx.beginPath(); ctx.moveTo(128, y); ctx.quadraticCurveTo(128 + s * w * 0.5, y + 6, 128 + s * w, y + 22 + R() * 8); ctx.stroke(); } }
    } else {
      for (let i = 0; i < 900; i++) {
        const a = R() * TAU, r = Math.sqrt(R()) * 118, x = 128 + Math.cos(a) * r, y = 128 + Math.sin(a) * r * (kind === 'conifer' ? 1.0 : 0.9);
        const l = kind === 'conifer' ? 18 + R() * 14 : 26 + R() * 20;
        ctx.fillStyle = `hsl(${(kind === 'conifer' ? 110 : 88) + R() * 30},${35 + R() * 25}%,${l}%)`;
        ctx.beginPath(); ctx.ellipse(x, y, kind === 'conifer' ? 2 : 5 + R() * 3, kind === 'conifer' ? 6 : 3 + R() * 2, R() * TAU, 0, TAU); ctx.fill();
      }
    }
  }, false);
}
// Copa: 3 planos verticales cruzados + 2 inclinados (tamaño 1x1x1, centrada)
function crownCards() {
  const gs = [];
  for (let k = 0; k < 3; k++) gs.push(new THREE.PlaneGeometry(1, 1).rotateY(k * Math.PI / 3));
  gs.push(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2 + 0.35).translate(0, 0.12, 0));
  gs.push(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2 - 0.35).rotateY(Math.PI / 2).translate(0, -0.1, 0));
  const g = THREE.mergeGeometries(gs); return g;
}
// Palmera: tronco anillado y 12 hojas curvadas de dos tramos
function palmGeometry() {
  const gs = [];
  const trunk = new THREE.CylinderGeometry(0.2, 0.32, 1, 8, 6, true).translate(0, 0.5, 0);
  gs.push(trunk);
  return THREE.mergeGeometries(gs);
}
function palmFronds() {
  const gs = [];
  for (let k = 0; k < 12; k++) {
    const a = k * TAU / 12 + (k % 2) * 0.2, droop = 0.25 + (k % 3) * 0.18;
    const seg1 = new THREE.PlaneGeometry(1.1, 2.3, 1, 1); seg1.translate(0, 1.15, 0); seg1.rotateX(-Math.PI / 2 + droop);
    const seg2 = new THREE.PlaneGeometry(0.9, 2.0, 1, 1); seg2.translate(0, 1.0, 0); seg2.rotateX(-Math.PI / 2 + droop + 0.75);
    const tip = new THREE.Vector3(0, 2.3, 0).applyAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2 + droop);
    seg2.translate(tip.x, tip.y, tip.z);
    // usar la mitad superior/inferior de la textura en cada tramo
    const uv1 = seg1.attributes.uv, uv2 = seg2.attributes.uv;
    for (let i = 0; i < uv1.count; i++) uv1.setY(i, uv1.getY(i) * 0.55);
    for (let i = 0; i < uv2.count; i++) uv2.setY(i, 0.55 + uv2.getY(i) * 0.45);
    for (const s of [seg1, seg2]) { s.rotateY(a); gs.push(s); }
  }
  return THREE.mergeGeometries(gs);
}
