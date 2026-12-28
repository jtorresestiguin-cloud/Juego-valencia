// Edificios de OSM (con sus «building:part»: torres, cúpulas, naves) extruidos a su altura real.
// Fachadas procedurales sobre enlucido y sillería escaneados (Poly Haven): plantas, ventanas con molduras,
// persianas valencianas de librillo, balcones de forja, comercios en planta baja y medianeras ciegas.
// Los tejados llevan la ortofoto PNOA proyectada desde arriba: cada azotea tiene su color real.
import * as THREE from '../lib/three.js';
import { pbr, azar, dentro, centro, caja, Rejilla, mezclarGeometrias } from './util.js';

const { texture, attribute, uv, positionWorld, vec2, vec3, vec4, float, mix, step, smoothstep, fract, floor, abs, min, max, clamp, hash, normalMap, fwidth, luminance, sin } = THREE.TSL;

// Colores de fachada típicos de Ciutat Vella (lineales aproximados).
const PALETA = ['#e8dcc4', '#e3c99a', '#d9b48a', '#efe6d4', '#d6a77a', '#e6cfa8', '#c9a27e', '#f0e2c0', '#dcc6a6', '#b98d6a', '#e9d7b9', '#d8bfa0'].map(c => new THREE.Color(c));
const PERSIANAS = ['#3f5b3e', '#4c6a4a', '#5b4532', '#6e5a43', '#2f4a3a', '#7b6a55'].map(c => new THREE.Color(c));

function alturaUtil(b) { return b.h - b.base; }

