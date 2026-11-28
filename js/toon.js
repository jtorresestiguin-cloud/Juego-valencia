'use strict';
// ---------- Estilo "aventura de criaturas" en 3D (dibujo animado, colores vivos y contornos) ----------
// Sombreado por bandas (MeshToonMaterial), contornos negros a partir de la profundidad y colores saturados.
const TOON = { on: STYLE === 'toon', cache: new Map() };

function toonGradient() {
  if (TOON.grad) return TOON.grad;
  const t = new THREE.DataTexture(new Uint8Array([95, 170, 235, 255]), 4, 1, THREE.RedFormat);
  t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true;
  return (TOON.grad = t);
}
// Convierte un material PBR/Lambert en uno de dibujo animado conservando color, texturas y shaders inyectados
function toonMat(m) {
  if (!m || m.isMeshToonMaterial || m.isShaderMaterial || m.isMeshBasicMaterial || m.isPointsMaterial || m.isSpriteMaterial || m.isMeshDepthMaterial || m.isLineBasicMaterial) return m;
  let t = TOON.cache.get(m.uuid); if (t) return t;
  t = new THREE.MeshToonMaterial({
    color: m.color ? m.color.clone() : 0xffffff, map: m.map || null, vertexColors: m.vertexColors, gradientMap: toonGradient(),
    emissive: m.emissive ? m.emissive.clone() : 0x000000, emissiveIntensity: m.emissiveIntensity ?? 1, emissiveMap: m.emissiveMap || null,
    transparent: m.transparent, opacity: m.opacity, alphaTest: m.alphaTest, side: m.side,
    polygonOffset: m.polygonOffset, polygonOffsetFactor: m.polygonOffsetFactor, polygonOffsetUnits: m.polygonOffsetUnits, depthWrite: m.depthWrite,
  });
  if (m.onBeforeCompile && m.onBeforeCompile !== THREE.Material.prototype.onBeforeCompile) {
    t.onBeforeCompile = m.onBeforeCompile;
    const k = m.customProgramCacheKey(); t.customProgramCacheKey = () => 'toon-' + k;
  }
  TOON.cache.set(m.uuid, t);
  return t;
}
function toonify(obj) {
  if (!TOON.on) return obj;
  obj.traverse((o) => { if (o.material && !o.isPoints && !o.isSprite) o.material = Array.isArray(o.material) ? o.material.map(toonMat) : toonMat(o.material); });
  return obj;
}

