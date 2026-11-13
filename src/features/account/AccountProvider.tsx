'use client';

// The signed-in account on this device, and keeping its profile in sync (Course 1 step 4).
//
//  - Signing in comes back to the app with ?code=…; this finishes it, then puts the right profile
//    in front: the one already linked to the account here, the account's own profile (linked, or
//    brought to this phone), or asks which profile on this phone to put in the account.
//  - Sync runs on opening, on coming back to the app, when the connection returns, every five
//    minutes, after leaving a lesson, and on "Sync now". A failure never stops studying: the
//    saves wait in the outbox, and the count of them is shown.

import { usePathname, useRouter } from 'next/navigation';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { finishSignIn, readSession, signOut as endSession, startGoogleSignIn, validSession, type Session } from '@/services/auth';
import { CloudError, accountsEnabled, callCloud } from '@/services/cloud';
import { SyncError, SyncService, type Remote, type RemoteDoc } from '@/services/sync';
import type { LinkRow } from '@/storage/db';
import { deviceStore, useLearner } from '@/features/learner/LearnerProvider';

export const SYNC_EVERY_MS = 5 * 60_000;

export type AccountState =
  | 'off' // this copy of the app has no account service
  | 'signed-out'
  | 'checking'
  | 'choose-profile' // signed in; the account holds nothing yet: pick a profile on this phone
  | 'bring-here' // signed in; the account holds a profile that isn't on this phone
  | 'linked';

export interface Account {
  state: AccountState;
  email?: string;
  link?: LinkRow;
  /** The account's profile, when it holds one that isn't on this phone. */
  held?: { profile_id: string; name: string };
  syncing: boolean;
  /** Saves here not yet in the account (answers, plus changed settings, runs and tests). */
  pending: number;
  lastSyncedAt?: string;
  /** The last problem, in words; studying carries on regardless. */
  problem?: string;
  offline: boolean;
  /** The sign-in ended by itself (it could not be renewed), not by signing out. */
  lapsed: boolean;
  signIn: () => Promise<void>;
  signOut: () => Promise<void>;
  importProfile: (profileId: string) => Promise<void>;
  bringHere: () => Promise<void>;
  syncNow: () => Promise<void>;
}

const AccountContext = createContext<Account | null>(null);

let service: SyncService | null = null;
export function syncService(): SyncService {
  const { db, store } = deviceStore();
  service ??= new SyncService(db, store);
  return service;
}

/** The account service as the signed-in user; an expired sign-in is refreshed and the call tried once more. */
export function remoteForSession(): Remote {
  const call = async <T,>(fn: string, args: Record<string, unknown>): Promise<T> => {
    const s = await validSession();
    if (!s) throw new CloudError('denied', 'Sign in again to sync.');
    try {
      return await callCloud<T>(fn, args, { accessToken: s.accessToken });
    } catch (e) {
      if (!(e instanceof CloudError) || e.kind !== 'denied' || e.code !== 'PGRST303') throw e;
      const fresh = await validSession(Number.POSITIVE_INFINITY);
      if (!fresh) throw e;
      return callCloud<T>(fn, args, { accessToken: fresh.accessToken });
    }
  };
  return {
    myLearner: () => call('my_learner', {}),
    claim: (profileId, name) => call('claim_learner', { p_profile_id: profileId, p_name: name }),
    push: (events, docs) => call('push_changes', { p_events: events, p_docs: docs as RemoteDoc[] }),
    pull: (since, limit) => call('pull_changes', { p_since: since, p_limit: limit }),
  };
}

function words(e: unknown): string {
  if (e instanceof SyncError) return e.message;
  if (e instanceof CloudError) {
    if (e.code === '23505') return 'That profile is already kept in another account.';
    if (e.code === 'AL409') return 'This account already holds another profile.';
    return e.message;
  }
  return (e as Error)?.message ?? 'Something went wrong.';
}
const isOffline = (e: unknown) => e instanceof CloudError && (e.kind === 'offline' || e.kind === 'timeout' || e.kind === 'unavailable');

