/* Bloc « Consommations » de l'éditeur de rapport : les compteurs cochés sur 12 mois, comparés à N-1 (lecture seule).
   Un graphique ou deux lignes par compteur, jamais de somme entre compteurs (un général compterait deux fois ses
   sous-compteurs). Couleurs en dur : le fichier exporté n'a pas les variables CSS. */
import { CF, FLUIDES, isEnergy, energiesOf, fluideHeads, ENERGY_TYPES, ENERGY_COLOR, ENERGY_LABEL, energyIndex, chartConso, avantAjout, linkedOf, lastPeriods, addMonths, prevPeriod, periodOf, anomalies, splitConfirmed, ancestorsOf, batOf } from './meters.js';
import { withLinks } from './synoptic.js';

const MOIS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const nf = (v) => v.toLocaleString('fr-FR', { maximumFractionDigits: 2 });
const lbl = (p) => `${MOIS[Number(p.slice(5, 7)) - 1]} ${p.slice(0, 4)}`;
const msg = (t) => `<div class="hint">${t}</div>`;

export function consoChoices(data, site, energy) {
  const ms = (data.meters || []).filter((m) => m.clientId === site);
  const energies = energiesOf(ms);
  const en = energy || energies[0];
  const meters = ms.filter((m) => isEnergy(m, en)).map((m) => ({ id: m.id, name: m.name }))
    .sort((a, b) => a.name.localeCompare(b.name, 'fr'));
  return { energies, meters };
}

/* total des mois lus ; partiel si l'un des 12 manque, null si aucun */
function total(values) {
  const got = values.filter((v) => v != null);
  return { v: got.length ? Math.round(got.reduce((a, b) => a + b, 0) * 100) / 100 : null, partial: got.length < values.length };
}
const totalText = (t) => (t.v == null ? '—' : nf(t.v) + (t.partial ? ' *' : ''));
const gap = (n, p) => {
  if (n.partial || p.partial || !p.v) return '—';
  const e = Math.round(((n.v - p.v) / p.v) * 1000) / 10;
  return `${e > 0 ? '+' : ''}${nf(e)} %`;
};

function table(rows, periods) {
  const td = (v, s = '') => `<td style="text-align:right${s}">${v}</td>`;
  const body = rows.map((r) => {
    const n = total(r.cur), p = total(r.prev), cell = (v) => td(v == null ? '—' : nf(v));
    return `<tr><td rowspan="2">${esc(r.m.name)} (${esc(r.m.unit)})</td><td>N</td>${r.cur.map(cell).join('')}${td(totalText(n), ';font-weight:700')}<td rowspan="2" style="text-align:right">${gap(n, p)}</td></tr>`
      + `<tr style="color:#6B7280"><td>N-1</td>${r.prev.map(cell).join('')}${td(totalText(p))}</tr>`;
  }).join('');
  const partial = rows.some((r) => [total(r.cur), total(r.prev)].some((t) => t.partial && t.v != null));
  return `<div class="tw"><table class="tb"><thead><tr><th>Compteur</th><th></th>${periods.map((p) => `<th>${lbl(p)}</th>`).join('')}<th>Total</th><th>Écart</th></tr></thead><tbody>${body}</tbody></table></div>`
    + (partial ? '<div class="tcount">* total partiel : au moins un mois sans relevé</div>' : '');
}

function curves(rows, periods, color) {
  const W = 600, H = 210, L = 8, TOP = 44, PH = 140, step = (W - 2 * L - 30) / 11;
  const cols = rows.length > 1 ? 2 : 1;
  const x = (i) => L + 15 + i * step;
  const cards = rows.map((r, k) => {
    const all = [...r.cur, ...r.prev].filter((v) => v != null);
    const lo = Math.min(0, ...all), hi = Math.max(0, ...all), span = hi - lo || 1;
    const y = (v) => Math.round((TOP + PH - ((v - lo) / span) * PH) * 10) / 10;
    // un mois sans relevé coupe la courbe
    const path = (vals) => vals.map((v, i) => (v == null ? '' : `${i && vals[i - 1] != null ? 'L' : 'M'}${x(i)},${y(v)}`)).join('');
    const dots = r.cur.map((v, i) => (v == null ? '' : `<circle cx="${x(i)}" cy="${y(v)}" r="3" fill="${color}"/><text x="${x(i)}" y="${y(v) - 7}" font-size="10" text-anchor="middle" fill="#111827">${esc(nf(v))}</text>`)).join('');
    const axis = periods.map((p, i) => `<text x="${x(i)}" y="${TOP + PH + 16}" font-size="10" text-anchor="middle" fill="#6B7280">${MOIS[Number(p.slice(5, 7)) - 1]}</text>`).join('');
    const none = all.length ? '' : `<text x="${W / 2}" y="${TOP + PH / 2}" font-size="12" text-anchor="middle" fill="#6B7280">Aucun relevé sur la période</text>`;
    return `<g transform="translate(${(k % cols) * (W + 16)},${24 + Math.floor(k / cols) * (H + 12)})"><rect width="${W}" height="${H}" rx="9" fill="#FFFFFF" stroke="#D5DAE3"/><text x="${L + 8}" y="20" font-size="13" font-weight="700" fill="#111827">${esc(r.m.name)} (${esc(r.m.unit)})</text>`
      + `<path d="${path(r.prev)}" fill="none" stroke="#9CA3AF" stroke-width="2" stroke-dasharray="5 4"/><path d="${path(r.cur)}" fill="none" stroke="${color}" stroke-width="2.5"/>${dots}${axis}${none}</g>`;
  }).join('');
  const lines = Math.ceil(rows.length / cols);
  const width = cols * (W + 16) - 16, height = 24 + lines * (H + 12) - 12;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" preserveAspectRatio="xMidYMid meet" width="100%" height="100%" font-family="inherit"><text x="1" y="15" font-size="12" fill="#4B5563">${lbl(periods[0])} → ${lbl(periods[11])} · trait plein : N · pointillés : N-1</text>${cards}</svg>`;
}

