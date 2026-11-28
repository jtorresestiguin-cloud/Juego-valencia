'use strict';
// ---------- Criaturas originales de fauna mediterránea: tipos, ataques, especies y su pixel art ----------
const TYPES = ['NOR', 'AGU', 'FUE', 'PLA', 'ELE', 'BIC', 'VOL', 'VEN', 'TIE', 'PSI'];
const TYPE_NAME = { NOR: 'NORMAL', AGU: 'AGUA', FUE: 'FUEGO', PLA: 'PLANTA', ELE: 'ELÉCTRICO', BIC: 'BICHO', VOL: 'VOLADOR', VEN: 'VENENO', TIE: 'TIERRA', PSI: 'PSÍQUICO' };
const CHART = {
  AGU: { FUE: 2, TIE: 2, AGU: 0.5, PLA: 0.5 }, FUE: { PLA: 2, BIC: 2, FUE: 0.5, AGU: 0.5 },
  PLA: { AGU: 2, TIE: 2, FUE: 0.5, PLA: 0.5, VOL: 0.5, BIC: 0.5, VEN: 0.5 }, ELE: { AGU: 2, VOL: 2, ELE: 0.5, PLA: 0.5, TIE: 0 },
  BIC: { PLA: 2, PSI: 2, FUE: 0.5, VOL: 0.5 }, VOL: { PLA: 2, BIC: 2, ELE: 0.5 }, VEN: { PLA: 2, BIC: 2, VEN: 0.5, TIE: 0.5 },
  TIE: { FUE: 2, ELE: 2, VEN: 2, PLA: 0.5, BIC: 0.5, VOL: 0 }, PSI: { VEN: 2, PSI: 0.5 }, NOR: {},
};
function typeMult(atk, defTypes) { let m = 1; for (const t of defTypes) { const v = (CHART[atk] || {})[t]; if (v !== undefined) m *= v; } return m; }

// ---- Ataques: [nombre, tipo, potencia, precisión, PP, efecto] ----
const MOVES = {
  embestida: ['Embestida', 'NOR', 40, 100, 35], aranazo: ['Arañazo', 'NOR', 40, 100, 35], mordisco: ['Mordisco', 'NOR', 60, 100, 25],
  aplaston: ['Aplastón', 'NOR', 85, 100, 15], veloz: ['Embate veloz', 'NOR', 40, 100, 30, { priority: 1 }], cola: ['Coletazo', 'NOR', 55, 95, 25],
  bufido: ['Bufido', 'NOR', 0, 100, 40, { stat: 'atk', n: -1 }], fiera: ['Mirada fiera', 'NOR', 0, 100, 30, { stat: 'def', n: -1 }],
  refugio: ['Refugio', 'NOR', 0, 100, 30, { stat: 'def', n: 1, self: true }], graznido: ['Graznido', 'NOR', 0, 100, 40, { stat: 'def', n: -1 }],
  chorro: ['Chorro', 'AGU', 40, 100, 25], burbujas: ['Burbujas', 'AGU', 30, 100, 30, { stat: 'spd', n: -1, chance: 30 }], remolino: ['Remolino', 'AGU', 65, 100, 15],
  marejada: ['Marejada', 'AGU', 90, 100, 10], tinta: ['Tinta', 'AGU', 0, 100, 20, { stat: 'acc', n: -1 }],
  brasa: ['Brasa', 'FUE', 40, 100, 25], traca: ['Traca', 'FUE', 65, 100, 15], mascleta: ['Mascletà', 'FUE', 95, 85, 5],
  hojarasca: ['Hojarasca', 'PLA', 40, 100, 25], zarzal: ['Zarzal', 'PLA', 60, 100, 20], huerta: ['Sol de huerta', 'PLA', 95, 90, 10],
  baba: ['Baba', 'PLA', 0, 100, 25, { stat: 'spd', n: -2 }],
  calambre: ['Calambre', 'ELE', 40, 100, 30], descarga: ['Descarga', 'ELE', 65, 100, 15], tormenta: ['Tormenta', 'ELE', 95, 85, 5],
  chispa: ['Chispa', 'ELE', 0, 90, 20, { status: 'par' }],
  picadura: ['Picadura', 'BIC', 40, 100, 30], zumbido: ['Zumbido', 'BIC', 60, 100, 20], enjambre: ['Enjambre', 'BIC', 85, 95, 10],
  picotazo: ['Picotazo', 'VOL', 35, 100, 35], aletazo: ['Aletazo', 'VOL', 60, 100, 20], picado: ['Picado', 'VOL', 85, 95, 10],
  aguijon: ['Aguijón', 'VEN', 40, 100, 30, { status: 'psn', chance: 30 }], acido: ['Ácido', 'VEN', 55, 100, 25], toxina: ['Toxina', 'VEN', 0, 85, 15, { status: 'psn' }],
  arena: ['Arena', 'TIE', 0, 100, 15, { stat: 'acc', n: -1 }], fango: ['Fango', 'TIE', 45, 100, 20], temblor: ['Temblor', 'TIE', 85, 100, 10],
  mirada: ['Mirada', 'PSI', 50, 100, 25], telequinesis: ['Telequinesis', 'PSI', 70, 100, 15], ondamental: ['Onda mental', 'PSI', 90, 100, 10],
  nana: ['Nana', 'PSI', 0, 60, 15, { status: 'slp' }],
};

