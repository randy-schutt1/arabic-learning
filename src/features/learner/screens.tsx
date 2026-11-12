'use client';

// Today, Path and Progress (requirements FR-010–FR-013; curriculum 05 § 4, § 8), and the first-run
// profile card. Everything shown is computed by learnerView from this learner's own saved answers.

import Link from 'next/link';
import { useEffect, useState, type ReactNode } from 'react';
import { Card, PageTitle } from '@/components/ui';
import { approvedBundle } from '@/content/source';
import { REVIEW_GATE } from '@/lib/review-rules.mjs';
import { SECONDS_PER_REVIEW_ITEM, type LockReason, type NextAction } from '@/domain';
import type { SettingsRow } from '@/storage/db';
import { deviceStore, useLearner } from './LearnerProvider';
import { BackupCard } from './SettingsCards';
import type { LessonView, TestView, UnitView } from './view';
import { FocusList, lessonHref, useLessonPlan } from '@/features/lesson/Recap';
import { Mixed } from '@/components/Mixed';
import { SignInButton, SyncLine } from '@/features/account/AccountCard';
import { useAccount } from '@/features/account/AccountProvider';

const GOALS: SettingsRow['dailyGoalMinutes'][] = [10, 15, 20];
const LEVELS = ['New', 'Introduced', 'Learning', 'Familiar', 'Mastered', 'Retained'];
const titleOf = (id?: string) => approvedBundle.lessons.find((l) => l.id === id)?.title.en ?? approvedBundle.units.find((u) => u.id === id)?.title.en ?? id ?? '';

export function WelcomeCard() {
  const { create } = useLearner();
  const [name, setName] = useState('');
  const [goal, setGoal] = useState<SettingsRow['dailyGoalMinutes']>(15);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <Card>
      <h2 className="font-serif text-xl font-semibold">Who&rsquo;s studying on this phone?</h2>
      <p className="mt-2 text-muted">Your progress is kept on this device, under your name. Each person uses their own phone, or their own profile.</p>
      <form
        className="mt-4 flex flex-col gap-4"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setError(null);
          try {
            await create(name, goal);
          } catch (err) {
            setError(err instanceof Error ? err.message : 'Could not create the profile.');
          } finally {
            setBusy(false);
          }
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
              <label key={g} className={`flex min-h-12 cursor-pointer items-center justify-center rounded-xl border ${goal === g ? 'border-accent ring-2 ring-accent' : 'border-line'}`}>
                <input type="radio" name="goal" value={g} checked={goal === g} onChange={() => setGoal(g)} className="sr-only" />
                {g}
              </label>
            ))}
          </div>
        </fieldset>
        {error ? <p role="alert" className="text-wrong">{error}</p> : null}
        <button type="submit" disabled={!name.trim() || busy} className="min-h-12 rounded-xl bg-accent font-medium text-accent-ink disabled:opacity-40">
          Start
        </button>
      </form>
    </Card>
  );
}

export function ChooseProfile() {
  const { profiles, choose } = useLearner();
  return (
    <Card>
      <h2 className="font-serif text-xl font-semibold">Who&rsquo;s studying?</h2>
      <ul className="mt-4 flex flex-col gap-2">
        {profiles.map((p) => (
          <li key={p.id}>
            <button type="button" onClick={() => choose(p.id)} className="min-h-12 w-full rounded-xl border border-line px-4 text-left text-[17px] hover:border-accent">
              {p.name}
            </button>
          </li>
        ))}
      </ul>
    </Card>
  );
}

/** First run: create a profile, or restore one from a backup (a new or reset phone). */
function FirstRun() {
  return (
    <div className="space-y-4">
      <WelcomeCard />
      <AccountStart />
      <BackupCard />
    </div>
  );
}

/** First open: someone with an account (a new or reset phone, or starting fresh with Google) signs in instead. */
function AccountStart() {
  const a = useAccount();
  if (a.state === 'off') return null;
  return (
    <Card>
      <h2 className="font-serif text-xl font-semibold">Use your Google account</h2>
      <p className="mt-2 text-muted">Sign in to start your own account, or to bring your progress from another phone or computer.</p>
      <div className="mt-4">
        <SignInButton />
      </div>
    </Card>
  );
}

