// Contenido de la landing. Lo que va entre [ ] está por confirmar con Saltabum.

export const PRODUCTO = {
  nombre: "Megatobogán Arcoíris", // provisional
  edad: "3 a 12 años",
  base: "7,5 × 7,5 m",
  alto: "3,5 m",
  espacioLibre: "9,5 × 9,5 m",
  precio: "$69.990",
};

// Precio más bajo del catálogo (la cama elástica) y el bloque de horas. El Megatobogán va en promoción a PRODUCTO.precio.
export const DESDE = "$39.990";
/** Precio normal del Megatobogán por el mismo bloque, se muestra tachado junto a la promoción. */
export const PRECIO_NORMAL = "$100.000";
export const DESDE_HORAS = "3 horas";
/** Valor de cada hora adicional sobre el bloque base en los inflables (la cama elástica tiene el suyo en PRODUCTOS). */
export const HORA_EXTRA = "$15.000";
/** Modelo 3D a escala real (scripts/generar-modelo-3d.mjs). Al cambiarlo, súbele la versión al nombre: /modelos se guarda 7 días en caché. */
/** Juegos que se pueden reservar en la agenda (precio del bloque base y de cada hora extra, en pesos). Cada uno tiene su propia disponibilidad. */
const EXTRA = Number(HORA_EXTRA.replace(/\D/g, ""));
export const PRODUCTOS = [
  { id: "megatobogan", nombre: PRODUCTO.nombre, precio: Number(PRODUCTO.precio.replace(/\D/g, "")), horaExtra: EXTRA },
  { id: "castillo-pirata", nombre: "Castillo Pirata", precio: 49990, horaExtra: EXTRA },
  { id: "castillo-formula-1", nombre: "Castillo Fórmula 1", precio: 49990, horaExtra: EXTRA },
  { id: "cama-elastica", nombre: "Cama Elástica", precio: 39990, horaExtra: 10000 },
] as const;
/**
 * Promociones de verano: dos juegos juntos por un precio de arriendo (despacho aparte) y una sola hora extra de $15.000.
 * En la agenda se reservan como una opción más y ocupan los dos juegos.
 */
export const PROMOS = [
  { id: "promo-megatobogan-cama", nombre: "Megatobogán + Cama Elástica", corto: "Mega + Cama", juegos: ["megatobogan", "cama-elastica"], precio: 100000, horaExtra: 15000 },
  { id: "promo-pirata-cama", nombre: "Castillo Pirata + Cama Elástica", corto: "Pirata + Cama", juegos: ["castillo-pirata", "cama-elastica"], precio: 80000, horaExtra: 15000 },
] as const;
export const PROMO_TEMPORADA = "Promo de verano";

/** Abono para reservar, en pesos. */
export const ABONO = 20000;

export const MODELO_3D = "/modelos/megatobogan-v7.glb";

export type Comuna = {
  nombre: string;
  zonas: string;
  precio: string;
  titulo: string;
  tono: "gratis" | "pago" | "convenir";
  /** Valor del despacho en pesos (lo usa la agenda para calcular el total). */
  despacho: number;
  /** Comunas del mapa de despacho que cubre esta opción (nombres de OpenStreetMap). Por defecto, `nombre`. */
  mapa?: string[];
  /** Ciudades o localidades que se sugieren al reservar (ej. Quintay está en la comuna de Casablanca). Por defecto, `mapa`. */
  ciudades?: string[];
};

// Ordenadas por la costa, de norte a sur y hacia el interior.
export const COMUNAS: Comuna[] = [
  { nombre: "Concón", zonas: "Costa de Montemar e Higuerillas", precio: "+$5.000", titulo: "+$5.000 de despacho", tono: "pago", despacho: 5000 },
  { nombre: "Viña del Mar", zonas: "Reñaca, Jardín del Mar, Forestal", precio: "Gratis", titulo: "Despacho gratis", tono: "gratis", despacho: 0 },
  { nombre: "Valparaíso", zonas: "Nuestra base, Playa Ancha, el plan y los cerros (Placilla y Curauma +$5.000)", precio: "Gratis", titulo: "Despacho gratis", tono: "gratis", despacho: 0 },
  {
    nombre: "Placilla / Curauma",
    zonas: "Placilla, Curauma y sus alrededores (comuna de Valparaíso)",
    precio: "+$5.000",
    titulo: "+$5.000 de despacho",
    tono: "pago",
    despacho: 5000,
    // Son sectores de Valparaíso: no tienen zona propia en el mapa.
    mapa: [],
    ciudades: ["Placilla", "Curauma"],
  },
  {
    nombre: "Casablanca / Quintay",
    zonas: "Casablanca, Quintay y sus parcelas",
    precio: "+$10.000",
    titulo: "+$10.000 de despacho",
    tono: "pago",
    despacho: 10000,
    mapa: ["Casablanca"],
    ciudades: ["Casablanca", "Quintay"],
  },
  { nombre: "Quilpué", zonas: "Todo Quilpué", precio: "+$5.000", titulo: "+$5.000 de despacho", tono: "pago", despacho: 5000 },
  { nombre: "Villa Alemana", zonas: "Toda Villa Alemana", precio: "+$5.000", titulo: "+$5.000 de despacho", tono: "pago", despacho: 5000 },
  { nombre: "Limache / Olmué", zonas: "Todo Limache y Olmué", precio: "+$7.000", titulo: "+$7.000 de despacho", tono: "pago", despacho: 7000, mapa: ["Limache", "Olmué"] },
];

