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

/**
 * Determina si se puede cerrar la conversación mirando los mensajes reales
 * más recientes (ya vienen ordenados del más nuevo al más viejo).
 *
 * - Si el mensaje real más reciente es outbound: ya se respondió, se puede cerrar.
 * - Si es inbound: hay que bloquear. unreadCount se calcula contando cuántos
 *   mensajes inbound consecutivos hay desde el más reciente hasta el primer
 *   outbound (o hasta acabar el array).
 */
export function evaluarPuedeCerrarDesdeMenusajes(
  messages: GhlMessage[] | null | undefined
): PuedeCerrarResult {
  const mensajesReales = (messages ?? []).filter(esMensajeReal);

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