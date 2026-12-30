// Kleine DOM-Helfer, gemeinsam für alle Ansichten.

export function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'text') el.textContent = v;
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (k === 'dataset') Object.assign(el.dataset, v);
    else el.setAttribute(k, v === true ? '' : String(v));
  }
  append(el, children);
  return el;
}

function append(el, children) {
  for (const c of children) {
    if (c === null || c === undefined || c === false) continue;
    if (Array.isArray(c)) append(el, c);
    else el.appendChild(c instanceof Node ? c : document.createTextNode(String(c)));
  }
}

export function clear(el) { while (el.firstChild) el.removeChild(el.firstChild); return el; }
export function view() { return document.getElementById('view'); }
export function setView(node) {
  const v = clear(view());
  v.appendChild(node);
  window.scrollTo(0, 0);
  return v;
}

let toastEl = null, toastTimer = null;
export function toast(msg, ms = 2200) {
  if (!toastEl) { toastEl = h('div', { class: 'toast', role: 'status' }); document.body.appendChild(toastEl); }
  toastEl.textContent = msg;
  toastEl.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toastEl.hidden = true; }, ms);
}

const STAR = 'M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4l-5.9 3.1 1.2-6.5L2.5 9.4l6.6-.9z';
export function starsEl(n, max = 3, big = false) {
  const wrap = h('span', { class: 'stars' + (big ? ' big-stars' : ''), 'aria-label': `${n} von ${max} Sternen` });
  for (let i = 0; i < max; i++) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    p.setAttribute('d', STAR);
    p.setAttribute('class', i < n ? 'on' : 'off');
    svg.appendChild(p);
    wrap.appendChild(svg);
  }
  return wrap;
}

export const nf = (n) => Number(n || 0).toLocaleString('de-DE');
export const pct = (acc) => `${Math.round((acc || 0) * 100)} %`;
export function fmtClock(sec) {
  const s = Math.max(0, Math.round(sec || 0));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
export function fmtDuration(sec) {
  const s = Math.round(sec || 0);
  if (s < 60) return `${s} s`;
  const m = Math.round(s / 60);
  if (m < 60) return `${m} Min`;
  return `${Math.floor(m / 60)} Std ${m % 60} Min`;
}

// Einfacher Ereignisbus zwischen Ansichten (z. B. "progress" nach einer Übung).
const bus = new EventTarget();
export function emit(name, detail) { bus.dispatchEvent(new CustomEvent(name, { detail })); }
export function on(name, fn) { const f = (e) => fn(e.detail); bus.addEventListener(name, f); return () => bus.removeEventListener(name, f); }
