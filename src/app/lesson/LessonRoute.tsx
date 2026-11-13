'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { approvedBundle, fetchDraftBundle } from '@/content/source';
import type { Bundle, Lesson, Step } from '@/content/types';
import { exitSteps } from '@/domain/content-index';
import { LessonPlayer, type StepLookup } from '@/features/lesson/LessonPlayer';
import { PILOT_LESSONS } from '@/features/lesson/parts';
import { LessonRecap } from '@/features/lesson/Recap';
import { PracticeSink, PreviewSink, StoreSink, type LessonSink } from '@/features/lesson/sink';
import { deviceStore, localDay, useLearner } from '@/features/learner/LearnerProvider';
import { lockText } from '@/features/learner/screens';
import { targetedPractice, warmupSteps, type ViewInput } from '@/features/learner/view';
import { BankProvider } from '@/features/teaching/bank';
import { REVIEW_GATE } from '@/lib/review-rules.mjs';

/** Any approved step by id, with its lesson's title (for warm-ups brought in from earlier lessons). */
const approvedSteps = new Map(approvedBundle.lessons.flatMap((l) => l.steps.map((s) => [s.id, { step: s as Step, lessonTitle: l.title.en }] as const)));
const stepFor: StepLookup = (id) => approvedSteps.get(id);

type Part = 'practice' | 'recheck' | undefined;

/**
 * /lesson/?id=… studies a lesson and saves every answer, resuming an unfinished sitting;
 * &part=practice is targeted practice for what the lesson still needs, and &part=recheck its exit
 * check again (Course 1, Milestone 1). &mode=preview tries a draft and saves nothing.
 */
export function LessonRoute() {
  const params = useSearchParams();
  const id = params.get('id') ?? '';
  const preview = params.get('mode') === 'preview';
  const raw = params.get('part');
  const part: Part = preview ? undefined : raw === 'practice' || raw === 'recheck' ? raw : undefined;
  // A new round of the same part (e.g. "Practise again") is a new sitting.
  const round = Number(params.get('round') ?? 0) || 0;
  const [bundle, setBundle] = useState<Bundle | null>(preview ? null : approvedBundle);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (preview) fetchDraftBundle().then(setBundle, (e: Error) => setError(e.message));
  }, [preview]);
  const learner = useLearner();
  const profileId = learner.profile?.id;
  const ready = learner.status === 'ready';
  const content = bundle?.lessons.find((l) => l.id === id);
  const pilot = PILOT_LESSONS.has(id) && !part;

  // Built once per visit (like Practice): new answers must not change the sitting under the learner.
  const sitting = useMemo((): { lesson: Lesson; sink: LessonSink } | null => {
    if (!content) return null;
    if (preview) return { lesson: content, sink: new PreviewSink() };
    if (!profileId || !ready) return null;
    const { store, index } = deviceStore();
    const input: ViewInput = { bundle: approvedBundle, index, events: learner.events, memory: learner.memory, now: learner.now, dayOf: localDay };
    const seed = `${localDay(learner.now)}:${profileId}`;
    if (part === 'practice') {
      const lesson = targetedPractice(input, id, seed);
      return lesson ? { lesson, sink: new PracticeSink(store, profileId) } : null;
    }
    if (part === 'recheck') return { lesson: { ...content, steps: exitSteps(content) as Step[] }, sink: new StoreSink(store, profileId, id, { part: 'recheck' }) };
    return { lesson: content, sink: new StoreSink(store, profileId, id, { warmup: pilot ? warmupSteps(input, id, seed) : [] }) };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [content, preview, profileId, ready, part, id, round]);
  const exitHref = preview ? '/preview/' : '/';

  if (error) return <Notice text={error} href={exitHref} />;
  if (!bundle) return <p className="p-6 text-muted">Opening the lesson…</p>;
  if (!content) {
    return <Notice text={preview ? 'That lesson is not in the draft content.' : `That lesson is not open yet.${REVIEW_GATE ? ' Lessons appear here once your teacher has approved them.' : ''}`} href={exitHref} />;
  }
  if (!preview) {
    if (learner.status === 'loading') return <p className="p-6 text-muted">Opening the lesson…</p>;
    if (!profileId) return <Notice text="Choose who is studying first, on Today." href="/" />;
    const status = learner.view?.units.flatMap((u) => u.lessons).find((l) => l.id === id);
    if (status?.status === 'locked') return <Notice text={`This lesson isn’t open yet. ${lockText(status.reason)}`} href="/path/" />;
    if (part === 'practice' && !sitting) return <Notice text="There is nothing to practise for this lesson right now." href="/" />;
  }
  if (!sitting) return null;
  return (
    <BankProvider bundle={bundle}>
      <LessonPlayer
        key={`${id}:${part ?? 'lesson'}:${round}`}
        lesson={sitting.lesson}
        sink={sitting.sink}
        exitHref={exitHref}
        showTranslit={content.track === 'foundations'}
        pilot={pilot}
        stepFor={stepFor}
        renderDone={preview ? undefined : (score) => <LessonRecap lesson={content} mode={part ?? 'lesson'} score={score} round={round} />}
      />
    </BankProvider>
  );
}

function Notice({ text, href }: { text: string; href: string }) {
  return (
    <main className="mx-auto max-w-[640px] px-4 pt-10">
      <p className="text-heading">{text}</p>
      <Link href={href} className="mt-6 inline-flex min-h-12 items-center rounded-xl border border-line px-5">
        Back
      </Link>
    </main>
  );
}
