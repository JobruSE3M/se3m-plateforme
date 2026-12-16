/* ===== Fonctions reprises du premier outil (inséré par scripts/build-editor.py, ne pas modifier index.html) ===== */
/* filtrage au clic, seuils de couleur, séries libres, jauge, tableaux, saisie libre, fichiers importés, boutons réparés */
const fmtFr=v=>(Math.round(v*100)/100).toLocaleString('fr-FR');
const numOf=s=>parseFloat(String(s??'').replace(/\s/g,'').replace(',','.'));
const getP=(o,p)=>p.split('.').reduce((x,k)=>x==null?x:x[k],o);
function setP(o,p,v){const k=p.split('.'),last=k.pop();const t=k.reduce((x,i)=>x[i]||(x[i]={}),o);if(v===undefined||v==='')delete t[last];else t[last]=v}

/* ---------- sources importées, réglages du rapport ---------- */
function syncFiles(){if(!R)return;Object.entries(R.files||{}).forEach(([n,f])=>{if(!LIVE.SRC[n])LIVE.addFile(n,f);if(!SRCS.some(x=>x[0]===n))SRCS.push([n,n])});LIVE.setOptions(R)}
const srcNames=()=>SRCS.map(x=>x[0]);
function levelCols(src){return(R&&R.levels||[]).filter(l=>l.src===src).map(l=>`${l.col} (niv. ${l.n})`)}

/* ---------- filtrage au clic (Aperçu) ---------- */
const hlOn=()=>st.hl&&st.mode==='preview'&&st.hl.page===st.page?st.hl:null;
function fillBlock(b){const h=hlOn();LIVE.fill(b,st.per,FP(b),h?{src:h.src,from:h.from,pred:LIVE.pred(h.col,h.keys)}:null)}
function clearHl(){if(!st.hl)return false;st.hl=null;render();return true}
function clickChart(b,p){if(st.mode!=='preview'||!b.src||b.kind==='gauge')return;let col,keys;
 if(b.kind==='pie'){col=b.cat||LIVE.colsOf(b.src)[0];keys=[p.name];
  if(p.name==='Autres'&&b.topN)keys=b.data.slice().sort((a,c)=>c[1]-a[1]).slice(b.topN).map(x=>x[0])}
 else{const x=b.xcol||LIVE.colsOf(b.src)[0],k=(b.keys||[])[p.dataIndex];if(k==null)return;col=/^\d{4}-\d{2}$/.test(k)&&!/\(mois\)$/.test(x)?x+' (mois)':x;keys=[k]}
 const h=hlOn();st.hl=h&&h.from===b.id&&h.keys.join('|')===keys.join('|')?null:{page:st.page,from:b.id,src:b.src,col,keys,label:p.name};render()}
function wireChart(b,c){if(!c||!c.on)return;c.on('click',p=>clickChart(b,p));const z=c.getZr&&c.getZr();if(z)z.on('click',e=>{if(!e.target)clearHl()})}
window.addEventListener('keydown',e=>{if(e.key==='Escape'&&hlOn()){e.stopImmediatePropagation();clearHl()}},true);
window.addEventListener('beforeprint',()=>{clearHl()});
$('#page').addEventListener('click',e=>{if(st.mode==='preview'&&e.target.isConnected&&!e.target.closest('.ch,button,[contenteditable]'))clearHl()});

