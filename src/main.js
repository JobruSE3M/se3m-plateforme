import { reports } from './views/reports.js';
import { editor } from './views/editor.js';
import './styles/app.css';
import { SP, WRITES } from './config.js';
import { createGraph } from './core/graph.js';
import { createStore } from './core/store.js';
import { createShell } from './ui/shell.js';
import { can } from './core/roles.js';
import { applyTheme } from './ui/theme.js';
import { esc, toast } from './ui/dom.js';
import { ic } from './ui/icons.js';
import { home } from './views/home.js';
import { admin } from './views/admin.js';
import { placeholder } from './views/placeholder.js';
import { newEvent } from './views/new-event.js';
import { planning, planningSst } from './views/planning.js';
import { coherence } from './views/coherence.js';
import { history } from './views/history.js';
import { gmao } from './views/gmao.js';
import { importHist } from './views/import.js';
import { ronde } from './views/ronde.js';
import { rondeQueue, brancher } from './core/ronde-queue.js';
import { conso } from './views/conso.js';
import { meterImport } from './views/meter-import.js';
import { metersData } from './views/meters-data.js';
import { synoptic } from './views/synoptic.js';
import { stock } from './views/stock.js';
import { tasks } from './views/tasks.js';
import { crImport } from './views/cr-import.js';
import { crSuivi } from './views/cr-suivi.js';

const demo = new URLSearchParams(location.search).has('demo');

function screen(html) {
  document.body.innerHTML = `<div class="login"><div class="card"><div class="brand"><img src="${import.meta.env.BASE_URL}symbole.png" alt="SE3M"><div><h1>Plateforme SE3M</h1></div></div>${html}</div></div>`;
}

async function start() {
  applyTheme();
  let graph, email, logout = () => {};

  if (demo) {
    const { createFakeGraphFetch } = await import('./core/fake-graph.js');
    const { DEMO_LISTS, DEMO_COLUMNS, DEMO_EMAIL } = await import('./core/demo-data.js');
    const fake = createFakeGraphFetch({ lists: DEMO_LISTS, columns: DEMO_COLUMNS, pageSize: 50 });
    graph = createGraph({ getToken: async () => 'demo', fetchImpl: fake.fetchImpl, ...SP, base: SP.graphBase, writesEnabled: true });
    const as = new URLSearchParams(location.search).get('as');
    email = ['ra', 'rs', 'tech'].includes(as) ? as + '.demo@se3m.fr' : DEMO_EMAIL; // ?demo=1&as=ra|rs|tech : aperçu d'un rôle
  } else {
    const auth = await import('./core/auth.js');
    let account = null;
    try {
      account = await auth.initAuth();
    } catch (e) {
      screen(`<div class="msg err">${ic('alert')}<div>Connexion Microsoft impossible : ${esc(e.errorCode || e.message)}</div></div><button class="btn pri" onclick="location.reload()">Réessayer</button>`);
      return;
    }
    if (!account) {
      screen(`<p>Connecte-toi avec ton compte Microsoft SE3M pour accéder à la gestion de site, au reporting et aux données.</p><button class="btn pri" id="go">Se connecter avec Microsoft</button>`);
      document.getElementById('go').onclick = () => auth.login();
      return;
    }
    graph = createGraph({ getToken: auth.getToken, ...SP, base: SP.graphBase, writesEnabled: WRITES.enabled });
    email = account.username;
    logout = () => auth.logout();
    // Studio intégré (Reporting › Éditeur, même origine) : il réutilise ce compte et ce jeton, pas de seconde connexion
    window.SE3M_HOST = { account: { username: account.username, name: account.name }, token: auth.getToken };
  }

  const store = createStore(graph, email, demo ? { enabled: true, sites: [], gmao: true } : WRITES);
  screen(`<p style="text-align:center">Chargement de tes droits…</p><div class="spin"></div><div class="lbar"></div>`);
  // les listes de l'Accueil partent pendant la lecture des droits (même requêtes, mises en cache)
  ['entries', 'planning', 'planningSst', 'stock', 'tasks'].forEach((k) => store.load(k).catch(() => {}));
  try {
    await store.boot();
  } catch (e) {
    screen(`<div class="msg err">${ic('alert')}<div><b>Lecture des listes SharePoint impossible.</b><br>${esc(e.message)}</div></div><p>Vérifie que ton compte a accès au site GestionDeSite, puis réessaie.</p><button class="btn pri" onclick="location.reload()">Réessayer</button>`);
    return;
  }

  const withGraph = (fn) => (ctx) => fn({ ...ctx, graph });
  createShell({
    store, demo, onLogout: logout,
    views: { 'home:dash': home, 'site:new': newEvent, 'site:plan': planning, 'site:sst': withGraph(planningSst), 'site:ronde': ronde, 'site:conso': conso, 'site:syno': synoptic, 'site:stock': stock, 'site:tasks': tasks, 'data:coh': coherence, 'data:hist': history, 'data:gmao': gmao, 'data:import': importHist, 'data:mimport': meterImport, 'data:meters': metersData, 'site:admin': withGraph(admin), 'rep:list': withGraph(reports), 'rep:edit': editor, 'cr:import': withGraph(crImport), 'cr:suivi': withGraph(crSuivi), placeholder },
  });
  brancher(rondeQueue(store), toast); // relevés de ronde gardés sans réseau
  // précharge les listes de l'Historique en arrière-plan, après le premier affichage
  if (can(store.role, 'data:hist', store.rights)) setTimeout(() => store.prefetch(['entries', 'devis', 'gmaoCorr', 'gmaoPrev', 'meters', 'readings']), 1500);
}

start();
