"""Construit public/editor/index.html = maquette Atelier (poc-atelier/reporting.html) À L'IDENTIQUE,
avec seulement les remplacements nécessaires pour lire les vraies données (live.js) et enregistrer dans SharePoint.
Chaque remplacement doit trouver exactement une occurrence, sinon le script s'arrête."""
import sys, pathlib
SRC = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else '/mnt/project-files/SE3M-plateforme/poc-atelier/reporting.html')
OUT = pathlib.Path(__file__).resolve().parent.parent / 'public/editor/index.html'
s = SRC.read_text(encoding='utf-8')

def rep(a, b, n=1):
    global s
    c = s.count(a)
    if c != n:
        sys.exit(f'Remplacement introuvable ({c} au lieu de {n}) : {a[:90]!r}')
    s = s.replace(a, b)

# ---------- écran de chargement (remplacé par le premier affichage du rapport) ----------
rep('<div class="page" id="page"></div>', '<div class="page" id="page"><div class="pload" role="status"><div class="pspin"></div><b style="text-align:center">Chargement du rapport…</b><i style="width:45%"></i><i style="width:70%"></i><div><i></i><i></i></div></div></div>')
rep('.note{font-size:11px;color:var(--mut);text-align:center}', """.note{font-size:11px;color:var(--mut);text-align:center}
.pload{position:absolute;inset:0;padding:5%;display:flex;flex-direction:column;gap:3%;color:#525b67;font-size:14px}.pload b{font-weight:600}.pload i{display:block;height:5%;border-radius:6px;background:linear-gradient(90deg,#e6eaee 25%,#f5f7f9 50%,#e6eaee 75%) 0 0/200% 100%;animation:pload 1.4s linear infinite}.pload div{flex:1;display:grid;grid-template-columns:1fr 1fr;gap:3%}.pload div i{height:100%}
.pload .pspin{flex:none;display:block;box-sizing:border-box;width:52px;height:52px;margin:0 auto;border-radius:50%;border:6px solid #cdd3da;border-top-color:#8aa30f;animation:pspin .8s linear infinite}
@keyframes pspin{to{transform:rotate(360deg)}}
@keyframes pload{from{background-position:200% 0}to{background-position:0 0}}
@media(prefers-reduced-motion:reduce){.pload i{animation:none}}""")

# ---------- en-tête ----------
rep('<script src="https://cdnjs.cloudflare.com/ajax/libs/echarts/5.5.0/echarts.min.js"></script>',
    '<script src="../studio/vendor/echarts.min.js"></script><script src="../studio/config.js"></script><script src="../studio/webapi.js"></script><script src="live.js"></script>')
rep('<small id="crumbC">ESSEC · 9516</small><strong>Rapport mensuel</strong>', '<small id="crumbC"></small><strong id="crumbN"></strong>')
rep('<p>Connecté : joseph.brunet (admin)</p>', '<p id="spWho">Connexion…</p>')
rep('<button data-toast="Envoi GMAO : glisse les exports NouvelAtrium (essai puis envoi réel)">', '<button data-toast="Envoi GMAO : menu Données › Envoi GMAO de la plateforme">')
rep('<button data-toast="Configs récupérées depuis GS_StudioConfigs">↻ Récupérer les configs</button>', '<button data-act="pull">↻ Récupérer les configs</button>')
rep('<button data-toast="Déconnexion simulée">Se déconnecter</button>', '<button data-toast="Déconnexion : depuis la plateforme (menu du compte)">Se déconnecter</button>')
rep("""<div class="note">Maquette : rapport ESSEC de novembre 2026 lu dans l'outil. SharePoint, imports et exports sont simulés.</div>""", '<div class="note" id="note">Chargement des données SharePoint…</div>')

# ---------- données ----------
rep("const PER={prev:['Mois précédent (auto)','novembre 2026','01/11/2026 → 30/11/2026'],cur:['Mois en cours','décembre 2026','01/12/2026 → 31/12/2026'],q:['Trimestre précédent','T3 2026','01/07/2026 → 30/09/2026'],y:['Année précédente','2025','01/01/2025 → 31/12/2025'],all:['Toutes les données','toutes périodes','toutes les données']};",
    "const PER=LIVE.PER;")