/* ---------- graphiques ---------- */
const dim=(v,o=.25)=>({value:v,itemStyle:{opacity:o}});
function chartOpt(b){const fs=Math.max(8,$('#page').clientWidth/115),h=hlOn(),source=h&&h.from===b.id;
 if(b.kind==='gauge'){const col=LIVE.ruleColor(b.rules,b.gval)||b.color||'#2e6fe8';
  return{animation:false,series:[{type:'gauge',min:b.min??0,max:b.max??100,progress:{show:true,width:fs*1.3,itemStyle:{color:col}},axisLine:{lineStyle:{width:fs*1.3}},axisLabel:{fontSize:fs*.7,distance:fs*1.6},axisTick:{show:false},splitLine:{show:false},pointer:{show:false},detail:{fontSize:fs*1.8,offsetCenter:[0,'10%'],color:col,formatter:v=>fmtFr(v)+(b.unit?' '+b.unit:'')},data:[{value:b.gval}]}]}}
 if(b.kind==='pie'){const data=b.hl?b.data.map(([k])=>[k,b.hl[k]]).filter(x=>x[1]):b.data;
  const o=chartOptBase({...b,data});if(source)o.series[0].data=o.series[0].data.map(d=>h.keys.includes(d.name)||d.name==='Autres'&&h.label==='Autres'?d:{...d,itemStyle:{opacity:.3}});return o}
 const o=chartOptBase(b),out=[];
 b.series.forEach((s,i)=>{const e=o.series[i],type=s.type||b.stype||'bar';e.type=type==='area'?'line':type;e.smooth=!!b.smooth;if(type==='area')e.areaStyle={opacity:.25};
  if(b.stack&&(type==='bar'||type==='area'))e.stack='pile'+(s.axis||0);
  e.label={...e.label,show:s.labels??b.labels!==false,formatter:p=>fmtFr(+p.value)+(s.axis&&/Durée|Temps|Heure/i.test(s.col||'')?' h':'')};
  const color=e.itemStyle.color;
  const data=(s.data||[]).map((v,k)=>{const rc=LIVE.ruleColor(b.rules,v),off=source&&!h.keys.includes(b.keys[k]);return rc||off?{value:v,itemStyle:{color:rc||color,opacity:off?.3:1}}:v});
  e.data=data;
  if(!s.hl){out.push(e);return}
  /* sélection venue d'un autre graphique : la part concernée en couleur sur le total estompé */
  if(s.agg==='avg'){out.push({...e,data:s.hl});return}
  if(e.type==='bar'){const stack=b.stack?e.stack:'part'+i;out.push({...e,stack,data:s.hl,label:{...e.label,position:'inside'}},{...e,stack,label:{show:false},data:s.data.map((v,k)=>dim(Math.max(0,Math.round((v-s.hl[k])*100)/100)))})}
  else out.push({...e,data:s.hl},{...e,label:{show:false},lineStyle:{type:'dashed',opacity:.35},areaStyle:undefined,data:s.data.map(v=>dim(v))})});
 o.series=out;
 const set=(ax,name,min,max)=>{if(name){ax.name=name;ax.nameTextStyle={fontSize:fs*.8}}if(min!=null)ax.min=min;if(max!=null)ax.max=max};
 set(o.yAxis[0],b.ytitle,b.ymin,b.ymax);set(o.yAxis[1],b.y2title,b.y2min,b.y2max);
 if(b.xtitle){o.xAxis.name=b.xtitle;o.xAxis.nameLocation='middle';o.xAxis.nameGap=fs*(b.x.length>8?5:2.2);o.grid.bottom+=fs*1.4}
 if(b.ytitle||b.y2title)o.grid.top+=fs*1.2;
 return o}

/* ---------- chiffres clés et tableaux ---------- */
function kpiHTML(b){const v=numOf(b.value),c=LIVE.ruleColor(b.rules,v)||(b.rule&&v<b.rule?'#c0101e':b.color||'#1c2430');
 return`<div class="kl">${esc(tok(b.title))}</div><div class="big" style="color:${c}">${esc(b.value)}</div>${b.sub?`<div class="kl">${esc(b.sub)}</div>`:''}${b.selected&&st.hl?`<div class="kl">▸ Sélection : ${esc(st.hl.label)}</div>`:''}`}
function manualHTML(b){const ed=st.mode==='build',head=b.header!==false;
 return`<div class="tw"><table class="tb man">${b.cells.map((r,i)=>`<tr>${r.map((v,j)=>{const tag=head&&!i?'th':'td';return`<${tag} data-cell="${i},${j}"${ed?' contenteditable="true"':''}>${esc(tok(v))}</${tag}>`}).join('')}</tr>`).join('')}</table></div>`}
