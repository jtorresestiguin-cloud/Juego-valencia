// Punto de entrada para empaquetar three.js (WebGPU + TSL) y los complementos que usa el prototipo.
export * from 'three/webgpu';
export * as TSL from 'three/tsl';
export { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
export { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js';
export { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
export { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
export { ao } from 'three/examples/jsm/tsl/display/GTAONode.js';
export { bloom } from 'three/examples/jsm/tsl/display/BloomNode.js';
export { smaa } from 'three/examples/jsm/tsl/display/SMAANode.js';
