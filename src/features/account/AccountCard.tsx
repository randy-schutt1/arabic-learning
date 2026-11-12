'use client';

// Settings → Account (Course 1 step 4): sign in with Google, choose which profile on this phone goes
// into the account (or bring the account's profile here), and see what is waiting to sync.

import { useEffect, useState } from 'react';
import { Card } from '@/components/ui';
import type { LinkRow } from '@/storage/db';
import { deviceStore, useLearner } from '@/features/learner/LearnerProvider';
import { useAccount } from './AccountProvider';

function GoogleMark() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden>
      <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.6 5.4 2.7 13.3l7.9 6.2C12.5 13.7 17.8 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.1 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.4c-.5 2.9-2.2 5.3-4.6 6.9l7.2 5.6c4.2-3.9 7.1-9.6 7.1-17z" />
      <path fill="#FBBC05" d="M10.6 28.5c-.5-1.4-.8-2.9-.8-4.5s.3-3.1.8-4.5l-7.9-6.2C1 16.6 0 20.2 0 24s1 7.4 2.7 10.7l7.9-6.2z" />
      <path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.2-5.6c-2 1.4-4.7 2.3-8.7 2.3-6.2 0-11.5-4.2-13.4-9.9l-7.9 6.2C6.6 42.6 14.6 48 24 48z" />
    </svg>
  );
}

export function SignInButton({ label = 'Sign in with Google' }: { label?: string }) {
  const a = useAccount();
  const [going, setGoing] = useState(false);
  return (
    <button
      type="button"
      data-action="google-sign-in"
      disabled={going}
      onClick={() => {
        setGoing(true);
        void a.signIn().finally(() => setGoing(false));
      }}
      className="inline-flex min-h-12 w-full items-center justify-center gap-3 rounded-xl border border-line bg-surface px-5 font-medium disabled:opacity-50"
    >
      <GoogleMark />
      {label}
    </button>
  );
}

const ago = (iso?: string) => {
  if (!iso) return '';
  const mins = Math.round((Date.now() - Date.parse(iso)) / 60_000);
  return mins < 1 ? 'just now' : mins < 60 ? `${mins} min ago` : new Date(iso).toLocaleString(undefined, { weekday: 'short', hour: 'numeric', minute: '2-digit' });
};

/** "N saves waiting to sync", or that everything is in the account. Shown in Settings and, when something waits, on Today. */
export function SyncLine({ compact = false }: { compact?: boolean }) {
  const a = useAccount();
  if (a.state !== 'linked') return null;
  if (compact && !a.pending) return null;
  const text = a.syncing
    ? 'Syncing…'
    : a.pending
      ? `${a.pending} ${a.pending === 1 ? 'save' : 'saves'} waiting to go to your account${a.offline ? ': they go when you’re back online. Your progress is safe on this phone.' : '.'}`
      : `Everything is in your account${a.lastSyncedAt ? ` · synced ${ago(a.lastSyncedAt)}` : ''}.`;
  return (
    <p className={`text-[15px] ${a.pending ? '' : 'text-muted'}`} data-testid="sync-status" data-pending={a.pending} data-offline={a.offline ? 'yes' : 'no'} role="status">
      {text}
    </p>
  );
}