function tableHTML(b){if(b.mode==='manual')return manualHTML(b);
 const all=b.outCols||b.cols,cols=all.filter(c=>!(b.hide||[]).includes(c)),idx=cols.map(c=>all.indexOf(c)),n=b.max?b.max:b.rows.length,names=b.colNames||{};
 const style=(c,v)=>{if(b.ruleCol&&b.ruleCol!==c)return'';if(!b.ruleCol&&!/^\s*-?[\d\s]+([.,]\d+)?\s*(€|%|h)?$/.test(v))return'';const col=LIVE.ruleColor(b.rules,numOf(v));return col?` style="color:${col};font-weight:600"`:''};
 const rows=b.rows.slice(0,n);
 return`<div class="tw"><table class="tb"><thead><tr>${cols.map(c=>`<th>${esc(names[c]||c)}</th>`).join('')}</tr></thead><tbody>${rows.map((r,k)=>`<tr${b.marks&&!b.marks[k]?' style="opacity:.28"':''}>${idx.map((i,j)=>`<td title="${esc(r[i])}"${style(cols[j],r[i])}>${esc(r[i])}</td>`).join('')}</tr>`).join('')}</tbody></table></div><div class="tcount">${rows.length} ligne(s)</div>`}

/* ---------- réglages des blocs ---------- */
const P=(l,p,v,t='text',x='')=>`<label class="f">${l}<input type="${t}" data-p="${p}"${t==='number'?' data-t="num"':''} value="${esc(v??'')}" ${x}></label>`;
const Q=(l,p,v,o,x='')=>`<label class="f">${l}<select data-p="${p}" ${x}>${o.map(([a,b])=>`<option value="${esc(a)}"${String(a)===String(v??'')?' selected':''}>${esc(b)}</option>`).join('')}</select></label>`;
const K=(l,p,v)=>`<label class="chk"><input type="checkbox" data-p="${p}" ${v?'checked':''}> ${l}</label>`;
const AGGS=[['count','Nombre'],['sum','Somme'],['avg','Moyenne']];
const colOpts=(b,v)=>[...OPTX(b,v)];
function seriesCard(b,s,i){const p='series.'+i+'.';return`<div class="card" style="margin:6px 0">
 ${P('Nom dans la légende',p+'name',s.name)}${Q('Colonne',p+'col',s.col||'',[['','— nombre de lignes —'],...NUMC(b)])}${s.col?Q('Agrégat',p+'agg',s.agg||'sum',AGGS):''}
 <div class="row">${Q('Forme',p+'type',s.type||b.stype||'bar',[['bar','Barres'],['line','Courbe'],['area','Aire'],['scatter','Points']])}${Q('Axe',p+'axis',s.axis||0,[['0','Gauche'],['1','Droit']],'data-t="num"')}</div>
 ${P('Couleur',p+'color',s.color||(i?'#f59e0b':(b.color||'#2e6fe8')),'color')}${Q('Comparer à',p+'cmp',s.n1?'1':s.cmp||'',[['','Aucune (période affichée)'],['1','Année N-1'],['2','Année N-2']])}${K('Cumuler',p+'cum',s.cum)}
 ${b.series.length>1?`<button class="btn" style="color:var(--dng)" data-act="sdel" data-i="${i}">Retirer la série</button>`:''}</div>`}
