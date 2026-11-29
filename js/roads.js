'use strict';
// ---------- Grafo de calles reales (tráfico y peatones) ----------
// Cada grafo tiene nodos (cruces) y aristas (tramos de calle entre cruces).
class RoadGraph {
  constructor(roads, accept, sideFn) {
    this.nodes = []; this.edges = []; this.grid = new Map(); this.GS = 100;
    const key = (x, z) => x + ',' + z;
    const count = new Map();
    const ways = roads.filter(accept);
    for (const w of ways) for (let i = 5; i < w.length; i += 2) { const k = key(w[i], w[i + 1]); count.set(k, (count.get(k) || 0) + 1); }
    const nodeOf = new Map();
    const node = (x, z) => { const k = key(x, z); let n = nodeOf.get(k); if (n === undefined) { n = this.nodes.length; nodeOf.set(k, n); this.nodes.push({ x: x / 10, z: z / 10, out: [] }); } return n; };
    for (const w of ways) {
      const cls = w[0], ow = w[1], width = w[2] / 10, name = w[3];
      const n = (w.length - 5) / 2; if (n < 2) continue;
      let start = 0;
      for (let i = 1; i < n; i++) {
        const x = w[5 + i * 2], z = w[6 + i * 2];
        if (i === n - 1 || count.get(key(x, z)) > 1) {
          const pts = [];
          for (let k = start; k <= i; k++) pts.push(w[5 + k * 2] / 10, w[6 + k * 2] / 10);
          let len = 0; for (let k = 2; k < pts.length; k += 2) len += Math.hypot(pts[k] - pts[k - 2], pts[k + 1] - pts[k - 1]);
          if (len > 0.5) {
            const a = node(w[5 + start * 2], w[6 + start * 2]), b = node(x, z);
            const e = { pts, len, cls, w: width, ow, name, a, b, side: sideFn ? sideFn(cls, width, ow) : 0, id: this.edges.length };
            this.edges.push(e);
            if (ow !== -1) this.nodes[a].out.push({ e, dir: 1 });
            if (ow !== 1) this.nodes[b].out.push({ e, dir: -1 });
            const mx = pts[Math.floor(pts.length / 4) * 2], mz = pts[Math.floor(pts.length / 4) * 2 + 1];
            const gk = Math.floor(mx / this.GS) + ',' + Math.floor(mz / this.GS);
            if (!this.grid.has(gk)) this.grid.set(gk, []); this.grid.get(gk).push(e);
          }
          start = i;
        }
      }
    }
  }
  // Tramos cuyo punto medio está entre minR y maxR de (x,z)
  edgesNear(x, z, minR, maxR, filter) {
    const out = [], c = Math.ceil(maxR / this.GS), gx = Math.floor(x / this.GS), gz = Math.floor(z / this.GS);
    for (let i = gx - c; i <= gx + c; i++) for (let j = gz - c; j <= gz + c; j++) {
      const a = this.grid.get(i + ',' + j); if (!a) continue;
      for (const e of a) {
        const d = Math.hypot(e.pts[0] - x, e.pts[1] - z);
        if (d >= minR && d <= maxR && (!filter || filter(e))) out.push(e);
      }
    }
    return out;
  }
  randomEdgeNear(x, z, minR, maxR, filter) {
    const list = this.edgesNear(x, z, minR, maxR, filter);
    if (!list.length) return null;
    // ponderar por longitud
    let tot = 0; for (const e of list) tot += e.len;
    let r = Math.random() * tot; for (const e of list) { r -= e.len; if (r <= 0) return e; }
    return list[list.length - 1];
  }
}
function edgePt(e, dir, i) { const n = e.pts.length / 2; const k = dir > 0 ? i : n - 1 - i; return [e.pts[k * 2], e.pts[k * 2 + 1]]; }
function edgeN(e) { return e.pts.length / 2; }

// Agente que recorre el grafo (coche o peatón)
class RouteFollower {
  constructor(graph) { this.g = graph; this.e = null; }
  place(e, dir, t) { // t en [0,1] a lo largo del tramo
    this.e = e; this.dir = dir; const n = edgeN(e);
    const i = Math.max(1, Math.min(n - 1, Math.floor(t * (n - 1)) + 1));
    this.i = i; const a = edgePt(e, dir, i - 1), b = edgePt(e, dir, i);
    const f = t * (n - 1) - (i - 1), cf = clamp(f, 0, 1);
    const off = this.offset();
    const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1;
    return { x: lerp(a[0], b[0], cf) - dz / l * off, z: lerp(a[1], b[1], cf) + dx / l * off, h: Math.atan2(dx, dz) };
  }
  offset() { return this.e.side * (this.sideSign || 1); }
  // punto objetivo actual (con desplazamiento lateral a la derecha)
  target() {
    const e = this.e, a = edgePt(e, this.dir, this.i - 1), b = edgePt(e, this.dir, this.i);
    const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1, off = this.offset();
    return { x: b[0] - dz / l * off, z: b[1] + dx / l * off, last: this.i >= edgeN(e) - 1 };
  }
  // avanza al siguiente punto; devuelve false si no hay salida
  advance(towards) {
    if (this.i < edgeN(this.e) - 1) { this.i++; return true; }
    const nodeIdx = this.dir > 0 ? this.e.b : this.e.a, node = this.g.nodes[nodeIdx];
    let opts = node.out.filter(o => o.e !== this.e);
    if (!opts.length) opts = node.out;
    if (!opts.length) { this.dir = -this.dir; this.i = 1; return true; } // calle sin salida: media vuelta
    let pickd;
    if (towards) {
      let best = 1e12;
      for (const o of opts) { const p = edgePt(o.e, o.dir, edgeN(o.e) - 1); const s = Math.hypot(p[0] - towards.x, p[1] - towards.z) + Math.random() * 20; if (s < best) { best = s; pickd = o; } }
    } else {
      // preferir seguir recto o calles importantes
      const prev = edgePt(this.e, this.dir, edgeN(this.e) - 2), cur = edgePt(this.e, this.dir, edgeN(this.e) - 1);
      const h0 = Math.atan2(cur[0] - prev[0], cur[1] - prev[1]);
      let tot = 0; const ws = opts.map(o => { const p = edgePt(o.e, o.dir, 1); const h1 = Math.atan2(p[0] - cur[0], p[1] - cur[1]); const straight = 1 - Math.abs(angDiff(h0, h1)) / Math.PI; const w = 0.3 + straight * 1.2 + (o.e.cls <= 2 ? 0.6 : 0); tot += w; return w; });
      let r = Math.random() * tot; pickd = opts[opts.length - 1]; for (let k = 0; k < opts.length; k++) { r -= ws[k]; if (r <= 0) { pickd = opts[k]; break; } }
    }
    this.e = pickd.e; this.dir = pickd.dir; this.i = 1;
    return true;
  }
}
