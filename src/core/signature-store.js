/* Signature d'attestation du RA : gardée uniquement sur cet appareil (IndexedDB), jamais envoyée à SharePoint.
   Une entrée par compte : { nom, fonction, image } où image = data URL PNG/JPG. */
const DB = 'se3m-signatures';
const STORE = 'signatures';
const MAX_OCTETS = 300 * 1024;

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

/* Lit un fichier image choisi par l'utilisateur ; refuse les formats et tailles hors règle */
export function lireImageSignature(file) {
  return new Promise((resolve, reject) => {
    if (!file) return reject(new Error('Aucun fichier choisi'));
    if (!/^image\/(png|jpeg)$/.test(file.type)) return reject(new Error('Formats acceptés : PNG ou JPG'));
    if (file.size > MAX_OCTETS) return reject(new Error('Image trop lourde (300 Ko maximum)'));
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = () => reject(new Error('Lecture du fichier impossible'));
    r.readAsDataURL(file);
  });
}