export async function crearEdificios(zona, orto) {
  const [enlucido, sillar, teja] = await Promise.all([pbr('enlucido'), pbr('sillar'), pbr('teja')]);

  // Partes heredan el carácter histórico y el nombre del edificio que las contiene.
  const rejB = new Rejilla(25);
  for (const b of zona.edificios) { b.caja = caja(b.p); rejB.meter(b, b.caja); }
  for (const pt of zona.partes) {
    pt.caja = caja(pt.p);
    const [cx, cz] = centro(pt.p);
    for (const b of rejB.cerca(cx, cz)) if (dentro(cx, cz, b.p)) { pt.historico ||= b.historico; pt.nombre ||= b.nombre; pt.padre = b; break; }
  }
  const dibujar = [...zona.edificios.filter(b => !b.soloContorno), ...zona.partes];
  const rejD = new Rejilla(25);
  for (const b of dibujar) rejD.meter(b, b.caja);

  // ¿Hay otro volumen pegado a este lado y a esta altura? Entonces es medianera (pared ciega) o queda oculto.
  function tapado(b, x, z, y) {
    for (const o of rejD.cerca(x, z, 1)) {
      if (o === b) continue;
      if (y < o.base || y > o.h) continue;
      if (dentro(x, z, o.p)) return true;
    }
    return false;
  }

  const pos = [], nor = [], uvs = [], ven = [], dat = [], tin = [], lim = [], idx = [];
  const techos = { pos: [], uv: [], idx: [] };
  const balcones = [];
  let nv = 0;

  for (const b of dibujar) {
    const r = azar(b.id * 31 + 7);
    const hist = !!b.historico;
    const iglesia = /church|cathedral|chapel|basilica/.test(b.tipo || '') || /església|iglesia|catedral|basílica|parròquia/i.test(b.nombre || '');
    const hU = alturaUtil(b);
    if (hU < 1) continue;
    const plano = b.forma === 'flat' || !b.techo;
    const pretil = plano && hU > 4 ? 0.9 : 0;
    const yTecho = b.h - b.techo;
    const muroArriba = plano ? b.h : yTecho;

    // Parámetros de fachada por edificio.
    const planta = hist ? 4.6 + r() * 1.2 : 3.05 + r() * 0.45;
    const baja = b.base > 0.5 ? 0 : (hist ? 5.2 + r() * 1.5 : 3.9 + r() * 0.9);
    const anchoV = hist ? 1.3 + r() * 0.3 : 1.0 + r() * 0.25;
    const paso = hist ? 4.2 + r() * 1.6 : 2.7 + r() * 0.9;
    const conBalcones = !hist && r() < 0.78;
    const tinte = b.color && /^#|^[a-z]+$/i.test(b.color) ? safeColor(b.color) : (hist ? new THREE.Color('#d9c4a0') : PALETA[Math.floor(r() * PALETA.length)].clone());
    const persiana = PERSIANAS[Math.floor(r() * PERSIANAS.length)];
    const semilla = r();

    const p = b.p, n = p.length;
    for (let i = 0; i < n; i++) {
      const a = p[i], c = p[(i + 1) % n];
      const dx = c[0] - a[0], dz = c[1] - a[1];
      const L = Math.hypot(dx, dz);
      if (L < 0.05) continue;
      let nx = dz / L, nz = -dx / L;
      const mx = (a[0] + c[0]) / 2, mz = (a[1] + c[1]) / 2;
      if (dentro(mx + nx * 0.05, mz + nz * 0.05, p)) { nx = -nx; nz = -nz; }

      // Medianera: el centro del lado, un poco hacia fuera, cae dentro de otro volumen.
      const yPrueba = b.base + Math.min(4, hU * 0.5);
      const ocultoAbajo = tapado(b, mx + nx * 0.6, mz + nz * 0.6, yPrueba);
      const ocultoArriba = tapado(b, mx + nx * 0.6, mz + nz * 0.6, muroArriba - 1);
      if (ocultoAbajo && ocultoArriba && hU < 30) continue; // totalmente oculto

      // Ventanas solo en fachadas expuestas y lo bastante largas.
      const nVent = !ocultoAbajo && !iglesia ? Math.floor(L / paso) : 0;
      const pasoLado = nVent ? L / nVent : 0;
      const y0 = b.base, y1 = muroArriba;

      const base = nv;
      const quad = [[a[0], y0, a[1], 0], [c[0], y0, c[1], L], [c[0], y1, c[1], L], [a[0], y1, a[1], 0]];
      for (const [x, y, z, u] of quad) {
        pos.push(x, y, z); nor.push(nx, 0, nz); uvs.push(u, y);
        ven.push(pasoLado, planta, baja, anchoV);
        dat.push(semilla, hist ? 1 : 0, iglesia ? 1 : 0, conBalcones ? 1 : 0);
        tin.push(tinte.r, tinte.g, tinte.b, persiana.b); lim.push(y0, muroArriba - pretil, persiana.r, persiana.g);
        nv++;
      }
      // Sentido de los triángulos coherente con la normal hacia fuera.
      const fx = -dz, fz = dx; // (borde × arriba)
      if (fx * nx + fz * nz > 0) idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
      else idx.push(base, base + 2, base + 1, base, base + 3, base + 2);

      // Balcones en las ventanas de las plantas altas (los mismos huecos que dibuja el sombreador).
      if (conBalcones && nVent) {
        const nPlantas = Math.floor((muroArriba - pretil - 0.8 - (b.base + baja)) / planta);
        for (let k = 0; k < nPlantas; k++) {
          const y = b.base + baja + k * planta + 0.12;
          for (let w = 0; w < nVent; w++) {
            if (hash01(w * 17 + k * 131 + semilla * 1000) > 0.92) continue;
            const t = (w + 0.5) * pasoLado / L;
            balcones.push({ x: a[0] + dx * t + nx * 0.02, y, z: a[1] + dz * t + nz * 0.02, ang: Math.atan2(nx, nz), ancho: anchoV + 0.45 });
          }
        }
      }
    }

    // Techos: azotea plana, cúpula o pirámide (Micalet, campanarios).
    const yT = plano ? b.h - pretil : yTecho;
    if (plano) planoTecho(techos, p, yT);
    else if (b.forma === 'dome' || b.forma === 'onion') cupula(techos, p, yT, b.techo);
    else piramide(techos, p, yT, b.techo);
    if (pretil) planoTecho(techos, p, b.h); // remate del pretil (se ve desde lejos como borde)
  }

  // ---------- Material de fachada (TSL) ----------
  const V = attribute('ventana', 'vec4'), D = attribute('datos', 'vec4'), T = attribute('tinte', 'vec4'), Lm = attribute('limites', 'vec4');
  const u = uv().x, y = uv().y;
  const paso = V.x, planta = V.y, baja = V.z, anchoV = V.w;
  const hist = D.y, iglesia = D.z, balcon = D.w;
  const aa = max(fwidth(u), 0.002).mul(1.2);
  const cajaS = (d, medio) => float(1).sub(smoothstep(medio.sub(aa), medio.add(aa), abs(d)));

  const hayV = step(0.5, paso);
  const cu = u.div(max(paso, 0.01));
  const iu = floor(cu), xu = fract(cu).sub(0.5).mul(paso);
  const yy = y.sub(Lm.x).sub(baja);
  const iPlanta = floor(yy.div(planta)), fy = yy.sub(iPlanta.mul(planta));
  const arriba = step(0, yy).mul(step(y, Lm.y.sub(0.9)));
  const altoV = min(planta.mul(0.66), 2.35);
  const sueloV = mix(float(0.15), float(0.95), max(float(1).sub(balcon), hist)); // puerta balconera o ventana
  const enVentana = cajaS(xu, anchoV.mul(0.5)).mul(smoothstep(sueloV.sub(aa), sueloV.add(aa), fy)).mul(float(1).sub(smoothstep(sueloV.add(altoV).sub(aa), sueloV.add(altoV).add(aa), fy))).mul(arriba).mul(hayV);
  const enMarco = cajaS(xu, anchoV.mul(0.5).add(0.16)).mul(smoothstep(sueloV.sub(0.14), sueloV.sub(0.1), fy)).mul(float(1).sub(smoothstep(sueloV.add(altoV).add(0.16), sueloV.add(altoV).add(0.2), fy))).mul(arriba).mul(hayV).sub(enVentana).max(0);
  const rv = hash(iu.mul(17).add(iPlanta.mul(131)).add(D.x.mul(1000)));
  const cerrada = mix(rv.mul(0.85), float(1), step(rv, 0.3)); // fracción de persiana bajada
  const enPersiana = enVentana.mul(step(sueloV.add(altoV.mul(float(1).sub(cerrada))), fy)).mul(float(1).sub(hist));
  const lamas = mix(float(0.7), float(1.0), step(0.45, fract(fy.mul(13))));
  const colPersiana = vec3(Lm.z, Lm.w, T.w).mul(lamas);
  const rv2 = hash(rv.mul(91.7));
  const vidrio = mix(vec3(0.025, 0.03, 0.035), vec3(0.09, 0.07, 0.05), rv2.mul(0.6));

  // Planta baja: escaparates, portales y persianas metálicas de comercio.
  const enBaja = step(y, Lm.x.add(baja)).mul(step(0.5, baja)).mul(float(1).sub(iglesia));
  const anchoT = min(paso.mul(0.78), 2.7);
  const enTienda = cajaS(xu, anchoT.mul(0.5)).mul(step(0.12, y.sub(Lm.x))).mul(float(1).sub(smoothstep(baja.sub(0.95), baja.sub(0.9), y.sub(Lm.x)))).mul(enBaja).mul(hayV);
  const rt = hash(iu.mul(7.3).add(D.x.mul(333)));
  const metal = step(rt, 0.28);
  const colTienda = mix(mix(vec3(0.03, 0.03, 0.03), vec3(0.16, 0.11, 0.07), rt), vec3(0.33, 0.33, 0.32).mul(mix(float(0.75), float(1), step(0.5, fract(y.mul(9))))), metal);

  // Muro: enlucido teñido o sillería; zócalo de piedra; imposta entre plantas; cornisa; suciedad de calle.
  const uvM = vec2(u, y).div(3.2), uvS = vec2(u, y).div(4.5);
  const cE = texture(enlucido.color, uvM).rgb.div(vec3(...enlucido.media)).mul(T.xyz).mul(0.72);
  const cS = texture(sillar.color, uvS).rgb.div(vec3(...sillar.media)).mul(vec3(0.66, 0.56, 0.42));
  let muro = mix(cE, cS, hist);
  const zocalo = step(y.sub(Lm.x), 0.9).mul(float(1).sub(hist));
  muro = mix(muro, texture(sillar.color, uvS).rgb.div(vec3(...sillar.media)).mul(vec3(0.38, 0.34, 0.29)), zocalo);
  const imposta = float(1).sub(smoothstep(0.08, 0.12, abs(fy.sub(0.02)))).mul(arriba).mul(float(1).sub(hist)).mul(0.35);
  const cornisa = smoothstep(Lm.y.sub(0.75), Lm.y.sub(0.7), y).mul(float(1).sub(smoothstep(Lm.y.sub(0.35), Lm.y.sub(0.3), y)));
  muro = mix(muro, muro.mul(1.25).min(0.9), max(imposta, cornisa.mul(0.8)));
  const marco = mix(vec3(0.62, 0.58, 0.5), vec3(0.55, 0.47, 0.36), hist);
  const suciedad = mix(float(0.72), float(1), smoothstep(0, 3.5, y.sub(Lm.x)));
  const churretes = mix(float(0.92), float(1), smoothstep(0.2, 0.8, sin(u.mul(3.1).add(hash(iu).mul(6))).mul(0.5).add(0.5)));

  let color = muro.mul(suciedad).mul(churretes);
  color = mix(color, marco, enMarco);
  color = mix(color, vidrio, enVentana);
  color = mix(color, colPersiana, enPersiana);
  color = mix(color, colTienda, enTienda);
  const esVidrio = enVentana.sub(enPersiana).max(0).add(enTienda.mul(float(1).sub(metal))).min(1);

  const nE = texture(enlucido.normal, uvM), nS = texture(sillar.normal, uvS);
  const nMuro = mix(nE, nS, hist);
  const aE = texture(enlucido.arm, uvM), aS = texture(sillar.arm, uvS);

  const matMuro = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide });
  matMuro.colorNode = color;
  matMuro.normalNode = normalMap(mix(nMuro, vec4(0.5, 0.5, 1, 1), max(esVidrio, enPersiana)));
  matMuro.roughnessNode = mix(mix(aE.g, aS.g, hist).mul(0.95), float(0.06), esVidrio);
  matMuro.metalnessNode = float(0);
  // Oclusión en el fondo del hueco (la ventana está retranqueada respecto al muro).
  matMuro.aoNode = mix(float(1), float(0.55), enVentana.mul(float(1).sub(cajaS(xu, anchoV.mul(0.5).sub(0.08))))).mul(mix(aE.r, aS.r, hist));

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setAttribute('ventana', new THREE.Float32BufferAttribute(ven, 4));
  g.setAttribute('datos', new THREE.Float32BufferAttribute(dat, 4));
  g.setAttribute('tinte', new THREE.Float32BufferAttribute(tin, 4));
  g.setAttribute('limites', new THREE.Float32BufferAttribute(lim, 4));
  g.setIndex(idx);
  g.computeBoundingSphere();
  const muros = new THREE.Mesh(g, matMuro);
  muros.castShadow = muros.receiveShadow = true;
  muros.name = 'fachadas';

  // ---------- Tejados con la ortofoto real ----------
  const o = zona.orto;
  const uvOrto = vec2(positionWorld.x.sub(o.x0).div(o.x1 - o.x0), positionWorld.z.sub(o.z0).div(o.z1 - o.z0));
  const cO = texture(orto, uvOrto).rgb;
  const uvT = positionWorld.xz.div(2.2);
  const detT = texture(teja.color, uvT).rgb.div(vec3(...teja.media));
  const matTecho = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide });
  // La teja escaneada aporta relieve; el color sale de la foto aérea (ligeramente realzada).
  matTecho.colorNode = cO.mul(mix(vec3(1), detT.mul(0.5).add(0.5), 0.5)).mul(0.78);
  matTecho.normalNode = normalMap(texture(teja.normal, uvT), vec2(0.6, 0.6));
  matTecho.roughnessNode = float(0.85);
  matTecho.metalnessNode = float(0);
  const gt = new THREE.BufferGeometry();
  gt.setAttribute('position', new THREE.Float32BufferAttribute(techos.pos, 3));
  const uvT2 = new Float32Array(techos.pos.length / 3 * 2);
  for (let i = 0; i < uvT2.length / 2; i++) { uvT2[i * 2] = techos.pos[i * 3] / 2.2; uvT2[i * 2 + 1] = techos.pos[i * 3 + 2] / 2.2; }
  gt.setAttribute('uv', new THREE.BufferAttribute(uvT2, 2));
  gt.setIndex(techos.idx);
  gt.computeVertexNormals();
  const tejados = new THREE.Mesh(gt, matTecho);
  tejados.castShadow = tejados.receiveShadow = true;
  tejados.name = 'tejados';

  // ---------- Balcones: losa de piedra y barandilla de forja (instanciados) ----------
  const grupo = new THREE.Group();
  grupo.add(muros, tejados);
  if (balcones.length) grupo.add(...crearBalcones(balcones, sillar));
  console.log(`[Reina] ${dibujar.length} volúmenes, ${idx.length / 6} fachadas, ${balcones.length} balcones`);

  // Colisiones: contornos de todos los edificios a pie de calle.
  const obstaculos = [...zona.edificios, ...zona.partes.filter(pt => pt.base < 2.2)].map(b => b.p);
  return { grupo, obstaculos, dibujar };
}

