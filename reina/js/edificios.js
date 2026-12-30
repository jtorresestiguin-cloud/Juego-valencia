// Edificios de OSM (con sus «building:part»: torres, cúpulas, naves) extruidos a su altura real,
// en estilo de dibujos animados: fachadas de colores planos con ventanas, persianas valencianas,
// balcones de forja, comercios en planta baja y medianeras ciegas, todo con trazo negro dibujado.
// El color del tejado (teja o azotea) se decide mirando la ortofoto PNOA real.
import * as THREE from '../lib/three.js';
import { azar, dentro, centro, caja, Rejilla, mezclarGeometrias, toon, esRealista, texturaPH, MEDIA_PH } from './util.js';

const { texture, attribute, uv, positionWorld, cameraPosition, vec2, vec3, float, mix, step, smoothstep, fract, floor, abs, min, max, hash, fwidth, luminance, normalMap, mx_noise_float } = THREE.TSL;

// Paleta de fachadas de dibujo: colores vivos inspirados en Ciutat Vella.
const PALETA = ['#f2c46d', '#f4a582', '#f7dc9c', '#e98f6f', '#f6e7c8', '#9fd3c7', '#f3b5b8', '#e8c07d', '#c9e4a6', '#f9d48b', '#d7b7e8', '#f0a868'].map(c => new THREE.Color(c));
const PERSIANAS = ['#2f8a4e', '#3a9d5d', '#22764a', '#8a5a33', '#2b6f8f', '#7a4b2a'].map(c => new THREE.Color(c));

function alturaUtil(b) { return b.h - b.base; }