// ---- Especies: tipos, estadísticas base [PS, Ataque, Defensa, Velocidad, Especial], ratio de captura, experiencia, evolución y ataques por nivel ----
// art: plan de dibujo y paleta [claro, medio-claro, medio, oscuro]
const SPECIES = [];
function sp(id, name, types, base, cr, exp, evo, learn, art, dex) { SPECIES[id] = { id, name, types, base, catchRate: cr, exp, evo, learn, art, dex }; }
sp(1, 'Careteta', ['AGU'], [44, 48, 65, 43, 50], 45, 66, [16, 2], [[1, 'embestida'], [1, 'refugio'], [7, 'chorro'], [13, 'burbujas'], [18, 'mordisco'], [24, 'remolino'], [31, 'aplaston'], [36, 'marejada']], { plan: 'turtle', pal: ['#ffffff', '#f8e8a0', '#50a860', '#102818'] }, 'Tortuga boba recién nacida. Corre al mar de noche guiándose por la luna.');
sp(2, 'Careta', ['AGU'], [59, 63, 80, 58, 65], 45, 143, [32, 3], null, { plan: 'turtle', pal: ['#ffffff', '#f8e0a0', '#3c9850', '#102818'], s: 1.08 }, 'Nada miles de kilómetros por el Mediterráneo y vuelve a la playa donde nació.');
sp(3, 'Caretàs', ['AGU', 'TIE'], [79, 83, 100, 78, 85], 45, 210, null, null, { plan: 'turtle', pal: ['#ffffff', '#f0d890', '#2c7c40', '#081808'], s: 1.18, spikes: true }, 'Su caparazón es tan duro que en él crecen algas y viven cangrejos.');
sp(4, 'Gatet', ['NOR'], [40, 55, 40, 70, 40], 190, 58, [22, 5], [[1, 'aranazo'], [1, 'bufido'], [8, 'veloz'], [15, 'mordisco'], [22, 'cola'], [30, 'aplaston']], { plan: 'cat', pal: ['#ffffff', '#f8c880', '#d07830', '#301808'] }, 'Gato callejero de El Carmen. Duerme al sol en los portales.');
sp(5, 'Gatàs', ['NOR'], [65, 80, 60, 105, 60], 75, 150, null, null, { plan: 'cat', pal: ['#ffffff', '#e8b070', '#b05818', '#281008'], s: 1.15, big: true }, 'El jefe de los tejados. Ninguna gaviota se atreve a quitarle el pescado.');
sp(6, 'Cotorrí', ['VOL'], [40, 45, 40, 56, 35], 255, 50, [20, 7], [[1, 'picotazo'], [1, 'graznido'], [9, 'veloz'], [15, 'aletazo'], [24, 'mordisco'], [32, 'picado']], { plan: 'bird', pal: ['#ffffff', '#c8f088', '#48b040', '#102810'], beak: 'hook' }, 'Cotorra verde que vive en grupos ruidosos en las palmeras del Túria.');
sp(7, 'Cotorra', ['VOL'], [63, 70, 55, 91, 55], 120, 122, null, null, { plan: 'bird', pal: ['#ffffff', '#b8e878', '#2c9030', '#081808'], beak: 'hook', s: 1.15, crest: true }, 'Construye nidos enormes de ramitas. Su grito se oye desde todo el barrio.');
sp(8, 'Gavineta', ['AGU', 'VOL'], [40, 45, 35, 60, 50], 190, 64, [25, 9], [[1, 'picotazo'], [1, 'graznido'], [8, 'chorro'], [14, 'aletazo'], [22, 'remolino'], [30, 'picado']], { plan: 'bird', pal: ['#ffffff', '#e0e8f0', '#90a0b8', '#202838'], beak: 'gull' }, 'Gaviota joven de la Malva-rosa. Le encanta robar bocadillos.');
sp(9, 'Gavinot', ['AGU', 'VOL'], [65, 80, 60, 85, 75], 75, 160, null, null, { plan: 'bird', pal: ['#ffffff', '#d8e0ec', '#7888a8', '#182030'], beak: 'gull', s: 1.2 }, 'Planea sobre el puerto vigilando las barcas de pesca.');
sp(10, 'Mosquit', ['BIC', 'VEN'], [35, 50, 30, 70, 30], 255, 48, [18, 11], [[1, 'picadura'], [5, 'aguijon'], [12, 'zumbido'], [20, 'toxina'], [26, 'enjambre']], { plan: 'insect', kind: 'mosquito', pal: ['#ffffff', '#d0d0e0', '#7070a0', '#181828'] }, 'Sale en las noches de verano. Nadie se libra de su picadura.');
sp(11, 'Mosquitàs', ['BIC', 'VOL'], [60, 80, 50, 100, 50], 90, 140, null, null, { plan: 'insect', kind: 'mosquito', pal: ['#ffffff', '#c0c8e0', '#5858a0', '#101028'], s: 1.2 }, 'Su zumbido despierta a toda una finca a la vez.');
sp(12, 'Xitxarra', ['BIC'], [45, 45, 55, 40, 45], 200, 52, [20, 13], [[1, 'embestida'], [6, 'zumbido'], [12, 'picadura'], [18, 'refugio'], [26, 'enjambre']], { plan: 'insect', kind: 'cicada', pal: ['#ffffff', '#d8e8a8', '#889048', '#202810'] }, 'Cigarra que canta en los pinos durante las horas de más calor.');
sp(13, 'Xitxarrot', ['BIC'], [70, 70, 80, 65, 70], 90, 145, null, null, { plan: 'insect', kind: 'cicada', pal: ['#ffffff', '#c8d890', '#687830', '#182008'], s: 1.18 }, 'Su canto es tan fuerte que hace vibrar las ventanas.');
sp(14, 'Sargantana', ['TIE'], [40, 50, 45, 65, 35], 190, 56, [24, 15], [[1, 'aranazo'], [1, 'arena'], [9, 'veloz'], [15, 'fango'], [24, 'mordisco'], [32, 'temblor']], { plan: 'lizard', pal: ['#ffffff', '#d8d8a0', '#8c8c50', '#202010'] }, 'Lagartija que toma el sol en los muros de piedra. Si la atrapas, suelta la cola.');
sp(15, 'Sargantanot', ['TIE'], [65, 80, 70, 95, 55], 75, 150, null, null, { plan: 'lizard', pal: ['#ffffff', '#d0d090', '#707838', '#181808'], s: 1.18, crest: true }, 'Vive en las murallas antiguas. Dicen que tiene siglos.');
sp(16, 'Salamandreta', ['FUE'], [39, 52, 43, 65, 50], 120, 62, [28, 17], [[1, 'aranazo'], [1, 'bufido'], [9, 'brasa'], [17, 'mordisco'], [24, 'traca'], [36, 'mascleta']], { plan: 'lizard', fire: true, pal: ['#fff8e8', '#f8c050', '#e05828', '#300808'] }, 'Se esconde en los rincones calientes. Su cola echa chispas como un petardo.');
sp(17, 'Salamandrot', ['FUE'], [68, 84, 68, 90, 80], 60, 170, null, null, { plan: 'lizard', fire: true, pal: ['#fff8e8', '#f8b040', '#d04018', '#280404'], s: 1.2, crest: true }, 'En marzo se pasea entre las fallas. Nadie sabe si las protege o las quema.');
sp(18, 'Polpet', ['AGU'], [45, 50, 40, 55, 60], 190, 60, [30, 19], [[1, 'chorro'], [1, 'tinta'], [10, 'embestida'], [18, 'remolino'], [26, 'mirada'], [34, 'marejada']], { plan: 'octopus', pal: ['#ffffff', '#f8b8c0', '#d86078', '#381018'] }, 'Pulpo pequeño y curioso que se esconde en las escolleras.');
sp(19, 'Polpàs', ['AGU', 'PSI'], [75, 75, 65, 75, 100], 60, 175, null, null, { plan: 'octopus', pal: ['#ffffff', '#f0a0b8', '#b84068', '#300818'], s: 1.2 }, 'Es tan listo que abre tarros y se escapa de los acuarios.');
sp(20, 'Meduseta', ['AGU', 'VEN'], [40, 40, 35, 70, 60], 190, 58, [30, 21], [[1, 'aguijon'], [8, 'chorro'], [14, 'toxina'], [21, 'acido'], [28, 'remolino']], { plan: 'jelly', pal: ['#ffffff', '#e8d0f8', '#a070d0', '#281838'] }, 'Llega a la playa en agosto. Más vale no tocarla.');
sp(21, 'Medusona', ['AGU', 'VEN'], [80, 70, 65, 100, 90], 60, 170, null, null, { plan: 'jelly', pal: ['#ffffff', '#e0c0f8', '#8850c0', '#200c30'], s: 1.25 }, 'Sus tentáculos miden más que un autobús de la EMT.');
sp(22, 'Cranquet', ['AGU', 'TIE'], [30, 65, 80, 40, 30], 225, 60, [28, 23], [[1, 'arena'], [1, 'embestida'], [9, 'chorro'], [16, 'fango'], [24, 'aplaston'], [32, 'temblor']], { plan: 'crab', pal: ['#ffffff', '#f8b078', '#d05828', '#301008'] }, 'Cangrejo que corre de lado por la orilla de la Malva-rosa.');
sp(23, 'Crancàs', ['AGU', 'TIE'], [55, 95, 115, 50, 50], 60, 165, null, null, { plan: 'crab', pal: ['#ffffff', '#f8a060', '#b84018', '#280800'], s: 1.2 }, 'Con sus pinzas puede partir una concha de mejillón.');
sp(24, 'Tremolosa', ['AGU', 'ELE'], [45, 45, 50, 60, 65], 150, 66, [30, 25], [[1, 'chorro'], [1, 'calambre'], [12, 'chispa'], [19, 'descarga'], [27, 'remolino'], [35, 'tormenta']], { plan: 'ray', pal: ['#ffffff', '#f0e0c0', '#a08860', '#282018'] }, 'Raya eléctrica que se entierra en la arena. Da calambres a quien la pisa.');
sp(25, 'Tremolot', ['AGU', 'ELE'], [75, 75, 70, 85, 100], 45, 175, null, null, { plan: 'ray', pal: ['#ffffff', '#e8d0a8', '#887040', '#201808'], s: 1.25 }, 'Con una descarga ilumina el fondo del mar durante un instante.');
sp(26, 'Mussolet', ['PSI', 'VOL'], [50, 40, 45, 50, 70], 120, 64, [32, 27], [[1, 'picotazo'], [1, 'mirada'], [11, 'nana'], [18, 'aletazo'], [25, 'telequinesis'], [36, 'ondamental']], { plan: 'owl', pal: ['#ffffff', '#e8d8b8', '#a08058', '#282010'] }, 'Mochuelo que vigila de noche desde los campanarios.');
sp(27, 'Mussolàs', ['PSI', 'VOL'], [80, 60, 70, 75, 110], 45, 180, null, null, { plan: 'owl', pal: ['#ffffff', '#e0d0a8', '#887048', '#201808'], s: 1.2 }, 'Lee los pensamientos con sus grandes ojos dorados.');
sp(28, 'Ratpenadet', ['VOL', 'VEN'], [40, 45, 35, 55, 40], 255, 49, [24, 29], [[1, 'mordisco'], [6, 'aguijon'], [12, 'aletazo'], [19, 'toxina'], [27, 'picado']], { plan: 'bat', pal: ['#ffffff', '#c8b0d8', '#705090', '#180c20'] }, 'Murciélago de las torres. Es el símbolo del escudo de la ciudad.');
sp(29, 'Ratpenat', ['VOL', 'VEN'], [75, 80, 70, 90, 75], 90, 159, null, null, { plan: 'bat', pal: ['#ffffff', '#b8a0d0', '#583878', '#100818'], s: 1.25 }, 'Vuela sobre la ciudad con las alas abiertas como en el escudo.');
sp(30, 'Abelleta', ['BIC', 'VOL'], [40, 35, 30, 50, 40], 255, 52, [22, 31], [[1, 'picadura'], [7, 'aguijon'], [13, 'zumbido'], [20, 'aletazo'], [27, 'enjambre']], { plan: 'insect', kind: 'bee', pal: ['#ffffff', '#f8e060', '#c89818', '#201808'] }, 'Abeja de los campos de azahar. Su miel sabe a naranja.');
sp(31, 'Abellot', ['BIC', 'VOL'], [65, 80, 40, 75, 60], 120, 155, null, null, { plan: 'insect', kind: 'bee', pal: ['#ffffff', '#f8d848', '#b08010', '#181000'], s: 1.2 }, 'Protege su colmena con un aguijón temible.');
sp(32, 'Caragolet', ['PLA'], [50, 40, 70, 20, 50], 190, 55, [26, 33], [[1, 'embestida'], [1, 'baba'], [9, 'hojarasca'], [16, 'refugio'], [23, 'zarzal'], [32, 'huerta']], { plan: 'snail', pal: ['#ffffff', '#f0d8a8', '#a87848', '#282010'] }, 'Caracol de huerta. Sale después de la lluvia. Ingrediente secreto de la paella.');
sp(33, 'Caragolàs', ['PLA', 'TIE'], [75, 65, 100, 35, 75], 75, 160, null, null, { plan: 'snail', pal: ['#ffffff', '#e8c890', '#886030', '#201808'], s: 1.2 }, 'Su concha es tan grande como una paellera.');
sp(34, 'Flamenquet', ['VOL', 'AGU'], [50, 55, 40, 55, 50], 150, 62, [30, 35], [[1, 'picotazo'], [6, 'chorro'], [13, 'aletazo'], [21, 'remolino'], [30, 'picado']], { plan: 'bird', beak: 'flamingo', legs: true, pal: ['#ffffff', '#f8c0c8', '#e87088', '#381820'] }, 'Flamenco de l’Albufera. Duerme sobre una sola pata.');
sp(35, 'Flamencàs', ['VOL', 'AGU'], [80, 85, 60, 85, 75], 60, 172, null, null, { plan: 'bird', beak: 'flamingo', legs: true, pal: ['#ffffff', '#f8a8b8', '#d85070', '#300c18'], s: 1.2 }, 'Cuando vuela en bandada tiñe el cielo de rosa al atardecer.');
sp(36, 'Escorpinet', ['VEN', 'TIE'], [40, 60, 55, 50, 30], 150, 60, [30, 37], [[1, 'aguijon'], [1, 'arena'], [10, 'aranazo'], [17, 'toxina'], [24, 'fango'], [32, 'temblor']], { plan: 'scorpion', pal: ['#ffffff', '#f0d090', '#a87830', '#281808'] }, 'Escorpión que vive bajo las piedras secas. Mejor no meter la mano.');
sp(37, 'Escorpinàs', ['VEN', 'TIE'], [70, 95, 85, 75, 55], 60, 170, null, null, { plan: 'scorpion', pal: ['#ffffff', '#e8c078', '#885818', '#201000'], s: 1.2 }, 'Su cola venenosa puede atravesar una tabla de madera.');
sp(38, 'Eriçonet', ['PLA', 'NOR'], [45, 45, 60, 40, 40], 190, 56, [26, 39], [[1, 'embestida'], [1, 'refugio'], [10, 'hojarasca'], [17, 'mordisco'], [24, 'zarzal'], [33, 'aplaston']], { plan: 'hedgehog', pal: ['#ffffff', '#e8d0b0', '#987050', '#282018'] }, 'Erizo que se esconde entre los setos del Jardí del Túria.');
sp(39, 'Eriçonàs', ['PLA', 'NOR'], [70, 70, 95, 60, 65], 75, 158, null, null, { plan: 'hedgehog', pal: ['#ffffff', '#e0c8a0', '#786040', '#201810'], s: 1.2 }, 'Se enrolla como una bola de pinchos y rueda cuesta abajo.');
sp(40, 'Lluerneta', ['BIC', 'ELE'], [40, 40, 40, 65, 55], 190, 58, [26, 41], [[1, 'picadura'], [1, 'calambre'], [10, 'chispa'], [17, 'zumbido'], [24, 'descarga'], [33, 'tormenta']], { plan: 'insect', kind: 'firefly', pal: ['#ffffff', '#f8f088', '#788838', '#181808'] }, 'Luciérnaga que ilumina los huertos en las noches de junio.');
sp(41, 'Lluernot', ['ELE', 'BIC'], [65, 65, 60, 100, 85], 75, 165, null, null, { plan: 'insect', kind: 'firefly', pal: ['#ffffff', '#f8f070', '#607020', '#101000'], s: 1.2 }, 'Su luz es tan fuerte que los barcos la confunden con un faro.');
sp(42, 'Granoteta', ['AGU', 'PLA'], [50, 50, 45, 50, 55], 190, 60, [26, 43], [[1, 'chorro'], [1, 'baba'], [9, 'hojarasca'], [16, 'burbujas'], [23, 'zarzal'], [31, 'marejada']], { plan: 'frog', pal: ['#ffffff', '#c8f0a0', '#58a848', '#102810'] }, 'Rana de las acequias. Su croar anuncia la lluvia.');
sp(43, 'Granotàs', ['AGU', 'PLA'], [80, 75, 70, 70, 85], 75, 168, null, null, { plan: 'frog', pal: ['#ffffff', '#b8e890', '#3c8c30', '#081808'], s: 1.2 }, 'Puede saltar de una orilla a otra de la acequia de un brinco.');
sp(44, 'Bombarder', ['FUE', 'BIC'], [60, 85, 70, 65, 70], 60, 140, null, [[1, 'picadura'], [1, 'brasa'], [12, 'refugio'], [20, 'traca'], [28, 'enjambre'], [38, 'mascleta']], { plan: 'insect', kind: 'beetle', pal: ['#fff8e8', '#f8b050', '#c84818', '#280800'] }, 'Escarabajo que lanza un chorro caliente que suena como un petardo.');
sp(45, 'Ratet', ['NOR'], [30, 56, 35, 72, 25], 255, 51, [20, 46], [[1, 'embestida'], [1, 'bufido'], [7, 'veloz'], [14, 'mordisco'], [23, 'cola']], { plan: 'cat', rat: true, pal: ['#ffffff', '#d8d0c8', '#888078', '#201c18'] }, 'Rata de las acequias. Lo come absolutamente todo.');
sp(46, 'Ratàs', ['NOR'], [55, 81, 60, 97, 50], 127, 116, null, null, { plan: 'cat', rat: true, pal: ['#ffffff', '#c8c0b8', '#686058', '#181410'], s: 1.15 }, 'Vive en el puerto y se cuela en los barcos para viajar.');
sp(47, 'Foca monjeta', ['AGU', 'PSI'], [100, 90, 90, 85, 125], 3, 255, null, [[1, 'remolino'], [1, 'mirada'], [40, 'ondamental'], [45, 'marejada'], [50, 'nana']], { plan: 'seal', pal: ['#ffffff', '#d0d8e0', '#687890', '#101820'], s: 1.2 }, 'Hace muchos años desapareció de estas costas. Dicen que ha vuelto.');
// las evoluciones heredan la lista de ataques de su forma básica
for (const s of SPECIES) if (s && !s.learn) { const pre = SPECIES.find(p => p && p.evo && p.evo[1] === s.id); let q = pre; while (q && !q.learn) q = SPECIES.find(p => p && p.evo && p.evo[1] === q.id); s.learn = q ? q.learn : [[1, 'embestida']]; }

