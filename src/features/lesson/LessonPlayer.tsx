'use client';

// The lesson player (design brief § 4): focus mode, a thin progress bar, one task at a time,
// Check / Continue in a fixed bottom bar, and feedback that slides up after Check.
// The whole player holds back app updates while it is open (data-hold-updates; M1).

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { GradeResult, Response } from '@/domain';
import { isGraded } from '@/domain/content-index';
import type { ArabicText, Lesson, Step } from '@/content/types';
import { isSpeakable } from '@/lib/arabic.mjs';
import { StorageError } from '@/storage/db';
import { Ar, AudioButton } from '@/features/steps/Ar';
import { LessonSummary } from '@/features/teaching/Teach';
import { SELF_SUBMITTING, STEP_COMPONENTS } from '@/features/steps/Steps';
import { advance, progress, startQueue, type Queue } from './queue';
import type { LessonSink } from './sink';

type Phase = 'loading' | 'answer' | 'feedback' | 'done';

/** The right answer to show after Check: the option's own text (with its clip) where there is one. */
function correctAnswerText(step: Step): ArabicText | string | undefined {
  const a = step.answer;
  if (step.payload?.options) {
    const o = step.payload.options.find((x) => x.id === String(a));
    if (o?.text?.ar) return o.text;
    return o?.text?.en;
  }
  if (Array.isArray(a)) return String(a[0]);
  if (typeof a === 'string' && /[ء-ي]/u.test(a)) return a;
  return undefined;
}

function feedbackMessage(step: Step, result: GradeResult): string {
  if (result.correct) return 'Correct.';
  const byTag = result.errorTag ? step.feedback?.byError?.[result.errorTag]?.message : undefined;
  return byTag ?? 'Not quite. Here is the answer:';
}

/**
 * `test` (a unit test such as the Foundations checkpoint, curriculum 05 § 5): each answer is saved
 * and the next question follows at once, with no feedback and no repeats; the sink is finished
 * before `renderDone` shows the result.
 */