export async function crearEdificios(zona, orto, excluir = () => false, sinColision = () => false) {
  // ¿Teja o azotea? Se mira la foto aérea real dentro de la planta de cada edificio (color rojizo = teja).
  const muestra = await muestreadorOrto(zona.orto);
  const esTeja = p => {
    const [cx, cz] = centro(p); let r = 0, g = 0;
    const pts = [[cx, cz], ...p.map(([x, z]) => [cx + (x - cx) * 0.55, cz + (z - cz) * 0.55])];
    for (const [x, z] of pts) { const c = muestra(x, z); r += c[0]; g += c[1]; }
    return r / Math.max(g, 1) > 1.12;
  };

  // Partes heredan el carácter histórico y el nombre del edificio que las contiene.
  const rejB = new Rejilla(25);
  for (const b of zona.edificios) { b.caja = caja(b.p); rejB.meter(b, b.caja); }
  for (const pt of zona.partes) {
    pt.caja = caja(pt.p);
    const [cx, cz] = centro(pt.p);
    for (const b of rejB.cerca(cx, cz)) if (dentro(cx, cz, b.p)) { pt.historico ||= b.historico; pt.nombre ||= b.nombre; pt.padre = b; break; }
  }
  const dibujar = [...zona.edificios.filter(b => !b.soloContorno), ...zona.partes].filter(b => !excluir(b));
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
  const techos = { pos: [], clase: [], idx: [] };
  const balcones = [], huecos = [], cornisas = [], bajos = [];
  const tan = [];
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
    const tinte = hist ? new THREE.Color('#e6b56a') : PALETA[Math.floor(r() * PALETA.length)].clone();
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
      const nVent = !ocultoAbajo ? Math.floor(L / (iglesia ? 6.5 : paso)) : 0;
      const pasoLado = nVent ? L / nVent : 0;
      const y0 = b.base, y1 = muroArriba;

      const base = nv;
      const quad = [[a[0], y0, a[1], 0], [c[0], y0, c[1], L], [c[0], y1, c[1], L], [a[0], y1, a[1], 0]];
      for (const [x, y, z, u] of quad) {
        pos.push(x, y, z); nor.push(nx, 0, nz); uvs.push(u, y); tan.push(dx / L, dz / L);
        ven.push(pasoLado, planta, baja, anchoV);
        dat.push(semilla, hist ? 1 : 0, iglesia ? 1 : 0, conBalcones ? 1 : 0);
        tin.push(tinte.r, tinte.g, tinte.b, persiana.b); lim.push(y0, muroArriba - pretil, persiana.r, persiana.g);
        nv++;
      }
      // Sentido de los triángulos coherente con la normal hacia fuera.
      const fx = -dz, fz = dx; // (borde × arriba)
      if (fx * nx + fz * nz > 0) idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
      else idx.push(base, base + 2, base + 1, base, base + 3, base + 2);

      // Huecos de planta baja (los comercios que dibuja el sombreador), para poner tiendas abiertas encima.
      if (nVent && baja >= 3.5 && !iglesia && !hist) {
        const anchoT = Math.min(pasoLado * 0.78, 2.7), altoT = baja - 1.0;
        for (let w = 0; w < nVent; w++) {
          const t = (w + 0.5) * pasoLado / L;
          bajos.push({ x: a[0] + dx * t, z: a[1] + dz * t, nx, nz, w: anchoT, h: altoT + 0.1, y0: b.base, r: hash01(w * 13.7 + semilla * 4321) });
        }
      }
      // Cornisa en relieve en lo alto de la fachada (misma altura que la dibujada).
      if (!ocultoAbajo && L > 1.5) cornisas.push({ x: mx, z: mz, y: muroArriba - pretil - 0.55, ang: Math.atan2(nx, nz), largo: L + 0.3, hist });
      // Recercados de piedra alrededor de cada ventana alta (mismos huecos que el sombreador).
      if (nVent && !iglesia) {
        const altoVv = Math.min(planta * 0.66, 2.35), lim = muroArriba - pretil - 0.9;
        const suelo = (!conBalcones || hist) ? 0.95 : 0.15;
        for (let k = 0; ; k++) {
          const yv = b.base + baja + k * planta + suelo;
          if (yv + altoVv > lim) break;
          for (let w = 0; w < nVent; w++) {
            const t = (w + 0.5) * pasoLado / L;
            const conB = conBalcones && !hist && hash01(w * 17 + k * 131 + semilla * 1000) <= 0.92;
            huecos.push({ x: a[0] + dx * t, y: yv, z: a[1] + dz * t, ang: Math.atan2(nx, nz), ancho: anchoV, alto: altoVv, alfeizar: !conB, hist, color: persiana, semilla: hash01(w * 7.7 + k * 53 + semilla * 777) });
          }
        }
      }
      // Balcones en las ventanas de las plantas altas (los mismos huecos que dibuja el sombreador).
      if (conBalcones && nVent && !iglesia) {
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
    if (plano) planoTecho(techos, p, yT, esTeja(p) ? 3 : 0);
    else if (b.forma === 'dome' || b.forma === 'onion') cupula(techos, p, yT, b.techo);
    else piramide(techos, p, yT, b.techo);
  }

  // ---------- Material de fachada de dibujo (TSL) ----------
  const V = attribute('ventana', 'vec4'), D = attribute('datos', 'vec4'), T = attribute('tinte', 'vec4'), Lm = attribute('limites', 'vec4');
  const u = uv().x, y = uv().y;
  const paso = V.x, planta = V.y, baja = V.z, anchoV = V.w;
  const hist = D.y, iglesia = D.z, balcon = D.w;
  const aa = max(fwidth(u), 0.003);
  // Caja suave (antialias) y su trazo: una línea negra de ~6 cm en el borde.
  const cajaS = (d, medio) => float(1).sub(smoothstep(medio.sub(aa), medio.add(aa), abs(d)));
  const borde = (d, medio, g = 0.06) => cajaS(d, medio.add(g)).sub(cajaS(d, medio)).max(0);

  const hayV = step(0.5, paso);
  const cu = u.div(max(paso, 0.01));
  const iu = floor(cu), xu = fract(cu).sub(0.5).mul(paso);
  const yy = y.sub(Lm.x).sub(baja);
  const iPlanta = floor(yy.div(planta)), fy = yy.sub(iPlanta.mul(planta));
  const arriba = step(0, yy).mul(step(y, Lm.y.sub(0.9)));
  const altoV = min(planta.mul(0.66), 2.35);
  const sueloV = mix(float(0.15), float(0.95), max(float(1).sub(balcon), hist));
  const cy = fy.sub(sueloV.add(altoV.mul(0.5)));            // vertical centrado en la ventana
  const noIg = float(1).sub(iglesia);
  const enVentana = cajaS(xu, anchoV.mul(0.5)).mul(cajaS(cy, altoV.mul(0.5))).mul(arriba).mul(hayV).mul(noIg);
  const enMarco = cajaS(xu, anchoV.mul(0.5).add(0.14)).mul(cajaS(cy, altoV.mul(0.5).add(0.14))).mul(arriba).mul(hayV).mul(noIg).sub(enVentana).max(0);
  const trazoV = max(borde(xu, anchoV.mul(0.5).add(0.14)).mul(cajaS(cy, altoV.mul(0.5).add(0.2))), borde(cy, altoV.mul(0.5).add(0.14)).mul(cajaS(xu, anchoV.mul(0.5).add(0.2)))).mul(arriba).mul(hayV).mul(noIg);
  const rv = hash(iu.mul(17).add(iPlanta.mul(131)).add(D.x.mul(1000)));
  const cerrada = mix(rv.mul(0.85), float(1), step(rv, 0.3));
  const limPers = sueloV.add(altoV.mul(float(1).sub(cerrada)));
  const enPersiana = enVentana.mul(step(limPers, fy)).mul(float(1).sub(hist));
  const lamas = mix(float(0.82), float(1.0), step(0.3, fract(fy.mul(7))));
  const colPersiana = vec3(Lm.z, Lm.w, T.w).mul(lamas);
  // Vidrio de dibujo: azul claro con el típico reflejo en diagonal.
  const diag = fract(xu.add(fy).mul(0.9).add(rv));
  const REAL = esRealista();
  // Realista: cristal oscuro que refleja el cielo, más claro arriba; dibujo: azul claro con reflejo en diagonal.
  const vidrio = REAL ? mix(vec3(0.035, 0.045, 0.06), vec3(0.2, 0.25, 0.31), smoothstep(0.2, 1.0, fy.sub(sueloV).div(altoV)).mul(0.7).add(step(diag, 0.12).mul(0.3))) : mix(vec3(0.38, 0.62, 0.86), vec3(0.75, 0.9, 1.0), step(diag, 0.18));
  // Hueco con fondo (realista): el cristal está 20 cm hacia dentro; según desde dónde se mire,
  // se ve el canto del muro (jambas, dintel, alféizar) y el cristal desplazado.
  const TG = attribute('tang', 'vec2'), NR = attribute('normal', 'vec3');
  const Vc = cameraPosition.sub(positionWorld);
  const vn = max(Vc.x.mul(NR.x).add(Vc.z.mul(NR.z)), 0.05);
  const vt = Vc.x.mul(TG.x).add(Vc.z.mul(TG.y)).div(vn), vy = Vc.y.div(vn);
  const fondo = REAL ? 0.2 : 0.0;
  const xuB = xu.sub(vt.mul(fondo)), cyB = cy.sub(vy.mul(fondo)), fyB = fy.sub(vy.mul(fondo));
  const enCristal = REAL ? cajaS(xuB, anchoV.mul(0.5)).mul(cajaS(cyB, altoV.mul(0.5))).mul(enVentana) : enVentana;
  const enPersianaB = REAL ? enCristal.mul(step(limPers, fyB)).mul(float(1).sub(hist)) : enPersiana;
  const lamasB = mix(float(0.78), float(1.0), step(0.3, fract(fyB.mul(7))));
  const cruz = max(cajaS(xuB, float(0.035)), cajaS(cyB, float(0.035))).mul(enCristal);
  // Sombra del canto: el dintel (arriba) a la sombra, jambas a media luz y alféizar claro.
  const sombraCanto = mix(mix(float(0.62), float(0.38), step(altoV.mul(0.5), cyB)), float(0.85), step(cyB, altoV.mul(-0.5)));

  // Planta baja: escaparates, portales y persianas metálicas.
  const enBaja = step(y, Lm.x.add(baja)).mul(step(0.5, baja)).mul(float(1).sub(iglesia));
  const anchoT = min(paso.mul(0.78), 2.7);
  const altoT = baja.sub(1.0);
  const ct = y.sub(Lm.x).sub(altoT.mul(0.5).add(0.1));
  const enTienda = cajaS(xu, anchoT.mul(0.5)).mul(cajaS(ct, altoT.mul(0.5))).mul(enBaja).mul(hayV);
  const trazoT = max(borde(xu, anchoT.mul(0.5)).mul(cajaS(ct, altoT.mul(0.5).add(0.06))), borde(ct, altoT.mul(0.5)).mul(cajaS(xu, anchoT.mul(0.5).add(0.06)))).mul(enBaja).mul(hayV);
  const rt = hash(iu.mul(7.3).add(D.x.mul(333)));
  const metal = step(rt, REAL ? 0.25 : 0.28);
  const toldo = step(0.72, rt); // algunos comercios con toldo de rayas
  const colTienda = mix(vec3(0.18, 0.2, 0.32), vec3(0.62, 0.64, 0.68).mul(mix(float(0.85), float(1), step(0.5, fract(y.mul(5))))), metal);
  const yToldo = y.sub(Lm.x).sub(altoT.add(0.1));
  const enToldo = cajaS(xu, anchoT.mul(0.5).add(0.2)).mul(step(0, yToldo)).mul(step(yToldo, 0.55)).mul(toldo).mul(enBaja).mul(hayV);
  const rayas = mix(vec3(0.85, 0.2, 0.2), vec3(0.97, 0.95, 0.9), step(0.5, fract(u.mul(1.6))));
  // Escaparate realista: carpintería oscura y, 35 cm detrás del cristal, un interior iluminado con estantes.
  const fT = REAL ? 0.35 : 0.0;
  const xtB = xu.sub(vt.mul(fT)), ctB = ct.sub(vy.mul(fT));
  const dentroT = cajaS(xtB, anchoT.mul(0.5).sub(0.06)).mul(cajaS(ctB, altoT.mul(0.5).sub(0.06))).mul(enTienda);
  // interior en penumbra: pared del fondo, dos baldas con algo de género y luz cálida desde arriba
  const luzT = mix(vec3(0.05, 0.045, 0.04), vec3(0.3, 0.25, 0.19), smoothstep(altoT.mul(-0.5), altoT.mul(0.5), ctB));
  const balda = cajaS(fract(ctB.div(0.75).add(0.5)).sub(0.5), float(0.02)).mul(step(ctB, altoT.mul(0.2)));
  const genero = mix(vec3(0.3, 0.16, 0.12), vec3(0.14, 0.24, 0.3), step(0.5, hash(floor(xtB.mul(4.1)).add(floor(ctB.div(0.75)).mul(7)).add(rt.mul(91)))));
  const enGenero = step(0.5, fract(ctB.div(0.75).add(0.5))).mul(step(fract(ctB.div(0.75).add(0.5)), 0.78)).mul(step(ctB, altoT.mul(0.2))).mul(step(0.3, hash(floor(xtB.mul(4.1)).add(rt.mul(13)))));
  const interior = mix(mix(luzT, genero, enGenero.mul(0.7)), vec3(0.04, 0.035, 0.03), balda);
  // reflejo del cielo en el vidrio: suave, más claro arriba y cuanto más de lado se mira
  const lado = float(1).sub(vn.div(Vc.length())).pow(2);
  const reflejoT = mix(vec3(0.05, 0.055, 0.06), vec3(0.32, 0.36, 0.4), smoothstep(altoT.mul(-0.6), altoT.mul(0.6), ct)).mul(lado.mul(0.8).add(0.25));
  const escaparate = mix(vec3(0.06, 0.06, 0.07), interior.add(reflejoT), dentroT);
  // Rótulo genérico sobre los comercios sin toldo (banda de color con «letras» claras).
  const yR = y.sub(Lm.x).sub(altoT.add(0.18));
  const enRotulo = REAL ? cajaS(xu, anchoT.mul(0.4)).mul(cajaS(yR, float(0.2))).mul(float(1).sub(toldo)).mul(float(1).sub(metal)).mul(enBaja).mul(hayV) : float(0);
  const colRot = mix(vec3(0.12, 0.2, 0.32), vec3(0.42, 0.1, 0.1), step(0.5, hash(rt.mul(53))));
  const letras = borde(yR, float(0.2), 0.03).add(borde(xu, anchoT.mul(0.4), 0.03)).min(1).mul(cajaS(yR, float(0.23))).mul(cajaS(xu, anchoT.mul(0.4).add(0.03)));

  // Muro: color plano del edificio, zócalo más oscuro, imposta y cornisa claras con trazo.
  // En realista, el color del edificio algo menos saturado y con el estuco de Poly Haven encima.
  const tEstuco = REAL ? texturaPH('painted_plaster_wall') : null, tEstucoN = REAL ? texturaPH('painted_plaster_wall', 'nor_gl') : null;
  const uvM = vec2(u.add(D.x.mul(17)), y).div(2.6);
  const lumB = luminance(T.xyz);
  const base = REAL ? mix(vec3(lumB, lumB, lumB), T.xyz, 0.72).mul(texture(tEstuco, uvM).rgb.div(vec3(...MEDIA_PH.painted_plaster_wall))).mul(0.92) : T.xyz;
  let muro = mix(base, base.mul(0.62), step(y.sub(Lm.x), 0.9).mul(float(1).sub(hist)));
  if (REAL) {
    const sx = u.add(D.x.mul(97));
    // manchas grandes de tono (repintados, sol), suciedad y humedad que sube del suelo
    muro = muro.mul(mx_noise_float(vec3(sx.mul(0.18), y.mul(0.12), D.x.mul(9))).mul(0.09).add(1));
    const hum = float(1).sub(smoothstep(0.4, 2.2, y.sub(Lm.x).add(mx_noise_float(vec3(sx.mul(0.9), 0, 3)).mul(0.6))));
    muro = mix(muro, muro.mul(vec3(0.66, 0.64, 0.6)), hum.mul(0.55).mul(float(1).sub(hist)));
    // churretes bajo los alféizares
    const bajoV = sueloV.sub(fy);
    const chorro = cajaS(xu, anchoV.mul(0.42)).mul(step(0, bajoV)).mul(float(1).sub(smoothstep(0, 1.6, bajoV))).mul(arriba).mul(hayV).mul(noIg);
    const vetas = mx_noise_float(vec3(sx.mul(6), y.mul(0.35), 1)).mul(0.5).add(0.5);
    muro = mix(muro, muro.mul(0.72), chorro.mul(vetas).mul(0.6));
    // desconchones: el enlucido caído deja ver el ladrillo
    const nd = mx_noise_float(vec3(sx.mul(0.55), y.mul(0.55), D.x.mul(31)));
    const desc = smoothstep(0.6, 0.62, nd).mul(float(1).sub(hist)).mul(float(1).sub(step(y.sub(Lm.x), 0.9)));
    const ladrillo = mix(vec3(0.5, 0.3, 0.22), vec3(0.42, 0.36, 0.32), step(0.88, fract(y.div(0.075)))).mul(fract(sx.div(0.25).add(floor(y.div(0.075)).mul(0.5))).step(0.92).mul(0.3).add(0.7));
    muro = mix(muro, mix(muro, ladrillo, 0.75), desc);
    const bordeDesc = smoothstep(0.585, 0.6, nd).sub(desc).max(0).mul(float(1).sub(hist)).mul(float(1).sub(step(y.sub(Lm.x), 0.9)));
    muro = mix(muro, muro.mul(0.8), bordeDesc.mul(0.6));
  }
  // sillares dibujados en los históricos
  const sv = fract(y.div(0.55)), su = fract(u.div(1.1).add(floor(y.div(0.55)).mul(0.5)));
  const junta = max(float(1).sub(smoothstep(0, 0.06, min(sv, float(1).sub(sv)))), float(1).sub(smoothstep(0, 0.03, min(su, float(1).sub(su)))));
  muro = mix(muro, muro.mul(0.82), junta.mul(hist));
  const imposta = cajaS(fy.sub(0.04), float(0.09)).mul(arriba).mul(float(1).sub(hist));
  const cornisa = cajaS(y.sub(Lm.y.sub(0.55)), float(0.22));
  muro = mix(muro, vec3(0.97, 0.94, 0.86), max(imposta, cornisa));
  const trazoC = max(borde(y.sub(Lm.y.sub(0.55)), float(0.22), 0.05), borde(fy.sub(0.04), float(0.09), 0.04).mul(arriba).mul(float(1).sub(hist)));

  // Iglesias y catedral: ventanales góticos apuntados entre contrafuertes.
  const gy = y.sub(Lm.x).sub(5.0), wG = float(1.7), hG = float(4.2);
  const ojival = (dx, dy, w, h) => {
    const rect = cajaS(dx, w.mul(0.5)).mul(step(0, dy)).mul(step(dy, h));
    const ay = dy.sub(h);
    const c1 = step(dx.add(w.mul(0.5)).pow(2).add(ay.pow(2)), w.pow(2));
    const c2 = step(dx.sub(w.mul(0.5)).pow(2).add(ay.pow(2)), w.pow(2));
    return max(rect, c1.mul(c2).mul(step(0, ay)));
  };
  const cabe = step(Lm.x.add(5.0 + 4.2 + 1.8), Lm.y.sub(1.0)).mul(iglesia).mul(hayV);
  const enGotica = ojival(xu, gy, wG, hG).mul(cabe);
  const marcoG = ojival(xu, gy.add(0.25), wG.add(0.5), hG).mul(cabe).sub(enGotica).max(0);
  const contrafuerte = float(1).sub(cajaS(xu, paso.mul(0.5).sub(0.6))).mul(iglesia).mul(hayV);
  const vidrieraC = mix(vec3(0.2, 0.25, 0.55), vec3(0.75, 0.3, 0.35), step(0.5, fract(gy.mul(1.3).add(xu.mul(1.7)))));
  const parteluzG = cajaS(xu, float(0.06)).mul(enGotica);

  let color = muro;
  color = mix(color, color.mul(0.84), contrafuerte);
  color = mix(color, vec3(0.97, 0.9, 0.72), marcoG);
  color = mix(color, vidrieraC, enGotica);
  color = mix(color, vec3(0.97, 0.9, 0.72), parteluzG);
  color = mix(color, vec3(0.98, 0.96, 0.9), enMarco);
  if (REAL) color = mix(color, base.mul(sombraCanto), enVentana); // canto del hueco
  color = mix(color, vidrio, enCristal);
  color = mix(color, REAL ? vec3(Lm.z, Lm.w, T.w).mul(lamasB) : colPersiana, enPersianaB);
  color = mix(color, vec3(0.97, 0.96, 0.92), cruz.mul(float(1).sub(enPersianaB)));
  color = mix(color, REAL ? mix(escaparate, colTienda, metal) : colTienda, enTienda);
  color = mix(color, rayas, enToldo);
  if (REAL) color = mix(mix(color, colRot, enRotulo), vec3(0.75, 0.73, 0.68), letras.mul(step(0.5, hayV)).mul(float(1).sub(toldo)).mul(float(1).sub(metal)).mul(enBaja));
  const trazoG = ojival(xu, gy.add(0.32), wG.add(0.66), hG).mul(cabe).sub(ojival(xu, gy.add(0.25), wG.add(0.5), hG).mul(cabe)).max(0);
  const trazo = max(max(max(trazoV, trazoT), trazoC), trazoG);
  // El trazo de dibujo es negro; en realista, solo la sombra del hueco (jamba y alféizar).
  color = REAL ? mix(color, color.mul(0.42), trazo.mul(0.85)) : mix(color, vec3(0.05, 0.04, 0.06), trazo);

  const matMuro = toon(color, { side: THREE.DoubleSide });
  if (REAL) {
    const cristal = enCristal.mul(float(1).sub(enPersianaB)).mul(float(1).sub(cruz)).max(enGotica).max(enTienda.mul(float(1).sub(metal)));
    matMuro.roughnessNode = mix(float(0.92), float(0.12), cristal);
    matMuro.normalNode = normalMap(texture(tEstucoN, uvM), vec2(0.6, 0.6));
  }

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setAttribute('ventana', new THREE.Float32BufferAttribute(ven, 4));
  g.setAttribute('datos', new THREE.Float32BufferAttribute(dat, 4));
  g.setAttribute('tinte', new THREE.Float32BufferAttribute(tin, 4));
  g.setAttribute('limites', new THREE.Float32BufferAttribute(lim, 4));
  g.setAttribute('tang', new THREE.Float32BufferAttribute(tan, 2));
  g.setIndex(idx);
  g.computeBoundingSphere();
  const muros = new THREE.Mesh(g, matMuro);
  muros.castShadow = muros.receiveShadow = true;
  muros.name = 'fachadas';

  // ---------- Tejados de dibujo: teja o azotea según la foto aérea; cúpulas de teja azul vidriada ----------
  const clase = attribute('clase', 'float');
  // Hileras de teja dibujadas.
  const fila = fract(positionWorld.x.add(positionWorld.z).div(0.45));
  const tejaC = mix(vec3(0.78, 0.36, 0.2), vec3(0.86, 0.44, 0.25), step(0.5, fila));
  const azotea = vec3(0.86, 0.83, 0.76);
  const cupulaC = mix(vec3(0.16, 0.42, 0.78), vec3(0.95, 0.78, 0.25), step(0.82, fract(positionWorld.y.div(1.3))));
  let colT = mix(azotea, tejaC, step(1.5, clase));   // 2 pirámide y 3 tejado de teja; 0 azotea
  colT = mix(colT, cupulaC, step(0.5, clase).mul(step(clase, 1.5))); // cúpulas
  const matTecho = toon(colT, { side: THREE.DoubleSide });
  const gt = new THREE.BufferGeometry();
  gt.setAttribute('position', new THREE.Float32BufferAttribute(techos.pos, 3));
  gt.setAttribute('clase', new THREE.Float32BufferAttribute(techos.clase, 1));
  gt.setIndex(techos.idx);
  gt.computeVertexNormals();
  const tejados = new THREE.Mesh(gt, matTecho);
  tejados.castShadow = tejados.receiveShadow = true;
  tejados.name = 'tejados';

  // ---------- Balcones: losa de piedra y barandilla de forja (instanciados) ----------
  const grupo = new THREE.Group();
  grupo.add(muros, tejados);
  if (balcones.length) grupo.add(...(REAL ? crearBalconesReal(balcones) : crearBalcones(balcones)));
  if (REAL) grupo.add(...crearRelieves(huecos, cornisas), ...crearAlicantinas(huecos));
  console.log(`[Reina] ${dibujar.length} volúmenes, ${idx.length / 6} fachadas, ${balcones.length} balcones`);

  // Colisiones: contornos de todos los edificios a pie de calle.
  const obstaculos = [...zona.edificios, ...zona.partes.filter(pt => pt.base < 2.2)].filter(b => !sinColision(b)).map(b => b.p);
  return { grupo, obstaculos, dibujar, bajos };
}

