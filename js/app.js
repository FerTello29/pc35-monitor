/** PC35 Monitor · Práctica 3.5 · Fernando Rosales Tello (23200171) · TecNM Campus Pachuca
 *  REST público (/monitor/*) + eventos WebSocket públicos. Solo datos ficticios; todo texto externo va por textContent. */
import { CONFIG, MOCK } from './config.js';
import { api } from './api.js';
import { LiveSocket } from './ws.js';
import { renderBars, renderColumns } from './charts.js';
import { $, h, toast, fmtDateTime, fmtRelative } from './ui.js';

const dayLabel = new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const dayLong = new Intl.DateTimeFormat('es-MX', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
const clock = new Intl.DateTimeFormat('es-MX', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
const EVENTS = {
  'conversation.created': ['Conversación creada', 'bi-plus-circle'],
  'message.created': ['Pregunta recibida', 'bi-chat-left-text'],
  'message.completed': ['Respuesta completada', 'bi-check2-circle'],
};
const S = { offset: 0, limit: 10, hasMore: false, filters: {}, kpi: {}, seen: new Set(), feedN: 0, paused: false, lastEvent: null, loaded: false };
const sock = new LiveSocket();
let debounce = null, fallback = null;

// ------------------------------------------------------------------ KPIs
function setKpi(key, value) {
  const card = $(`.kpi[data-k="${key}"]`), out = $('[data-v]', card), prev = S.kpi[key];
  S.kpi[key] = value;
  if (prev === undefined) { out.textContent = String(value); return; }
  if (prev === value) return;
  const t0 = performance.now(), dur = 600;
  const tick = (t) => { const k = Math.min(1, (t - t0) / dur); out.textContent = String(Math.round(prev + (value - prev) * (1 - (1 - k) ** 3))); if (k < 1) requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
  card.classList.remove('flash'); void card.offsetWidth; card.classList.add('flash');
  if (value > prev) { const d = h('span', { class: 'delta', text: `+${value - prev}` }); out.append(d); setTimeout(() => d.remove(), 2400); }
}

function renderStats(s) {
  for (const k of ['total_conversaciones', 'total_mensajes', 'total_temas', 'actividad_24h']) setKpi(k, Number(s[k]));
  // Últimos 14 días UTC rellenando ceros para una serie continua
  const byDay = new Map((s.actividad_diaria ?? []).map((r) => [String(r.fecha_utc).slice(0, 10), Number(r.total_mensajes)]));
  const days = [], today = new Date(); today.setUTCHours(0, 0, 0, 0);
  for (let i = 13; i >= 0; i--) { const d = new Date(today - i * 864e5).toISOString().slice(0, 10); days.push({ date: d, value: byDay.get(d) ?? 0 }); }
  renderColumns($('#chart-daily'), days, (d, long) => (long ? `${dayLong.format(new Date(`${d}T00:00:00Z`))} (UTC)` : dayLabel.format(new Date(`${d}T00:00:00Z`))));
}
function renderTopics(items) {
  renderBars($('#chart-topics'), items.map((t) => ({ key: String(t.tema_id), label: t.tema, value: Number(t.total_conversaciones) })));
}

// ------------------------------------------------------------------ tabla
const skeletonRows = () => Array.from({ length: Math.min(S.limit, 5) }, () => h('tr', { class: 'row-skeleton' }, ...Array.from({ length: 6 }, () => h('td', {}, h('span', { class: 'sk' })))));
async function loadTable() {
  const tb = $('#tbody');
  if (!S.loaded) tb.replaceChildren(...skeletonRows());
  try {
    const r = await api.conversations({ ...S.filters, limit: S.limit, offset: S.offset });
    S.hasMore = !!r.has_more;
    tb.replaceChildren(...(r.items.length ? r.items.map(row) : [h('tr', {}, h('td', { colspan: 6, class: 'text-center py-4 hint', text: 'No hay conversaciones con esos filtros.' }))]));
    $('#page-info').textContent = r.items.length ? `Filas ${S.offset + 1}–${S.offset + r.items.length}` : 'Sin resultados';
    $('#prev').disabled = S.offset === 0; $('#next').disabled = !S.hasMore;
  } catch (e) {
    tb.replaceChildren(h('tr', {}, h('td', { colspan: 6, class: 'text-center py-4 text-danger', text: `No se pudo cargar la tabla: ${e.message}` })));
  }
}
function row(c) {
  const when = (iso) => h('td', { title: iso }, h('div', { text: fmtDateTime(iso) }), h('div', { class: 'hint', text: fmtRelative(iso) }));
  return h('tr', {}, h('td', { class: 'fw-semibold', text: c.titulo }), h('td', {}, h('span', { class: 'tema-pill', text: c.tema })),
    h('td', { class: 'text-end', text: String(c.total_mensajes ?? 0) }), when(c.creada_en), when(c.actualizada_en ?? c.creada_en),
    h('td', { class: 'text-end' }, h('button', { class: 'btn btn-sm btn-outline-secondary', type: 'button', onclick: () => openDetail(c) }, h('i', { class: 'bi bi-eye', 'aria-hidden': 'true' }), ' Ver')));
}
async function openDetail(c) {
  $('#detail-title').textContent = c.titulo;
  $('#detail-sub').textContent = `${c.tema} · ID ${c.id}`;
  const body = $('#detail-body'); body.replaceChildren(h('div', { class: 'hint', text: 'Cargando mensajes…' }));
  bootstrap.Modal.getOrCreateInstance($('#detail-modal')).show();
  try {
    const r = await api.messages(c.id);
    body.replaceChildren(...(r.items.length ? r.items.map((m) => h('div', { class: `detail-msg ${m.role === 'user' ? 'is-user' : ''}` },
      h('div', { class: 'detail-bubble', text: m.content }), h('div', { class: 'detail-meta', text: `${m.role === 'user' ? 'Pregunta' : 'Respuesta'} · ${fmtDateTime(m.created_at)}` }))) : [h('div', { class: 'hint', text: 'Sin mensajes.' })]));
  } catch (e) { body.replaceChildren(h('div', { class: 'text-danger', text: `No se pudieron cargar los mensajes: ${e.message}` })); }
}

// ------------------------------------------------------------------ sincronización REST
async function refreshAll({ table = true } = {}) {
  const [st, tp] = await Promise.allSettled([api.stats(), api.topics()]);
  if (st.status === 'fulfilled') renderStats(st.value); else toastOnce(`Estadísticas: ${st.reason.message}`);
  if (tp.status === 'fulfilled') renderTopics(tp.value.items); else toastOnce(`Temas: ${tp.reason.message}`);
  if (table) await loadTable();
  S.loaded = true;
  $('#updated').textContent = `Actualizado ${clock.format(new Date())}`;
}
let lastToast = 0;
function toastOnce(msg) { if (Date.now() - lastToast > 15_000) { lastToast = Date.now(); toast(msg); } }
const scheduleRefresh = () => { clearTimeout(debounce); debounce = setTimeout(() => refreshAll({ table: S.offset === 0 }), CONFIG.REFRESH_DEBOUNCE_MS); };

// ------------------------------------------------------------------ WebSocket + feed
function renderPill() {
  const pill = $('#ws-pill'), txt = $('#ws-text'), retry = $('#ws-retry');
  pill.dataset.state = sock.state;
  const last = S.lastEvent ? ` · último evento ${clock.format(S.lastEvent)}` : '';
  txt.textContent = { connecting: 'Conectando…', open: `Conectado${last}`, reconnecting: `Reconectando… (intento ${sock.attempt})`, closed: 'Desconectado' }[sock.state];
  retry.classList.toggle('d-none', sock.state === 'open' || sock.state === 'connecting');
}
function addFeed(ev) {
  if (S.seen.has(ev.event_id)) return;                       // el mismo evento puede llegar repetido (reintentos de n8n)
  S.seen.add(ev.event_id); if (S.seen.size > 500) S.seen.delete(S.seen.values().next().value);
  S.lastEvent = new Date(); renderPill();
  if (S.paused) return;
  const [title, icon] = EVENTS[ev.type];
  const li = h('li', { class: 'feed-item is-new' },
    h('span', { class: `ev-badge ev-${ev.type}`, 'aria-hidden': 'true' }, h('i', { class: `bi ${icon}` })),
    h('div', {}, h('div', { class: 'feed-title', text: title }), h('div', { class: 'feed-sub', text: `conv ${ev.conversation_id.slice(0, 8)}…${ev.message_id ? ` · msg #${ev.message_id}` : ''}` })),
    h('time', { class: 'feed-time', datetime: ev.timestamp, text: clock.format(new Date(ev.timestamp)) }));
  const feed = $('#feed'); feed.prepend(li);
  while (feed.children.length > CONFIG.MAX_FEED) feed.lastChild.remove();
  S.feedN++; $('#feed-count').textContent = String(S.feedN);
}
function initSocket() {
  if (!MOCK && CONFIG.WS_URL.includes('REEMPLAZAR')) { sock.close(); renderPill(); return; }
  let wasOpen = false;
  sock.addEventListener('status', () => {
    renderPill();
    clearInterval(fallback);
    if (sock.state === 'open') { if (wasOpen || S.loaded) refreshAll(); wasOpen = true; }          // al (re)conectar: resincroniza por REST
    else if (S.loaded) fallback = setInterval(() => refreshAll({ table: S.offset === 0 }), CONFIG.FALLBACK_POLL_MS);   // sin WSS: sondeo suave
  });
  sock.addEventListener('event', (e) => { addFeed(e.detail); scheduleRefresh(); });
  $('#ws-retry').addEventListener('click', () => sock.connect());
  sock.connect();
}

// ------------------------------------------------------------------ controles
const localBoundary = (value, end) => {   // fecha local (YYYY-MM-DD) -> instante ISO UTC; el backend filtra en UTC
  if (!value) return undefined; const [y, m, d] = value.split('-').map(Number);
  return (end ? new Date(y, m - 1, d, 23, 59, 59) : new Date(y, m - 1, d, 0, 0, 0)).toISOString();
};
function initControls() {
  const sel = $('#f-tema'); sel.append(...CONFIG.TEMAS.map((t) => h('option', { value: String(t.id), text: t.nombre })));
  $('#filters').addEventListener('submit', (ev) => {
    ev.preventDefault();
    const desde = $('#f-desde').value, hasta = $('#f-hasta').value;
    if (desde && hasta && desde > hasta) { toast('"Desde" no puede ser posterior a "Hasta".', 'warning'); return; }
    S.filters = { tema_id: sel.value || undefined, desde: localBoundary(desde, false), hasta: localBoundary(hasta, true) };
    S.offset = 0; loadTable();
  });
  $('#f-clear').addEventListener('click', () => { $('#filters').reset(); S.filters = {}; S.offset = 0; loadTable(); });
  $('#page-size').addEventListener('change', (e) => { S.limit = Number(e.target.value); S.offset = 0; loadTable(); });
  $('#prev').addEventListener('click', () => { S.offset = Math.max(0, S.offset - S.limit); loadTable(); });
  $('#next').addEventListener('click', () => { if (S.hasMore) { S.offset += S.limit; loadTable(); } });
  $('#feed-clear').addEventListener('click', () => { $('#feed').replaceChildren(); S.feedN = 0; $('#feed-count').textContent = '0'; });
  const pause = $('#feed-pause');
  pause.addEventListener('click', () => { S.paused = !S.paused; pause.setAttribute('aria-pressed', String(S.paused)); pause.firstElementChild.className = `bi ${S.paused ? 'bi-play-fill' : 'bi-pause-fill'}`; pause.title = S.paused ? 'Reanudar' : 'Pausar'; });
  const btn = $('#theme-toggle'), icon = btn.querySelector('i');
  const paint = () => { icon.className = document.documentElement.dataset.bsTheme === 'dark' ? 'bi bi-sun' : 'bi bi-moon-stars'; };
  btn.addEventListener('click', () => { const n = document.documentElement.dataset.bsTheme === 'dark' ? 'light' : 'dark'; document.documentElement.dataset.bsTheme = n; try { localStorage.setItem('pc35.theme', n); } catch { /* ignorar */ } paint(); });
  paint();
  setInterval(() => { if (S.loaded && !document.hidden) document.querySelectorAll('td[title] .hint').forEach((el) => { el.textContent = fmtRelative(el.parentElement.title); }); }, 30_000);
  window.__monitor = { sock };   // utilidad de pruebas manuales: __monitor.sock.mockDrop()
}

(async function init() {
  initControls();
  if (MOCK) $('.demo-banner').append(h('span', { class: 'badge text-bg-dark', text: '🧪 MOCK LOCAL · no es evidencia' }));
  else if (CONFIG.API_BASE.includes('REEMPLAZAR')) {
    const a = $('#config-alert'); a.classList.remove('d-none');
    a.textContent = 'Falta configurar js/config.js (API_BASE y WS_URL). Para ver la interfaz sin backend abre esta página con ?mock=1.';
    $('#tbody').replaceChildren(); renderPill(); return;
  }
  initSocket();
  await refreshAll();
})();
