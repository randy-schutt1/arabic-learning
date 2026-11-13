'use client';

// Practice (FR-034): the reviews that are due, within the daily goal, played in the lesson player
// and saved as a review run.

import Link from 'next/link';
import { useMemo } from 'react';
import { approvedBundle } from '@/content/source';
import { LessonPlayer } from '@/features/lesson/LessonPlayer';
import { PracticeSink } from '@/features/lesson/sink';
import { deviceStore, localDay, useLearner } from '@/features/learner/LearnerProvider';
import { practiceSession } from '@/features/learner/view';
import { BankProvider } from '@/features/teaching/bank';

export default function PracticePage() {
  const l = useLearner();
  // Built once per visit: a new answer must not reshuffle the session under the learner.
  const session = useMemo(
    () => (l.status === 'ready' && l.profile ? practiceSession({ bundle: approvedBundle, index: deviceStore().index, events: l.events, memory: l.memory, now: l.now, dayOf: localDay }, l.settings?.dailyGoalMinutes ?? 15, `${localDay(l.now)}:${l.profile.id}`) : undefined),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [l.status, l.profile?.id],
  );
  const sink = useMemo(() => (l.profile ? new PracticeSink(deviceStore().store, l.profile.id) : null), [l.profile]);
  if (l.status === 'loading') return <p className="p-6 text-muted">Opening practice…</p>;
  if (!session || !sink) {
    return (
      <main className="mx-auto max-w-[640px] px-4 pt-10">
        <p className="text-heading">Nothing is due for review right now.</p>
        <Link href="/" className="mt-6 inline-flex min-h-12 items-center rounded-xl border border-line px-5">
          Back to Today
        </Link>
      </main>
    );
  }
  return (
    <BankProvider bundle={approvedBundle}>
      <LessonPlayer lesson={session} sink={sink} exitHref="/" showTranslit={false} />
    </BankProvider>
  );
}
