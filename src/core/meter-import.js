/* Import d'un historique de compteurs (lot 4b) : tableaux « une ligne par compteur, une colonne par mois ».
   Formats vus : ERIA (2 lignes de dates « Nom compteur » / « Date du relevé », lignes de section Electricité / Eau / Energie)
   et ALEGESSEC (colonne Energie « Eau (m3) », colonne registre HPH/HCH/HPE/HCE, lignes « Résidence … » = bâtiment).
   Convention GSite (vérifiée sur GS_Readings ERIA) : un index est rangé au mois de la « Date du relevé ».
   Rien n'est écrit ici : on prépare un plan (compteurs à créer, relevés à créer, identiques, différents, incohérents). */
import { DEFAULT_UNIT, readingId } from './meters.js';

export const hn = (s) => String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const pad = (n) => String(n).padStart(2, '0');
const isD = (v) => v && typeof v === 'object' && (v.__d != null || v instanceof Date);
const REG = new Set(['hph', 'hch', 'hpe', 'hce', 'hp', 'hc', 'p', 'pointe', 'base', 'jour', 'nuit', 'hpb', 'hcb', 'hph hiver', 'hch hiver']);

/* Feuille SheetJS -> tableau de lignes ; cellule date -> { __d: 'AAAA-MM-JJ' } */
export function sheetAoa(X, ws) {
  if (!ws || !ws['!ref']) return [];
  const R = X.utils.decode_range(ws['!ref']);
  const out = [];
  for (let r = R.s.r; r <= R.e.r; r++) {
    const row = [];
    for (let c = R.s.c; c <= R.e.c; c++) {
      const x = ws[X.utils.encode_cell({ r, c })];
      if (!x || x.v == null || x.v === '') { row.push(null); continue; }
      const z = String(x.z || '').replace(/"[^"]*"/g, '');
      const looksDate = /[yd]/i.test(z) || (!z && x.t === 'n' && x.v > 20000 && x.v < 80000 && typeof x.w === 'string' && /^\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}$|^[a-zéû]{3,9}[ .-]\d{2,4}$|^\d{4}-\d{2}-\d{2}/i.test(x.w.trim()));
      if (x.t === 'n' && looksDate) { const d = X.SSF.parse_date_code(x.v); row.push({ __d: `${d.y}-${pad(d.m)}-${pad(d.d)}` }); }
      else if (x.t === 'd' && x.v instanceof Date) row.push({ __d: `${x.v.getFullYear()}-${pad(x.v.getMonth() + 1)}-${pad(x.v.getDate())}` });
      else row.push(x.v);
    }
    out.push(row);
  }
  return out;
}

/* Date -> mois du relevé. Un relevé fait après le 24 compte pour le mois suivant (ex. 28/02 -> mars). */
export function dateIso(v) {
  if (v && v.__d != null) return String(v.__d).slice(0, 10);
  if (v instanceof Date) return `${v.getFullYear()}-${pad(v.getMonth() + 1)}-${pad(v.getDate())}`;
  const s = String(v == null ? '' : v).trim();
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})/); if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/); if (m) return `${m[3]}-${pad(m[2])}-${pad(m[1])}`;
  return null;
}
export function periodOfDate(iso) {
  let [y, m, d] = iso.split('-').map(Number);
  if (d > 24) { m += 1; if (m > 12) { m = 1; y += 1; } }
  return `${y}-${pad(m)}-01`;
}

export function num(v) {
  if (typeof v === 'number') return isFinite(v) ? v : null;
  if (v == null || isD(v)) return null;
  const s = String(v).replace(/[\s  ]/g, '').replace(',', '.');
  return /^-?\d+(\.\d+)?$/.test(s) ? Number(s) : null;
}

