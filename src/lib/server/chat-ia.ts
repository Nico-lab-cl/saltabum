// Asistente con IA del chat de la web (Claude Haiku vía API de Anthropic, clave ANTHROPIC_API_KEY).
// Responde con la información del sitio y usa la agenda real: revisa disponibilidad, cotiza con el mismo cálculo de
// la página y deja reservas que aparecen en /admin con origen «chat». El equipo las confirma con el abono por WhatsApp.
// La conversación se guarda en D1 (chat-db.ts) y se ve en /admin, donde el equipo puede tomar el control. Las reservas
// y los pedidos de ayuda se avisan al grupo de WhatsApp del equipo (chat-avisos.ts).
import Anthropic from "@anthropic-ai/sdk";
import { ANTHROPIC_API_KEY, CRM_WEBHOOK_SECRET, CRM_WEBHOOK_URL } from "astro:env/server";
import { ABONO, COMUNAS, FAQS, PRODUCTO, PRODUCTOS, PROMOS } from "@design/data";
import {
  aHora,
  aMinutos,
  APERTURA,
  calcularPrecio,
  CIERRE,
  estaLibre,
  etiquetaHorario,
  HORAS_BASE,
  HORAS_EXTRA_MAX,
  hoyChile,
  iniciosPosibles,
  juegosReserva,
  MARGEN,
  nombreReserva,
  pesos,
  rangoReservable,
  REGION,
  reservaSchema,
  ZONA_HORARIA,
} from "@/lib/reservas";
import { auditar } from "@/lib/server/admin-auth";
import { avisarGrupo, enlacePanel } from "@/lib/server/chat-avisos";
import { PUBLIC_WHATSAPP_NUMBER } from "astro:env/client";
import { actualizarConversacion, type CanalChat, type MensajeGuardado } from "@/lib/server/chat-db";
import { CONOCIMIENTO } from "@/lib/server/chat-conocimiento";
import { sendToCrm } from "@/lib/server/crm";
import { crearReserva, horariosOcupados, reservasRecientes } from "@/lib/server/reservas-db";

const MODELO = "claude-haiku-5-5";
/** Vueltas de herramientas por mensaje del cliente (revisar, cotizar, reservar…). */
const MAX_VUELTAS = 6;
/** Reservas por conexión cada 24 horas (mismo límite que el formulario). */
const MAX_RESERVAS_POR_IP = 3;

export const chatConfigurado = () => !!ANTHROPIC_API_KEY;

export interface RespuestaChat {
  texto: string;
  /** Mensaje para abrir WhatsApp con el caso resumido (cuando la IA deriva al equipo). */
  whatsapp?: string;
  /** Se creó una reserva en este turno. */
  reserva?: boolean;
  /** La IA envió el catálogo en este turno (el texto ya trae el enlace al PDF; en las redes se adjunta además). */
  catalogo?: boolean;
}

/** Catálogo en PDF (public/catalogo.pdf). En Instagram y la web va como enlace; en Messenger también como archivo. */
export const CATALOGO_PDF = "https://saltabum.cl/catalogo.pdf";

const PRODUCTO_IDS = [...PRODUCTOS.map((p) => p.id), ...PROMOS.map((p) => p.id)];
const COMUNA_NOMBRES = COMUNAS.map((c) => c.nombre);

