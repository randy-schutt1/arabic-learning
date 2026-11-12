'use client';

// The learner on this device: one database, one progress store over the approved content, and
// the profile that is studying. Each person keeps their own profile (one per phone is the usual
// case; a shared device lists several). The view is recomputed whenever the screen changes or
// the app comes back to the front, so Today and Path always reflect the last answer saved.

import { usePathname } from 'next/navigation';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { approvedBundle } from '@/content/source';
import { toDomainBundle } from '@/content/types';
import { buildIndex, type ContentIndex, type ItemMemory, type LearnerEvent } from '@/domain';
import { ProgressStore } from '@/services/progress';
import { AppDB, StorageError, type AttemptRow, type ProfileRow, type SettingsRow } from '@/storage/db';
import { learnerView, type LearnerView } from './view';

const CURRENT = 'arabic-learning:profile';
const BUILD = process.env.NEXT_PUBLIC_BUILD ?? 'development';

let shared: { db: AppDB; store: ProgressStore; index: ContentIndex } | null = null;
/** The device's database and store, made once. */
export function deviceStore() {
  if (!shared) {
    const db = new AppDB();
    const index = buildIndex(toDomainBundle(approvedBundle));
    shared = { db, index, store: new ProgressStore({ db, index, contentVersion: BUILD }) };
  }
  return shared;
}

export const localDay = (t: number) => new Date(t).toLocaleDateString('en-CA');

type Status = 'loading' | 'no-profile' | 'choose' | 'ready' | 'error';

interface Learner {
  status: Status;
  error?: string;
  profiles: ProfileRow[];
  profile?: ProfileRow;
  settings?: SettingsRow;
  events: LearnerEvent[];
  memory: Map<string, ItemMemory>;
  /** Unit test attempts (the Foundations checkpoint); a pass opens the next unit. */
  attempts: AttemptRow[];
  view?: LearnerView;
  now: number;
  refresh: () => Promise<void>;
  choose: (profileId: string) => void;
  create: (name: string, goal: SettingsRow['dailyGoalMinutes']) => Promise<void>;
  updateSettings: (patch: Partial<Omit<SettingsRow, 'profileId' | 'updatedAt'>>) => Promise<void>;
}

const LearnerContext = createContext<Learner | null>(null);

function readCurrent(): string | null {
  try {
    return window.localStorage.getItem(CURRENT);
  } catch {
    return null;
  }
}
function writeCurrent(id: string) {
  try {
    window.localStorage.setItem(CURRENT, id);
  } catch {
    /* the choice lasts until the page closes */
  }
}

export function LearnerProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [state, setState] = useState<Omit<Learner, 'refresh' | 'choose' | 'create' | 'updateSettings'>>({ status: 'loading', profiles: [], events: [], memory: new Map(), attempts: [], now: 0 });
  const [chosen, setChosen] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const { store, index } = deviceStore();
      const profiles = await store.listProfiles();
      const wanted = chosen ?? readCurrent();
      const profile = profiles.find((p) => p.id === wanted) ?? (profiles.length === 1 ? profiles[0] : undefined);
      if (!profile) {
        setState((s) => ({ ...s, status: profiles.length ? 'choose' : 'no-profile', profiles, profile: undefined, view: undefined }));
        return;
      }
      const [settings, events, memory, attempts] = await Promise.all([store.getSettings(profile.id), store.events(profile.id), store.memory(profile.id), store.listAttempts(profile.id)]);
      const now = Date.now();
      const view = learnerView({ bundle: approvedBundle, index, events, memory, attempts, now, dayOf: localDay });
      setState({ status: 'ready', profiles, profile, settings, events, memory, attempts, view, now });
    } catch (e) {
      setState((s) => ({ ...s, status: 'error', error: e instanceof StorageError ? e.message : 'This device’s storage could not be opened.' }));
    }
  }, [chosen]);

  useEffect(() => {
    void refresh();
  }, [refresh, pathname]);

  useEffect(() => {
    const again = () => document.visibilityState === 'visible' && void refresh();
    document.addEventListener('visibilitychange', again);
    return () => document.removeEventListener('visibilitychange', again);
  }, [refresh]);

  const choose = useCallback((id: string) => {
    writeCurrent(id);
    setChosen(id);
  }, []);

  const create = useCallback(
    async (name: string, goal: SettingsRow['dailyGoalMinutes']) => {
      const p = await deviceStore().store.createProfile(name, goal);
      choose(p.id);
    },
    [choose],
  );

  const updateSettings = useCallback(
    async (patch: Partial<Omit<SettingsRow, 'profileId' | 'updatedAt'>>) => {
      if (!state.profile) return;
      await deviceStore().store.updateSettings(state.profile.id, patch);
      await refresh();
    },
    [state.profile, refresh],
  );

  const value = useMemo(() => ({ ...state, refresh, choose, create, updateSettings }), [state, refresh, choose, create, updateSettings]);
  return <LearnerContext.Provider value={value}>{children}</LearnerContext.Provider>;
}

export function useLearner(): Learner {
  const l = useContext(LearnerContext);
  if (!l) throw new Error('useLearner outside LearnerProvider');
  return l;
}
