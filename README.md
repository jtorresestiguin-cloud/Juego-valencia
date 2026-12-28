# Criatures de València · Edició Groga 🐢

> **Versiones del proyecto:** juego 3D en el navegador (`index.html`), juego 2D de criaturas estilo Game Boy (`criatures/`), versión fotorrealista en Unreal Engine 5 para Mac/PC (guía en [`unreal/README.md`](unreal/README.md)) y **prototipo de dibujos animados de la Plaça de la Reina** (`reina/`).
>
> **`reina/`** · Ciutat Vella en estilo de dibujos animados (three.js r188 con WebGPU y respaldo WebGL 2), de la Llotja y el Mercat Central a las Torres de Serranos: calles, edificios y árboles reales (OSM, PNOA, arbolado municipal), sombreado de 3 tonos con trazo negro, y monumentos modelados a medida (Micalet, Puerta de los Hierros, Puerta de los Apóstoles, cimborrio, campanario de Santa Caterina, Plaça Redona, Llotja de la Seda, Mercat Central y Torres de Serranos). Unos 600 locales reales de OSM (tiendas, bares, restaurantes) están abiertos con su nombre y se puede comprar en ellos y en los puestos del Mercat; hay monedero, mochila, energía y cajeros. Ábrelo con un servidor local (`python3 -m http.server` y visita `/reina/`). Teclas: clic para mirar, WASD para andar, Mayús para correr, E para entrar en un local, I para la mochila, M para el mapa (toca un sitio para ir allí) y C para la vista de dron; en el móvil, izquierda para andar y derecha para mirar. Los datos se regeneran con `tools/reina/datos.js` y los modelos de mobiliario con `tools/reina/recursos.js`.

Juego de aventuras en **pixel art de Game Boy Color** ambientado en la **València real**, inspirado en la jugabilidad de las aventuras clásicas de criaturas de los 90 (en especial la edición amarilla). Todas las criaturas, nombres, personajes y gráficos son **originales** y están dibujados por código.

## Cómo jugar

Abre `index.html` en el navegador (no hace falta instalar nada) o publícalo con GitHub Pages. Funciona en ordenador y en móvil (con mando táctil de Game Boy).

| Tecla | Botón | Acción |
|---|---|---|
| Flechas / WASD | Cruceta | Moverse (un toque gira, mantener avanza) |
| Z / J / Espacio | A | Aceptar, hablar, leer carteles |
| X / K / Retroceso | B | Volver, acelerar el texto |
| Enter | START | Menú (Guía, Criaturas, Mochila, Ficha, Guardar…) |
| Shift / C | SELECT | Subir o bajar de la bici Valenbisi |
| M | — | Silenciar |

## La aventura

- Empiezas junto a las **Torres de Serrans**. Al intentar entrar en la hierba alta del Túria, la **Professora** te detiene, atrapa una **Careteta** (tortuga boba) y te la regala. Como no le gusta el cànter, **te sigue caminando por todo el mapa**; háblale para ver cómo está.
- Tu rival se queda con un **Gatet**, y os volveréis a ver al final.
- **8 maestros** te esperan delante de los monumentos, en este orden: Torres de Serrans (Tierra), Mercat Central (Bicho), Micalet (Volador), Plaça de l'Ajuntament (Fuego), Estació del Nord (Eléctrico), Plaça de Bous (Veneno), Parc Gulliver (Planta) y el Balneari de la Malva-rosa (Agua).
- Con las 8 medallas se abre la **Lliga** en la Ciutat de les Arts i les Ciències. Y después dicen que se ha visto una criatura legendaria en la playa…
- **47 criaturas** de fauna mediterránea en 10 tipos, con evoluciones: tortuga boba, gato callejero, cotorra del Túria, gaviota, mosquito, cigarra, lagartija, salamandra, pulpo, medusa, cangrejo, raya eléctrica, mochuelo, murciélago (el *rat penat* del escudo), abeja, caracol, flamenco, escorpión, erizo, luciérnaga, rana, escarabajo bombardero, rata y foca monje.
- **Combates por turnos** clásicos: equipo de 6, 4 ataques con PP, tabla de tipos, golpes críticos, estados (veneno, parálisis, sueño), experiencia, niveles, aprender ataques y evoluciones.
- Encuentros salvajes en la **hierba alta** de parques y del Túria y en la **arena** de la playa; cada zona tiene sus especies y niveles. Hay entrenadores que te ven y te retan.
- **Centros de Salud** (curar y ordenador para guardar criaturas), **mercados** (Cànters de Manises, orxata, fartons, paella, buñuelos…), **metro** entre las estaciones que descubras y **bici Valenbisi** tras la primera medalla.
- Guardado automático y manual en el navegador.

## El mapa

El mapa se genera al cargar a partir de datos reales: calles, edificios, parques, el Túria, la playa y el mar de **OpenStreetMap** (`data/valencia.js`) y los árboles del **inventario municipal de arbolado** (`data/arbolado.js`). Cada baldosa equivale a unos 5 m, así que se puede recorrer toda la zona entre Campanar y la Malva-rosa.

Para regenerar los datos:

```bash
OVERPASS=https://maps.mail.ru/osm/tools/overpass/api/interpreter node tools/fetch_tiles.js /tmp/raw.json
node tools/fetch_osm.js /tmp/raw.json
node tools/fetch_trees.js
```

## Código

Sin dependencias ni compilación (JavaScript con `<canvas>` a 160×144 píxeles):

- `js/font.js`: fuente pixelada 5×7 con acentos.
- `js/art.js`: paletas de 4 tonos, baldosas, personajes, tortuga compañera y monumentos.
- `js/creatures.js`: tipos, ataques, especies y su pixel art.
- `js/mapgen.js`: generación del mapa, zonas, entrenadores y lugares.
- `js/audio.js`: música y sonidos chiptune.
- `js/ui.js`: controles, textos y menús.
- `js/battle.js`: combates, objetos y pantallas de equipo.
- `js/game.js`: exploración, historia y guardado.

Datos del mapa © colaboradores de OpenStreetMap (ODbL). Arbolado © Ajuntament de València. Juego de fans sin relación con ninguna marca comercial.
