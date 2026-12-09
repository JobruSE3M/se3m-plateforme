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

let tokP = null;
export function getToken() {
  // une seule demande à la fois : évite « interaction_in_progress »
  if (!tokP) tokP = tokenOnce().finally(() => { tokP = null; });
  return tokP;
}

async function tokenOnce() {
  if (!account) throw new Error('Non connecté');
  try {
    return (await app.acquireTokenSilent({ scopes: MS.scopes, account })).accessToken;
  } catch (e) {
    if (e instanceof InteractionRequiredAuthError) {
      await app.acquireTokenRedirect({ scopes: MS.scopes, account });
      return new Promise(() => {}); // la page part en redirection
    }
    throw e;
  }
}
