// Personas realistas: avatares de Microsoft Rocketbox (licencia MIT) con sus animaciones grabadas.
// Todos comparten esqueleto (Bip01), así que las animaciones de hombre y de mujer sirven para cualquier avatar.
import * as THREE from '../lib/three.js';

const RUTA = 'modelos/gente/';
export const GENTE = {
  hombres: ['c_Male_Adult_02', 'c_Male_Adult_04', 'c_Male_Adult_06', 'c_Male_Adult_07', 'c_Male_Adult_09', 'c_Male_Adult_10', 'c_Male_Adult_12', 'c_Male_Adult_16'],
  mujeres: ['c_Female_Adult_01', 'c_Female_Adult_02', 'c_Female_Adult_03', 'c_Female_Adult_05', 'c_Female_Adult_07', 'c_Female_Adult_08', 'c_Female_Adult_13', 'c_Female_Adult_14', 'c_Female_Adult_17'],
};

const cargador = new THREE.GLTFLoader();
const cache = new Map();
export const cargar = nombre => {
  if (!cache.has(nombre)) cache.set(nombre, cargador.loadAsync(RUTA + nombre + '.glb'));
  return cache.get(nombre);
};

// Copia una escena con mallas con esqueleto (comparten geometría y materiales).
function clonar(origen) {
  const mapa = new Map(), copia = origen.clone(true);
  const recorrer = (a, b) => { mapa.set(a, b); for (let i = 0; i < a.children.length; i++) recorrer(a.children[i], b.children[i]); };
  recorrer(origen, copia);
  origen.traverse(o => {
    if (!o.isSkinnedMesh) return;
    const c = mapa.get(o);
    c.bind(new THREE.Skeleton(o.skeleton.bones.map(h => mapa.get(h)), o.skeleton.boneInverses), o.bindMatrix);
  });
  return copia;
}

// Pestañas y pelo con transparencia recortada; piel y ropa sin brillo de plástico.
function prepararMateriales(escena) {
  escena.traverse(o => {
    if (!o.isMesh) return;
    o.castShadow = true; o.frustumCulled = false;
    for (const m of [o.material].flat()) {
      if (/opacity/i.test(m.name) || m.transparent) { m.transparent = false; m.alphaTest = 0.5; m.side = THREE.DoubleSide; }
      m.roughness = Math.max(m.roughness ?? 1, 0.72); m.metalness = 0;
    }
  });
}

// Las animaciones de andar y correr conservan algo de avance en la cadera: se deja solo el vaivén vertical.
function quitarAvance(clip) {
  clip.tracks = clip.tracks.filter(t => !/Nub\./.test(t.name) && !/\.scale$/.test(t.name));
  for (const t of clip.tracks) {
    if (!/^Bip01\.position$/.test(t.name)) continue;
    const v = t.values, x0 = v[0], z0 = v[2];
    for (let i = 0; i < v.length; i += 3) { v[i] = x0; v[i + 2] = z0; }
  }
  return clip;
}
const clips = {};
const animaciones = sexo => clips[sexo] ??= cargar('anim_' + sexo).then(g => Object.fromEntries(g.animations.map(c => [c.name, quitarAvance(c)])));

// Una persona animada: el objeto 3D y cómo cambiar de animación con un fundido suave.
export async function persona(nombre, sexo = /Female|Chef_Female/.test(nombre) ? 'f' : 'm') {
  const [g, cl] = await Promise.all([cargar(nombre), animaciones(sexo)]);
  if (!g._preparado) { prepararMateriales(g.scene); g._preparado = true; }
  const raiz = new THREE.Group();
  const cuerpo = clonar(g.scene);
  raiz.add(cuerpo);
  const mezcla = new THREE.AnimationMixer(cuerpo);
  const acciones = Object.fromEntries(Object.entries(cl).map(([k, c]) => [k, mezcla.clipAction(c)]));
  let actual = null;
  const p = {
    obj: raiz, mezcla, acciones, nombre,
    get clip() { return actual?.getClip().name; },
    poner(nombreClip, fundido = 0.25, velocidad = 1) {
      const a = acciones[nombreClip]; if (!a) return;
      a.timeScale = velocidad;
      if (a === actual) return;
      a.reset().play();
      if (actual) actual.crossFadeTo(a, fundido, false);
      actual = a;
    },
    postura: null,
    actualizar(dt) { mezcla.update(dt); if (p.postura) p.postura(p); },
    hueso(n) { return (p._huesos ||= (() => { const m = {}; cuerpo.traverse(o => { if (o.isBone) m[o.name] = o; }); return m; })())[n]; },
  };
  p.poner('quieto', 0);
  acciones.quieto.time = Math.random() * 6;
  return p;
}

// Postura sentada (no hay animación grabada): tras la animación de cada fotograma se doblan caderas, rodillas
// y tobillos con los ejes del esqueleto Biped. La parte de arriba sigue con su animación (hablar, quieto…).
const _qz = new THREE.Quaternion(), _Z = new THREE.Vector3(0, 0, 1);
export function sentar(p, { cadera = 1, rodilla = -1, tobillo = 0.15, abrir = 0.08 } = {}) {
  const giro = (n, ang) => { const b = p.hueso(n) || p.hueso(n.replace(/ /g, '_')); if (b) b.quaternion.multiply(_qz.setFromAxisAngle(_Z, ang)); };
  p.postura = () => {
    giro('Bip01 L Thigh', cadera * Math.PI / 2); giro('Bip01 R Thigh', cadera * Math.PI / 2);
    giro('Bip01 L Calf', rodilla * Math.PI / 2); giro('Bip01 R Calf', rodilla * Math.PI / 2);
    giro('Bip01 L Foot', tobillo); giro('Bip01 R Foot', tobillo);
    void abrir;
  };
}

// Retratos para los dependientes de las tiendas: se fotografían de frente varias personas (fondo transparente)
// en una sola textura, que el interior simulado de los locales dibuja detrás del mostrador.
export async function retratos(renderer, nombres = ['c_Male_Adult_06', 'c_Female_Adult_05', 'c_Male_Adult_10', 'c_Female_Adult_13']) {
  const n = nombres.length, AN = 0.9, AL = 2.0;
  const esc = new THREE.Scene();
  esc.add(new THREE.AmbientLight('#fff4e6', 1.5));
  const luz = new THREE.DirectionalLight('#fffaf0', 2.2); luz.position.set(0.6, 2.5, 3); esc.add(luz);
  const ps = await Promise.all(nombres.map(x => persona(x)));
  ps.forEach((p, i) => {
    p.poner(i % 2 ? 'hablar' : 'quieto', 0); p.actualizar(0.4 + i * 0.7);
    p.obj.position.set(AN * (i + 0.5), 0, 0); esc.add(p.obj);
  });
  const cam = new THREE.OrthographicCamera(0, AN * n, AL, 0, 0.1, 20); cam.position.set(0, 0, 5);
  const rt = new THREE.RenderTarget(256 * n, 568, { colorSpace: THREE.LinearSRGBColorSpace });
  const cc = new THREE.Color(); renderer.getClearColor(cc); const ca = renderer.getClearAlpha();
  renderer.setClearColor(0x000000, 0);
  renderer.setRenderTarget(rt); renderer.render(esc, cam); renderer.setRenderTarget(null);
  renderer.setClearColor(cc, ca);
  return { textura: rt.texture, n };
}
