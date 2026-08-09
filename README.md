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

**Lógica de decisión:**

1. Se consulta el contacto (`GET /contacts/{id}`). Si su array `tags` incluye la etiqueta **`cierre forzado`**, se responde `puedeCerrar: true` de inmediato, sin importar mensajes sin responder. Esta etiqueta existe para los casos en que no se quiere que el workflow de reapertura de GHL vuelva a abrir la oportunidad al llegar un nuevo mensaje del cliente.
2. Si no tiene esa etiqueta, se mira el mensaje real más reciente de la conversación (`GET /conversations/{id}/messages`, fuente de verdad; se excluyen eventos de sistema tipo 28):
   - Último mensaje `outbound` (ya se respondió) → `puedeCerrar: true`.
   - Último mensaje `inbound` (cliente sin responder) → `puedeCerrar: false`, con `unreadCount` = cantidad de mensajes inbound consecutivos.

| Situación | Resultado |
|-----------|-----------|
| Contacto con etiqueta `cierre forzado` | `puedeCerrar: true` sin importar mensajes sin responder |
| Último mensaje real es outbound | `puedeCerrar: true` |
| Último mensaje real es inbound | `puedeCerrar: false`, `unreadCount` > 0 |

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