/** Loading, first run, choosing a profile, or a storage problem; null when a profile is ready. */
export function profileGate({ status, error }: Pick<ReturnType<typeof useLearner>, 'status' | 'error'>): ReactNode {
  if (status === 'loading') return <p className="text-muted">Loading…</p>;
  if (status === 'no-profile') return <FirstRun />;
  if (status === 'choose') return <ChooseProfile />;
  if (status === 'error') {
    return (
      <p role="alert" className="rounded-xl border border-wrong bg-wrong-wash p-4">
        {error} Studying needs this device&rsquo;s storage: private browsing can block it.
      </p>
    );
  }
  return null;
}

const minutes = (items: number) => Math.max(1, Math.round((items * SECONDS_PER_REVIEW_ITEM) / 60));

function nextReviewAt(memory: ReturnType<typeof useLearner>['memory'], now: number): number | undefined {
  let soonest: number | undefined;
  for (const m of memory.values()) for (const c of Object.values(m.cards)) if (c && c.due.getTime() > now && (soonest === undefined || c.due.getTime() < soonest)) soonest = c.due.getTime();
  return soonest;
}

export function TodayScreen() {
  const l = useLearner();
  const gate = profileGate(l);
  return (
    <>
      <PageTitle lead={l.profile ? `${l.profile.name}, here is your next step.` : 'Reviews that are due come first, then your next lesson.'}>Today</PageTitle>
      {gate ?? <TodayBody />}
    </>
  );
}

function TodayBody() {
  const { view, memory, now, settings } = useLearner();
  if (!view) return null;
  const next = view.next;
  const lessonAfter = view.units.flatMap((u) => u.lessons).find((x) => x.status === 'in_progress') ?? view.units.flatMap((u) => u.lessons).find((x) => x.status === 'available');
  const soon = nextReviewAt(memory, now);
  return (
    <div className="space-y-4">
      <Card>
        {next.kind === 'review' ? (
          <>
            <p className="text-sm font-medium uppercase tracking-wide text-muted">Practice</p>
            <h2 className="mt-1 font-serif text-2xl font-semibold" data-testid="today-next">
              {next.count} {next.count === 1 ? 'item' : 'items'} to review
            </h2>
            <p className="mt-1 text-muted">About {Math.min(minutes(next.count), settings?.dailyGoalMinutes ?? 15)} minutes. Reviews keep what you&rsquo;ve learned; they come before new lessons.</p>
            <Link href="/practice/" className="mt-4 inline-flex min-h-12 w-full items-center justify-center rounded-xl bg-accent font-medium text-accent-ink">
              Start practice
            </Link>
          </>
        ) : next.kind === 'assessment' ? (
          <TestNext test={view.units.flatMap((u) => u.tests).find((t) => t.id === next.assessmentId)!} />
        ) : next.kind === 'lesson' ? (
          <LessonNext lessonId={next.lessonId} />
        ) : (
          <>
            <h2 className="font-serif text-2xl font-semibold" data-testid="today-next">
              You&rsquo;re done for now
            </h2>
            <p className="mt-2 text-muted">
              {soon ? `Your next review is due ${new Date(soon).toLocaleString(undefined, { weekday: 'long', hour: 'numeric', minute: '2-digit' })}. ` : ''}
              {view.units.some((u) => u.lessons.some((x) => x.status === 'awaiting_review')) ? 'More lessons open as your teacher approves them.' : ''}
            </p>
            <Link href="/notes/" className="mt-4 inline-flex min-h-12 items-center rounded-xl border border-accent px-5 font-medium text-accent">
              Reread your notes
            </Link>
          </>
        )}
      </Card>
      {view.waitingTest && view.waitingTest.state.status === 'wait' ? (
        <Card>
          <p className="text-[15px]" data-testid="test-wait">
            You can try the {view.waitingTest.title.toLowerCase()} again from {when(view.waitingTest.state.retakeAt)}. Practise first: the lessons it found weak come back on Today.
          </p>
        </Card>
      ) : null}
      {next.kind === 'review' && lessonAfter ? (
        <Card>
          <p className="text-[15px] text-muted">After practice: {lessonAfter.status === 'in_progress' ? 'continue' : 'next lesson'}</p>
          <p className="font-medium">{lessonAfter.title}</p>
        </Card>
      ) : null}
      <SyncLine compact />
      <p className="text-[15px] text-muted" data-testid="streak">
        {view.studyDays === 0 ? 'Your first day starts with your first answer.' : `${view.streak} ${view.streak === 1 ? 'day' : 'days'} in a row · ${view.studyDays} ${view.studyDays === 1 ? 'day' : 'days'} of study`}
      </p>
    </div>
  );
}

