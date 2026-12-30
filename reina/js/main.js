// Plaça de la Reina · prototipo en estilo de dibujos animados con la «receta Last Berm»:
// zona pequeña y muy cuidada + datos reales (OSM, PNOA, arbolado municipal) + monumentos modelados a medida
// + three.js con WebGPU (y WebGL2 de respaldo), sombreado de 3 tonos, trazo negro y cielo de dibujo.
import * as THREE from '../lib/three.js';
import { Rejilla, caja, dentro, fijarAnisotropia, fijarRealista } from './util.js';
import { crearSuelo } from './suelo.js';
import { crearEdificios } from './edificios.js';
import { crearVegetacion } from './vegetacion.js';
import { crearMobiliario } from './mobiliario.js';
import { Jugador } from './jugador.js';
import { crearMonumentos, excluidoDibujo as exD1, excluidoColision as exC1 } from './monumentos.js';
import { crearMonumentos2, excluidoDibujo2, excluidoColision2, poligonosMonumento2 } from './monumentos2.js';
import { crearLocales } from './locales.js';
import { crearExteriores } from './exteriores.js';
import { Clientela } from './clientela.js';
import { retratos } from './realista.js';
import { Tiendas } from './tienda.js';
import { Mapa } from './mapa.js';
import { Gente } from './personajes.js';
import { cargarPersona } from './persona3d.js';
import { crearGente2D } from './gente2d.js';
import { Misiones } from './misiones.js';
import { persona } from './realista.js';
import { GenteReal } from './gentereal.js';
import { Naranjas } from './naranjas.js';
import { Trafico } from './coches.js';
import { crearGoogle, recortarCerca } from './fotoreal.js';

const excluidoDibujo = b => exD1(b) || excluidoDibujo2(b);
const excluidoColision = b => exC1(b) || excluidoColision2(b);

const $ = id => document.getElementById(id);
const progreso = (t, f) => { $('cargando').textContent = t; $('progreso').style.width = `${Math.round(f * 100)}%`; };
const params = new URLSearchParams(location.search);
// Estilo: realista por defecto; ?dibujos para la versión de dibujos animados.
const REAL = !params.has('dibujos') && !params.has('3d') && !params.has('piezas') && !params.has('amarillo');
const calidad = params.get('q') || (matchMedia('(pointer: coarse)').matches ? 'media' : 'alta');

