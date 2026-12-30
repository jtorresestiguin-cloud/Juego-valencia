// Suelo en estilo dibujo: colores planos según la máscara de OpenStreetMap (plaza, calzada, césped),
// juntas de losas dibujadas y bordillos; la ortofoto PNOA solo matiza el tono muy suavemente.
import * as THREE from '../lib/three.js';
import { textura, toon, esRealista, texturaPH, MEDIA_PH } from './util.js';

const { texture, positionWorld, vec2, vec3, float, mix, smoothstep, fract, max, min, clamp, luminance, fwidth, hash, floor, normalMap } = THREE.TSL;

export async function crearSuelo(zona) {
  const o = zona.orto;
  const [orto, mascara] = await Promise.all([
    textura('datos/orto.jpg', { color: true, repetir: false, flipY: false }),
    textura('datos/mascara.png', { repetir: false, flipY: false }),
  ]);

  const uvOrto = vec2(positionWorld.x.sub(o.x0).div(o.x1 - o.x0), positionWorld.z.sub(o.z0).div(o.z1 - o.z0));
  const m = texture(mascara, uvOrto);
  const calzada = smoothstep(0.45, 0.55, m.r), verde = smoothstep(0.45, 0.55, m.g), agua = smoothstep(0.45, 0.55, m.b);
  // Bordillo: el borde de la calzada (donde la máscara pasa de 0 a 1) se pinta como una línea clara.
  const bordillo = smoothstep(0.2, 0.35, m.r).mul(float(1).sub(smoothstep(0.42, 0.5, m.r)));

  // Losas de la plaza: 1,2 × 0,8 m a matajunta, con juntas finas y alguna losa algo distinta.
  const p = positionWorld.xz;
  const fila = floor(p.y.div(0.8));
  const px = p.x.add(fila.mul(0.6));
  const ju = fract(px.div(1.2)), jv = fract(p.y.div(0.8));
  const aa = max(fwidth(px.div(1.2)), 0.004).mul(1.5);
  const junta = max(float(1).sub(smoothstep(0.0, aa.add(0.015), min(ju, float(1).sub(ju)))), float(1).sub(smoothstep(0.0, aa.add(0.02), min(jv, float(1).sub(jv)))));
  const vari = hash(floor(px.div(1.2)).add(fila.mul(97))).mul(0.06);
  const REAL = esRealista();
  // Realista: losas grandes y asfalto de Poly Haven (piedra caliza clara en las plazas, como la de la Reina).
  const tL = REAL ? texturaPH('large_floor_tiles_02') : null, tA = REAL ? texturaPH('asphalt_02') : null;
  const uvL = p.div(1.9), uvA = p.div(3.5);
  const detL = REAL ? texture(tL, uvL).rgb.div(vec3(...MEDIA_PH.large_floor_tiles_02)) : null;
  const losa = REAL ? vec3(0.5, 0.47, 0.42).mul(mix(vec3(1, 1, 1), detL, 0.85)) : vec3(0.74, 0.69, 0.6).mul(float(0.97).add(vari)).mul(mix(float(1), float(0.78), junta));

  const asfalto = REAL ? texture(tA, uvA).rgb.mul(1.25) : vec3(0.30, 0.31, 0.35);
  const tG = REAL ? texturaPH('leafy_grass') : null, uvG = p.div(2.2);
  const cesped = REAL ? texture(tG, uvG).rgb.mul(vec3(0.75, 0.95, 0.9)) : mix(vec3(0.36, 0.66, 0.2), vec3(0.42, 0.72, 0.24), hash(floor(p.x.div(2)).add(floor(p.y.div(2)).mul(31))).mul(0.5));
  const agua2 = vec3(0.3, 0.65, 0.9);

  // La ortofoto, muy diluida, da manchas suaves de «vida» sin realismo fotográfico.
  const cO = texture(orto, uvOrto).level(5).rgb;
  const matiz = mix(float(0.92), float(1.08), clamp(luminance(cO).mul(2.2), 0, 1));

  let color = mix(mix(losa, asfalto, calzada), cesped, verde);
  color = mix(color, agua2, agua);
  color = mix(color, vec3(0.88, 0.86, 0.8), bordillo);
  color = color.mul(mix(matiz, float(1), verde));

  const geo = new THREE.PlaneGeometry(4000, 4000, 1, 1);
  geo.rotateX(-Math.PI / 2);
  const mat = toon(color);
  if (REAL) {
    const tLN = texturaPH('large_floor_tiles_02', 'nor_gl'), tAN = texturaPH('asphalt_02', 'nor_gl');
    const tGN = texturaPH('leafy_grass', 'nor_gl');
    mat.normalNode = normalMap(mix(mix(texture(tLN, uvL), texture(tAN, uvA), calzada), texture(tGN, uvG), verde), vec2(0.8, 0.8));
    mat.roughnessNode = mix(mix(float(0.8), float(0.93), calzada), float(0.97), verde);
  }
  const suelo = new THREE.Mesh(geo, mat);
  suelo.receiveShadow = true;
  suelo.name = 'suelo';
  return { malla: suelo, orto };
}
