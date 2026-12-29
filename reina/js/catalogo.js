// Qué se vende en cada tipo de local real de OSM (shop=*, amenity=*) y en los puestos del Mercat.
// Cada producto: [id, nombre, precio en €, icono, energía que da al comerlo o beberlo (0 = no se come)].

export const GRUPOS = {
  restaurante: { titulo: 'Restaurante', color: '#c0392b', fondo: '#ffd9a0', items: [
    ['paella', 'Paella valenciana', 14, '🥘', 45], ['arros_negre', 'Arròs negre', 13, '🦑', 40], ['all_i_pebre', 'All i pebre', 15, '🍲', 40],
    ['fideua', 'Fideuà', 13, '🍝', 40], ['esgarraet', 'Esgarraet', 8, '🫑', 20], ['clotxines', 'Clòtxines', 8, '🦪', 20],
    ['braves', 'Patates braves', 5.5, '🍟', 18], ['aigua', 'Agua', 1.8, '💧', 6]] },
  pizzeria: { titulo: 'Pizzería', color: '#d35400', fondo: '#ffe0b0', items: [
    ['pizza', 'Pizza margarita', 9, '🍕', 40], ['lasanya', 'Lasaña', 10, '🍝', 40], ['tiramisu', 'Tiramisú', 5, '🍰', 15], ['refresc', 'Refresco', 2.5, '🥤', 6]] },
  asiatico: { titulo: 'Cocina asiática', color: '#8e44ad', fondo: '#f3d9ff', items: [
    ['ramen', 'Ramen', 11, '🍜', 40], ['sushi', 'Bandeja de sushi', 12, '🍣', 35], ['gyozas', 'Gyozas', 6, '🥟', 20], ['te', 'Té verde', 2, '🍵', 5]] },
  rapida: { titulo: 'Comida rápida', color: '#e67e22', fondo: '#fff0b8', items: [
    ['hamburguesa', 'Hamburguesa', 8, '🍔', 35], ['kebab', 'Kebab', 6.5, '🌯', 35], ['patates', 'Patatas fritas', 3, '🍟', 15], ['refresc', 'Refresco', 2.5, '🥤', 6]] },
  cafeteria: { titulo: 'Cafetería', color: '#7b4a2a', fondo: '#ffe6c2', items: [
    ['cafe_llet', 'Café con leche', 1.8, '☕', 8], ['cremaet', 'Cremaet', 3, '☕', 10], ['croissant', 'Croissant', 2, '🥐', 12],
    ['bocata', 'Bocadillo de tortilla', 5, '🥖', 30], ['torrada', 'Tostada con tomate', 3, '🍞', 15], ['suc', 'Zumo de naranja', 3, '🍊', 12]] },
  bar: { titulo: 'Bar', color: '#a0522d', fondo: '#ffdcb0', items: [
    ['esmorzaret', 'Esmorzaret', 7.5, '🥪', 40], ['refresc', 'Refresco', 2.5, '🥤', 6], ['olives', 'Olivas', 2.5, '🫒', 6],
    ['sepia', 'Sepia a la plancha', 9, '🦑', 25], ['braves', 'Patates braves', 5.5, '🍟', 18], ['clotxines', 'Clòtxines', 8, '🦪', 20]] },
  heladeria: { titulo: 'Horchatería y heladería', color: '#2e86c1', fondo: '#e0f2ff', items: [
    ['orxata', 'Horchata', 3, '🥛', 14], ['fartons', 'Fartons', 0.9, '🥖', 8], ['granissat', 'Granizado de limón', 3, '🍋', 10],
    ['gelat_torro', 'Helado de turrón', 3.5, '🍨', 12], ['gelat_xoco', 'Helado de chocolate', 3.5, '🍦', 12]] },
  horno: { titulo: 'Horno', color: '#b9770e', fondo: '#ffe9b5', items: [
    ['pa', 'Barra de pan', 1.2, '🥖', 10], ['coca_llanda', 'Coca de llanda', 2.5, '🍰', 14], ['panquemao', 'Panquemao', 3, '🍞', 16],
    ['rosquilletes', 'Rosquilletas', 2, '🥨', 8], ['fartons', 'Fartons', 0.9, '🥖', 8], ['croissant', 'Croissant', 2, '🥐', 12]] },
  dulceria: { titulo: 'Pastelería y chocolatería', color: '#784212', fondo: '#ffe0d0', items: [
    ['bombons', 'Bombones', 6, '🍫', 10], ['xocolata', 'Chocolate a la taza', 3, '☕', 18], ['torro', 'Turrón', 6, '🍬', 12], ['bunyols', 'Buñuelos', 3, '🍩', 15]] },
  recuerdos: { titulo: 'Recuerdos', color: '#c2185b', fondo: '#ffe0ec', items: [
    ['ventall', 'Abanico', 6, '🪭', 0], ['micalet', 'Figura del Micalet', 9, '🏰', 0], ['iman', 'Imán de la Llotja', 3.5, '🧲', 0],
    ['tassa', 'Taza de València', 7, '☕', 0], ['ninot', 'Ninot fallero', 12, '🎎', 0], ['postal', 'Postal', 1, '✉️', 0], ['samarreta', 'Camiseta «València»', 12, '👕', 0]] },
  moda: { titulo: 'Moda', color: '#6c3483', fondo: '#f1e0ff', items: [
    ['samarreta', 'Camiseta', 15, '👕', 0], ['espardenyes', 'Espardenyes', 18, '🩴', 0], ['gorra', 'Gorra', 12, '🧢', 0],
    ['ulleres', 'Gafas de sol', 20, '🕶️', 0], ['mocador', 'Pañuelo', 9, '🧣', 0], ['bossa', 'Bolso', 25, '👜', 0]] },
  joyeria: { titulo: 'Joyería', color: '#b7950b', fondo: '#fff6cc', items: [
    ['anell', 'Anillo', 30, '💍', 0], ['arracades', 'Pendientes', 22, '💎', 0], ['collar', 'Collar', 35, '📿', 0], ['rellotge', 'Reloj', 45, '⌚', 0]] },
  ultramarinos: { titulo: 'Ultramarinos', color: '#1e8449', fondo: '#e2f7da', items: [
    ['aigua', 'Agua', 1, '💧', 6], ['taronges', 'Bolsa de naranjas', 2.5, '🍊', 10], ['orxata_b', 'Horchata en botella', 2.8, '🥛', 12],
    ['xocolata_t', 'Tableta de chocolate', 1.8, '🍫', 10], ['torro', 'Turrón', 6, '🍬', 12], ['pipes', 'Pipas', 1.2, '🌻', 4], ['pa', 'Barra de pan', 1.2, '🥖', 10]] },
  libreria: { titulo: 'Librería', color: '#1f618d', fondo: '#dcecff', items: [
    ['llegendes', 'Leyendas de València', 14, '📕', 0], ['mapa', 'Mapa de Ciutat Vella', 3, '🗺️', 0], ['quadern', 'Cuaderno', 4, '📓', 0],
    ['comic', 'Cómic', 9, '📚', 0], ['postal', 'Postal', 1, '✉️', 0]] },
  bici: { titulo: 'Bicis', color: '#117a65', fondo: '#d6f5ee', items: [
    ['lloguer', 'Alquiler de bici (1 h)', 5, '🚲', 0], ['timbre', 'Timbre', 6, '🔔', 0], ['casc', 'Casco', 25, '⛑️', 0], ['aigua', 'Agua', 1.5, '💧', 6]] },
  kiosco: { titulo: 'Quiosco', color: '#5d6d7e', fondo: '#e8eef4', items: [
    ['segell', 'Sello', 1.5, '📮', 0], ['postal', 'Postal', 1, '✉️', 0], ['diari', 'Periódico', 1.8, '📰', 0], ['xiclets', 'Chicles', 1, '🍬', 2]] },
  belleza: { titulo: 'Belleza', color: '#d81b60', fondo: '#ffe3ef', items: [
    ['tall', 'Corte de pelo', 15, '💇', 0], ['perfum', 'Perfume de azahar', 30, '🌸', 0], ['crema', 'Crema solar', 9, '🧴', 0], ['ulleres', 'Gafas de sol', 20, '🕶️', 0]] },
  hogar: { titulo: 'Artesanía y hogar', color: '#935116', fondo: '#fde7cf', items: [
    ['ceramica', 'Cerámica de Manises', 18, '🏺', 0], ['botijo', 'Botijo', 10, '🏺', 0], ['paellera', 'Paellera', 16, '🍳', 0],
    ['cistella', 'Cesta de mimbre', 14, '🧺', 0], ['taulell', 'Azulejo pintado', 6, '🔲', 0]] },
  tienda: { titulo: 'Tienda', color: '#566573', fondo: '#eef0f2', items: [
    ['postal', 'Postal', 1, '✉️', 0], ['ventall', 'Abanico', 6, '🪭', 0], ['aigua', 'Agua', 1.2, '💧', 6], ['iman', 'Imán de València', 3, '🧲', 0]] },
  cajero: { titulo: 'Cajero automático', color: '#2c3e50', fondo: '#dfe6ee', items: [] },
  // Puestos del Mercat Central.
  m_fruta: { titulo: 'Frutería', color: '#e67e22', fondo: '#fff0c8', items: [
    ['taronges', 'Kilo de naranjas', 1.8, '🍊', 12], ['platans', 'Plátanos', 2.2, '🍌', 12], ['pomes', 'Manzanas', 2, '🍎', 10], ['maduixes', 'Fresas', 3, '🍓', 10], ['caquis', 'Caquis de la Ribera', 2.5, '🟠', 10]] },
  m_verdura: { titulo: 'Verdulería', color: '#27ae60', fondo: '#e4f8dc', items: [
    ['tomaques', 'Tomates del Perelló', 3, '🍅', 8], ['carxofes', 'Alcachofas', 3.5, '🥬', 6], ['pebrots', 'Pimientos', 2.5, '🫑', 6], ['bajoqueta', 'Bajoqueta y garrofó', 4, '🫛', 6]] },
  m_peix: { titulo: 'Pescadería', color: '#2874a6', fondo: '#dff0fb', items: [
    ['orada', 'Dorada', 9, '🐟', 0], ['gambes', 'Gambas', 14, '🦐', 0], ['sepia_c', 'Sepia', 10, '🦑', 0], ['clotxines_c', 'Clòtxines', 5, '🦪', 0]] },
  m_carn: { titulo: 'Carnicería', color: '#c0392b', fondo: '#ffe2de', items: [
    ['pollastre', 'Pollo para paella', 7, '🍗', 0], ['conill', 'Conejo', 8, '🍖', 0], ['costella', 'Costillas', 6, '🍖', 0]] },
  m_embotit: { titulo: 'Embutidos', color: '#922b21', fondo: '#fbe0d8', items: [
    ['pernil', 'Jamón (100 g)', 6, '🥓', 15], ['llonganissa', 'Longaniza', 4, '🌭', 15], ['botifarra', 'Morcilla', 3.5, '🌭', 15]] },
  m_olives: { titulo: 'Olivas y salazones', color: '#4d7c0f', fondo: '#eef7d8', items: [
    ['olives', 'Olivas partidas', 3, '🫒', 6], ['mojama', 'Mojama', 9, '🐟', 12], ['tonyina', 'Hueva de atún', 8, '🐟', 12]] },
  m_secs: { titulo: 'Frutos secos', color: '#a04000', fondo: '#fbe8d3', items: [
    ['cacaus', 'Cacaus del collaret', 2.5, '🥜', 10], ['xufes', 'Chufas', 3, '🌰', 8], ['ametles', 'Almendras', 4, '🌰', 10], ['pipes', 'Pipas', 1.2, '🌻', 4]] },
  m_orxata: { titulo: 'Horchatería', color: '#2e86c1', fondo: '#e0f2ff', items: [
    ['orxata', 'Horchata', 3, '🥛', 14], ['fartons', 'Fartons', 0.9, '🥖', 8], ['granissat', 'Granizado de café', 3, '☕', 10]] },
  m_especies: { titulo: 'Especias', color: '#d4ac0d', fondo: '#fff4cc', items: [
    ['safra', 'Azafrán', 7, '🌼', 0], ['pebre_roig', 'Pimentón', 2.5, '🌶️', 0], ['romer', 'Romero', 1.5, '🌿', 0]] },
  m_forn: { titulo: 'Horno del mercado', color: '#b9770e', fondo: '#ffe9b5', items: [
    ['pa', 'Pan de pueblo', 1.6, '🥖', 10], ['coca_llanda', 'Coca de llanda', 2.5, '🍰', 14], ['empanadilla', 'Empanadilla', 1.8, '🥟', 14]] },
  m_arros: { titulo: 'Arroz y legumbres', color: '#b08d57', fondo: '#fbf1dc', items: [
    ['arros', 'Arroz bomba (1 kg)', 2.8, '🍚', 0], ['garrofo', 'Garrofó seco', 3.5, '🫘', 0], ['cigrons', 'Garbanzos', 2.2, '🫘', 0], ['oli', 'Aceite de oliva', 6.5, '🫒', 0]] },
  m_formatge: { titulo: 'Quesería', color: '#ca6f1e', fondo: '#fff1d6', items: [
    ['formatge', 'Queso de cabra', 6, '🧀', 15], ['tronxo', 'Queso tierno', 4.5, '🧀', 15], ['mel', 'Miel de azahar', 7, '🍯', 12]] },
};

