/* Planning équipe (GS_Planning) et Planning SST (GS_PlanningSst).
   Clic sur une case = code suivant ; les changements s'accumulent dans une barre « Enregistrer »,
   puis seule la ligne du site est relue, fusionnée et mise à jour. */
import { esc, moisNom } from '../ui/dom.js';
import { ic } from '../ui/icons.js';
import { PLAN_CODES, SST_CODES, planDayKey, weeksOfYear, sstWeekKey } from '../core/lists.js';
import { readOnly } from '../core/roles.js';

const pending = {}; // `${kind}|${site}` -> { add: [], cells: Map(name|key -> {name,key,code}) }
const cursor = { y: new Date().getFullYear(), m: new Date().getMonth(), sy: new Date().getFullYear() };
const DOW = ['D', 'L', 'M', 'M', 'J', 'V', 'S'];
const MCOURT = ['Jan', 'Fév', 'Mar', 'Avr', 'Mai', 'Juin', 'Juil', 'Août', 'Sep', 'Oct', 'Nov', 'Déc'];

const short = (c, kind) => (kind === 'planningSst' ? c : c === '0' ? 'P' : c);

export const planning = (ctx) => view(ctx, 'planning');
export const planningSst = (ctx) => view(ctx, 'planningSst');

async function view(ctx, kind) {
  const { store, st, el, setSp, isCurrent, toast, route } = ctx;
  const CODES = kind === 'planning' ? PLAN_CODES : SST_CODES;
  const ORDER = ['', ...Object.keys(CODES)];
  const namesKey = kind === 'planning' ? 'employees' : 'ssts';
  const ro = readOnly(store.role, route);

  if (!st.site) { el.innerHTML = '<div class="card empty"><b>Aucun site attribué</b>Demande à un administrateur de t\'ajouter un site.</div>'; return; }
  el.innerHTML = '<div class="card"><div class="sk"></div><div class="sk"></div><div class="sk"></div></div>';
  setSp('load');
  await store.load(kind);
  setSp('ok');
  if (!isCurrent()) return;

  const site = st.site;
  const pk = kind + '|' + site;
  const P = pending[pk] || (pending[pk] = { add: [], cells: new Map() });
  const w = store.canWrite(site);

  function data() {
    const d = st[kind][site] || { [namesKey]: [], cells: {} };
    const names = (d[namesKey] || []).slice();
    P.add.forEach((n) => { if (!names.includes(n)) names.push(n); });
    return { names, codeOf: (name, key) => {
      const p = P.cells.get(name + '|' + key);
      if (p) return p.code;
      const i = (d[namesKey] || []).indexOf(name);
      return i === -1 ? '' : (d.cells || {})[i + '_' + key] || '';
    } };
  }

  function cols() {
    const now = new Date();
    if (kind === 'planning') {
      const n = new Date(cursor.y, cursor.m + 1, 0).getDate();
      return Array.from({ length: n }, (_, i) => {
        const dt = new Date(cursor.y, cursor.m, i + 1);
        return { key: planDayKey(cursor.y, cursor.m, i + 1), top: DOW[dt.getDay()], bot: i + 1, we: [0, 6].includes(dt.getDay()), today: dt.toDateString() === now.toDateString() };
      });
    }
    const cur = sstWeekKey(now);
    return weeksOfYear(cursor.sy).map((wk) => ({ key: `${cursor.sy}_S${wk.num}`, top: wk.start.getDate() <= 7 ? MCOURT[wk.start.getMonth()] : '', bot: 'S' + wk.num, we: false, today: `${cursor.sy}_S${wk.num}` === cur }));
  }

  function draw() {
    const { names, codeOf } = data();
    const C = cols();
    const title = kind === 'planning' ? `${moisNom(cursor.m)} ${cursor.y}` : String(cursor.sy);
    const n = P.cells.size + P.add.length;
    el.innerHTML = `
    <div class="filters"><div class="seg"><button id="prv" aria-label="Précédent">${ic('left')}</button><button class="on" id="now" title="Revenir à aujourd'hui">${title}</button><button id="nxt" aria-label="Suivant">${ic('right')}</button></div>
     <span class="sp"></span><div class="legend">${Object.entries(CODES).map(([c, [l, bg]]) => `<span><i style="background:${bg}"></i>${esc(kind === 'planning' ? c + ' · ' + l : c + ' · ' + l)}</span>`).join('')}</div></div>
    ${ro ? `<div class="note">${ic('eye')}Lecture seule.</div>` : `<p class="muted" style="margin:0 0 10px;font-size:12px">Clic sur une case = code suivant. Les changements s'enregistrent avec le bouton en bas.</p>`}
    <div class="card pg" style="padding:0"><table><thead><tr><th class="nm">${kind === 'planning' ? 'Équipe' : 'Sous-traitant'}</th>${C.map((c) => `<th class="${c.we ? 'we' : ''} ${c.today ? 'today' : ''}">${c.top}<br>${c.bot}</th>`).join('')}</tr></thead>
    <tbody>${names.map((nm) => `<tr><td class="nm" title="${esc(nm)}">${esc(nm)}</td>${C.map((c) => { const code = codeOf(nm, c.key); const x = CODES[code]; return `<td class="c ${c.we ? 'we' : ''} ${c.today ? 'today' : ''}" data-n="${esc(nm)}" data-k="${c.key}"${ro ? ' style="cursor:default"' : ''}>${x ? `<span style="background:${x[1]};color:${x[2]}" title="${esc(x[0])}">${esc(short(code, kind))}</span>` : '<span></span>'}</td>`; }).join('')}</tr>`).join('')
      || `<tr><td class="nm muted" colspan="${C.length + 1}">Personne dans ce planning. ${ro ? '' : 'Ajoute une ligne ci-dessous.'}</td></tr>`}</tbody></table></div>
    ${ro ? '' : `<div style="display:flex;gap:8px;margin-top:12px;max-width:420px"><input class="search" style="flex:1;width:auto;display:block" id="addN" placeholder="${kind === 'planning' ? 'Nom - Fonction' : 'Prestation - Société'}" aria-label="Nouvelle ligne"><button class="btn" id="addB">${ic('plus')}Ajouter</button></div>`}
    ${n ? `<div class="savebar"><span><b>${n}</b> modification${n > 1 ? 's' : ''} non enregistrée${n > 1 ? 's' : ''}${w.ok ? '' : ` · <span class="muted">${esc(w.why)}</span>`}</span><span class="sp"></span><button class="btn" id="undo">Annuler</button><button class="btn pri" id="save"${w.ok ? '' : ' disabled'}>${ic('check')}Enregistrer</button></div>` : ''}`;

    el.querySelector('#prv').onclick = () => { if (kind === 'planning') { cursor.m--; if (cursor.m < 0) { cursor.m = 11; cursor.y--; } } else cursor.sy--; draw(); };
    el.querySelector('#nxt').onclick = () => { if (kind === 'planning') { cursor.m++; if (cursor.m > 11) { cursor.m = 0; cursor.y++; } } else cursor.sy++; draw(); };
    el.querySelector('#now').onclick = () => { const d = new Date(); cursor.y = d.getFullYear(); cursor.m = d.getMonth(); cursor.sy = d.getFullYear(); draw(); };
    if (!ro) {
      el.querySelectorAll('td.c').forEach((td) => (td.onclick = () => {
        const name = td.dataset.n, key = td.dataset.k;
        const cur = codeOf(name, key);
        const next = ORDER[(ORDER.indexOf(cur) + 1) % ORDER.length];
        P.cells.set(name + '|' + key, { name, key, code: next });
        draw();
      }));
      const add = () => {
        const v = el.querySelector('#addN').value.trim();
        if (!v) return;
        if (data().names.includes(v)) { toast('Cette ligne existe déjà'); return; }
        P.add.push(v);
        draw();
      };
      el.querySelector('#addB').onclick = add;
      el.querySelector('#addN').onkeydown = (e) => { if (e.key === 'Enter') add(); };
    }
    const u = el.querySelector('#undo');
    if (u) u.onclick = () => { P.add = []; P.cells.clear(); draw(); };
    const s = el.querySelector('#save');
    if (s) s.onclick = async () => {
      s.disabled = true; s.textContent = 'Enregistrement…';
      try {
        await store.savePlanning(kind, site, { add: P.add.slice(), cells: [...P.cells.values()] });
        P.add = []; P.cells.clear();
        toast('Planning enregistré');
      } catch (x) { toast('Non enregistré : ' + x.message); }
      draw();
    };
    const t = el.querySelector('th.today');
    if (t) t.scrollIntoView({ block: 'nearest', inline: 'center' });
  }
  draw();
}
