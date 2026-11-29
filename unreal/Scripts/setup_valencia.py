"""
Paso 1 · Monta el mapa de València fotorrealista en Unreal Engine 5.

Crea el nivel /Game/Valencia/Valencia con:
  - CesiumGeoreference centrado en la Plaça de la Reina
  - Google Photorealistic 3D Tiles (vía Cesium ion) con colisión para poder caminar
  - Cielo y sol reales (CesiumSunSky) a las 18:00 de un día de verano en València
  - Punto de salida del jugador en la Plaça de la Reina
  - El modo de juego de la plantilla Third Person (personaje con cámara al hombro)

Uso: en Unreal, menú Herramientas (Tools) > Ejecutar script de Python… (Execute Python Script…)
y elige este archivo. Antes, guarda tu token de Cesium ion en un archivo de texto llamado
token_cesium.txt junto a este script (ese archivo NO se sube a GitHub).
"""
import os
import unreal

# ---------- Ajustes ----------
LAT, LON = 39.47440, -0.37580          # Plaça de la Reina
ALTURA_SUELO = 63.0                    # altura elipsoidal aproximada del suelo (m): 13 m sobre el mar + 50 m de geoide
GOOGLE_3D_TILES_ION_ID = 2275207       # «Google Photorealistic 3D Tiles» en Cesium ion
NIVEL = '/Game/Valencia/Valencia'

def log(msg):
    unreal.log('[València] ' + msg)

def aviso(msg):
    unreal.log_warning('[València] ' + msg)

def leer_token():
    carpeta = os.path.dirname(os.path.abspath(__file__))
    ruta = os.path.join(carpeta, 'token_cesium.txt')
    if not os.path.exists(ruta):
        unreal.EditorDialog.show_message('Falta el token de Cesium',
            'No encuentro token_cesium.txt junto al script.\n\nCrea ese archivo en:\n' + carpeta +
            '\ny pega dentro tu token de Cesium ion (sólo el token, en una línea).', unreal.AppMsgType.OK)
        raise SystemExit
    return open(ruta, encoding='utf-8').read().strip()

def poner(obj, prop, valor):
    try:
        obj.set_editor_property(prop, valor)
        return True
    except Exception as e:
        aviso('No se pudo poner %s = %s (%s)' % (prop, valor, e))
        return False

def clase_blueprint(nombre_parcial):
    """Busca una clase Blueprint por nombre en todo el proyecto (p. ej. la del modo de juego Third Person)."""
    reg = unreal.AssetRegistryHelpers.get_asset_registry()
    filtro = unreal.ARFilter(class_names=['Blueprint'], recursive_paths=True, package_paths=['/Game'])
    for a in reg.get_assets(filtro):
        if nombre_parcial.lower() in str(a.asset_name).lower():
            bp = unreal.EditorAssetLibrary.load_blueprint_class(str(a.package_name))
            if bp:
                return bp
    return None

def main():
    if not hasattr(unreal, 'CesiumGeoreference'):
        unreal.EditorDialog.show_message('Falta Cesium for Unreal',
            'No encuentro el complemento Cesium for Unreal.\n\nInstálalo desde Fab y actívalo en Edición > Complementos (Plugins), reinicia Unreal y vuelve a ejecutar este script.',
            unreal.AppMsgType.OK)
        return
    token = leer_token()

    nivel_sub = unreal.get_editor_subsystem(unreal.LevelEditorSubsystem)
    actores = unreal.get_editor_subsystem(unreal.EditorActorSubsystem)

    # 1. Nivel nuevo y vacío
    if unreal.EditorAssetLibrary.does_asset_exist(NIVEL):
        if unreal.EditorDialog.show_message('El nivel ya existe', '¿Quieres borrarlo y crearlo de nuevo?', unreal.AppMsgType.YES_NO) != unreal.AppReturnType.YES:
            return
        unreal.EditorAssetLibrary.delete_asset(NIVEL)
    nivel_sub.new_level(NIVEL)
    log('Nivel creado: ' + NIVEL)

    # 2. Georreferencia: el origen del mundo de Unreal está en la Plaça de la Reina
    geo = actores.spawn_actor_from_class(unreal.CesiumGeoreference, unreal.Vector(0, 0, 0))
    geo.set_actor_label('Georreferencia València')
    poner(geo, 'origin_latitude', LAT)
    poner(geo, 'origin_longitude', LON)
    poner(geo, 'origin_height', ALTURA_SUELO)

    # 3. La ciudad fotografiada en 3D (Google Photorealistic 3D Tiles)
    tiles = actores.spawn_actor_from_class(unreal.Cesium3DTileset, unreal.Vector(0, 0, 0))
    tiles.set_actor_label('València fotorrealista (Google 3D Tiles)')
    try:
        poner(tiles, 'tileset_source', unreal.TilesetSource.FROM_CESIUM_ION)
    except Exception:
        pass
    poner(tiles, 'ion_asset_id', GOOGLE_3D_TILES_ION_ID)
    poner(tiles, 'ion_access_token', token)
    poner(tiles, 'create_physics_meshes', True)       # colisión para poder caminar sobre la ciudad
    poner(tiles, 'maximum_screen_space_error', 8.0)   # más detalle cerca de la cámara
    poner(tiles, 'preload_ancestors', True)
    poner(tiles, 'preload_siblings', True)
    poner(tiles, 'georeference', geo)

    # 4. Cielo y sol reales
    sunsky_cls = unreal.EditorAssetLibrary.load_blueprint_class('/CesiumForUnreal/CesiumSunSky')
    if sunsky_cls:
        sky = actores.spawn_actor_from_class(sunsky_cls, unreal.Vector(0, 0, 0))
        sky.set_actor_label('Sol y cielo de València')
        for prop, val in (('TimeZone', 1.0), ('SolarTime', 18.0), ('Day', 15), ('Month', 7), ('Year', 2026), ('UseDaylightSavingTime', True)):
            poner(sky, prop, val)
    else:
        aviso('No encontré CesiumSunSky; añádelo a mano desde el panel de Cesium.')
        actores.spawn_actor_from_class(unreal.DirectionalLight, unreal.Vector(0, 0, 10000))
        actores.spawn_actor_from_class(unreal.SkyAtmosphere, unreal.Vector(0, 0, 0))
        actores.spawn_actor_from_class(unreal.SkyLight, unreal.Vector(0, 0, 0))

    # 5. Punto de salida un poco por encima del suelo de la plaza
    start = actores.spawn_actor_from_class(unreal.PlayerStart, unreal.Vector(0, 0, 400))
    start.set_actor_label('Salida · Plaça de la Reina')

    # 6. Modo de juego de la plantilla Third Person
    modo = clase_blueprint('ThirdPersonGameMode')
    if modo:
        ajustes = unreal.EditorLevelLibrary.get_editor_world().get_world_settings()
        poner(ajustes, 'default_game_mode', modo)
        log('Modo de juego: ' + modo.get_name())
    else:
        aviso('No encontré BP_ThirdPersonGameMode. ¿Creaste el proyecto con la plantilla Third Person?')

    nivel_sub.save_current_level()
    log('¡Listo! Pulsa Play (▶) para caminar por València.')
    unreal.EditorDialog.show_message('¡València lista!',
        'Nivel creado y guardado.\n\nLa ciudad tarda unos segundos en cargar la primera vez.\nCuando se vea, pulsa el botón Play (▶) de arriba para caminar con el personaje.',
        unreal.AppMsgType.OK)

main()