rep("function seed(){R={client:'ESSEC',pages:clone(SEED)};R.pages.forEach(p=>p.blocks.forEach(b=>b.id=uid()))}\ntry{const s=localStorage.getItem(LS);if(s)R=JSON.parse(s)}catch(e){}\nif(!R)seed();",
    "function seed(){R={client:LIVE.shortSite||'Client',pages:clone(SEED)};SPEC(R);R.pages.forEach(p=>p.blocks.forEach(b=>b.id=uid()))}")
rep(".replace(/\\{\\{annee\\}\\}/g,'2026').replace(/\\{\\{cumul\\}\\}/g,'01/01/2026 → 30/11/2026')",
    ".replace(/\\{\\{annee\\}\\}/g,String(LIVE.endOf(st.per).getFullYear())).replace(/\\{\\{cumul\\}\\}/g,LIVE.cumulTxt(st.per))")
# plannings réels
rep("function planHTML(){const L=Object.fromEntries(PLAN.leg.map(x=>[x[0],x]));const days=['Di','Lu','Ma','Me','Je','Ve','Sa'];",
    "function planHTML(){const PLAN=LIVE.plan(st.per);const L=Object.fromEntries(PLAN.leg.map(x=>[x[0],x]));const days=['Di','Lu','Ma','Me','Je','Ve','Sa'];if(!PLAN.rows.length)return legendHTML(PLAN.leg)+`<div class=\"plt-t\">${esc(PLAN.title)}</div><div class=\"hint\">Aucun planning pour ce site dans GS_Planning.</div>`;")
rep("<div class=\"plt-t\">CAMPUS ESSEC - 9516 — novembre 2026</div><table class=\"plt\"><colgroup><col style=\"width:17%\">${'<col>'.repeat(30)}</colgroup><tr><th>Employé</th>${Array.from({length:30},(_,i)=>`<th>${days[i%7]}<br>${i+1}</th>`).join('')}</tr>",
    "<div class=\"plt-t\">${esc(PLAN.title)}</div><table class=\"plt\"><colgroup><col style=\"width:17%\">${'<col>'.repeat(PLAN.n)}</colgroup><tr><th>Employé</th>${Array.from({length:PLAN.n},(_,i)=>`<th>${days[new Date(PLAN.y,PLAN.m,i+1).getDay()]}<br>${i+1}</th>`).join('')}</tr>")
rep("function sstHTML(){const L=Object.fromEntries(SST.leg.map(x=>[x[0],x]));",
    "function sstHTML(){const SST=LIVE.sst(st.per);const L=Object.fromEntries(SST.leg.map(x=>[x[0],x]));")
