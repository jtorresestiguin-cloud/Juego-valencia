// Plaça de la Reina · prototipo en estilo de dibujos animados con la «receta Last Berm»:
// zona pequeña y muy cuidada + datos reales (OSM, PNOA, arbolado municipal) + monumentos modelados a medida
// + three.js con WebGPU (y WebGL2 de respaldo), sombreado de 3 tonos, trazo negro y cielo de dibujo.
import * as THREE from '../lib/three.js';
import { Rejilla, caja, dentro, fijarAnisotropia } from './util.js';
import { crearSuelo } from './suelo.js';
import { crearEdificios } from './edificios.js';
import { crearVegetacion } from './vegetacion.js';
import { crearMobiliario } from './mobiliario.js';
import { Jugador } from './jugador.js';
import { crearMonumentos, excluidoDibujo as exD1, excluidoColision as exC1 } from './monumentos.js';
import { crearMonumentos2, excluidoDibujo2, excluidoColision2, poligonosMonumento2 } from './monumentos2.js';
import { crearLocales } from './locales.js';
import { Tiendas } from './tienda.js';
import { Mapa } from './mapa.js';
import { Gente } from './personajes.js';
import { Misiones } from './misiones.js';

const excluidoDibujo = b => exD1(b) || excluidoDibujo2(b);
const excluidoColision = b => exC1(b) || excluidoColision2(b);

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
  renderer.toneMapping = THREE.NoToneMapping; // colores de dibujo tal cual
  renderer.shadowMap.enabled = calidad !== 'baja';
  renderer.shadowMap.type = THREE.PCFShadowMap;
  fijarAnisotropia(calidad === 'baja' ? 2 : 8);
  $('motor').textContent = `${webgpu ? 'WebGPU' : 'WebGL 2'} · calidad ${calidad}`;

  const escena = new THREE.Scene();
  const camara = new THREE.PerspectiveCamera(70, innerWidth / innerHeight, 0.1, 3000);

  progreso('Datos de OpenStreetMap y PNOA', 0.12);
  const zona = await (await fetch('datos/zona.json')).json();

  // Cielo de dibujo: degradado azul y nubes de algodón; sol de tarde desde el suroeste.
  progreso('Cielo', 0.2);
  const { positionWorldDirection, mix: mixT, vec3: v3, smoothstep: sm, max: mx } = THREE.TSL;
  const altura = mx(positionWorldDirection.y, 0);
  escena.backgroundNode = mixT(v3(0.66, 0.85, 0.97), v3(0.2, 0.52, 0.92), sm(0.0, 0.55, altura));
  escena.add(crearNubes());
  const dirSol = new THREE.Vector3(-0.55, 0.72, 0.42).normalize();

  const sol = new THREE.DirectionalLight(0xfff4e0, 2.4);
  sol.castShadow = true;
  const tamSombra = calidad === 'alta' ? 4096 : 2048;
  sol.shadow.mapSize.set(tamSombra, tamSombra);
  const S = 110;
  Object.assign(sol.shadow.camera, { left: -S, right: S, top: S, bottom: -S, near: 1, far: 700 });
  sol.shadow.bias = -0.0004; sol.shadow.normalBias = 0.04; sol.shadow.radius = 1;
  escena.add(sol, sol.target);
  escena.add(new THREE.HemisphereLight(0xdcecff, 0xb8a58c, 1.1));
  escena.fog = new THREE.Fog(0xa8d8f8, 320, 1100);

  progreso('Suelo de la plaza', 0.3);
  const suelo = await crearSuelo(zona);
  escena.add(suelo.malla);

  progreso('Edificios, fachadas y balcones', 0.45);
  const edif = await crearEdificios(zona, suelo.orto, excluidoDibujo, excluidoColision);
  escena.add(edif.grupo);
  progreso('Catedral, Micalet, Llotja, Mercat y Serrans', 0.55);
  const mon = crearMonumentos(zona);
  escena.add(mon.grupo);
  edif.obstaculos.push(...mon.obstaculos);
  const mon2 = crearMonumentos2(zona);
  escena.add(mon2.grupo);
  edif.obstaculos.push(...mon2.obstaculos);

  // Locales abiertos (tiendas, bares y restaurantes reales) en las fachadas que dan a la calle.
  progreso('Tiendas, bares y restaurantes', 0.58);
  const fachadas = [...zona.edificios.filter(b => !b.soloContorno), ...zona.partes.filter(pt => pt.base < 2.2)].filter(b => !excluidoDibujo(b)).map(b => b.p);
  const zonasMon = [...poligonosMonumento2(zona), ...zona.edificios.filter(b => b.id === 135630267).map(b => b.p)];
  const loc = crearLocales(zona, fachadas, mon2.puestos, (x, z) => zonasMon.some(p => dentro(x, z, p)) || Math.hypot(x + 68.2, z - 91.3) < 28);
  escena.add(loc.grupo);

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

  const postes = [...mob.postes, ...mon.postes, ...mon2.postes, ...veg.troncos.map(t => ({ x: t.x, z: t.z, r: t.tipo === 2 ? 0.35 : 0.3 }))];
  const jugador = new Jugador(camara, lienzo, edif.obstaculos, postes);
  // Salida: centro de la plaza mirando al Micalet; si cae dentro de algo, busca el hueco libre más cercano.
  const ini = [+(params.get('x') ?? 0), +(params.get('z') ?? 0)];
  for (let r = 0, ok = false; r < 60 && !ok; r += 1.5) for (let a = 0; a < 6.28 && !ok; a += 0.5) {
    const x = ini[0] + Math.cos(a) * r, z = ini[1] + Math.sin(a) * r;
    if (libre(x, z, 0.8)) { jugador.pos.set(x, 0, z); ok = true; }
  }
  if (params.has('yaw')) jugador.yaw = +params.get('yaw');
  if (params.has('pitch')) jugador.pitch = +params.get('pitch');
  if (params.get('modo') === 'dron') { jugador.cambiarModo(); if (params.has('dist')) jugador.dron.dist = +params.get('dist'); }

  const tiendas = new Tiendas(loc.lista, jugador);
  const buscarLibre = (x0, z0) => {
    for (let r = 0; r < 60; r += 1.5) for (let a = 0; a < 6.28; a += 0.5) {
      const x = x0 + Math.cos(a) * r, z = z0 + Math.sin(a) * r;
      if (libre(x, z, 0.8)) return [x, z];
    }
    return null;
  };
  const mapa = new Mapa(zona, jugador, loc.lista, (x, z) => { const s = buscarLibre(x, z); if (s) { jugador.pos.set(s[0], 0, s[1]); jugador.vel.set(0, 0, 0); } });

  // Misiones y gente: paseantes por las calles reales, vendedores del Mercat y personajes con encargos.
  progreso('Paseantes y vendedores', 0.86);
  const misiones = new Misiones(escena, tiendas, buscarLibre);
  const gente = new Gente(escena, zona, { paseantes: calidad === 'alta' ? 110 : calidad === 'media' ? 70 : 40, puestos: mon2.puestos, especiales: misiones.especiales() });
  mapa.puntos = () => misiones.puntos();

  progreso('Compilando sombreadores', 0.9);
  jugador.actualizar(0);
  await renderer.compileAsync(escena, camara);

  // Posproceso: trazo negro de dibujo donde cambia la profundidad o la orientación de las superficies.
  let tuberia = null;
  if (!params.has('sintrazo')) {
    try {
      const { pass, mrt, normalView, output, uv, vec2, vec4, float, abs, max, dot, smoothstep, mix, screenSize, Fn, perspectiveDepthToViewZ, cameraNear, cameraFar } = THREE.TSL;
      const escenaPase = pass(escena, camara);
      escenaPase.setMRT(mrt({ output, normal: normalView }));
      const col = escenaPase.getTextureNode('output');
      const nor = escenaPase.getTextureNode('normal');
      const profT = escenaPase.getTextureNode('depth');
      const prof = { sample: q => perspectiveDepthToViewZ(profT.sample(q).r, cameraNear, cameraFar) };
      const grosor = float(Math.max(1, Math.round(renderer.getPixelRatio())));
      const trazo = Fn(() => {
        const p = uv(), d = vec2(grosor, grosor).div(screenSize);
        const z0 = prof.sample(p).negate();
        const n0 = nor.sample(p).xyz;
        let bordeZ = float(0), bordeN = float(0);
        for (const o of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const q = p.add(d.mul(vec2(o[0], o[1])));
          const z = prof.sample(q).negate();
          bordeZ = max(bordeZ, abs(z.sub(z0)).div(z0.mul(0.012).add(0.08)));
          bordeN = max(bordeN, float(1).sub(dot(n0, nor.sample(q).xyz)));
        }
        // Las líneas se adelgazan con la distancia para no ensuciar el horizonte.
        const lejos = smoothstep(300, 800, z0);
        const e = max(smoothstep(0.9, 1.4, bordeZ), smoothstep(0.35, 0.6, bordeN)).mul(float(1).sub(lejos));
        return mix(col, vec4(0.06, 0.05, 0.08, 1), e);
      });
      tuberia = new THREE.RenderPipeline(renderer);
      tuberia.outputNode = trazo();
    } catch (e) { console.warn('Sin trazo de dibujo:', e); tuberia = null; }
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
    gente.actualizar(dt, jugador);
    misiones.actualizar(dt, jugador);
    tiendas.actualizar(dt);
    mapa.actualizar(dt);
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
  window.REINA = { renderer, escena, camara, jugador, zona, tiendas, mapa, gente, misiones, locales: loc.lista, listo: true };
}