function safeColor(c) { try { const k = new THREE.Color(c); return k; } catch { return new THREE.Color('#e3c99a'); } }
function hash01(n) { const s = Math.sin(n * 12.9898) * 43758.5453; return s - Math.floor(s); }

function planoTecho(t, p, y) {
  const contorno = p.map(([x, z]) => new THREE.Vector2(x, z));
  let tris;
  try { tris = THREE.ShapeUtils.triangulateShape(contorno, []); } catch { return; }
  const b = t.pos.length / 3;
  for (const [x, z] of p) t.pos.push(x, y, z);
  for (const [i, j, k] of tris) t.idx.push(b + i, b + j, b + k);
}

function cupula(t, p, y, alto) {
  const [cx, cz] = centro(p);
  const anillos = 7, b = t.pos.length / 3, n = p.length;
  for (let k = 0; k <= anillos; k++) {
    const a = (k / anillos) * Math.PI / 2, s = Math.cos(a), h = Math.sin(a) * alto;
    for (const [x, z] of p) t.pos.push(cx + (x - cx) * s, y + h, cz + (z - cz) * s);
  }
  for (let k = 0; k < anillos; k++) for (let i = 0; i < n; i++) {
    const a0 = b + k * n + i, a1 = b + k * n + (i + 1) % n, b0 = a0 + n, b1 = a1 + n;
    t.idx.push(a0, a1, b1, a0, b1, b0);
  }
}

