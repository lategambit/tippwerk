// Hash-Routing: #kurs, #ueben, #spiele, #statistik, #einstellungen.
const routes = new Map();
let fallback = 'kurs';
let busy = false;
let currentName = null;

export function register(name, render) { routes.set(name, render); }
export function current() { return currentName; }
export function isBusy() { return busy; }
export function setBusy(b) { busy = !!b; }

export function render(name) {
  const n = routes.has(name) ? name : fallback;
  currentName = n;
  busy = false;
  for (const a of document.querySelectorAll('#nav a')) {
    if (a.getAttribute('href') === '#' + n) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  }
  routes.get(n)();
}

export function go(name) {
  if (location.hash.slice(1) === name) render(name);
  else location.hash = name;
}

export function start(def = 'kurs') {
  fallback = def;
  window.addEventListener('hashchange', () => render(location.hash.slice(1)));
  render(location.hash.slice(1));
}
