'use client';

// The sign-in screen (Course 1 step 4). When this copy of the app has accounts, nothing else shows
// until the person has signed in with Google and their profile is in their account: first the
// sign-in, then (once) which profile on this phone is theirs, or bringing their account's profile
// here. Copies without an account service ('off') go straight to the app.

import { usePathname } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import type { LinkRow, SettingsRow } from '@/storage/db';
import { deviceStore, useLearner } from '@/features/learner/LearnerProvider';
import { BackupCard } from '@/features/learner/SettingsCards';
import { useLatestBuild } from '@/components/use-latest-build';
import { SignInButton } from './AccountCard';
import { useAccount } from './AccountProvider';

const GOALS: SettingsRow['dailyGoalMinutes'][] = [10, 15, 20];
/** Lessons, practice and tests: a sign-in that ends by itself there waits until the person leaves. */
const inFocus = (pathname: string) => pathname.startsWith('/lesson') || pathname.startsWith('/practice') || pathname.startsWith('/checkpoint');

export function AccountGate({ children }: { children: ReactNode }) {
  // Keeping the open copy current runs here, so the sign-in screen gets new builds too.
  useLatestBuild();
  const a = useAccount();
  const pathname = usePathname() ?? '/';
  // The design gallery (/design/, not in production builds) shows components only, no learner data.
  if (a.state === 'off' || a.state === 'linked' || pathname.startsWith('/design')) return <>{children}</>;
  if (a.state === 'signed-out' && a.lapsed && inFocus(pathname)) return <>{children}</>;
  return (
    <div className="flex min-h-dvh flex-col" data-testid="account" data-state={a.state}>
      <header className="flex items-center gap-3 px-5 pt-[max(env(safe-area-inset-top),1.25rem)]">
        <span aria-hidden className="ar flex h-10 w-10 items-center justify-center rounded-xl bg-accent text-2xl leading-none text-accent-ink">
          ع
        </span>
        <span className="font-serif text-lg font-semibold">Arabic Learning</span>
      </header>
      <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center px-4 pb-[max(env(safe-area-inset-bottom),4rem)] pt-10">
        {a.state === 'checking' ? <Waiting /> : null}
        {a.state === 'signed-out' ? <SignInStep /> : null}
        {a.state === 'choose-profile' ? <ProfileStep /> : null}
        {a.state === 'bring-here' ? <BringHereStep /> : null}
        {a.problem && a.state !== 'checking' ? (
          <p role="alert" className="mt-6 rounded-xl border border-wrong bg-wrong-wash p-3 text-[15px]" data-testid="account-problem">
            {a.problem}
          </p>
        ) : null}
      </main>
    </div>
  );
}

function Waiting() {
  // Shown only if the check takes a moment (coming back from Google), so a quick open doesn't flash it.
  return (
    <p className="gate-wait text-center text-muted" role="status">
      One moment…
    </p>
  );
}

function SignInStep() {
  const a = useAccount();
  return (
    <>
      <h1 className="text-center font-serif text-3xl font-semibold">Sign in to Arabic Learning</h1>
      <p className="mt-3 text-center text-muted">
        {a.lapsed
          ? 'Your sign-in ended. Sign in again to keep your progress in your account. Nothing on this phone was lost.'
          : 'Use your own Google account. Your progress is kept in it, on any phone or computer you use.'}
      </p>
      <div className="mt-8">
        <SignInButton label="Continue with Google" />
      </div>
    </>
  );
}

function SignedInAs() {
  const a = useAccount();
  return (
    <p className="mt-3 text-center text-[15px] text-muted" data-testid="account-email">
      Signed in as {a.email}.
    </p>
  );
}

function OtherAccount() {
  const a = useAccount();
  return (
    <button type="button" data-action="sign-out" onClick={() => void a.signOut()} className="mt-6 min-h-12 w-full rounded-xl px-5 text-muted underline-offset-4 hover:underline">
      Use a different Google account
    </button>
  );
}