/** Cada valor de despacho distinto (de menor a mayor) con su color en el mapa de despacho y la leyenda. */
const COLORES_TRAMO = ["verde", "sol", "naranja", "rosa", "morado"] as const;
export type ColorTramo = (typeof COLORES_TRAMO)[number];
export const TRAMOS = [...new Set(COMUNAS.map((c) => c.despacho))]
  .sort((a, b) => a - b)
  .map((despacho, i) => ({ despacho, color: COLORES_TRAMO[Math.min(i, COLORES_TRAMO.length - 1)] }));
export const colorTramo = (despacho: number): ColorTramo => TRAMOS.find((t) => t.despacho === despacho)?.color ?? "sol";
export const BG_TRAMO: Record<ColorTramo, string> = {
  verde: "bg-verde",
  sol: "bg-sol",
  naranja: "bg-naranja",
  rosa: "bg-rosa",
  morado: "bg-morado",
};

export const TONO_BG: Record<Comuna["tono"], string> = {
  gratis: "bg-verde",
  pago: "bg-sol",
  convenir: "bg-celeste",
};

export function mensajeWhatsapp(juego: string, comuna?: string, fecha?: string): string {
  const donde = comuna ? ` para ${comuna}` : "";
  const cuando = fecha ? ` ${fecha}` : "";
  // La Cama Elástica es femenina: «de la Cama Elástica».
  const del = /^cama/i.test(juego) ? "de la" : "del";
  return `Hola, quiero consultar la disponibilidad ${del} ${juego}${donde}${cuando}. Vengo de saltabum.cl`;
}

export const CHAT = [
  {
    paso: 1,
    yo: true,
    titulo: "Nos escribes con tu comuna y fecha",
    texto: mensajeWhatsapp(PRODUCTO.nombre, "Concón", "el sábado 14"),
    hora: "19:42",
  },
  {
    paso: 2,
    yo: false,
    titulo: "Reservas con $20.000",
    texto:
      "¡Hola! Sí, el sábado 14 lo tenemos libre. Despacho a Concón +$5.000, montaje y retiro incluidos. ¿Te lo reservo con $20.000 de abono? Se descuentan del total.",
    hora: "19:44",
  },
  {
    paso: 3,
    yo: false,
    titulo: "Llegamos, montamos y anclamos",
    texto:
      "Vamos en camino. Llegamos entre 10:00 y 10:15. Necesitamos un enchufe a menos de 15 m y el patio despejado.",
    hora: "Sáb 09:40",
  },
  {
    paso: 4,
    yo: false,
    titulo: "3 horas de saltos y retiramos",
    texto: "Pasamos a retirar a las 14:15. ¡Gracias por saltar con nosotros!",
    hora: "Sáb 13:50",
  },
];

export const FAQS = [
  {
    q: "¿Qué pasa si llueve?",
    a: "Reprogramamos a otra fecha disponible sin perder el abono. Avísanos apenas veas el pronóstico.",
  },
  { q: "¿Cuánto es el abono?", a: "$20.000 por evento para reservar tu fecha, da igual cuántos juegos arriendes, y se descuentan del total del arriendo. El resto se paga el día del evento." },
  { q: "¿Cuánta luz consume?", a: "Menos de $2.000 por evento. Necesitamos un enchufe a menos de 15 m." },
  {
    q: "¿Cuánto espacio necesito?",
    a: `El ${PRODUCTO.nombre} mide ${PRODUCTO.base} y ${PRODUCTO.alto} de alto; necesita ${PRODUCTO.espacioLibre} libres.`,
  },
  {
    q: "¿Dónde se puede instalar?",
    a: "En pasto, cemento o piso interior. Si el viento sube a un nivel peligroso, lo desinflamos.",
  },
  { q: "¿Cuánto demora el montaje?", a: "Unos 30 minutos. Llegamos antes de la hora de inicio." },
  { q: "¿Emiten factura?", a: "Sí, para municipalidades, juntas de vecinos, colegios, empresas y particulares." },
];

export const RESENAS = [
  { nombre: "[Nombre]", comuna: "Concón", texto: "[Reseña real de Google sobre puntualidad y limpieza.]" },
  { nombre: "[Nombre]", comuna: "Quilpué", texto: "[Reseña real de Google sobre el montaje y los niños.]" },
  {
    nombre: "[Nombre]",
    comuna: "Viña del Mar",
    texto: "[Reseña real de Google sobre la reprogramación por lluvia.]",
  },
];

export const OTROS_JUEGOS = [
  { nombre: "[Castillo saltarín]", meta: "[2–8] años · [4 × 4 m]", precio: "desde $40.000", foto: "castillo en patio" },
  { nombre: "[Acuático]", meta: "[5–12] años · [8 × 3 m]", precio: "desde $[XX.XXX]", foto: "acuático en uso" },
  { nombre: "[Cama elástica]", meta: "[4–12] años · [3 m]", precio: "desde $[XX.XXX]", foto: "cama elástica" },
];