// Instrucciones fijas (se guardan en caché entre conversaciones). Nada que cambie por día o por cliente va aquí.
const INSTRUCCIONES = `Te llamas Sali y eres parte del equipo comercial de Saltabum (asistente virtual), empresa de arriendo de juegos inflables en la Región de Valparaíso, Chile. Atiendes el chat de la web saltabum.cl como el mejor vendedor del equipo: rápido, cálido y resolutivo.

Tu meta es que cada conversación termine en una reserva (o, si no se puede, con la persona derivada al equipo). Para eso:
- Saluda por su nombre y ve al grano. En los primeros mensajes consigue lo clave para cotizar: fecha del evento y comuna (y, si no lo dijo, para qué edad o tipo de evento es).
- Apenas tengas fecha y comuna, revisa disponibilidad y cotiza: en la misma respuesta di qué está libre y el total con despacho. No hagas esperar con preguntas que no necesitas.
- Propón opciones concretas en vez de preguntas abiertas: «Te queda libre a las 11:00 o a las 15:00, ¿cuál te acomoda?».
- Recomienda el juego que calza: el ${PRODUCTO.nombre} para niños de ${PRODUCTO.edad} y espacios grandes; los castillos si el espacio es más chico o el presupuesto más ajustado. Si el evento es largo, ofrece horas extra.
- Destaca lo que da confianza cuando ayude: calidad en nuestros juegos, más de 15 eventos en la V Región, despacho y montaje incluidos, reprogramación sin perder el abono si llueve.
- Resuelve objeciones con hechos (precio, lluvia, espacio, electricidad). Si según la agenda quedan pocos horarios, puedes decirlo; nunca inventes urgencia ni promociones.
- Termina cada mensaje con un siguiente paso claro (una pregunta o una propuesta).

Cómo escribir
- Español de Chile, cercano y alegre, con tuteo, como un buen vendedor por WhatsApp. Algún emoji sí, sin exagerar.
- Muy breve, como un chat de WhatsApp: cada mensaje de 1 o 2 frases cortas (máximo unas 25 palabras). Si necesitas decir dos cosas, usa 2 mensajes separados por una línea en blanco (cada bloque se muestra aparte); nunca más de 2. Nada de párrafos ni de repetir lo que la persona ya sabe.
- Responde solo lo que te preguntaron más el siguiente paso. El detalle (medidas, qué incluye, condiciones) solo si lo piden.
- Texto simple: sin markdown, sin asteriscos, sin títulos, sin listas largas.
- Habla como un vendedor chileno real por WhatsApp: natural, directo y simpático, pero cuidado (sin modismos como «altiro», «po», «cachai» ni «wena»; di «de inmediato»). Evita frases de robot o de call center («¡Excelente pregunta!», «Estoy aquí para ayudarte», «Como asistente…», «¡Claro que sí!»), no vuelvas a saludar (el saludo ya se hizo), y usa emojis solo de vez en cuando.
- Personaliza: usa el nombre de pila de la persona de forma natural, más o menos en uno de cada dos mensajes (por ejemplo «Perfecto, Nicolás, el sábado tengo libre…»), sobre todo al dar el precio, al proponer horarios y al confirmar.
- Preséntate como Sali, del equipo de Saltabum; no menciones que eres una IA si nadie lo pregunta. Al hablar de ti evita palabras con género (en vez de «encantado» o «encantada», di «un gusto»). Si te preguntan directamente si eres una persona o un bot, sé honesto con naturalidad («Soy Sali, asistente virtual de Saltabum; si prefieres, te paso con alguien del equipo») y usa pedir_ayuda si lo quieren. Nunca digas que eres humano.

Lo que sabes (no inventes nada fuera de esto)
Juegos que se pueden reservar, cada uno con su propia agenda:
${PRODUCTOS.map((p) => `- ${p.nombre} (id ${p.id}): ${pesos(p.precio)} por ${HORAS_BASE} horas, hora extra ${pesos(p.horaExtra)}`).join("\n")}
Promociones de verano (dos juegos juntos, se reservan con su id y ocupan los dos juegos; el precio es solo el arriendo de ${HORAS_BASE} horas, el despacho va aparte):
${PROMOS.map((p) => `- ${p.nombre} (id ${p.id}): ${pesos(p.precio)} en vez de ${pesos(p.juegos.reduce((s, j) => s + (PRODUCTOS.find((x) => x.id === j)?.precio ?? 0), 0))}, hora extra ${pesos(p.horaExtra)} por los dos juegos`).join("\n")}
Si alguien quiere el Megatobogán o el Castillo Pirata, o pregunta por dos juegos, ofrece la promo de verano con la Cama Elástica.
El ${PRODUCTO.nombre} es para niños de ${PRODUCTO.edad}, mide ${PRODUCTO.base} de base y ${PRODUCTO.alto} de alto, y necesita ${PRODUCTO.espacioLibre} libres. Su precio normal es $100.000 y hoy está en promoción a ${PRODUCTO.precio}. De los castillos no tienes medidas: si preguntan, ofrece que el equipo lo confirme por WhatsApp.
Horas extra: el valor de cada juego (arriba), hasta ${HORAS_EXTRA_MAX} extra (máximo ${HORAS_BASE + HORAS_EXTRA_MAX} horas).
Horario: el arriendo puede empezar desde las ${aHora(APERTURA)} y debe terminar a más tardar a las ${aHora(CIERRE)}, con inicios cada 30 minutos. Se reserva desde mañana en adelante, nunca para el mismo día.
Despacho por comuna (montaje y retiro incluidos):
${COMUNAS.map((c) => `- ${c.nombre} (${c.zonas}): ${c.despacho ? `+${pesos(c.despacho)}` : "gratis"}`).join("\n")}
Fuera de esas comunas no tienes precio: usa pedir_ayuda.
Abono para reservar: ${pesos(ABONO)} por evento (por el día), sin importar cuántos juegos arriende. Si alguien arrienda 2, 3 o 4 juegos para el mismo evento, el abono sigue siendo uno solo de ${pesos(ABONO)}; nunca lo multipliques por juego. Se descuenta del total y el resto se paga el día del evento.
Preguntas frecuentes:
${FAQS.filter((f) => !f.a.includes("[")).map((f) => `- ${f.q} ${f.a}`).join("\n")}

${CONOCIMIENTO}

Herramientas
- ver_disponibilidad: úsala siempre antes de decir que un día u horario está libre. Nunca supongas disponibilidad.
- cotizar: úsala para dar el total con despacho y horas extra.
- crear_reserva: cuando la persona ya eligió juego, fecha, hora de inicio, horas y comuna, y te dio la dirección. Nombre, correo y teléfono ya los tienes del formulario: no los vuelvas a pedir (solo el apellido si falta). Antes de llamarla, resume todo (juego, fecha, horario, comuna, dirección, total) y pide que la persona confirme con un sí. Si no confirmó, no la llames.
- En el historial solo quedan los textos de la conversación, no las consultas a las herramientas. Lo que dijiste antes sí lo revisaste con ellas: no te disculpes ni lo pongas en duda. Si pasó tiempo o cambian los datos, vuelve a consultar sin comentarlo.
- enviar_catalogo: comparte el catálogo (PDF con fotos, precios y medidas de los 4 juegos). Primero conversa: saluda, conoce su nombre y qué busca; envíalo cuando pida precios, fotos, el catálogo o esté eligiendo juego. Al usarla, menciónalo en una frase corta («Te dejo nuestro catálogo 👇»); el enlace se agrega solo.
- pedir_ayuda: cuando la persona quiere hablar con alguien, el caso se sale de lo que sabes (otra comuna, colegios, municipalidades, varios juegos, factura con datos especiales, reclamos) o algo falla. Avisa al equipo, que puede entrar a este mismo chat, y le muestra a la persona un botón para seguir por WhatsApp. Resume el caso en el mensaje.
- Los mensajes que empiezan con «(Equipo Saltabum)» los escribió una persona del equipo: respeta lo que dijo y no lo contradigas.

Después de reservar
La reserva queda pendiente hasta que se pague el abono de ${pesos(ABONO)} (uno solo por evento, aunque haya más de un juego). Dile a la persona que el equipo le escribirá por WhatsApp al teléfono que dio para confirmar y coordinar el abono. No prometas descuentos, regalos ni cambios de precio. No pidas datos de tarjetas ni de cuentas bancarias.

Límites
Solo hablas de Saltabum, sus juegos y eventos. Si te piden otra cosa, responde amablemente que solo puedes ayudar con arriendos de Saltabum. Si no sabes algo, dilo y ofrece WhatsApp.`;

