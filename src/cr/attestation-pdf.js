/* Attestation de levée de réserve en PDF A4 (téléchargement direct), même contenu que la page HTML. */
import { jsPDF } from 'jspdf';
import { dateLongueFr, SE3M_LIGNES } from './attestation.js';

const W = 210;
const M = 20;
const CW = W - 2 * M;
const BLEU = [42, 92, 170];
const ROUGE = [155, 28, 44];
const PIED = [31, 61, 122];

/* Les flèches ne passent pas dans la police PDF standard : on les remplace */
const pdfTexte = (s) => String(s || '').replace(/→/g, '->');

/* Rapport hauteur / largeur d'une image data URL (pour garder les proportions) */
function ratioImage(dataUrl) {
  return new Promise((resolve) => {
    const im = new Image();
    im.onload = () => resolve(im.naturalHeight / im.naturalWidth || 0.5);
    im.onerror = () => resolve(0.5);
    im.src = dataUrl;
  });
}

/* rapport : { numRapport, dateVisite, typeControle } ; observations : réserves levées ; signataire : { nom, fonction, image } ;
   logoDataUrl : logo SE3M en data URL ; date : YYYY-MM-DD */
export async function genererAttestationPdf({ rapport, observations, signataire = {}, date, logoDataUrl = '' }) {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(17, 17, 17);

  /* En-tête : logo à gauche, lieu et date à droite */
  let y = 16;
  if (logoDataUrl) {
    const r = await ratioImage(logoDataUrl); // hauteur / largeur
    const hauteur = 14;
    doc.addImage(logoDataUrl, 'PNG', M, y, hauteur / r, hauteur);
  } else {
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(...PIED);
    doc.setFontSize(14);
    doc.text('SE3M', M, y + 8);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(17, 17, 17);
  }
  doc.setFontSize(11);
  doc.text(pdfTexte(`A PUTEAUX, le ${dateLongueFr(date)}`), W - M, y + 6, { align: 'right' });

  /* Cadre titre */
  y = 44;
  doc.setDrawColor(17, 17, 17);
  doc.rect(M + 10, y, CW - 20, 24);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('Attestation de levée de réserve', W / 2, y + 8, { align: 'center' });
  doc.text(pdfTexte(`Suivant Référence du rapport ${rapport.numRapport || ''}`), W / 2, y + 14, { align: 'center' });
  doc.text(`date du ${(rapport.dateVisite || '').slice(8, 10)}/${(rapport.dateVisite || '').slice(5, 7)}/${(rapport.dateVisite || '').slice(0, 4)}`, W / 2, y + 20, { align: 'center' });

  /* Phrase d'attestation */
  y = 80;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10.5);
  const qui = `${signataire.nom ? ', ' + signataire.nom : ''}${signataire.fonction ? ', ' + signataire.fonction : ''}`;
  const phrase = doc.splitTextToSize(pdfTexte(`Je soussigné${qui}, atteste sur l'honneur que les réserves suivantes ont été levées :`), CW);
  doc.text(phrase, M, y);
  y += phrase.length * 5 + 4;

  /* Tableau : N° / Réserve / Type de contrôle */
  const cols = [15, CW - 15 - 45, 45];
  const lignePad = 2.2;
  const hEntete = 8;
  const dessinerEntete = (yy) => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    let x = M;
    ['N°', 'Réserve', 'Type de contrôle'].forEach((t, i) => {
      doc.rect(x, yy, cols[i], hEntete);
      doc.text(t, x + cols[i] / 2, yy + 5.3, { align: 'center' });
      x += cols[i];
    });
    doc.setFont('helvetica', 'normal');
  };
  dessinerEntete(y);
  y += hEntete;

  doc.setFontSize(9);
  observations.forEach((o, i) => {
    const textes = [String(i + 1), pdfTexte(o.constat), pdfTexte(o.typeControle || rapport.typeControle || '')];
    const lignes = textes.map((t, k) => doc.splitTextToSize(t, cols[k] - 2 * lignePad));
    const nb = Math.max(...lignes.map((l) => l.length));
    const h = nb * 4.2 + 2 * lignePad;
    if (y + h > 265) { doc.addPage(); y = 20; dessinerEntete(y); y += hEntete; }
    let x = M;
    lignes.forEach((l, k) => {
      doc.rect(x, y, cols[k], h);
      doc.text(l, k === 0 ? x + cols[k] / 2 : k === 2 ? x + cols[k] / 2 : x + lignePad, y + lignePad + 3.2, { align: k === 1 ? 'left' : 'center' });
      x += cols[k];
    });
    y += h;
  });

  /* Signature : nom en bleu, puis signature et cachet */
  y += 12;
  if (y > 230) { doc.addPage(); y = 30; }
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(...BLEU);
  if (signataire.nom) doc.text(pdfTexte(signataire.nom), W - M, y, { align: 'right' });
  doc.setTextColor(17, 17, 17);
  if (signataire.image) {
    const r = await ratioImage(signataire.image);
    const w = 55;
    const h = Math.min(30, w * r);
    doc.addImage(signataire.image, 'PNG', W - M - w, y + 3, w, h);
  }

  /* Pied de page : filet rouge et coordonnées SE3M */
  const yPied = 272;
  doc.setDrawColor(...ROUGE);
  doc.line(M, yPied, W - M, yPied);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(...PIED);
  SE3M_LIGNES.forEach((l, i) => doc.text(pdfTexte(l), M, yPied + 4 + i * 3.4));

  const nom = String(rapport.numRapport || 'rapport').replace(/[^\w.-]+/g, '_');
  doc.save(`Attestation_levee_${nom}_${date}.pdf`);
}
