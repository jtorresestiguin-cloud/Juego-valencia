# Personaje base de dibujos animados para «La Reina», modelado, articulado y animado en Blender.
#
# Uso (Blender como módulo de Python: pip install bpy):
#   python tools/reina/personaje_blender.py reina/modelos/persona.bin
#
# Genera un único cuerpo con todas las piezas opcionales (peinados, barba, gafas, gorra, falda,
# delantal...), lo une a un esqueleto con pesos suaves en codos, rodillas, cuello y cadera, anima
# los ciclos a 12 poses por segundo (andar, quieto, gesticular, saludar, en el mostrador) y hornea
# cada pose en una «textura de animación por vértice». En el juego todos los paseantes son una sola
# malla instanciada que lee su pose de esa textura: cientos de personajes con muy pocas llamadas.
#
# Estilo original: piel amarilla plana, ojos grandes que se tocan, hocico, nariz alargada, cuatro dedos.
import sys, json, math, struct
import bpy, bmesh
from mathutils import Vector, Matrix, Quaternion, Euler

SALIDA = sys.argv[-1] if sys.argv[-1].endswith('.bin') else 'persona.bin'
bpy.ops.wm.read_factory_settings(use_empty=True)
ESC = bpy.context.scene

# Ranuras de color (la paleta de cada personaje se elige en el juego) y grupos opcionales (bits).
REG = {k: i for i, k in enumerate(['piel', 'camisa', 'ribete', 'pantalon', 'zapato', 'pelo', 'barba', 'gorra',
                                     'antebrazo', 'blanco', 'negro', 'montura', 'delantal', 'bolso', 'lengua'])}
GRP = {k: i for i, k in enumerate(['siempre', 'pelo0', 'pelo1', 'pelo2', 'pelo3', 'pelo4', 'pelo5', 'barba', 'gafas',
                                     'gorra', 'falda', 'delantal', 'parpado', 'ribete', 'pantalon_largo',
                                     'boca', 'hablar', 'ojos_cerrados', 'bolso', 'camara'])}

# Medidas (metros; Blender: z arriba, la cara mira a -y).
CY, RH, SY = 1.71, 0.125, 1.42           # centro, radio y estirado vertical de la cabeza
OX, OY, OZ, OR = 0.056, 1.755, 0.098, 0.062  # ojos (OZ hacia delante)
HOMBRO = Vector((0.225, 0.0, 1.38))
CODO = Vector((0.245, 0.03, 1.1))
MUNECA = Vector((0.255, -0.01, 0.82))
CADERA = Vector((0.1, 0.0, 0.9))
RODILLA = Vector((0.102, -0.01, 0.5))
TOBILLO = Vector((0.104, 0.0, 0.1))


def espejo(v, s):
    return Vector((v.x * s, v.y, v.z))


# ---------------------------------------------------------------- utilidades de modelado (bmesh)
def bm_malla(bm):
    me = bpy.data.meshes.new('p')
    bm.to_mesh(me)
    bm.free()
    return me


def esfera(r, c, esc=(1, 1, 1), u=18, v=10, polar=None, grueso=0.0, rot=None):
    """Esfera (o casquete entre dos ángulos polares desde arriba, con grosor)."""
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=u, v_segments=v, radius=r)
    if polar:
        a0, a1 = polar
        quitar = [vv for vv in bm.verts if not (a0 - 1e-4 <= math.acos(max(-1, min(1, vv.co.z / r))) <= a1 + 1e-4)]
        bmesh.ops.delete(bm, geom=quitar, context='VERTS')
        if grueso:
            caras = list(bm.faces)
            bmesh.ops.solidify(bm, geom=caras, thickness=grueso)
    if rot:
        bmesh.ops.rotate(bm, verts=bm.verts, matrix=Euler(rot).to_matrix())
    bmesh.ops.scale(bm, verts=bm.verts, vec=esc)
    bmesh.ops.translate(bm, verts=bm.verts, vec=c)
    return bm_malla(bm)


