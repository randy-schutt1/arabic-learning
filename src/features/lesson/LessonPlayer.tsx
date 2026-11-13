'use client';

// The lesson player (design brief § 4): focus mode, a thin progress bar, one task at a time,
// Check / Continue in a fixed bottom bar, and feedback that slides up after Check.
// The whole player holds back app updates while it is open (data-hold-updates; M1).

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { GradeResult, Response } from '@/domain';
import { isGraded } from '@/domain/content-index';
import type { ArabicText, Lesson, Step } from '@/content/types';
import { isSpeakable } from '@/lib/arabic.mjs';
import { StorageError } from '@/storage/db';
import { Ar, AudioButton } from '@/features/steps/Ar';
import { LessonSummary } from '@/features/teaching/Teach';
import { SELF_SUBMITTING, STEP_COMPONENTS } from '@/features/steps/Steps';
import { advance, firstTryScore, progress, replayQueue, startQueue, type Queue, type RunEntry } from './queue';
import type { LessonSink } from './sink';
import { PartStrip, partOf, withWarmup } from './parts';
import { ActionBar, FeedbackSheet } from '@/ui/ActionBar';
import { Banner } from '@/ui/Banner';
import { Button, ButtonLink } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { Dialog } from '@/ui/Dialog';
import { IconButton } from '@/ui/IconButton';
import { IconClose } from '@/ui/icons';
import { ProgressBar } from '@/ui/ProgressBar';
import { StatusPill } from '@/ui/StatusPill';

type Phase = 'loading' | 'answer' | 'feedback' | 'done';

/** A step brought in from another lesson (a warm-up), with that lesson's title for the label. */
export type StepLookup = (id: string) => { step: Step; lessonTitle: string } | undefined;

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
 *
 * A lesson run is rebuilt from what it saved (sink.start → replayQueue), so leaving, reloading or
 * an app update between steps gives the same queue, retries and recap as an uninterrupted sitting.
 *
 * `pilot` (the new phone layout, features/lesson/parts.tsx): the Learn → Practice → Check strip,
 * roomier teaching cards, and any warm-up steps the run brought in from earlier lessons (`stepFor`).
 */