/** Whether this learner has an unfinished sitting of a lesson (`whole`) or of its recheck (`recheck`). */
function useOpenRuns(lessonId: string): { whole: boolean; recheck: boolean } | undefined {
  const { profile, events } = useLearner();
  const [open, setOpen] = useState<{ id: string; whole: boolean; recheck: boolean }>();
  useEffect(() => {
    if (!profile) return;
    let live = true;
    const { store } = deviceStore();
    void Promise.all([store.openRun(profile.id, 'lesson', lessonId), store.openRun(profile.id, 'lesson', lessonId, 'recheck')]).then(([w, r]) => live && setOpen({ id: lessonId, whole: !!w, recheck: !!r }));
    return () => {
      live = false;
    };
  }, [profile, lessonId, events]);
  return open?.id === lessonId ? open : undefined;
}

const plainCanDo = (canDo: string) => canDo.replace(/^I can /, '').replace(/^./, (c) => c.toUpperCase());

/**
 * Today's lesson card (Course 1, Milestone 1): Start or Resume, with what the lesson teaches and
 * about how long it takes. A lesson that has been through its check but isn't ready yet offers
 * targeted practice and the check again instead of the whole lesson.
 */
function LessonNext({ lessonId }: { lessonId: string }) {
  const { view } = useLearner();
  const runs = useOpenRuns(lessonId);
  const plan = useLessonPlan(lessonId);
  const lesson = approvedBundle.lessons.find((x) => x.id === lessonId);
  const unit = view?.units.find((u) => u.lessons.some((x) => x.id === lessonId));
  const row = unit?.lessons.find((x) => x.id === lessonId);
  if (!lesson || !unit || !row || !runs || !plan) return <p className="text-muted">Loading…</p>;
  const position = unit.lessons.findIndex((x) => x.id === lessonId) + 1;
  const eyebrow = `${unit.title} · Lesson ${position} of ${unit.lessons.length}`;
  const r = plan.readiness;

  if (!runs.whole && row.status === 'in_progress' && r.exitTried && !r.ready) {
    return (
      <div data-today="practise-first">
        <p className="text-sm font-medium uppercase tracking-wide text-muted">{eyebrow}</p>
        <h2 className="mt-1 font-serif text-2xl font-semibold" data-testid="today-next">
          <Mixed text={lesson.title.en} />
        </h2>
        <p className="mt-2 text-[17px]">{runs.recheck ? 'You started the check again: finish it to see if you can move on.' : 'Not ready to move on yet. Practise these, then take the check again:'}</p>
        {runs.recheck ? null : (
          <div className="mt-4">
            <FocusList lesson={lesson} objectives={r.focusObjectives} items={r.weakItems} />
          </div>
        )}
        <div className="mt-5 flex flex-col gap-3">
          {runs.recheck ? (
            <Link href={lessonHref(lessonId, 'recheck')} className="inline-flex min-h-14 w-full items-center justify-center rounded-xl bg-accent font-medium text-accent-ink">
              Finish the check
            </Link>
          ) : (
            <>
              {plan.practiceSteps ? (
                <Link href={lessonHref(lessonId, 'practice')} className="inline-flex min-h-14 w-full items-center justify-center rounded-xl bg-accent font-medium text-accent-ink" data-action="practice">
                  Practise these · about {minutes(plan.practiceSteps)} min
                </Link>
              ) : null}
              {!r.exitPassed ? (
                <Link
                  href={lessonHref(lessonId, 'recheck')}
                  className={`inline-flex min-h-12 w-full items-center justify-center rounded-xl font-medium ${plan.practiceSteps ? 'border border-accent text-accent' : 'bg-accent text-accent-ink'}`}
                  data-action="recheck"
                >
                  Take the check again
                </Link>
              ) : null}
              {!plan.practiceSteps && r.exitPassed ? (
                <Link href={lessonHref(lessonId)} className="inline-flex min-h-14 w-full items-center justify-center rounded-xl bg-accent font-medium text-accent-ink">
                  Go through the lesson again
                </Link>
              ) : null}
            </>
          )}
        </div>
      </div>
    );
  }

  const resume = runs.whole;
  return (
    <div data-today={resume ? 'resume' : 'start'}>
      <p className="text-sm font-medium uppercase tracking-wide text-muted">{resume ? `Continue · ${eyebrow}` : eyebrow}</p>
      <h2 className="mt-1 font-serif text-2xl font-semibold" data-testid="today-next">
        <Mixed text={lesson.title.en} />
      </h2>
      <p className="mt-3 text-[15px] font-medium text-muted">{resume ? 'You stopped part way; your answers are saved. In this lesson you will:' : 'In this lesson you will:'}</p>
      <ul className="mt-1 space-y-1 text-[16px]" data-testid="lesson-outcome">
        {lesson.objectives.map((o) => (
          <li key={o.id} className="flex gap-2">
            <span aria-hidden className="mt-[9px] h-1.5 w-1.5 shrink-0 rounded-full bg-accent" />
            <span>
              <Mixed text={plainCanDo(o.canDo)} />
            </span>
          </li>
        ))}
      </ul>
      {lesson.estimatedMinutes ? (
        <p className="mt-3 flex items-center gap-2 text-[15px] text-muted" data-testid="lesson-minutes">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
            <circle cx="12" cy="12" r="9" />
            <path d="M12 7v5l3 2" />
          </svg>
          About {lesson.estimatedMinutes} minutes
        </p>
      ) : null}
      <Link href={lessonHref(lessonId)} className="mt-5 inline-flex min-h-14 w-full items-center justify-center rounded-xl bg-accent text-[17px] font-medium text-accent-ink">
        {resume ? 'Resume lesson' : 'Start lesson'}
      </Link>
    </div>
  );
}