async function arrancar() {
  progreso('Encendiendo el motor', 0.05);
  const lienzo = $('lienzo');
  const renderer = new THREE.WebGPURenderer({ canvas: lienzo, antialias: true, forceWebGL: params.has('webgl') });
  await renderer.init();
  const webgpu = !!renderer.backend.isWebGPUBackend;
  renderer.setPixelRatio(Math.min(devicePixelRatio, calidad === 'alta' ? 2 : calidad === 'media' ? 1.5 : 1));
  renderer.setSize(innerWidth, innerHeight);
  fijarRealista(REAL);
  if (REAL) { renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.82; }
  else renderer.toneMapping = THREE.NoToneMapping; // colores de dibujo tal cual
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
  if (REAL) {
    // Cielo real (HDRI de Poly Haven): fondo, luz ambiente y reflejos; girado para que su sol coincida con el de las sombras.
    const cielo = await new THREE.HDRLoader().loadAsync('texturas/cielo/cielo_2k.hdr');
    cielo.mapping = THREE.EquirectangularReflectionMapping;
    escena.background = cielo; escena.environment = cielo;
    const giro = +(params.get('giroCielo') ?? -1.86);
    escena.backgroundRotation.y = escena.environmentRotation.y = giro;
    escena.environmentIntensity = 0.45; escena.backgroundIntensity = 1.0;
  } else escena.backgroundNode = mixT(v3(0.66, 0.85, 0.97), v3(0.2, 0.52, 0.92), sm(0.0, 0.55, altura));
  if (!REAL) escena.add(crearNubes());
  const dirSol = new THREE.Vector3(-0.55, 0.72, 0.42).normalize();

  const sol = new THREE.DirectionalLight(0xfff1dc, REAL ? 2.6 : 2.4);
  sol.castShadow = true;
  const tamSombra = calidad === 'alta' ? 4096 : 2048;
  sol.shadow.mapSize.set(tamSombra, tamSombra);
  const S = 110;
  Object.assign(sol.shadow.camera, { left: -S, right: S, top: S, bottom: -S, near: 1, far: 700 });
  sol.shadow.bias = -0.0004; sol.shadow.normalBias = 0.04; sol.shadow.radius = REAL ? 3 : 1;
  escena.add(sol, sol.target);
  // Sombras de color, no oscuras: hemisferio con suelo violeta y un relleno frío desde el lado contrario al sol.
  escena.add(REAL ? new THREE.HemisphereLight(0xdfe9f5, 0x9c8f7c, 0.35) : new THREE.HemisphereLight(0xe2ecff, 0xb6a8b8, 1.1));
  const relleno = new THREE.DirectionalLight(REAL ? 0xc8d4ea : 0xa9b8ff, REAL ? 0.0 : 0.35);
  relleno.position.set(-dirSol.x * 100, 60, -dirSol.z * 100);
  escena.add(relleno);
  escena.fog = REAL ? new THREE.Fog(0xb9cde3, 250, 1400) : new THREE.Fog(0xa8d8f8, 320, 1100);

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
  const loc = crearLocales(zona, fachadas, mon2.puestos, (x, z) => zonasMon.some(p => dentro(x, z, p)) || Math.hypot(x + 68.2, z - 91.3) < 28, REAL ? edif.bajos : []);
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

  // Exterior de los comercios: toldos, terrazas, pizarras y género en la acera (realista).
  const ext = REAL ? crearExteriores(loc.lista, zona, libre) : { postes: [] };
  if (REAL) escena.add(ext.grupo);
  const postes = [...ext.postes, ...mob.postes, ...mon.postes, ...mon2.postes, ...veg.troncos.map(t => ({ x: t.x, z: t.z, r: t.tipo === 2 ? 0.35 : 0.3 }))];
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

  // Ciudad fotorreal de Google a lo lejos (si hay clave de Cesium ion: ?ion=<token>, se recuerda en este navegador).
  if (params.get('ion')) localStorage.setItem('cesium', params.get('ion'));
  const ion = localStorage.getItem('cesium'), gk = params.get('gk');
  let google = null;
  if (REAL && (ion || gk) && !params.has('singoogle')) {
    google = crearGoogle(escena, zona, camara, renderer, { ion, gk });
    if (params.has('radio')) google.radio = +params.get('radio');
    for (const g of [suelo.malla, edif.grupo, mon.grupo, mon2.grupo, loc.grupo, veg.grupo, mob.grupo]) recortarCerca(g);
    escena.fog = new THREE.Fog(0xb9cde3, 600, 2800);
    $('creditosGoogle').hidden = false;
  }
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
  // Misiones desactivadas de momento (?misiones para recuperarlas: Pepa, Hans y Lola con sus encargos).
  const misiones = params.has('misiones') ? new Misiones(escena, tiendas, buscarLibre) : null;
  // Personajes: dibujos 2D por defecto; ?3d para el muñeco de Blender, ?piezas para las figuras simples.
  const usar2d = !REAL && !params.has('3d') && !params.has('piezas');
  const nGente = (calidad === 'alta' ? 110 : calidad === 'media' ? 70 : 40);
  const modelo = REAL || usar2d || params.has('piezas') ? null : await Promise.all([cargarPersona('modelos/persona.bin'), cargarPersona('modelos/persona_lejos.bin')])
    .catch(e => { console.warn('Personaje de Blender no disponible:', e); return null; });
  const dibujo = usar2d ? crearGente2D(nGente + mon2.puestos.length * 2 + 10, params.has('amarillo') ? 'amarillo' : 'familia') : null;
  const real = REAL ? new GenteReal(escena, { max: calidad === 'alta' ? 28 : calidad === 'media' ? 16 : 8 }) : null;
  const gente = new Gente(escena, zona, { modelo, dibujo, real, paseantes: calidad === 'alta' ? 110 : calidad === 'media' ? 70 : 40, puestos: mon2.puestos, especiales: misiones ? misiones.especiales() : [] });
  // Jugador visible en tercera persona y naranjas que recoger.
  let naranjas = null;
  if (REAL) {
    jugador.cuerpo = await persona(params.get('avatar') || 'Male_Adult_08');
    escena.add(jugador.cuerpo.obj);
    naranjas = new Naranjas(escena, zona, libre, { aviso: t => { tiendas.brindis(t); $('naranjas').textContent = `🍊 ${naranjas.cogidas} de ${naranjas.total}`; } });
    $('naranjas').hidden = false; $('naranjas').textContent = `🍊 0 de ${naranjas.total}`; $('minimapa').style.top = '112px';
  }
  // Clientes sentados en las terrazas cercanas.
  if (REAL) loc.retratar(renderer, retratos).catch(e => console.warn('retratos', e));
  const clientela = REAL && ext.items ? new Clientela(escena, ext.items.silla, { max: calidad === 'alta' ? 14 : calidad === 'media' ? 8 : 4 }) : null;
  const trafico = REAL ? new Trafico(escena, zona, jugador, renderer, { n: calidad === 'alta' ? 16 : calidad === 'media' ? 10 : 6, aviso: t => tiendas.brindis(t) }) : null;
  if (google && trafico) for (const c of trafico.coches) recortarCerca(c.obj);
  mapa.puntos = () => [...(misiones ? misiones.puntos() : []), ...(naranjas ? naranjas.puntos() : [])];

  progreso('Compilando sombreadores', 0.9);
  jugador.actualizar(0);
  await renderer.compileAsync(escena, camara);

  // Posproceso: trazo negro de dibujo donde cambia la profundidad o la orientación de las superficies.
  let tuberia = null;
  if (!REAL && !params.has('sintrazo')) {
    try {
      const { pass, mrt, normalView, output, uv, vec2, vec3, vec4, float, abs, max, min, dot, smoothstep, mix, clamp, screenSize, Fn, perspectiveDepthToViewZ, cameraNear, cameraFar, luminance, length, cos, sin, sqrt, pow, mx_noise_float, uniform } = THREE.TSL;
      const uPintura = uniform(1);
      // Tecla G: activar o quitar el filtro de colores planos para comparar.
      addEventListener('keydown', e => { if (e.code === 'KeyG' && !e.repeat) uPintura.value = 1 - uPintura.value; });
      const escenaPase = pass(escena, camara);
      const pintar = !params.has('sinpintura') && (calidad !== 'baja' || params.has('pintura'));
      escenaPase.setMRT(mrt(pintar ? { output, normal: normalView, pintable: float(1) } : { output, normal: normalView }));
      const colT = escenaPase.getTextureNode('output');
      const masc = pintar ? escenaPase.getTextureNode('pintable') : null;
      const nor = escenaPase.getTextureNode('normal');
      const profT = escenaPase.getTextureNode('depth');
      const prof = { sample: q => perspectiveDepthToViewZ(profT.sample(q).r, cameraNear, cameraFar).negate() };
      const grosor = float(Math.max(1, Math.round(renderer.getPixelRatio() * 0.9)));
      // Fondo «de colores planos» muy sutil: un Kuwahara pequeño (8 sectores, pincel redondo de ~2 px) que
      // solo aplana el ruido de las texturas en manchas de color limpias, como un fondo de dibujos animados.
      // Los bordes, ventanas y rótulos se conservan; los personajes no entran en el filtro.
      const radioPincel = float(2.0 * renderer.getPixelRatio());
      const fuerza = 0.6;
      const pintura = Fn(([p, z0]) => {
        const c0 = colT.sample(p).rgb;
        const rad = radioPincel.mul(mix(1.0, 0.6, smoothstep(15, 120, z0)));
        const px = vec2(1, 1).div(screenSize);
        const m = [], q = [], n = [];
        for (let k = 0; k < 8; k++) { m.push(c0); q.push(c0.mul(c0)); n.push(float(1)); }
        for (let k = 0; k < 16; k++) {
          const a = k * Math.PI / 8;
          const pq = p.add(vec2(Math.cos(a), Math.sin(a)).mul(rad).mul(px));
          const w = masc.sample(pq).r;
          const t = colT.sample(pq).rgb;
          const tc = t.mul(w), tq = t.mul(t).mul(w);
          if (k % 2 === 0) { const i = k / 2; m[i] = m[i].add(tc); q[i] = q[i].add(tq); n[i] = n[i].add(w); }
          else { const i0 = (k - 1) / 2, i1 = ((k + 1) / 2) % 8;
            m[i0] = m[i0].add(tc.mul(0.5)); q[i0] = q[i0].add(tq.mul(0.5)); n[i0] = n[i0].add(w.mul(0.5));
            m[i1] = m[i1].add(tc.mul(0.5)); q[i1] = q[i1].add(tq.mul(0.5)); n[i1] = n[i1].add(w.mul(0.5)); }
        }
        let acc = vec3(0, 0, 0), ws = float(0);
        for (let k = 0; k < 8; k++) {
          const mu = m[k].div(n[k]);
          const v = abs(q[k].div(n[k]).sub(mu.mul(mu)));
          const sd = sqrt(v.x.add(v.y).add(v.z));
          const w = float(1).div(float(1).add(pow(sd.mul(25), 8)));
          acc = acc.add(mu.mul(w)); ws = ws.add(w);
        }
        const c = acc.div(max(ws, 1e-5));
        return mix(c0, c, masc.sample(p).r.mul(uPintura).mul(fuerza));
      });
      const trazo = Fn(() => {
        const p = uv(), d = vec2(grosor, grosor).div(screenSize);
        const z0 = prof.sample(p);
        const col = pintar ? pintura(p, z0) : colT.sample(p).rgb;
        const w0 = float(1).div(z0);
        const n0 = nor.sample(p).xyz;
        // Tinta por segunda diferencia de 1/z (como en los fondos de anime): es cero en cualquier plano
        // por oblicuo que sea, así que solo dibuja siluetas y aristas de verdad, no el suelo rasante.
        let tinta = float(0), bordeN = float(0);
        for (const o of [[1, 0], [0, 1], [1, 1], [1, -1]]) {
          const dq = d.mul(vec2(o[0], o[1]));
          const wa = float(1).div(prof.sample(p.add(dq))), wb = float(1).div(prof.sample(p.sub(dq)));
          const c = wa.add(wb).sub(w0.mul(2)).div(w0);
          // Convexo (lado cercano de una silueta) entinta fuerte; las esquinas interiores, suave.
          tinta = max(tinta, max(smoothstep(0.03, 0.09, c.negate()), smoothstep(0.06, 0.2, c).mul(0.55)));
          bordeN = max(bordeN, float(1).sub(dot(n0, nor.sample(p.add(dq)).xyz)));
        }
        const lejos = smoothstep(250, 700, z0);
        const e = max(tinta, smoothstep(0.4, 0.7, bordeN).mul(0.85)).mul(float(1).sub(lejos));
        // Etalonaje de dibujo animado: más saturado, sombras hacia violeta, luces cálidas, negros levantados,
        // viñeta suave y un grano muy leve de película.
        let c = col;
        const l = luminance(c);
        c = mix(vec3(l, l, l), c, 1.2);
        c = c.add(vec3(0.006, 0.0, 0.015).mul(float(1).sub(smoothstep(0.05, 0.4, l))));
        c = c.mul(mix(vec3(1, 1, 1), vec3(1.03, 1.01, 0.97), smoothstep(0.55, 1.0, l)));
        c = c.mul(0.985).add(0.008);
        const v = length(p.sub(0.5).mul(vec2(1.0, 0.8)));
        c = c.mul(float(1).sub(smoothstep(0.5, 0.9, v).mul(0.08)));
        return vec4(mix(clamp(c, 0, 1), vec3(0.07, 0.05, 0.1), e), 1);
      });
      tuberia = new THREE.RenderPipeline(renderer);
      // Suavizado SMAA del resultado: líneas limpias, sin dientes ni trazos discontinuos.
      tuberia.outputNode = THREE.smaa ? THREE.smaa(trazo()) : trazo();
    } catch (e) { console.warn('Sin trazo de dibujo:', e); tuberia = null; }
  }

  // Realista: oclusión ambiental (rincones, portales y bajos de los coches) y un leve resplandor en los brillos.
  if (REAL && !params.has('sinpost') && calidad !== 'baja') {
    try {
      const { pass, mrt, output, normalView, vec4 } = THREE.TSL;
      const escenaPase = pass(escena, camara);
      escenaPase.setMRT(mrt({ output, normal: normalView }));
      const col = escenaPase.getTextureNode('output');
      const pasoAO = THREE.ao(escenaPase.getTextureNode('depth'), escenaPase.getTextureNode('normal'), camara);
      pasoAO.resolutionScale = calidad === 'alta' ? 0.5 : 0.35;
      pasoAO.radius.value = 1.2; pasoAO.thickness.value = 1.0; pasoAO.distanceExponent.value = 1.5;
      const oscurecido = vec4(col.rgb.mul(pasoAO.getTextureNode().r), 1);
      const brillo = THREE.bloom(oscurecido, 0.12, 0.4, 0.9);
      tuberia = new THREE.RenderPipeline(renderer);
      tuberia.outputNode = THREE.smaa ? THREE.smaa(oscurecido.add(brillo)) : oscurecido.add(brillo);
    } catch (e) { console.warn('Sin posproceso realista:', e); tuberia = null; }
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
    if (trafico) { trafico.actualizar(dt); trafico.camara(dt); }
    google?.actualizar(jugador.modo);
    gente.camara = camara; gente.altoPantalla = renderer.domElement.height;
    gente.actualizar(dt, jugador);
    misiones?.actualizar(dt, jugador);
    naranjas?.actualizar(dt, jugador.pos);
    clientela?.actualizar(dt, jugador.pos.x, jugador.pos.z);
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
    if (fpsT > 0.5) { $('fps').textContent = `${Math.round(fpsN / fpsT)} fps`; fpsN = 0; fpsT = 0; lugar.textContent = nombreLugar(zona, jugador.pos); if (google) $('creditosGoogle').textContent = google.creditos(); }
  });

  addEventListener('resize', () => { camara.aspect = innerWidth / innerHeight; camara.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); });
  window.REINA = { exteriores: ext, clientela, renderer, escena, camara, jugador, zona, tiendas, mapa, gente, misiones, naranjas, trafico, google, locales: loc.lista, listo: true };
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
