/* Connexion Microsoft unique pour toute l'app (MSAL navigateur, redirection : fiable sur mobile).
   Les jetons restent dans le cache MSAL ; l'app n'en stocke ni n'en journalise aucun. */
import { PublicClientApplication, InteractionRequiredAuthError } from '@azure/msal-browser';
import { MS } from '../config.js';

let app = null;
let account = null;

function redirectUri() {
  return location.origin + location.pathname;
}

export async function initAuth() {
  app = new PublicClientApplication({
    auth: {
      clientId: MS.clientId,
      authority: 'https://login.microsoftonline.com/' + MS.tenantId,
      redirectUri: redirectUri(),
      postLogoutRedirectUri: redirectUri(),
      navigateToLoginRequestUrl: false,
    },
    cache: { cacheLocation: 'localStorage' },
  });
  await app.initialize();
  const res = await app.handleRedirectPromise();
  account = (res && res.account) || app.getActiveAccount() || app.getAllAccounts()[0] || null;
  if (account) app.setActiveAccount(account);
  return account;
}

export function currentAccount() {
  return account;
}

export function login() {
  return app.loginRedirect({ scopes: MS.scopes, prompt: 'select_account' });
}

export function logout() {
  return app.logoutRedirect({ account });
}

// échecs de la lecture silencieuse (iframe bloquée, session expirée) : on repasse par la connexion
const SILENT_FAIL_CODES = ['monitor_window_timeout', 'monitor_window_error', 'timed_out', 'empty_window_error'];
const REDIRECT_TS_KEY = 'se3m_msal_redirect_ts';

let tokP = null;
export function getToken() {
  // une seule demande à la fois : évite « interaction_in_progress »
  if (!tokP) tokP = tokenOnce().finally(() => { tokP = null; });
  return tokP;
}

async function tokenOnce() {
  if (!account) throw new Error('Non connecté');
  try {
    const tok = (await app.acquireTokenSilent({ scopes: MS.scopes, account })).accessToken;
    try { sessionStorage.removeItem(REDIRECT_TS_KEY); } catch (e) { /* stockage indisponible */ }
    return tok;
  } catch (e) {
    const code = e && e.errorCode;
    const interaction = e instanceof InteractionRequiredAuthError || SILENT_FAIL_CODES.includes(code);
    if (interaction) {
      // garde anti-boucle : pas de nouvelle redirection dans les 30 s suivant la précédente
      let last = 0;
      try { last = Number(sessionStorage.getItem(REDIRECT_TS_KEY) || 0); } catch (e2) { /* ignoré */ }
      if (Date.now() - last < 30000) throw e;
      try { sessionStorage.setItem(REDIRECT_TS_KEY, String(Date.now())); } catch (e2) { /* ignoré */ }
      await app.acquireTokenRedirect({ scopes: MS.scopes, account });
      return new Promise(() => {}); // la page part en redirection
    }
    throw e;
  }
}
