import { describe, expect, it } from "vitest";
import {
  evaluarPuedeCerrarDesdeMenusajes,
  tieneEtiquetaCierreForzado,
  type GhlMessage,
} from "./puede-cerrar";

let n = 0;
function msg(
  direction: "inbound" | "outbound",
  body: string,
  extra: Partial<GhlMessage> = {}
): GhlMessage {
  n += 1;
  return {
    id: `m${n}`,
    direction,
    type: 19,
    body,
    dateAdded: "2026-12-11T00:00:00Z",
    ...extra,
  };
}

// Textos reales del flujo "5.01 NPS Encuesta" en GoHighLevel.
const PREGUNTA_NPS =
  "Nos gustaría conocer su opinión. En una escala de 0 a 10 (donde 0 es la calificación más baja y 10 la más alta), ¿qué tan probable es que recomiende TIPS a un amigo o colega?";
const REPETIR_NPS =
  "La nota indicada no pertenece a la escala de 0 al 10. Por favor, vuelva a indicarnos su calificación con un valor entre 0 y 10.";

// Los arrays van del mensaje más nuevo al más viejo, como los da la API.
describe("evaluarPuedeCerrarDesdeMenusajes", () => {
  it("permite cerrar si el cliente responde la nota tras la pregunta repetida", () => {
    const r = evaluarPuedeCerrarDesdeMenusajes([
      msg("inbound", "8"),
      msg("outbound", REPETIR_NPS),
      msg("inbound", "excelente"),
      msg("outbound", PREGUNTA_NPS),
    ]);
    expect(r.puedeCerrar).toBe(true);
  });

  it("permite cerrar si el último mensaje es de TIPS", () => {
    const r = evaluarPuedeCerrarDesdeMenusajes([
      msg("outbound", "Con gusto"),
      msg("inbound", "Gracias"),
    ]);
    expect(r.puedeCerrar).toBe(true);
  });

  it("bloquea si el cliente escribió y nadie respondió", () => {
    const r = evaluarPuedeCerrarDesdeMenusajes([
      msg("inbound", "¿Ya está listo mi equipo?"),
      msg("inbound", "Hola"),
      msg("outbound", "Su equipo ingresó a Taller"),
    ]);
    expect(r).toEqual({
      puedeCerrar: false,
      unreadCount: 2,
      motivo: "Existe un mensaje del cliente sin responder",
    });
  });

  it("no bloquea por la nota de la encuesta NPS", () => {
    const r = evaluarPuedeCerrarDesdeMenusajes([
      msg("inbound", "10"),
      msg("outbound", PREGUNTA_NPS),
    ]);
    expect(r.puedeCerrar).toBe(true);
  });

  it("acepta notas con espacios o punto", () => {
    expect(
      evaluarPuedeCerrarDesdeMenusajes([
        msg("inbound", " 9. "),
        msg("outbound", PREGUNTA_NPS),
      ]).puedeCerrar
    ).toBe(true);
  });

  it("sí bloquea si después de la nota el cliente escribe algo más", () => {
    const r = evaluarPuedeCerrarDesdeMenusajes([
      msg("inbound", "Otra consulta: ¿tienen repuestos?"),
      msg("inbound", "10"),
      msg("outbound", PREGUNTA_NPS),
    ]);
    expect(r.puedeCerrar).toBe(false);
    expect(r.unreadCount).toBe(1);
  });

  it("sí bloquea un número suelto que no responde a la encuesta", () => {
    const r = evaluarPuedeCerrarDesdeMenusajes([
      msg("inbound", "2"),
      msg("outbound", "¿Cuántas unidades necesita?"),
    ]);
    expect(r.puedeCerrar).toBe(false);
  });

  it("no bloquea por correos entrantes", () => {
    const r = evaluarPuedeCerrarDesdeMenusajes([
      msg("inbound", "Fuera de oficina", { type: 3, messageType: "TYPE_EMAIL" }),
      msg("outbound", "Su equipo está listo"),
    ]);
    expect(r.puedeCerrar).toBe(true);
  });

  it("ignora eventos del sistema", () => {
    const r = evaluarPuedeCerrarDesdeMenusajes([
      msg("inbound", "", { type: 28 }),
      msg("outbound", "Listo"),
    ]);
    expect(r.puedeCerrar).toBe(true);
  });
});

describe("tieneEtiquetaCierreForzado", () => {
  it("reconoce la etiqueta 5. cierre forzado", () => {
    expect(tieneEtiquetaCierreForzado(["1. serv tecnico", "5. cierre forzado"])).toBe(true);
    expect(tieneEtiquetaCierreForzado(["1. serv tecnico"])).toBe(false);
  });
});