function ProfileStep() {
  const a = useAccount();
  const l = useLearner();
  const [links, setLinks] = useState<LinkRow[]>([]);
  const [pick, setPick] = useState<string>();
  const [fresh, setFresh] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    void deviceStore().db.links.toArray().then(setLinks);
  }, [l.profiles]);
  const free = l.profiles.filter((p) => !links.some((k) => k.profileId === p.id));
  const chosen = pick ?? (free.find((p) => p.id === l.profile?.id) ?? free[0])?.id;
  const run = (work: () => Promise<void>) => {
    setBusy(true);
    void work().finally(() => setBusy(false));
  };
  const starting = fresh || !free.length;

  return (
    <>
      <h1 className="text-center font-serif text-3xl font-semibold">{starting ? 'Start your profile' : 'Which profile is yours?'}</h1>
      <SignedInAs />
      {starting ? (
        <NewProfile busy={busy} onStart={(name, goal) => run(async () => {
          const p = await deviceStore().store.createProfile(name, goal);
          await a.importProfile(p.id);
          await l.refresh();
        })} />
      ) : (
        <fieldset className="mt-8">
          <legend className="mb-3 text-[15px]">Its progress on this phone goes into your account.</legend>
          <div className="flex flex-col gap-2">
            {free.map((p) => (
              <label key={p.id} className={`flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border bg-surface px-4 ${chosen === p.id ? 'border-accent ring-2 ring-accent' : 'border-line'}`}>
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
      )}
      {free.length ? (
        <button type="button" onClick={() => setFresh(!fresh)} className="mt-3 min-h-12 w-full rounded-xl border border-line px-5">
          {fresh ? 'Use a profile on this phone instead' : 'Start a new profile instead'}
        </button>
      ) : null}
      <details className="mt-6 rounded-xl border border-line px-4">
        <summary className="flex min-h-12 cursor-pointer items-center text-[15px]">Have a backup file? Restore it first</summary>
        <div className="pb-4">
          <BackupCard restoreOnly />
        </div>
      </details>
      <OtherAccount />
    </>
  );
}

function NewProfile({ busy, onStart }: { busy: boolean; onStart: (name: string, goal: SettingsRow['dailyGoalMinutes']) => void }) {
  const [name, setName] = useState('');
  const [goal, setGoal] = useState<SettingsRow['dailyGoalMinutes']>(15);
  return (
    <form
      className="mt-8 flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        onStart(name, goal);
      }}
    >
      <label className="flex flex-col gap-1 text-[15px]">
        Your name
        <input value={name} onChange={(e) => setName(e.target.value)} autoComplete="given-name" maxLength={40} className="min-h-12 rounded-lg border border-line bg-surface px-3 text-[17px]" />
      </label>
      <fieldset>
        <legend className="mb-2 text-[15px]">Minutes a day</legend>
        <div className="grid grid-cols-3 gap-2">
          {GOALS.map((g) => (
            <label key={g} className={`flex min-h-12 cursor-pointer items-center justify-center rounded-xl border bg-surface ${goal === g ? 'border-accent ring-2 ring-accent' : 'border-line'}`}>
              <input type="radio" name="goal" value={g} checked={goal === g} onChange={() => setGoal(g)} className="sr-only" />
              {g}
            </label>
          ))}
        </div>
      </fieldset>
      <button type="submit" disabled={!name.trim() || busy} className="min-h-12 rounded-xl bg-accent font-medium text-accent-ink disabled:opacity-40">
        Start
      </button>
    </form>
  );
}

function BringHereStep() {
  const a = useAccount();
  const [busy, setBusy] = useState(false);
  if (!a.held) return null;
  return (
    <>
      <h1 className="text-center font-serif text-3xl font-semibold">Welcome back</h1>
      <SignedInAs />
      <p className="mt-6 text-center">
        Your account holds <strong>{a.held.name}</strong>&rsquo;s progress. Bring it to this phone to carry on where you left off.
      </p>
      <button
        type="button"
        data-action="bring-here"
        disabled={busy || a.syncing}
        onClick={() => {
          setBusy(true);
          void a.bringHere().finally(() => setBusy(false));
        }}
        className="mt-8 min-h-12 w-full rounded-xl bg-accent font-medium text-accent-ink disabled:opacity-50"
      >
        {a.syncing ? 'Bringing it here…' : 'Bring my progress here'}
      </button>
      <OtherAccount />
    </>
  );
}
