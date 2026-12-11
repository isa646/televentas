const GHL_API_BASE = "https://services.leadconnectorhq.com";
/** Versión requerida por la API de conversaciones de GHL (docs oficiales). */
const GHL_API_VERSION = "2021-07-28";

// ---------------------------------------------------------------------------
// /conversations/search — SOLO se usa para obtener el conversationId de un
// contacto. NO se debe usar lastMessageDirection ni unreadCount de esta
// respuesta: es un índice de búsqueda que puede tardar varios minutos en
// reflejar el mensaje más reciente (confirmado con datos reales en
// producción). La fuente de verdad para dirección/no-leídos es
// /conversations/{id}/messages, más abajo.
// ---------------------------------------------------------------------------

export interface GhlConversation {
  id: string;
}

export interface GhlSearchConversationsResponse {
  conversations?: GhlConversation[];
  total?: number;
}

export async function buscarConversacionesGhl(
  contactId: string,
  locationId: string,
  token: string
): Promise<GhlSearchConversationsResponse> {
  const url = new URL(`${GHL_API_BASE}/conversations/search`);
  url.searchParams.set("contactId", contactId);
  url.searchParams.set("locationId", locationId);

  const response = await fetch(url.toString(), {
    headers: {
      Authorization: `Bearer ${token}`,
      Version: GHL_API_VERSION,
      Accept: "application/json",
    },
    cache: "no-store",
  });

  if (!response.ok) {
    const body = await response.text().catch(() => "");
    throw new Error(
      `GHL conversations/search respondió ${response.status}: ${body}`
    );
  }

  return response.json();
}

// ---------------------------------------------------------------------------
// /conversations/{conversationId}/messages — fuente de verdad real.
// ---------------------------------------------------------------------------

export interface GhlMessage {
  id: string;
  direction: "inbound" | "outbound";
  /** type 28 = evento de actividad del sistema (ej. "Opportunity updated"), no es un mensaje real */
  type: number;
  body?: string;
  messageType?: string;
  activity?: { type?: string };
  dateAdded: string;
}

export interface GhlGetMessagesResponse {
  messages: {
    lastMessageId?: string;
    nextPage?: boolean;
    messages: GhlMessage[];
  };
}

export interface PuedeCerrarResult {
  puedeCerrar: boolean;
  unreadCount: number;
  motivo: string | null;
}

export const CIERRE_FORZADO_TAG = "cierre forzado";

export function tieneEtiquetaCierreForzado(
  tags: string[] | null | undefined
): boolean {
  return (tags ?? []).some((tag) =>
    tag.trim().toLowerCase().includes(CIERRE_FORZADO_TAG)
  );
}

export async function obtenerMensajesConversacion(
  conversationId: string,
  token: string
): Promise<GhlMessage[]> {
  const url = `${GHL_API_BASE}/conversations/${conversationId}/messages`;

  const response = await fetch(url, {
    headers: {
      Authorization: `Bearer ${token}`,
      Version: GHL_API_VERSION,
      Accept: "application/json",
    },
    cache: "no-store",
  });

  if (!response.ok) {
    const body = await response.text().catch(() => "");
    throw new Error(
      `GHL conversations/{id}/messages respondió ${response.status}: ${body}`
    );
  }

  const data = (await response.json()) as GhlGetMessagesResponse;
  return data.messages?.messages ?? [];
}

/**
 * Excluye eventos de actividad del sistema (cambios de stage, "Opportunity
 * updated", etc.) que la API mezcla en el mismo array que los mensajes
 * reales. Estos traen type 28 y/o un campo `activity`.
 */
function esMensajeReal(msg: GhlMessage): boolean {
  return msg.type !== 28 && !msg.activity;
}

/** type 3 = correo en la API de conversaciones de GHL. */
const GHL_TYPE_EMAIL = 3;

/**
 * Los correos no cuentan para decidir el cierre: los correos de campaña y las
 * respuestas automáticas por correo no son conversaciones que el asesor deba
 * contestar desde el chat.
 */
export function esCorreo(msg: GhlMessage): boolean {
  return (
    msg.type === GHL_TYPE_EMAIL ||
    (msg.messageType ?? "").toUpperCase() === "TYPE_EMAIL"
  );
}

/** Respuesta del cliente que es solo una nota del 0 al 10 (ej. "10", "9.", " 8 "). */
export function esNotaNps(body: string | undefined): boolean {
  return /^\s*(10|[0-9])\s*[.!]*\s*$/.test(body ?? "");
}

/** Mensaje de TIPS que pide la calificación del 0 al 10 (encuesta NPS). */
export function esPreguntaNps(body: string | undefined): boolean {
  const texto = (body ?? "").toLowerCase();
  return (
    /\b0\s*(a|al|y|-|–)\s*(el\s*)?10\b/.test(texto) ||
    texto.includes("recomend") ||
    texto.includes("recomiend")
  );
}

/**
 * Quita lo que no debe bloquear el cierre:
 * - eventos del sistema;
 * - correos;
 * - respuestas a la encuesta NPS (una nota del 0 al 10 cuyo mensaje anterior
 *   de TIPS es la pregunta de la encuesta). Nadie contesta esas notas, así que
 *   si contaran, la tarjeta se reabriría siempre.
 * Los mensajes vienen del más nuevo al más viejo.
 */
export function filtrarMensajesQueCuentan(
  messages: GhlMessage[] | null | undefined
): GhlMessage[] {
  const reales = (messages ?? []).filter(
    (msg) => esMensajeReal(msg) && !esCorreo(msg)
  );

  return reales.filter((msg, i) => {
    if (msg.direction !== "inbound" || !esNotaNps(msg.body)) return true;
    const anteriorDeTips = reales
      .slice(i + 1)
      .find((m) => m.direction === "outbound");
    return !(anteriorDeTips && esPreguntaNps(anteriorDeTips.body));
  });
}

/**
 * Determina si se puede cerrar la conversación mirando los mensajes que
 * cuentan (ya vienen ordenados del más nuevo al más viejo).
 *
 * - Si el mensaje más reciente que cuenta es outbound: ya se respondió, se puede cerrar.
 * - Si es inbound: hay que bloquear. unreadCount se calcula contando cuántos
 *   mensajes inbound consecutivos hay desde el más reciente hasta el primer
 *   outbound (o hasta acabar el array).
 */
export function evaluarPuedeCerrarDesdeMenusajes(
  messages: GhlMessage[] | null | undefined
): PuedeCerrarResult {
  const mensajesReales = filtrarMensajesQueCuentan(messages);

  if (mensajesReales.length === 0) {
    return { puedeCerrar: true, unreadCount: 0, motivo: null };
  }

  const ultimo = mensajesReales[0];

  if (ultimo.direction === "outbound") {
    return { puedeCerrar: true, unreadCount: 0, motivo: null };
  }

  let unreadCount = 0;
  for (const msg of mensajesReales) {
    if (msg.direction !== "inbound") break;
    unreadCount += 1;
  }

  return {
    puedeCerrar: false,
    unreadCount,
    motivo: "Existe un mensaje del cliente sin responder",
  };
}
