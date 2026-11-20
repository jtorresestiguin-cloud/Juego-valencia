# VLC: Ciutat Oberta 🍊

Juego 3D de mundo abierto ambientado en **València**, al estilo de los juegos de mundo abierto de coches y crimen, pero con **muñecos animados de aspecto cartoon** y necesidades al estilo de los simuladores de vida.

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
| P | Pausa · M silenciar |

En móvil/tablet aparecen un joystick y botones táctiles.

## Qué hay en la ciudad

- **Monumentos**: Micalet y Catedral, Torres de Serrans, Mercat Central, Plaça de l'Ajuntament con su falla, Plaça de Bous, Ciutat de les Arts i les Ciències, Parc Gulliver y el Jardí del Túria, playa de la Malva-rosa con xiringuito.
- **Crea tu personaje** al empezar (peinado, piel, ropa, nombre).
- **Necesidades** (hambre, energía, diversión, salud): come paella, bebe orxata, ve a la playa y saluda a la gente.
- **Coches**: tráfico con IA, coches aparcados, taxis, autobuses de la EMT, deportivos. Se puede robar coches… pero cuidado.
- **Policía** con nivel de búsqueda de 5 estrellas, persecuciones y detenciones.
- **Misiones**: reparto de paellas contrarreloj, carreras de taxi, 30 naranjas escondidas.
- **Eventos**: ciclo día/noche, **mascletà** a las 14:00, **cremà** de la falla por la noche, fuegos artificiales a medianoche.

## Técnica

- [three.js](https://threejs.org) r160 incluido en `lib/` (licencia MIT), sin dependencias ni compilación.
- Todo el contenido (edificios, personajes, coches, texturas y sonidos) se genera por código.
- `js/world.js` ciudad y colisiones · `js/people.js` muñecos y peatones · `js/cars.js` vehículos · `js/game.js` jugador, policía, misiones, HUD.