rep("<div class=\"plt-t\">CAMPUS ESSEC - 9516 — 2026</div><table class=\"plt\"><colgroup><col style=\"width:14%\">${'<col>'.repeat(52)}</colgroup>", "<div class=\"plt-t\">${esc(SST.title)}</div><table class=\"plt\"><colgroup><col style=\"width:14%\">${'<col>'.repeat(SST.nW)}</colgroup>")
rep("${Array.from({length:52},(_,i)=>`<th class=\"wk\">S${i+2}</th>`).join('')}", "${Array.from({length:SST.nW},(_,i)=>`<th class=\"wk\">S${i+1}</th>`).join('')}")
rep("Array.from({length:52},(_,i)=>m[i]?", "Array.from({length:SST.nW},(_,i)=>m[i]?")
# calcul des blocs
rep("function blockHTML(b){const ed=st.mode!=='preview';let inner='';", "function blockHTML(b){const ed=st.mode!=='preview';let inner='';if(b.src)LIVE.fill(b,st.per,FP(b));")
rep("const SRCDATA={", "const SRCDATA0={")
rep("st.src='GS_Devis';", "const SRCDATA=new Proxy({},{get:(_,n)=>{const c=LIVE.colsOf(n),D=(LIVE.DATA[n]||[]),dc=LIVE.SRC[n].date;return{cols:c,rows:D.slice().sort((x,y)=>(y[dc]||0)-(x[dc]||0)).slice(0,200).map(r=>c.map(k=>{const v=r[k];return v instanceof Date?LIVE.fd(v):v==null?'':typeof v==='number'?v.toLocaleString('fr-FR'):v})),n:D.length}}});\nst.src='GS_Devis';")
rep("const tplName=t=>String(t||'Page').replace(/\\s*[-–]\\s*novembre 2026/i,'')", "const tplName=t=>String(t||'Page').replace(new RegExp('\\\\s*[-–]\\\\s*'+PER[st.per][1]+'$','i'),'')")
rep("const tplBase=()=>SEED.map(p=>({n:tplName(tok(p.title)),src:'Rapport ESSEC',page:p}));", "const tplBase=()=>{const T={pages:clone(SEED)};SPEC(T);return T.pages.map(p=>({n:tplName(tok(p.title)),src:'Modèle SE3M',page:p}))};")
# menus
rep("<option disabled>── Fichiers ──</option><option>6 - Suivi des devis.xlsx</option>", "")
rep("<div class=\"card\">${SRCDATA[st.src].n} lignes · liste SharePoint lue en direct</div>", "<div class=\"card\">${SRCDATA[st.src].n} lignes · liste SharePoint lue en direct${LIVE.ERR[st.src]?'<br><b style=\"color:var(--dng)\">'+esc(LIVE.ERR[st.src])+'</b>':''}</div>")
rep("<label class=\"f\">Site du rapport<select><option>Ensemble immobilier</option></select></label><label class=\"chk\"><input type=\"checkbox\" checked> CAMPUS ESSEC (9516)</label><div class=\"hint\">2 360 lignes retenues sur 2 711.</div>",
    "<label class=\"f\">Site du rapport<select><option>Ensemble immobilier</option></select></label><label class=\"chk\"><input type=\"checkbox\" checked disabled> ${esc(LIVE.site)}</label><div class=\"hint\">${(LIVE.DATA.GS_Gmao_Corr||[]).length} DI · ${(LIVE.DATA.GS_Gmao_Prev||[]).length} O.E.P. · ${(LIVE.DATA.GS_Devis||[]).length} devis · ${(LIVE.DATA.GS_Entries||[]).length} événements.</div>")
rep("· Cumul : 01/01/2026 → 30/11/2026</div>", "· Cumul : ${LIVE.cumulTxt(st.per)}</div>")
rep("<label class=\"f\">Configuration<select><option>ESSEC – Rapport mensuel</option><option>— nouveau client —</option></select></label>",
    "<label class=\"f\">Configuration<select data-set=\"cfg\">${[LIVE.cfgName,...CFGS.filter(c=>c!==LIVE.cfgName)].map(c=>`<option>${esc(c)}</option>`).join('')}</select></label>")
rep("<select><option>CAMPUS ESSEC (prév. 1651 · corr. 2360)</option><option>VACHE NOIRE</option></select><div class=\"row\" style=\"margin-top:6px\"><button class=\"btn pri\" data-toast=\"Rapport de départ créé (2 pages modèle)\">Créer le rapport</button><button class=\"btn\" data-toast=\"Sites relus\">↻ Sites</button></div>",
    "<select><option>${esc(LIVE.site)} (prév. ${(LIVE.DATA.GS_Gmao_Prev||[]).length} · corr. ${(LIVE.DATA.GS_Gmao_Corr||[]).length})</option></select><div class=\"row\" style=\"margin-top:6px\"><button class=\"btn pri\" data-act=\"reset\">Créer le rapport</button><button class=\"btn\" data-act=\"pull\">↻ Sites</button></div>")