function chartData(b){let h=F('Titre','title',b.title)+Q('Source de ce bloc','src',b.src,SRCS)+Q('Type de graphique','kind',b.kind,[['bar','Courbes / barres / aires / points'],['pie','Camembert / donut'],['gauge','Jauge']]);
 if(b.kind==='pie')h+=Q('Catégorie','cat',b.cat,colOpts(b,b.cat))+Q('Valeur (vide = nombre de lignes)','val',b.val||'',[['','— nombre de lignes —'],...NUMC(b)])+Q('Agrégat','agg',b.agg||'sum',AGGS)+P('Top N (reste = « Autres »)','topN',b.topN,'number','min="1"');
 else if(b.kind==='gauge')h+=Q('Valeur (vide = nombre de lignes)','val',b.val||'',[['','— nombre de lignes —'],...NUMC(b)])+Q('Agrégat','agg',b.agg||'sum',AGGS)+`<div class="row">${P('Min','min',b.min??0,'number')}${P('Max','max',b.max??100,'number')}</div>`+P('Unité','unit',b.unit);
 else h+=Q('Axe X','xcol',b.xcol,colOpts(b,b.xcol))+Q('Regroupement dates','gran',b.gran||'',[['','Aucun'],['m','Mois']])+`<div><div class="k">Séries (superposables)</div>${b.series.map((s,i)=>seriesCard(b,s,i)).join('')}<button class="ghost" data-act="serie">+ Série</button></div>`;
 return h+FILT(b)}
function tableData(b){const manual=b.mode==='manual';let h=F('Titre','title',b.title)+Q('Type de tableau','mode',b.mode||'',[['','Données d\'une source'],['manual','Saisie libre (synthèses, astreintes, suivis)']]);
 if(manual)return h+`<div class="row"><button class="btn" data-act="rowadd">+ Ligne</button><button class="btn" data-act="rowdel">− Ligne</button></div><div class="row"><button class="btn" data-act="coladd2">+ Colonne</button><button class="btn" data-act="coldel2">− Colonne</button></div>${K('Première ligne = en-tête','header',b.header!==false)}<div class="hint">En mode Construire, clique dans une case pour l'écrire.</div>`;
 const src=[...LIVE.colsOf(b.src),...levelCols(b.src)],list=[...(b.cols||[]),...src.filter(c=>!(b.cols||[]).includes(c))];
 const shown=c=>(b.cols||[]).includes(c)&&!(b.hide||[]).includes(c),names=b.colNames||{};
 h+=Q('Source de ce bloc','src',b.src,SRCS)+`<div><div class="k">Colonnes (cocher, renommer, ordonner)</div>${list.map(c=>`<div class="card row" style="margin:3px 0;padding:5px 6px;flex-wrap:nowrap"><input type="checkbox" data-pcol="${esc(c)}" aria-label="Afficher ${esc(c)}" ${shown(c)?'checked':''}><input type="text" data-name="${esc(c)}" aria-label="Titre de la colonne ${esc(c)}" value="${esc(names[c]||c)}" style="flex:1"><button class="btn ic" data-act="colup" data-c="${esc(c)}" aria-label="Monter">↑</button><button class="btn ic" data-act="coldown" data-c="${esc(c)}" aria-label="Descendre">↓</button></div>`).join('')}</div>`;
 const opts=[['','— aucun —'],...src.map(c=>[c,c])];
 h+=Q('Regrouper par','groupBy',b.groupBy||'',opts);
 if(b.groupBy)h+=Q('Puis par','groupBy2',b.groupBy2||'',opts)+K('Ajouter une colonne « Nombre »','addCount',b.addCount)+Q('Colonnes chiffrées du groupe','agg',b.agg||'sum',[['sum','Somme'],['avg','Moyenne'],['count','Nombre']]);
 h+=`<div class="row">${Q('Trier par','sortCol',b.sortCol||'',[['','— ordre normal —'],...(b.outCols||b.cols||[]).map(c=>[c,names[c]||c])])}${Q('Sens','sortDir',b.sortDir||'asc',[['asc','Croissant'],['desc','Décroissant']])}</div>`;
 return h+P('Nombre de lignes max (vide = toutes)','max',b.max,'number','min="1"')+FILT(b)}
