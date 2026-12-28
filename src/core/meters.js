/* Compteurs (lot 4) : même modèle et mêmes calculs que GSite (src/modules/api.js, energy-calc.js),
   pour que les deux outils restent compatibles.
   GS_Meters : Title (id), ClientId (= nom du site), Name, EnergyType, Unit, IsGeneral, IsDecreasing, IsCalculated, LinkedMeters (JSON),
     Fluide (texte, « Chaud » ou « Froid », facultatif : colonne ajoutée par SE3M, ignorée par GSite)
   GS_Readings : Title, MeterId, Period (1er du mois), IndexValue, UserId, ConsoValidee (nombre, conso confirmée à la main) — un index par compteur et par mois
   GS_GeneralConsumptions : Title, MeterId, ClientId, Period, ConsumptionValue
   Enregistrement : index et consos de généraux sont rangés au mois du RELEVÉ (comme GSite).
   Affichage (règle de Joe, 22/12/2026) : une conso est rangée au mois CONSOMMÉ. Relevé du 1/11 − relevé du 1/10 = octobre.
   Dans toutes les fonctions de conso ci-dessous, `period` est donc le mois consommé ; le relevé qui le ferme est le mois suivant. */
export const ENERGY_TYPES = ['ELECTRICITE', 'GAZ', 'CHALEUR/FROID', 'EAU FROIDE', 'EAU INCENDIE', 'ECS', 'FIOUL/GNR'];
/* Couleur par fluide (demande Joe 10/12) : élec jaune, eau froide / ECS bleu */
export const ENERGY_COLOR = { ELECTRICITE: '#E3B505', GAZ: '#E67E22', 'CHALEUR/FROID': '#C0392B', 'EAU FROIDE': '#2E6FE8', ECS: '#4AA3D8', 'EAU INCENDIE': '#B03A2E', 'FIOUL/GNR': '#6B5B4B', CHAUD: '#C0392B', FROID: '#17A2A2' };
export const ENERGY_LABEL = { ELECTRICITE: 'Électricité', GAZ: 'Gaz', 'CHALEUR/FROID': 'Chaud / froid', 'EAU FROIDE': 'Eau froide', 'EAU INCENDIE': 'Eau incendie', ECS: 'ECS', 'FIOUL/GNR': 'Fioul / GNR', CHAUD: 'Chaud', FROID: 'Froid' };
export const DEFAULT_UNIT = { ELECTRICITE: 'kWh', GAZ: 'm³', 'CHALEUR/FROID': 'MWh', 'EAU FROIDE': 'm³', 'EAU INCENDIE': 'm³', ECS: 'm³', 'FIOUL/GNR': 'Litres', CHAUD: 'MWh', FROID: 'MWh' };
/* Chaud et Froid : deux parties de l'énergie CHALEUR/FROID, pour l'affichage seulement (EnergyType reste CHALEUR/FROID dans
   SharePoint). Un compteur non précisé reste dans « Chaud / froid » et n'est dans aucune des deux. */
export const CF = 'CHALEUR/FROID';
export const FLUIDES = { CHAUD: 'Chaud', FROID: 'Froid' };
export const isEnergy = (m, e) => (FLUIDES[e] ? m.energyType === CF && m.fluide === FLUIDES[e] : m.energyType === e);
/* Énergies présentes, Chaud et Froid juste après « Chaud / froid » quand des compteurs sont précisés */
export const energiesOf = (ms) => ENERGY_TYPES.flatMap((e) => (e === CF ? [e, ...Object.keys(FLUIDES)] : [e])).filter((e) => ms.some((m) => isEnergy(m, e)));

