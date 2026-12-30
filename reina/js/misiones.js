// Misiones: personajes que te hacen encargos por Ciutat Vella. Se habla con ellos con E (o tocando el aviso),
// la lista de tareas aparece en pantalla y en el mapa se marcan los sitios a los que hay que ir.
import * as THREE from '../lib/three.js';
import { toon } from './util.js';

const $ = id => document.getElementById(id);
const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export const MISIONES = [
  {
    id: 'paella', titulo: 'La paella de la tia Pepa', quien: 'Tia Pepa', lugar: [8, -14], yaw: Math.PI,
    aspecto: { piel: '#ffd90f', pelo: '#d8d8d8', estilo: 3, camisa: '#d64541', pantalon: '#2d4a7a', falda: true, delantal: true, gorra: false, gafas: true, montura: '#b08d57', barba: false, ribete: null, mangaLarga: false, antebrazo: '#ffd90f', parpado: true, labios: '#c4566a', escala: 0.92, mayor: true, gordo: 0.75, bolso: false, camara: false,
      avatar: 'Chef_Female_01', pielF: '#f4c9a8', mofletes: true, mejillasC: '#f0909a', pendientes: true, oroC: '#f4f1e8' },
    intro: '¡Bon dia! Hoy viene toda la familia a comer y me falta todo para la paella. ¿Me haces la compra en el Mercat Central? Apunta bien: pollo, conejo, bajoqueta y garrofó, tomate, azafrán y arroz bomba. ¡Y nada de chorizo, eh!',
    pista: 'El Mercat Central está al oeste, pasada la Plaça Redona: sigue el punto amarillo del mapa.',
    pide: [['pollastre', 'Pollo para paella'], ['conill', 'Conejo'], ['bajoqueta', 'Bajoqueta y garrofó'], ['tomaques', 'Tomates'], ['safra', 'Azafrán'], ['arros', 'Arroz bomba']],
    destino: [-280, 102],
    fin: '¡Ay, qué bien! Con esto sale una paella de las de antes, de leña y todo. Toma, por las molestias, y llévate una ración para el camino.',
    premio: { dinero: 25, item: ['paella_pepa', 'Ración de paella de la tia Pepa', '🥘', 80] },
  },
  {
    id: 'turista', titulo: 'Un turista despistado', quien: 'Hans, el turista', lugar: [-16, -508], yaw: 0,
    aspecto: { piel: '#ffd90f', pelo: '#e8c46a', estilo: 0, camisa: '#ff8a3d', pantalon: '#c7b28a', falda: false, gorra: false, gorraC: '#2f86c4', barba: true, gafas: false, ribete: null, mangaLarga: false, antebrazo: '#ffd90f', barbaC: '#c9a35a', escala: 1.06, gordo: 0.55, camara: true, bolso: false,
      avatar: 'Male_Adult_01', pielF: '#f9d6bf', sombrero: true, sombreroC: '#d9cf9f', bermudas: true, zapato: '#8a5a32', mofletes: true, mejillasC: '#f07a6a' },
    intro: 'Hello! Perdona, ¿hablas español? Un poquito yo también. Me he perdido y el móvil se ha quedado sin batería. ¿Me consigues un mapa de Ciutat Vella? En las librerías los venden. ¡Y una horchata, por favor, que hace mucho calor!',
    pista: 'Busca una librería para el mapa y una horchatería (o el puesto de horchata del Mercat).',
    pide: [['mapa', 'Mapa de Ciutat Vella'], ['orxata', 'Horchata']],
    fin: 'Danke! ¡Muchísimas gracias! Con este mapa ya sé llegar a la Llotja. Toma, una propina.',
    premio: { dinero: 15 },
  },
  {
    id: 'ruta', titulo: 'La ruta de los monumentos', quien: 'Lola, la guía', lugar: [36, -208], yaw: Math.PI / 2,
    aspecto: { piel: '#b5764a', pelo: '#2b1d14', estilo: 2, camisa: '#3aa36a', pantalon: '#1f2f55', falda: false, gorra: false, barba: false, gafas: true, montura: '#24222a', ribete: '#f6f1e4', mangaLarga: false, antebrazo: '#b5764a', labios: '#c4566a', escala: 0.97, gordo: -0.2, bolso: true, bolsoC: '#c0392b', camara: false,
      avatar: 'Female_Adult_09', mujer: true, coleta: true, pendientes: true, oroC: '#e2b33c', acreditacion: true },
    intro: 'Soy guía turística y estoy preparando una ruta nueva por Ciutat Vella. ¿Me ayudas a probarla? Pasa por el Micalet, la Llotja, el Mercat Central, la Plaça Redona y las Torres de Serranos, y vuelve a contarme qué tal.',
    pista: 'Los sitios que te faltan están marcados en amarillo en el mapa (tecla M).',
    visitas: [['Micalet', 15.7, -102.5, 16], ['Llotja de la Seda', -227, 2, 30], ['Mercat Central', -280, 102, 50], ['Plaça Redona', -68, 91, 14], ['Torres de Serranos', -19, -530, 26]],
    fin: '¡Perfecta! Has hecho la ruta entera. Te has ganado la insignia de guía honorario de Ciutat Vella.',
    premio: { dinero: 20, item: ['insignia', 'Insignia de guía de Ciutat Vella', '🏅', 0] },
  },
];

