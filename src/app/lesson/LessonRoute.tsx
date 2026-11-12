'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { approvedBundle, fetchDraftBundle } from '@/content/source';
import type { Bundle } from '@/content/types';
import { LessonPlayer } from '@/features/lesson/LessonPlayer';
import { PreviewSink, StoreSink } from '@/features/lesson/sink';
import { deviceStore, useLearner } from '@/features/learner/LearnerProvider';
import { lockText } from '@/features/learner/screens';
import { BankProvider } from '@/features/teaching/bank';
import { REVIEW_GATE } from '@/lib/review-rules.mjs';

/** /lesson/?id=… studies an approved lesson and saves every answer; &mode=preview tries a draft and saves nothing. */
export function LessonRoute() {
  const params = useSearchParams();
  const id = params.get('id') ?? '';
  const preview = params.get('mode') === 'preview';
  const [bundle, setBundle] = useState<Bundle | null>(preview ? null : approvedBundle);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (preview) fetchDraftBundle().then(setBundle, (e: Error) => setError(e.message));
  }, [preview]);
  const learner = useLearner();
  const profileId = learner.profile?.id;
  const sink = useMemo(() => (preview ? new PreviewSink() : profileId ? new StoreSink(deviceStore().store, profileId, id) : null), [preview, profileId, id]);
  const exitHref = preview ? '/preview/' : '/';

  if (error) return <Notice text={error} href={exitHref} />;
  if (!bundle) return <p className="p-6 text-muted">Opening the lesson…</p>;
  const lesson = bundle.lessons.find((l) => l.id === id);
  if (!lesson) {
    return <Notice text={preview ? 'That lesson is not in the draft content.' : `That lesson is not open yet.${REVIEW_GATE ? ' Lessons appear here once your teacher has approved them.' : ''}`} href={exitHref} />;
  }
  if (!preview) {
    if (learner.status === 'loading') return <p className="p-6 text-muted">Opening the lesson…</p>;
    if (!sink) return <Notice text="Choose who is studying first, on Today." href="/" />;
    const status = learner.view?.units.flatMap((u) => u.lessons).find((l) => l.id === id);
    if (status?.status === 'locked') return <Notice text={`This lesson isn’t open yet. ${lockText(status.reason)}`} href="/path/" />;
  }
  if (!sink) return null;
  return (
    <BankProvider bundle={bundle}>
      <LessonPlayer lesson={lesson} sink={sink} exitHref={exitHref} showTranslit={lesson.track === 'foundations'} />
    </BankProvider>
  );
}

function Notice({ text, href }: { text: string; href: string }) {
  return (
    <main className="mx-auto max-w-[640px] px-4 pt-10">
      <p className="text-[17px]">{text}</p>
      <Link href={href} className="mt-6 inline-flex min-h-12 items-center rounded-xl border border-line px-5">
        Back
      </Link>
    </main>
  );
}
