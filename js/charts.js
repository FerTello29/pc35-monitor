/** Gráficas sin dependencias: barras horizontales (DOM) y columnas (SVG). Todo texto por textContent. */
import { h } from './ui.js';

export function renderBars(container, items) {
  const max = Math.max(1, ...items.map((i) => i.value));
  const old = new Map([...container.querySelectorAll('.bar-row')].map((r) => [r.dataset.k, r]));
  container.querySelector('.chart-empty')?.remove();
  for (const it of items) {
    let row = old.get(it.key);
    if (!row) {
      row = h('div', { class: 'bar-row', 'data-k': it.key }, h('span', { class: 'bar-name' }), h('span', { class: 'bar-val' }), h('div', { class: 'bar-track' }, h('div', { class: 'bar-fill' })));
      container.append(row);
    }
    row.classList.toggle('is-zero', it.value === 0);
    row.querySelector('.bar-name').textContent = it.label;
    row.querySelector('.bar-name').title = it.label;
    row.querySelector('.bar-val').textContent = String(it.value);
    requestAnimationFrame(() => { row.querySelector('.bar-fill').style.width = `${(it.value / max) * 100}%`; });
  }
  if (!items.length) container.replaceChildren(h('div', { class: 'chart-empty', text: 'Sin datos' }));
}

const NS = 'http://www.w3.org/2000/svg';
const s = (tag, attrs = {}, text) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); if (text != null) e.textContent = text; return e; };

/** days: [{date:'YYYY-MM-DD' (UTC), value}] ya ordenados ascendente y con ceros rellenados. */
export function renderColumns(container, days, labelOf) {
  container.replaceChildren();
  if (!days.length) { container.append(h('div', { class: 'chart-empty', text: 'Sin actividad registrada' })); return; }
  const W = 560, H = 230, L = 34, R = 8, T = 22, B = 30, iw = W - L - R, ih = H - T - B;
  const max = Math.max(1, ...days.map((d) => d.value)), nice = Math.max(4, Math.ceil(max / 4) * 4);
  const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': `Mensajes por día, últimos ${days.length} días` });
  const defs = s('defs'), grad = s('linearGradient', { id: 'col-grad', x1: '0', y1: '0', x2: '0', y2: '1' });
  grad.append(s('stop', { offset: '0', 'stop-color': '#22d3ee' }), s('stop', { offset: '1', 'stop-color': '#6366f1' })); defs.append(grad); svg.append(defs);
  for (let i = 0; i <= 4; i++) {
    const y = T + ih - (ih * i) / 4;
    svg.append(s('line', { x1: L, x2: W - R, y1: y, y2: y, class: i ? 'col-grid' : 'col-axis', 'stroke-dasharray': i ? '3 4' : '0' }), s('text', { x: L - 6, y: y + 3, class: 'col-y' }, String(Math.round((nice * i) / 4))));
  }
  const slot = iw / days.length, bw = Math.min(30, slot * 0.62);
  days.forEach((d, i) => {
    const bh = (d.value / nice) * ih, x = L + slot * i + (slot - bw) / 2, y = T + ih - bh;
    const rect = s('rect', { x, y, width: bw, height: Math.max(bh, d.value ? 2 : 0), rx: 4, class: 'col-rect' });
    rect.append(s('title', {}, `${labelOf(d.date, true)} · ${d.value} mensaje${d.value === 1 ? '' : 's'}`));
    svg.append(rect);
    if (d.value) svg.append(s('text', { x: x + bw / 2, y: y - 5, class: 'col-value' }, String(d.value)));
    if (days.length <= 14 || i % 2 === 0 || i === days.length - 1) svg.append(s('text', { x: x + bw / 2, y: H - 10, class: 'col-label' }, labelOf(d.date)));
  });
  container.append(svg);
}