const when = (t: number) => new Date(t).toLocaleString(undefined, { weekday: 'long', hour: 'numeric', minute: '2-digit' });
const testMinutes = (items: number) => Math.max(5, Math.round((items * 18) / 60));

/** Today's card for an open unit test (curriculum 05 § 5): after reviews, before the next lesson. */
function TestNext({ test }: { test: TestView }) {
  const going = test.state.status === 'in_progress';
  return (
    <>
      <p className="text-sm font-medium uppercase tracking-wide text-muted">{going ? 'Continue' : 'Ready for the test'}</p>
      <h2 className="mt-1 font-serif text-2xl font-semibold" data-testid="today-next">
        {test.title}
      </h2>
      <p className="mt-1 text-muted">
        {test.items} questions, about {testMinutes(test.items)} minutes. Passing it opens the next unit.
      </p>
      <Link href={`/checkpoint/?id=${encodeURIComponent(test.id)}`} className="mt-4 inline-flex min-h-12 w-full items-center justify-center rounded-xl bg-accent font-medium text-accent-ink">
        {going ? 'Carry on' : 'Start the test'}
      </Link>
    </>
  );
}

/** A unit test's row on the Path: its state, and a link once it can be taken or reviewed. */
function TestRow({ test }: { test: TestView }) {
  const s = test.state;
  const score = test.lastScore !== undefined ? ` · ${Math.round(test.lastScore * 100)}%` : '';
  const badge =
    s.status === 'passed' ? { text: `Passed${score}`, tone: 'border-correct text-correct' }
    : s.status === 'in_progress' ? { text: 'In progress', tone: 'border-accent text-accent' }
    : s.status === 'open' ? { text: 'Open', tone: 'border-accent text-accent' }
    : s.status === 'wait' ? { text: `Not yet${score}`, tone: 'border-line text-muted' }
    : { text: 'Locked', tone: 'border-line text-muted' };
  const note = s.status === 'locked' ? 'Opens when every lesson above is familiar.' : s.status === 'wait' ? `Try again from ${when(s.retakeAt)}.` : `${test.items} questions. Passing it opens the next unit.`;
  const body = (
    <>
      <span className="min-w-0">
        <span className="block font-medium">{test.title}</span>
        <span className="block text-[14px] text-muted">{note}</span>
      </span>
      <span className={`shrink-0 rounded-full border px-2 py-0.5 text-[12px] ${badge.tone}`}>{badge.text}</span>
    </>
  );
  return (
    <li data-test-id={test.id} data-status={s.status}>
      {s.status === 'locked' ? (
        <div className="flex min-h-14 items-center justify-between gap-3 rounded-lg border border-dashed border-line px-3 py-2">{body}</div>
      ) : (
        <Link href={`/checkpoint/?id=${encodeURIComponent(test.id)}`} className="flex min-h-14 items-center justify-between gap-3 rounded-lg border border-line px-3 py-2 hover:border-accent">
          {body}
        </Link>
      )}
    </li>
  );
}