function rulesUI(b){const r=b.rules||[];return`<details${r.length?' open':''}><summary>Couleurs automatiques (seuils)</summary><div class="hint">La 1re règle qui correspond gagne.</div>
 ${r.map((x,i)=>`<div class="card" style="margin:4px 0"><div class="row">${Q('Si','rules.'+i+'.op',x.op,[['<','<'],['<=','≤'],['>','>'],['>=','≥'],['between','entre']])}${P('Valeur','rules.'+i+'.v',x.v,'number')}${x.op==='between'?P('et','rules.'+i+'.v2',x.v2,'number'):''}</div><div class="row">${P('Couleur','rules.'+i+'.color',x.color,'color')}<button class="btn ic" data-act="ruledel" data-i="${i}" aria-label="Retirer la règle">✕</button></div></div>`).join('')}
 <div class="row"><button class="btn" data-act="ruleadd">+ Règle</button><button class="btn" data-act="rulemodel">Modèle rouge / orange / vert</button></div>
 ${b.type==='table'?Q('Colonne concernée','ruleCol',b.ruleCol||'',[['','Tous les nombres'],...(b.outCols||b.cols||[]).map(c=>[c,c])]):''}</details>`}
{const data0=INS.data,view0=INS.view;
 INS.data=b=>b.type==='chart'?chartData(b):b.type==='table'?tableData(b):data0(b);
 INS.view=b=>{let h=view0(b);
  if(b.type==='chart'&&b.kind==='gauge')h='';
  else if(b.type==='chart'&&b.kind!=='pie')h+=K('Empiler les barres / aires','stack',b.stack)+K('Courbes lissées','smooth',b.smooth)+`<div class="row">${P('Y min','ymin',b.ymin,'number')}${P('Y max','ymax',b.ymax,'number')}</div><div class="row">${P('Axe droit min','y2min',b.y2min,'number')}${P('Axe droit max','y2max',b.y2max,'number')}</div>`+P('Titre axe X','xtitle',b.xtitle)+P('Titre axe droit','y2title',b.y2title);
  return['chart','kpi','table'].includes(b.type)&&b.mode!=='manual'&&b.kind!=='pie'?h+rulesUI(b):h}}

/* ---------- menus Données et Rapport ---------- */
function formatsUI(){const f=(R.formats||{})[st.src]||{};return`<details><summary>Formats des colonnes (dans les tableaux)</summary>${LIVE.colsOf(st.src).map(c=>`<label class="f">${esc(c)}<select data-fmt="${esc(c)}">${[['','Automatique'],['num','Nombre'],['eur','Montant €'],['dur','Durée (heures)'],['pct','Pourcentage'],['date','Date jj/mm/aaaa'],['text','Texte']].map(([a,b])=>`<option value="${a}"${a===(f[c]||'')?' selected':''}>${b}</option>`).join('')}</select></label>`).join('')}</details>`}
function levelsUI(){return`<details><summary>Niveaux d'une colonne</summary><div class="hint" style="margin:6px 0">Découpe « A, B, C » : le niveau 2 donne B.</div>${(R.levels||[]).map((l,i)=>l.src===st.src?`<div class="card row"><span style="flex:1">${esc(l.col)} (niv. ${l.n})</span><button class="btn ic" data-act="lvldel" data-i="${i}" aria-label="Retirer">✕</button></div>`:'').join('')}<div class="row" style="margin-top:6px"><select id="lvcol" style="flex:1">${LIVE.colsOf(st.src).map(c=>`<option${c==='Localisation'?' selected':''}>${esc(c)}</option>`).join('')}</select><input type="number" id="lvn" value="2" min="1" max="9" style="width:56px" aria-label="Niveau"><button class="btn" data-act="lvladd">Ajouter</button></div></details>`}
MENUS.data=()=>{if(!srcNames().includes(st.src))st.src='GS_Devis';const file=(R.files||{})[st.src];return`<h2>Données</h2><label class="f">Source principale<select data-set="src">${srcNames().map(x=>`<option${x===st.src?' selected':''}>${esc(x)}</option>`).join('')}</select></label>
 <label class="btn" style="justify-content:center">⬆ Importer Excel / CSV<input type="file" accept=".xlsx,.xls,.csv" data-xlsx="1" hidden></label>
 <div class="row">${file?'<button class="btn" data-act="filedel" style="color:var(--dng)">Retirer ce fichier</button>':'<button class="btn" data-act="reload">↻ Relire</button>'}<button class="btn" data-act="histo">📥 Historique</button><button class="btn" data-act="envoi">📤 Envoi GMAO</button></div>
 <div class="card">${SRCDATA[st.src].n} lignes · ${file?'fichier importé, enregistré avec le rapport':'liste SharePoint lue en direct'}${LIVE.ERR[st.src]?'<br><b style="color:var(--dng)">'+esc(LIVE.ERR[st.src])+'</b>':''}</div>${formatsUI()}${levelsUI()}`};