export function LessonPlayer({ lesson, sink, exitHref, showTranslit, test = false, renderDone }: { lesson: Lesson; sink: LessonSink; exitHref: string; showTranslit: boolean; test?: boolean; renderDone?: () => ReactNode }) {
  const [queue, setQueue] = useState<Queue | null>(null);
  const [phase, setPhase] = useState<Phase>('loading');
  const [response, setResponse] = useState<Response | null>(null);
  const [result, setResult] = useState<GradeResult | undefined>();
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [firstTry, setFirstTry] = useState({ right: 0, total: 0 });
  const seen = useRef(new Set<string>());
  const shownAt = useRef(0);
  const leave = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    let live = true;
    void sink.start().then(({ resumeAt }) => {
      if (!live) return;
      const q = startQueue(lesson, resumeAt);
      setQueue(q);
      setPhase(q.pending.length ? 'answer' : 'done');
    });
    return () => {
      live = false;
    };
  }, [lesson, sink]);

  const step = useMemo(() => (queue?.pending[0] ? lesson.steps.find((s) => s.id === queue.pending[0]) : undefined), [queue, lesson]);
  useEffect(() => {
    shownAt.current = performance.now();
  }, [step]);

  const graded = step ? isGraded(step) : false;

  const check = useCallback(
    async (r: Response) => {
      if (!step || saving) return;
      setSaving(true);
      setError(null);
      try {
        const g = await sink.answer(step, r, { latencyMs: performance.now() - shownAt.current });
        if (test && queue) {
          // A test moves straight on: no feedback, and a wrong answer is not asked again.
          const q = advance(queue, lesson, undefined);
          setResponse(null);
          if (!q.pending.length) await sink.finish('done');
          setQueue(q);
          setPhase(q.pending.length ? 'answer' : 'done');
          return;
        }
        setResult(g);
        setPhase('feedback');
        if (!seen.current.has(step.id)) {
          seen.current.add(step.id);
          setFirstTry((f) => ({ right: f.right + (g.correct ? 1 : 0), total: f.total + 1 }));
        }
      } catch (e) {
        setError(e instanceof StorageError ? `Not saved: ${e.message}` : `Not saved: ${(e as Error).message}`);
      } finally {
        setSaving(false);
      }
    },
    [step, sink, saving, test, queue, lesson],
  );

  const next = useCallback(async () => {
    if (!step || !queue || saving) return;
    if (!graded) {
      setSaving(true);
      setError(null);
      try {
        await sink.expose(step);
      } catch (e) {
        setError(e instanceof StorageError ? `Not saved: ${e.message}` : `Not saved: ${(e as Error).message}`);
        setSaving(false);
        return;
      }
      setSaving(false);
    }
    const q = advance(queue, lesson, graded ? result?.correct : undefined);
    setQueue(q);
    setResponse(null);
    setResult(undefined);
    if (q.pending.length) setPhase('answer');
    else {
      setPhase('done');
      await sink.finish('done');
    }
  }, [step, queue, graded, result, lesson, sink, saving]);

  if (phase === 'loading' || !queue) return <p className="p-6 text-muted">Opening the lesson…</p>;

  if (phase === 'done' && renderDone) return <>{renderDone()}</>;
  if (phase === 'done') {
    return (
      <main data-hold-updates className="mx-auto flex min-h-dvh max-w-[640px] flex-col px-4 pb-10 pt-10">
        <h1 className="font-serif text-3xl font-semibold">Lesson finished</h1>
        <p className="mt-3 text-[17px]">
          {firstTry.right} of {firstTry.total} right the first time.
        </p>
        <p className="mt-2 text-muted">
          {sink.mode === 'preview'
            ? 'This was a draft preview: nothing was saved, and none of it counts as progress.'
            : 'Your answers are saved. These words come back for review in a couple of days; that is when they can become mastered.'}
        </p>
        <div className="mt-6 rounded-xl border border-line bg-surface p-4">
          <LessonSummary lesson={lesson} />
          <p className="mt-4 text-[14px] text-muted">This summary stays in Notes.</p>
        </div>
        <Link href={exitHref} className="mt-8 inline-flex min-h-12 items-center justify-center rounded-xl bg-accent px-6 font-medium text-accent-ink">
          Done
        </Link>
      </main>
    );
  }

  if (!step) return null;
  const Component = STEP_COMPONENTS[step.type];
  const selfSubmits = SELF_SUBMITTING.has(step.type);
  const answerText = result && !result.correct ? correctAnswerText(step) : undefined;

  return (
    <div data-hold-updates className="mx-auto flex min-h-dvh max-w-[640px] flex-col">
      <header className="sticky top-0 z-10 flex items-center gap-3 bg-paper/95 px-2 pb-2 pt-[max(env(safe-area-inset-top),0.5rem)] backdrop-blur">
        <button type="button" aria-label={test ? 'Leave test' : 'Leave lesson'} onClick={() => leave.current?.showModal()} className="flex h-11 w-11 items-center justify-center rounded-full text-muted hover:text-ink">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-line" role="progressbar" aria-label={test ? 'Test progress' : 'Lesson progress'} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress(queue) * 100)}>
          <div className="h-full rounded-full bg-accent transition-[width] duration-200" style={{ width: `${progress(queue) * 100}%` }} />
        </div>
        {test ? (
          <span className="shrink-0 text-[14px] text-muted" data-testid="test-count">
            {queue.done + 1} of {queue.done + queue.pending.length}
          </span>
        ) : null}
        {sink.mode === 'preview' ? <span className="rounded-full border border-draft px-2 py-0.5 text-[12px] text-draft">Draft</span> : null}
      </header>

      <main data-step-id={step.id} data-step-type={step.type} data-view={queue.done} className="flex-1 px-4 pb-48 pt-4">
        {Component ? (
          <Component key={`${step.id}-${queue.done}`} step={step} showTranslit={showTranslit} result={result} onResponse={setResponse} submit={(r) => void check(r)} />
        ) : (
          <p>This exercise type ({step.type}) isn&rsquo;t available yet.</p>
        )}
        {error ? (
          <p role="alert" className="mt-6 rounded-xl border border-wrong bg-wrong-wash p-3 text-[15px]">
            {error}
          </p>
        ) : null}
      </main>

      <footer className={`fixed inset-x-0 bottom-0 border-t border-line pb-[max(env(safe-area-inset-bottom),1rem)] ${result ? (result.correct ? 'bg-correct-wash' : 'bg-wrong-wash') : 'bg-paper'} ${phase === 'feedback' ? 'sheet-up' : ''}`}>
        <div className="mx-auto max-w-[640px] px-4 pt-4">
          {phase === 'feedback' && result ? (
            <div role="status" className="mb-3 flex items-start gap-3">
              <span aria-hidden className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-white ${result.correct ? 'bg-correct' : 'bg-wrong'}`}>
                {result.correct ? '✓' : '✕'}
              </span>
              <div>
                <p className="font-semibold">{selfSubmits ? 'Noted.' : feedbackMessage(step, result)}</p>
                {answerText ? (
                  <div className="flex items-center gap-3">
                    <Ar text={answerText} size="medium" />
                    {typeof answerText !== 'string' && isSpeakable(answerText) ? <AudioButton text={answerText} compact /> : null}
                  </div>
                ) : null}
              </div>
            </div>
          ) : null}
          {phase === 'feedback' || !graded ? (
            <button type="button" onClick={() => void next()} disabled={saving} className="min-h-14 w-full rounded-xl bg-accent font-medium text-accent-ink disabled:opacity-50">
              Continue
            </button>
          ) : selfSubmits ? (
            <p className="min-h-14 py-4 text-center text-sm text-muted">Rate yourself above to continue.</p>
          ) : (
            <button type="button" onClick={() => response && void check(response)} disabled={!response || saving} className="min-h-14 w-full rounded-xl bg-accent font-medium text-accent-ink disabled:opacity-40">
              {error ? 'Try again' : test ? 'Next' : 'Check'}
            </button>
          )}
        </div>
      </footer>

      <dialog ref={leave} aria-label={test ? 'Leave test' : 'Leave lesson'} className="m-auto max-w-sm rounded-2xl border border-line bg-surface p-6 text-ink backdrop:bg-black/40">
        <p className="font-semibold">{test ? 'Leave the test?' : 'Leave this lesson?'}</p>
        <p className="mt-2 text-[15px] text-muted">{sink.mode === 'preview' ? 'This is a preview; nothing is saved.' : test ? 'Your answers so far are saved. You can finish it later, from the question you stopped at.' : 'Your answers so far are saved. You can pick up where you left off.'}</p>
        <div className="mt-5 grid grid-cols-2 gap-3">
          <button type="button" onClick={() => leave.current?.close()} className="min-h-12 rounded-xl border border-line">
            Stay
          </button>
          <Link href={exitHref} className="flex min-h-12 items-center justify-center rounded-xl bg-accent font-medium text-accent-ink">
            Leave
          </Link>
        </div>
      </dialog>
    </div>
  );
}
