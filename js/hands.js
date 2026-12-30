// Stilisierte Hände als SVG; der aktive Finger wird in seiner Fingerfarbe gefüllt.
const NS = 'http://www.w3.org/2000/svg';
const LEFT = [
  { f: 'lp', x: 64, top: 74, w: 30 },
  { f: 'lr', x: 104, top: 42, w: 32 },
  { f: 'lm', x: 146, top: 28, w: 33 },
  { f: 'li', x: 188, top: 46, w: 33 },
];

function node(tag, attrs) {
  const n = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  return n;
}

export function createHands(container) {
  const svg = node('svg', { viewBox: '0 0 560 210', class: 'hands', 'aria-hidden': 'true' });
  const fingers = [];
  for (const side of ['l', 'r']) {
    const g = node('g', side === 'r' ? { transform: 'translate(560 0) scale(-1 1)' } : {});
    for (const d of LEFT) {
      const f = side === 'l' ? d.f : 'r' + d.f[1];
      const r = node('rect', { x: d.x - d.w / 2, y: d.top, width: d.w, height: 150 - d.top, rx: d.w / 2, class: 'finger', 'data-f': f });
      g.appendChild(r); fingers.push(r);
    }
    const thumb = node('rect', { x: 214, y: 112, width: 32, height: 80, rx: 16, class: 'finger', 'data-f': 'th', transform: 'rotate(48 230 170)' });
    g.appendChild(thumb); fingers.push(thumb);
    g.appendChild(node('rect', { x: 44, y: 122, width: 170, height: 78, rx: 34, class: 'palm' }));
    svg.appendChild(g);
  }
  container.appendChild(svg);
  return {
    el: svg,
    show(list = []) {
      const set = new Set(list);
      for (const r of fingers) r.classList.toggle('on', set.has(r.dataset.f));
    },
  };
}
