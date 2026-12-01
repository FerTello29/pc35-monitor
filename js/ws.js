/**
 * Cliente WebSocket con reconexión controlada: backoff exponencial + jitter, ping de mantenimiento y
 * validación estricta de cada evento. Emite 'status' ({state, attempt}) y 'event' (evento válido).
 * Estados: connecting | open | reconnecting | closed.
 */
import { CONFIG, MOCK } from './config.js';
import { mockDb } from './mock-db.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const TYPES = new Set(['conversation.created', 'message.created', 'message.completed']);

/** Descarta todo lo que no tenga la forma del contrato C.3 (el WebSocket público no es de confianza). */
export function parseEvent(raw) {
  let e;
  try { e = JSON.parse(raw); } catch { return null; }
  if (!e || typeof e !== 'object') return null;
  if (!TYPES.has(e.type) || !UUID.test(e.event_id ?? '') || !UUID.test(e.conversation_id ?? '')) return null;
  if (typeof e.timestamp !== 'string' || Number.isNaN(Date.parse(e.timestamp))) return null;
  return { event_id: e.event_id, type: e.type, conversation_id: e.conversation_id, timestamp: e.timestamp,
    message_id: Number.isInteger(e.message_id) ? e.message_id : null };
}

export class LiveSocket extends EventTarget {
  #ws = null; #attempt = 0; #timer = null; #ping = null; #manual = false; state = 'connecting';

  #set(state) { this.state = state; this.dispatchEvent(new CustomEvent('status', { detail: { state, attempt: this.#attempt } })); }

  connect() {
    this.#manual = false; clearTimeout(this.#timer);
    this.#set(this.#attempt ? 'reconnecting' : 'connecting');
    if (MOCK) { this.#mock(); return; }
    let ws;
    try { ws = new WebSocket(CONFIG.WS_URL); } catch { this.#retry(); return; }   // URL inválida
    this.#ws = ws;
    ws.addEventListener('open', () => {
      this.#attempt = 0; this.#set('open');
      clearInterval(this.#ping);
      this.#ping = setInterval(() => { if (ws.readyState === WebSocket.OPEN) ws.send('{"action":"ping"}'); }, CONFIG.PING_MS);
    });
    ws.addEventListener('message', (m) => { const ev = parseEvent(m.data); if (ev) this.dispatchEvent(new CustomEvent('event', { detail: ev })); });
    ws.addEventListener('close', () => { clearInterval(this.#ping); if (this.#ws === ws) this.#retry(); });
    ws.addEventListener('error', () => { /* 'close' llega justo después y gestiona el reintento */ });
  }

  #retry() {
    if (this.#manual) return;
    this.#attempt += 1; this.#set('reconnecting');
    const { baseMs, maxMs } = CONFIG.RECONNECT;
    const wait = Math.min(maxMs, baseMs * 2 ** (this.#attempt - 1)) * (0.6 + Math.random() * 0.8);
    clearTimeout(this.#timer);
    this.#timer = setTimeout(() => this.connect(), wait);
  }

  close() { this.#manual = true; clearTimeout(this.#timer); clearInterval(this.#ping); this.#ws?.close(); this.#set('closed'); }
  get attempt() { return this.#attempt; }

  #mock() {   // simula el WSS con BroadcastChannel (Chat ?mock=1 en otra pestaña del mismo origen)
    setTimeout(() => this.#set('open'), 400);
    if (!this.mockBound) { this.mockBound = true; mockDb.onEvent((raw) => { const ev = parseEvent(JSON.stringify(raw)); if (ev && this.state === 'open') this.dispatchEvent(new CustomEvent('event', { detail: ev })); }); }
  }
  /** Solo pruebas: corta la conexión simulada para ver la reconexión. */
  mockDrop() { if (MOCK) { this.#attempt = 1; this.#set('reconnecting'); setTimeout(() => { this.#attempt = 0; this.#set('open'); }, 2200); } }
}
