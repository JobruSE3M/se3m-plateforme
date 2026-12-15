/* Attestation de levée de réserves : page HTML imprimable (Ctrl+P > Enregistrer en PDF).
   Aucune écriture : la page est générée dans le navigateur à partir des données déjà chargées. */
import { esc } from '../ui/dom.js';

const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];

/* 2026-12-15 -> « 15 décembre 2026 » ; '' si la date est absente */
export function dateLongueFr(iso) {
  const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return '';
  return `${Number(m[3])} ${MOIS[Number(m[2]) - 1]} ${m[1]}`;
}

/* 2026-03-13 -> 13/03/2025 (format de la date du rapport dans l'attestation) */
const dateCourte = (iso) => (/^\d{4}-\d{2}-\d{2}/.test(iso || '') ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : '');

/* Coordonnées SE3M reprises de l'attestation type (pied de page) */
export const SE3M_LIGNES = [
  'SE3M', 'SAS au capital de 100 000 euros', '794217414 RCS Nanterre',
  '13-15 rue Jean Jaurès 92800 Puteaux', 'TVA FR29794217414',
];

/* rapport : { numRapport, dateVisite, typeControle }
   observations : réserves levées à attester (dans l'ordre affiché)
   signataire : { nom, fonction, image } (image = data URL PNG/JPG de la signature et du cachet)
   date : date de l'attestation (YYYY-MM-DD) */
export function buildAttestationHtml({ rapport, observations, signataire, date, logoUrl = '' }) {
  const logo = logoUrl
    ? `<img class="logo" src="${esc(logoUrl)}" alt="SE3M">`
    : '<div class="entete">SE3M</div>';
  const lignes = observations.map((o, i) => `
      <tr><td class="n">${i + 1}</td>
          <td>${esc(o.constat)}</td>
          <td class="t">${esc(o.typeControle || rapport.typeControle || '')}</td></tr>`).join('');
  const sig = signataire && signataire.image
    ? `<img class="sig" src="${esc(signataire.image)}" alt="Signature">`
    : '';
  return `<!DOCTYPE html>
<html lang="fr"><head><meta charset="utf-8">
<title>Attestation de levée de réserve - ${esc(rapport.numRapport || '')}</title>
<style>
  @page { size: A4; margin: 18mm 20mm 22mm; }
  body { font-family: Calibri, Arial, sans-serif; font-size: 11pt; color: #111; margin: 0; }
  .haut { display: flex; justify-content: space-between; align-items: flex-start; }
  .lieu { text-align: right; font-family: 'Times New Roman', serif; font-size: 12pt; margin-left: auto; }
  .logo { height: 48px; }
  .entete { font-weight: 700; color: #1f3d7a; font-size: 14pt; letter-spacing: 1px; }
  .cadre { border: 1px solid #111; text-align: center; padding: 16px 12px; margin: 28px 0 26px; }
  .cadre b { display: block; font-size: 12pt; }
  table { width: 100%; border-collapse: collapse; margin-top: 14px; }
  th, td { border: 1px solid #111; padding: 8px 10px; vertical-align: middle; font-size: 10pt; text-align: center; }
  td:nth-child(2) { text-align: left; }
  td.n { width: 8%; }
  td.t { width: 24%; }
  .signature { margin-top: 26px; text-align: right; }
  .signature .nom { font-weight: 700; color: #2a5caa; font-size: 12pt; }
  .sig { max-height: 110px; max-width: 260px; margin-top: 4px; }
  .pied { margin-top: 40px; border-top: 1px solid #9b1c2c; padding-top: 6px; font-size: 8pt; color: #1f3d7a; line-height: 1.35; }
</style></head>
<body>
  <div class="haut">${logo}<div class="lieu">A PUTEAUX, le ${esc(dateLongueFr(date))}</div></div>
  <div class="cadre">
    <b>Attestation de levée de réserve</b>
    <b>Suivant Référence du rapport ${esc(rapport.numRapport || '')}</b>
    <b>date du ${esc(dateCourte(rapport.dateVisite))}</b>
  </div>
  <p>Je soussigné${signataire && signataire.nom ? ', ' + esc(signataire.nom) : ''}${signataire && signataire.fonction ? ', ' + esc(signataire.fonction) : ''}, atteste sur l'honneur que les réserves suivantes ont été levées :</p>
  <table>
    <thead><tr><th>N°</th><th>Réserve</th><th>Type de contrôle</th></tr></thead>
    <tbody>${lignes}
    </tbody>
  </table>
  <div class="signature">
    <div class="nom">${esc(signataire && signataire.nom || '')}</div>
    ${sig}
  </div>
  <div class="pied">${SE3M_LIGNES.map(esc).join('<br>')}</div>
</body></html>`;
}