const bool = (v) => v === true || v === 1 || /^(true|oui|yes|1)$/i.test(String(v ?? ''));
const boolOpt = (v) => (v === undefined || v === null || v === '' ? null : bool(v));
export function normPeriod(raw) {
  if (!raw) return '';
  const s = String(raw);
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) {
    // Graph renvoie une date UTC : « 2026-10-31T23:00:00Z » = 1er novembre à Paris
    if (/T2[2-3]:00:00Z$/.test(s)) { const d = new Date(new Date(s).getTime() + 3 * 36e5); return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-01`; }
    return s.slice(0, 8) + '01';
  }
  const d = new Date(s);
  return isNaN(d) ? s : `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
}

export function meterFromSP(id, f) {
  let linked = [];
  try { linked = JSON.parse(f.LinkedMeters || '[]'); } catch (e) { linked = []; }
  return {
    spId: id, id: f.Title || '', clientId: f.ClientId || '', name: f.Name || '', energyType: f.EnergyType || 'ELECTRICITE',
    unit: f.Unit || 'kWh', isGeneral: bool(f.IsGeneral), isDecreasing: bool(f.IsDecreasing), isCalculated: boolOpt(f.IsCalculated),
    linkedMeters: Array.isArray(linked) ? linked : [],
    fluide: Object.values(FLUIDES).includes(f.Fluide) ? f.Fluide : '',
  };
}
export function meterToSP(m) {
  const f = { Title: m.id, ClientId: m.clientId || '', Name: m.name || '', EnergyType: m.energyType || 'ELECTRICITE', Unit: m.unit || 'kWh', IsGeneral: !!m.isGeneral, IsDecreasing: !!m.isDecreasing, IsCalculated: !!m.isGeneral && m.isCalculated !== false };
  if (m.linkedMeters && m.linkedMeters.length) f.LinkedMeters = JSON.stringify(m.linkedMeters);
  if (m.fluide && f.EnergyType === CF) f.Fluide = m.fluide; // rien sinon : la colonne peut ne pas exister
  return f;
}
export const readingFromSP = (id, f) => ({ spId: id, id: f.Title || '', meterId: f.MeterId || '', period: normPeriod(f.Period), indexValue: Number(f.IndexValue), userId: f.UserId || '', consoOk: f.ConsoValidee == null || f.ConsoValidee === '' ? null : Number(f.ConsoValidee) });
export const readingId = (meterId, period) => 'reading_' + String(meterId).replace(/[^a-zA-Z0-9_]/g, '_') + '_' + normPeriod(period).replace(/-/g, '');
export const readingToSP = (r) => ({ Title: r.id || readingId(r.meterId, r.period), MeterId: r.meterId, Period: normPeriod(r.period), IndexValue: Number(r.indexValue), UserId: r.userId || '' });
export const gcFromSP = (id, f) => ({ spId: id, id: f.Title || '', meterId: f.MeterId || '', clientId: f.ClientId || '', period: normPeriod(f.Period), consumptionValue: Number(f.ConsumptionValue) });
export const gcId = (meterId, period) => 'gc_' + String(meterId).replace(/[^a-zA-Z0-9._-]/g, '_') + '_' + normPeriod(period).replace(/-/g, '');

/* ---------- périodes ---------- */
export const periodOf = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
export function addMonths(period, n) {
  const [y, m] = period.split('-').map(Number);
  const d = new Date(y, m - 1 + n, 1);
  return periodOf(d);
}
export const prevPeriod = (p) => addMonths(p, -1);
export const nextPeriod = (p) => addMonths(p, 1);
export const lastPeriods = (end, n) => Array.from({ length: n }, (_, i) => addMonths(end, i - n + 1));

/* ---------- index de calcul ---------- */
export function energyIndex({ meters, readings, generalConsumptions: gc }) {
  const generalConsumptions = gc || [];
  const R = new Map(), G = new Map(), byId = new Map(meters.map((m) => [m.id, m]));
  readings.forEach((r) => R.set(r.meterId + '|' + r.period, r));
  generalConsumptions.forEach((g) => G.set(g.meterId + '|' + g.period, g));
  // compteurs avec une conso propre (index ou conso saisie) ; inconnu si les consos générales n'ont pas été données (ronde)
  const own = gc ? new Set([...readings, ...gc].map((r) => r.meterId)) : null;
  return { meters, readings, R, G, byId, own };
}
export const indexOf = (X, meterId, period) => { const r = X.R.get(meterId + '|' + period); return r && !isNaN(r.indexValue) ? r.indexValue : null; };
export function calcConso(curr, prev, decreasing) {
  if (curr == null || prev == null || isNaN(curr) || isNaN(prev)) return null;
  return Math.round((decreasing ? prev - curr : curr - prev) * 100) / 100;
}
/* Conso d'un mois = index relevé au début du mois suivant − index relevé au début du mois (inverse si décroissant) */
export const meterConso = (X, m, period) => calcConso(indexOf(X, m.id, nextPeriod(period)), indexOf(X, m.id, period), m.isDecreasing);
export const linkedOf = (m) => (m && m.isGeneral ? [...new Set((m.linkedMeters || []).filter(Boolean))] : []);
/* Généraux auxquels un compteur est rattaché, et tous les compteurs au-dessus de lui (à ne pas proposer : boucle) */
export const parentsOf = (meters, id) => meters.filter((m) => m.id !== id && linkedOf(m).includes(id));
export function ancestorsOf(meters, id) {
  const up = new Set(), todo = [id];
  while (todo.length) parentsOf(meters, todo.pop()).forEach((p) => { if (!up.has(p.id)) { up.add(p.id); todo.push(p.id); } });
  return up;
}
export function isCalculated(m) {
  if (!m || !m.isGeneral) return false;
  if (m.isCalculated === true) return true;
  if (m.isCalculated === false) return false;
  return linkedOf(m).length > 0;
}
/* Calculé ici : coché « calculé », ou général avec des sous-compteurs mais sans aucun relevé (même règle que le synoptique) */
const calcIn = (X, m) => isCalculated(m) || !!(X.own && linkedOf(m).length && !X.own.has(m.id));
/* Premier mois de conso d'un compteur (pour un général calculé : celui de son plus ancien sous-compteur) ; null si jamais relevé */
export function firstMonth(X, m, seen = []) {
  if (!X.starts) {
    X.starts = new Map();
    const note = (id, p) => { if (p && (!X.starts.has(id) || p < X.starts.get(id))) X.starts.set(id, p); };
    X.readings.forEach((r) => { if (!isNaN(r.indexValue)) note(r.meterId, r.period); });
    X.G.forEach((g) => note(g.meterId, prevPeriod(g.period)));
  }
  if (!calcIn(X, m)) return X.starts.get(m.id) || null;
  if (seen.includes(m.id)) return null;
  return linkedOf(m).map((id) => X.byId.get(id)).filter(Boolean).map((s) => firstMonth(X, s, [...seen, m.id])).filter(Boolean).sort()[0] || null;
}
/* Rapports (X.ajouts) : un sous-compteur posé plus tard ne vide pas le mois, la somme porte sur ceux qui existaient */
const pasEncorePose = (X, s, period) => { const d = X.ajouts ? firstMonth(X, s) : null; return !!d && period < d; };
/* vrai si la conso de ce mois est une somme sans certains sous-compteurs, posés depuis */
export const avantAjout = (X, m, period, seen = []) => calcIn(X, m) && !seen.includes(m.id) && linkedOf(m).map((id) => X.byId.get(id)).filter(Boolean).some((s) => pasEncorePose(X, s, period) || avantAjout(X, s, period, [...seen, m.id]));
/* Un sous-compteur lui-même « calculé » n'a pas d'index : sa conso est la somme de ses propres sous-compteurs.
   `seen` arrête une boucle (deux généraux qui se contiennent) : le mois reste vide. */
export function sumLinked(X, m, period, seen = []) {
  // Mois incomplet (un sous-compteur sans conso) = null : une somme partielle serait trompeuse
  const up = [...seen, m.id];
  let t = 0, n = 0, miss = false;
  linkedOf(m).forEach((id) => { const s = X.byId.get(id); if (!s) return; const c = !calcIn(X, s) ? meterConso(X, s, period) : up.includes(id) ? null : sumLinked(X, s, period, up); if (c == null) { if (!pasEncorePose(X, s, period)) miss = true; } else { t += c; n++; } });
  return n && !miss ? Math.round(t * 100) / 100 : null;
}
/* Conso « affichée » d'un compteur : conso générale stockée > calculée (Σ liés) > index */
export function chartConso(X, m, period) {
  if (m.isGeneral) { const g = X.G.get(m.id + '|' + nextPeriod(period)); if (g && !isNaN(g.consumptionValue)) return Math.round(g.consumptionValue * 100) / 100; }
  if (calcIn(X, m)) return sumLinked(X, m, period);
  return meterConso(X, m, period);
}
/* Part non sous-comptée d'un général relevé : général − Σ liés */
export function coverage(X, m, period) {
  const g = chartConso(X, m, period);
  const s = linkedOf(m).length ? sumLinked(X, m, period) : null;
  if (g == null || s == null || g <= 0 || calcIn(X, m)) return { general: g, sub: s, unknown: null, pct: null };
  return { general: g, sub: s, unknown: Math.round((g - s) * 100) / 100, pct: Math.round((100 * s) / g * 10) / 10 };
}
/* Compteurs d'un fluide sans autre compteur du même fluide au-dessus d'eux */
export function fluideHeads(meters, list) {
  const ids = new Set(list.map((m) => m.id));
  return list.filter((m) => ![...ancestorsOf(meters, m.id)].some((id) => id !== m.id && ids.has(id)));
}
/* Compteurs de tête : généraux + compteurs rattachés à aucun général (les autres bâtiments comptent aussi) */
function headMeters(X, site, energy) {
  const list = X.meters.filter((m) => m.clientId === site && isEnergy(m, energy));
  // Chaud ou Froid : tête = aucun compteur du même fluide au-dessus, même à travers un général non précisé
  if (FLUIDES[energy]) return fluideHeads(X.meters, list);
  const linked = new Set(list.filter((m) => m.isGeneral).flatMap(linkedOf));
  return list.filter((m) => !linked.has(m.id));
}
/* Compteurs de tête sans conso ce mois-là alors qu'ils en avaient une dans les 12 mois d'avant : le total du mois est
   partiel. Un compteur posé plus tard n'est pas « manquant ». */
export function missingMeters(X, site, energy, period, skip = null) {
  const has = (m, p) => !(skip && skip.has(m.id + '|' + p)) && chartConso(X, m, p) != null;
  const before = lastPeriods(prevPeriod(period), 12);
  return headMeters(X, site, energy).filter((m) => !has(m, period) && before.some((p) => has(m, p)));
}
/* Total d'une énergie pour un site : les généraux s'il y en a, sinon les compteurs non rattachés */
export function energyTotal(X, site, energy, period, skip = null) {
  const src = headMeters(X, site, energy);
  let t = 0, any = false;
  src.forEach((m) => { if (skip && skip.has(m.id + '|' + period)) return; const c = chartConso(X, m, period); if (c != null) { t += c; any = true; } });
  return any ? Math.round(t * 100) / 100 : null;
}

/* Consos aberrantes d'une liste de compteurs sur des mois donnés : négative (index qui recule) ou
   > `factor` × médiane des consos positives du compteur (saut d'index, ligne décalée). Clé 'id|période'. */
export function anomalies(X, list, periods, factor = 5) {
  const out = new Map();
  list.forEach((m) => {
    const vals = periods.map((p) => ({ p, c: chartConso(X, m, p) })).filter((v) => v.c != null);
    const pos = vals.map((v) => v.c).filter((c) => c > 0).sort((a, b) => a - b);
    const med = pos.length >= 3 ? pos[Math.floor(pos.length / 2)] : null;
    vals.forEach(({ p, c }) => {
      if (c < 0) out.set(m.id + '|' + p, { m, p, c, kind: 'neg' });
      else if (med && c > factor * med) out.set(m.id + '|' + p, { m, p, c, kind: 'spike', med });
    });
  });
  return out;
}

/* Relevé qui ferme le mois consommé (celui du mois suivant) : c'est lui qui porte la confirmation (colonne ConsoValidee).
   Un général calculé n'a pas de conso propre à confirmer : null. */
export const closingReading = (X, m, period) => (isCalculated(m) ? null : X.R.get(m.id + '|' + nextPeriod(period)) || null);
/* Sépare les anomalies à écarter de celles confirmées à la main. La confirmation garde la conso validée :
   si un index change et que la conso n'est plus la même, elle ne vaut plus et l'alerte revient. */
export function splitConfirmed(X, AN) {
  const bad = new Map(), ok = new Map();
  AN.forEach((a, k) => { const r = closingReading(X, a.m, a.p); (r && r.consoOk != null && r.consoOk === a.c ? ok : bad).set(k, a); });
  return { bad, ok };
}

/* ---------- contrôles de saisie (`period` = mois du relevé) ---------- */
export const DRIFT_FACTOR = 2;
export function checkIndex(X, m, period, value, factor = DRIFT_FACTOR) {
  if (value == null || value === '' || isNaN(value)) return null;
  const prev = indexOf(X, m.id, prevPeriod(period));
  if (prev == null) return { state: 'first', conso: null };
  const conso = calcConso(Number(value), prev, m.isDecreasing);
  if (conso < 0) return { state: 'incoherent', conso, prev };
  const hist = lastPeriods(addMonths(period, -2), 12).map((p) => meterConso(X, m, p)).filter((c) => c != null && c >= 0);
  if (hist.length >= 3) {
    const avg = hist.reduce((a, b) => a + b, 0) / hist.length;
    if (avg > 0 && conso > factor * avg) return { state: 'drift', conso, prev, avg: Math.round(avg * 100) / 100 };
  }
  return { state: 'ok', conso, prev };
}

/* Bâtiment d'un compteur = début du nom avant « – » (ex. « ALEGESSEC – Résidence du Parc – Compteur Eau ») */
export const batOf = (m) => { const n = String((m && m.name) || ''); return n.includes(' – ') ? n.split(' – ')[0].trim() : ''; };
export const batsOf = (meters) => [...new Set(meters.map(batOf).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'fr'));
export const NO_BAT = '__none__';
export const inBat = (m, bat) => !bat || bat === 'all' || (bat === NO_BAT ? !batOf(m) : batOf(m) === bat);

