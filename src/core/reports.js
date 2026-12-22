/* Lot 5 : propositions de rapports par site et par bâtiment (demande Joe 10/12).
   ESSEC = RM ESSEC + RM ALEGESSEC + RE ESSEC + RE ALEGESSEC. RM filtré par le préfixe de Localisation,
   RE par le bâtiment des compteurs (début du nom avant « – »). Les rapports sont les configs de GS_StudioConfigs. */
import { batsOf } from './meters.js';

export const REPORT_TYPES = [
  { k: 'RM', label: 'Rapport mensuel', re: /mensuel|\bRM\b/i },
  { k: 'RE', label: 'Rapport énergétique', re: /[ée]nerg[ée]tique|\bRE\b/i },
];
const GENERIC = new Set(['campus', 'residence', 'résidence', 'site', 'tour', 'immeuble', 'batiment', 'bâtiment', 'les', 'des', 'du', 'de', 'la', 'le']);
export const hn = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
export const shortSite = (site) => String(site || '').replace(/\s*-\s*\d{3,6}\s*$/, '').trim();
export const siteTokens = (site) => hn(shortSite(site)).split(' ').filter((w) => w.length >= 3 && !GENERIC.has(w));

/* Bâtiments du site : compteurs (« BAT – … ») + préfixes de Localisation des événements (« BAT – … », ≥ 3 lignes) */
export function buildingsOf(site, meters = [], entries = []) {
  const out = new Map();
  batsOf(meters.filter((m) => m.clientId === site)).forEach((b) => out.set(hn(b), b));
  const cnt = new Map();
  entries.filter((e) => e.client === site).forEach((e) => {
    const m = /^(.+?)\s+[–-]\s+/.exec(String(e.localisation || '').trim());
    if (m && m[1].length <= 30) cnt.set(m[1], (cnt.get(m[1]) || 0) + 1);
  });
  cnt.forEach((n, b) => { if (n >= 3 && !out.has(hn(b))) out.set(hn(b), b); });
  return [...out.values()].sort((a, b) => a.localeCompare(b));
}

/* Propositions : [{ type, label, bat, name, exists, cfg, from }] */
export function proposeReports(site, configs = [], buildings = []) {
  const toks = siteTokens(site);
  const batH = buildings.map(hn);
  const mine = configs.filter((c) => { const h = hn(c); return toks.some((t) => h.split(' ').includes(t)) || batH.some((b) => h.includes(b)); });
  const out = [];
  const anySite = mine.find((c) => c.includes(' – ') && !batH.some((b) => hn(c).includes(b)) && REPORT_TYPES.some((T) => T.re.test(c)));
  const baseLabel = anySite ? anySite.split(' – ')[0].trim() : shortSite(site);
  REPORT_TYPES.forEach((T) => {
    const ofType = mine.filter((c) => T.re.test(c));
    const siteCfg = ofType.find((c) => !batH.some((b) => hn(c).includes(b)));
    const siteLabel = siteCfg && siteCfg.includes(' – ') ? siteCfg.split(' – ')[0].trim() : baseLabel;
    out.push({ type: T.k, typeLabel: T.label, bat: null, label: siteLabel, name: siteCfg || `${siteLabel} – ${T.label}`, exists: !!siteCfg, from: siteCfg || null });
    buildings.forEach((b) => {
      const c = ofType.find((x) => hn(x).includes(hn(b)));
      out.push({ type: T.k, typeLabel: T.label, bat: b, label: b, name: c || `${b} – ${T.label}`, exists: !!c, from: c || siteCfg || null });
    });
  });
  const used = new Set(out.filter((p) => p.exists).map((p) => p.name));
  const others = mine.filter((c) => !used.has(c));
  return { list: out, others };
}

/* Nouveau rapport : « base », sinon « base (2) », « base (3) »… (jamais un nom déjà pris) */
export function freeName(base, taken = []) {
  const t = new Set(taken.map(hn));
  if (!t.has(hn(base))) return base;
  for (let i = 2; ; i++) { const n = `${base} (${i})`; if (!t.has(hn(n))) return n; }
}
/* Renommage : message d'erreur (vide si le nom convient). « § » sert aux morceaux d'un gros rapport, « | » aux commentaires. */
export function nameError(name, old, taken = []) {
  const n = String(name || '').trim();
  if (!n) return 'Le nom est vide.';
  if (/[§|]/.test(n)) return 'Les caractères « § » et « | » sont réservés.';
  if (n.length > 200) return 'Nom trop long (200 caractères au plus).';
  if (hn(n) !== hn(old) && taken.some((t) => hn(t) === hn(n))) return 'Un rapport porte déjà ce nom.';
  return '';
}
/* Lignes de GS_StudioConfigs à renommer : le rapport et ses morceaux « nom§2 », « nom§3 »… */
export function renamePlan(rows, oldName, newName) {
  return rows.filter((c) => c.t === oldName || c.t.startsWith(oldName + '§')).map((c) => ({ id: c.id, from: c.t, to: newName + c.t.slice(oldName.length) }));
}