// ===== Postproceso: contornos + color + FXAA =====
function initToonPost(renderer) {
  const quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const vs = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
  const outline = new THREE.ShaderMaterial({
    uniforms: { tColor: { value: null }, tDepth: { value: null }, res: { value: new THREE.Vector2(1, 1) }, near: { value: 0.4 }, far: { value: 6000 }, uNight: { value: 0 }, uWidth: { value: 1.4 } },
    vertexShader: vs, depthTest: false, depthWrite: false,
    fragmentShader: `uniform sampler2D tColor, tDepth; uniform vec2 res; uniform float near, far, uNight, uWidth; varying vec2 vUv;
      float lin(vec2 uv){ float z = texture2D(tDepth, uv).r * 2.0 - 1.0; return 2.0 * near * far / (far + near - z * (far - near)); }
      vec3 toSRGB(vec3 c){ return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
      void main(){
        vec3 c = texture2D(tColor, vUv).rgb;
        float d0 = lin(vUv); vec2 px = uWidth / res; float e = 0.0;
        for (int i = 0; i < 8; i++) {
          vec2 o = vec2(i == 0 ? 1.0 : i == 1 ? -1.0 : i == 4 ? 0.7 : i == 5 ? -0.7 : i == 6 ? 0.7 : i == 7 ? -0.7 : 0.0,
                        i == 2 ? 1.0 : i == 3 ? -1.0 : i == 4 ? 0.7 : i == 5 ? -0.7 : i == 6 ? -0.7 : i == 7 ? 0.7 : 0.0);
          float d = lin(vUv + o * px); e = max(e, (d - d0) / d0);
          float d2 = lin(vUv + o * px * 2.0); e = max(e, (d2 - d0) / d0 * 0.8);
        }
        float edge = smoothstep(0.03, 0.08, e) * (1.0 - smoothstep(450.0, 1600.0, d0));
        float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
        c = mix(vec3(l), c, 1.28) * 1.04;                       // colores vivos
        c = mix(c, vec3(0.06, 0.06, 0.11), edge * mix(0.85, 0.6, uNight));
        gl_FragColor = vec4(toSRGB(clamp(c, 0.0, 1.0)), 1.0);
      }`,
  });
  const fxaa = new THREE.ShaderMaterial({ uniforms: THREE.UniformsUtils.clone(THREE.FXAAShader.uniforms), vertexShader: vs, fragmentShader: THREE.FXAAShader.fragmentShader, depthTest: false, depthWrite: false });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), outline); quad.frustumCulled = false;
  const qs = new THREE.Scene(); qs.add(quad);
  TOON.post = { quadCam, outline, fxaa, quad, qs };
  resizeToon(renderer);
}
function resizeToon(renderer) {
  const p = TOON.post; if (!p) return;
  const pr = renderer.getPixelRatio(), w = Math.floor(window.innerWidth * pr), h = Math.floor(window.innerHeight * pr);
  if (p.sceneRT) { p.sceneRT.dispose(); p.outRT.dispose(); }
  p.sceneRT = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthTexture: new THREE.DepthTexture(w, h, THREE.UnsignedIntType) });
  p.outRT = new THREE.WebGLRenderTarget(w, h);
  p.outline.uniforms.res.value.set(w, h); p.outline.uniforms.uWidth.value = Math.max(1, pr * 1.0);
  p.fxaa.uniforms.resolution.value.set(1 / w, 1 / h);
}
function renderToon(renderer, scene, camera) {
  const p = TOON.post;
  renderer.setRenderTarget(p.sceneRT); renderer.render(scene, camera);
  p.outline.uniforms.tColor.value = p.sceneRT.texture; p.outline.uniforms.tDepth.value = p.sceneRT.depthTexture;
  p.outline.uniforms.near.value = camera.near; p.outline.uniforms.far.value = camera.far;
  p.quad.material = p.outline; renderer.setRenderTarget(p.outRT); renderer.render(p.qs, p.quadCam);
  p.fxaa.uniforms.tDiffuse.value = p.outRT.texture; p.quad.material = p.fxaa;
  renderer.setRenderTarget(null); renderer.render(p.qs, p.quadCam);
}

// ===== Texturas del suelo en estilo dibujo (colores planos con dibujo suave) =====
function initToonTextures() {
  const n1 = _noiseGen(13), n2 = _noiseGen(31);
  const flat = (fn) => makePBR(256, fn, 0.5);
  GFX.tex.asphalt = flat((u, v) => { const g = n1(u * 30, v * 30, 2); const c = 112 + g * 10; return [c - 6, c, c + 18, 0, 1]; });
  GFX.tex.paving = flat((u, v) => { const t = 4, fu = (u * t) % 1, fv = (v * t) % 1, line = (fu < 0.04 || fv < 0.04) ? 1 : 0; const c = 236 - line * 26; return [c, c - 10, c - 30, 0, 1]; });
  GFX.tex.plaza = flat((u, v) => { const t = 3, fu = (u * t + Math.floor(v * t) * 0.5) % 1, fv = (v * t) % 1, line = (fu < 0.03 || fv < 0.04) ? 1 : 0; const c = 244 - line * 24; return [c, c - 16, c - 44, 0, 1]; });
  GFX.tex.grass = flat((u, v) => {
    const g = n1(u * 12, v * 12, 3), tuft = smoothstep(0.66, 0.7, n2(u * 40, v * 40, 2)), flower = n2(u * 90 + 7, v * 90, 1) > 0.86 ? 1 : 0;
    let r = 104 + g * 22, gg = 196 + g * 24, b = 74; if (tuft) { r -= 26; gg -= 30; b -= 10; }
    if (flower) { const pinkish = n1(u * 300, v * 300, 1) > 0.5; return pinkish ? [255, 160, 200, 0, 1] : [255, 245, 140, 0, 1]; }
    return [r, gg, b, 0, 1];
  });
  GFX.tex.sand = flat((u, v) => { const g = n1(u * 40, v * 40, 2); return [250, 226 + g * 14, 160 + g * 10, 0, 1]; });
  GFX.tex.water = makePBR(256, (u, v) => [80, 190, 240, n1(u * 8, v * 8, 3), 0.1], 3);
}
