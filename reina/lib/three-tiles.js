// Puente entre 3d-tiles-renderer y nuestro three.js (versión WebGPU): añade lo que esa librería espera encontrar.
export * from './three.js';
// Solo se usa en comprobaciones «instanceof»: con WebGPURenderer nunca coincide.
export class WebGLRenderer {}
// Memoria aproximada de una geometría (para la caché de teselas).
export function estimateBytesUsed(g) {
  let n = 0;
  for (const k in g.attributes) { const a = g.getAttribute(k); n += a.count * a.itemSize * a.array.BYTES_PER_ELEMENT; }
  const i = g.getIndex(); if (i) n += i.count * i.itemSize * i.array.BYTES_PER_ELEMENT;
  return n;
}