rep("data-toast=\"Suppression de config : à confirmer dans l'outil\"", "data-toast=\"Suppression d'une config : dans SharePoint (GS_StudioConfigs)\"")
rep("<button class=\"btn\" data-act=\"reset\">Réinitialiser la maquette</button><div class=\"hint\">Maquette de design : SharePoint, exports et imports sont simulés.</div>",
    "<button class=\"btn\" data-act=\"reset\">Réinitialiser la maquette</button><div class=\"hint\">Données lues en direct dans SharePoint (${esc(LIVE.site)}). Réinitialiser repart du modèle SE3M (Ctrl+Z pour annuler).</div>")
# inspecteur : vraies colonnes
rep("S('Catégorie','cat',b.cat,[[b.cat||'Catégorie',b.cat||'Catégorie']])+S('Valeur (vide = nombre de lignes)','val','',[['','— nombre de lignes —'],['m','Montant HT']])+S('Agrégat','agg','sum',",
    "S('Catégorie','cat',b.cat,OPTX(b,b.cat))+S('Valeur (vide = nombre de lignes)','val',b.val||'',[['','— nombre de lignes —'],...NUMC(b)])+S('Agrégat','agg',b.agg||'sum',")
rep("S('Axe X','xcol',b.xcol,[[b.xcol,b.xcol]])+S('Regroupement dates','gran','',", "S('Axe X','xcol',b.xcol,OPTX(b,b.xcol))+S('Regroupement dates','gran',b.gran||'',")
rep("<details><summary>Période et filtres du bloc</summary><div class=\"hint\" style=\"margin-top:6px\">Hérite de la page : ${PER[st.per][2]}, site 9516.</div></details>`}", "`+FILT(b)}")
rep("F('Valeur affichée (maquette)','value',b.value)+S('Source de ce bloc','src',b.src,SRCS)+S('Agrégat','agg',/%/.test(b.value)?'pct':'count',[['count','Nombre de lignes'],['sum','Somme'],['avg','Moyenne'],['pct','% de lignes = … (cases)']])+S('Comparer à','cmp',b.cmp||'',[['','Aucun'],['n1','N-1'],['n2','N-2']]);",
    "F('Valeur affichée (calculée)','value',b.value,'text','readonly')+S('Source de ce bloc','src',b.src,SRCS)+S('Agrégat','agg',b.agg||'count',[['count','Nombre de lignes'],['sum','Somme'],['avg','Moyenne'],['pct','% de lignes = … (cases)']])+(b.agg==='sum'||b.agg==='avg'?S('Colonne','col',b.col||'',[['','—'],...NUMC(b)])+F('Unité','unit',b.unit||''):'')+(b.agg==='pct'?F('Lignes comptées (ex. Etat = Archivé)','pct',b.pct||''):'')+S('Comparer à','cmp',b.cmp||'',[['','Aucun'],['n1','N-1'],['n2','N-2']])+FILT(b);")
rep("+F('Nombre de lignes max (vide = toutes)','max',b.max||'','number','min=\"1\"');", "+F('Nombre de lignes max (vide = toutes)','max',b.max||'','number','min=\"1\"')+FILT(b);")
rep("S('Site du planning','site','e',[['e','CAMPUS ESSEC - 9516']])", "S('Site du planning','site','e',[['e',LIVE.site]])")
rep("<br>Site : CAMPUS ESSEC (9516)<br>", "<br>Site : ${esc(LIVE.site)}<br>")
rep("$('#crumbC').textContent=R.client+' · 9516';return}", "$('#crumbC').textContent=R.client+(LIVE.code?' · '+LIVE.code:'');return}")
rep("$('#crumbC').textContent=R.client+' · 9516';", "$('#crumbC').textContent=R.client+(LIVE.code?' · '+LIVE.code:'');$('#crumbN').textContent=(LIVE.cfgName.split(' – ')[1]||LIVE.cfgName);$('#note').textContent=`Rapport ${LIVE.site} · ${PER[st.per][1]} · données SharePoint lues en direct.`;")
# séries N-1 calculées
rep("case'sadd':snap();b.series.push({name:'N-1',data:b.series[0].data.map(v=>Math.round(v*(.75+Math.random()*.4))),color:'#c9cfd6'});", "case'sadd':snap();b.series.push({name:'N-1',n1:true,agg:b.series[0].agg,col:b.series[0].col,color:'#c9cfd6'});")
rep("c.series.push({name:'N-1',data:c.series[0].data.map(v=>Math.round(v*(.75+Math.random()*.4))),color:'#c9cfd6'});", "c.series.push({name:'N-1',n1:true,agg:c.series[0].agg,col:c.series[0].col,color:'#c9cfd6'});")
rep("chart:{w:520,h:300,title:'Nouveau graphique',kind:'bar',", "chart:{w:520,h:300,title:'Nouveau graphique',kind:'bar',range:'cumul',")
# actions réelles
rep("case'reset':seed();try{localStorage.removeItem(LS)}catch(e){}HIST.length=0;FUT.length=0;st.page=2;st.sel=null;render();toast('Maquette réinitialisée');break;",
    "case'reset':snap();seed();st.page=0;st.sel=null;render();toast('Rapport repris du modèle SE3M (Ctrl+Z pour annuler)');break;")
