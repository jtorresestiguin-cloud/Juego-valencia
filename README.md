# VLC: Ciutat Oberta 🍊

Juego 3D de mundo abierto ambientado en la **València real**: las calles, edificios (con su altura), parques, árboles y playa salen de **OpenStreetMap**, al estilo de los juegos de mundo abierto de coches y crimen, pero con **muñecos animados de aspecto cartoon** y necesidades al estilo de los simuladores de vida.

## Cómo jugar

No hace falta instalar nada: abre `index.html` en el navegador (Chrome, Edge o Firefox).
Si tu navegador bloquea archivos locales, sírvelo con cualquier servidor estático:

```bash
python3 -m http.server 8000   # y abre http://localhost:8000
```

### Controles

| Tecla | Acción |
|---|---|
| WASD / flechas | Andar / conducir |
| Ratón (clic para capturar) | Mover la cámara |
| Shift | Correr |
| Espacio | Saltar / freno de mano |
| E | Subir/bajar del coche, comprar, interactuar |
| G | Saludar a la gente |
| H | Claxon |
| Rueda | Zoom |
| Q | Calidad gráfica: alta / media / baja (también `index.html?q=media`) |
| V | Primera persona (a pie y al volante) |
| O | Modo realista (gemelo digital) / modo dibujos |
| U | Ocultar la interfaz (modo cine) |
| P | Pausa · M silenciar |

En móvil/tablet aparecen un joystick y botones táctiles.

## Gráficos

- **Postproceso cinematográfico**: oclusión ambiental (GTAO), bloom en luces y neones, antialiasing SMAA, gradación de color cálida, viñeta y grano de película. Tres niveles de calidad (tecla **Q**).
- **Cielo físico** con el sol real y **reflejos de entorno** en carrocerías, cristales, ventanas y agua.
- **Calles con materiales PBR** generados por código: asfalto con áridos, grietas y manchas; baldosa hidráulica valenciana en las aceras; losas de piedra en las plazas; bordillos, líneas de carril, pasos de cebra, semáforos y contenedores de basura. Cerca se ve la textura; a lo lejos, la ortofoto real.
- **Coches modelados**: carrocería curva por tipo (utilitario, berlina, deportivo, furgoneta, taxi, policía y autobús), pintura metalizada con barniz, cristales reflectantes, llantas, matrículas y faros que brillan de noche.
- **Follaje con tarjetas de hojas** (como en los juegos de mundo abierto) para los 81.750 árboles reales, y palmeras con hojas curvadas.
- **Fachadas con relieve**: zócalo, cornisa, impostas, marcos, alféizares, sombra en el hueco de las ventanas y rótulos de neón en los bajos.
- **Personajes con proporciones humanas** y materiales PBR.

## Aspecto realista (como el Gemelo Digital VLC)

El juego usa el mismo motor visual que el modo *Realista* del [Gemelo Digital VLC](https://github.com/jtorresestiguin-cloud/Gemelo-digital-VLC):

- **Ortofoto PNOA del IGN** (hasta ~25 cm/píxel) proyectada sobre el suelo y los tejados, en tres niveles de detalle que siguen al jugador. Se descarga en directo del IGN (sin clave); si no hay conexión, el juego pasa al modo dibujos.
- **Fachadas** con ventanas por planta, bajos comerciales, balcones, persianas valencianas y luces encendidas de noche, con los colores de fachada habituales de València.
- **Los 81.750 árboles del inventario municipal** de la zona, con su altura, copa y tipo (palmeras, coníferas, frondosas y naranjos).
- **Sol en su posición real** sobre València para el día de hoy, cielo, niebla y luz dorada al amanecer y al atardecer, y tonos ACES. El reloj del juego empieza a la hora real de València.

## Qué hay en la ciudad

- **El mapa real** de unos 6 × 4 km: Ciutat Vella, l'Eixample, Russafa, el Jardí del Túria, el Pla del Real, el Cabanyal y la Malva-rosa. Las misiones usan los nombres reales de las calles.
- **Monumentos**: Micalet y Catedral, Torres de Serrans, Mercat Central, Plaça de l'Ajuntament con su falla, Plaça de Bous, Ciutat de les Arts i les Ciències, Parc Gulliver y el Jardí del Túria, playa de la Malva-rosa con xiringuito.
- **Crea tu personaje** al empezar (peinado, piel, ropa, nombre).
- **Necesidades** (hambre, energía, diversión, salud): come paella, bebe orxata, ve a la playa y saluda a la gente.
- **Coches**: tráfico con IA, coches aparcados, taxis, autobuses de la EMT, deportivos. Se puede robar coches… pero cuidado.
- **Policía** con nivel de búsqueda de 5 estrellas, persecuciones y detenciones.
- **Misiones**: reparto de paellas contrarreloj, carreras de taxi, 30 naranjas escondidas.
- **Eventos**: ciclo día/noche, **mascletà** a las 14:00, **cremà** de la falla por la noche, fuegos artificiales a medianoche.

## Técnica

### Regenerar el mapa

`data/valencia.js` se genera con `tools/fetch_osm.js` a partir de OpenStreetMap:

```bash
node tools/fetch_osm.js                       # descarga directa de Overpass
# o, si el servidor tiene límite de tiempo, por trozos:
OVERPASS=https://maps.mail.ru/osm/tools/overpass/api/interpreter node tools/fetch_tiles.js /tmp/raw.json
node tools/fetch_osm.js /tmp/raw.json
```

Datos del mapa © colaboradores de OpenStreetMap, disponibles bajo licencia [ODbL](https://www.openstreetmap.org/copyright). Ortofoto PNOA © [Instituto Geográfico Nacional](https://www.ign.es) (CC BY 4.0). Arbolado © Ajuntament de València (datos abiertos del Geoportal); se regenera con `node tools/fetch_trees.js`.

### Código

- [three.js](https://threejs.org) r160 con sus módulos de postproceso empaquetados en `lib/three-bundle.js` (licencia MIT; se regenera con `tools/build-three.sh`). El juego no necesita compilación.
- Todo el contenido (edificios, personajes, coches, texturas y sonidos) se genera por código.
- `js/world.js` ciudad real, monumentos y colisiones · `js/roads.js` grafo de calles para tráfico y peatones · `js/people.js` muñecos · `js/cars.js` vehículos · `js/game.js` jugador, policía, misiones, HUD.