function hash01(n) { const s = Math.sin(n * 12.9898) * 43758.5453; return s - Math.floor(s); }

// Lee la ortofoto en un lienzo para consultar su color en coordenadas del mundo.
async function muestreadorOrto(o) {
  const img = new Image(); img.src = 'datos/orto.jpg';
  await img.decode();
  const W = 832, H = Math.round(W * img.height / img.width);
  const cv = new OffscreenCanvas(W, H), cx = cv.getContext('2d', { willReadFrequently: true });
  cx.drawImage(img, 0, 0, W, H);
  const d = cx.getImageData(0, 0, W, H).data;
  return (x, z) => {
    const i = Math.min(W - 1, Math.max(0, Math.floor((x - o.x0) / (o.x1 - o.x0) * W)));
    const j = Math.min(H - 1, Math.max(0, Math.floor((z - o.z0) / (o.z1 - o.z0) * H)));
    const k = (j * W + i) * 4; return [d[k], d[k + 1], d[k + 2]];
  };
}

function planoTecho(t, p, y, clase = 0) {
  const contorno = p.map(([x, z]) => new THREE.Vector2(x, z));
  let tris;
  try { tris = THREE.ShapeUtils.triangulateShape(contorno, []); } catch { return; }
  const b = t.pos.length / 3;
  for (const [x, z] of p) { t.pos.push(x, y, z); t.clase.push(clase); }
  for (const [i, j, k] of tris) t.idx.push(b + i, b + j, b + k);
}

