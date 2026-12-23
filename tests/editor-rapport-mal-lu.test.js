/* Éditeur : un rapport enregistré qui n'a pas pu être lu n'est jamais remplacé par le modèle de base. */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

const src = readFileSync(new URL('../public/editor/live.js', import.meta.url), 'utf-8');
const NOM = 'ESSEC – Rapport mensuel';
const R = { pages: [{ title: 'P1', blocks: [] }] };

/* saved = rapports enregistrés ; panne = message d'erreur renvoyé par les lectures de rapports */
function open(search, { saved = {}, panne = '' } = {}) {
  const puts = [];
  const etat = { panne };
  const api = async (p, o = {}) => {
    if (!p.startsWith('configs') && p !== 'tpls') return [];
    if (o.method === 'PUT') { puts.push(decodeURIComponent(p.slice(8))); saved[puts.at(-1)] = JSON.parse(o.body); return { ok: true }; }
    if (etat.panne) throw new Error(etat.panne);
    if (p === 'configs') return Object.keys(saved).filter((t) => !t.includes('§'));
    if (p === 'tpls') return Object.keys(saved).filter((t) => t.startsWith('tpl§')).map((t) => t.slice(4));
    const n = decodeURIComponent(p.slice(8));
    if (!(n in saved)) throw new Error('inconnu');
    return saved[n];
  };
  const window = { parent: { SE3M_HOST: { site: 'ESSEC - 9516' } }, StudioAPI: api };
  const document = { head: { insertAdjacentHTML() {} }, activeElement: null, getElementById: () => ({ style: {} }) };
  new Function('window', 'location', 'document', src)(window, { search: '?' + new URLSearchParams(search) }, document);
  return { live: window.LIVE, puts, etat };
}

describe('rapport enregistré illisible', () => {
  it('coupure réseau : erreur à l\'ouverture, enregistrement bloqué', async () => {
    const { live, puts } = open({ cfg: NOM }, { saved: { [NOM]: R }, panne: 'Failed to fetch' });
    await expect(live.loadCfg()).rejects.toThrow('Failed to fetch');
    await expect(live.saveCfg(R)).rejects.toThrow(/pas été lu/);
    expect(puts).toEqual([]);
  });
  it('contenu vide : même blocage', async () => {
    const { live, puts } = open({ cfg: NOM }, { saved: { [NOM]: null } });
    await expect(live.loadCfg()).rejects.toThrow(/vide/);
    await expect(live.saveCfg(R)).rejects.toThrow(/pas été lu/);
    expect(puts).toEqual([]);
  });
  it('rapport supprimé ou renommé : message clair', async () => {
    const { live } = open({ cfg: NOM });
    await expect(live.loadCfg()).rejects.toThrow(/n'existe plus/);
  });
  it('enregistrement refusé tant que la lecture n\'est pas finie', async () => {
    const { live, puts } = open({ cfg: NOM }, { saved: { [NOM]: R } });
    await expect(live.saveCfg(R)).rejects.toThrow(/pas été lu/);
    expect(puts).toEqual([]);
  });
  it('rapport bien lu : enregistrement comme avant', async () => {
    const { live, puts } = open({ cfg: NOM }, { saved: { [NOM]: R } });
    expect(await live.loadCfg()).toEqual(R);
    await live.saveCfg(R); await live.saveCfg(R);
    expect(puts).toEqual([NOM, NOM]);
  });
});

describe('nouveau rapport', () => {
  it('modèle à copier illisible : erreur, pas de modèle de base à la place', async () => {
    const { live } = open({ new: 'Copie', from: NOM }, { saved: { [NOM]: R }, panne: 'Failed to fetch' });
    await expect(live.loadCfg()).rejects.toThrow('Failed to fetch');
  });
  it('nom libre : créé, puis réenregistré normalement', async () => {
    const { live, puts } = open({ new: 'Nouveau' });
    expect(await live.loadCfg()).toBeNull();
    await live.saveCfg(R); await live.saveCfg(R);
    expect(puts).toEqual(['Nouveau', 'Nouveau']);
  });
  it('nom déjà pris (rapport ou modèle du site) : jamais écrasé', async () => {
    for (const n of [NOM, 'tpl§ESSEC – Modèle RM']) {
      const { live, puts } = open({ new: n }, { saved: { [n]: R } });
      await live.loadCfg();
      await expect(live.saveCfg(R)).rejects.toThrow(/existe déjà/);
      expect(puts).toEqual([]);
    }
  });
  it('éditeur ouvert sans rapport choisi (F5) : le rapport du même nom n\'est pas écrasé', async () => {
    const nom = open({}).live.cfgName;
    const { live, puts } = open({}, { saved: { [nom]: R } });
    await live.loadCfg();
    await expect(live.saveCfg(R)).rejects.toThrow(/existe déjà/);
    expect(puts).toEqual([]);
  });
  it('liste des rapports illisible : rien n\'est écrit, puis l\'essai suivant passe', async () => {
    const { live, puts, etat } = open({ new: 'Nouveau' });
    await live.loadCfg();
    etat.panne = 'Failed to fetch';
    await expect(live.saveCfg(R)).rejects.toThrow('Failed to fetch');
    expect(puts).toEqual([]);
    etat.panne = '';
    await live.saveCfg(R);
    expect(puts).toEqual(['Nouveau']);
  });
});
