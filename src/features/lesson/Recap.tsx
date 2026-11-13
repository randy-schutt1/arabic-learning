'use client';

// The end of a lesson, a targeted practice round or a recheck (Course 1, Milestone 1): ready to
// move on, or not yet, and then what to practise and a direct route to it.
//
// "Ready" is the next lesson's own gate (domain/readiness.ts): the exit check passed in one lesson
// run, and every new item Familiar. Nothing here decides progress; it reads the saved answers
// again (learner.refresh) and says what they show.

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { approvedBundle } from '@/content/source';
import type { BankItem, Lesson } from '@/content/types';
import { SECONDS_PER_REVIEW_ITEM } from '@/domain';
import { deviceStore, localDay, useLearner } from '@/features/learner/LearnerProvider';
import { readinessOf, targetedPractice, type ViewInput } from '@/features/learner/view';
import { useBank } from '@/features/teaching/bank';
import { LessonSummary } from '@/features/teaching/Teach';
import { Ar } from '@/features/steps/Ar';
import { Mixed } from '@/components/Mixed';

export type RecapMode = 'lesson' | 'practice' | 'recheck';

/** A lesson, or one of its parts; `round` makes a repeat of the same part a new sitting. */
export const lessonHref = (id: string, part?: 'practice' | 'recheck', round = 0) => `/lesson/?id=${encodeURIComponent(id)}${part ? `&part=${part}` : ''}${round ? `&round=${round}` : ''}`;
const href = lessonHref;
const plain = (canDo: string) => canDo.replace(/^I can /, '').replace(/^./, (c) => c.toUpperCase());

/** What the learner should practise for a lesson: the skills (objectives) and the items still short. */
export function useLessonPlan(lessonId: string) {
  const l = useLearner();
  return useMemo(() => {
    if (l.status !== 'ready' || !l.profile) return undefined;
    const input: ViewInput = { bundle: approvedBundle, index: deviceStore().index, events: l.events, memory: l.memory, now: l.now, dayOf: localDay };
    const readiness = readinessOf(input, lessonId);
    const practice = readiness.ready ? undefined : targetedPractice(input, lessonId, `${localDay(l.now)}:${l.profile.id}`);
    return { readiness, practiceSteps: practice?.steps.length ?? 0 };
  }, [l.status, l.profile, l.events, l.memory, l.now, lessonId]);
}

