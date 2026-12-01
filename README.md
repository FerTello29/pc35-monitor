# Monitor — Plataforma conversacional (GitHub Pages)

Desarrollador: Fernando Rosales Tello · 23200171 · ITICS · TecNM Campus Pachuca · Público, solo datos ficticios.

## Configuración (`js/config.js`)

| Clave | Valor |
|---|---|
| `API_BASE` | Invoke URL del HTTP API, sin `/` final (stage con nombre incluido) |
| `WS_URL` | `wss://{ws-id}.execute-api.{region}.amazonaws.com/{stage}` |

Sin claves ni tickets. CORS del HTTP API: `GET, OPTIONS` solo para tu origen `https://USUARIO.github.io`.

## Funciones

KPIs (conversaciones, mensajes, preguntas, respuestas), distribución por tema, actividad diaria (UTC → hora local), **feed en vivo** por WebSocket, filtros (tema/fechas), tabla paginada y detalle de conversación.

WebSocket robusto: eventos validados, reconexión con *backoff* exponencial + *jitter*, *ping* cada 4 min (la conexión ociosa de API Gateway caduca a los 10), **resincronización REST** al reconectar y sondeo de respaldo mientras está caído. Indicador de estado visible.

## Publicar y probar

Igual que el Chat. Local: `python3 -m http.server 8081` → `http://localhost:8081/?mock=1` (comparte datos con Chat `?mock=1` del mismo origen). Prueba real: abre Chat y Monitor, envía una pregunta y verifica que el feed muestre `message.created` y `message.completed` sin recargar.