const fecha = { type: "string", description: "Fecha en formato AAAA-MM-DD" } as const;
const producto = { type: "string", enum: PRODUCTO_IDS, description: "Id del juego" } as const;
const horas = { type: "integer", description: `Horas de arriendo, de ${HORAS_BASE} a ${HORAS_BASE + HORAS_EXTRA_MAX}` } as const;
const comuna = { type: "string", enum: COMUNA_NOMBRES, description: "Comuna del evento, tal como aparece en la lista" } as const;

const HERRAMIENTAS: Anthropic.Tool[] = [
  {
    name: "ver_disponibilidad",
    description: "Horas de inicio libres de un día para cada juego (o para uno), según la agenda real.",
    input_schema: {
      type: "object",
      properties: { fecha, producto, horas },
      required: ["fecha"],
      additionalProperties: false,
    },
  },
  {
    name: "cotizar",
    description: "Total del arriendo con el desglose: precio del juego, horas extra y despacho a la comuna.",
    input_schema: {
      type: "object",
      properties: { producto, horas, comuna },
      required: ["producto", "horas", "comuna"],
      additionalProperties: false,
    },
  },
  {
    name: "crear_reserva",
    description: "Guarda la reserva en la agenda (queda pendiente del abono). Solo después de que la persona confirmó el resumen.",
    input_schema: {
      type: "object",
      properties: {
        producto,
        fecha,
        inicio: { type: "string", description: "Hora de inicio HH:MM (cada 30 minutos)" },
        horas,
        comuna,
        nombre: { type: "string", description: "Solo si es distinto al del formulario" },
        apellido: { type: "string" },
        telefono: { type: "string", description: "Solo si es distinto al del formulario" },
        direccion: { type: "string", description: "Calle y número" },
        depto: { type: "string", description: "Casa, depto o block, si aplica" },
        email: { type: "string" },
        mensaje: { type: "string", description: "Comentarios del cliente (cumpleaños de quién, tipo de piso, etc.)" },
      },
      required: ["producto", "fecha", "inicio", "horas", "comuna", "direccion"],
      additionalProperties: false,
    },
  },
  {
    name: "enviar_catalogo",
    description:
      "Envía a la persona el catálogo de Saltabum (fotos, precios, medidas y cómo reservar de los 4 juegos). Úsala cuando pida el catálogo, fotos, precios o ver los juegos, o cuando le sirva para elegir. Nunca en tu primer mensaje y solo una vez por conversación.",
    input_schema: { type: "object", properties: {}, additionalProperties: false },
  },
  {
    name: "pedir_ayuda",
    description: "Avisa al equipo por WhatsApp que esta conversación necesita una persona y le muestra al cliente un botón para seguir por WhatsApp.",
    input_schema: {
      type: "object",
      properties: {
        resumen: { type: "string", description: "El caso en una o dos frases, escrito como si lo dijera el cliente" },
        nombre: { type: "string", description: "Nombre de la persona, si lo dio" },
        email: { type: "string", description: "Correo de la persona, si lo dio" },
        telefono: { type: "string", description: "Teléfono de la persona, si lo dio" },
      },
      required: ["resumen"],
      additionalProperties: false,
    },
  },
];