function piramide(t, p, y, alto) {
  const [cx, cz] = centro(p);
  const b = t.pos.length / 3, n = p.length;
  for (const [x, z] of p) t.pos.push(x, y, z);
  t.pos.push(cx, y + alto, cz);
  for (let i = 0; i < n; i++) t.idx.push(b + i, b + (i + 1) % n, b + n);
}

function crearBalcones(lista, sillar) {
  const { texture, uv, vec3, float, step, fract, abs, max } = THREE.TSL;
  // Losa (1 × 0,12 × 0,55 m, se escala a lo ancho) y barandilla: frente + dos laterales.
  const losa = new THREE.BoxGeometry(1, 0.12, 0.55); losa.translate(0, 0.06, 0.275);
  const frente = new THREE.PlaneGeometry(1, 1); frente.translate(0, 0.62, 0.53);
  const izq = new THREE.PlaneGeometry(0.5, 1); izq.rotateY(Math.PI / 2); izq.translate(-0.5, 0.62, 0.28);
  const der = izq.clone(); der.translate(1, 0, 0);
  const baranda = mezclarGeometrias([frente, izq, der]);

  const matLosa = new THREE.MeshStandardNodeMaterial();
  matLosa.colorNode = texture(sillar.color, uv()).rgb.div(vec3(...sillar.media)).mul(vec3(0.55, 0.5, 0.44));
  matLosa.roughnessNode = float(0.8);

  // Forja: barrotes verticales cada 11 cm, pasamanos y travesaño inferior; el resto se descarta.
  const matFerro = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide, alphaTest: 0.5 });
  const fu = fract(uv().x.mul(9)), fv = uv().y;
  const barrote = step(abs(fu.sub(0.5)), 0.09);
  const marcos = max(step(0.93, fv), step(fv, 0.06));
  const voluta = step(abs(fv.sub(0.18)), 0.02);
  matFerro.colorNode = vec3(0.035, 0.035, 0.035);
  matFerro.opacityNode = max(max(barrote, marcos), voluta);
  matFerro.roughnessNode = float(0.45);
  matFerro.metalnessNode = float(0.6);

  const mL = new THREE.InstancedMesh(losa, matLosa, lista.length);
  const mF = new THREE.InstancedMesh(baranda, matFerro, lista.length);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(), v = new THREE.Vector3();
  lista.forEach((b, i) => {
    q.setFromEuler(e.set(0, b.ang, 0)); s.set(b.ancho, 1, 1); v.set(b.x, b.y, b.z);
    m.compose(v, q, s);
    mL.setMatrixAt(i, m); mF.setMatrixAt(i, m);
  });
  for (const x of [mL, mF]) { x.castShadow = true; x.receiveShadow = true; x.computeBoundingSphere(); }
  return [mL, mF];
}