export function consoHtml(data, { site, energy, meters, view, period }) {
  const all = (data.meters || []).filter((m) => m.clientId === site);
  const en = energy || ENERGY_TYPES.find((e) => all.some((m) => m.energyType === e));
  const readings = data.readings || [];
  const own = new Set(readings.map((r) => r.meterId));
  const links = new Map(all.map((m) => [m.id, linkedOf(m)]).filter(([, k]) => k.length));
  const list = withLinks(all.filter((m) => m.energyType === (FLUIDES[en] ? CF : en)), links, (id) => own.has(id));
  const picked = new Set(meters || []);
  const chosen = list.filter((m) => picked.has(m.id)).sort((a, b) => a.name.localeCompare(b.name, 'fr'));
  if (!chosen.length) return msg('Coche les compteurs à afficher dans les réglages du bloc.');
  const X = Object.assign(energyIndex({ meters: list, readings, generalConsumptions: data.generalConsumptions || [] }), { ajouts: true });
  const periods = lastPeriods(period, 12);
  const rows = chosen.map((m) => ({ m, cur: periods.map((p) => chartConso(X, m, p)), prev: periods.map((p) => chartConso(X, m, addMonths(p, -12))) }));
  return view === 'table' ? table(rows, periods) : curves(rows, periods, ENERGY_COLOR[en] || '#2E6FE8');
}

/* Source « Consommations » de l'éditeur : une ligne par compteur et par mois consommé. « Dans le total » = compteur de tête
   (rattaché à aucun général), même règle que l'écran Consommations : jamais un général avec ses sous-compteurs.
   Les consos incohérentes non confirmées sont signalées (Alerte) ; l'éditeur ne les compte pas. */
export function consoRows(data, site, now = new Date()) {
  const ms = (data.meters || []).filter((m) => m.clientId === site), ids = new Set(ms.map((m) => m.id));
  const readings = (data.readings || []).filter((r) => ids.has(r.meterId)), gc = (data.generalConsumptions || []).filter((g) => ids.has(g.meterId));
  const seen = [...readings, ...gc].map((r) => r.period).filter(Boolean).sort();
  if (!seen.length) return [];
  const X = energyIndex({ meters: ms, readings, generalConsumptions: gc });
  const { bad } = splitConfirmed(X, anomalies(X, ms, lastPeriods(periodOf(now), 36)));
  X.ajouts = true; // après la recherche d'incohérences : une somme sans les compteurs ajoutés depuis fausserait la médiane
  const linked = new Set(ms.flatMap(linkedOf));
  // filtre bâtiment : tête du bâtiment = aucun général du même bâtiment au-dessus (le général du site, lui, est ailleurs)
  const headOfBat = new Map(ms.map((m) => { const up = ancestorsOf(ms, m.id); return [m.id, !ms.some((g) => up.has(g.id) && batOf(g) === batOf(m))]; }));
  const above = new Map(ms.map((m) => [m.id, [...ancestorsOf(ms, m.id)].join('|')])); // généraux au-dessus, pour ne pas compter deux fois
  // têtes de Chaud et de Froid, pour le site et par bâtiment
  const flSite = new Set(), flBat = new Set();
  Object.keys(FLUIDES).forEach((e) => { const l = ms.filter((m) => isEnergy(m, e)); fluideHeads(ms, l).forEach((m) => flSite.add(m.id)); new Set(l.map(batOf)).forEach((b) => fluideHeads(ms, l.filter((m) => batOf(m) === b)).forEach((m) => flBat.add(m.id))); });
  const periods = []; for (let q = prevPeriod(seen[0]); q <= seen[seen.length - 1]; q = addMonths(q, 1)) periods.push(q);
  return ENERGY_TYPES.flatMap((e) => ms.filter((m) => m.energyType === e).sort((a, b) => a.name.localeCompare(b.name, 'fr')).flatMap((m) => periods.map((q) => ({
    id: m.id, mois: q, compteur: m.name, energie: ENERGY_LABEL[e] || e, unite: m.unit, type: m.isGeneral ? 'Général' : linked.has(m.id) ? 'Sous-compteur' : 'Compteur',
    total: linked.has(m.id) ? 'Non' : 'Oui', conso: chartConso(X, m, q), alerte: bad.has(m.id + '|' + q) ? 'Incohérente' : '', ...(avantAjout(X, m, q) ? { ajout: 'Oui' } : {}), ...(above.get(m.id) ? { sur: above.get(m.id) } : {}),
    batiment: batOf(m) || 'Sans bâtiment', totalBat: headOfBat.get(m.id) ? 'Oui' : 'Non',
    ...(m.energyType === CF && m.fluide ? { fluide: m.fluide, totalFluide: flSite.has(m.id) ? 'Oui' : 'Non', totalFluideBat: flBat.has(m.id) ? 'Oui' : 'Non' } : {}),
  })).filter((r) => r.conso != null)));
}