export function AccountProvider({ children }: { children: ReactNode }) {
  const learner = useLearner();
  const pathname = usePathname();
  const router = useRouter();
  // Signing in comes back to Settings (the address Supabase allows); once the profile is in place, go to Today.
  const toToday = useCallback(() => router.replace('/'), [router]);
  const [session, setSession] = useState<Session | null>(null);
  // 'checking' until the first look on this device, so the static page and the first render agree.
  const [state, setState] = useState<AccountState>('checking');
  const [link, setLink] = useState<LinkRow>();
  const [held, setHeld] = useState<{ profile_id: string; name: string }>();
  const [syncing, setSyncing] = useState(false);
  const [pending, setPending] = useState(0);
  const [problem, setProblem] = useState<string>();
  const [offline, setOffline] = useState(false);
  const [lapsed, setLapsed] = useState(false);
  const chooseRef = useRef(learner.choose);
  const refreshRef = useRef(learner.refresh);
  useEffect(() => {
    chooseRef.current = learner.choose;
    refreshRef.current = learner.refresh;
  });

  /** Where this signed-in account stands on this device. `justSignedIn`: put its profile in front. */
  const settle = useCallback(async (s: Session | null, justSignedIn = false) => {
    if (!accountsEnabled()) return setState('off');
    if (!s) {
      setLink(undefined);
      setHeld(undefined);
      return setState('signed-out');
    }
    const sync = syncService();
    const mine = await sync.linkForUser(s.user.id);
    if (mine) {
      setLink(mine);
      setState('linked');
      if (justSignedIn) {
        chooseRef.current(mine.profileId);
        toToday();
      }
      return;
    }
    try {
      const account = (await remoteForSession().myLearner()).learner;
      const { db } = deviceStore();
      if (account && (await db.profiles.get(account.profile_id))) {
        // The account's profile is already on this phone (e.g. signed out and in again): link it.
        const l = await sync.linkProfile(remoteForSession(), s.user, account.profile_id);
        setLink(l);
        setState('linked');
        chooseRef.current(l.profileId);
        if (justSignedIn) toToday();
      } else if (account) {
        setHeld(account);
        setState('bring-here');
      } else setState('choose-profile');
      setProblem(undefined);
    } catch (e) {
      setProblem(words(e));
      setOffline(isOffline(e));
      setState('choose-profile');
    }
  }, [toToday]);

  // On opening: finish a sign-in that just came back, else pick up the saved one.
  useEffect(() => {
    const open = async () => {
      if (!accountsEnabled()) return setState('off');
      const url = new URL(window.location.href);
      const code = url.searchParams.get('code');
      const failed = url.searchParams.get('error_description') ?? url.searchParams.get('error');
      if (code || failed) {
        for (const k of ['code', 'error', 'error_code', 'error_description', 'state']) url.searchParams.delete(k);
        window.history.replaceState(null, '', url.pathname + (url.search || '') + url.hash);
      }
      if (failed) setProblem(`Google sign-in didn’t finish: ${failed}`);
      if (code) {
        try {
          const s = await finishSignIn(code);
          setSession(s);
          await settle(s, true);
          return;
        } catch (e) {
          setProblem(words(e));
        }
      }
      const s = readSession();
      setSession(s);
      await settle(s);
    };
    const t = window.setTimeout(() => void open(), 0);
    return () => window.clearTimeout(t);
  }, [settle]);

  const countPending = useCallback(async (profileId?: string) => {
    const p = await (profileId ? syncService().pending(profileId) : Promise.resolve({ events: 0, docs: 0 }));
    setPending(p.events + p.docs);
  }, []);

  const busy = useRef(false);
  const syncNow = useCallback(async () => {
    if (!link || busy.current) return;
    busy.current = true;
    // The link as stored now (an earlier sync may have moved its place).
    const current = await syncService().link(link.profileId);
    setSyncing(true);
    try {
      if (!current) return;
      const r = await syncService().sync(remoteForSession(), link.profileId);
      setProblem(undefined);
      setOffline(false);
      const fresh = await syncService().link(link.profileId);
      if (fresh) setLink(fresh);
      if (r.changed) await refreshRef.current();
    } catch (e) {
      setOffline(isOffline(e));
      setProblem(isOffline(e) ? undefined : words(e));
      if (e instanceof CloudError && e.kind === 'denied' && !readSession()) {
        setLapsed(true);
        setSession(null);
        await settle(null);
      }
    } finally {
      busy.current = false;
      setSyncing(false);
      await countPending(link.profileId);
    }
  }, [link, countPending, settle]);

  // Keep the pending count honest: recount after every answer saved here.
  useEffect(() => {
    const t = window.setTimeout(() => void countPending(link?.profileId), 0);
    return () => window.clearTimeout(t);
  }, [link?.profileId, learner.events, countPending]);

  // When to sync: once linked, on coming back to the app, when the connection returns, every five
  // minutes, and on each change of screen (so leaving a lesson sends it).
  useEffect(() => {
    if (state !== 'linked') return;
    const first = window.setTimeout(() => void syncNow(), 0);
    const front = () => document.visibilityState === 'visible' && void syncNow();
    const online = () => void syncNow();
    document.addEventListener('visibilitychange', front);
    window.addEventListener('online', online);
    const timer = window.setInterval(() => void syncNow(), SYNC_EVERY_MS);
    return () => {
      document.removeEventListener('visibilitychange', front);
      window.removeEventListener('online', online);
      window.clearInterval(timer);
      window.clearTimeout(first);
    };
    // syncNow changes with the link; one schedule per linked state is enough.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state, link?.profileId]);
  useEffect(() => {
    if (state !== 'linked') return;
    const t = window.setTimeout(() => void syncNow(), 0);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);

  const value = useMemo<Account>(
    () => ({
      state,
      email: session?.user.email,
      link,
      held,
      syncing,
      pending,
      lastSyncedAt: link?.lastSyncedAt,
      problem,
      offline,
      lapsed,
      signIn: async () => {
        setProblem(undefined);
        try {
          await startGoogleSignIn('/settings/');
        } catch (e) {
          setProblem(words(e));
        }
      },
      signOut: async () => {
        setLapsed(false);
        await endSession();
        setSession(null);
        await settle(null);
      },
      importProfile: async (profileId) => {
        if (!session) return;
        setProblem(undefined);
        try {
          const l = await syncService().linkProfile(remoteForSession(), session.user, profileId);
          setLink(l);
          setState('linked');
          chooseRef.current(profileId);
          toToday();
        } catch (e) {
          setProblem(words(e));
        }
      },
      bringHere: async () => {
        if (!session) return;
        setProblem(undefined);
        setSyncing(true);
        try {
          const l = await syncService().adoptAccountProfile(remoteForSession(), session.user);
          setLink((await syncService().link(l.profileId)) ?? l);
          setHeld(undefined);
          setState('linked');
          chooseRef.current(l.profileId);
          await refreshRef.current();
          toToday();
        } catch (e) {
          setProblem(words(e));
          setOffline(isOffline(e));
        } finally {
          setSyncing(false);
        }
      },
      syncNow,
    }),
    [state, session, link, held, syncing, pending, problem, offline, lapsed, settle, syncNow, toToday],
  );
  return <AccountContext.Provider value={value}>{children}</AccountContext.Provider>;
}

export function useAccount(): Account {
  const a = useContext(AccountContext);
  if (!a) throw new Error('useAccount outside AccountProvider');
  return a;
}