const BADGE: Record<LessonView['status'], { text: string; tone: string }> = {
  mastered: { text: 'Mastered', tone: 'border-correct text-correct' },
  familiar: { text: 'Familiar', tone: 'border-correct text-correct' },
  in_progress: { text: 'In progress', tone: 'border-accent text-accent' },
  available: { text: 'Open', tone: 'border-accent text-accent' },
  locked: { text: 'Locked', tone: 'border-line text-muted' },
  awaiting_review: { text: 'Awaiting review', tone: 'border-draft text-draft' },
};

export function lockText(r?: LockReason): string {
  switch (r?.kind) {
    case 'previous_lesson':
      return `Opens when “${titleOf(r.needs)}” is familiar.`;
    case 'prerequisite':
      return `Needs “${titleOf(r.needs)}” first.`;
    case 'unit_locked':
      return `Opens after the unit “${titleOf(r.needs)}”.`;
    case 'review_debt':
      return 'Many reviews are waiting: do some practice first.';
    case 'awaiting_review':
      return 'Waiting for your teacher’s approval.';
    default:
      return '';
  }
}

export function PathScreen() {
  const gate = profileGate(useLearner());
  return (
    <>
      <PageTitle lead={`Your current unit is open below. Each lesson opens when the one before it is familiar.${REVIEW_GATE ? ' Lessons appear as your teacher approves them.' : ''}`}>Course</PageTitle>
      {gate ?? <PathBody />}
    </>
  );
}

const isDone = (s: LessonView['status']) => s === 'familiar' || s === 'mastered';
const isOpen = (s: LessonView['status']) => s === 'available' || s === 'in_progress' || isDone(s);

/** The unit the learner is in now: the one holding their next lesson or test, else the first not yet done. */
function currentUnit(units: UnitView[], next: NextAction): UnitView | undefined {
  const lessonId = next.kind === 'lesson' ? next.lessonId : undefined;
  const testId = next.kind === 'assessment' ? next.assessmentId : undefined;
  return (
    units.find((u) => u.lessons.some((l) => l.id === lessonId) || u.tests.some((t) => t.id === testId)) ??
    units.find((u) => u.lessons.some((l) => l.status === 'in_progress' || l.status === 'available') || u.tests.some((t) => t.state.status === 'open' || t.state.status === 'in_progress')) ??
    units.find((u) => !u.lessons.every((l) => isDone(l.status) || l.status === 'awaiting_review')) ??
    units[0]
  );
}

