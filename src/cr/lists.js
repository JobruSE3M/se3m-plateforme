/* Conversions SharePoint <-> app pour les listes GS_CR_*. */
import { rapportKey } from './model.js';
import { siteKey } from './match.js';

const s = (v) => (v == null ? '' : String(v));
const n = (v) => (v === '' || v == null ? null : Number(v));

export function rapportToSP(r) {
  return {
    Title: rapportKey(r.org, r.numRapport), Client: r.client, NomRapport: s(r.nomRapport), Organisme: r.org,
    TypeControle: s(r.typeControle), NumRapport: s(r.numRapport), DateVisite: s(r.dateVisite), DateRapport: s(r.dateRapport),
    AvisGeneral: s(r.avisGeneral), NbObs: r.observations ? r.observations.length : n(r.nbObs) || 0,
    PeriodiciteMois: n(r.periodiciteMois), ProchaineVisite: s(r.prochaineVisite), PdfUrl: s(r.pdfUrl),
    ImportePar: s(r.importePar), ImporteLe: s(r.importeLe),
  };
}
export function rapportFromSP(id, f) {
  return {
    id, key: f.Title, client: f.Client, nomRapport: f.NomRapport, org: f.Organisme, typeControle: f.TypeControle,
    numRapport: f.NumRapport, dateVisite: f.DateVisite, dateRapport: f.DateRapport, avisGeneral: f.AvisGeneral,
    nbObs: n(f.NbObs) || 0, periodiciteMois: n(f.PeriodiciteMois), prochaineVisite: f.ProchaineVisite || null,
    pdfUrl: f.PdfUrl || '', importePar: f.ImportePar, importeLe: f.ImporteLe,
  };
}

export function obsToSP(o) {
  return {
    Title: o.refObs, RapportKey: o.rapportKey, Client: o.client, Organisme: o.org, TypeControle: s(o.typeControle),
    Localisation: s(o.localisation), PointVerifie: s(o.pointVerifie), Constat: s(o.constat), Preconisation: s(o.preconisation),
    DatePremierSignalement: s(o.datePremierSignalement), Recurrente: o.recurrente ? 'Oui' : 'Non', RefOrigine: s(o.refOrigine),
    Statut: o.statut || 'Ouvert', DateLevee: s(o.dateLevee), DevisRef: s(o.devisRef), Commentaire: s(o.commentaire),
  };
}
export function obsFromSP(id, f) {
  return {
    id, refObs: f.Title, rapportKey: f.RapportKey, client: f.Client, org: f.Organisme, typeControle: f.TypeControle,
    localisation: f.Localisation || '', pointVerifie: f.PointVerifie || '', constat: f.Constat || '', preconisation: f.Preconisation || '',
    datePremierSignalement: f.DatePremierSignalement || null, recurrente: f.Recurrente === 'Oui', refOrigine: f.RefOrigine || '',
    statut: f.Statut || 'Ouvert', dateLevee: f.DateLevee || '', devisRef: f.DevisRef || '', commentaire: f.Commentaire || '',
  };
}

export function sitesFromSP(items) {
  const m = {};
  for (const i of items) if (i.fields.Title && i.fields.Client) m[siteKey(i.fields.Title)] = i.fields.Client;
  return m;
}
