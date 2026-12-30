// Clientes sentados en las terrazas: un grupo fijo de personajes Rocketbox que se reparte entre las sillas
// «ocupadas» más cercanas al jugador. Sentados con la postura de realista.js y charlando (o quietos).
import { persona, sentar, GENTE } from './realista.js';

const hashXZ = (x, z) => { const s = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453; return s - Math.floor(s); };

export class Clientela {
  constructor(escena, sillas, { max = 10, radio = 40 } = {}) {
    this.escena = escena; this.radio = radio; this.t = 9;
    // Algo más de la mitad de las sillas tienen a alguien (siempre las mismas).
    this.sillas = sillas.filter(s => hashXZ(s.x, s.z) < 0.55);
    this.pool = [];
    const nombres = [...GENTE.hombres, ...GENTE.mujeres];
    for (let i = 0; i < max; i++) {
      const n = nombres[(i * 7 + 3) % nombres.length];
      persona(n).then(p => {
        sentar(p);
        p.obj.visible = false; p.silla = null; p.ritmo = 0;
        this.escena.add(p.obj); this.pool.push(p);
      });
    }
  }
  actualizar(dt, jx, jz) {
    this.t += dt;
    if (this.t > 1 && this.pool.length) {
      this.t = 0;
      const r2 = this.radio * this.radio;
      const cerca = this.sillas.filter(s => (s.x - jx) ** 2 + (s.z - jz) ** 2 < r2)
        .sort((a, b) => ((a.x - jx) ** 2 + (a.z - jz) ** 2) - ((b.x - jx) ** 2 + (b.z - jz) ** 2)).slice(0, this.pool.length);
      const usadas = new Set(cerca);
      for (const p of this.pool) if (p.silla && !usadas.has(p.silla)) { p.silla = null; p.obj.visible = false; }
      const ocupadas = new Set(this.pool.map(p => p.silla).filter(Boolean));
      for (const s of cerca) {
        if (ocupadas.has(s)) continue;
        const p = this.pool.find(q => !q.silla); if (!p) break;
        p.silla = s; p.obj.visible = true;
        p.obj.position.set(s.x - Math.sin(s.ang) * 0.04, -0.45, s.z - Math.cos(s.ang) * 0.04);
        p.obj.rotation.y = s.ang;
        const h = hashXZ(s.z, s.x);
        const clip = h < 0.6 ? 'hablar' : 'quieto';
        p.poner(clip, 0, 0.7 + h * 0.5);
        if (p.acciones[clip]) p.acciones[clip].time = h * 5;
      }
    }
    for (const p of this.pool) if (p.silla) p.actualizar(dt);
  }
}
