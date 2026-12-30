// Paseante en primera persona (o vista de dron): teclado y ratón, mando y pantalla táctil.
// Colisiones contra los contornos reales de los edificios y contra el mobiliario.
import * as THREE from '../lib/three.js';
import { Rejilla, caja } from './util.js';

export class Jugador {
  constructor(camara, dom, obstaculos, postes) {
    this.cam = camara; this.dom = dom;
    this.pos = new THREE.Vector3(0, 0, 0);
    this.yaw = 0; this.pitch = 0.02; // mirando al norte (−z)
    this.vel = new THREE.Vector3();
    this.modo = 'pie'; // 'pie' | 'dron'
    this.dron = { dist: 140, alto: 95, ang: 0 };
    this.teclas = new Set();
    this.toque = { mover: null, mirar: null, vx: 0, vz: 0 };
    this.paso = 0;
    // Cuerpo visible (avatar realista) y vista: 'tercera' (cámara detrás) o 'primera'.
    this.cuerpo = null; this.vista = 'tercera'; this.rumbo = 0; this.distCam = 3.4;

    // Segmentos de los edificios en una rejilla.
    this.rej = new Rejilla(10);
    for (const p of obstaculos) for (let i = 0; i < p.length; i++) {
      const a = p[i], b = p[(i + 1) % p.length];
      this.rej.meter([a[0], a[1], b[0], b[1]], caja([a, b]));
    }
    this.postes = new Rejilla(10);
    for (const s of postes) this.postes.meter(s, [s.x - s.r, s.z - s.r, s.x + s.r, s.z + s.r]);

    addEventListener('keydown', e => {
      this.teclas.add(e.code);
      if (e.code === 'KeyC' && !this.pausa) this.cambiarModo();
      if (e.code === 'KeyV' && !this.pausa && this.cuerpo) this.vista = this.vista === 'tercera' ? 'primera' : 'tercera';
    });
    addEventListener('keyup', e => this.teclas.delete(e.code));
    addEventListener('blur', () => this.teclas.clear());
    dom.addEventListener('click', () => { if (!this.esTactil && document.pointerLockElement !== dom) dom.requestPointerLock?.(); });
    addEventListener('mousemove', e => {
      if (document.pointerLockElement !== dom || this.pausa) return;
      this.ultimoRaton = performance.now();
      this.yaw -= e.movementX * 0.0022; this.pitch = THREE.MathUtils.clamp(this.pitch - e.movementY * 0.0022, -1.35, 1.35);
    });
    addEventListener('wheel', e => {
      if (this.modo === 'dron') this.dron.dist = THREE.MathUtils.clamp(this.dron.dist * (1 + Math.sign(e.deltaY) * 0.1), 30, 500);
      else this.distCam = THREE.MathUtils.clamp(this.distCam * (1 + Math.sign(e.deltaY) * 0.1), 1.8, 9);
    }, { passive: true });
    this.instalarTactil();
  }

  get esTactil() { return matchMedia('(pointer: coarse)').matches; }

  instalarTactil() {
    const d = this.dom;
    d.addEventListener('touchstart', e => {
      for (const t of e.changedTouches) {
        if (t.clientX < innerWidth * 0.45 && !this.toque.mover) this.toque.mover = { id: t.identifier, x: t.clientX, y: t.clientY };
        else if (!this.toque.mirar) this.toque.mirar = { id: t.identifier, x: t.clientX, y: t.clientY };
      }
      e.preventDefault();
    }, { passive: false });
    d.addEventListener('touchmove', e => {
      for (const t of e.changedTouches) {
        const m = this.toque.mover, l = this.toque.mirar;
        if (m && t.identifier === m.id) { this.toque.vx = THREE.MathUtils.clamp((t.clientX - m.x) / 55, -1, 1); this.toque.vz = THREE.MathUtils.clamp((t.clientY - m.y) / 55, -1, 1); }
        if (l && t.identifier === l.id) {
          this.yaw -= (t.clientX - l.x) * 0.005; this.pitch = THREE.MathUtils.clamp(this.pitch - (t.clientY - l.y) * 0.004, -1.3, 1.3);
          l.x = t.clientX; l.y = t.clientY;
        }
      }
      e.preventDefault();
    }, { passive: false });
    d.addEventListener('touchend', e => {
      for (const t of e.changedTouches) {
        if (this.toque.mover?.id === t.identifier) { this.toque.mover = null; this.toque.vx = this.toque.vz = 0; }
        if (this.toque.mirar?.id === t.identifier) this.toque.mirar = null;
      }
    });
  }

  cambiarModo() { this.modo = this.modo === 'pie' ? 'dron' : 'pie'; this.dron.ang = this.yaw; }

  colisionar(p, radio) {
    for (let it = 0; it < 3; it++) {
      for (const [ax, az, bx, bz] of this.rej.cerca(p.x, p.z, radio + 0.5)) {
        const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1;
        const t = Math.max(0, Math.min(1, ((p.x - ax) * dx + (p.z - az) * dz) / L2));
        const cx = ax + dx * t, cz = az + dz * t, ex = p.x - cx, ez = p.z - cz, d = Math.hypot(ex, ez);
        if (d < radio && d > 1e-6) { p.x = cx + ex / d * radio; p.z = cz + ez / d * radio; }
      }
      for (const s of this.postes.cerca(p.x, p.z, radio + 1)) {
        const ex = p.x - s.x, ez = p.z - s.z, d = Math.hypot(ex, ez), m = radio + s.r * 0.8;
        if (d < m && d > 1e-6) { p.x = s.x + ex / d * m; p.z = s.z + ez / d * m; }
      }
    }
  }