rep("case'import':toast('Dans l\\'outil : choix d\\'un fichier Excel/CSV, puis détection des tableaux');break;", "case'import':toast('Import Excel/CSV : menu Données › Envoi GMAO ou Import historique de la plateforme');break;")
rep("case'reload':toast('Liste '+st.src+' relue sur SharePoint');break;", "case'reload':toast('Lecture de '+st.src+'…');LIVE.loadSrc(st.src).then(()=>{render();toast('Liste '+st.src+' relue sur SharePoint')});break;\n case'pull':toast('Lecture SharePoint…');Promise.all([LIVE.load(),LIVE.configs().then(c=>CFGS=c)]).then(()=>{render();toast('Données et configs relues')});break;")
rep("case'histo':toast('Import d\\'un ancien historique vers GS_Entries');break;", "case'histo':toast('Historique : menu Données › Import historique de la plateforme');break;")
rep("case'pdf':openPrev();toast('Dans l\\'outil : impression PDF de toutes les pages');break;", "case'pdf':printAll();break;")
rep("case'html':toast('Export HTML autonome : filtré sur le site du rapport, graphiques cliquables');break;", "case'html':exportHTML();break;")
rep("case'save':try{localStorage.setItem(LS,JSON.stringify(R))}catch(e){}st.dirty=false;$('#saveState').textContent='Enregistré à l\\'instant';$('#saveState').classList.remove('mod');toast('Enregistré (dans l\\'outil : liste GS_StudioConfigs)');break;",
    "case'save':R.per=st.per;$('#saveState').textContent='Enregistrement…';LIVE.saveCfg(R).then(()=>{st.dirty=false;$('#saveState').textContent='Enregistré à l\\'instant';$('#saveState').classList.remove('mod');toast('Enregistré dans GS_StudioConfigs : '+LIVE.cfgName)}).catch(e=>{$('#saveState').textContent='Modifié';toast('Non enregistré : '+e.message)});break;")
# commentaires : GS_StudioComments (par période)
rep("case'valider':{const c=p.blocks.find(x=>x.id===t.dataset.id);if(!c)return;snap();c.ok=!c.ok;repaintId(c);toast(c.ok?'Commentaire validé':'Validation retirée');break}",
    "case'valider':{const c=p.blocks.find(x=>x.id===t.dataset.id);if(!c)return;const el=$(`[data-com=\"${c.id}\"]`);if(el)c.html=el.innerText;c.ok=!c.ok;repaintId(c);LIVE.saveComment(st.per,c.id,c.html||'',!!c.ok).then(()=>toast(c.ok?'Commentaire validé':'Validation retirée')).catch(e=>toast('Commentaire non enregistré : '+e.message));break}")
