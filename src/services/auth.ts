// Sign in with Google, through Supabase Auth (Course 1 step 4; decision log 2026-11-12).
//
// The PKCE flow, as supabase-js runs it, written out with fetch like services/cloud.ts:
//  1. startGoogleSignIn: make a random verifier, keep it on this device, and send the browser to
//     <supabase>/auth/v1/authorize?provider=google with the verifier's SHA-256 as the challenge.
//  2. Google, then Supabase, send the browser back to `returnTo` with ?code=…
//  3. finishSignIn: exchange the code and the verifier for a session (an access token for about an
//     hour, and a refresh token). Only this device's own verifier can finish its sign-in.
//  4. validSession: refreshes the access token shortly before it expires.
//
// The session is kept in localStorage under its own key: it is a sign-in, not study data, and is
// not part of backups. Tokens are never logged or shown.

import { CloudError, cloudConfig } from './cloud';

export interface Session {
  accessToken: string;
  refreshToken: string;
  /** Milliseconds since 1970. */
  expiresAt: number;
  user: { id: string; email: string };
}

const SESSION_KEY = 'arabic-learning:auth';
const VERIFIER_KEY = 'arabic-learning:auth-verifier';
const REFRESH_EARLY_MS = 60_000;

function read(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}
function write(key: string, value: string | null) {
  try {
    if (value === null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, value);
  } catch {
    /* storage blocked: the sign-in lasts until the page closes */
  }
}

const base64url = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

export async function pkceChallenge(verifier: string): Promise<string> {
  return base64url(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))));
}

export function readSession(): Session | null {
  const raw = read(SESSION_KEY);
  if (!raw) return null;
  try {
    const s = JSON.parse(raw) as Session;
    return s?.accessToken && s.refreshToken && s.user?.id ? s : null;
  } catch {
    return null;
  }
}

/** Goes to Google's sign-in (through Supabase). Comes back to `returnTo` on this site. */
export async function startGoogleSignIn(returnTo = '/settings/'): Promise<void> {
  const config = cloudConfig();
  if (!config) throw new CloudError('not-configured', 'This copy of the app has no account service.');
  const verifier = base64url(crypto.getRandomValues(new Uint8Array(48)));
  write(VERIFIER_KEY, verifier);
  const params = new URLSearchParams({
    provider: 'google',
    redirect_to: new URL(returnTo, window.location.origin).toString(),
    code_challenge: await pkceChallenge(verifier),
    code_challenge_method: 's256',
  });
  // Leaves the app for Google's sign-in on the account service (not a page of this site).
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination
  window.location.assign(`${config.url}/auth/v1/authorize?${params}`);
}

interface TokenAnswer {
  access_token: string;
  refresh_token: string;
  expires_in?: number;
  expires_at?: number;
  user?: { id: string; email?: string };
}

async function token(grant: 'pkce' | 'refresh_token', body: Record<string, string>): Promise<Session> {
  const config = cloudConfig();
  if (!config) throw new CloudError('not-configured', 'This copy of the app has no account service.');
  let response: Response;
  try {
    response = await fetch(`${config.url}/auth/v1/token?grant_type=${grant}`, {
      method: 'POST',
      cache: 'no-store',
      headers: { apikey: config.key, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  } catch {
    throw new CloudError('offline', 'The sign-in service could not be reached. Check the connection and try again.');
  }
  const answer = (await response.json().catch(() => null)) as TokenAnswer | null;
  if (!response.ok || !answer?.access_token || !answer.user?.id) {
    if (response.status >= 500) throw new CloudError('unavailable', 'The sign-in service is busy or down. Try again in a minute.');
    throw new CloudError('denied', grant === 'pkce' ? 'That sign-in could not be finished. Try signing in again.' : 'Your sign-in has expired. Sign in again.');
  }
  const expiresAt = answer.expires_at ? answer.expires_at * 1000 : Date.now() + (answer.expires_in ?? 3600) * 1000;
  return { accessToken: answer.access_token, refreshToken: answer.refresh_token, expiresAt, user: { id: answer.user.id, email: answer.user.email ?? '' } };
}

/** Step 3: exchanges the code Google's sign-in came back with. Only once, and only on the device that started it. */
export async function finishSignIn(code: string): Promise<Session> {
  const verifier = read(VERIFIER_KEY);
  if (!verifier) throw new CloudError('denied', 'This sign-in was started on another device or browser. Start it again here.');
  const session = await token('pkce', { auth_code: code, code_verifier: verifier });
  write(VERIFIER_KEY, null);
  write(SESSION_KEY, JSON.stringify(session));
  return session;
}

let refreshing: Promise<Session | null> | null = null;

/**
 * The signed-in session with an access token that is still good, refreshing it if needed; null when
 * signed out. Offline, a session that can't be refreshed yet is kept (the next try refreshes it);
 * a refresh the service refuses signs this device out.
 */
export async function validSession(now = Date.now()): Promise<Session | null> {
  const s = readSession();
  if (!s) return null;
  if (s.expiresAt - REFRESH_EARLY_MS > now) return s;
  refreshing ??= token('refresh_token', { refresh_token: s.refreshToken })
    .then((fresh) => {
      write(SESSION_KEY, JSON.stringify(fresh));
      return fresh;
    })
    .catch((e: unknown) => {
      if (e instanceof CloudError && e.kind === 'denied') {
        write(SESSION_KEY, null);
        return null;
      }
      return s;
    })
    .finally(() => {
      refreshing = null;
    });
  return refreshing;
}

/** Signs this device out. Study data and the account's copy are untouched; unsent saves wait for the next sign-in. */
export async function signOut(): Promise<void> {
  const s = readSession();
  write(SESSION_KEY, null);
  const config = cloudConfig();
  if (!s || !config) return;
  await fetch(`${config.url}/auth/v1/logout?scope=local`, { method: 'POST', headers: { apikey: config.key, Authorization: `Bearer ${s.accessToken}` } }).catch(() => undefined);
}