// ---- Pixel art de las criaturas (generado por anatomía) ----
// g: envoltorio que escala coordenadas de 56 px al tamaño real del lienzo
function artG(r, k) { return { e: (x, y, rx, ry, c, f) => r.ellipse(x * k, y * k, rx * k, ry * k, c, f), p: (pts, c) => r.poly(pts.map(([x, y]) => [x * k, y * k]), c), l: (x0, y0, x1, y1, c, t = 1) => r.line(x0 * k, y0 * k, x1 * k, y1 * k, c, Math.max(1, t * k)), rc: (x, y, w, h, c) => r.rect(Math.round(x * k), Math.round(y * k), Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k)), c), px: (x, y, c) => r.set(x * k, y * k, c) }; }
function eye(g, x, y, s = 1, back) { if (back) return; g.e(x, y, 3 * s, 3.4 * s, 0); g.e(x - 0.6 * s, y + 0.4 * s, 1.6 * s, 2 * s, 3); g.px(x - 1.5 * s, y - 1.5 * s, 0); }
const PLANS = {
  turtle(g, a, b) { const s = a.s || 1;
    for (const [x, y] of [[12, 40], [44, 40], [16, 50], [40, 50]]) g.e(x, y, 7 * s, 4 * s, 1);
    g.e(28, 40, 19 * s, 14 * s, 2); g.e(28, 37, 13 * s, 9 * s, 1);
    for (const [x, y] of [[28, 36], [20, 39], [36, 39], [24, 45], [32, 45]]) g.e(x, y, 3.4 * s, 2.6 * s, 2);
    if (a.spikes) for (let i = 0; i < 5; i++) g.p([[14 + i * 7, 30], [17 + i * 7, 20], [20 + i * 7, 30]], 1);
    if (!b) { g.e(28, 22 - 2 * s, 9 * s, 8 * s, 1); eye(g, 24, 21 - 2 * s, s); eye(g, 33, 21 - 2 * s, s); g.l(25, 27, 31, 27, 3); } },
  cat(g, a, b) { const s = a.s || 1;
    g.l(44, 46, 52, a.rat ? 40 : 26, a.rat ? 1 : 2, a.rat ? 1.5 : 4); g.e(28, 42, 14 * s, 11 * s, 2); g.e(22, 51, 4, 3, 1); g.e(34, 51, 4, 3, 1);
    g.e(28, 24, 13 * s, 11 * s, 2);
    if (a.rat) { g.e(16, 14, 5, 5, 1); g.e(40, 14, 5, 5, 1); } else { g.p([[15, 20], [17, 6], [25, 16]], 2); g.p([[41, 20], [39, 6], [31, 16]], 2); g.p([[17, 17], [18, 10], [22, 16]], 1); g.p([[39, 17], [38, 10], [34, 16]], 1); }
    if (a.big) g.e(28, 38, 7, 6, 1);
    if (!b) { g.e(28, 29, 6 * s, 4 * s, 1); eye(g, 22, 23, s); eye(g, 34, 23, s); g.px(28, 28, 3); for (const d of [-1, 1]) { g.l(28 + d * 7, 29, 28 + d * 15, 27, 3); g.l(28 + d * 7, 31, 28 + d * 15, 32, 3); } } else g.e(28, 26, 10, 8, 1); },
  bird(g, a, b) { const s = a.s || 1, legs = a.legs;
    if (legs) { g.l(25, 42, 24, 55, 3); g.l(31, 42, 34, 55, 3); }
    g.e(28, legs ? 34 : 40, 13 * s, 12 * s, 2); g.e(28, legs ? 37 : 43, 8 * s, 8 * s, 1);
    g.p([[16, legs ? 30 : 36], [4, legs ? 40 : 46], [18, legs ? 44 : 48]], 2); g.p([[40, legs ? 30 : 36], [52, legs ? 40 : 46], [38, legs ? 44 : 48]], 2);
    const hy = legs ? 12 : 22; if (legs) g.l(28, 26, 30, hy + 6, 2, 4);
    g.e(29, hy, 10 * s, 9 * s, a.beak === 'gull' ? 0 : 2); if (a.crest) g.p([[24, hy - 7], [28, hy - 18], [32, hy - 7]], 2);
    if (!b) { eye(g, 25, hy - 1, s * 0.9); eye(g, 34, hy - 1, s * 0.9);
      if (a.beak === 'hook') { g.p([[26, hy + 3], [34, hy + 3], [30, hy + 11]], 1); g.p([[29, hy + 6], [33, hy + 4], [30, hy + 11]], 3); }
      else if (a.beak === 'flamingo') { g.p([[26, hy + 3], [34, hy + 3], [31, hy + 12], [29, hy + 13]], 0); g.p([[29, hy + 9], [31, hy + 12], [29, hy + 14]], 3); }
      else g.p([[26, hy + 3], [34, hy + 3], [30, hy + 9]], a.beak === 'gull' ? 1 : 1); }
    g.l(22, 54, 34, 54, 1); },
  owl(g, a, b) { const s = a.s || 1; g.e(28, 34, 17 * s, 18 * s, 2); g.e(28, 40, 10 * s, 11 * s, 1); g.p([[11, 20], [14, 6], [20, 16]], 2); g.p([[45, 20], [42, 6], [36, 16]], 2);
    if (!b) { g.e(21, 24, 7, 7, 1); g.e(35, 24, 7, 7, 1); g.e(21, 24, 4.5, 4.5, 0); g.e(35, 24, 4.5, 4.5, 0); g.e(21, 24, 2.5, 3, 3); g.e(35, 24, 2.5, 3, 3); g.p([[26, 29], [30, 29], [28, 34]], 1); }
    for (let i = 0; i < 3; i++) g.l(20 + i * 8, 52, 21 + i * 8, 55, 3); },
  insect(g, a, b) { const s = a.s || 1, k = a.kind;
    if (k === 'mosquito') { for (const d of [-1, 1]) { g.l(28, 36, 28 + d * 20, 54, 3); g.l(28, 32, 28 + d * 22, 44, 3); } g.e(16, 20, 11, 5, 0); g.e(40, 20, 11, 5, 0); g.e(28, 36, 5 * s, 12 * s, 2); g.e(28, 20, 6, 6, 2); if (!b) { eye(g, 25, 19, 0.8); eye(g, 31, 19, 0.8); g.l(28, 24, 28, 34, 3); } return; }
    if (k === 'cicada' || k === 'bee' || k === 'firefly') { g.e(15, 26, 11, 7, 0); g.e(41, 26, 11, 7, 0); }
    if (k === 'beetle') { g.e(28, 36, 17 * s, 15 * s, 2); g.l(28, 22, 28, 50, 3); g.e(22, 32, 4, 3, 1); g.e(34, 32, 4, 3, 1); }
    else { g.e(28, 38, 11 * s, 14 * s, 2); if (k === 'bee') for (let y = 32; y < 50; y += 6) g.rc(18, y, 20, 3, 3); if (k === 'firefly') g.e(28, 46, 8 * s, 7 * s, 0); if (k === 'cicada') g.e(28, 38, 6, 10, 1); }
    for (const d of [-1, 1]) { g.l(28 + d * 9, 40, 28 + d * 17, 50, 3); g.l(28 + d * 9, 34, 28 + d * 18, 40, 3); }
    g.e(28, 20, 9 * s, 8 * s, k === 'bee' ? 3 : 2);
    if (!b) { eye(g, 23, 19, s); eye(g, 33, 19, s); g.l(24, 13, 18, 4, 3); g.l(32, 13, 38, 4, 3); } },
  lizard(g, a, b) { const s = a.s || 1;
    g.l(36, 44, 52, 50, 2, 6); g.l(50, 50, 54, 40, 2, 4); if (a.fire) { g.e(53, 37, 4, 6, 1); g.e(53, 38, 2, 3, 0); }
    g.e(28, 40, 15 * s, 9 * s, 2); for (const [x, y] of [[16, 49], [38, 49], [14, 34], [40, 34]]) g.e(x, y, 4, 3, 2);
    if (a.fire) for (const [x, y] of [[22, 38], [30, 36], [36, 42]]) g.e(x, y, 2.5, 2, 1); else g.e(28, 42, 9, 4, 1);
    if (a.crest) for (let i = 0; i < 4; i++) g.p([[18 + i * 6, 32], [21 + i * 6, 26], [24 + i * 6, 32]], 1);
    g.e(18, 26, 11 * s, 8 * s, 2); if (!b) { eye(g, 14, 23, s); eye(g, 23, 22, s); g.l(10, 30, 20, 30, 3); } },
  octopus(g, a, b) { const s = a.s || 1; for (let i = 0; i < 6; i++) { const x = 10 + i * 7; g.l(x + 2, 34, x + (i % 2 ? 4 : -2), 54, 2, 5); g.e(x + (i % 2 ? 4 : -2), 54, 2, 2, 1); }
    g.e(28, 24, 16 * s, 16 * s, 2); g.e(23, 17, 5, 4, 1); if (!b) { eye(g, 22, 30, s); eye(g, 34, 30, s); g.e(28, 37, 3, 2, 3); } },
  jelly(g, a, b) { const s = a.s || 1; for (let i = 0; i < 5; i++) { const x = 16 + i * 6; g.l(x, 30, x + (i % 2 ? 3 : -3), 54, 1, 2); }
    g.e(28, 26, 18 * s, 14 * s, 1, (x, y, dx, dy) => dy > 0.55 ? -1 : (dx * dx + dy * dy > 0.6 ? 2 : 1)); g.e(28, 22, 8, 6, 0); if (!b) { eye(g, 22, 26, 0.8); eye(g, 34, 26, 0.8); } },
  crab(g, a, b) { const s = a.s || 1; for (const d of [-1, 1]) { for (let i = 0; i < 3; i++) g.l(28 + d * 12, 40 + i * 3, 28 + d * 24, 46 + i * 4, 2, 2); g.l(28 + d * 12, 32, 28 + d * 20, 22, 2, 3); g.e(28 + d * 21, 17, 6 * s, 7 * s, 2); g.p([[28 + d * 18, 12], [28 + d * 27, 10], [28 + d * 22, 18]], -1); }
    g.e(28, 38, 16 * s, 11 * s, 2); g.e(28, 35, 10, 5, 1); if (!b) { g.l(23, 30, 22, 22, 3); g.l(33, 30, 34, 22, 3); eye(g, 22, 22, 0.8); eye(g, 34, 22, 0.8); } },
  ray(g, a, b) { const s = a.s || 1; g.l(28, 40, 30, 56, 2, 3); g.p([[2, 30], [28, 14 - 4 * s], [54, 30], [28, 46]], 2); g.e(28, 31, 12 * s, 10 * s, 1); if (!b) { eye(g, 23, 26, 0.8); eye(g, 33, 26, 0.8); g.l(25, 35, 31, 35, 3); } for (const [x, y] of [[14, 30], [42, 30]]) g.e(x, y, 2, 2, 0); },
  bat(g, a, b) { const s = a.s || 1; for (const d of [-1, 1]) g.p([[28, 28], [28 + d * 27, 14], [28 + d * 24, 30], [28 + d * 18, 26], [28 + d * 14, 38], [28 + d * 6, 34]], 2);
    g.e(28, 32, 9 * s, 11 * s, 2); g.e(28, 21, 8, 7, 2); g.p([[21, 18], [22, 7], [26, 16]], 2); g.p([[35, 18], [34, 7], [30, 16]], 2); if (!b) { eye(g, 25, 21, 0.8); eye(g, 31, 21, 0.8); g.p([[26, 26], [28, 29], [27, 26]], 0); g.p([[30, 26], [28, 29], [29, 26]], 0); } },
  snail(g, a, b) { const s = a.s || 1; g.e(28, 48, 24, 6, 1); g.e(32, 32, 16 * s, 16 * s, 2); g.e(32, 32, 10 * s, 10 * s, 1); g.e(32, 32, 5 * s, 5 * s, 2); g.e(12, 40, 7, 10, 1); g.l(10, 32, 6, 18, 1, 2); g.l(14, 32, 16, 18, 1, 2); if (!b) { eye(g, 6, 18, 0.7); eye(g, 16, 18, 0.7); g.l(9, 44, 14, 44, 3); } },
  frog(g, a, b) { const s = a.s || 1; for (const d of [-1, 1]) { g.e(28 + d * 16, 48, 8, 4, 2); g.e(28 + d * 9, 50, 4, 3, 1); } g.e(28, 38, 17 * s, 13 * s, 2); g.e(28, 42, 11 * s, 8 * s, 1);
    g.e(20, 24, 6, 6, 2); g.e(36, 24, 6, 6, 2); if (!b) { eye(g, 20, 23, s); eye(g, 36, 23, s); g.l(20, 34, 36, 34, 3); } },
  scorpion(g, a, b) { const s = a.s || 1; g.l(40, 40, 48, 20, 2, 5); g.l(48, 20, 38, 10, 2, 4); g.p([[36, 8], [40, 4], [40, 12]], 3);
    for (const d of [-1, 1]) { for (let i = 0; i < 3; i++) g.l(28 + d * 6, 42 + i * 3, 28 + d * 18, 50 + i * 2, 3); g.l(28 + d * 9, 34, 28 + d * 18, 26, 2, 3); g.e(28 + d * 20, 22, 5, 6, 2); }
    g.e(28, 40, 12 * s, 9 * s, 2); g.e(28, 38, 7, 4, 1); if (!b) { eye(g, 25, 33, 0.7); eye(g, 31, 33, 0.7); } },
  hedgehog(g, a, b) { const s = a.s || 1; for (let i = 0; i < 9; i++) { const t = Math.PI * (0.15 + i / 10); g.p([[28 + Math.cos(t) * 10, 36 - Math.sin(t) * 8], [28 + Math.cos(t) * 24 * s, 36 - Math.sin(t) * 22 * s], [28 + Math.cos(t + 0.2) * 10, 36 - Math.sin(t + 0.2) * 8]], 2); }
    g.e(28, 38, 17 * s, 13 * s, 2); g.e(24, 42, 11, 9, 1); g.e(14, 44, 4, 3, 3); if (!b) { eye(g, 20, 38, 0.8); eye(g, 28, 38, 0.8); } g.e(20, 52, 3, 2, 1); g.e(32, 52, 3, 2, 1); },
  seal(g, a, b) { const s = a.s || 1; g.e(30, 42, 20 * s, 12 * s, 2); g.e(46, 50, 7, 4, 2); g.e(16, 48, 6, 3, 1); g.e(22, 26, 12 * s, 11 * s, 2); g.e(19, 30, 6, 4, 1); if (!b) { eye(g, 17, 24, s); eye(g, 27, 24, s); g.px(19, 30, 3); for (const d of [-1, 1]) g.l(19 + d * 2, 31, 19 + d * 9, 30, 3); } g.e(30, 44, 10, 5, 1); },
};
const ART_CACHE = new Map();
function creatureArt(id, back) {
  const k = id + (back ? 'b' : 'f'); let c = ART_CACHE.get(k); if (c) return c;
  const sp = SPECIES[id], size = back ? 28 : 56, r = new Raster(size, size);
  PLANS[sp.art.plan](artG(r, size / 56), sp.art, back);
  r.outline(3);
  c = r.toCanvas(sp.art.pal); ART_CACHE.set(k, c); return c;
}

