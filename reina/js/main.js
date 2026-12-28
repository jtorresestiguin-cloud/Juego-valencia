// Plaça de la Reina · prototipo con la «receta Last Berm»:
// zona pequeña y muy cuidada + datos reales (OSM, PNOA, arbolado municipal) + escaneos CC0 de Poly Haven
// + three.js con WebGPU (y WebGL2 de respaldo), sombras suaves, cielo HDRI y niebla de distancia.
import * as THREE from '../lib/three.js';
import { R, Rejilla, caja, dentro, fijarAnisotropia } from './util.js';
import { crearSuelo } from './suelo.js';
import { crearEdificios } from './edificios.js';
import { crearVegetacion } from './vegetacion.js';
import { crearMobiliario } from './mobiliario.js';
import { Jugador } from './jugador.js';

const $ = id => document.getElementById(id);
const progreso = (t, f) => { $('cargando').textContent = t; $('progreso').style.width = `${Math.round(f * 100)}%`; };
const params = new URLSearchParams(location.search);
const calidad = params.get('q') || (matchMedia('(pointer: coarse)').matches ? 'media' : 'alta');

async function arrancar() {
  progreso('Encendiendo el motor', 0.05);
  const lienzo = $('lienzo');
  const renderer = new THREE.WebGPURenderer({ canvas: lienzo, antialias: true, forceWebGL: params.has('webgl') });
  await renderer.init();
  const webgpu = !!renderer.backend.isWebGPUBackend;
  renderer.setPixelRatio(Math.min(devicePixelRatio, calidad === 'alta' ? 2 : calidad === 'media' ? 1.5 : 1));
  renderer.setSize(innerWidth, innerHeight);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.78;
  renderer.shadowMap.enabled = calidad !== 'baja';
  renderer.shadowMap.type = THREE.PCFShadowMap;
  fijarAnisotropia(calidad === 'baja' ? 2 : 8);
  $('motor').textContent = `${webgpu ? 'WebGPU' : 'WebGL 2'} · calidad ${calidad}`;

  const escena = new THREE.Scene();
  const camara = new THREE.PerspectiveCamera(70, innerWidth / innerHeight, 0.1, 3000);

  progreso('Datos de OpenStreetMap y PNOA', 0.12);
  const zona = await (await fetch('datos/zona.json')).json();

  // Cielo HDRI real (Poly Haven) como fondo y como luz ambiente; el sol direccional sale de su posición.
  progreso('Cielo', 0.2);
  const [hdr, cieloInfo] = await Promise.all([
    new THREE.HDRLoader().loadAsync(`${R}cielo.hdr`),
    (await fetch(`${R}cielo.json`)).json(),
  ]);
  hdr.mapping = THREE.EquirectangularReflectionMapping;
  escena.background = hdr; escena.environment = hdr;
  escena.environmentIntensity = 0.85; escena.backgroundIntensity = 1.0;
  // Giro del cielo para que el sol entre desde el suroeste (tarde de verano): las fachadas de la plaza quedan iluminadas.
  const giro = +(params.get('giro') ?? 2.2);
  escena.backgroundRotation.y = giro; escena.environmentRotation.y = giro;
  const { u, v } = cieloInfo.sol;
  const elev = (0.5 - v) * Math.PI, azim = (u - 0.5) * Math.PI * 2;
  const dirSol = new THREE.Vector3(Math.cos(azim) * Math.cos(elev), Math.sin(elev), Math.sin(azim) * Math.cos(elev));
  dirSol.applyEuler(new THREE.Euler(0, giro, 0));
  // Que el sol nunca quede demasiado bajo (sombras infinitas) ni cenital.
  if (dirSol.y < 0.45) { dirSol.y = 0.45; dirSol.normalize(); }

  const sol = new THREE.DirectionalLight(0xffeed6, 2.7);
  sol.castShadow = true;
  const tamSombra = calidad === 'alta' ? 4096 : 2048;
  sol.shadow.mapSize.set(tamSombra, tamSombra);
  const S = 110;
  Object.assign(sol.shadow.camera, { left: -S, right: S, top: S, bottom: -S, near: 1, far: 700 });
  sol.shadow.bias = -0.0004; sol.shadow.normalBias = 0.04; sol.shadow.radius = 2.5;
  escena.add(sol, sol.target);
  escena.add(new THREE.HemisphereLight(0xcfe3ff, 0x8a7a66, 0.25));
  escena.fog = new THREE.Fog(0xaebccb, 260, 1500);

  progreso('Suelo: ortofoto y losas', 0.3);
  const suelo = await crearSuelo(zona);
  escena.add(suelo.malla);

  progreso('Edificios, fachadas y balcones', 0.45);
  const edif = await crearEdificios(zona, suelo.orto);
  escena.add(edif.grupo);

  // Consultas de espacio libre (para colocar mobiliario y árboles).
  const rejPol = new Rejilla(20);
  for (const p of edif.obstaculos) rejPol.meter(p, caja(p));
  const cerca = (x, z) => rejPol.cerca(x, z, 1);
  const enEdificio = (x, z) => { for (const p of cerca(x, z)) if (dentro(x, z, p)) return true; return false; };
  const libre = (x, z, r) => {
    for (const p of rejPol.cerca(x, z, r + 1)) {
      if (dentro(x, z, p)) return false;
      for (let i = 0; i < p.length; i++) {
        const a = p[i], b = p[(i + 1) % p.length], dx = b[0] - a[0], dz = b[1] - a[1], L2 = dx * dx + dz * dz || 1;
        const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / L2));
        if (Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t) < r) return false;
      }
    }
    return true;
  };

  progreso('Árboles del inventario municipal', 0.62);
  const veg = await crearVegetacion(zona, enEdificio);
  escena.add(veg.grupo);

  progreso('Bancos, farolas y terrazas', 0.78);
  const mob = await crearMobiliario(zona, cerca, libre);
  escena.add(mob.grupo);

  const postes = [...mob.postes, ...veg.troncos.map(t => ({ x: t.x, z: t.z, r: t.tipo === 2 ? 0.35 : 0.3 }))];
  const jugador = new Jugador(camara, lienzo, edif.obstaculos, postes);
  // Salida: centro de la plaza mirando al Micalet; si cae dentro de algo, busca el hueco libre más cercano.
  const ini = [+(params.get('x') ?? 0), +(params.get('z') ?? 0)];
  for (let r = 0, ok = false; r < 60 && !ok; r += 1.5) for (let a = 0; a < 6.28 && !ok; a += 0.5) {
    const x = ini[0] + Math.cos(a) * r, z = ini[1] + Math.sin(a) * r;
    if (libre(x, z, 0.8)) { jugador.pos.set(x, 0, z); ok = true; }
  }
  if (params.has('yaw')) jugador.yaw = +params.get('yaw');
  if (params.has('pitch')) jugador.pitch = +params.get('pitch');
  if (params.get('modo') === 'dron') jugador.cambiarModo();

  progreso('Compilando sombreadores', 0.9);
  jugador.actualizar(0);
  await renderer.compileAsync(escena, camara);

  // Posproceso: oclusión ambiental GTAO (sombras de contacto) sobre el render de la escena.
  let tuberia = null;
  if (calidad !== 'baja' && !params.has('sinao')) {
    try {
      const { pass, mrt, normalView, output, screenUV, builtinAOContext } = THREE.TSL;
      const previo = THREE.TSL.pass(escena, camara);
      previo.transparent = false;
      previo.setMRT(mrt({ output: normalView }));
      const ao = THREE.ao(previo.getTextureNode('depth'), previo.getTextureNode(), camara);
      ao.radius.value = 1.6; ao.distanceExponent.value = 1.4; ao.thickness.value = 1.2;
      if (calidad !== 'alta') ao.resolutionScale = 0.5;
      const escenaPase = pass(escena, camara);
      escenaPase.contextNode = builtinAOContext(ao.getTextureNode().sample(screenUV).r);
      tuberia = new THREE.RenderPipeline(renderer);
      tuberia.outputNode = escenaPase;
      void output;
    } catch (e) { console.warn('Sin oclusión ambiental:', e); tuberia = null; }
  }

  $('carga').classList.add('fuera');
  $('hud').hidden = false;
  setTimeout(() => $('carga').remove(), 900);

  // Bucle principal.
  const reloj = new THREE.Timer();
  let fpsT = 0, fpsN = 0;
  const lugar = $('lugar');
  renderer.setAnimationLoop(() => {
    reloj.update(); const dt = Math.min(reloj.getDelta(), 0.05);
    jugador.actualizar(dt);
    // La caja de sombras sigue al jugador (encajada a la rejilla de texeles para que no «tiemble»).
    const foco = jugador.modo === 'dron' ? jugador.pos : camara.position;
    const paso = (2 * S) / tamSombra;
    const fx = Math.round(foco.x / paso) * paso, fz = Math.round(foco.z / paso) * paso;
    sol.target.position.set(fx, 0, fz);
    sol.position.set(fx + dirSol.x * 300, dirSol.y * 300, fz + dirSol.z * 300);
    if (tuberia) tuberia.render(); else renderer.render(escena, camara);
    fpsN++; fpsT += dt;
    if (fpsT > 0.5) { $('fps').textContent = `${Math.round(fpsN / fpsT)} fps`; fpsN = 0; fpsT = 0; lugar.textContent = nombreLugar(zona, jugador.pos); }
  });

  addEventListener('resize', () => { camara.aspect = innerWidth / innerHeight; camara.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); });
  window.REINA = { renderer, escena, camara, jugador, zona, listo: true };
}

// Calle o plaza más cercana (de los nombres de OSM).
function nombreLugar(zona, p) {
  let mejor = '', dmin = 25;
  for (const c of zona.calles) {
    if (!c.nombre) continue;
    for (let i = 0; i < c.p.length - 1; i++) {
      const [ax, az] = c.p[i], [bx, bz] = c.p[i + 1], dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((p.x - ax) * dx + (p.z - az) * dz) / L2));
      const d = Math.hypot(p.x - ax - dx * t, p.z - az - dz * t);
      if (d < dmin) { dmin = d; mejor = c.nombre; }
    }
  }
  return mejor;
}

arrancar().catch(e => {
  console.error(e);
  progreso('No se pudo arrancar: ' + (e.message || e), 1);
  window.REINA = { error: String(e && e.stack || e) };
});