export class Misiones {
  constructor(escena, tiendas, buscarLibre) {
    this.ti = tiendas;
    const e = tiendas.estado;
    e.misiones ||= {};
    this.e = e.misiones;
    this.npcs = [];
    this.marcas = [];
    const matE = toon('#ffd23a');
    for (const m of MISIONES) {
      const sitio = buscarLibre(...m.lugar) || m.lugar;
      const npc = { mision: m, x: sitio[0], z: sitio[1], yaw: m.yaw, yaw0: m.yaw, nombre: m.quien, aspecto: m.aspecto };
      this.npcs.push(npc);
      // Marca «!» flotante sobre quien tiene un encargo.
      const marca = new THREE.Group();
      const palo = new THREE.Mesh(new THREE.CapsuleGeometry(0.07, 0.32, 3, 8), matE); palo.position.y = 0.3;
      const punto = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 8), matE); punto.position.y = 0.0;
      marca.add(palo, punto); marca.position.set(npc.x, 2.3, npc.z);
      escena.add(marca); this.marcas.push(marca);
      // Interacción a través del sistema de tiendas.
      tiendas.registrar({
        x: npc.x, z: npc.z, nx: 0, nz: 0, puerta: { x: npc.x, z: npc.z }, nombre: m.quien, subtitulo: m.titulo,
        aviso: 'Hablar con', abrir: () => this.dialogo(m),
      });
    }
    tiendas.acciones.aceptar = d => this.aceptar(d.id);
    tiendas.acciones.entregar = d => this.entregar(d.id);
    tiendas.alCambiar = () => this.pintar();
    this.t = 0;
    this.pintar();
  }

  // Personajes para la gente (posición y aspecto).
  especiales() { return this.npcs.map(n => ({ x: n.x, z: n.z, yaw: n.yaw, yaw0: n.yaw0, aspecto: n.aspecto })); }

  estadoDe(m) { return this.e[m.id]?.estado || 'nueva'; }
  tiene(id) { return (this.ti.estado.mochila[id]?.n || 0) > 0; }
  listo(m) {
    if (m.pide) return m.pide.every(([id]) => this.tiene(id));
    if (m.visitas) return m.visitas.every(([n]) => this.e[m.id]?.vistos?.[n]);
    return true;
  }

  dialogo(m) {
    const st = this.estadoDe(m);
    $('p-titulo').textContent = m.quien;
    $('p-sub').textContent = m.titulo;
    $('panel').style.setProperty('--color', '#e0703a');
    let html = '', boton = '';
    if (st === 'nueva') { html = `<p class="dialogo">«${esc(m.intro)}»</p>${this.lista(m)}<p class="nota">${esc(m.pista)}</p>`; boton = `<button class="grande" data-acc="aceptar" data-id="${m.id}">¡Cuenta conmigo!</button>`; }
    else if (st === 'activa' && this.listo(m)) { html = `<p class="dialogo">«¿Ya lo tienes todo? ¡A ver, a ver!»</p>${this.lista(m)}`; boton = `<button class="grande" data-acc="entregar" data-id="${m.id}">${m.pide ? 'Darle la compra' : 'Contarle la ruta'}</button>`; }
    else if (st === 'activa') { html = `<p class="dialogo">«Todavía te falta algo. ¡Ánimo!»</p>${this.lista(m)}<p class="nota">${esc(m.pista)}</p>`; }
    else html = `<p class="dialogo">«¡Gracias otra vez! Eres un sol.»</p>`;
    $('p-lista').innerHTML = html + (boton ? `<div class="acciones">${boton}</div>` : '');
    $('p-pie').innerHTML = `<kbd>Esc</kbd> salir`;
  }

  lista(m) {
    if (m.pide) return `<ul class="tareas">${m.pide.map(([id, n]) => `<li class="${this.tiene(id) ? 'hecho' : ''}">${this.tiene(id) ? '✔' : '○'} ${esc(n)}</li>`).join('')}</ul>`;
    if (m.visitas) return `<ul class="tareas">${m.visitas.map(([n]) => { const v = this.e[m.id]?.vistos?.[n]; return `<li class="${v ? 'hecho' : ''}">${v ? '✔' : '○'} ${esc(n)}</li>`; }).join('')}</ul>`;
    return '';
  }

  aceptar(id) {
    const m = MISIONES.find(x => x.id === id);
    this.e[id] = { estado: 'activa', vistos: {} };
    this.ti.guardar(); this.ti.brindis(`Nueva misión: ${m.titulo}`);
    this.ti.cerrar(); this.pintar();
  }

  entregar(id) {
    const m = MISIONES.find(x => x.id === id);
    if (!this.listo(m)) return;
    const mo = this.ti.estado.mochila;
    for (const [it] of m.pide || []) { mo[it].n--; if (!mo[it].n) delete mo[it]; }
    this.e[id].estado = 'hecha';
    this.ti.estado.dinero += m.premio.dinero || 0;
    if (m.premio.item) { const [iid, nombre, icono, energia] = m.premio.item; (mo[iid] ||= { n: 0, nombre, icono, energia }).n++; }
    this.ti.guardar(); this.ti.pintarHUD();
    $('p-lista').innerHTML = `<p class="dialogo">«${esc(m.fin)}»</p><p class="premio">¡Misión completada! +${m.premio.dinero} €${m.premio.item ? ` · ${m.premio.item[2]} ${esc(m.premio.item[1])}` : ''}</p>`;
    this.ti.brindis(`¡Misión completada: ${m.titulo}!`);
    this.pintar();
  }

  // Marcas para el mapa: quién tiene encargos y adónde hay que ir.
  puntos() {
    const out = [];
    for (const n of this.npcs) {
      const st = this.estadoDe(n.mision);
      if (st === 'nueva' || (st === 'activa' && this.listo(n.mision))) out.push({ x: n.x, z: n.z, color: '#ffd23a', texto: '!' });
      if (st === 'activa' && !this.listo(n.mision)) {
        if (n.mision.destino) out.push({ x: n.mision.destino[0], z: n.mision.destino[1], color: '#ffd23a' });
        for (const [nom, x, z] of n.mision.visitas || []) if (!this.e[n.mision.id]?.vistos?.[nom]) out.push({ x, z, color: '#ffd23a' });
      }
    }
    return out;
  }

  pintar() {
    const activas = MISIONES.filter(m => this.estadoDe(m) === 'activa');
    const caja = $('mision');
    if (!activas.length) { caja.hidden = true; return; }
    caja.hidden = false;
    caja.innerHTML = activas.map(m => `<div class="m"><b>${esc(m.titulo)}</b>${this.lista(m)}${this.listo(m) ? `<small>¡Vuelve con ${esc(m.quien)}!</small>` : ''}</div>`).join('');
  }

  actualizar(dt, jugador) {
    this.t += dt;
    this.npcs.forEach((n, i) => {
      const st = this.estadoDe(n.mision), mk = this.marcas[i];
      mk.visible = st === 'nueva' || (st === 'activa' && this.listo(n.mision));
      mk.position.y = 2.35 + Math.sin(this.t * 3 + i) * 0.08; mk.rotation.y = this.t * 1.8;
    });
    // Visitas de la ruta de monumentos.
    let cambio = false;
    for (const m of MISIONES) {
      if (!m.visitas || this.estadoDe(m) !== 'activa') continue;
      const v = this.e[m.id].vistos ||= {};
      for (const [nom, x, z, r] of m.visitas) if (!v[nom] && Math.hypot(jugador.pos.x - x, jugador.pos.z - z) < r) { v[nom] = true; cambio = true; this.ti.brindis(`Ruta: ${nom} ✔`); }
    }
    if (cambio) { this.ti.guardar(); this.pintar(); }
  }
}
