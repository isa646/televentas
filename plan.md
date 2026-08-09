---
name: televentas-agentes
overview: Construir un proyecto Next.js (App Router + TS + Tailwind) con Vercel KV para togglear disponibilidad de 6 agentes y un endpoint `GET /api/siguiente-agente` con round-robin justo para GoHighLevel, incluyendo tests unitarios de la lógica de rotación y una UI móvil embebible en `/toggle`.
todos:
  - id: scaffold-next
    content: Scaffold Next.js 14+ (App Router + TS + Tailwind) en `~/Projects/televentas-agentes` y añadir scripts de `test`.
    status: in_progress
  - id: agentes-config
    content: Crear `lib/agentes.ts` con el array `AGENTES` (placeholders) y helpers de validación.
    status: pending
  - id: kv-clients
    content: Crear `lib/kv.ts` con clientes `@vercel/kv` (read/write y read-only usando `KV_REST_API_READ_ONLY_TOKEN`).
    status: pending
  - id: rotation-logic
    content: "Implementar la función pura de rotación en `lib/rotacion.ts` y asegurar que maneje: null/inexistente y caso sin disponibles."
    status: pending
  - id: rotation-tests
    content: Agregar `lib/rotacion.test.ts` con tests Vitest para todos los casos solicitados.
    status: pending
  - id: api-toggle
    content: Implementar `app/api/toggle/route.ts` con validación de `agenteId` y escritura en KV.
    status: pending
  - id: api-estado
    content: "Implementar `app/api/estado/route.ts` que lee KV y responde el shape `{ agentes: [...] }`."
    status: pending
  - id: api-siguiente-agente
    content: Implementar `app/api/siguiente-agente/route.ts` con auth header `x-api-key`, lógica round-robin usando `lib/rotacion.ts`, y actualización de `rotacion:ultimo_asignado` antes de responder.
    status: pending
  - id: csp-next-config
    content: Agregar `next.config.js` con `headers()` para permitir embedding del path `/toggle` vía `frame-ancestors`.
    status: pending
  - id: toggle-page
    content: Implementar `app/toggle/page.tsx` (server) y `app/toggle/ToggleClient.tsx` (client) con toggle, refresco periódico y mensaje `Agente no reconocido` en invalid id.
    status: pending
  - id: readme-env
    content: Crear `.env.example` y `README.md` con pasos de configuración local y despliegue en Vercel.
    status: pending
  - id: optional-admin
    content: (Opcional) Implementar `app/admin/page.tsx` protegido por `ADMIN_PASSWORD` de forma simple si el tiempo lo permite.
    status: pending
isProject: false
---

## Estructura del proyecto

- Crear proyecto Next.js 14+ con App Router y Tailwind en `~/Projects/televentas-agentes`.
- Añadir `vitest` para tests unitarios de la lógica pura (sin KV).

### Archivos clave

- Agentes (hardcodeados): `[lib/agentes.ts](lib/agentes.ts)`
- Cliente KV (read/write y read-only): `[lib/kv.ts](lib/kv.ts)`
- Lógica de round-robin (pura, testeable): `[lib/rotacion.ts](lib/rotacion.ts)`
- API routes:
  - `[app/api/toggle/route.ts](app/api/toggle/route.ts)`
  - `[app/api/estado/route.ts](app/api/estado/route.ts)`
  - `[app/api/siguiente-agente/route.ts](app/api/siguiente-agente/route.ts)`
- UI embebible:
  - `[app/toggle/page.tsx](app/toggle/page.tsx)` (server: valida query y lee estado)
  - `[app/toggle/ToggleClient.tsx](app/toggle/ToggleClient.tsx)` (client: toggle y refresco)
- CSP para iFrame:
  - `[next.config.js](next.config.js)` con `headers()` para `frame-ancestors` en `/toggle`.

## 1) Scaffold + `AGENTES`

1. Scaffolding Next.js con App Router + Tailwind + TypeScript.
2. Crear `[lib/agentes.ts](lib/agentes.ts)` con el array `AGENTES` exactamente como el usuario pidió (placeholders claros).
3. Exportar helpers simples en el mismo archivo (o en `[lib/validaciones.ts](lib/validaciones.ts)` si queda más limpio):
  - `isAgenteId(id: string): boolean`
  - `getAgenteById(id: string) => {id,nombre} | null`

## 2) Lógica de rotación + tests

1. Implementar `[lib/rotacion.ts](lib/rotacion.ts)` con una función pura:
  - `elegirSiguienteAgente(agentes, disponiblesSet, ultimoAsignadoId)`
  - Regla: escanear circularmente empezando DESPUES del índice de `ultimoAsignadoId`; si `ultimoAsignadoId` es `null` o no existe en `AGENTES`, empezar en índice 0.
  - Devolver `agenteId | null`.
2. Crear tests unitarios con Vitest en `[lib/rotacion.test.ts](lib/rotacion.test.ts)` cubriendo:
  - Ningún agente disponible => `null`.
  - Solo un agente disponible => siempre ese agente.
  - Rotación normal con varios disponibles => avanza al siguiente disponible circular.
  - `ultimoAsignadoId` inexistente o `null` => arranque desde posición 0.