function cumulUI(){const M=['janvier','février','mars','avril','mai','juin','juillet','août','septembre','octobre','novembre','décembre'];
 return`<label class="chk"><input type="checkbox" data-ref="1" ${R.refDate?'checked':''}> Figer la date de référence${R.refDate?' ('+R.refDate.split('-').reverse().join('/')+')':''}</label>
 <label class="f">Début du cumul<select data-cum="1">${M.map((m,i)=>`<option value="${i}"${i===+(R.cumStart||0)?' selected':''}>1er ${m}</option>`).join('')}</select></label>`}

/* ---------- boutons ---------- */
function redo2(msg){render();if(msg)toast(msg)}
const newManual=()=>[['Colonne 1','Colonne 2'],['',''],['','']];
async function shrinkImages(){const list=R.pages.flatMap(p=>p.blocks).filter(b=>b.img&&b.img.length>150000);if(!list.length)return toast('Aucune image lourde dans ce rapport');
 snap();let saved=0;
 for(const b of list){const im=new Image();await new Promise((ok,ko)=>{im.onload=ok;im.onerror=ko;im.src=b.img}).catch(()=>{});if(!im.width)continue;
  const k=Math.min(1,1200/Math.max(im.width,im.height)),c=document.createElement('canvas');c.width=Math.round(im.width*k);c.height=Math.round(im.height*k);c.getContext('2d').drawImage(im,0,0,c.width,c.height);
  const out=c.toDataURL('image/webp',.85);if(out.length<b.img.length){saved+=b.img.length-out.length;b.img=out}}
 redo2(saved?'Images allégées : '+Math.round(saved/1024)+' Ko gagnés':'Images déjà au plus léger')}