/** One lesson on the course path: a node on the line, its title, and why it's locked or what to do. */
function PathRow({ x, current, last, showReason }: { x: LessonView; current: boolean; last: boolean; showReason: boolean }) {
  const done = isDone(x.status);
  const open = isOpen(x.status);
  const node = done ? (
    <span aria-hidden className={`flex h-9 w-9 items-center justify-center rounded-full bg-accent text-accent-ink ${x.status === 'mastered' ? 'ring-2 ring-mastery ring-offset-2 ring-offset-surface' : ''}`}>
      ✓
    </span>
  ) : current ? (
    <span aria-hidden className="flex h-9 w-9 items-center justify-center rounded-full border-[3px] border-accent bg-surface">
      <span className="h-3 w-3 rounded-full bg-accent" />
    </span>
  ) : open ? (
    <span aria-hidden className="h-9 w-9 rounded-full border-2 border-accent bg-surface" />
  ) : (
    <span aria-hidden className="flex h-9 w-9 items-center justify-center rounded-full border-2 border-dashed border-line bg-surface text-muted">
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
        <rect x="5" y="11" width="14" height="9" rx="2" />
        <path d="M8 11V8a4 4 0 0 1 8 0v3" />
      </svg>
    </span>
  );
  const body = (
    <>
      <span className="min-w-0">
        <span className={`block font-medium ${open ? '' : 'text-muted'}`}>
          <Mixed text={x.title} />
        </span>
        {x.status === 'locked' && showReason ? (
          <span className="block text-[14px] text-muted">
            <Mixed text={lockText(x.reason)} />
          </span>
        ) : null}
        {current ? <span className="block text-[14px] font-medium text-accent">{x.status === 'in_progress' ? 'You are here' : 'Up next'}</span> : null}
      </span>
      <span className={`shrink-0 rounded-full border px-2 py-0.5 text-[12px] ${BADGE[x.status].tone}`}>{BADGE[x.status].text}</span>
    </>
  );
  return (
    <li data-lesson={x.id} data-status={x.status} data-current={current ? 'yes' : undefined} className="relative flex gap-3">
      <span className="relative flex w-9 shrink-0 justify-center pt-2.5">
        {node}
        {last ? null : <span aria-hidden className={`absolute bottom-[-0.5rem] top-12 w-0.5 ${done ? 'bg-accent' : 'bg-line'}`} />}
      </span>
      {open ? (
        <Link
          href={`/lesson/?id=${encodeURIComponent(x.id)}`}
          aria-current={current ? 'step' : undefined}
          className={`mb-2 flex min-h-14 flex-1 items-center justify-between gap-3 rounded-xl border px-3 py-2 hover:border-accent ${current ? 'border-accent bg-paper' : 'border-line'}`}
        >
          {body}
        </Link>
      ) : (
        <div className="mb-2 flex min-h-14 flex-1 items-center justify-between gap-3 rounded-xl border border-dashed border-line px-3 py-2">{body}</div>
      )}
    </li>
  );
}

function UnitPath({ u, currentLesson }: { u: UnitView; currentLesson?: string }) {
  const shown = u.lessons.filter((x) => x.status !== 'awaiting_review');
  const waiting = u.lessons.length - shown.length;
  const firstLocked = shown.findIndex((x) => x.status === 'locked');
  return (
    <>
      {shown.length ? (
        <ol className="mt-4" aria-label={`Lessons in ${u.title}`}>
          {shown.map((x, i) => (
            <PathRow key={x.id} x={x} current={x.id === currentLesson} last={i === shown.length - 1} showReason={i === firstLocked} />
          ))}
        </ol>
      ) : null}
      {u.tests.length ? (
        <ol className="mt-2 space-y-2" aria-label="Unit test">
          {u.tests.map((t) => (
            <TestRow key={t.id} test={t} />
          ))}
        </ol>
      ) : null}
      {waiting ? (
        <p className="mt-3 text-[14px] text-muted">
          {waiting} {waiting === 1 ? 'lesson' : 'lessons'} waiting for your teacher&rsquo;s approval
        </p>
      ) : null}
    </>
  );
}

