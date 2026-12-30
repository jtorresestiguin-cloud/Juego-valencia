// Naranjas escondidas por la Ciutat Vella: se recogen al pasar por encima. El marcador cuenta «n de 12».
import * as THREE from '../lib/three.js';
import { azar } from './util.js';

export class Naranjas {
  constructor(escena, zona, libre, { total = 12, aviso = () => {} } = {}) {
    this.aviso = aviso;
    const r = azar(2024);
    // Puntos repartidos por las calles con nombre, separados al menos 45 m entre sí y del punto de salida.
    const puntos = [];
    const calles = zona.calles.filter(c => c.nombre && c.p.length > 1);
    for (let intento = 0; intento < 4000 && puntos.length < total; intento++) {
      const c = calles[Math.floor(r() * calles.length)];
      const i = Math.floor(r() * (c.p.length - 1)), t = r();
      const x = c.p[i][0] + (c.p[i + 1][0] - c.p[i][0]) * t, z = c.p[i][1] + (c.p[i + 1][1] - c.p[i][1]) * t;
      if (Math.hypot(x, z) < 25 || Math.hypot(x, z) > 420) continue;
      if (!libre(x, z, 0.9)) continue;
      if (puntos.some(([a, b]) => Math.hypot(a - x, b - z) < 45)) continue;
      puntos.push([x, z, c.nombre]);
    }
    this.total = puntos.length;
    const fruta = new THREE.MeshStandardNodeMaterial({ color: '#ff8a00', roughness: 0.45, emissive: new THREE.Color('#ff6a00'), emissiveIntensity: 0.35 });
    const hoja = new THREE.MeshStandardNodeMaterial({ color: '#2f7d32', roughness: 0.6, side: THREE.DoubleSide });
    const anillo = new THREE.MeshBasicNodeMaterial({ color: '#ffb347', transparent: true, opacity: 0.55, depthWrite: false });
    const gF = new THREE.SphereGeometry(0.22, 24, 16), gH = new THREE.PlaneGeometry(0.16, 0.08), gA = new THREE.RingGeometry(0.42, 0.52, 32);
    gH.translate(0.08, 0, 0); gA.rotateX(-Math.PI / 2);
    this.lista = puntos.map(([x, z, calle]) => {
      const g = new THREE.Group();
      const f = new THREE.Mesh(gF, fruta); f.castShadow = true; f.scale.set(1, 0.92, 1);
      const h = new THREE.Mesh(gH, hoja); h.position.y = 0.21; h.rotation.z = 0.5;
      const a = new THREE.Mesh(gA, anillo); a.position.y = -0.88;
      g.add(f, h, a); g.position.set(x, 0.95, z);
      escena.add(g);
      return { g, x, z, calle, cogida: false };
    });
    this.cogidas = 0;
    this.t = 0;
  }
  actualizar(dt, pos) {
    this.t += dt;
    for (const n of this.lista) {
      if (n.cogida) continue;
      n.g.rotation.y = this.t * 1.6;
      n.g.position.y = 0.95 + Math.sin(this.t * 2.2 + n.x) * 0.08;
      if (Math.hypot(pos.x - n.x, pos.z - n.z) < 1.1) {
        n.cogida = true; n.g.visible = false; this.cogidas++;
        this.aviso(this.cogidas === this.total ? `¡Todas las naranjas! ${this.total} de ${this.total}` : `Naranja en ${n.calle} · ${this.cogidas} de ${this.total}`);
      }
    }
  }
  // Para el minimapa.
  puntos() { return this.lista.filter(n => !n.cogida).map(n => ({ x: n.x, z: n.z, color: '#ff8a00' })); }
}
