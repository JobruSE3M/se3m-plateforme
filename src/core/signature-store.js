/* Signature d'attestation du RA : gardée uniquement sur cet appareil (IndexedDB), jamais envoyée à SharePoint.
   Une entrée par compte : { nom, fonction, image } où image = data URL PNG/JPG. */
const DB = 'se3m-signatures';
const STORE = 'signatures';

function open() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function run(mode, fn) {
  return open().then((db) => new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, mode);
    const req = fn(tx.objectStore(STORE));
    tx.oncomplete = () => { db.close(); resolve(req ? req.result : undefined); };
    tx.onerror = () => { db.close(); reject(tx.error); };
    tx.onabort = () => { db.close(); reject(tx.error); };
  }));
}

const cle = (email) => String(email || '').trim().toLowerCase();

export const getSignature = (email) => run('readonly', (s) => s.get(cle(email)));
export const saveSignature = (email, valeur) => run('readwrite', (s) => s.put(valeur, cle(email)));
export const removeSignature = (email) => run('readwrite', (s) => s.delete(cle(email)));

/* Lit l'image choisie (PNG ou JPG, même grosse photo du téléphone) et la redimensionne :
   largeur ou hauteur 700 px max, enregistrée en PNG. Ainsi une photo lourde n'est plus refusée. */
const COTE_MAX = 700;
export function lireImageSignature(file) {
  return new Promise((resolve, reject) => {
    if (!file) return reject(new Error('Aucun fichier choisi'));
    if (!/^image\/(png|jpeg)$/.test(file.type) && !/\.(png|jpe?g)$/i.test(file.name || '')) return reject(new Error('Formats acceptés : PNG ou JPG'));
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, COTE_MAX / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(img.width * k));
      c.height = Math.max(1, Math.round(img.height * k));
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL('image/png'));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Image illisible : essaie un autre fichier PNG ou JPG')); };
    img.src = url;
  });
}
