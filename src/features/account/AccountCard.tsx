'use client';

// Settings → Account (Course 1 step 4): the signed-in account, what is waiting to sync, and signing
// out. The Google button is shared with the sign-in screen (AccountGate).

import { useState } from 'react';
import { Card } from '@/components/ui';
import { useLearner } from '@/features/learner/LearnerProvider';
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
  // Signing in and choosing a profile happen on the sign-in screen (AccountGate); Settings shows the linked account.
  if (a.state !== 'linked' || !a.link) return null;
  const kept = l.profiles.find((p) => p.id === a.link!.profileId)?.name;

  return (
    <Card className="mb-4">
      <div data-testid="account" data-state={a.state}>
        <h2 className="font-serif text-xl font-semibold">Your account</h2>
        <p className="mt-2 text-[15px]" data-testid="account-email">
          Signed in as {a.email}. Your account keeps <strong>{kept ?? 'your profile'}</strong>.
        </p>
        {l.profile && l.profile.id !== a.link.profileId ? (
          <p className="mt-2 text-[15px] text-muted">You&rsquo;re studying as {l.profile.name} right now; only {kept}&rsquo;s progress syncs with this account.</p>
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
        {a.problem ? (
          <p role="alert" className="mt-4 rounded-xl border border-wrong bg-wrong-wash p-3 text-[15px]" data-testid="account-problem">
            {a.problem}
          </p>
        ) : null}
      </div>
    </Card>
  );
}