3. (Nota de concurrencia en el endpoint) Como `@vercel/kv` no ofrece `WATCH`/optimistic locking vía SDK, el endpoint `GET /api/siguiente-agente` hará best-effort: leer estados + `rotacion:ultimo_asignado`, calcular siguiente, y luego escribir `rotacion:ultimo_asignado` ANTES de responder (sin prometer aislamiento total).

## 3) API routes (convalidación + KV)

### KV keys (según especificación)

- `agente:<id>:disponible` => `"true" | "false"`.
- `rotacion:ultimo_asignado` => `id` del último agente asignado.

### `[app/api/toggle/route.ts](app/api/toggle/route.ts)`

- `POST`.
- Body: `{ agenteId, disponible }`.
- Validar `agenteId` contra `AGENTES`; si inválido => `400`.
- Persistir en KV: `agente:<id>:disponible` = `"true"` / `"false"`.
- Responder `{ ok: true, disponible: true/false }`.

### `[app/api/estado/route.ts](app/api/estado/route.ts)`

- `GET`.
- Leer disponibilidad de los 6 agentes desde KV.
- Si falta la key, tratar como `false`.
- Responder `{ agentes: [{id,nombre,disponible}, ...] }`.
- CORS: como esto será consumido desde el mismo origen embebido (iframe dentro del mismo domain del app), inicialmente no se fuerza CORS; si quieres, al terminar se puede añadir allowlist por `Origin` (solo si aparece un caso real de CORS).

### `[app/api/siguiente-agente/route.ts](app/api/siguiente-agente/route.ts)`

- `GET`.
- Auth por header: `x-api-key` debe igualar `process.env.GHL_API_KEY`, si no => `401`.
- Pasos:
  1. Leer disponibilidad de los 6 agentes desde KV.
  2. Si ninguno => `{ agente: null, disponible: false }`.
  3. Leer `rotacion:ultimo_asignado`.
  4. Usar `elegirSiguienteAgente(...)` para calcular el siguiente disponible.
  5. Escribir inmediatamente `rotacion:ultimo_asignado` con el `id` elegido.
  6. Responder `{ agente, nombre, disponible: true }`.

## 4) Página `/toggle` (mobile-first, embebible)

### `[app/toggle/page.tsx](app/toggle/page.tsx)` (server)

- Recibe `searchParams` y lee `agente`.
- Si `agente` no está => renderizar mensaje claro: `Agente no reconocido`.
- Si válido:
  - Leer estado actual desde KV.
  - Pasar props al client: `agentId`, `agentNombre`, `disponibleInicial`.

### `[app/toggle/ToggleClient.tsx](app/toggle/ToggleClient.tsx)` (client)

- Renderiza:
  - `Hola, [Nombre]` arriba.
  - Botón/toggle grande: `Disponible` (verde) / `No disponible` (gris).
  - Al hacer tap:
    - `POST /api/toggle` con `{ agenteId, disponible }`.
    - Actualizar estado visual sin recargar.
  - Lista de solo lectura (debajo del toggle) con los otros agentes que estén disponibles:
    - Hacer `GET /api/estado` cada 18s.
    - Además, refrescar cuando la pestaña vuelve a foco (si el navegador lo permite).

## 5) iFrame / CSP

- En `[next.config.js](next.config.js)` implementar `async headers()` con `Content-Security-Policy` y `frame-ancestors` para `source: '/toggle'` (y si hace falta para rutas exactas, extender a `'/toggle/:path*'`).
- Verificar que no haya `X-Frame-Options` en ningún middleware.

## 6) `.env.example` + README + Vercel

1. Crear `[.env.example](.env.example)` con variables:
  - `KV_URL=`
  - `KV_REST_API_URL=`
  - `KV_REST_API_TOKEN=`
  - `KV_REST_API_READ_ONLY_TOKEN=`
  - `GHL_API_KEY=`
  - `ADMIN_PASSWORD=`
2. Crear `README.md` corto:
  - Cómo copiar `.env.example` a `.env.local` y completar variables.
  - Cómo ejecutar local: `npm install`, `npm run dev`.
  - Cómo correr tests: `npm test`.
  - Cómo desplegar en Vercel: conectar repo y configurar env vars.

## (Opcional) `/admin`

- Si el tiempo lo permite, añadir `[app/admin/page.tsx](app/admin/page.tsx)` con password `ADMIN_PASSWORD` vía un form simple.
- Si se incluye, usar un endpoint `POST /api/admin/verify` que establezca una cookie HttpOnly y proteger las siguientes cargas de `/admin`.

---

### Diagrama (flujo de round-robin)

```mermaid
flowchart LR
  A[GoHighLevel workflow] -->|GET /api/siguiente-agente x-api-key| B[API route]
  B --> C[Leer disponibilidad de 6 agents]
  B --> D[Leer rotacion:ultimo_asignado]
  D --> E[Elegir siguiente disponible (rotacion.ts)]
  E --> F[Escribir rotacion:ultimo_asignado]
  F --> G[Responder {agente,nombre,disponible:true}]
```



