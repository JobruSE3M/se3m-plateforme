/* Export HTML autonome : le fichier se rouvre seul, avec les bonnes données, et rien d'autre. */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';

const read = (f) => readFileSync(new URL('../public/editor/' + f, import.meta.url), 'utf-8');
const html = read('index.html'), live = read('live.js');
const SITE = 'Site - 1';
const run = (window) => { new Function('window', 'location', 'document', live)(window, { search: '' }, { head: { insertAdjacentHTML() {} } }); return window.LIVE; };
const plan = { employees: ['Personne A'], cells: { '0_2026-11-3': '0' } };
async function app(over = {}) {
  const api = async (p) => {
    if (p.startsWith('sp/plannings')) return { plan: { [SITE]: plan, 'Autre - 2': { employees: ['Personne B'] } }, sst: { [SITE]: { ssts: ['SST A'] }, 'Autre - 2': { ssts: ['SST B'] } } };
    if (p.startsWith('comments')) { if (over.panne) throw new Error('lecture impossible'); return { c1: { texte: 'Vu ' + new URLSearchParams(p.split('?')[1]).get('periode'), valide: true } }; }
    return [];
  };
  const L = run({ parent: { SE3M_HOST: { site: SITE } }, StudioAPI: api });
  await L.load();
  return L;
}
/* même passage par le texte que dans exportHTML */
const reopen = (snap) => run({ StudioAPI: async () => ({}), SE3M_SNAPSHOT_TXT: JSON.stringify(snap, function (k, v) { const o = this[k]; return o instanceof Date ? { __d: o.getTime() } : v; }) });

describe('contenu du fichier', () => {
  it('le ménage des scripts garde l’éditeur et retire les anciennes données', () => {
    const { document } = new JSDOM(html).window;
    const old = document.createElement('script'); old.textContent = 'window.SE3M_PRESENT=true;window.SE3M_SNAPSHOT_TXT="{}";'; document.head.prepend(old);
    const clean = /clone\.querySelectorAll\('script'\)\.forEach\(x=>\{.*?\}\);/.exec(html)[0];
    const clone = document.documentElement.cloneNode(true);
    new Function('clone', clean)(clone);
    const left = [...clone.querySelectorAll('script')].map((s) => s.textContent);
    expect(left.some((t) => t.includes('async function boot('))).toBe(true);
    expect(left.some((t) => t.startsWith('window.SE3M_PRESENT=true'))).toBe(false);
  });
  it('plannings : le site du rapport, jamais les autres', async () => {
    const s = (await app()).snapshot({ pages: [] });
    expect(Object.keys(s.PLANS.plan)).toEqual([SITE]);
    expect(Object.keys(s.PLANS.sst)).toEqual([SITE]);
    expect(JSON.stringify(s)).not.toMatch(/Personne B|SST B|Autre - 2/);
  });
  it('ni réglages internes, ni exemples de données dans l’éditeur', () => {
    expect(html).not.toContain("grab('../studio/config.js')");
    const SEED = new Function(/const H=[\s\S]*?(?=const \$=s=>)/.exec(html)[0] + 'return SEED')();
    expect(SEED).toHaveLength(18);
    SEED.flatMap((p) => p.blocks).forEach((b) => {
      expect([b.rows || [], b.data || [], b.x || [], (b.series || []).flatMap((x) => x.data)].flat()).toEqual([]);
      if ('value' in b) expect(b.value).toBe('—');
    });
  });
});

describe('réouverture', () => {
  it('site, nom, plannings et commentaires de chaque période', async () => {
    const L = await app(), snap = { ...L.snapshot({ pages: [] }), COMS: await L.allComments(), R: { pages: [], refDate: '2026-12-28' } };
    const X = reopen(snap); await X.load(); X.setOptions(await X.loadCfg());
    expect([X.site, X.cfgName]).toEqual([SITE, L.cfgName]);
    expect(X.isNew).toBe(false); // sinon les blocs changent d'identifiant et perdent leur commentaire
    expect(X.plan('prev').rows.join()).toContain('Personne A');
    expect(X.sst('prev').rows.join()).toContain('SST A');
    expect((await X.comments('prev')).c1.texte).toMatch(/^Vu /);
    expect((await X.allComments()).cur.c1.valide).toBe(true);
    expect(X.PER.prev[1]).toBe('novembre 2026');
  });
  it('commentaires illisibles : l’export s’arrête', async () => {
    await expect((await app({ panne: true })).allComments()).rejects.toThrow('lecture impossible');
  });
  it('le mois exporté est figé dans la copie', () => {
    expect(html).toContain('per:st.per,refDate:R.refDate||jour');
  });
});
