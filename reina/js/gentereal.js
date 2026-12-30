// Gente realista por la calle: los paseantes, vendedores y personajes de las misiones que están cerca del
// jugador se dibujan con avatares de Rocketbox animados; los lejanos no se dibujan.
import { persona, GENTE } from './realista.js';

export class GenteReal {
  constructor(escena, { max = 28, radio = 60 } = {}) {
    this.escena = escena; this.max = max; this.radio = radio;
    this.libres = new Map();      // nombre de avatar -> instancias sin usar
    this.cargando = new Map();    // nombre -> número de instancias pedidas
    this.uso = new Map();         // persona -> instancia
    this.t = 0;
  }

  // Avatar fijo para cada persona: los personajes de misión llevan el suyo; el resto, por sexo y al azar.
  avatar(p, i) {
    if (p.avatar) return p.avatar;
    const mujer = p.a.mujer || p.a.falda || p.a.estilo === 2;
    const l = mujer ? GENTE.mujeres : GENTE.hombres;
    return (p.avatar = p.a.avatar || l[(i * 7 + 3) % l.length]);
  }

  pedir(nombre) {
    const l = this.libres.get(nombre);
    if (l?.length) return l.pop();
    const n = this.cargando.get(nombre) || 0;
    if (n < 6) {   // como mucho 6 cargas a la vez por avatar
      this.cargando.set(nombre, n + 1);
      persona(nombre).then(x => {
        this.cargando.set(nombre, (this.cargando.get(nombre) || 1) - 1);
        x.obj.visible = false; this.escena.add(x.obj);
        if (!this.libres.has(nombre)) this.libres.set(nombre, []);
        this.libres.get(nombre).push(x);
      }).catch(e => console.warn('Avatar no disponible', nombre, e));
    }
    return null;
  }
  soltar(p) {
    const x = this.uso.get(p); if (!x) return;
    x.obj.visible = false; this.uso.delete(p);
    if (!this.libres.has(x.nombre)) this.libres.set(x.nombre, []);
    this.libres.get(x.nombre).push(x);
  }

  actualizar(dt, personas, jx, jz, camara) {
    this.t += dt;
    // Los más cercanos (y vivos) dentro del radio.
    const cand = [];
    personas.forEach((p, i) => {
      if (p.tipo === 'paseante' && !p.viva) return;
      const d = Math.hypot(p.x - jx, p.z - jz);
      if (d < this.radio) cand.push([d, p, i]);
    });
    cand.sort((a, b) => a[0] - b[0]);
    const quedan = new Set(cand.slice(0, this.max).map(c => c[1]));
    for (const p of [...this.uso.keys()]) if (!quedan.has(p)) this.soltar(p);
    const cx = camara.position.x, cz = camara.position.z;
    const fx = -Math.sin(camara.rotation.y), fz = -Math.cos(camara.rotation.y);
    for (const [d, p, i] of cand.slice(0, this.max)) {
      let x = this.uso.get(p);
      if (!x) { x = this.pedir(this.avatar(p, i)); if (!x) continue; this.uso.set(p, x); x.obj.visible = true; }
      x.obj.position.set(p.x, 0, p.z);
      x.obj.rotation.y = p.yaw;
      x.obj.scale.setScalar(Math.max(0.93, Math.min(1.06, p.a.escala || 1)));
      // Animación según lo que hace.
      if (p.tipo === 'paseante') {
        if (p._anda) x.poner('andar', 0.3, Math.max(0.6, Math.min(1.5, p.v / 1.3)));
        else x.poner('quieto', 0.4);
      } else if (p.tipo === 'vendedor' || p.tipo === 'npc') {
        if (p.saluda) {
          if (!p._saludoT) p._saludoT = this.t;
          x.poner(this.t - p._saludoT < 2.6 ? 'saludar' : 'hablar', 0.35);
        } else { p._saludoT = 0; x.poner('quieto', 0.5); }
      } else x.poner('quieto', 0.5);
      // Los que quedan detrás de la cámara o lejos se animan menos a menudo.
      const detras = (p.x - cx) * fx + (p.z - cz) * fz < -2;
      const salto = detras ? 4 : d > 30 ? 2 : 1;
      x._acum = (x._acum || 0) + dt;
      if (((this._tic = (this._tic || 0) + 1) % salto) === 0 || salto === 1) { x.actualizar(x._acum); x._acum = 0; }
    }
  }
}
