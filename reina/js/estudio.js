// Estudio: un solo personaje grande sobre fondo liso para revisar el modelo y sus animaciones.
// Parámetros: ?clip=quieto&yaw=0.5&cerca (cara) &webgl
import * as THREE from '../lib/three.js';
import { cargarPersona, mallaGente } from './persona3d.js';
import { aspectoAzar, REFERENCIA } from './personajes.js';

const params = new URLSearchParams(location.search);
const lienzo = document.getElementById('lienzo');
const renderer = new THREE.WebGPURenderer({ canvas: lienzo, antialias: true, forceWebGL: params.has('webgl') });
await renderer.init();
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.NoToneMapping;
const escena = new THREE.Scene();
escena.background = new THREE.Color('#7fc6e8');
const suelo = new THREE.Mesh(new THREE.CircleGeometry(3, 48), new THREE.MeshBasicNodeMaterial({ color: new THREE.Color('#9fd17a') }));
suelo.rotation.x = -Math.PI / 2; escena.add(suelo);
const camara = new THREE.PerspectiveCamera(30, innerWidth / innerHeight, 0.05, 50);
const lejos = params.has('lejos');
const modelo = await cargarPersona(lejos ? 'modelos/persona_lejos.bin' : 'modelos/persona.bin');
const vat = mallaGente([modelo], 1);
escena.add(vat.grupo);
const a = aspectoAzar(() => 0.5, REFERENCIA);
const bit = n => 2 ** modelo.grupos.indexOf(n);
let mascara = bit('siempre') + bit('pelo' + a.estilo) + bit('barba') + bit('gafas') + bit('parpado') + bit('ribete') + bit('boca');
const c = { piel: a.piel, camisa: a.camisa, ribete: a.ribete, pantalon: a.pantalon, zapato: a.zapato, pelo: a.pelo, barba: a.barbaC, gorra: a.camisa,
  antebrazo: a.antebrazo, blanco: '#ffffff', negro: '#121014', montura: '#121014', delantal: '#fbfaf4', bolso: '#7a4a25', lengua: '#c4453c' };
vat.colores(0, modelo.regiones.map(r => c[r] || '#ff00ff'));
let clip = params.get('clip') || 'quieto';
const ui = document.getElementById('clips');
for (const n of Object.keys(modelo.clips)) { const b = document.createElement('button'); b.textContent = n; b.onclick = () => clip = n; ui.append(b); }
let yaw = +(params.get('yaw') || 0.35), dist = params.has('cerca') ? 1.3 : 4.6, alto = params.has('cerca') ? 1.68 : 1.0;
let arr = null;
addEventListener('pointerdown', e => arr = e.clientX);
addEventListener('pointerup', () => arr = null);
addEventListener('pointermove', e => { if (arr !== null) { yaw -= (e.clientX - arr) * 0.01; arr = e.clientX; } });
addEventListener('wheel', e => { dist = Math.max(0.8, Math.min(8, dist * (1 + e.deltaY * 0.001))); alto = dist < 2 ? 1.65 : 1.0; });
addEventListener('resize', () => { renderer.setSize(innerWidth, innerHeight); camara.aspect = innerWidth / innerHeight; camara.updateProjectionMatrix(); });
const reloj = new THREE.Timer();
window.ESTUDIO = { listo: true, set: (o) => { if (o.clip) clip = o.clip; if (o.yaw !== undefined) yaw = o.yaw; if (o.dist) dist = o.dist; if (o.alto) alto = o.alto; } };
renderer.setAnimationLoop(() => {
  reloj.update(); const t = reloj.getElapsed();
  const [ini, n] = modelo.clips[clip];
  const f = ini + Math.floor(t * (clip === 'andar' ? 10 : 8)) % n;
  vat.empezar();
  vat.poner(0, 0, 0, 0, yaw, 1, f, mascara, a.gordo || 0);
  vat.subir();
  camara.position.set(0, alto + 0.05, dist); camara.lookAt(0, alto, 0);
  renderer.render(escena, camara);
});