// ---- Instancias de criaturas ----
function calcStat(base, iv, lvl, hp) { return hp ? Math.floor((base + iv) * 2 * lvl / 100) + lvl + 10 : Math.floor((base + iv) * 2 * lvl / 100) + 5; }
function expForLevel(l) { return l * l * l; }
function makeMon(id, lvl, opts = {}) {
  const s = SPECIES[id];
  const m = { id, lvl, iv: opts.iv || [0, 1, 2, 3, 4].map(() => randi(0, 15)), exp: expForLevel(lvl), status: null, nick: null };
  const moves = s.learn.filter(([l]) => l <= lvl).map(([, mv]) => mv);
  m.moves = [...new Set(moves)].slice(-4).map(k => ({ k, pp: MOVES[k][4] }));
  recalcMon(m); m.hp = m.maxhp; return m;
}
function recalcMon(m) {
  const b = SPECIES[m.id].base, hpFrac = m.maxhp ? m.hp / m.maxhp : 1;
  m.maxhp = calcStat(b[0], m.iv[0], m.lvl, true); m.atk = calcStat(b[1], m.iv[1], m.lvl); m.def = calcStat(b[2], m.iv[2], m.lvl); m.spd = calcStat(b[3], m.iv[3], m.lvl); m.spc = calcStat(b[4], m.iv[4], m.lvl);
  if (m.hp !== undefined) m.hp = Math.max(m.hp > 0 ? 1 : 0, Math.round(m.maxhp * hpFrac));
}
function monName(m) { return m.nick || SPECIES[m.id].name; }
function rand(a, b) { return a + Math.random() * (b - a); }
function randi(a, b) { return Math.floor(a + Math.random() * (b - a + 1)); }
function pick(a) { return a[Math.floor(Math.random() * a.length)]; }
function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
