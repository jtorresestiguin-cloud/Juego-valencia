// Suelo: ortofoto PNOA real (color de lejos) + texturas escaneadas de Poly Haven (detalle de cerca),
// elegidas con una máscara sacada de OpenStreetMap (calzada, césped, losas de la plaza).
import * as THREE from '../lib/three.js';
import { pbr, textura } from './util.js';

const { texture, positionWorld, vec2, vec3, vec4, float, mix, smoothstep, clamp, luminance, normalMap, max, cameraPosition, length } = THREE.TSL;

export async function crearSuelo(zona) {
  const o = zona.orto;
  const [orto, mascara, losa, asfalto, cesped] = await Promise.all([
    textura('datos/orto.jpg', { color: true, repetir: false, flipY: false }),
    textura('datos/mascara.png', { repetir: false, flipY: false }),
    pbr('losa'), pbr('asfalto'), pbr('cesped'),
  ]);
  orto.generateMipmaps = true; orto.minFilter = THREE.LinearMipmapLinearFilter;

  const ancho = o.x1 - o.x0, largo = o.z1 - o.z0;
  const uvOrto = vec2(positionWorld.x.sub(o.x0).div(ancho), positionWorld.z.sub(o.z0).div(largo));
  const dentroOrto = clamp(uvOrto.x.mul(float(1).sub(uvOrto.x)).mul(uvOrto.y.mul(float(1).sub(uvOrto.y))).mul(400), 0, 1);

  const m = texture(mascara, uvOrto);
  const calzada = smoothstep(0.25, 0.75, m.r), verde = smoothstep(0.25, 0.75, m.g);

  // Coordenadas de detalle en metros: losas de 2,4 m, asfalto de 4 m y césped de 3 m.
  const uL = positionWorld.xz.div(2.4), uA = positionWorld.xz.div(4.0), uC = positionWorld.xz.div(3.0);
  const cL = texture(losa.color, uL).rgb.div(vec3(...losa.media)), cA = texture(asfalto.color, uA).rgb.div(vec3(...asfalto.media)), cC = texture(cesped.color, uC).rgb.div(vec3(...cesped.media));
  const detalle = mix(mix(cL, cA, calzada), cC, verde);

  // Color de la ortofoto, suavizado para que su sombra horneada no pelee con las sombras en tiempo real.
  const cO = texture(orto, uvOrto).rgb;
  const cOsuave = texture(orto, uvOrto).level(4).rgb;
  const lum = max(luminance(cOsuave), 0.02);
  const tono = cO.div(max(luminance(cO), 0.02)).mul(mix(lum, 0.075, 0.7).mul(0.85));
  // Base por tipo cuando la ortofoto falla (fuera de la zona) o para corregir el tono.
  const base = mix(mix(vec3(0.16, 0.15, 0.135), vec3(0.06, 0.058, 0.055), calzada), vec3(0.07, 0.09, 0.035), verde);
  const color = mix(base, mix(base, tono, 0.75), dentroOrto).mul(detalle);

  // Más detalle cerca, más ortofoto lejos (evita repeticiones visibles desde la azotea).
  const dist = length(cameraPosition.xz.sub(positionWorld.xz));
  const lejos = smoothstep(60, 260, dist);
  const colorFinal = mix(color, mix(base, cO.mul(0.75), dentroOrto), lejos.mul(0.7));

  const nL = texture(losa.normal, uL), nA = texture(asfalto.normal, uA), nC = texture(cesped.normal, uC);
  const nMix = mix(mix(nL, nA, calzada), nC, verde);
  const rL = texture(losa.arm, uL), rA = texture(asfalto.arm, uA), rC = texture(cesped.arm, uC);
  const arm = mix(mix(rL, rA, calzada), rC, verde);

  const mat = new THREE.MeshStandardNodeMaterial();
  mat.colorNode = colorFinal;
  mat.normalNode = normalMap(mix(nMix, vec4(0.5, 0.5, 1, 1), lejos));
  mat.roughnessNode = mix(arm.g, float(0.85), lejos).mul(0.95);
  mat.metalnessNode = float(0);
  mat.aoNode = mix(arm.r, float(1), lejos);

  const geo = new THREE.PlaneGeometry(4000, 4000, 1, 1);
  geo.rotateX(-Math.PI / 2);
  const suelo = new THREE.Mesh(geo, mat);
  suelo.receiveShadow = true;
  suelo.name = 'suelo';
  return { malla: suelo, orto };
}