/* Chaud ou Froid proposé d'après le nom d'un compteur CHALEUR/FROID ; '' si rien ou si les deux y sont */
export function guessFluide(name) {
  const n = hn(name);
  const c = /\bchaud|\bchauffa(ge|nt)|\bcpcu\b|\bcalories?\b|\bradiateur/.test(n), f = /\bfroid|\bglacee?\b|\bclim\b|\bclimatisation|\bfrigo|\brafraichissement/.test(n);
  return c === f ? '' : c ? 'Chaud' : 'Froid';
}
/* Énergie et unité devinées (le nom prime sur la colonne Energie, qui prime sur la section) */
export function energyOf(name, col, section) {
  const n = hn(name), c = hn(col);
  if (/\becs\b|eau chaude/.test(n)) return 'ECS';
  if (/incendie|\bria\b|sprinkler|\bspk\b/.test(n) && !/sanitaire/.test(n)) return 'EAU INCENDIE';
  if (/fioul|fuel|\bgnr\b|cuve/.test(n)) return 'FIOUL/GNR';
  if (/\bgaz\b/.test(n)) return 'GAZ';
  const t = c || '';
  if (/electri/.test(t)) return 'ELECTRICITE';
  if (/\bgaz\b/.test(t)) return 'GAZ';
  if (/\beau\b/.test(t)) return 'EAU FROIDE';
  if (/energie|chaud|froid|chauffage|calori/.test(t)) return 'CHALEUR/FROID';
  if (/chaud|froid|chauffage|cpcu|calori|frigori/.test(n)) return 'CHALEUR/FROID';
  if (/\beau\b|\bef\b/.test(n)) return 'EAU FROIDE';
  if (/electri|tgbt|\btv\b|\btj\b|kwh/.test(n)) return 'ELECTRICITE';
  return section || 'ELECTRICITE';
}
export function unitOf(name, col, energy) {
  const t = ` ${String(col || '')} ${String(name || '')} `.toLowerCase();
  if (/kvarh/.test(t)) return 'kVArh';
  if (/mwh/.test(t)) return 'MWh';
  if (/kwh/.test(t)) return 'kWh';
  if (/m3|m³/.test(t)) return 'm³';
  if (/\(en h\)|horaire|\(h\)/.test(t)) return 'h';
  if (/litre|\(l\)|\d\s*l\b/.test(t) && energy === 'FIOUL/GNR') return 'Litres';
  return DEFAULT_UNIT[energy] || 'kWh';
}
const sectionEnergy = (name) => {
  const n = hn(name);
  if (/^electri/.test(n)) return 'ELECTRICITE';
  if (/^eau/.test(n)) return 'EAU FROIDE';
  if (/^gaz/.test(n)) return 'GAZ';
  if (/^(energie|chaud|froid|chauffage|thermique|cvc)/.test(n)) return 'CHALEUR/FROID';
  if (/^(fioul|fuel)/.test(n)) return 'FIOUL/GNR';
  return null;
};
const looksMeter = (name) => /\bcompteur\b|\bcpt\b/.test(hn(name)) || /\s-\s/.test(name) || /\d{4,}/.test(name);

/* Lecture de la structure : lignes de dates, colonnes, sections, compteurs et leurs index */
export function detectMeters(aoa) {
  const top = aoa.slice(0, 20);
  const dateRows = top.map((r, i) => [i, (r || []).filter(isD).length + (r || []).filter((v) => typeof v === 'string' && dateIso(v)).length]).filter(([, n]) => n >= 2).map(([i]) => i);
  if (!dateRows.length) return { error: 'Aucune ligne de dates trouvée (il faut une ligne avec les mois en colonnes).' };
  const lab = (i) => hn((aoa[i] || []).find((v) => typeof v === 'string' && v.trim()) || '');
  const dr = dateRows.find((i) => /releve/.test(lab(i))) ?? dateRows[dateRows.length - 1];
  const hdr = aoa[dr];
  const pcols = []; hdr.forEach((v, j) => { const iso = isD(v) || (typeof v === 'string' && dateIso(v)) ? dateIso(v) : null; if (iso) pcols.push({ j, iso, period: periodOfDate(iso) }); });
  const first = Math.min(...pcols.map((p) => p.j));
  const start = Math.max(...dateRows) + 1;
  const body = aoa.slice(start);
  // colonnes d'étiquettes : nom, énergie, registre
  const labCols = Array.from({ length: first }, (_, j) => j);
  const headTxt = (j) => hn(aoa.slice(0, start).map((r) => (r || [])[j]).filter((v) => typeof v === 'string').join(' '));
  const vals = (j) => body.map((r) => (r || [])[j]).filter((v) => v != null && v !== '').map((v) => hn(v));
  let regCol = labCols.find((j) => { const v = vals(j); return v.length >= 2 && v.filter((x) => REG.has(x)).length / v.length > 0.7; });
  let enCol = labCols.find((j) => j !== labCols[0] && j !== regCol && (/energie|fluide|type/.test(headTxt(j)) || vals(j).filter((x) => /\b(m3|kwh|mwh)\b/.test(x)).length >= 2));
  const nameCol = labCols.find((j) => j !== regCol && j !== enCol) ?? 0;
  // périodes en double (deux relevés le même mois) : on garde la dernière colonne
  const byP = new Map(); pcols.forEach((p) => byP.set(p.period, p));
  const P = [...byP.values()].sort((a, b) => a.j - b.j);
  const dupPeriods = pcols.length - P.length;

  const meters = [], groups = []; let section = null, group = '', last = null, parent = ''; const kids = new Set();
  body.forEach((row, k) => {
    row = row || [];
    const line = start + k + 1;
    const name = String(row[nameCol] == null ? '' : row[nameCol]).replace(/\s+/g, ' ').trim();
    const reg = regCol != null && row[regCol] != null ? String(row[regCol]).trim() : '';
    const en = enCol != null && row[enCol] != null ? String(row[enCol]).trim() : '';
    const nums = P.map((p) => ({ period: p.period, value: num(row[p.j]) })).filter((x) => x.value != null);
    if (!name && !reg && !nums.length) return;
    // Ligne-libellé « Date du relevé » (sous la ligne des mois) : ni bâtiment ni compteur
    if (name && !reg && !en && !nums.length && /^date du releve/.test(hn(name))) return;
    const bare = !!name && /^(hph|hch|hpe|hce|hp|hc|hpb|hcb) ?\d*$/.test(hn(name));
    if (name && !reg && !en && !nums.length && !looksMeter(name) && !bare) {
      const se = sectionEnergy(name);
      if (se) section = se; else { group = name; groups.push(name); }
      parent = '';
      return;
    }
    // Registre nu (« HPH 121 ») sous un en-tête de compteur sans valeurs : on rattache à son compteur
    if (name && !nums.length && !reg && !en && looksMeter(name) && !bare) parent = name;
    else if (name && !bare && nums.length) parent = '';
    if (bare && parent) kids.add(parent);
    let base = bare && parent ? `${parent} ${name}` : name;
    if (!name && reg && last) base = last.base;
    if (!base) return;
    const full = [group, [base, reg].filter(Boolean).join(' ')].filter(Boolean).join(' – ');
    const energyType = energyOf(base, en || (last && !name ? last.en : ''), section);
    const m = { key: hn(full), name: full, base, reg, group, en: en || (last && !name ? last.en : ''), energyType, unit: unitOf(base, en || (last && !name ? last.en : ''), energyType), line, readings: nums, zeros: 0 };
    if (nums.some((x) => x.value !== 0)) { const n0 = m.readings.length; m.readings = m.readings.filter((x) => x.value !== 0); m.zeros = n0 - m.readings.length; }
    if (name) last = m;
    meters.push(m);
  });
  meters.forEach((m) => { if (!m.readings.length && !m.reg && kids.has(m.base)) m.hasKids = true; }); // en-tête de compteur dont les registres suivent
  return { dateRow: dr, twoRows: dateRows.length > 1, periods: P.map((p) => p.period), dupPeriods, nameCol, enCol, regCol, groups, meters };
}

