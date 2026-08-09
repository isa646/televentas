# Televentas — Disponibilidad de Agentes

Aplicación interna para gestionar la disponibilidad de agentes de Televentas y asignar conversaciones mediante round-robin justo. Se integra con GoHighLevel (GHL) vía iFrame y workflow.

## Requisitos

- Node.js 18+
- Cuenta en Vercel con un store KV (Redis) configurado

## Configuración local

1. Copie `.env.example` a `.env.local` y complete las variables:

   ```bash
   cp .env.example .env.local
   ```

   | Variable | Descripción |
   |----------|-------------|
   | `KV_URL` | URL de conexión KV (Vercel la provee al crear el store) |
   | `KV_REST_API_URL` | URL REST de Upstash/Vercel KV |
   | `KV_REST_API_TOKEN` | Token de escritura |
   | `KV_REST_API_READ_ONLY_TOKEN` | Token de solo lectura |
   | `GHL_API_KEY` | Clave secreta para los endpoints `/api/siguiente-agente` y `/api/puede-cerrar` |
   | `GHL_PRIVATE_TOKEN` | Private Integration Token de GHL con scope `conversations.readonly` |
   | `GHL_LOCATION_ID` | ID de la subcuenta de GHL (TIPS CR) |
   | `ADMIN_PASSWORD` | Contraseña para la vista `/admin` |

2. Instale dependencias y ejecute en desarrollo:

   ```bash
   npm install
   npm run dev
   ```

3. Ejecute los tests de rotación:

   ```bash
   npm test
   ```

## Rutas principales

| Ruta | Descripción |
|------|-------------|
| `/toggle?agente=agente1` | Pantalla móvil para que cada agente marque su disponibilidad |
| `/admin` | Vista de supervisor (protegida con `ADMIN_PASSWORD`) |
| `POST /api/toggle` | Actualiza disponibilidad de un agente |
| `GET /api/estado` | Estado de todos los agentes |
| `GET /api/siguiente-agente` | Round-robin para el workflow de GHL (requiere header `x-api-key`) |
| `GET /api/puede-cerrar` | Valida si se puede cerrar una oportunidad según mensajes sin leer e intervención humana (requiere header `x-api-key`) |

## Integración con GoHighLevel

### iFrame para agentes

Embeba la URL de toggle en GHL con el query param del agente:

```
https://su-dominio.vercel.app/toggle?agente=agente1
```

### Workflow para asignación

Configure un paso HTTP en el workflow de GHL:

```
GET https://su-dominio.vercel.app/api/siguiente-agente
Header: x-api-key: <valor de GHL_API_KEY>
```

Respuesta cuando hay agente disponible:

```json
{ "agente": "agente1", "nombre": "Nombre Agente 1", "disponible": true }
```

Respuesta cuando ninguno está disponible:

```json
{ "agente": null, "disponible": false }
```

### Workflow para validar cierre de oportunidad

Configure un paso HTTP en el workflow de GHL antes de cerrar una oportunidad. No requiere cambios adicionales en el webhook ni parámetros extra: usa la misma llamada a `conversations/search` que ya existía.

```
GET https://su-dominio.vercel.app/api/puede-cerrar?contactId={{contact.id}}
Header: x-api-key: <valor de GHL_API_KEY>
```

**Lógica de decisión (dos señales combinadas):**

GHL no expone el estado del bot (activo/inactivo) por contacto. En su lugar, cada conversación en `conversations/search` incluye `tags`, `lastOutboundMessageAction` y `unreadCount`. Se considera que hubo **intervención humana** si en alguna conversación del contacto se cumple al menos una de estas condiciones:

1. El array `tags` incluye `human handover` (escalado formal del bot).
2. `lastOutboundMessageAction` es `"manual"` (un agente respondió desde el inbox sin necesariamente disparar el flujo de handover).

| Situación | Resultado |
|-----------|-----------|
| Sin intervención humana (solo bot) | `puedeCerrar: true` aunque haya `unreadCount > 0` |
| Con intervención humana y `unreadCount > 0` | `puedeCerrar: false` |
| Con intervención humana y `unreadCount: 0` en todas | `puedeCerrar: true` |

Respuesta cuando se puede cerrar:

```json
{ "puedeCerrar": true, "unreadCount": 0, "motivo": null }
```

Respuesta cuando hay mensajes sin leer con intervención humana:

```json
{ "puedeCerrar": false, "unreadCount": 3, "motivo": "Existen mensajes sin leer en la conversación" }
```

Si la API de GHL falla o no hay conversación asociada, el endpoint responde `puedeCerrar: true` para no bloquear cierres por errores técnicos.

## Despliegue en Vercel

1. Conecte este repositorio a Vercel.
2. Cree o vincule un store KV en el proyecto.
3. Configure las variables de entorno en el dashboard de Vercel.
4. Despliegue:

   ```bash
   vercel deploy
   ```

## Personalización de agentes

Edite el array `AGENTES` en `lib/agentes.ts` con los nombres reales del equipo.