function goHost(hash){try{if(LIVE.HOST){window.parent.location.hash=hash;return}}catch(e){}toast('Ouvre la plateforme pour y accéder')}
const PLUS={
 serie:(b)=>{snap();b.series.push({name:'Série '+(b.series.length+1),type:'line'});redo2()},
 ruleadd:(b)=>{snap();(b.rules=b.rules||[]).push({op:'<',v:80,color:'#dc2626'});redo2()},
 rulemodel:(b)=>{snap();b.rules=[{op:'<',v:80,color:'#dc2626'},{op:'between',v:80,v2:90,color:'#f59e0b'},{op:'>',v:90,color:'#16a34a'}];redo2()},
 ruledel:(b,t)=>{snap();b.rules.splice(+t.dataset.i,1);redo2()},
 colup:(b,t)=>moveCol(b,t.dataset.c,-1),coldown:(b,t)=>moveCol(b,t.dataset.c,1),
 rowadd:(b)=>{snap();b.cells.push(b.cells[0].map(()=>''));redo2()},
 rowdel:(b)=>{if(b.cells.length<2)return;snap();b.cells.pop();redo2()},
 coladd2:(b)=>{snap();b.cells.forEach(r=>r.push(''));redo2()},
 coldel2:(b)=>{if(b.cells[0].length<2)return;snap();b.cells.forEach(r=>r.pop());redo2()},
 lvladd:()=>{const col=$('#lvcol').value,n=Math.max(1,Math.min(9,+$('#lvn').value||1));if((R.levels||[]).some(l=>l.src===st.src&&l.col===col&&l.n===n))return toast('Ce niveau existe déjà');snap();(R.levels=R.levels||[]).push({src:st.src,col,n});redo2(`Colonne « ${col} (niv. ${n}) » ajoutée aux listes de colonnes`)},
 lvldel:(b,t)=>{snap();R.levels.splice(+t.dataset.i,1);redo2()},
 filedel:()=>{if(R.pages.some(p=>p.blocks.some(x=>x.src===st.src)))return toast('Des blocs utilisent ce fichier : change leur source d\'abord');snap();delete R.files[st.src];SRCS.splice(SRCS.findIndex(x=>x[0]===st.src),1);st.src='GS_Devis';redo2('Fichier retiré du rapport')},
 envoi:()=>goHost('#/data/gmao'),histo:()=>goHost('#/data/import'),
 logout:()=>{const x=LIVE.HOST&&window.parent.document.getElementById('logout');if(x)x.click();else toast('Déconnexion : depuis le menu du compte')},
 shrink:()=>shrinkImages(),
 delcfg:()=>{if(!confirm(`Supprimer définitivement le rapport « ${LIVE.cfgName} » de SharePoint ?`))return;LIVE.deleteCfg().then(()=>{st.dirty=false;$('#saveState').textContent='Supprimé';toast('Rapport supprimé de GS_StudioConfigs');goHost('#/rep/list')}).catch(e=>toast('Non supprimé : '+e.message))}
};
function moveCol(b,c,d){if(!b.cols.includes(c))return toast('Coche la colonne avant de la déplacer');const i=b.cols.indexOf(c),j=i+d;if(j<0||j>=b.cols.length)return;snap();[b.cols[i],b.cols[j]]=[b.cols[j],b.cols[i]];redo2()}
{const act0=act;act=(a,t)=>{if(PLUS[a])return PLUS[a](cur(),t);return act0(a,t)}}
{const mode0=setMode;setMode=m=>{st.hl=null;mode0(m)}}
{const print0=printAll,html0=exportHTML;printAll=()=>{st.hl=null;print0()};exportHTML=()=>{st.hl=null;html0()}}
{const render0=render;render=()=>{syncFiles();render0()}}
{const coms0=loadComs;loadComs=()=>{syncFiles();return coms0()}}

/* ---------- saisie des réglages ---------- */
function applyP(b,path,v){
 if(path==='mode'){b.mode=v||undefined;if(v==='manual'&&!b.cells)b.cells=newManual();return}
 if(path==='src'){b.src=v;['cols','hide','colNames','groupBy','groupBy2','sortCol','ruleCol','outCols','rows','cat','val','col','xcol','keys'].forEach(k=>delete b[k]);if(b.type==='chart')b.series=[{name:'Nombre'}];return}
 if(path==='kind'){b.kind=v;if(v!=='pie'&&v!=='gauge'&&!b.series)b.series=[{name:'Nombre'}];return}
 setP(b,path,v);
 const m=/^series\.(\d+)\.(\w+)$/.exec(path);if(m){const s=b.series[+m[1]];if(m[2]==='col'){if(v){s.agg=s.agg||'sum';if(/^(Nombre|Série \d+|DI)$/.test(s.name||''))s.name=v}else delete s.agg}if(m[2]==='cmp'){delete s.n1}}}
const valueOf=t=>t.type==='checkbox'?t.checked:t.dataset.t==='num'?(t.value===''?undefined:+t.value):t.value;
let typingP=null;
document.addEventListener('input',e=>{const t=e.target,d=t.dataset,b=cur();if(!b||d.p===undefined||t.type==='checkbox'||t.tagName==='SELECT')return;
 if(!typingP)snap();else clearTimeout(typingP);typingP=setTimeout(()=>typingP=null,800);applyP(b,d.p,valueOf(t));dirty();repaint()});