function cupula(t, p, y, alto) {
  const [cx, cz] = centro(p);
  const anillos = 7, b = t.pos.length / 3, n = p.length;
  for (let k = 0; k <= anillos; k++) {
    const a = (k / anillos) * Math.PI / 2, s = Math.cos(a), h = Math.sin(a) * alto;
    for (const [x, z] of p) { t.pos.push(cx + (x - cx) * s, y + h, cz + (z - cz) * s); t.clase.push(1); }
  }
  for (let k = 0; k < anillos; k++) for (let i = 0; i < n; i++) {
    const a0 = b + k * n + i, a1 = b + k * n + (i + 1) % n, b0 = a0 + n, b1 = a1 + n;
    t.idx.push(a0, a1, b1, a0, b1, b0);
  }
}

function piramide(t, p, y, alto) {
  const [cx, cz] = centro(p);
  const b = t.pos.length / 3, n = p.length;
  for (const [x, z] of p) { t.pos.push(x, y, z); t.clase.push(2); }
  t.pos.push(cx, y + alto, cz); t.clase.push(2);
  for (let i = 0; i < n; i++) t.idx.push(b + i, b + (i + 1) % n, b + n);
}

function crearBalcones(lista) {
  const { uv, vec3, float, step, fract, abs, max } = THREE.TSL;
  // Losa (1 × 0,12 × 0,55 m, se escala a lo ancho) y barandilla: frente + dos laterales.
  const losa = new THREE.BoxGeometry(1, 0.12, 0.55); losa.translate(0, 0.06, 0.275);
  const frente = new THREE.PlaneGeometry(1, 1); frente.translate(0, 0.62, 0.53);
  const izq = new THREE.PlaneGeometry(0.5, 1); izq.rotateY(Math.PI / 2); izq.translate(-0.5, 0.62, 0.28);
  const der = izq.clone(); der.translate(1, 0, 0);
  const baranda = mezclarGeometrias([frente, izq, der]);

  const matLosa = toon('#f4efe2');
  // Forja de dibujo: barrotes negros gruesos, pasamanos y travesaño; el resto se descarta.
  const matFerro = toon('#1b1b22', { side: THREE.DoubleSide, alphaTest: 0.5 });
  const fu = fract(uv().x.mul(7)), fv = uv().y;
  const barrote = step(abs(fu.sub(0.5)), 0.12);
  const marcos = max(step(0.9, fv), step(fv, 0.08));
  matFerro.opacityNode = max(barrote, marcos);
  void vec3; void float;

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

// ---------- Relieves de piedra (realista): recercados de las ventanas, alféizares y cornisas ----------
function crearRelieves(huecos, cornisas) {
  const piedra = new THREE.MeshStandardNodeMaterial({ color: '#e9e1cf', roughness: 0.85 });
  const piedraH = new THREE.MeshStandardNodeMaterial({ color: '#d9c39a', roughness: 0.9 });
  // Recercado: dos jambas y un dintel con algo más de vuelo; alféizar aparte (no en los balcones).
  const jI = new THREE.BoxGeometry(0.14, 1, 0.05); jI.translate(-0.5, 0.5, 0.025);
  const jD = jI.clone(); jD.translate(1, 0, 0);
  const dintel = new THREE.BoxGeometry(1, 1, 0.08); dintel.translate(0, 0, 0.04);
  const alfe = new THREE.BoxGeometry(1, 0.07, 0.13); alfe.translate(0, -0.035, 0.065);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = new THREE.Vector3(), v = new THREE.Vector3();
  const lista = [];
  const instancias = (geo, items, mat, poner) => {
    if (!items.length) return;
    const im = new THREE.InstancedMesh(geo, mat, items.length);
    items.forEach((h, i) => { poner(h); q.setFromEuler(e.set(0, h.ang, 0)); m.compose(v, q, sc); im.setMatrixAt(i, m); });
    im.castShadow = im.receiveShadow = true; im.computeBoundingSphere(); lista.push(im);
  };
  for (const hist of [false, true]) {
    const mat = hist ? piedraH : piedra, hs = huecos.filter(h => h.hist === hist);
    // jambas (geometría de ancho 1 → se reparte con la escala x; el grosor real lo corrige un ajuste)
    const jambas = mezclarGeometrias([jI, jD]);
    instancias(jambas, hs, mat, h => { v.set(h.x, h.y - 0.07, h.z); sc.set(h.ancho + 0.14, h.alto + 0.14, 1); });
    instancias(dintel, hs, mat, h => { v.set(h.x, h.y + h.alto + 0.07, h.z); sc.set(h.ancho + 0.5, 0.2, 1); });
    instancias(alfe, hs.filter(h => h.alfeizar), mat, h => { v.set(h.x, h.y - 0.02, h.z); sc.set(h.ancho + 0.42, 1, 1); });
    // Cornisa: moldura con vuelo de 30 cm y su sombra debajo.
    const cs = cornisas.filter(c => c.hist === hist);
    const gC = new THREE.BoxGeometry(1, 0.32, 0.3); gC.translate(0, 0, 0.15);
    const gC2 = new THREE.BoxGeometry(1, 0.12, 0.16); gC2.translate(0, -0.22, 0.08);
    instancias(mezclarGeometrias([gC, gC2]), cs, mat, c => { v.set(c.x, c.y + 0.05, c.z); sc.set(c.largo, 1, 1); });
  }
  return lista;
}

// ---------- Balcones realistas: losa moldurada con ménsulas, barandilla de forja con pasamanos y macetas ----------
function crearBalconesReal(lista) {
  const { uv, float, step, fract, abs, max, min, vec2, length, smoothstep } = THREE.TSL;
  const piedra = new THREE.MeshStandardNodeMaterial({ color: '#e7dfcc', roughness: 0.85 });
  const hierro = new THREE.MeshStandardNodeMaterial({ color: '#17181b', roughness: 0.55, metalness: 0.6 });
  // Losa (1 de ancho, se escala) con canto moldurado y dos ménsulas debajo.
  const losa = new THREE.BoxGeometry(1, 0.1, 0.6); losa.translate(0, 0.07, 0.3);
  const canto = new THREE.BoxGeometry(1.04, 0.05, 0.64); canto.translate(0, 0.0, 0.32);
  const piezasL = [losa, canto];
  for (const sx of [-0.38, 0.38]) { const m = new THREE.BoxGeometry(0.1, 0.28, 0.4); m.translate(sx, -0.16, 0.2); piezasL.push(m); const m2 = new THREE.BoxGeometry(0.1, 0.14, 0.2); m2.translate(sx, -0.33, 0.1); piezasL.push(m2); }
  const gLosa = mezclarGeometrias(piezasL);
  // Pasamanos y zócalo de la barandilla en geometría real.
  const tubos = [];
  const tubo = (w, h, d, x, y, z) => { const b = new THREE.BoxGeometry(w, h, d); b.translate(x, y, z); tubos.push(b); };
  tubo(1.0, 0.045, 0.06, 0, 1.12, 0.55); tubo(1.0, 0.03, 0.03, 0, 0.16, 0.55);
  for (const sx of [-0.5, 0.5]) { tubo(0.06, 0.045, 0.55, sx, 1.12, 0.28); tubo(0.03, 0.03, 0.55, sx, 0.16, 0.28); tubo(0.04, 0.98, 0.04, sx, 0.64, 0.55); }
  const gTubos = mezclarGeometrias(tubos);
  // Forja: barrotes y una greca de volutas arriba y abajo (recortada con alphaTest).
  const frente = new THREE.PlaneGeometry(1, 0.96); frente.translate(0, 0.64, 0.55);
  const izq = new THREE.PlaneGeometry(0.55, 0.96); izq.rotateY(Math.PI / 2); izq.translate(-0.5, 0.64, 0.28);
  const der = izq.clone(); der.translate(1, 0, 0);
  const gForja = mezclarGeometrias([frente, izq, der]);
  const forja = new THREE.MeshStandardNodeMaterial({ color: '#17181b', roughness: 0.55, metalness: 0.6, side: THREE.DoubleSide, alphaTest: 0.5 });
  const fu = fract(uv().x.mul(9)), fv = uv().y;
  const barrote = step(abs(fu.sub(0.5)), 0.07);
  const banda = (c, a) => { // volutas: anillos en una banda horizontal
    const q = vec2(fu.sub(0.5), fv.sub(c).mul(9 * 0.96 / 1)); const r = length(q);
    return step(abs(r.sub(0.3)), 0.06).mul(step(abs(fv.sub(c)), a));
  };
  const tra = max(step(abs(fv.sub(0.86)), 0.012), step(abs(fv.sub(0.14)), 0.012));
  forja.opacityNode = max(max(barrote, tra), max(banda(0.93, 0.07), banda(0.07, 0.07)));
  void min; void smoothstep;
  // Macetas en uno de cada cuatro balcones.
  const gMaceta = new THREE.CylinderGeometry(0.13, 0.1, 0.22, 10); gMaceta.translate(0, 0.23, 0);
  const gPlanta = new THREE.IcosahedronGeometry(0.2, 1); gPlanta.scale(1.2, 0.8, 1); gPlanta.translate(0, 0.46, 0);
  const barro = new THREE.MeshStandardNodeMaterial({ color: '#b0563a', roughness: 0.9 });
  const hojas = new THREE.MeshStandardNodeMaterial({ color: '#3f6b2a', roughness: 0.95, flatShading: true });

  const n = lista.length;
  const mL = new THREE.InstancedMesh(gLosa, piedra, n), mT = new THREE.InstancedMesh(gTubos, hierro, n), mF = new THREE.InstancedMesh(gForja, forja, n);
  const conM = lista.filter((b, i) => hash01(i * 3.1 + b.x) < 0.28);
  const mM = new THREE.InstancedMesh(gMaceta, barro, conM.length * 2), mP = new THREE.InstancedMesh(gPlanta, hojas, conM.length * 2);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(), v = new THREE.Vector3(), o = new THREE.Vector3();
  lista.forEach((b, i) => {
    q.setFromEuler(e.set(0, b.ang, 0)); s.set(b.ancho, 1, 1); v.set(b.x, b.y, b.z);
    m.compose(v, q, s); mL.setMatrixAt(i, m); mT.setMatrixAt(i, m); mF.setMatrixAt(i, m);
  });
  conM.forEach((b, i) => {
    for (let k = 0; k < 2; k++) {
      const lado = (k ? 1 : -1) * (b.ancho / 2 - 0.2);
      o.set(lado, 0.12, 0.38).applyAxisAngle(new THREE.Vector3(0, 1, 0), b.ang);
      v.set(b.x + o.x, b.y + o.y, b.z + o.z); q.setFromEuler(e.set(0, b.ang + k, 0)); s.set(1, 1, 1);
      m.compose(v, q, s); mM.setMatrixAt(i * 2 + k, m); mP.setMatrixAt(i * 2 + k, m);
    }
  });
  const res = [mL, mT, mF, mM, mP];
  for (const x of res) { x.castShadow = true; x.receiveShadow = true; x.computeBoundingSphere(); }
  return res;
}

// ---------- Persianas alicantinas: lamas de madera enrolladas con cuerda, colgadas por fuera ----------
// En los balcones, muchas se sacan por encima de la barandilla; en las ventanas cuelgan rectas.
function crearAlicantinas(huecos) {
  const { uv, float, step, fract, abs, max, mix, vec3 } = THREE.TSL;
  const elegidas = huecos.filter(h => !h.hist && h.semilla < 0.6);
  if (!elegidas.length) return [];
  const gP = new THREE.PlaneGeometry(1, 1); gP.translate(0, -0.5, 0);
  const gR = new THREE.CylinderGeometry(0.065, 0.065, 1, 12); gR.rotateZ(Math.PI / 2);
  const mat = new THREE.MeshStandardNodeMaterial({ roughness: 0.8, side: THREE.DoubleSide, alphaTest: 0.5 });
  const v = uv().y, u = uv().x;
  const lama = fract(v.mul(46));
  const hueco = step(0.86, lama);                                      // rendija entre lamas
  const cuerda = max(step(abs(u.sub(0.18)), 0.008), step(abs(u.sub(0.82)), 0.008));
  const tono = mix(float(0.72), float(1), lama.mul(0.8));              // canto de cada lama más oscuro
  mat.opacityNode = max(float(1).sub(hueco), cuerda);
  mat.colorNode = vec3(tono);   // el color de cada instancia lo multiplica el propio motor
  const matR = new THREE.MeshStandardNodeMaterial({ roughness: 0.85 });
  const n = elegidas.length;
  const mP = new THREE.InstancedMesh(gP, mat, n), mR = new THREE.InstancedMesh(gR, matR, n);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YXZ'), s = new THREE.Vector3(), p = new THREE.Vector3(), o = new THREE.Vector3();
  const Y = new THREE.Vector3(0, 1, 0), c = new THREE.Color();
  elegidas.forEach((h, i) => {
    const r = h.semilla / 0.6;                         // 0..1, propio de cada ventana
    const balcon = !h.alfeizar;
    const fuera = balcon && r < 0.55;                   // sacada por encima de la barandilla
    const largo = fuera ? h.alto + 0.35 : h.alto * (0.3 + 0.7 * ((r * 7.3) % 1));
    const tilt = fuera ? -Math.asin(Math.min(0.62, 0.5 / largo)) : -0.02;
    const top = h.y + h.alto + 0.04;
    o.set(0, 0, 0.09).applyAxisAngle(Y, h.ang);
    p.set(h.x + o.x, top, h.z + o.z); e.set(tilt, h.ang, 0); q.setFromEuler(e); s.set(h.ancho + 0.14, largo, 1);
    m.compose(p, q, s); mP.setMatrixAt(i, m);
    o.set(0, 0, 0.12).applyAxisAngle(Y, h.ang);
    p.set(h.x + o.x, top + 0.04, h.z + o.z); e.set(0, h.ang, 0); q.setFromEuler(e); s.set(h.ancho + 0.14, 1, 1);
    m.compose(p, q, s); mR.setMatrixAt(i, m);
    // Madera: verde valenciano o madera natural, algo descolorida por el sol.
    c.copy(h.color).lerp(new THREE.Color('#b9a27e'), 0.25 + 0.2 * ((r * 3.7) % 1));
    mP.setColorAt(i, c); mR.setColorAt(i, c.multiplyScalar(0.85));
  });
  const res = [mP, mR];
  for (const x of res) { x.castShadow = true; x.receiveShadow = true; x.computeBoundingSphere(); }
  return res;
}
