'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { approvedBundle, fetchDraftBundle } from '@/content/source';
import type { Bundle } from '@/content/types';
import { LessonPlayer } from '@/features/lesson/LessonPlayer';
import { PreviewSink } from '@/features/lesson/sink';
import { BankProvider } from '@/features/teaching/bank';

/** /lesson/?id=…&mode=preview. Study mode (saving progress) is wired with profiles in M10. */
export function LessonRoute() {
  const params = useSearchParams();
  const id = params.get('id') ?? '';
  const preview = params.get('mode') === 'preview';
  const [bundle, setBundle] = useState<Bundle | null>(preview ? null : approvedBundle);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (preview) fetchDraftBundle().then(setBundle, (e: Error) => setError(e.message));
  }, [preview]);
  const sink = useMemo(() => new PreviewSink(), []);
  const exitHref = preview ? '/preview/' : '/path/';

  if (error) return <Notice text={error} href={exitHref} />;
  if (!bundle) return <p className="p-6 text-muted">Opening the lesson…</p>;
  const lesson = bundle.lessons.find((l) => l.id === id);
  if (!lesson) {
    return <Notice text={preview ? 'That lesson is not in the draft content.' : 'That lesson is not open yet. Lessons appear here once your teacher has approved them.'} href={exitHref} />;
  }
  if (!preview) {
    return <Notice text="Saving progress arrives with profiles. For now, lessons can be tried in draft preview." href="/preview/" />;
  }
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
