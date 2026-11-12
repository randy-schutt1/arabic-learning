'use client';

// Today, Path and Progress (requirements FR-010–FR-013; curriculum 05 § 4, § 8), and the first-run
// profile card. Everything shown is computed by learnerView from this learner's own saved answers.

import Link from 'next/link';
import { useState, type ReactNode } from 'react';
import { Card, PageTitle } from '@/components/ui';
import { approvedBundle } from '@/content/source';
import { REVIEW_GATE } from '@/lib/review-rules.mjs';
import { SECONDS_PER_REVIEW_ITEM, type LockReason } from '@/domain';
import type { SettingsRow } from '@/storage/db';
import { useLearner } from './LearnerProvider';
import { BackupCard } from './SettingsCards';
import type { LessonView, TestView } from './view';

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
      <BackupCard />
    </div>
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
          <>
            <p className="text-sm font-medium uppercase tracking-wide text-muted">{view.units.flatMap((u) => u.lessons).find((x) => x.id === next.lessonId)?.status === 'in_progress' ? 'Continue' : 'Next lesson'}</p>
            <h2 className="mt-1 font-serif text-2xl font-semibold" data-testid="today-next">
              {titleOf(next.lessonId)}
            </h2>
            <Link href={`/lesson/?id=${encodeURIComponent(next.lessonId)}`} className="mt-4 inline-flex min-h-12 w-full items-center justify-center rounded-xl bg-accent font-medium text-accent-ink">
              Start lesson
            </Link>
          </>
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
      <p className="text-[15px] text-muted" data-testid="streak">
        {view.studyDays === 0 ? 'Your first day starts with your first answer.' : `${view.streak} ${view.streak === 1 ? 'day' : 'days'} in a row · ${view.studyDays} ${view.studyDays === 1 ? 'day' : 'days'} of study`}
      </p>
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
      <PageTitle lead={`Each lesson opens when the one before it is familiar.${REVIEW_GATE ? ' Lessons appear as your teacher approves them.' : ''}`}>Path</PageTitle>
      {gate ?? <PathBody />}
    </>
  );
}

function PathBody() {
  const { view } = useLearner();
  if (!view) return null;
  return (
    <ol className="space-y-4">
      {view.units.map((u) => {
        const waiting = u.lessons.filter((x) => x.status === 'awaiting_review').length;
        const shown = u.lessons.filter((x) => x.status !== 'awaiting_review');
        return (
          <li key={u.id}>
            <Card>
              <h2 className="font-serif text-xl font-semibold">{u.title}</h2>
              {shown.length ? (
                <ol className="mt-3 space-y-2">
                  {shown.map((x) => {
                    const open = x.status === 'available' || x.status === 'in_progress' || x.status === 'familiar' || x.status === 'mastered';
                    const body = (
                      <>
                        <span className="min-w-0">
                          <span className="block font-medium">{x.title}</span>
                          {x.status === 'locked' ? <span className="block text-[14px] text-muted">{lockText(x.reason)}</span> : null}
                        </span>
                        <span className={`shrink-0 rounded-full border px-2 py-0.5 text-[12px] ${BADGE[x.status].tone}`}>{BADGE[x.status].text}</span>
                      </>
                    );
                    return (
                      <li key={x.id} data-lesson={x.id} data-status={x.status}>
                        {open ? (
                          <Link href={`/lesson/?id=${encodeURIComponent(x.id)}`} className="flex min-h-14 items-center justify-between gap-3 rounded-lg border border-line px-3 py-2 hover:border-accent">
                            {body}
                          </Link>
                        ) : (
                          <div className="flex min-h-14 items-center justify-between gap-3 rounded-lg border border-dashed border-line px-3 py-2">{body}</div>
                        )}
                      </li>
                    );
                  })}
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
            </Card>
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