export function grupoDe(clase, cocina = '') {
  const c = String(cocina).toLowerCase();
  if (clase === 'restaurant' || clase === 'fast_food') {
    if (/pizza|italian/.test(c)) return 'pizzeria';
    if (/sushi|japanese|asian|chinese|thai|indian|korean|vietnam|ramen/.test(c)) return 'asiatico';
    if (clase === 'fast_food' || /burger|kebab|american|sandwich|chicken/.test(c)) return 'rapida';
    return 'restaurante';
  }
  const T = {
    cafe: 'cafeteria', coffee: 'cafeteria', tea: 'cafeteria', bar: 'bar', pub: 'bar', ice_cream: 'heladeria',
    bakery: 'horno', pastry: 'dulceria', confectionery: 'dulceria', chocolate: 'dulceria', gift: 'recuerdos', souvenir: 'recuerdos',
    clothes: 'moda', shoes: 'moda', fashion_accessories: 'moda', bag: 'moda', boutique: 'moda', tailor: 'moda', wigs: 'moda',
    jewelry: 'joyeria', convenience: 'ultramarinos', supermarket: 'ultramarinos', greengrocer: 'ultramarinos', butcher: 'ultramarinos',
    alcohol: 'ultramarinos', health_food: 'ultramarinos', spices: 'ultramarinos', deli: 'ultramarinos', variety_store: 'ultramarinos',
    books: 'libreria', stationery: 'libreria', copyshop: 'libreria', music: 'libreria', ticket: 'libreria',
    bicycle: 'bici', rental: 'bici', outdoor: 'bici', tobacco: 'kiosco', lottery: 'kiosco', kiosk: 'kiosco', newsagent: 'kiosco',
    hairdresser: 'belleza', beauty: 'belleza', perfumery: 'belleza', optician: 'belleza', hearing_aids: 'belleza',
    cajero: 'cajero',
  };
  if (T[clase]) return T[clase];
  if (['furniture', 'houseware', 'interior_decoration', 'hardware', 'doityourself', 'pottery', 'antiques', 'collector', 'second_hand',
    'art', 'craft', 'fabric', 'sewing', 'wool', 'bed', 'florist', 'knives', 'religion'].includes(clase)) return 'hogar';
  return 'tienda';
}

// Hash estable de un texto (para que cada local tenga siempre su surtido y sus precios).
export function hash(t) { let h = 2166136261; for (const c of String(t)) { h ^= c.codePointAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }

// Surtido de un local concreto: hasta 6 productos del grupo con el precio ajustado (entre −10 % y +15 %).
export function surtido(local) {
  const g = GRUPOS[local.grupo] || GRUPOS.tienda;
  let s = (hash(local.nombre) % 2147483646) + 1; const r = () => (s = (Math.imul(s, 48271) >>> 0) % 2147483647 || 1) / 2147483647;
  const lista = g.items.map(it => ({ it, k: r() })).sort((a, b) => a.k - b.k).slice(0, 6).map(({ it }) => it);
  const f = 0.9 + r() * 0.25;
  return lista.map(([id, nombre, precio, icono, energia]) => ({ id, nombre, icono, energia, precio: Math.max(0.5, Math.round(precio * f * 20) / 20) }));
}
