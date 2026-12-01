/**
 * Configuración pública del Monitor. El Monitor es PÚBLICO: no hay claves, tokens ni tickets.
 * Solo contiene la Invoke URL del HTTP API (rutas /monitor/*) y la URL wss:// de la API WebSocket.
 */
export const CONFIG = Object.freeze({
  API_BASE: 'https://z6c9gsajke.execute-api.us-east-1.amazonaws.com',   // sin "/" final (si usas stage con nombre, inclúyelo)
  WS_URL: 'wss://gwk1n3985j.execute-api.us-east-1.amazonaws.com/prod',
  REQUEST_TIMEOUT_MS: 15_000,
  RECONNECT: Object.freeze({ baseMs: 1_000, maxMs: 30_000 }),   // backoff exponencial con jitter
  PING_MS: 240_000,            // tráfico cada 4 min: la conexión ociosa de API Gateway caduca a los 10 min
  REFRESH_DEBOUNCE_MS: 700,    // agrupa ráfagas de eventos en una sola consulta REST
  FALLBACK_POLL_MS: 30_000,    // solo mientras el WebSocket está caído
  MAX_FEED: 40,
  TEMAS: Object.freeze([
    { id: 1, nombre: 'Inteligencia artificial' }, { id: 2, nombre: 'Redes' }, { id: 3, nombre: 'Programación' },
    { id: 4, nombre: 'Bases de datos' }, { id: 5, nombre: 'Internet de las cosas' },
  ]),
});
/** ?mock=1: datos simulados locales (comparte localStorage con Chat ?mock=1 si ambos se sirven desde el mismo origen). */
export const MOCK = new URLSearchParams(location.search).has('mock');