  actualizar(dt) {
    if (this.pausa) { this.teclas.clear(); this.toque.vx = this.toque.vz = 0; }
    if (this.coche) return; // conduciendo: el tráfico mueve el coche y la cámara (coches.js)
    const k = this.teclas;
    let f = (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) - (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0) - this.toque.vz;
    let l = (k.has('KeyD') ? 1 : 0) - (k.has('KeyA') ? 1 : 0) + this.toque.vx;
    if (k.has('ArrowLeft')) this.yaw += dt * 1.8;
    if (k.has('ArrowRight')) this.yaw -= dt * 1.8;
    for (const gp of this.pausa ? [] : navigator.getGamepads?.() || []) {
      if (!gp) continue;
      const z = a => Math.abs(a) < 0.15 ? 0 : a;
      l += z(gp.axes[0] || 0); f -= z(gp.axes[1] || 0);
      this.yaw -= z(gp.axes[2] || 0) * dt * 2.4; this.pitch = THREE.MathUtils.clamp(this.pitch - z(gp.axes[3] || 0) * dt * 1.8, -1.3, 1.3);
    }
    const corre = (k.has('ShiftLeft') || k.has('ShiftRight')) && this.puedeCorrer !== false;
    const vmax = this.modo === 'dron' ? 22 : corre ? 6.5 : 2.0;
    const sy = Math.sin(this.yaw), cy = Math.cos(this.yaw);
    const objetivo = new THREE.Vector3(-sy * f + cy * l, 0, -cy * f - sy * l);
    if (objetivo.lengthSq() > 1) objetivo.normalize();
    objetivo.multiplyScalar(vmax);
    this.vel.lerp(objetivo, 1 - Math.exp(-dt * 8));
    this.pos.addScaledVector(this.vel, dt);
    if (this.modo === 'pie') this.colisionar(this.pos, 0.35);

    const rapidez = Math.hypot(this.vel.x, this.vel.z);
    this.paso += rapidez * dt * 1.9;
    const balanceo = this.modo === 'pie' ? Math.sin(this.paso * 2) * 0.035 * Math.min(1, rapidez / 1.6) : 0;

    const cuerpo = this.cuerpo;
    if (cuerpo) {
      cuerpo.obj.visible = this.modo === 'dron' || this.vista === 'tercera';
      cuerpo.obj.position.set(this.pos.x, 0, this.pos.z);
      // El cuerpo gira hacia donde anda; quieto, mantiene el rumbo.
      if (rapidez > 0.25) {
        const obj = Math.atan2(this.vel.x, this.vel.z);
        let d = obj - this.rumbo; d = Math.atan2(Math.sin(d), Math.cos(d));
        this.rumbo += d * Math.min(1, dt * 10);
      }
      cuerpo.obj.rotation.y = this.rumbo;
      if (rapidez > 3.2) cuerpo.poner('correr', 0.25, Math.min(1.5, rapidez / 4.6));
      else if (rapidez > 0.25) cuerpo.poner('andar', 0.25, Math.max(0.7, Math.min(1.4, rapidez / 1.5)));
      else cuerpo.poner('quieto', 0.35);
      cuerpo.actualizar(dt);
    }
    if (this.modo === 'pie' && cuerpo && this.vista === 'tercera') {
      // Cámara detrás del hombro: gira con el ratón y se acerca si una pared se interpone.
      const p = THREE.MathUtils.clamp(this.pitch, -0.75, 0.55);
      const ox = this.pos.x, oz = this.pos.z, oy = 1.62;
      const hx = -Math.sin(this.yaw) * Math.cos(p), hz = -Math.cos(this.yaw) * Math.cos(p), hy = Math.sin(p);
      let d = this.distCam;
      const tx = ox - hx * d, tz = oz - hz * d;
      for (const [ax, az, bx, bz] of this.rej.cerca((ox + tx) / 2, (oz + tz) / 2, d / 2 + 1)) {
        const t = cruce(ox, oz, tx, tz, ax, az, bx, bz);
        if (t !== null) d = Math.min(d, Math.max(0.6, t * d - 0.35));
      }
      this.cam.position.set(ox - hx * d + Math.cos(this.yaw) * 0.35, Math.max(0.4, oy - hy * d + 0.18), oz - hz * d - Math.sin(this.yaw) * 0.35);
      this.cam.rotation.set(p, this.yaw, 0, 'YXZ');
    } else if (this.modo === 'pie') {
      this.cam.position.set(this.pos.x, 1.66 + balanceo, this.pos.z);
      this.cam.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
    } else {
      this.dron.ang += (this.yaw - this.dron.ang) * Math.min(1, dt * 3);
      const d = this.dron.dist, a = this.dron.ang, h = d * 0.68;
      this.cam.position.set(this.pos.x + Math.sin(a) * d, h, this.pos.z + Math.cos(a) * d);
      this.cam.lookAt(this.pos.x, 8, this.pos.z);
    }
  }
}

// Cruce de dos segmentos en el plano: fracción a lo largo del primero, o null si no se cruzan.
function cruce(ax, az, bx, bz, cx, cz, dx, dz) {
  const rx = bx - ax, rz = bz - az, sx = dx - cx, sz = dz - cz, den = rx * sz - rz * sx;
  if (Math.abs(den) < 1e-9) return null;
  const t = ((cx - ax) * sz - (cz - az) * sx) / den, u = ((cx - ax) * rz - (cz - az) * rx) / den;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? t : null;
}
