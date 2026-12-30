// Ciudad fotorreal de Google (Photorealistic 3D Tiles, vía Cesium ion) combinada con la nuestra:
// cerca de la cámara (hasta R metros) se ven nuestro suelo, fachadas, árboles y coches, que son nítidos;
// más lejos, la malla real de Google. En la franja de cambio se mezclan con un tramado fino.
// Condiciones de Google: se carga siempre de sus servidores y se muestran sus créditos en pantalla.
import * as THREE from '../lib/three.js';
import { TilesRenderer, CesiumIonAuthPlugin, GoogleCloudAuthPlugin, GLTFExtensionsPlugin, ReorientationPlugin, DRACOLoader } from '../lib/tiles.js';

const { uniform, positionWorld, cameraPosition, screenCoordinate, interleavedGradientNoise, length, float } = THREE.TSL;

export const uCorte = uniform(1e7);   // radio de lo nuestro; enorme mientras no hay malla de Google
const BANDA = 6;                      // metros de mezcla
const ruido = () => interleavedGradientNoise(screenCoordinate.xy);
const distH = () => length(positionWorld.xz.sub(cameraPosition.xz));
// Lo nuestro se dibuja cerca; lo de Google, lejos. Con el mismo ruido, las dos máscaras se complementan.
export const mascaraCerca = () => distH().lessThan(uCorte.add(ruido().mul(BANDA)));
const mascaraLejos = () => distH().greaterThanEqual(uCorte.add(ruido().mul(BANDA)));

// Aplica la máscara a todos los materiales de un objeto (una sola vez por material).
export function recortarCerca(obj) {
  obj.traverse(o => {
    for (const m of [o.material].flat()) if (m && m.isNodeMaterial && !m._corte) { m.maskNode = mascaraCerca(); m._corte = true; m.needsUpdate = true; }
  });
}

export function crearGoogle(escena, zona, camara, renderer, { gk, ion }) {
  const tiles = new TilesRenderer();
  if (gk) tiles.registerPlugin(new GoogleCloudAuthPlugin({ apiToken: gk, autoRefreshToken: true }));
  else tiles.registerPlugin(new CesiumIonAuthPlugin({ apiToken: ion, assetId: '2275207', autoRefreshToken: true }));
  tiles.registerPlugin(new GLTFExtensionsPlugin({ dracoLoader: new DRACOLoader().setDecoderPath('lib/draco/') }));
  // El origen de nuestro mapa (lat/lon de zona.json) en (0, 0, 0), con +Y arriba.
  const O = zona.origen;
  tiles.registerPlugin(new ReorientationPlugin({ lat: O.lat * Math.PI / 180, lon: O.lon * Math.PI / 180, height: 0, recenter: true }));
  tiles.errorTarget = 6;
  tiles.setCamera(camara); tiles.setResolutionFromRenderer(camara, renderer);
  // Ese marco tiene el norte en +Z; el nuestro, en −Z (y el este en +X): media vuelta.
  const raiz = new THREE.Group(); raiz.rotation.y = Math.PI; raiz.add(tiles.group);
  escena.add(raiz);
  // La malla trae la luz del día «horneada» en las fotos: sin iluminar, sin tono fílmico; y solo lejos.
  const lejos = mascaraLejos();
  tiles.addEventListener('load-model', ({ scene }) => scene.traverse(o => {
    if (!o.isMesh) return;
    const m0 = o.material; if (m0.map) m0.map.colorSpace = THREE.SRGBColorSpace;
    const m = new THREE.MeshBasicNodeMaterial({ map: m0.map, toneMapped: false });
    m.maskNode = lejos; o.material = m; m0.dispose();
  }));
  // Altura del suelo de Google en el origen: se busca mientras llegan teselas más finas, y se ajusta la malla.
  const ray = new THREE.Raycaster(), abajo = new THREE.Vector3(0, -1, 0);
  let n = 0, suelo = null, listo = false;
  const g = {
    tiles, raiz, uCorte,
    get listo() { return listo; },
    radio: 70,
    actualizar(modo) {
      tiles.update();
      if (++n % 30 === 0 && n < 3000) {
        raiz.position.y = 0; raiz.updateMatrixWorld(true);
        ray.set(new THREE.Vector3(0, 800, 0), abajo);
        const hit = ray.intersectObject(tiles.group, true)[0];
        if (hit && hit.point.y > -300) { suelo = hit.point.y; if (!listo) { listo = true; } }
        if (suelo !== null) raiz.position.y = -suelo;
      }
      // Hasta que no hay suelo fiable, solo lo nuestro. En dron, casi todo Google.
      uCorte.value = !listo ? 1e7 : modo === 'dron' ? 25 : g.radio;
      // Teselas más finas a pie (se ven de cerca) que en dron.
      tiles.errorTarget = modo === 'dron' ? 6 : 2.5;
    },
    creditos() {
      const a = tiles.getAttributions?.() || [];
      return ['Google', ...a.filter(x => x.type === 'string').map(x => x.value)].join(' · ');
    },
  };
  return g;
}