// Calle o plaza más cercana (de los nombres de OSM).
// Nubes de algodón: racimos de esferas blancas lejos, alrededor de la plaza.
function crearNubes() {
  const grupo = new THREE.Group();
  const geo = new THREE.IcosahedronGeometry(1, 3);
  const mat = new THREE.MeshToonNodeMaterial({ color: 0xffffff, fog: false });
  mat.emissive = new THREE.Color(0x9fb6c8);
  let s = 7; const r = () => (s = s * 16807 % 2147483647) / 2147483647;
  const lista = [];
  for (let i = 0; i < 26; i++) {
    const a = r() * Math.PI * 2, d = 700 + r() * 600, h = 160 + r() * 220, t = 40 + r() * 40;
    for (let k = 0; k < 6; k++) lista.push([Math.cos(a) * d + (k - 2.5) * t * 0.6, h + (k % 2) * t * 0.25 + (k === 2 || k === 3 ? t * 0.3 : 0), Math.sin(a) * d + (r() - 0.5) * t * 0.5, t * (0.45 + r() * 0.35)]);
  }
  const im = new THREE.InstancedMesh(geo, mat, lista.length);
  const m = new THREE.Matrix4();
  lista.forEach(([x, y, z, e], i) => { m.makeScale(e * 1.3, e * 0.8, e); m.setPosition(x, y, z); im.setMatrixAt(i, m); });
  im.computeBoundingSphere();
  grupo.add(im);
  return grupo;
}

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