rep("if(b&&b.html!==t.innerText){snap();b.html=t.innerText}}});", "if(b&&b.html!==t.innerText){b.html=t.innerText;LIVE.saveComment(st.per,b.id,b.html,!!b.ok).then(()=>toast('Commentaire enregistré')).catch(e=>toast('Commentaire non enregistré : '+e.message))}}});")
rep("if(d.set==='per'){st.per=t.value;render();return}", "if(d.set==='per'){st.per=t.value;loadComs().then(render);return}if(d.set==='cfg'){location.search='?cfg='+encodeURIComponent(t.value);return}")
rep("if(d.per){st.per=d.per;$$('.pop').forEach(p=>p.classList.remove('open'));render();", "if(d.per){st.per=d.per;$$('.pop').forEach(p=>p.classList.remove('open'));loadComs().then(render);")
# démarrage : config SharePoint + données réelles
rep("""st.rs=/[?&]rs=1/.test(location.search)||localStorage.getItem('se3m-big-role')==='"rs"';
if(st.rs){""", """st.rs=/[?&]rs=1/.test(location.search)||!!(LIVE.HOST&&LIVE.HOST.role==='rs');
boot().catch(e=>{const p=$('#page');p.innerHTML='<div class="pload" role="alert"><b>Rapport illisible</b><span></span><span>Rien n\\'a été modifié. L\\'enregistrement est bloqué.</span><button class="btn" style="align-self:flex-start">Réessayer</button></div>';p.querySelector('span').textContent=/failed to fetch|networkerror|load failed/i.test(e.message)?'Connexion à SharePoint impossible.':e.message;p.querySelector('button').onclick=()=>location.reload();document.querySelectorAll('[data-act=save]').forEach(b=>{b.disabled=true;b.style.opacity=.45});$('#saveState').textContent='Non lu';$('#saveState').classList.add('mod');$('#note').textContent=''});
async function boot(){
 $('#perLbl').textContent=PER[st.per][0]+' · '+PER[st.per][2];
 const [sp,cfg]=await Promise.all([LIVE.status(),LIVE.loadCfg(),LIVE.load(),LIVE.configs().then(c=>CFGS=c)]);
 $('#spWho').textContent=sp.connected?`Connecté : ${sp.user} (${sp.role})`:'Non connecté';$('[data-pop=spPop] .dot').style.background=sp.connected?'':'var(--dng)';
 if(cfg&&Array.isArray(cfg.pages)&&cfg.pages.every(p=>Array.isArray(p.blocks)&&p.blocks.every(b=>'l' in b))){R=cfg;if(cfg.per&&PER[cfg.per])st.per=cfg.per}
 else{seed();if(cfg)toast('Ancienne config du studio : rapport repris du modèle SE3M. Enregistrer remplacera l\\'ancienne.');
  if(LIVE.loc)R.pages.forEach(p=>p.blocks.forEach(b=>{if(b.src==='GS_Entries'||b.src==='GS_Gmao_Corr'||b.src==='GS_Gmao_Prev')b.where=(b.where||[]).concat('Localisation ~ '+LIVE.loc)}));
  if(LIVE.isNew)dirty()}
 R.pages.forEach(p=>p.blocks.forEach(b=>{if(!b.id)b.id=uid()}));
 await loadComs();
 if(st.rs){""")
