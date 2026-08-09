import { NextResponse } from "next/server";
import {
  buscarConversacionesGhl,
  obtenerMensajesConversacion,
  evaluarPuedeCerrarDesdeMenusajes,
} from "@/lib/puede-cerrar";

export const dynamic = "force-dynamic";

function verificarApiKey(request: Request): boolean {
  const apiKey = request.headers.get("x-api-key");
  const expected = process.env.GHL_API_KEY;
  return Boolean(expected && apiKey === expected);
}

const RESULTADO_PERMITIDO = {
  puedeCerrar: true,
  unreadCount: 0,
  motivo: null,
} as const;

export async function GET(request: Request) {
  if (!verificarApiKey(request)) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  const contactId = new URL(request.url).searchParams.get("contactId");
  if (!contactId) {
    return NextResponse.json(
      { error: "Falta el parámetro contactId" },
      { status: 400 }
    );
  }

  const token = process.env.GHL_PRIVATE_TOKEN;
  const locationId = process.env.GHL_LOCATION_ID;

  if (!token || !locationId) {
    console.error(
      "[puede-cerrar] GHL_PRIVATE_TOKEN o GHL_LOCATION_ID no configurados"
    );
    return NextResponse.json(RESULTADO_PERMITIDO);
  }

  try {
    // 1. /conversations/search: SOLO para obtener el conversationId.
    //    No confiar en lastMessageDirection/unreadCount de esta respuesta,
    //    puede estar desactualizada (índice de búsqueda, no tiempo real).
    const searchData = await buscarConversacionesGhl(
      contactId,
      locationId,
      token
    );

    const conversationId = searchData.conversations?.[0]?.id;

    if (!conversationId) {
      // Sin conversación registrada para este contacto: no hay nada que bloquee el cierre.
      return NextResponse.json(RESULTADO_PERMITIDO);
    }

    // 2. /conversations/{id}/messages: fuente de verdad real, sin delay de indexación.
    const mensajes = await obtenerMensajesConversacion(conversationId, token);

    console.log(
      `[puede-cerrar] contactId=${contactId} conversationId=${conversationId} mensajesRecibidos=${mensajes.length}`
    );

    const resultado = evaluarPuedeCerrarDesdeMenusajes(mensajes);

    return NextResponse.json(resultado);
  } catch (error) {
    console.error(
      "[puede-cerrar] Error consultando conversación/mensajes en GHL:",
      error
    );
    return NextResponse.json(RESULTADO_PERMITIDO);
  }
}