export function AccountCard() {
  const a = useAccount();
  const l = useLearner();
  const [links, setLinks] = useState<LinkRow[]>([]);
  const [pick, setPick] = useState<string>();
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    void deviceStore().db.links.toArray().then(setLinks);
  }, [a.state, a.link]);
  if (a.state === 'off') return null;

  const run = (work: () => Promise<void>) => {
    setBusy(true);
    void work().finally(() => setBusy(false));
  };
  const free = l.profiles.filter((p) => !links.some((k) => k.profileId === p.id));
  const chosen = pick ?? (free.find((p) => p.id === l.profile?.id) ?? free[0])?.id;

  return (
    <Card className="mb-4">
      <div data-testid="account" data-state={a.state}>
        <h2 className="font-serif text-xl font-semibold">Your account</h2>
        {a.state === 'checking' ? <p className="mt-2 text-muted">Checking your account…</p> : null}

        {a.state === 'signed-out' ? (
          <>
            <p className="mt-2 text-muted">Sign in with Google to keep your progress in your own account, safe if this phone is lost, and on any phone or computer you use. Each person signs in with their own Google account.</p>
            <div className="mt-4">
              <SignInButton />
            </div>
          </>
        ) : null}

        {a.state === 'choose-profile' ? (
          <>
            <p className="mt-2 text-[15px]" data-testid="account-email">
              Signed in as {a.email}.
            </p>
            {free.length ? (
              <fieldset className="mt-4">
                <legend className="mb-2">Which profile on this phone is yours? Its progress goes into your account.</legend>
                <div className="flex flex-col gap-2">
                  {free.map((p) => (
                    <label key={p.id} className={`flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border px-4 ${chosen === p.id ? 'border-accent ring-2 ring-accent' : 'border-line'}`}>
                      <input type="radio" name="account-profile" value={p.id} checked={chosen === p.id} onChange={() => setPick(p.id)} className="sr-only" />
                      <span aria-hidden className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 ${chosen === p.id ? 'border-accent' : 'border-line'}`}>
                        {chosen === p.id ? <span className="h-2.5 w-2.5 rounded-full bg-accent" /> : null}
                      </span>
                      {p.name}
                    </label>
                  ))}
                </div>
                <button type="button" data-action="import-profile" disabled={!chosen || busy} onClick={() => chosen && run(() => a.importProfile(chosen))} className="mt-4 min-h-12 w-full rounded-xl bg-accent font-medium text-accent-ink disabled:opacity-50">
                  Put {free.find((p) => p.id === chosen)?.name ?? 'it'} in my account
                </button>
              </fieldset>
            ) : (
              <form
                className="mt-4 flex flex-col gap-3"
                onSubmit={(e) => {
                  e.preventDefault();
                  run(async () => {
                    const p = await deviceStore().store.createProfile(name);
                    await a.importProfile(p.id);
                    await l.refresh();
                  });
                }}
              >
                <label className="flex flex-col gap-1 text-[15px]">
                  Your name, to start your profile
                  <input value={name} onChange={(e) => setName(e.target.value)} autoComplete="given-name" maxLength={40} className="min-h-12 rounded-lg border border-line bg-surface px-3 text-[17px]" />
                </label>
                <button type="submit" disabled={!name.trim() || busy} className="min-h-12 rounded-xl bg-accent font-medium text-accent-ink disabled:opacity-40">
                  Start
                </button>
              </form>
            )}
          </>
        ) : null}

        {a.state === 'bring-here' && a.held ? (
          <>
            <p className="mt-2 text-[15px]" data-testid="account-email">
              Signed in as {a.email}.
            </p>
            <p className="mt-2">
              Your account holds <strong>{a.held.name}</strong>&rsquo;s progress. Bring it to this phone to carry on where you left off.
            </p>
            <button type="button" data-action="bring-here" disabled={busy || a.syncing} onClick={() => run(a.bringHere)} className="mt-4 min-h-12 w-full rounded-xl bg-accent font-medium text-accent-ink disabled:opacity-50">
              {a.syncing ? 'Bringing it here…' : 'Bring my progress here'}
            </button>
          </>
        ) : null}

        {a.state === 'linked' && a.link ? (
          <>
            <p className="mt-2 text-[15px]" data-testid="account-email">
              Signed in as {a.email}. Your account keeps <strong>{l.profiles.find((p) => p.id === a.link!.profileId)?.name ?? 'your profile'}</strong>.
            </p>
            {l.profile && l.profile.id !== a.link.profileId ? (
              <p className="mt-2 text-[15px] text-muted">You&rsquo;re studying as {l.profile.name} right now; only {l.profiles.find((p) => p.id === a.link!.profileId)?.name}&rsquo;s progress syncs with this account.</p>
            ) : null}
            <div className="mt-3">
              <SyncLine />
            </div>
            <div className="mt-4 grid grid-cols-2 gap-3">
              <button type="button" data-action="sync-now" disabled={a.syncing} onClick={() => void a.syncNow()} className="min-h-12 rounded-xl border border-accent font-medium text-accent disabled:opacity-50">
                Sync now
              </button>
              <button type="button" data-action="sign-out" onClick={() => void a.signOut()} className="min-h-12 rounded-xl border border-line">
                Sign out
              </button>
            </div>
          </>
        ) : null}

        {a.state !== 'signed-out' && a.state !== 'linked' && a.state !== 'checking' ? (
          <button type="button" data-action="sign-out" onClick={() => void a.signOut()} className="mt-3 min-h-12 w-full rounded-xl px-5 text-muted underline-offset-4 hover:underline">
            Sign out
          </button>
        ) : null}

        {a.problem ? (
          <p role="alert" className="mt-4 rounded-xl border border-wrong bg-wrong-wash p-3 text-[15px]" data-testid="account-problem">
            {a.problem}
          </p>
        ) : null}
      </div>
    </Card>
  );
}
