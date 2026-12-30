// Comprar en los locales: acércate a un escaparate o a un puesto del Mercat y pulsa E (o toca el aviso).
// Monedero, mochila y energía se guardan en el navegador. Comer y beber recupera energía; correr la gasta.
// En los cajeros automáticos se puede sacar dinero.
import { GRUPOS, surtido } from './catalogo.js';

const CLAVE = 'reina.partida.v1';
const SALUDOS = ['¡Bon dia! ¿Qué te pongo?', '¡Fresquito, fresquito!', '¿Qué va a ser hoy?', '¡Pruébalo, que está buenísimo!', '¡Mira qué género más bueno!', '¡Hoy lo tengo de oferta!'];
const $ = id => document.getElementById(id);
const euros = n => n.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €';
const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export class Tiendas {
  constructor(lista, jugador) {
    this.lista = lista; this.j = jugador;
    this.cerca = null; this.abierta = null;
    this.estado = this.cargar();
    // Rejilla sencilla para encontrar el local más próximo.
    this.celdas = new Map();
    for (const l of lista) this.registrar(l);
    this.acciones = {}; // acciones extra de los paneles (misiones)

    $('aviso').addEventListener('click', e => { e.stopPropagation(); if (this.cerca) this.abrir(this.cerca); });
    $('p-cerrar').addEventListener('click', e => { e.stopPropagation(); this.cerrar(); });
    $('b-mochila').addEventListener('click', e => { e.stopPropagation(); this.abierta === 'mochila' ? this.cerrar() : this.abrirMochila(); });
    $('panel').addEventListener('click', e => {
      e.stopPropagation();
      const b = e.target.closest('button[data-acc]'); if (!b) return;
      if (b.dataset.acc === 'comprar') this.comprar(b.dataset.id);
      if (b.dataset.acc === 'usar') this.usar(b.dataset.id);
      if (b.dataset.acc === 'sacar') this.sacar(+b.dataset.n);
      this.acciones[b.dataset.acc]?.(b.dataset);
    });
    addEventListener('keydown', e => {
      if (e.code === 'KeyE' && !this.abierta && this.cerca) this.abrir(this.cerca);
      else if (e.code === 'Escape' && this.abierta) this.cerrar();
      else if (e.code === 'KeyI') this.abierta === 'mochila' ? this.cerrar() : this.abrirMochila();
    });
    this.pintarHUD();
  }

  // Añade algo con lo que se puede interactuar (local, puesto o personaje).
  registrar(l) { const k = this.clave(l.puerta.x, l.puerta.z); (this.celdas.get(k) || this.celdas.set(k, []).get(k)).push(l); }

  clave(x, z) { return Math.floor(x / 8) * 100003 + Math.floor(z / 8); }

  cargar() {
    try { const s = JSON.parse(localStorage.getItem(CLAVE)); if (s && typeof s.dinero === 'number') return { energia: 100, mochila: {}, ...s }; } catch { /* sin partida */ }
    return { dinero: 40, energia: 100, mochila: {} };
  }
  guardar() { try { localStorage.setItem(CLAVE, JSON.stringify(this.estado)); } catch { /* modo privado */ } }

  pintarHUD() {
    $('dinero').textContent = euros(this.estado.dinero);
    const e = Math.max(0, Math.min(100, this.estado.energia));
    $('energia-barra').style.width = e + '%';
    $('energia-barra').style.background = e > 40 ? '#5fd35f' : e > 15 ? '#f2c443' : '#e8402f';
    const n = Object.values(this.estado.mochila).reduce((s, v) => s + v.n, 0);
    $('b-mochila').textContent = n ? `Mochila · ${n}` : 'Mochila';
  }

  brindis(t) {
    const b = $('brindis'); b.textContent = t; b.classList.add('ver');
    clearTimeout(this._tb); this._tb = setTimeout(() => b.classList.remove('ver'), 2200);
  }

  actualizar(dt) {
    const j = this.j;
    // Energía: correr cansa; andar casi nada.
    const v = Math.hypot(j.vel.x, j.vel.z);
    if (j.modo === 'pie') this.estado.energia -= dt * (v > 3.5 ? 0.9 : v > 0.5 ? 0.05 : 0);
    this.estado.energia = Math.max(0, this.estado.energia);
    j.puedeCorrer = this.estado.energia > 3;
    this._t = (this._t || 0) + dt;
    if (this._t > 0.25) {
      this._t = 0; this.pintarHUD();
      if (this.estado.energia < 3 && !this._avisoCansado) { this.brindis('¡Sin energía! Come o bebe algo para poder correr.'); this._avisoCansado = true; }
      if (this.estado.energia > 10) this._avisoCansado = false;
      if (Math.random() < 0.1) this.guardar();
    }
    // Local más cercano delante del jugador.
    let mejor = null, dmin = 2.4;
    if (j.modo === 'pie' && !j.coche && !this.abierta) {
      const p = j.pos;
      for (let i = -1; i <= 1; i++) for (let k = -1; k <= 1; k++) {
        for (const l of this.celdas.get(this.clave(p.x + i * 8, p.z + k * 8)) || []) {
          const d = Math.hypot(p.x - l.puerta.x, p.z - l.puerta.z);
          if (d < dmin && (p.x - l.x) * l.nx + (p.z - l.z) * l.nz > -0.3) { dmin = d; mejor = l; }
        }
      }
    }
    if (mejor !== this.cerca) {
      this.cerca = mejor;
      const a = $('aviso');
      if (mejor) {
        const g = GRUPOS[mejor.grupo] || GRUPOS.tienda;
        const verbo = mejor.aviso || (mejor.grupo === 'cajero' ? 'Usar' : mejor.clase === 'mercado' ? 'Comprar en' : 'Entrar en');
        a.innerHTML = `<kbd>E</kbd> ${verbo} <b>${esc(mejor.nombre)}</b> <small>${esc(mejor.subtitulo || g.titulo)}</small>`;
        a.hidden = false;
        a.classList.toggle('npc', !!mejor.abrir);
      } else a.hidden = true;
    }
  }

  pausar(si) {
    this.j.pausa = si;
    if (si) document.exitPointerLock?.();
  }

  abrir(l) {
    this.abierta = l; this.pausar(true);
    $('aviso').hidden = true;
    if (l.abrir) { l.abrir(); $('panel').hidden = false; return; }
    const g = GRUPOS[l.grupo] || GRUPOS.tienda;
    $('p-titulo').textContent = l.nombre;
    $('p-sub').textContent = l.clase === 'mercado' ? `${g.titulo} · «${SALUDOS[Math.floor(Math.random() * SALUDOS.length)]}»` : g.titulo;
    $('panel').style.setProperty('--color', g.color);
    this.pintarTienda();
    $('panel').hidden = false;
  }

  pintarTienda() {
    const l = this.abierta, D = this.estado.dinero;
    if (l.grupo === 'cajero') {
      $('p-lista').innerHTML = `<p class="nota">Saldo en la cartera: <b>${euros(D)}</b>. Puedes llevar hasta 200 € encima.</p>` +
        [10, 20, 50].map(n => `<div class="fila"><span class="ico">💶</span><span class="nom">Sacar ${n} €</span><button data-acc="sacar" data-n="${n}" ${D + n > 200 ? 'disabled' : ''}>Sacar</button></div>`).join('');
    } else {
      l._surtido ||= surtido(l);
      $('p-lista').innerHTML = l._surtido.map(it => `<div class="fila"><span class="ico">${it.icono}</span><span class="nom">${esc(it.nombre)}${it.energia ? ` <small>+${it.energia} energía</small>` : ''}</span><span class="pre">${euros(it.precio)}</span><button data-acc="comprar" data-id="${it.id}" ${it.precio > D ? 'disabled' : ''}>Comprar</button></div>`).join('');
    }
    $('p-pie').innerHTML = `Llevas <b>${euros(D)}</b> · <kbd>Esc</kbd> salir`;
  }

  comprar(id) {
    const it = this.abierta?._surtido?.find(x => x.id === id); if (!it) return;
    if (it.precio > this.estado.dinero) { this.brindis('No te llega. Busca un cajero automático 🏧'); return; }
    this.estado.dinero = Math.round((this.estado.dinero - it.precio) * 100) / 100;
    const m = this.estado.mochila[id] ||= { n: 0, nombre: it.nombre, icono: it.icono, energia: it.energia };
    m.n++;
    this.brindis(`Has comprado ${it.icono} ${it.nombre} en ${this.abierta.nombre}`);
    this.alCambiar?.();
    this.guardar(); this.pintarHUD(); this.pintarTienda();
  }

  sacar(n) {
    if (this.estado.dinero + n > 200) return;
    this.estado.dinero += n;
    this.brindis(`Has sacado ${n} € 💶`);
    this.guardar(); this.pintarHUD(); this.pintarTienda();
  }

  abrirMochila() {
    this.abierta = 'mochila'; this.pausar(true);
    $('p-titulo').textContent = 'Mochila';
    $('p-sub').textContent = 'Lo que has comprado';
    $('panel').style.setProperty('--color', '#3a6ea5');
    this.pintarMochila();
    $('panel').hidden = false;
  }

  pintarMochila() {
    const ent = Object.entries(this.estado.mochila).filter(([, v]) => v.n > 0);
    $('p-lista').innerHTML = ent.length ? ent.map(([id, v]) => `<div class="fila"><span class="ico">${v.icono}</span><span class="nom">${esc(v.nombre)} <small>× ${v.n}</small></span>${v.energia ? `<button data-acc="usar" data-id="${id}">${/agua|zumo|horchata|caf|refresc|té|granizado|cremaet|chocolate a la/i.test(v.nombre) ? 'Beber' : 'Comer'}</button>` : '<span class="pre">recuerdo</span>'}</div>`).join('')
      : '<p class="nota">Todavía no has comprado nada. Entra en algún local: hay más de 600 tiendas, bares y restaurantes reales de Ciutat Vella, y los puestos del Mercat Central.</p>';
    $('p-pie').innerHTML = `Energía <b>${Math.round(this.estado.energia)}</b> · Llevas <b>${euros(this.estado.dinero)}</b> · <kbd>I</kbd> o <kbd>Esc</kbd> cerrar`;
  }

  usar(id) {
    const v = this.estado.mochila[id]; if (!v || v.n < 1) return;
    v.n--; if (!v.n) delete this.estado.mochila[id];
    this.estado.energia = Math.min(100, this.estado.energia + v.energia);
    this.brindis(`¡Qué rico! ${v.icono} +${v.energia} de energía`);
    this.alCambiar?.();
    this.guardar(); this.pintarHUD(); this.pintarMochila();
  }

  cerrar() {
    this.abierta = null; $('panel').hidden = true; this.pausar(false);
    this.cerca = null; // se vuelve a calcular el aviso
  }
}
