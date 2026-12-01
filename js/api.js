/** Cliente REST del Monitor (solo lectura, rutas públicas /monitor/*). */
import { CONFIG, MOCK } from './config.js';
import { mockDb, sleep } from './mock-db.js';

export class ApiError extends Error {
  constructor(status, code, message) { super(message); this.status = status; this.code = code; }
}

async function get(path, params = {}) {
  if (MOCK) return mockGet(path, params);
  const url = new URL(CONFIG.API_BASE + path);
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== '') url.searchParams.set(k, v);
  const ctrl = new AbortController(), timer = setTimeout(() => ctrl.abort(), CONFIG.REQUEST_TIMEOUT_MS);
  let res;
  try {
    // GET simple, sin cabeceras personalizadas: no dispara preflight. Nunca mode:'no-cors'.
    res = await fetch(url, { method: 'GET', signal: ctrl.signal, cache: 'no-store', credentials: 'omit' });
  } catch (e) {
    throw new ApiError(0, e.name === 'AbortError' ? 'TIMEOUT' : 'NETWORK', e.name === 'AbortError' ? 'La API tardó demasiado' : 'No se pudo conectar con la API (¿CORS o URL?)');
  } finally { clearTimeout(timer); }
  let data = null;
  try { data = await res.json(); } catch { /* sin JSON */ }
  if (!res.ok || !data || data.ok === false) throw new ApiError(res.status, data?.error?.code || `HTTP_${res.status}`, data?.error?.message || `Error ${res.status}`);
  return data;
}

async function mockGet(path, p) {
  await sleep(150);
  if (path === '/monitor/stats') return { ok: true, ...mockDb.stats() };
  if (path === '/monitor/topics') return { ok: true, items: mockDb.topics() };
  if (path === '/monitor/conversations') {
    const limit = Number(p.limit || 10), items = mockDb.monitorConversations({ ...p, limit });
    return { ok: true, items, limit, offset: Number(p.offset || 0), has_more: items.length === limit };
  }
  const m = path.match(/^\/monitor\/conversations\/([^/]+)\/messages$/);
  if (m) return { ok: true, conversation_id: m[1], items: mockDb.listMessages(m[1], Number(p.limit || 100), 0) };
  throw new ApiError(404, 'NOT_FOUND', 'Ruta no encontrada');
}

export const api = {
  stats: () => get('/monitor/stats'),
  topics: () => get('/monitor/topics'),
  conversations: (q) => get('/monitor/conversations', q),
  messages: (id) => get(`/monitor/conversations/${encodeURIComponent(id)}/messages`, { limit: 100 }),
};
