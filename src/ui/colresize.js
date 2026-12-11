/* Largeur des colonnes réglable à la souris (glisser le bord droit d'un en-tête), mémorisée par tableau.
   Double-clic sur la poignée : retour aux largeurs automatiques. (demande Joe 11/12) */
import { ls } from './dom.js';

const MIN = 48;

export function colResize(root, key) {
  root.querySelectorAll('table').forEach((t, ti) => {
    const ths = [...(t.tHead && t.tHead.rows[0] ? t.tHead.rows[0].cells : [])];
    if (!ths.length) return;
    const k = `colw-${key}-${ti}`;
    const saved = ls.get(k, null);
    const name = (th) => th.textContent.trim();
    const freeze = (w) => {
      const ws = ths.map((th) => Math.max(MIN, Math.round((w && w[name(th)]) || th.getBoundingClientRect().width)));
      ths.forEach((th, i) => { th.style.width = ws[i] + 'px'; });
      t.style.tableLayout = 'fixed';
      t.style.width = ws.reduce((a, b) => a + b, 0) + 'px';
    };
    t.classList.add('rz');
    if (saved) freeze(saved);
    ths.forEach((th) => {
      const h = document.createElement('span');
      h.className = 'cr'; h.title = 'Glisser pour élargir · double-clic : largeur auto';
      h.onclick = (e) => e.stopPropagation();
      h.ondblclick = (e) => { e.stopPropagation(); ls.set(k, null); ths.forEach((x) => { x.style.width = ''; }); t.style.tableLayout = ''; t.style.width = ''; };
      h.onpointerdown = (e) => {
        e.preventDefault(); e.stopPropagation();
        if (t.style.tableLayout !== 'fixed') freeze(null);
        const x0 = e.clientX, w0 = th.getBoundingClientRect().width, tw0 = t.getBoundingClientRect().width;
        h.setPointerCapture(e.pointerId); h.classList.add('on');
        h.onpointermove = (ev) => {
          const w = Math.max(MIN, Math.round(w0 + ev.clientX - x0));
          th.style.width = w + 'px'; t.style.width = Math.round(tw0 + w - w0) + 'px';
        };
        h.onpointerup = () => {
          h.onpointermove = h.onpointerup = null; h.classList.remove('on');
          ls.set(k, Object.fromEntries(ths.map((x) => [name(x), Math.round(x.getBoundingClientRect().width)])));
        };
      };
      th.appendChild(h);
    });
  });
}