document.addEventListener('change',e=>{const t=e.target,d=t.dataset,b=cur();
 if(d.fmt!==undefined){snap();R.formats=R.formats||{};const f=R.formats[st.src]||(R.formats[st.src]={});if(t.value)f[d.fmt]=t.value;else delete f[d.fmt];render();return}
 if(d.ref){snap();if(t.checked){const n=new Date();R.refDate=`${n.getFullYear()}-${String(n.getMonth()+1).padStart(2,'0')}-${String(n.getDate()).padStart(2,'0')}`}else delete R.refDate;syncFiles();loadComs().then(render);return}
 if(d.cum){snap();R.cumStart=+t.value;render();return}
 if(d.xlsx){importFile(t.files[0]);t.value='';return}
 if(!b)return;
 if(d.p!==undefined){if(t.type!=='checkbox'&&t.tagName!=='SELECT')return;snap();applyP(b,d.p,valueOf(t));repaint();renderInsp();return}
 if(d.pcol!==undefined){snap();const hide=new Set(b.hide||[]);if(t.checked){if(!b.cols.includes(d.pcol))b.cols.push(d.pcol);hide.delete(d.pcol)}else hide.add(d.pcol);b.hide=[...hide];repaint();renderInsp();return}
 if(d.name!==undefined){snap();const n=b.colNames||(b.colNames={});if(!t.value||t.value===d.name)delete n[d.name];else n[d.name]=t.value;repaint();return}});
/* saisie directe dans un tableau libre */
document.addEventListener('focusout',e=>{const t=e.target,d=t.dataset;if(!d||d.cell===undefined)return;const el=t.closest('.pb');const b=el&&page().blocks.find(x=>x.id===el.dataset.b);if(!b)return;const[i,j]=d.cell.split(',').map(Number),v=t.innerText.replace(/\n+$/,'');if(b.cells[i][j]!==v){snap();b.cells[i][j]=v}});

/* ---------- import Excel / CSV ---------- */
function loadXlsx(){return window.XLSX?Promise.resolve():new Promise((ok,ko)=>{const s=document.createElement('script');s.src='../studio/vendor/xlsx.full.min.js';s.onload=ok;s.onerror=()=>ko(new Error('lecteur Excel non chargé'));document.head.appendChild(s)})}
async function importFile(f){if(!f)return;try{await loadXlsx();
  const wb=XLSX.read(new Uint8Array(await f.arrayBuffer()),{type:'array',cellDates:true,...(/\.csv$/i.test(f.name)?{codepage:65001}:{})});
  const file=LIVE.parseSheet(XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]],{header:1,raw:true,defval:null,blankrows:false}));
  if(!file.rows.length)return toast('Fichier vide ou illisible');
  if(JSON.stringify(file).length>900000)return toast('Fichier trop volumineux pour être enregistré avec le rapport : réduis les lignes ou les colonnes');
  const name='Fichier : '+f.name.replace(/\.[^.]+$/,'');snap();(R.files=R.files||{})[name]={cols:file.cols,dates:file.dates,rows:file.rows};delete LIVE.SRC[name];syncFiles();st.src=name;render();
  toast(`${file.rows.length} lignes importées${file.truncated?' (limite atteinte)':''}`)}catch(e){toast('Import impossible : '+e.message)}}

/* ---------- image glissée sur un bloc ---------- */
const imgBlock=e=>{const el=e.target.closest&&e.target.closest('.pb'),b=el&&page().blocks.find(x=>x.id===el.dataset.b);return st.mode==='build'&&b&&b.type==='image'?b:null};
$('#page').addEventListener('dragover',e=>{if(imgBlock(e))e.preventDefault()});
$('#page').addEventListener('drop',e=>{const b=imgBlock(e),f=e.dataTransfer.files[0];if(!b||!f||!f.type.startsWith('image/'))return;e.preventDefault();const r=new FileReader();r.onload=()=>{snap();b.img=r.result;render()};r.readAsDataURL(f)});