rep(""" const ci=R.pages.findIndex(pg=>pg.blocks.some(x=>x.type==='com'));if(ci>=0){st.page=ci;render()}}
render();
""", """ const ci=R.pages.findIndex(pg=>pg.blocks.some(x=>x.type==='com'));if(ci>=0){st.page=ci;render()}}
 if(st.page>=R.pages.length)st.page=0;
 render()}
""")
# fonctions ajoutées (après les déclarations de base)
rep("const HIST=[],FUT=[];", r"""const HIST=[],FUT=[];
let CFGS=[];
const FP=b=>{const p=R.pages.find(pg=>pg.blocks.includes(b));return (p&&p.filters)||[]};
const OPTX=(b,v)=>{const c=LIVE.colsOf(b.src);const d=[...c.filter(x=>/^(Date|Créé le|Date prévue|Date de réalisation)$/.test(x)).map(x=>x+' (mois)'),...c.filter(x=>/^Localisation$/.test(x)).flatMap(x=>[x+' (niv. 1)',x+' (niv. 2)',x+' (niv. 3)'])];const all=[...c,...d];if(v&&!all.includes(v))all.unshift(v);return all.map(x=>[x,x])};
const NUMC=b=>{const r=(LIVE.DATA[b.src]||[])[0]||{};return LIVE.colsOf(b.src).filter(c=>typeof r[c]==='number'||/Montant|Temps|Durée/.test(c)).map(c=>[c,c])};
const FILT=b=>`<details><summary>Période et filtres du bloc</summary><div class="hint" style="margin-top:6px">Site ${esc(LIVE.site)} · filtres de la page appliqués.</div>${S('Période du bloc','range',b.range||'',[['','Période du rapport ('+PER[st.per][2]+')'],['cumul','Cumul depuis janvier'],['all','Toutes les données']])}<label class="f">Filtres (un par ligne : Col = a|b · Col != a · Col ~ texte)<textarea data-k="where" rows="3">${esc((Array.isArray(b.where)?b.where:String(b.where||'').split('\n')).filter(Boolean).join('\n'))}</textarea></label></details>`;
async function loadComs(){const C=await LIVE.comments(st.per);R&&R.pages.forEach(p=>p.blocks.forEach(b=>{if(b.type==='com'){const c=C[b.id];b.html=c?c.texte:'';b.ok=c?!!c.valide:false}}))}
function SPEC(T){const W={};
 const set=(i,f,o)=>{const b=T.pages[i]&&T.pages[i].blocks.filter(f);(b||[]).forEach(x=>Object.assign(x,o))};
 const ti=t=>b=>b.title===t,ty=t=>b=>b.type===t;
 T.pages.forEach(p=>p.blocks.forEach(b=>{if(b.type==='image'&&/Logo/.test(b.title||''))b.title='Logo client';if(b.type==='text'&&b.html)b.html=b.html.replace(', en date du 01/09/2025,','').replace("l'ESSEC","{{client}}").replace('le campus ESSEC','le site {{client}}')}));
 set(2,ti('Événements du mois'),{where:['Type = Fait marquant']});
 set(2,ti('% Archivé'),{agg:'pct',pct:'Etat = Archivé'});
 set(6,ty('table'),{where:['Type = Fait marquant']});
 set(7,ty('table'),{where:['Type = Astreinte']});
 const OK='Statut ~ accept|factur|sign|valid|command',ATT='Statut !~ accept|factur|sign|valid|command|annul|refus|brouillon';
 set(8,b=>b.src==='GS_Devis',{range:'cumul',where:[OK]});set(8,ti('Montant HT'),{agg:'sum',col:'Montant HT',unit:'€'});
 set(9,b=>b.src==='GS_Devis',{range:'cumul',where:[ATT]});set(9,ti('Montant HT'),{agg:'sum',col:'Montant HT',unit:'€'});
 set(10,ty('table'),{range:'cumul',where:['Type = Sous-traitant']});
 [12,14].forEach(i=>T.pages[i]&&T.pages[i].blocks.forEach(b=>{if(b.series)b.series.forEach(s=>{if(s.axis){s.agg='sum';s.col="Durée d'intervention effective"}});if(b.type==='table')b.max=10;if(i===14&&b.src)b.range='cumul'}));
 set(15,ty('chart'),{range:'cumul',where:['Catégorie de motif ~ evenement|évènement|événement']});
 set(16,ty('table'),{range:'all',where:['Etat !~ archiv|termin|clotur']});
 set(17,ti('O.E.P. terminées ce mois'),{agg:'pct',pct:'Etat ~ termin|clotur|realis|soleil'});
 set(17,ti('Heures de préventif réalisées'),{agg:'sum',col:'Temps réel'});
 set(17,ti('OEP par mois'),{range:'cumul'});
 T.pages[17]&&T.pages[17].blocks.forEach(b=>{if(b.series)b.series.forEach(s=>{if(/Temps/.test(s.name)){s.agg='sum';s.col='Temps réel'}})});
 return W}
function printAll(){const keep=st.page,mode=st.mode,sel=st.sel;st.sel=null;if(mode!=='preview')setMode('preview');const box=document.createElement('div');box.id='printAll';
 R.pages.forEach((p,i)=>{st.page=i;render();const c=$('#page').cloneNode(true);c.removeAttribute('id');box.appendChild(c)});
 st.page=keep;document.body.appendChild(box);const done=()=>{box.remove();if(mode!=='preview')setMode(mode);st.sel=sel;render();removeEventListener('afterprint',done)};addEventListener('afterprint',done);setTimeout(()=>window.print(),50)}
function exportHTML(){const keep=st.page,mode=st.mode;st.sel=null;if(mode!=='preview')setMode('preview');let h='';
 R.pages.forEach((p,i)=>{st.page=i;render();h+=$('#page').outerHTML.replace('id="page"','')});st.page=keep;setMode(mode);
 const css=[...document.querySelectorAll('style')].map(x=>x.textContent).join('\n');
 const doc=`<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(R.client)} – ${esc(PER[st.per][1])}</title><style>${css}\nbody{background:#eef1f4;padding:16px}.page{margin:0 auto 16px;max-width:1200px!important}</style></head><body class="preview">${h}</body></html>`;
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([doc],{type:'text/html'}));a.download=`${LIVE.cfgName} – ${PER[st.per][1]}.html`;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),4000);toast('Export HTML téléchargé')}""")
# impression : toutes les pages
rep("</style>\n\n</body>", """#printAll{display:none}
@media print{@page{size:A4 landscape;margin:0}body>*{display:none!important}body>#printAll{display:block!important}#printAll .page{width:100%!important;max-width:none!important;box-shadow:none;border-radius:0;break-after:page;page-break-after:always}html,body{background:#fff!important}}
</style>

</body>""")
# ---------- fonctions du premier outil (scripts/editor-plus.js) ----------
rep("if(b.src)LIVE.fill(b,st.per,FP(b));", "if(b.src&&b.mode!=='manual')fillBlock(b);")
i = s.index(" else if(b.type==='kpi'){const r="); j = s.index(" else if(b.type==='chart')inner=tt+")
s = s[:i] + " else if(b.type==='kpi')inner=kpiHTML(b);\n else if(b.type==='table')inner=tt+tableHTML(b);\n" + s[j:]
rep("function chartOpt(b){", "function chartOptBase(b){")
rep("c.setOption(chartOpt(b));CH[b.id]=c", "c.setOption(chartOpt(b));CH[b.id]=c;wireChart(b,c)")
rep("const all=[...c,...d];", "const all=[...c,...d,...levelCols(b.src).filter(x=>!d.includes(x))];")
i = s.index("<label class=\"chk\"><input type=\"checkbox\"> Figer"); j = s.index("<label class=\"chk\"><input type=\"checkbox\" data-set=\"footer\"")
s = s[:i] + "\x24{cumulUI()}\n " + s[j:]
rep("data-toast=\"Images allégées\"", "data-act=\"shrink\"")
rep("data-toast=\"Suppression d'une config : dans SharePoint (GS_StudioConfigs)\"", "data-act=\"delcfg\"")
rep(">Créer le rapport</button>", ">Repartir du modèle SE3M</button>")
rep(">Réinitialiser la maquette</button>", ">Repartir du modèle SE3M</button>")
rep("data-toast=\"Envoi GMAO : menu Données › Envoi GMAO de la plateforme\"", "data-act=\"envoi\"")
rep("data-toast=\"Déconnexion : depuis la plateforme (menu du compte)\"", "data-act=\"logout\"")
rep("</style>\n\n</body>", ".tb.man th,.tb.man td{min-width:40px;white-space:pre-wrap}.tb.man [contenteditable]:focus{outline:2px solid var(--blue)}body.preview .ch{cursor:pointer}\n</style>\n\n</body>")
PLUS = (pathlib.Path(__file__).resolve().parent / 'editor-plus.js').read_text(encoding='utf-8')
rep("\nboot().catch(", "\n" + PLUS + "\nboot().catch(")
OUT.write_text(s, encoding='utf-8')
print('OK', OUT, len(s))