export function LessonPlayer({
  lesson: content,
  sink,
  exitHref,
  showTranslit,
  test = false,
  pilot = false,
  stepFor,
  renderDone,
}: {
  lesson: Lesson;
  sink: LessonSink;
  exitHref: string;
  showTranslit: boolean;
  test?: boolean;
  pilot?: boolean;
  stepFor?: StepLookup;
  renderDone?: (score: { right: number; total: number }) => ReactNode;
}) {
  const [lesson, setLesson] = useState<Lesson>(content);
  const [warmFrom, setWarmFrom] = useState<Map<string, string>>(new Map());
  const [queue, setQueue] = useState<Queue | null>(null);
  const [phase, setPhase] = useState<Phase>('loading');
  const [response, setResponse] = useState<Response | null>(null);
  const [result, setResult] = useState<GradeResult | undefined>();
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [entries, setEntries] = useState<RunEntry[]>([]);
  const shownAt = useRef(0);
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    let live = true;
    void sink.start().then(async ({ resumeAt, history, warmup }) => {
      if (!live) return;
      const warm = (warmup ?? []).map((id) => stepFor?.(id)).filter((x): x is NonNullable<typeof x> => !!x);
      const play = warm.length ? withWarmup(content, warm.map((w) => w.step)) : content;
      const q = history ? replayQueue(play, history) : startQueue(play, resumeAt);
      // A run whose last answer was saved but never finished (the page closed on its last feedback) finishes now.
      if (!q.pending.length && !test) await sink.finish('done');
      if (!live) return;
      setLesson(play);
      setWarmFrom(new Map(warm.map((w) => [w.step.id, w.lessonTitle])));
      setEntries(history ?? []);
      setQueue(q);
      setPhase(q.pending.length ? 'answer' : 'done');
    });
    return () => {
      live = false;
    };
  }, [content, sink, stepFor, test]);

  const step = useMemo(() => (queue?.pending[0] ? lesson.steps.find((s) => s.id === queue.pending[0]) : undefined), [queue, lesson]);
  const firstTry = useMemo(() => firstTryScore(entries), [entries]);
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
        setEntries((e) => [...e, { stepId: step.id, correct: g.correct }]);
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
        setEntries((e) => [...e, { stepId: step.id }]);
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

  if (phase === 'done' && renderDone) return <>{renderDone(firstTry)}</>;
  if (phase === 'done') {
    return (
      <main data-hold-updates data-testid="recap" className="mx-auto flex min-h-dvh max-w-[640px] flex-col px-4 pb-10 pt-10">
        <h1 className="font-serif text-display font-semibold">{lesson.id.startsWith('practice:') ? 'Practice finished' : 'Lesson finished'}</h1>
        <p className="mt-3 text-heading">
          {firstTry.right} of {firstTry.total} right the first time.
        </p>
        <p className="mt-2 text-muted">
          {sink.mode === 'preview'
            ? 'This was a draft preview: nothing was saved, and none of it counts as progress.'
            : 'Your answers are saved. These words come back for review in a couple of days; that is when they can become mastered.'}
        </p>
        <Card className="mt-6">
          <LessonSummary lesson={lesson} />
          <p className="mt-4 text-small text-muted">This summary stays in Notes.</p>
        </Card>
        <ButtonLink href={exitHref} size="lg" className="mt-8">
          Done
        </ButtonLink>
      </main>
    );
  }

  if (!step) return null;
  const Component = STEP_COMPONENTS[step.type];
  const selfSubmits = SELF_SUBMITTING.has(step.type);
  const answerText = result && !result.correct ? correctAnswerText(step) : undefined;
  const again = queue.repeated.includes(step.id) && entries.some((e) => e.stepId === step.id && e.correct === false);
  const warm = warmFrom.get(step.id);
  // Self-rated steps aren't marked right or wrong by the app (curriculum 05 § 7): their sheet is neutral.
  const tone = phase === 'feedback' && result ? (selfSubmits ? 'info' : result.correct ? 'correct' : 'wrong') : 'idle';
  const note = 'mb-4 inline-flex items-center gap-2 rounded-full border border-line bg-surface px-3 py-1 text-small text-muted';

  return (
    <div data-hold-updates className="mx-auto flex min-h-dvh max-w-[640px] flex-col">
      <header className="sticky top-0 z-10 flex items-center gap-3 bg-paper/95 px-2 pb-2 pt-[max(env(safe-area-inset-top),0.5rem)] backdrop-blur">
        <IconButton label={test ? 'Leave test' : 'Leave lesson'} onClick={() => setLeaving(true)}>
          <IconClose size={22} />
        </IconButton>
        <ProgressBar variant="lesson" label={test ? 'Test progress' : 'Lesson progress'} value={Math.round(progress(queue) * 100)} />
        {test ? (
          <span className="shrink-0 text-small text-muted" data-testid="test-count">
            {queue.done + 1} of {queue.done + queue.pending.length}
          </span>
        ) : null}
        {sink.mode === 'preview' ? <StatusPill status="draft" /> : null}
      </header>
      {pilot && !test ? <PartStrip lesson={lesson} current={partOf(lesson, step)} /> : null}

      <main data-step-id={step.id} data-step-type={step.type} data-view={queue.done} className="flex-1 px-4 pb-48 pt-4">
        {warm ? (
          <p className={note} data-note="warmup">
            Warm-up from &ldquo;{warm}&rdquo;
          </p>
        ) : again ? (
          <p className={note} data-note="again">
            Once more: you missed this one earlier
          </p>
        ) : null}
        {Component ? (
          <Component key={`${step.id}-${queue.done}`} step={step} showTranslit={showTranslit} roomy={pilot} result={result} onResponse={setResponse} submit={(r) => void check(r)} />
        ) : (
          <p>This exercise type ({step.type}) isn&rsquo;t available yet.</p>
        )}
        {error ? (
          <Banner tone="error" className="mt-6">
            {error}
          </Banner>
        ) : null}
      </main>

      <ActionBar tone={tone}>
        {tone !== 'idle' && result ? (
          <FeedbackSheet tone={tone} title={selfSubmits ? 'Noted.' : feedbackMessage(step, result)}>
            {answerText ? (
              <div className="flex items-center gap-3">
                <Ar text={answerText} size="medium" />
                {typeof answerText !== 'string' && isSpeakable(answerText) ? <AudioButton text={answerText} size="sm" /> : null}
              </div>
            ) : null}
          </FeedbackSheet>
        ) : null}
        {phase === 'feedback' || !graded ? (
          <Button size="lg" block busy={saving} onClick={() => void next()}>
            Continue
          </Button>
        ) : selfSubmits ? (
          <p className="min-h-14 py-4 text-center text-small text-muted">Rate yourself above to continue.</p>
        ) : (
          <Button size="lg" block disabled={!response} busy={saving} onClick={() => response && void check(response)}>
            {error ? 'Try again' : test ? 'Next' : 'Check'}
          </Button>
        )}
      </ActionBar>

      <Dialog
        open={leaving}
        onClose={() => setLeaving(false)}
        label={test ? 'Leave test' : 'Leave lesson'}
        heading={test ? 'Leave the test?' : 'Leave this lesson?'}
        actions={
          <>
            <Button variant="secondary" onClick={() => setLeaving(false)}>
              Stay
            </Button>
            <ButtonLink href={exitHref}>Leave</ButtonLink>
          </>
        }
      >
        {sink.mode === 'preview' ? 'This is a preview; nothing is saved.' : test ? 'Your answers so far are saved. You can finish it later, from the question you stopped at.' : 'Your answers so far are saved. You can pick up where you left off.'}
      </Dialog>
    </div>
  );
}
