// Google sign-in in the browser. The access token lasts about an hour and is kept only in this
// browser; there is no refresh token and nothing is sent to our own server.

export const GOOGLE_CLIENT_ID = (import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined)?.trim() || '';

/** Only files this app created. The rest of the user's Drive stays out of reach. */
const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.file';
/** A hidden folder that only this app sees, for the user's own AI key. Asked for when they add one. */
const APP_DATA_SCOPE = 'https://www.googleapis.com/auth/drive.appdata';
const TOKEN_KEY = 'aicms.drive.token.v1';
const SCRIPT_URL = 'https://accounts.google.com/gsi/client';

export type SignInProblem = 'script' | 'popupBlocked' | 'cancelled' | 'denied';
export class SignInError extends Error { constructor(public problem: SignInProblem) { super(problem); } }

interface TokenResponse { access_token?: string; expires_in?: number | string; scope?: string; error?: string }
interface GoogleOAuth {
  initTokenClient: (config: {
    client_id: string; scope: string; prompt: string; login_hint?: string;
    callback: (r: TokenResponse) => void; error_callback: (e: { type: string }) => void;
  }) => { requestAccessToken: () => void };
}
const oauth = () => (window as { google?: { accounts?: { oauth2?: GoogleOAuth } } }).google?.accounts?.oauth2;

let loading: Promise<void> | null = null;
/** Load this ahead of the click: browsers only allow the sign-in window right after one. */
export const loadGoogleScript = () => loading ??= new Promise<void>((resolve, reject) => {
  const script = document.createElement('script');
  script.src = SCRIPT_URL;
  script.async = true;
  script.onload = () => resolve();
  script.onerror = () => { loading = null; script.remove(); reject(new SignInError('script')); };
  document.head.appendChild(script);
});

const storedToken = (): Token | null => {
  try {
    const t = JSON.parse(localStorage.getItem(TOKEN_KEY) ?? '{}');
    return typeof t.token === 'string' && t.expires > Date.now() ? t : null;
  } catch { return null; }
};
export const readToken = () => storedToken()?.token ?? null;
/** The token, if it also opens the app folder. */
export const readAppDataToken = () => { const t = storedToken(); return t?.appData ? t.token : null; };
export const clearToken = () => { try { localStorage.removeItem(TOKEN_KEY); } catch { /* storage unavailable */ } };
export const isTokenKey = (key: string | null) => key === TOKEN_KEY;

export interface Token { token: string; expires: number; appData?: boolean }
export const saveToken = (t: Token) => { try { localStorage.setItem(TOKEN_KEY, JSON.stringify(t)); } catch { /* storage unavailable */ } };

/**
 * Opens Google's window. With `email` it goes straight to that account, usually without any question.
 * Google adds what the user allowed earlier, so the app folder is only asked for once.
 */
export const requestToken = async (email?: string, appData = false): Promise<Token> => {
  if (!oauth()) await loadGoogleScript();
  const api = oauth();
  if (!api) throw new SignInError('script');
  return new Promise((resolve, reject) => api.initTokenClient({
    client_id: GOOGLE_CLIENT_ID,
    scope: appData ? `${DRIVE_SCOPE} ${APP_DATA_SCOPE}` : DRIVE_SCOPE,
    prompt: email ? '' : 'select_account',
    ...(email ? { login_hint: email } : {}),
    callback: r => {
      // The user can leave the Drive box unticked.
      const scopes = r.scope?.split(' ') ?? [];
      if (r.error || !r.access_token || !scopes.includes(DRIVE_SCOPE)) return reject(new SignInError('denied'));
      resolve({ token: r.access_token, expires: Date.now() + (Number(r.expires_in) || 3600) * 1000 - 60_000, appData: scopes.includes(APP_DATA_SCOPE) });
    },
    error_callback: e => reject(new SignInError(e.type === 'popup_failed_to_open' ? 'popupBlocked' : 'cancelled')),
  }).requestAccessToken());
};