function PathBody() {
  const { view } = useLearner();
  if (!view) return null;
  const current = currentUnit(view.units, view.next);
  const currentLesson =
    view.next.kind === 'lesson' ? view.next.lessonId : current?.lessons.find((l) => l.status === 'in_progress')?.id ?? current?.lessons.find((l) => l.status === 'available')?.id;
  const at = view.units.findIndex((u) => u.id === current?.id);
  return (
    <ol className="space-y-3" aria-label="Units">
      {view.units.map((u, i) => {
        const done = u.lessons.filter((x) => isDone(x.status)).length;
        const complete = done === u.lessons.length && u.tests.every((t) => t.state.status === 'passed');
        const later = i > at;
        const status = u.id === current?.id ? 'current' : complete ? 'complete' : later ? 'later' : 'earlier';
        const summaryNote =
          status === 'complete' ? `${done} of ${u.lessons.length} lessons familiar` : later && u.lessons.every((x) => x.status === 'locked' || x.status === 'awaiting_review') ? `${u.lessons.length} lessons · opens after ${view.units[i - 1]?.title ?? 'the unit before'}` : `${done} of ${u.lessons.length} lessons familiar`;
        if (status === 'current') {
          return (
            <li key={u.id} data-unit={u.id} data-unit-status="current">
              <section className="rounded-2xl border-2 border-accent bg-surface p-5" aria-labelledby={`unit-${u.id}`}>
                <p className="text-[13px] font-semibold uppercase tracking-[0.08em] text-accent">
                  Unit {i + 1} of {view.units.length} · You are here
                </p>
                <h2 id={`unit-${u.id}`} className="mt-1 font-serif text-2xl font-semibold">
                  {u.title}
                </h2>
                <div className="mt-3 flex items-center gap-3">
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-line" role="progressbar" aria-label={`${u.title}: lessons familiar`} aria-valuemin={0} aria-valuemax={u.lessons.length} aria-valuenow={done}>
                    <div className="h-full rounded-full bg-accent" style={{ width: `${(done / Math.max(1, u.lessons.length)) * 100}%` }} />
                  </div>
                  <span className="shrink-0 text-[14px] text-muted">
                    {done} of {u.lessons.length} familiar
                  </span>
                </div>
                <UnitPath u={u} currentLesson={currentLesson} />
              </section>
            </li>
          );
        }
        return (
          <li key={u.id} data-unit={u.id} data-unit-status={status}>
            <details className="group rounded-2xl border border-line bg-surface">
              <summary className="flex min-h-16 cursor-pointer list-none items-center gap-3 px-4 py-2 [&::-webkit-details-marker]:hidden">
                <span aria-hidden className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[14px] ${complete ? 'bg-accent text-accent-ink' : 'border-2 border-dashed border-line text-muted'}`}>
                  {complete ? '✓' : i + 1}
                </span>
                <span className="min-w-0 flex-1">
                  <span className={`block font-medium ${later && !complete ? 'text-muted' : ''}`}>{u.title}</span>
                  <span className="block text-[14px] text-muted">{summaryNote}</span>
                </span>
                <svg aria-hidden width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="shrink-0 text-muted transition-transform group-open:rotate-180">
                  <path d="M6 9l6 6 6-6" />
                </svg>
              </summary>
              <div className="px-4 pb-4">
                <UnitPath u={u} />
              </div>
            </details>
          </li>
        );
      })}
    </ol>
  );
}

export function ProgressScreen() {
  const gate = profileGate(useLearner());
  return (
    <>
      <PageTitle lead="Earned, not just seen: an item counts as mastered only after you recall it again days later.">Progress</PageTitle>
      {gate ?? <ProgressBody />}
    </>
  );
}

function ProgressBody() {
  const { view } = useLearner();
  if (!view) return null;
  const met = view.byLevel.slice(1).reduce((a, b) => a + b, 0);
  return (
    <div className="space-y-4">
      <Card>
        <dl className="grid grid-cols-2 gap-4">
          {[
            ['Days of study', view.studyDays],
            ['Days in a row', view.streak],
            ['Lessons familiar', view.lessonsFamiliar],
            ['Lessons mastered', view.lessonsMastered],
          ].map(([k, v]) => (
            <div key={k as string}>
              <dt className="text-[14px] text-muted">{k}</dt>
              <dd className="font-serif text-3xl font-semibold" data-stat={k}>
                {v}
              </dd>
            </div>
          ))}
        </dl>
      </Card>
      <Card>
        <h2 className="font-serif text-xl font-semibold">Words, letters and rules</h2>
        {met ? (
          <ul className="mt-3 space-y-2">
            {LEVELS.slice(1).map((name, i) => (
              <li key={name} className="flex items-center justify-between border-b border-line pb-2" data-level={name}>
                <span>{name}</span>
                <span className="font-semibold">{view.byLevel[i + 1]}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-muted">Nothing yet: start your first lesson on Today.</p>
        )}
        {view.dueItems ? <p className="mt-3 text-[15px]">{view.dueItems} due for review now.</p> : null}
      </Card>
    </div>
  );
}
