// Calls to the arabic_learning schema in the owner's Supabase project, through its API (POST
// /rest/v1/rpc/<function>). Adapted from apps/quran-class-mastery/src/services/cloud.ts.
//
// Only the publishable key is in the bundle (public by design; security.md § 1). Access is the
// teacher code in the "x-al-teacher" header, checked by the database's own rules
// (supabase/migrations). Every failure is a CloudError the screen can explain; nothing is ever
// shown as saved unless the database answered that it was.

export const SCHEMA = 'arabic_learning';
export const TEACHER_HEADER = 'x-al-teacher';
const TIMEOUT_MS = 15_000;

export type CloudErrorKind = 'not-configured' | 'offline' | 'timeout' | 'denied' | 'unavailable' | 'rejected';

export class CloudError extends Error {
  constructor(
    readonly kind: CloudErrorKind,
    message: string,
    readonly code?: string,
  ) {
    super(message);
    this.name = 'CloudError';
  }
}

export interface CloudConfig {
  url: string;
  key: string;
}

/** Where the database is, or null when this build has none configured. */
export function cloudConfig(): CloudConfig | null {
  // Browser tests point the app at a stand-in database with this.
  const override = typeof window === 'undefined' ? undefined : (window as unknown as { __alCloud?: Partial<CloudConfig> }).__alCloud;
  const url = (override?.url ?? process.env.NEXT_PUBLIC_SUPABASE_URL ?? '').trim().replace(/\/+$/, '');
  const key = (override?.key ?? process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? '').trim();
  if (!/^https?:\/\/[^/]+$/.test(url) || !key) return null;
  return { url, key };
}

/**
 * Browser tests that aren't about accounts switch the sign-in screen off with this key in local
 * storage (playwright.config.ts, scripts/check-live-update.mjs). The account tests leave it unset.
 */
export const TESTS_WITHOUT_ACCOUNTS = 'arabic-learning:test-without-accounts';

/** Whether this copy of the app asks each person to sign in (Course 1 step 4). Browser only. */
export function accountsEnabled(): boolean {
  if (!cloudConfig()) return false;
  try {
    return window.localStorage.getItem(TESTS_WITHOUT_ACCOUNTS) !== '1';
  } catch {
    return true;
  }
}

/**
 * Calls a function of the arabic_learning schema. `as`: a teacher code (sent in its header, as the
 * anon role), or a signed-in learner's access token (as the authenticated role; Course 1 step 4).
 */
export async function callCloud<T>(fn: string, args: Record<string, unknown>, as: string | { accessToken: string }): Promise<T> {
  const config = cloudConfig();
  const signedIn = typeof as === 'object';
  if (!config) throw new CloudError('not-configured', signedIn ? 'This copy of the app has no account service.' : 'This copy of the app has no database to send reviews to.');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  let response: Response;
  let text: string;
  try {
    response = await fetch(`${config.url}/rest/v1/rpc/${fn}`, {
      method: 'POST',
      cache: 'no-store',
      headers: {
        apikey: config.key,
        Authorization: `Bearer ${signedIn ? as.accessToken : config.key}`,
        'Content-Type': 'application/json',
        'Content-Profile': SCHEMA,
        'Accept-Profile': SCHEMA,
        ...(signedIn ? {} : { [TEACHER_HEADER]: as }),
      },
      body: JSON.stringify(args),
      signal: controller.signal,
    });
    text = await response.text();
  } catch {
    if (controller.signal.aborted) throw new CloudError('timeout', 'The database did not answer in time.');
    throw new CloudError('offline', 'The database could not be reached. Check the connection and try again.');
  } finally {
    clearTimeout(timer);
  }
  let body: unknown = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = null;
  }
  if (response.ok) return body as T;
  const code = (body as { code?: string } | null)?.code;
  const detail = (body as { message?: string } | null)?.message ?? `HTTP ${response.status}`;
  if (response.status === 401 && signedIn) throw new CloudError('denied', 'Your sign-in has expired. Sign in again.', code ?? 'PGRST303');
  if (code === '42501') throw new CloudError('denied', signedIn ? 'Your account refused this. Sign in again.' : 'This teacher code is not accepted.', code);
  if (response.status >= 500 || response.status === 429 || response.status === 408) throw new CloudError('unavailable', 'The database is busy or down. Try again in a minute.', code);
  throw new CloudError('rejected', detail, code);
}
