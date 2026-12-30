# Convierte avatares y animaciones de Microsoft Rocketbox (MIT) a GLB para el navegador.
#   python rocketbox_glb.py avatar <carpeta_avatar> <salida.glb> [tam_textura]
#   python rocketbox_glb.py anim <salida.glb> <nombre=archivo.fbx> ...
import sys, os, bpy

def limpiar():
    bpy.ops.wm.read_factory_settings(use_empty=True)

def importar(fbx):
    bpy.ops.import_scene.fbx(filepath=fbx, automatic_bone_orientation=False, ignore_leaf_bones=False)

def avatar(carpeta, salida, tam=1024):
    limpiar()
    nombre = os.path.basename(carpeta.rstrip('/'))
    importar(os.path.join(carpeta, 'Export', nombre + '.fbx'))
    tex = os.path.join(carpeta, 'Textures')
    # Texturas: TGA a tamaño reducido, empaquetadas en el GLB como JPEG/PNG.
    for img in bpy.data.images:
        ruta = bpy.path.abspath(img.filepath)
        if not os.path.exists(ruta):
            cand = os.path.join(tex, os.path.basename(ruta))
            if os.path.exists(cand): img.filepath = cand
        try:
            img.reload()
            if img.size[0] > tam: img.scale(tam, tam)
        except Exception as e: print('textura', img.name, e)
    for m in bpy.data.materials:
        print('material', m.name, [n.image.name for n in m.node_tree.nodes if n.type == 'TEX_IMAGE'] if m.use_nodes else '')
    for o in bpy.data.objects: print('obj', o.type, o.name, len(o.data.vertices) if o.type == 'MESH' else '')
    bpy.ops.export_scene.gltf(filepath=salida, export_format='GLB', export_animations=False, export_image_format='JPEG', export_jpeg_quality=82,
                              export_skins=True, export_morph=False, export_apply=False)

def anims(salida, pares):
    limpiar()
    arm = None
    for par in pares:
        nom, fbx = par.split('=', 1)
        fin = None
        if '@' in fbx: fbx, fin = fbx.rsplit('@', 1); fin = float(fin)
        antes = set(bpy.data.actions)
        importar(fbx)
        nuevas = [a for a in bpy.data.actions if a not in antes]
        objs = [o for o in bpy.context.selected_objects]
        armI = next(o for o in objs if o.type == 'ARMATURE')
        buena = armI.animation_data.action if armI.animation_data else None
        for x in nuevas:
            if x is not buena: bpy.data.actions.remove(x)
        buena.name = nom; buena.use_fake_user = True
        nuevas = [buena]
        if fin: buena['fin'] = fin
        if arm is None:
            arm = next(o for o in objs if o.type == 'ARMATURE')
            for o in objs:
                if o is not arm: bpy.data.objects.remove(o, do_unlink=True)
        else:
            for o in objs: bpy.data.objects.remove(o, do_unlink=True)
        print('accion', nom, [(a.name, a.frame_range[:]) for a in nuevas])
    # Cada acción como pista NLA para que el exportador las saque todas.
    arm.animation_data_create()
    for a in bpy.data.actions:
        tr = arm.animation_data.nla_tracks.new(); tr.name = a.name
        st = tr.strips.new(a.name, int(a.frame_range[0]), a)
        if a.get('fin'): st.action_frame_end = min(a['fin'], st.action_frame_end)
    arm.animation_data.action = None
    bpy.ops.export_scene.gltf(filepath=salida, export_format='GLB', export_animations=True, export_animation_mode='NLA_TRACKS', export_skins=True,
                              export_force_sampling=True, export_frame_step=2, export_optimize_animation_size=True)

a = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
if a[0] == 'avatar': avatar(a[1], a[2], int(a[3]) if len(a) > 3 else 1024)
else: anims(a[1], a[2:])