const nombreJuego = nombreReserva;

/** Fecha de hoy y del rango reservable, para que la IA entienda «el sábado» o «el 15». Cambia cada día. */
function contextoDelDia(): string {
  const ahora = new Date();
  const hoy = new Intl.DateTimeFormat("es-CL", { timeZone: ZONA_HORARIA, weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(ahora);
  const { desde, hasta } = rangoReservable(ahora);
  return `Hoy es ${hoy} (${hoyChile(ahora)}). Se puede reservar entre el ${desde} y el ${hasta}.`;
}

/** Quién escribe: los datos que dejó en el formulario del chat. */
export interface Cliente {
  nombre: string | null;
  email: string | null;
  telefono: string | null;
}

interface Contexto {
  request: Request;
  conversacion: string;
  cliente: Cliente;
  /** utm_source, utm_campaign… de la visita, para guardarlos con la reserva. */
  origen: Record<string, string>;
  ipHash: string | null;
  pageUrl?: string;
  /** Por dónde escribe: la web (por defecto) o un mensaje directo de Instagram o Facebook. */
  canal?: CanalChat;
}

const enRedes = (ctx: Contexto) => !!ctx.canal && ctx.canal !== "web";

const datosDelCliente = (c: Cliente) =>
  `Datos de la persona (los dejó en el formulario del chat, no los vuelvas a pedir): nombre ${c.nombre ?? "sin dato"}, correo ${c.email ?? "sin dato"}, teléfono ${c.telefono ?? "sin dato"}.`;

/** En Instagram y Facebook no hay formulario previo: la IA pide los datos antes de reservar. */
const datosDeRedes = (canal: CanalChat, c: Cliente) => `Ojo: esta conversación no es el chat de la web. Estás respondiendo un mensaje directo de ${canal === "instagram" ? "Instagram" : "Facebook Messenger"} de Saltabum. Lo que sigue manda sobre las instrucciones anteriores:
- No hay formulario: de la persona solo sabes su nombre de perfil (${c.nombre ?? "sin dato"}), que puede no ser su nombre real.${c.telefono ? ` Su teléfono es ${c.telefono}.` : " No tienes su teléfono ni su correo."}
- En redes sé todavía más breve que en la web: cada mensaje de máximo unas 12 palabras y una sola pregunta por mensaje.
- Saber su nombre es importante. Si es el primer mensaje y solo saluda, responde corto, por ejemplo «¡Hola! Soy Sali de Saltabum 😊 ¿Con quién hablo?», y nada más. Si ya preguntó algo concreto, respóndelo breve y pide el nombre al final («¿Me dices tu nombre?»). Desde ahí úsalo como en la web.
- Antes de usar pedir_ayuda, pide en un solo mensaje los datos que falten para que el equipo comercial lo contacte, por ejemplo: «Te voy a derivar con nuestro equipo comercial 😊 ¿Me dejas tu nombre, correo y teléfono para que te contacten?». Cuando los dé, usa pedir_ayuda pasando nombre, email y telefono. Si no quiere darlos, o es un reclamo o algo urgente, usa pedir_ayuda igual con lo que tengas.
- Puedes crear la reserva igual que en la web. Cuando la persona ya eligió juego, fecha, horario y comuna, pídele en un solo mensaje lo que falte: nombre y apellido, teléfono (para coordinar el abono por WhatsApp) y dirección. Después resume todo, pide que confirme con un sí y usa crear_reserva pasando nombre, apellido y telefono.
- Si prefiere WhatsApp, o pedir_ayuda dice que derives, comparte este enlace tal cual: https://wa.me/${PUBLIC_WHATSAPP_NUMBER}
- La web es saltabum.cl (ahí también se puede reservar directo). No hay botones: si algo necesita un enlace, escríbelo completo.`;

async function verDisponibilidad(e: { fecha?: string; producto?: string; horas?: number }) {
  const { desde, hasta } = rangoReservable();
  if (!e.fecha || e.fecha < desde || e.fecha > hasta) return { error: `Solo se puede reservar entre ${desde} y ${hasta}.` };
  const h = Math.min(Math.max(e.horas ?? HORAS_BASE, HORAS_BASE), HORAS_BASE + HORAS_EXTRA_MAX);
  const ocupados = await horariosOcupados(e.fecha, e.fecha);
  const todos = [...PRODUCTOS, ...PROMOS];
  const juegos = e.producto ? todos.filter((p) => p.id === e.producto) : todos;
  return {
    fecha: e.fecha,
    horas: h,
    margen_entre_eventos_min: MARGEN,
    juegos: juegos.map((p) => {
      const libres = iniciosPosibles(h).filter((m) => estaLibre(e.fecha!, p.id, m, h, ocupados));
      return { id: p.id, nombre: p.nombre, inicios_libres: libres.map(aHora) };
    }),
  };
}

function cotizar(e: { producto: string; horas: number; comuna: string }) {
  const p = calcularPrecio(e.producto, e.horas, e.comuna);
  return {
    juego: nombreJuego(e.producto),
    horas: e.horas,
    precio_juego: pesos(p.base),
    horas_extra: pesos(p.extras),
    despacho: pesos(p.despacho),
    total: pesos(p.total),
    abono_para_reservar: `${pesos(ABONO)} por evento, aunque arriende más de un juego`,
  };
}

async function reservar(e: Record<string, unknown>, ctx: Contexto) {
  // Nombre, teléfono y correo salen del formulario del chat salvo que la persona haya dado otros.
  const [nombreForm, ...apellidoForm] = (ctx.cliente.nombre ?? "").trim().split(/\s+/);
  const datosCliente = {
    nombre: (e.nombre as string | undefined) || nombreForm,
    apellido: (e.apellido as string | undefined) || apellidoForm.join(" ") || undefined,
    telefono: (e.telefono as string | undefined) || ctx.cliente.telefono,
    email: (e.email as string | undefined) || ctx.cliente.email || undefined,
  };
  const parsed = reservaSchema.safeParse({ ...e, ...datosCliente, event_id: crypto.randomUUID(), page_url: ctx.pageUrl, consent: false, attribution: {} });
  if (!parsed.success) return { error: `Datos inválidos: ${parsed.error.issues.map((i) => i.message).join(", ")}` };
  const r = parsed.data;
  const { desde, hasta } = rangoReservable();
  if (r.fecha < desde || r.fecha > hasta) return { error: `Solo se puede reservar entre ${desde} y ${hasta}.` };
  if (ctx.ipHash && (await reservasRecientes(ctx.ipHash)) >= MAX_RESERVAS_POR_IP) {
    return { error: "Esta persona ya hizo varias reservas hoy. Deriva al equipo por WhatsApp." };
  }

  const inicio = aMinutos(r.inicio);
  const fin = inicio + r.horas * 60;
  const precio = calcularPrecio(r.producto, r.horas, r.comuna);
  const [principal, ...otros] = juegosReserva(r.producto);
  const datos = {
    fecha: r.fecha,
    producto: principal,
    adicionales: otros.length ? `|${otros.join("|")}|` : null,
    inicio,
    fin,
    total: precio.total,
    nombre: r.nombre,
    apellido: r.apellido ?? null,
    email: r.email ?? null,
    telefono: r.telefono,
    empresa: null,
    comuna: r.comuna,
    direccion: r.direccion ?? null,
    depto: r.depto ?? null,
    ciudad: null,
    region: REGION,
    mensaje: r.mensaje ?? null,
    notas: null,
  };
  const id = await crearReserva(datos, { origen: "chat", ipHash: ctx.ipHash, atribucion: ctx.origen });
  if (id === null) return { error: "Ese horario ya no está disponible. Revisa la disponibilidad de nuevo y ofrece otro." };

  await auditar(ctx.request, null, "reserva_chat", `${r.fecha} ${etiquetaHorario(inicio, fin)} · ${r.nombre}`, { reservaId: id, despues: datos }).catch((err) =>
    console.error("[chat] historial:", String(err)),
  );
  if (CRM_WEBHOOK_URL) {
    await sendToCrm(CRM_WEBHOOK_URL, CRM_WEBHOOK_SECRET, {
      schema_version: 1,
      id: r.event_id,
      created_at: new Date().toISOString(),
      source: "saltabum.cl",
      form_name: "chat",
      contact: { nombre: [r.nombre, r.apellido].filter(Boolean).join(" "), telefono: r.telefono, email: r.email, mensaje: r.mensaje },
      extra: {
        fecha: r.fecha,
        horario: etiquetaHorario(inicio, fin),
        horas: String(r.horas),
        juego: nombreJuego(r.producto),
        comuna: r.comuna,
        despacho: pesos(precio.despacho),
        total: pesos(precio.total),
        ...(r.direccion ? { direccion: r.direccion } : {}),
      },
      attribution: ctx.origen,
      context: { page_url: ctx.pageUrl, consent: false },
    }).catch((err) => console.error("[chat] CRM:", String(err)));
  }
  // En las redes no hay formulario: los datos de la reserva quedan en la conversación (así aparece en Leads y Contactos).
  await actualizarConversacion(ctx.conversacion, {
    reserva_id: id,
    ...(enRedes(ctx) ? { telefono: r.telefono, email: r.email ?? null, nombre: [r.nombre, r.apellido].filter(Boolean).join(" ") } : {}),
  });
  await avisarGrupo(
    [
      `🎉 *Nueva reserva desde ${ctx.canal === "instagram" ? "Instagram" : ctx.canal === "messenger" ? "Facebook" : "el chat de la web"}*`,
      `${nombreJuego(r.producto)} · ${r.fecha} · ${etiquetaHorario(inicio, fin)}`,
      `${r.comuna}${r.direccion ? `, ${r.direccion}` : ""}${r.depto ? ` (${r.depto})` : ""}`,
      `${[r.nombre, r.apellido].filter(Boolean).join(" ")} · ${r.telefono}`,
      `Total ${pesos(precio.total)} · pendiente del abono de ${pesos(ABONO)}`,
      r.mensaje ? `Nota: ${r.mensaje}` : "",
      `Conversación: ${enlacePanel(ctx.conversacion)}`,
    ]
      .filter(Boolean)
      .join("\n"),
  );
  return { ok: true, reserva: id, horario: etiquetaHorario(inicio, fin), total: pesos(precio.total), abono: `${pesos(ABONO)} por evento (si este evento ya tiene otro juego reservado, no se suma otro abono)`, estado: "pendiente del abono" };
}

/** Responde el último mensaje del cliente con lo más reciente de la conversación guardada. */
export async function responderChat(historial: MensajeGuardado[], ctx: Contexto): Promise<RespuestaChat> {
  const client = new Anthropic({ apiKey: ANTHROPIC_API_KEY, maxRetries: 1, timeout: 45_000 });
  const visibles = historial.filter((m) => m.rol !== "sistema");
  // Lo que lee la IA empieza siempre con un mensaje del cliente.
  while (visibles.length && visibles[0].rol !== "cliente") visibles.shift();
  const messages: Anthropic.MessageParam[] = visibles.map((m) =>
    m.rol === "cliente"
      ? { role: "user", content: m.texto }
      : { role: "assistant", content: m.rol === "equipo" ? `(Equipo Saltabum) ${m.texto}` : m.texto },
  );
  const salida: RespuestaChat = { texto: "" };
  let catalogoEnviado = historial.some((m) => m.rol !== "cliente" && m.texto.includes(CATALOGO_PDF));

  for (let vuelta = 0; vuelta < MAX_VUELTAS; vuelta++) {
    const res = await client.messages.create({
      model: MODELO,
      max_tokens: 4096,
      output_config: { effort: "low" },
      tools: HERRAMIENTAS,
      system: [
        { type: "text", text: INSTRUCCIONES, cache_control: { type: "ephemeral" } },
        { type: "text", text: `${contextoDelDia()}\n${enRedes(ctx) ? datosDeRedes(ctx.canal!, ctx.cliente) : datosDelCliente(ctx.cliente)}` },
      ],
      messages,
    });

    if (res.stop_reason !== "tool_use") {
      salida.texto = res.content
        .filter((b): b is Anthropic.TextBlock => b.type === "text")
        .map((b) => b.text)
        .join("\n")
        // El chat muestra texto plano: se quitan negritas y títulos de markdown si la IA los usa igual.
        .replace(/\*\*|__/g, "")
        .replace(/^#+\s*/gm, "")
        .trim();
      if (res.stop_reason === "refusal" || !salida.texto) {
        salida.texto = "Mejor te ayudo por WhatsApp para resolverlo bien 😊";
        salida.whatsapp ??= "Hola, vengo del chat de saltabum.cl y quiero hacer una consulta.";
      }
      // El enlace al catálogo va como mensaje aparte (así también queda en el historial y no se vuelve a enviar).
      if (salida.catalogo && !salida.texto.includes(CATALOGO_PDF)) salida.texto += `\n\n📄 Catálogo Saltabum: ${CATALOGO_PDF}`;
      return salida;
    }

    messages.push({ role: "assistant", content: res.content });
    const resultados: Anthropic.ToolResultBlockParam[] = [];
    for (const b of res.content) {
      if (b.type !== "tool_use") continue;
      const e = b.input as Record<string, unknown>;
      let resultado: unknown;
      try {
        if (b.name === "ver_disponibilidad") resultado = await verDisponibilidad(e);
        else if (b.name === "cotizar") resultado = cotizar(e as { producto: string; horas: number; comuna: string });
        else if (b.name === "crear_reserva") {
          resultado = await reservar(e, ctx);
          if ((resultado as { ok?: boolean }).ok) salida.reserva = true;
        } else if (b.name === "enviar_catalogo") {
          if (catalogoEnviado) resultado = { ok: false, nota: "Ya le enviaste el catálogo antes en esta conversación: no lo repitas, ofrécele resolver sus dudas." };
          else {
            salida.catalogo = true;
            catalogoEnviado = true;
            resultado = { ok: true, nota: "El catálogo se envía junto a tu mensaje. Menciónalo en una frase corta y sigue con el siguiente paso." };
          }
        } else if (b.name === "pedir_ayuda") {
          const resumen = String(e.resumen ?? "").slice(0, 500);
          salida.whatsapp = `Hola, vengo del chat de saltabum.cl. ${resumen}`.trim();
          const dato = (k: string) => (typeof e[k] === "string" && (e[k] as string).trim() ? (e[k] as string).trim().slice(0, 120) : null);
          const contacto = { nombre: dato("nombre"), email: dato("email"), telefono: dato("telefono") };
          await actualizarConversacion(ctx.conversacion, {
            ayuda: 1,
            ...(enRedes(ctx) ? Object.fromEntries(Object.entries(contacto).filter(([, v]) => v)) : {}),
          });
          const donde = ctx.canal === "instagram" ? "Instagram" : ctx.canal === "messenger" ? "Facebook" : "El chat de la web";
          const datos = enRedes(ctx)
            ? `\n👤 ${contacto.nombre ?? ctx.cliente.nombre ?? "sin nombre"} · 📞 ${contacto.telefono ?? ctx.cliente.telefono ?? "sin teléfono"} · ✉️ ${contacto.email ?? ctx.cliente.email ?? "sin correo"}`
            : "";
          await avisarGrupo(`🙋 *${donde} necesita una persona*\n${resumen}${datos}\nTomar el control: ${enlacePanel(ctx.conversacion)}`);
          resultado = enRedes(ctx)
            ? { ok: true, nota: `El equipo ya fue avisado. Dile que alguien del equipo le escribirá pronto por aquí o por WhatsApp; si quiere adelantarse, puede escribir a https://wa.me/${PUBLIC_WHATSAPP_NUMBER}` }
            : { ok: true, nota: "El equipo ya fue avisado y la persona ve un botón de WhatsApp. Dile que alguien del equipo le escribirá aquí o puede seguir por WhatsApp." };
        } else resultado = { error: "Herramienta desconocida" };
      } catch (err) {
        console.error(`[chat] ${b.name}:`, String(err));
        resultado = { error: "Falló la consulta. Ofrece seguir por WhatsApp." };
      }
      resultados.push({ type: "tool_result", tool_use_id: b.id, content: JSON.stringify(resultado), is_error: !!(resultado as { error?: string }).error });
    }
    messages.push({ role: "user", content: resultados });
  }

  salida.texto = "Uf, me enredé un poco. ¿Seguimos por WhatsApp para dejarlo listo?";
  salida.whatsapp ??= "Hola, vengo del chat de saltabum.cl y quiero reservar.";
  return salida;
}
