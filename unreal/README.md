# València en Unreal Engine 5 · Guía paso a paso (Mac, desde cero)

Objetivo final: un juego de mundo abierto con aspecto lo más realista posible en la València real, con marcador estilo San Andreas y misiones de tradiciones (la Tomatina, bous al carrer, mascletà…). Avanzamos **paso a paso**: tú pruebas cada paso en tu Mac y me cuentas (o me mandas una captura) qué ves.

> **Qué esperar.** Unreal 5 con la València fotografiada en 3D se ve muy real desde el aire y a media distancia. A pie de calle las fotos 3D se ven algo «derretidas» (es fotogrametría). Más adelante podremos mejorar zonas concretas con modelos y materiales detallados. Los vídeos de TikTok son generados por IA: el objetivo es acercarse, no igualarlos.

---

## Paso 0 · Lo que necesitas

- Un **Mac con chip Apple (M1, M2, M3 o M4)**. Compruébalo en  → «Acerca de este Mac» → «Chip». Con un Mac Intel no funcionará bien.
- **16 GB de memoria** o más (con 8 GB funcionará muy justo).
- Unos **60 GB libres** en el disco y conexión a internet.
- Tu **token de Cesium ion** (el mismo del gemelo digital).

## Paso 1 · Instalar Unreal Engine

1. Ve a **epicgames.com**, descarga **Epic Games Launcher** e instálalo (arrástralo a Aplicaciones).
2. Ábrelo e inicia sesión (o crea una cuenta gratuita de Epic).
3. A la izquierda, pulsa **Unreal Engine** → pestaña **Biblioteca** → botón **+** junto a «Versiones del motor».
4. Elige la versión **5.x más reciente que sea compatible con Cesium for Unreal**. En la página de Cesium for Unreal en Fab (paso 2) aparece la lista de versiones compatibles. Pulsa **Instalar**. Tarda un rato (unos 30-40 GB).

## Paso 2 · Instalar Cesium for Unreal (la València fotografiada)

1. Entra en **fab.com** con tu cuenta de Epic y busca **Cesium for Unreal**. Es gratis: pulsa **Añadir a mi biblioteca**.
2. Vuelve al Launcher → **Unreal Engine** → **Biblioteca** → baja hasta **Contenido de Fab** → busca Cesium for Unreal → **Instalar en el motor** → elige tu versión.
3. En tu cuenta de **Cesium ion** (ion.cesium.com) → **Asset Depot** → busca **Google Photorealistic 3D Tiles** → **Add to my assets**. Sin esto el token no puede cargar la ciudad.

## Paso 3 · Crear el proyecto

1. En el Launcher pulsa **Iniciar** (el botón amarillo de tu versión de Unreal).
2. En la ventana de proyectos elige **Juegos** → **Third Person** (tercera persona).
3. A la derecha: **Blueprint** (no C++), **Contenido de inicio: desactivado**.
4. Nombre del proyecto: **ValenciaGTA**. Ubicación: tu carpeta **Documentos**. Pulsa **Crear**.
5. Se abrirá el editor con un personaje en un escenario gris. Es normal.

## Paso 4 · Activar los complementos

1. Menú **Editar → Complementos** (Edit → Plugins).
2. Busca **Cesium** y marca **Cesium for Unreal**.
3. Busca **Python** y comprueba que **Python Editor Script Plugin** está marcado.
4. Pulsa **Reiniciar ahora**.

## Paso 5 · Descargar el script y poner tu token

1. En tu carpeta del proyecto (`Documentos/ValenciaGTA`) crea una carpeta llamada **Scripts**.
2. Abre en el navegador el archivo `unreal/Scripts/setup_valencia.py` de este repositorio en GitHub, pulsa el botón **Download raw file** (flecha hacia abajo) y guárdalo en esa carpeta **Scripts**.
3. Abre **TextEdit**, menú **Formato → Convertir en texto normal**, pega **sólo tu token de Cesium ion** y guárdalo en la misma carpeta **Scripts** con el nombre **token_cesium.txt**.
   - Este archivo es tu clave personal: no lo compartas ni lo subas a GitHub.

## Paso 6 · Crear València

1. En Unreal: menú **Herramientas → Ejecutar script de Python…** (Tools → Execute Python Script…).
2. Elige `Documentos/ValenciaGTA/Scripts/setup_valencia.py`.
3. Espera al mensaje **«¡València lista!»**. Verás aparecer la ciudad poco a poco: es la Plaça de la Reina, con el Micalet y la catedral.

## Paso 7 · ¡A caminar!

1. Espera a que los edificios se vean nítidos alrededor.
2. Pulsa **Play (▶)** en la barra de arriba.
3. Controles: **WASD** para andar, **ratón** para la cámara, **Espacio** para saltar y **Esc** para salir del juego.

Cuando lo tengas, mándame una captura y seguimos con el paso siguiente.

---

## Si algo falla

| Problema | Solución |
|---|---|
| El personaje cae al vacío al pulsar Play | La ciudad aún no se había cargado. Espera a verla nítida en el editor antes de pulsar Play. Si sigue pasando, en el panel **Outliner** selecciona «Salida · Plaça de la Reina» y en **Detalles → Ubicación Z** pon **1500**. |
| No se ve la ciudad (todo negro o vacío) | Revisa que añadiste «Google Photorealistic 3D Tiles» a tus assets de Cesium ion (paso 2.3) y que `token_cesium.txt` sólo contiene el token. |
| Mensaje «Falta Cesium for Unreal» | Repite el paso 2 y el paso 4, y reinicia Unreal. |
| No aparece «Ejecutar script de Python» | Activa **Python Editor Script Plugin** (paso 4). |
| Va muy lento | Arriba a la derecha del visor: **Configuración → Escalabilidad del motor → Media**. |
| El personaje sale en otro sitio | Envíame una captura del panel **Outliner** y del **Registro de salida** (Ventana → Registro de salida). |

## Hoja de ruta

1. **València fotorrealista + personaje en tercera persona** (este paso).
2. Cámara y control estilo GTA + **marcador de San Andreas** (arma, hora, dinero, estrellas, radar, OBJETIVO).
3. **Coches** que se pueden conducir (plantilla de vehículos de Unreal).
4. **Misión de la Tomatina**, en la calle real de Buñol, que también está en las fotos 3D de Google.
5. **Gente por las calles** con personajes realistas (MetaHumans u otros de Fab, según lo que funcione en Mac).
6. Más misiones: bous al carrer, mascletà y cremà, el Mercat Central, la Malva-rosa.

Nota: las fotos 3D de Google tienen sus propias condiciones de uso. Para un proyecto personal no hay problema; si algún día quieres publicar o vender el juego habrá que revisarlas.