const slug = (s) => hn(s).replace(/ /g, '_');
export const meterIdFor = (site, name, taken) => {
  let base = ('meter_' + slug(site) + '_' + slug(name)).slice(0, 90), id = base, i = 2;
  while (taken.has(id)) id = `${base}_${i++}`;
  taken.add(id); return id;
};

/* Plan d'import pour un site. edits[key] = { name, energyType, unit, skip } ; overwrite = écraser les valeurs différentes */
export function planMeterImport(det, { site, meters = [], readings = [], edits = {}, overwrite = false, prefix = '', keepEmpty = false }) {
  prefix = String(prefix || '').trim();
  const withPrefix = (n) => (!prefix || hn(n).startsWith(hn(prefix)) ? n : `${prefix} – ${n}`);
  const mine = meters.filter((m) => m.clientId === site);
  const byName = new Map(mine.map((m) => [hn(m.name), m]));
  const taken = new Set(meters.map((m) => m.id));
  const R = new Map(readings.map((r) => [r.meterId + '|' + r.period, r]));
  const out = { rows: [], newMeters: [], creates: [], updates: [], same: 0, diffs: [], incoh: [], skipped: 0 };
  const seenKey = new Set();
  det.meters.forEach((m) => {
    const e = edits[m.key] || {};
    const name = (e.name || withPrefix(m.name)).trim();
    if (e.skip || seenKey.has(hn(name))) { out.skipped++; out.rows.push({ ...m, name, skip: true }); return; }
    seenKey.add(hn(name));
    let meter = byName.get(hn(name));
    const isNew = !meter;
    if (isNew) {
      meter = { id: meterIdFor(site, name, taken), clientId: site, name, energyType: e.energyType || m.energyType, unit: e.unit || m.unit, isGeneral: false, isDecreasing: e.isDecreasing != null ? !!e.isDecreasing : /\bcuve\b|niveau|jauge/.test(hn(name)), isCalculated: false, linkedMeters: [] };
      if (m.readings.length || e.keepEmpty || (keepEmpty && !m.hasKids && e.keepEmpty !== false)) out.newMeters.push(meter);
    }
    const row = { ...m, name, isNew, meter, energyType: meter.energyType, unit: meter.unit, nCreate: 0, nSame: 0, nDiff: 0, incoh: [] };
    const seq = [...m.readings].sort((a, b) => a.period.localeCompare(b.period));
    seq.forEach((x, i) => {
      if (i && !meter.isDecreasing && x.value < seq[i - 1].value) row.incoh.push({ period: x.period, prev: seq[i - 1].value, value: x.value });
      const ex = !isNew && R.get(meter.id + '|' + x.period);
      if (!ex) { row.nCreate++; out.creates.push({ meterId: meter.id, period: x.period, indexValue: x.value, id: readingId(meter.id, x.period) }); }
      else if (Math.abs(Number(ex.indexValue) - x.value) < 1e-9) { row.nSame++; out.same++; }
      else { row.nDiff++; const d = { meterId: meter.id, name, period: x.period, from: Number(ex.indexValue), to: x.value, spId: ex.spId }; out.diffs.push(d); if (overwrite) out.updates.push(d); }
    });
    if (row.incoh.length) out.incoh.push({ name, list: row.incoh });
    if (isNew && !m.readings.length && !e.keepEmpty && !(keepEmpty && !m.hasKids)) row.empty = true;
    out.rows.push(row);
  });
  return out;
}