def torno(perfil, seg=32, esc=(1, 1, 1), c=(0, 0, 0)):
    """Superficie de revolución alrededor de z a partir de pares (radio, z); cerrada arriba y abajo."""
    bm = bmesh.new()
    anillos = []
    for r, z in perfil:
        if r < 1e-3:
            anillos.append([bm.verts.new((0, 0, z))])
        else:
            anillos.append([bm.verts.new((r * math.cos(2 * math.pi * k / seg), r * math.sin(2 * math.pi * k / seg), z)) for k in range(seg)])
    for a, b in zip(anillos, anillos[1:]):
        for k in range(seg):
            if len(a) == 1:
                bm.faces.new((a[0], b[k], b[(k + 1) % seg]))
            elif len(b) == 1:
                bm.faces.new((a[k], a[(k + 1) % seg], b[0]))
            else:
                bm.faces.new((a[k], a[(k + 1) % seg], b[(k + 1) % seg], b[k]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bmesh.ops.scale(bm, verts=bm.verts, vec=esc)
    bmesh.ops.translate(bm, verts=bm.verts, vec=c)
    return bm_malla(bm)


def toro(R, r, c, eje='z', arco=2 * math.pi, rot=None, u=28, v=8, esc=(1, 1, 1)):
    bm = bmesh.new()
    cerrado = arco >= 2 * math.pi - 1e-6
    n = u if cerrado else u + 1
    anillos = []
    for i in range(n):
        a = arco * i / u
        cen = Vector((R * math.cos(a), R * math.sin(a), 0))
        rad = Vector((math.cos(a), math.sin(a), 0))
        anillos.append([bm.verts.new(cen + rad * (r * math.cos(2 * math.pi * j / v)) + Vector((0, 0, r * math.sin(2 * math.pi * j / v)))) for j in range(v)])
    for i in range(n if cerrado else n - 1):
        A, B = anillos[i], anillos[(i + 1) % n]
        for j in range(v):
            bm.faces.new((A[j], B[j], B[(j + 1) % v], A[(j + 1) % v]))
    if not cerrado:  # tapas
        for A in (anillos[0], anillos[-1]):
            bm.faces.new(A if A is anillos[-1] else list(reversed(A)))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    m = Matrix.Identity(3)
    if eje == 'x':
        m = Euler((0, math.pi / 2, 0)).to_matrix()
    elif eje == 'y':
        m = Euler((math.pi / 2, 0, 0)).to_matrix()
    if rot:
        m = Euler(rot).to_matrix() @ m
    bmesh.ops.rotate(bm, verts=bm.verts, matrix=m)
    bmesh.ops.scale(bm, verts=bm.verts, vec=esc)
    bmesh.ops.translate(bm, verts=bm.verts, vec=c)
    return bm_malla(bm)


def piel_mod(puntos, aristas, radios, niveles=1):
    """Tubos orgánicos: modificador «Skin» sobre un esqueleto de puntos + subdivisión, ya aplicado."""
    me = bpy.data.meshes.new('s')
    me.from_pydata([tuple(p) for p in puntos], aristas, [])
    ob = bpy.data.objects.new('s', me)
    ESC.collection.objects.link(ob)
    ob.modifiers.new('skin', 'SKIN')
    for i, r in enumerate(radios):
        rr = r if isinstance(r, (tuple, list)) else (r, r)
        me.skin_vertices[0].data[i].radius = rr
    me.skin_vertices[0].data[0].use_root = True
    sub = ob.modifiers.new('sub', 'SUBSURF')
    sub.levels = niveles
    dg = bpy.context.evaluated_depsgraph_get()
    ev = ob.evaluated_get(dg)
    nuevo = bpy.data.meshes.new_from_object(ev)
    bpy.data.objects.remove(ob)
    return nuevo


def caja(tam, c, biselado=0.0, cortes=0):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    bmesh.ops.scale(bm, verts=bm.verts, vec=tam)
    if cortes:
        bmesh.ops.subdivide_edges(bm, edges=list(bm.edges), cuts=cortes, use_grid_fill=True)
    if biselado:
        bmesh.ops.bevel(bm, geom=list(bm.edges), offset=biselado, segments=3, affect='EDGES')
    bmesh.ops.translate(bm, verts=bm.verts, vec=c)
    return bm_malla(bm)


def cono(r0, r1, h, c, rot=(0, 0, 0), seg=10):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=r0, radius2=r1, depth=h)
    bmesh.ops.rotate(bm, verts=bm.verts, matrix=Euler(rot).to_matrix())
    bmesh.ops.translate(bm, verts=bm.verts, vec=c)
    return bm_malla(bm)


def suavizar(me, nivel=1):
    """Subdivisión Catmull-Clark aplicada a una malla cualquiera."""
    ob = bpy.data.objects.new('t', me)
    ESC.collection.objects.link(ob)
    s = ob.modifiers.new('sub', 'SUBSURF')
    s.levels = nivel
    dg = bpy.context.evaluated_depsgraph_get()
    nuevo = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
    bpy.data.objects.remove(ob)
    return nuevo


# ---------------------------------------------------------------- esqueleto
HUESOS = {}


def crear_esqueleto():
    arm = bpy.data.armatures.new('esq')
    ob = bpy.data.objects.new('esq', arm)
    ESC.collection.objects.link(ob)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.mode_set(mode='EDIT')

    def hueso(n, a, b, padre=None):
        e = arm.edit_bones.new(n)
        e.head, e.tail = Vector(a), Vector(b)
        e.roll = 0
        if padre:
            e.parent = arm.edit_bones[padre]
        return e

    hueso('raiz', (0, 0, 0), (0, 0, 0.2))
    hueso('cadera', (0, 0, 0.9), (0, 0, 1.06), 'raiz')
    hueso('pecho', (0, 0, 1.06), (0, 0, 1.42), 'cadera')
    hueso('cuello', (0, 0, 1.42), (0, 0, 1.56), 'pecho')
    hueso('cabeza', (0, 0, 1.56), (0, 0, 1.95), 'cuello')
    for s, L in ((1, 'I'), (-1, 'D')):
        hueso('brazo' + L, espejo(HOMBRO, s), espejo(CODO, s), 'pecho')
        hueso('antebrazo' + L, espejo(CODO, s), espejo(MUNECA, s), 'brazo' + L)
        hueso('mano' + L, espejo(MUNECA, s), espejo(MUNECA, s) + Vector((0, -0.01, -0.12)), 'antebrazo' + L)
        hueso('muslo' + L, espejo(CADERA, s), espejo(RODILLA, s), 'cadera')
        hueso('pierna' + L, espejo(RODILLA, s), espejo(TOBILLO, s), 'muslo' + L)
        hueso('pie' + L, espejo(TOBILLO, s), espejo(TOBILLO, s) + Vector((0, -0.13, -0.06)), 'pierna' + L)
    bpy.ops.object.mode_set(mode='OBJECT')
    return ob


# ---------------------------------------------------------------- pesos
def ss(a, b, x):
    t = max(0.0, min(1.0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


def cadena(a, b, j, ancho):
    """Pesos entre dos huesos a lo largo de un segmento: mezcla suave alrededor de la articulación j."""
    def f(p):
        d = (b - a)
        t = (p - a).dot(d) / d.length_squared
        tj = (j - a).dot(d) / d.length_squared
        w = ss(tj - ancho, tj + ancho, t)
        return w
    return f


def pesos_de(regla, p):
    """Devuelve {hueso: peso} para un vértice según la regla de su pieza."""
    if isinstance(regla, str):
        return {regla: 1.0}
    return regla(p)


def regla_brazo(L, s):
    hom, cod, mun = espejo(HOMBRO, s), espejo(CODO, s), espejo(MUNECA, s)

    def f(p):
        d = (mun - hom)
        t = (p - hom).dot(d) / d.length_squared
        tc = (cod - hom).dot(d) / d.length_squared
        w = ss(tc - 0.12, tc + 0.12, t)
        r = {'brazo' + L: 1 - w, 'antebrazo' + L: w}
        # La mano tira un poco de la muñeca.
        wm = ss(0.94, 1.02, t)
        if wm > 0:
            r = {k: v * (1 - wm) for k, v in r.items()}
            r['mano' + L] = wm
        return r
    return f


def regla_pierna(L, s):
    cad, rod, tob = espejo(CADERA, s), espejo(RODILLA, s), espejo(TOBILLO, s)

    def f(p):
        d = (tob - cad)
        t = (p - cad).dot(d) / d.length_squared
        tr = (rod - cad).dot(d) / d.length_squared
        w = ss(tr - 0.1, tr + 0.1, t)
        r = {'muslo' + L: 1 - w, 'pierna' + L: w}
        wc = 1 - ss(-0.12, 0.1, t)   # arriba del todo sigue a la cadera para no rasgar la entrepierna
        if wc > 0:
            r = {k: v * (1 - wc) for k, v in r.items()}
            r['cadera'] = r.get('cadera', 0) + wc
        return r
    return f


def regla_tronco(p):
    w = ss(1.0, 1.16, p.z)
    return {'cadera': 1 - w, 'pecho': w}


def regla_cuello(p):
    w = ss(1.44, 1.56, p.z)
    return {'pecho': 1 - w, 'cuello': w}


def regla_zapato(L, s):
    def f(p):
        w = ss(0.06, 0.13, p.z)
        return {'pie' + L: 1 - w, 'pierna' + L: w}
    return f


# ---------------------------------------------------------------- piezas
PIEZAS = []  # (malla, región, grupo, regla de pesos, contorno)


def pieza(me, reg, regla, grp='siempre', contorno=True, barriga=False):
    PIEZAS.append((me, REG[reg], GRP[grp], regla, contorno, barriga))


def barriga(p):
    """Desplazamiento para un cuerpo con barriga (factor 1; negativo, más delgado). Ejes de Blender."""
    b = math.exp(-((p.z - 1.1) / 0.17) ** 2)
    return Vector((p.x * 0.35 * b, p.y * (0.65 if p.y < 0 else 0.3) * b, 0))


def modelar():
    # Cabeza alta y redonda (más ancha abajo), hocico, nariz, orejas y cuello largo.
    pieza(torno([(0.001, CY - RH * SY * 1.0), (0.07, CY - RH * SY * 0.97), (0.112, CY - RH * SY * 0.82), (0.126, CY - RH * SY * 0.5),
                 (0.127, CY), (0.124, CY + RH * SY * 0.5), (0.112, CY + RH * SY * 0.78), (0.08, CY + RH * SY * 0.95), (0.001, CY + RH * SY)],
                seg=32, esc=(1, 0.96, 1)), 'piel', 'cabeza')
    pieza(esfera(0.088, (0, -0.06, CY - 0.1), (1.22, 1.0, 0.9)), 'piel', 'cabeza')            # hocico
    nariz = piel_mod([(0, -0.12, CY - 0.0), (0, -0.2, CY - 0.025)], [(0, 1)], [0.026, 0.024], 2)
    pieza(nariz, 'piel', 'cabeza')
    for s in (1, -1):
        pieza(toro(0.03, 0.012, (s * (RH + 0.004), 0.0, CY - 0.02), eje='x', arco=math.pi * 1.5, rot=(0, 0, 0), u=14, v=6), 'piel', 'cabeza')
    pieza(torno([(0.05, 1.36), (0.052, 1.46), (0.05, 1.6)], seg=16), 'piel', regla_cuello)
    # Ojos saltones que se tocan, pupila de punto y párpado opcional.
    for s in (1, -1):
        pieza(esfera(OR, (s * OX, -OZ, OY), u=22, v=14), 'blanco', 'cabeza')
        pieza(esfera(0.013, (s * OX * 0.9, -OZ - OR * 0.95, OY - 0.008), (1, 0.5, 1), u=10, v=6), 'negro', 'cabeza', contorno=False)
        pieza(esfera(OR * 1.07, (s * OX, -OZ, OY), polar=(0, math.pi * 0.3), grueso=0.004, rot=(0.28, 0, 0)), 'piel', 'cabeza', 'parpado')
    # Boca: sonrisa de línea.
    pieza(toro(0.04, 0.0065, (0, -0.148, CY - 0.105), eje='y', arco=math.pi * 0.8, rot=(0, -math.pi * 1.1, 0), u=16, v=5), 'negro', 'cabeza', 'boca', contorno=False)
    # Boca abierta (al hablar): óvalo oscuro con lengua.
    pieza(esfera(0.04, (0, -0.142, CY - 0.11), (1.1, 0.28, 0.72), u=16, v=8), 'negro', 'cabeza', 'hablar')
    pieza(esfera(0.024, (0, -0.152, CY - 0.128), (1.1, 0.2, 0.45), u=12, v=6), 'lengua', 'cabeza', 'hablar', contorno=False)
    # Ojos cerrados (parpadeo): párpado entero con su línea de contorno.
    for s in (1, -1):
        pieza(esfera(OR * 1.08, (s * OX, -OZ, OY), polar=(0, math.pi * 0.62), grueso=0.004, rot=(0.15, 0, 0)), 'piel', 'cabeza', 'ojos_cerrados')

    # Peinados (casquetes con grosor un poco por encima del cráneo).
    def casquete(a0, a1, inclina, extra=1.06):
        return esfera(RH * extra, (0, 0.006, CY), (1, 0.98, SY), polar=(a0, a1), grueso=0.012, rot=(-inclina, 0, 0), u=22, v=12)
    pieza(casquete(0, math.pi * 0.52, 0.35), 'pelo', 'cabeza', 'pelo0')
    pieza(casquete(math.pi * 0.3, math.pi * 0.62, 0.75, 1.05), 'pelo', 'cabeza', 'pelo1')
    pieza(casquete(0, math.pi * 0.5, 0.3), 'pelo', 'cabeza', 'pelo2')
    pieza(piel_mod([(0, 0.06, CY + 0.12), (0, 0.11, CY - 0.02), (0, 0.1, CY - 0.17)], [(0, 1), (1, 2)], [(0.1, 0.06), (0.135, 0.07), (0.12, 0.05)], 2), 'pelo', 'cabeza', 'pelo2')
    pieza(casquete(0, math.pi * 0.5, 0.3), 'pelo', 'cabeza', 'pelo3')
    pieza(esfera(0.066, (0, 0.05, CY + RH * SY + 0.02)), 'pelo', 'cabeza', 'pelo3')
    pieza(casquete(0, math.pi * 0.45, 0.4), 'pelo', 'cabeza', 'pelo4')
    for i in range(9):
        a = -1.2 + i * 0.3
        pieza(cono(0.032, 0.0, 0.1, (math.sin(a) * 0.08, 0.02, CY + RH * SY * 0.93 + math.cos(a) * 0.01), rot=(-0.3, a * 0.7, 0)), 'pelo', 'cabeza', 'pelo4')
    # Rizos: bolas alrededor de la coronilla.
    for i in range(10):
        a = i / 10 * 2 * math.pi
        pieza(esfera(0.055, (math.cos(a) * 0.1, math.sin(a) * 0.09 + 0.02, CY + 0.1 + 0.04 * math.sin(a) ** 2), u=12, v=8), 'pelo', 'cabeza', 'pelo5')
    pieza(esfera(0.09, (0, 0.02, CY + 0.17), u=16, v=10), 'pelo', 'cabeza', 'pelo5')

    # Barba: mandíbula y parte baja del hocico, bigote y perilla.
    pieza(esfera(0.092, (0, -0.06, CY - 0.1), (1.26, 1.05, 0.98), polar=(math.pi * 0.6, math.pi), grueso=0.008), 'barba', 'cabeza', 'barba')
    pieza(esfera(RH * 1.03, (0, 0, CY), (1, 1.02, SY), polar=(math.pi * 0.6, math.pi * 0.92), grueso=0.01), 'barba', 'cabeza', 'barba')
    pieza(esfera(0.044, (0, -0.135, CY - 0.075), (1.55, 0.55, 0.42)), 'barba', 'cabeza', 'barba')
    pieza(esfera(0.03, (0, -0.09, CY - 0.2), (1, 0.8, 1.4)), 'barba', 'cabeza', 'barba')
    # Gafas redondas.
    for s in (1, -1):
        pieza(toro(OR * 1.1, 0.0065, (s * OX * 1.05, -OZ - OR * 0.72, OY), eje='y', u=24, v=5), 'montura', 'cabeza', 'gafas', contorno=False)
        pieza(caja((0.008, 0.15, 0.008), (s * (RH + 0.004), -0.04, OY)), 'montura', 'cabeza', 'gafas', contorno=False)
    pieza(caja((0.03, 0.007, 0.007), (0, -OZ - OR * 0.85, OY + 0.02)), 'montura', 'cabeza', 'gafas', contorno=False)
    # Gorra.
    pieza(esfera(RH * 1.1, (0, 0, CY + 0.04), (1, 1.04, SY * 0.9), polar=(0, math.pi * 0.38), grueso=0.012), 'gorra', 'cabeza', 'gorra')
    pieza(torno([(0.001, CY + 0.11), (0.11, CY + 0.11), (0.11, CY + 0.125), (0.001, CY + 0.125)], seg=24, esc=(1, 0.8, 1), c=(0, -0.09, 0)), 'gorra', 'cabeza', 'gorra')

    # Tronco redondeado: hombros caídos, pecho, algo de barriga. La camiseta cubre un poco la cadera.
    tronco = torno([(0.001, 0.88), (0.175, 0.88), (0.205, 0.93), (0.218, 1.03), (0.224, 1.14), (0.216, 1.25), (0.2, 1.33),
                    (0.172, 1.39), (0.128, 1.44), (0.07, 1.47), (0.001, 1.48)], seg=40, esc=(1, 0.64, 1))
    pieza(tronco, 'camisa', regla_tronco, barriga=True)
    pieza(piel_mod([(-0.17, 0, 1.36), (0, 0, 1.38), (0.17, 0, 1.36)], [(0, 1), (1, 2)], [(0.078, 0.062), (0.06, 0.05), (0.078, 0.062)], 2), 'camisa', 'pecho')
    # Cuello en pico con ribete.
    for s in (1, -1):
        b = caja((0.03, 0.018, 0.13), (0, 0, 0), 0.004)
        b.transform(Matrix.Translation((s * 0.03, -0.128, 1.41)) @ Matrix.Rotation(s * 0.42, 4, 'Y'))
        pieza(b, 'ribete', 'pecho', 'ribete')
    pieza(toro(0.064, 0.013, (0, 0, 1.455), u=20, v=6, esc=(1, 0.8, 1)), 'ribete', 'pecho', 'ribete')
    # Delantal.
    pieza(caja((0.37, 0.02, 0.62), (0, -0.15, 1.02), 0, 10), 'delantal', regla_tronco, 'delantal', barriga=True)
    # Bolso en bandolera: correa cruzada y bolso al costado.
    correa = toro(0.33, 0.011, (0, 0, 0), u=40, v=5, esc=(1, 0.5, 1))
    correa.transform(Matrix.Translation((0.0, 0.0, 1.12)) @ Matrix.Rotation(0.9, 4, 'Y'))
    pieza(correa, 'bolso', regla_tronco, 'bolso', barriga=True)
    pieza(caja((0.06, 0.2, 0.16), (0.255, 0.0, 0.9), 0.02), 'bolso', 'cadera', 'bolso', barriga=True)
    # Cámara de turista colgada del cuello.
    pieza(toro(0.1, 0.007, (0, -0.03, 1.32), u=24, v=4, esc=(1, 0.75, 1.6)), 'negro', 'pecho', 'camara', contorno=False, barriga=True)
    pieza(caja((0.13, 0.05, 0.08), (0, -0.165, 1.17), 0.012), 'negro', 'pecho', 'camara', barriga=True)
    lente = torno([(0.001, 0.0), (0.03, 0.0), (0.03, 0.05), (0.022, 0.052), (0.001, 0.05)], seg=16)
    lente.transform(Matrix.Translation((0, -0.19, 1.17)) @ Matrix.Rotation(math.pi / 2, 4, 'X'))
    pieza(lente, 'montura', 'pecho', 'camara', barriga=True)

    for s, L in ((1, 'I'), (-1, 'D')):
        hom, cod, mun = espejo(HOMBRO, s), espejo(CODO, s), espejo(MUNECA, s)
        # Manga acampanada con puño.
        eje = (cod - hom).normalized()
        manga = torno([(0.001, 0.06), (0.045, 0.045), (0.068, 0.0), (0.08, -0.12), (0.088, -0.22), (0.07, -0.225), (0.001, -0.226)], seg=24)
        manga.transform(Matrix.Translation(hom + Vector((0, 0, 0.1))) @ eje.to_track_quat('-Z', 'Y').to_matrix().to_4x4())
        pieza(manga, 'camisa', 'brazo' + L)
        puno = toro(0.086, 0.012, (0, 0, 0), u=20, v=6)
        puno.transform(Matrix.Translation(hom + Vector((0, 0, 0.1)) + eje * 0.215) @ eje.to_track_quat('Z', 'Y').to_matrix().to_4x4())
        pieza(puno, 'ribete', 'brazo' + L, 'ribete')
        # Brazo de una pieza con codo.
        brazo = piel_mod([hom + Vector((0, 0, 0.02)), cod, mun], [(0, 1), (1, 2)], [0.046, 0.042, 0.038], 2)
        pieza(brazo, 'antebrazo', regla_brazo(L, s))
        # Mano de cuatro dedos (tres y pulgar): palma y dedos con «Skin».
        bajo = Vector((0, -0.01, -1)).normalized()
        palma = mun + bajo * 0.06
        pts = [mun, palma]
        aris = [(0, 1)]
        rad = [0.036, (0.05, 0.03)]
        for k in (-1, 0, 1):
            base = palma + Vector((s * 0.0 + k * 0.026, -0.006, -0.035))
            punta = base + Vector((k * 0.008, -0.012, -0.06))
            pts += [base, punta]
            aris += [(1, len(pts) - 2), (len(pts) - 2, len(pts) - 1)]
            rad += [0.02, 0.019]
        pulgar0 = palma + Vector((-s * 0.0, -0.035, 0.012))
        pulgar1 = pulgar0 + Vector((-s * 0.01, -0.035, -0.03))
        pts += [pulgar0, pulgar1]
        aris += [(1, len(pts) - 2), (len(pts) - 2, len(pts) - 1)]
        rad += [0.02, 0.018]
        pieza(piel_mod(pts, aris, rad, 1), 'piel', 'mano' + L)

        # Pierna (pantalón) con rodilla.
        cad, rod, tob = espejo(CADERA, s), espejo(RODILLA, s), espejo(TOBILLO, s)
        pierna = piel_mod([cad + Vector((0, 0, 0.04)), rod, tob + Vector((0, 0, 0.02))], [(0, 1), (1, 2)], [0.104, 0.1, 0.098], 2)
        pieza(pierna, 'pantalon', regla_pierna(L, s))
        # Zapato redondeado con suela.
        pieza(esfera(0.07, tob + Vector((0, -0.045, -0.045)), (1.0, 1.75, 0.62), u=20, v=12), 'zapato', regla_zapato(L, s))

    # Cadera (une las perneras) y falda.
    pieza(esfera(0.206, (0, 0, 0.9), (1.0, 0.64, 0.42), u=28, v=14), 'pantalon', 'cadera', barriga=True)
    pieza(torno([(0.001, 0.98), (0.2, 0.98), (0.215, 0.9), (0.27, 0.72), (0.33, 0.5), (0.32, 0.48), (0.001, 0.48)], seg=36, esc=(1, 0.8, 1)),
          'pantalon', 'cadera', 'falda', barriga=True)


# ---------------------------------------------------------------- unir, pesar, animar y hornear
def unir(esq):
    bm = bmesh.new()
    reg, grp, cont, pesos, gordo = [], [], [], [], []
    for me, r, g, regla, c, bar in PIEZAS:
        ini = len(bm.verts)
        bm.from_mesh(me)
        bm.verts.ensure_lookup_table()
        for v in bm.verts[ini:]:
            reg.append(r)
            grp.append(g)
            cont.append(1 if c else 0)
            pesos.append(pesos_de(regla, v.co.copy()))
            gordo.append(barriga(v.co) if bar else Vector())
    bmesh.ops.triangulate(bm, faces=bm.faces)
    if '--detalle' in sys.argv:
        import collections
        cuenta = collections.Counter()
        for me_, r, g, regla, c, _ in PIEZAS:
            cuenta[(list(REG)[r], list(GRP)[g])] += sum(len(p.vertices) - 2 for p in me_.polygons)
        for k, n in cuenta.most_common(): print(k, n)
    me = bpy.data.meshes.new('persona')
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new('persona', me)
    ESC.collection.objects.link(ob)
    for n in esq.data.bones.keys():
        ob.vertex_groups.new(name=n)
    for i, w in enumerate(pesos):
        for n, x in w.items():
            if x > 1e-4:
                ob.vertex_groups[n].add([i], x, 'REPLACE')
    mod = ob.modifiers.new('esq', 'ARMATURE')
    mod.object = esq
    ob.parent = esq
    return ob, reg, grp, cont, gordo


def girar(pb, eje, ang):
    """Gira un hueso alrededor de un eje del mundo (en reposo), relativo a su padre."""
    qr = pb.bone.matrix_local.to_quaternion()
    q = Quaternion(Vector(eje), ang)
    pb.rotation_mode = 'QUATERNION'
    pb.rotation_quaternion = (qr.inverted() @ q @ qr) @ pb.rotation_quaternion


def reposo(esq):
    for pb in esq.pose.bones:
        pb.rotation_mode = 'QUATERNION'
        pb.rotation_quaternion = Quaternion()
        pb.location = Vector()


X, Y, Z = (1, 0, 0), (0, 1, 0), (0, 0, 1)


def pose_base(P, lado=0.1):
    # Brazos algo separados del cuerpo y codos un poco doblados: menos «muñeco de palo».
    girar(P['brazoI'], Y, -lado)
    girar(P['brazoD'], Y, lado)
    girar(P['antebrazoI'], X, -0.18)
    girar(P['antebrazoD'], X, -0.18)


def pose_andar(P, f, n):
    a = 2 * math.pi * f / n
    s = math.sin(a)
    reposo(ESQ)
    P['raiz'].location = Vector((0, 0, 0.035 * abs(math.cos(a))))   # bote (en ejes del hueso raíz: z arriba)
    girar(P['cadera'], Z, 0.08 * s)
    girar(P['pecho'], Z, -0.14 * s)
    girar(P['pecho'], X, -0.05)
    girar(P['cabeza'], Z, 0.06 * s)
    girar(P['cabeza'], X, 0.03 * math.cos(2 * a))
    for L, sg in (('I', 1), ('D', -1)):
        fase = s * sg
        girar(P['muslo' + L], X, -0.5 * fase)
        rod = max(0.0, math.sin(a * sg + (0 if sg > 0 else math.pi) + 1.3))
        girar(P['pierna' + L], X, 0.75 * rod + 0.08)
        girar(P['pie' + L], X, -0.25 * max(0.0, -fase))
        girar(P['brazo' + L], X, 0.45 * fase)
        girar(P['brazo' + L], Y, -0.1 * sg)
        girar(P['antebrazo' + L], X, -0.25 - 0.25 * max(0.0, fase))
        girar(P['mano' + L], X, -0.1)


def pose_quieto(P, f, n):
    a = 2 * math.pi * f / n
    reposo(ESQ)
    pose_base(P)
    girar(P['pecho'], X, 0.015 * math.sin(a))
    girar(P['cabeza'], Z, 0.04 * math.sin(a))
    girar(P['cabeza'], X, -0.02 * math.cos(a))
    girar(P['muslo' + 'I'], Y, -0.03)
    girar(P['muslo' + 'D'], Y, 0.03)


def pose_gesto(P, f, n):
    a = 2 * math.pi * f / n
    reposo(ESQ)
    pose_base(P, 0.18)
    girar(P['brazoI'], X, -0.45 - 0.15 * math.sin(a))
    girar(P['brazoD'], X, -0.4 - 0.15 * math.cos(a))
    girar(P['antebrazoI'], X, -0.7 - 0.25 * math.sin(a + 1))
    girar(P['antebrazoD'], X, -0.8 - 0.25 * math.cos(a + 0.5))
    girar(P['manoI'], Y, 0.3 * math.sin(a))
    girar(P['cabeza'], Y, 0.06 * math.sin(a))
    girar(P['cabeza'], X, 0.04 * math.sin(2 * a))


def pose_saludo(P, f, n):
    a = 2 * math.pi * f / n
    reposo(ESQ)
    pose_base(P)
    # Brazo derecho arriba por el costado y la mano moviéndose de lado a lado junto a la cabeza.
    girar(P['brazoD'], Y, 2.25)
    girar(P['brazoD'], X, -0.25)
    girar(P['antebrazoD'], Y, 0.4 + 0.3 * math.sin(a))
    girar(P['manoD'], Y, 0.2 * math.sin(a))
    girar(P['cabeza'], Y, 0.1)
    girar(P['pecho'], Y, -0.04)


def pose_mostrador(P, f, n):
    a = 2 * math.pi * f / n
    reposo(ESQ)
    pose_base(P)
    girar(P['brazoI'], X, -0.3)
    girar(P['antebrazoI'], X, -0.9)
    girar(P['brazoD'], X, -0.55 - 0.08 * math.sin(a))
    girar(P['antebrazoD'], X, -1.0)
    girar(P['cabeza'], X, 0.08)
    girar(P['pecho'], X, -0.05)


CLIPS = [('andar', pose_andar, 12), ('quieto', pose_quieto, 8), ('gesto', pose_gesto, 12), ('saludo', pose_saludo, 8), ('mostrador', pose_mostrador, 6)]


def main():
    global ESQ
    ESQ = crear_esqueleto()
    modelar()
    ob, reg, grp, cont, gordo = unir(ESQ)
    P = ESQ.pose.bones
    me0 = ob.data
    V = len(me0.vertices)
    tris = []
    for p in me0.polygons:
        tris += list(p.vertices)
    marcos = []
    clips = {}
    for nombre, f_pose, n in CLIPS:
        clips[nombre] = [len(marcos), n]
        for f in range(n):
            f_pose(P, f, n)
            bpy.context.view_layer.update()
            dg = bpy.context.evaluated_depsgraph_get()
            ev = ob.evaluated_get(dg)
            m = ev.to_mesh()
            pos = [(v.co.x, v.co.z, -v.co.y) for v in m.vertices]      # a ejes de three: y arriba, cara a +z
            nor = [(v.normal.x, v.normal.z, -v.normal.y) for v in m.vertices]
            ev.to_mesh_clear()
            marcos.append((pos, nor))
    # Cuantización: posición en 16 bits sobre la caja de todos los marcos, normal en 8 bits.
    mn = [min(p[k] for pos, _ in marcos for p in pos) for k in range(3)]
    mx = [max(p[k] for pos, _ in marcos for p in pos) for k in range(3)]
    cab = {'v': V, 't': len(tris) // 3, 'marcos': len(marcos), 'clips': clips, 'min': mn, 'max': mx,
           'regiones': list(REG.keys()), 'grupos': list(GRP.keys())}
    cuerpo = bytearray()
    cuerpo += struct.pack('<%dI' % len(tris), *tris)
    cuerpo += bytes(reg) + bytes(grp) + bytes(cont)
    for d in gordo:   # a ejes de three, en milímetros
        cuerpo += struct.pack('<3b', *[max(-127, min(127, int(round(c * 1000)))) for c in (d.x, d.z, -d.y)])
    while len(cuerpo) % 4:
        cuerpo += b'\0'
    for pos, nor in marcos:
        for p in pos:
            cuerpo += struct.pack('<3H', *[int(round((p[k] - mn[k]) / (mx[k] - mn[k]) * 65535)) for k in range(3)])
    for pos, nor in marcos:
        for n in nor:
            cuerpo += struct.pack('<3b', *[max(-127, min(127, int(round(n[k] * 127)))) for k in range(3)])
    js = json.dumps(cab).encode()
    js += b' ' * ((4 - len(js) % 4) % 4)
    with open(SALIDA, 'wb') as fh:
        fh.write(b'PERS' + struct.pack('<I', len(js)) + js + cuerpo)
    print('vértices', V, 'triángulos', len(tris) // 3, 'marcos', len(marcos), 'bytes', 8 + len(js) + len(cuerpo))


main()
