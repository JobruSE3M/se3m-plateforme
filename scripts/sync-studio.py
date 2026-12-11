"""ATTENTION 11/12 : public/studio est maintenant modifié directement (une page à la fois, bandeau Plan, segment Données…) ; relancer ce script ÉCRASE ces changements.
Copie le studio (dépôt reporting-se3m, dossier docs/ = version web) dans public/studio/ et l'adapte à la plateforme :
- connexion fournie par la plateforme (window.parent.SE3M_HOST) : pas de seconde connexion MSAL ;
- SheetJS local (../vendor), pas de CDN ; bouton Envoi GMAO et Historique masqués (déjà dans Données) ;
- ouverture directe d'un rapport : ?cfg=<nom>, ou ?new=<nom>&from=<modèle>[&loc=<bâtiment> : filtre Localisation contient] (copie d'un rapport existant, non enregistrée).
Usage : python scripts/sync-studio.py <chemin du dépôt reporting-se3m>"""
import re, shutil, sys
from pathlib import Path

SRC = Path(sys.argv[1] if len(sys.argv) > 1 else '../jobruse3m/reporting-se3m') / 'docs'
OUT = Path(__file__).resolve().parent.parent / 'public' / 'studio'
if OUT.exists():
    shutil.rmtree(OUT)
shutil.copytree(SRC, OUT, ignore=shutil.ignore_patterns('.nojekyll', 'envoi.*', 'favicon.ico'))

def sub(path, old, new, count=1):
    p = OUT / path
    s = p.read_text('utf-8')
    assert old in s, f'{path} : motif introuvable : {old[:60]}'
    p.write_text(s.replace(old, new, count), 'utf-8')

# index.html : libs locales, pas de MSAL (la plateforme fournit le jeton)
sub('index.html', '<script src="https://cdn.jsdelivr.net/npm/@azure/msal-browser@3.28.1/lib/msal-browser.min.js"></script>', '')
sub('index.html', 'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js', '../vendor/xlsx.full.min.js')
sub('index.html', '<link rel="stylesheet" href="style.css">', '<link rel="stylesheet" href="style.css"><style>#gmaoBtn,#histoBtn,#spBtn,#bar .logo,#bar .logo+.sep,#bar #theme{display:none!important}</style>')

# icons.js : la plateforme stocke le thème en JSON ("dark")
sub('icons.js', "const cur=()=>localStorage.getItem(K)||", "const cur=()=>(localStorage.getItem(K)||'').replace(/\"/g,'')||")

# webapi.js : connexion de la plateforme
sub('webapi.js', """  const ready = (async () => {
    if (!window.msal) throw new Error('Bibliothèque de connexion Microsoft non chargée (réseau ?)');""", """  let HOST = null; try { HOST = window.parent !== window && window.parent.SE3M_HOST; } catch (e) { HOST = null; }
  const ready = (async () => {
    if (HOST) { st.acc = HOST.account || null; return; }
    if (!window.msal) throw new Error('Bibliothèque de connexion Microsoft non chargée (réseau ?)');""")
sub('webapi.js', """  async function tokenOnce() {
    await ready;""", """  async function tokenOnce() {
    await ready;
    if (HOST) return HOST.token();""")
sub('webapi.js', """  async function login() {
    await ready;""", """  async function login() {
    await ready;
    if (HOST) return { ok: !!st.acc };""")

# app.js : ouverture directe d'un rapport depuis la liste Rapports
sub('app.js', """    refreshSp().then(() => { if (S.sp.connected) { applyRole(); if (isRo() && S.configs.length) loadCfg(S.configs[0]); } }).catch(() => { });""",
"""    const QS = new URLSearchParams(location.search), want = QS.get('cfg'), nu = QS.get('new'), from = QS.get('from');
    refreshSp().then(async () => {
      if (!S.sp.connected) return;
      applyRole();
      try {
        if (want && S.configs.includes(want)) await loadCfg(want);
        else if (nu) { if (from && S.configs.includes(from)) await loadCfg(from); S.cfg.client = nu; S.cfgOrigin = null; const fl = QS.get('loc'); if (fl) { S.cfg.report = S.cfg.report || { period: { mode: 'none' }, cumStart: '01-01', filters: [] }; S.cfg.report.filters = (S.cfg.report.filters || []).filter(f => !(f.col === 'Localisation' && f.op === 'contient')); S.cfg.report.filters.push({ col: 'Localisation', op: 'contient', value: fl }); } S.savedI = -1; setState('Brouillon'); updTop(); renderAll(); toast('Nouveau rapport « ' + nu + ' »' + (from ? ' copié de « ' + from + ' »' : '') + ' : clique sur Enregistrer pour le créer'); }
        else if (isRo() && S.configs.length) await loadCfg(S.configs[0]);
      } catch (e) { toast(e.message, true); }
      try { parent.postMessage({ se3mStudio: 'ready', cfg: S.cfg && S.cfg.client }, location.origin); } catch (e) { }
    }).catch(() => { });""")
print('OK : public/studio prêt')