/** The skills to practise, by name, and the items still short, in Arabic. */
export function FocusList({ lesson, objectives, items }: { lesson: Lesson; objectives: string[]; items: string[] }) {
  const bank = useBank();
  const skills = objectives.map((id) => lesson.objectives.find((o) => o.id === id)).filter(Boolean) as Lesson['objectives'];
  const shown = items.map((id) => bank.get(id)).filter(Boolean) as (BankItem & { kind: string })[];
  return (
    <div data-testid="focus">
      {skills.length ? (
        <ul className="space-y-2">
          {skills.map((o) => (
            <li key={o.id} className="flex gap-2 text-[17px]" data-focus-objective={o.id}>
              <span aria-hidden className="mt-[5px] h-4 w-4 shrink-0 rounded-full border-2 border-accent" />
              <span>
                <Mixed text={plain(o.canDo)} />
              </span>
            </li>
          ))}
        </ul>
      ) : null}
      {shown.length ? (
        <ul className="mt-4 flex flex-wrap gap-2" aria-label="Still to make reliable">
          {shown.map((it) => (
            <li key={it.id} className="flex min-h-12 items-center gap-2 rounded-xl border border-line bg-paper px-3" data-focus-item={it.id}>
              {it.kind === 'sound' ? (
                <span lang="ar" dir="rtl" className="ar text-[28px] leading-none">
                  {it.letter}
                </span>
              ) : it.lemma?.ar ? (
                <Ar text={it.lemma} size="small" />
              ) : null}
              <span className="text-[14px] text-muted">{it.kind === 'sound' ? it.name?.en : it.kind === 'grammar' ? it.name?.en : it.lemma?.en}</span>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

const buttonPrimary = 'inline-flex min-h-14 w-full items-center justify-center rounded-xl bg-accent px-5 text-center font-medium text-accent-ink';
const buttonSecondary = 'inline-flex min-h-12 w-full items-center justify-center rounded-xl border border-accent px-5 text-center font-medium text-accent';

export function LessonRecap({ lesson, mode, score, round = 0 }: { lesson: Lesson; mode: RecapMode; score: { right: number; total: number }; round?: number }) {
  const l = useLearner();
  const [fresh, setFresh] = useState(false);
  useEffect(() => {
    let live = true;
    void l.refresh().then(() => live && setFresh(true));
    return () => {
      live = false;
    };
    // Read the saved answers once, now that the sitting has ended.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const plan = useLessonPlan(lesson.id);
  const order = l.view?.units.flatMap((u) => u.lessons) ?? [];
  const at = order.findIndex((x) => x.id === lesson.id);
  const following = at >= 0 ? order.slice(at + 1).find((x) => x.status !== 'awaiting_review') : undefined;

  if (!fresh || !plan) return <p className="p-6 text-muted">Checking your answers…</p>;
  const r = plan.readiness;
  const scoreLine =
    mode === 'lesson' ? `${score.right} of ${score.total} right the first time.` : mode === 'recheck' ? `${score.right} of ${score.total} check questions right.` : `${score.right} of ${score.total} right the first time.`;
  const minutes = Math.max(1, Math.round((plan.practiceSteps * SECONDS_PER_REVIEW_ITEM) / 60));

  return (
    <main data-hold-updates data-testid="recap" data-ready={r.ready ? 'yes' : 'no'} className="mx-auto flex min-h-dvh max-w-[640px] flex-col px-4 pb-10 pt-10">
      <p className="text-[13px] font-semibold uppercase tracking-[0.08em] text-muted">
        <Mixed text={mode === 'lesson' ? lesson.title.en : mode === 'practice' ? `Practice · ${lesson.title.en}` : `Recheck · ${lesson.title.en}`} />
      </p>
      <div className="mt-2 flex items-start gap-3">
        <span aria-hidden className={`mt-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-lg ${r.ready ? 'bg-correct text-correct-ink' : 'bg-accent text-accent-ink'}`}>
          {r.ready ? '✓' : '→'}
        </span>
        <h1 className="font-serif text-3xl font-semibold leading-tight">{r.ready ? 'Ready for the next lesson' : 'Not ready to move on yet'}</h1>
      </div>
      <p className="mt-3 text-[17px]" data-testid="score">
        {scoreLine}
      </p>
      <p className="mt-1 text-muted">
        {r.ready
          ? 'You passed the check, and everything this lesson taught is now familiar. It comes back for review in a couple of days; that is when it can become mastered.'
          : !r.exitPassed && r.missedExit.length
            ? `You missed ${r.missedExit.length} of the check questions. A short round of practice on ${r.missedExit.length === 1 ? 'that skill' : 'those skills'}, then the check again, opens the next lesson.`
            : !r.exitPassed
              ? 'The check at the end opens the next lesson.'
              : 'You passed the check. A little more practice makes these reliable, and that opens the next lesson.'}
      </p>

      {!r.ready ? (
        <section className="mt-6 rounded-2xl border border-line bg-surface p-4" aria-labelledby="focus-h">
          <h2 id="focus-h" className="mb-3 font-semibold">
            What to practise
          </h2>
          <FocusList lesson={lesson} objectives={r.focusObjectives} items={r.weakItems} />
        </section>
      ) : null}

      <div className="mt-6 flex flex-col gap-3">
        {r.ready ? (
          following && (following.status === 'available' || following.status === 'in_progress') ? (
            <Link href={href(following.id)} className={buttonPrimary} data-action="next-lesson">
              <span>
                Next lesson: <Mixed text={following.title} />
              </span>
            </Link>
          ) : (
            <Link href="/" className={buttonPrimary}>
              Back to Today
            </Link>
          )
        ) : (
          <>
            {plan.practiceSteps ? (
              <Link href={href(lesson.id, 'practice', round + 1)} className={mode === 'practice' && !r.exitPassed ? buttonSecondary : buttonPrimary} data-action="practice">
                {mode === 'practice' ? 'Practise again' : 'Practise these'} · about {minutes} min
              </Link>
            ) : null}
            {!r.exitPassed ? (
              <Link href={href(lesson.id, 'recheck', round + 1)} className={mode === 'practice' || !plan.practiceSteps ? buttonPrimary : buttonSecondary} data-action="recheck">
                Take the check again · {r.missedExit.length ? `${lesson.steps.filter((s) => s.role === 'exit').length} questions` : 'a few questions'}
              </Link>
            ) : null}
            {!plan.practiceSteps && r.exitPassed ? (
              <Link href={href(lesson.id, undefined, round + 1)} className={buttonPrimary}>
                Go through the lesson again
              </Link>
            ) : null}
          </>
        )}
        {!r.ready || (following && (following.status === 'available' || following.status === 'in_progress')) ? (
          <Link href="/" className="inline-flex min-h-12 items-center justify-center rounded-xl px-5 text-muted underline-offset-4 hover:underline">
            Back to Today
          </Link>
        ) : null}
      </div>

      {mode === 'lesson' ? (
        <div className="mt-8 rounded-2xl border border-line bg-surface p-4">
          <LessonSummary lesson={lesson} />
          <p className="mt-4 text-[14px] text-muted">This summary stays in Notes.</p>
        </div>
      ) : null}
    </main>
  );
}
