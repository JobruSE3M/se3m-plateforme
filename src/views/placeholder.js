/* Écrans pas encore livrés : état vide qui dit quand ils arrivent. */
import { esc } from '../ui/dom.js';
import { ic } from '../ui/icons.js';

const WHAT = {
  'site:new': 'Saisie des faits marquants, informations, astreintes et sous-traitants, avec tous les champs.',
  'site:plan': "Planning de l'équipe du site actif.",
  'site:sst': 'Planning des passages de sous-traitants.',
  'site:ronde': 'Ronde compteurs : liste sur PC, pas à pas sur mobile.',
  'site:conso': 'Consommations par énergie, comparaison N-1.',
  'rep:list': 'Liste des rapports mensuels.',
  'rep:edit': 'Éditeur de rapport (le studio actuel, intégré dans la plateforme).',
  'data:hist': 'Historique des données : événements, devis, DI, préventif, compteurs.',
  'data:gmao': 'Envoi des exports NouvelAtrium et Sellsy vers SharePoint.',
  'data:import': "Import d'un ancien historique d'événements.",
};

export function placeholder({ el, route, meta }) {
  el.innerHTML = `<div class="card empty" style="max-width:780px">${ic('clock', 28)}<b style="margin-top:8px">${esc(meta ? meta.label : 'Écran')} arrive au lot ${meta && meta.lot ? meta.lot : '?'}</b>${esc(WHAT[route] || '')} En attendant, l'outil actuel reste disponible.</div>`;
}
