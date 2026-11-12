'use client';

// /checkpoint/?id=… : a unit test such as the Foundations checkpoint (curriculum 05 § 4.3, § 5).
// Before: what it covers and the pass marks. During: the player in test mode (no feedback, no
// repeats; leaving keeps the attempt). After: the result by area, and what opens or what to do next.

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useMemo, useState } from 'react';
import { approvedBundle } from '@/content/source';
import type { Step } from '@/content/types';
import { passedAssessmentIds, retakeAllowedAt, type ContentAssessment, type Score } from '@/domain';
import { LessonPlayer } from '@/features/lesson/LessonPlayer';
import { AssessmentSink } from '@/features/lesson/sink';
import { deviceStore, useLearner } from '@/features/learner/LearnerProvider';
import { BankProvider } from '@/features/teaching/bank';
import { finishAttempt, prepareAttempt, type PreparedAttempt } from '@/services/assessment';
import { StorageError } from '@/storage/db';

/** Learner-facing names of the Foundations checkpoint's areas (curriculum 05 § 4.3). */
const AREA: Record<string, { name: string; tip: string }> = {
  letters: { name: 'Letters and their sounds', tip: 'Reread the letters in Notes and listen to each one; keep up your daily practice.' },
  forms: { name: 'Letters inside words', tip: 'Go back over F1.L03 (joining) and F1.L04 (letters that never join forward).' },
  reading: { name: 'Reading with all the marks', tip: 'Go back over F2 (sukūn, shadda, tanwīn, ة, hamza, ال) and F4.L04.' },
  vowel_length: { name: 'Long and short vowels', tip: 'Go back over F2.L02 and F3.L05, listening for how long each vowel is held.' },
};
const pct = (x: number) => `${Math.round(x * 100)}%`;
const when = (t: number) => new Date(t).toLocaleString(undefined, { weekday: 'long', hour: 'numeric', minute: '2-digit' });

export function CheckpointRoute() {
  const id = useSearchParams().get('id') ?? '';
  const l = useLearner();
  const [started, setStarted] = useState<PreparedAttempt | null>(null);
  const [score, setScore] = useState<{ score: Score; at: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const a = deviceStore().index.assessment.get(id);
  const test = l.view?.units.flatMap((u) => u.tests).find((t) => t.id === id);
  const steps = useMemo(() => new Map(approvedBundle.lessons.flatMap((x) => x.steps.map((s) => [s.id, s as Step] as const))), []);
  const profileId = l.profile?.id;

  const finish = useMemo(
    () => async (p: PreparedAttempt) => {
      if (!a) return;
      const at = Date.now();
      setScore({ score: await finishAttempt(deviceStore().store, a, p.attempt, at), at });
      await l.refresh();
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [a],
  );
  const sink = useMemo(
    () => (started && profileId ? new AssessmentSink(deviceStore().store, profileId, started.attempt.id, started.resumeAt, () => finish(started)) : null),
    [started, profileId, finish],
  );

  if (l.status === 'loading') return <p className="p-6 text-muted">Opening the test…</p>;
  if (!profileId) return <Notice text="Choose who is studying first, on Today." href="/" />;
  if (!a || !test) return <Notice text="That test isn’t available." href="/path/" />;

  if (started && score) return <Result a={a} passed={score.score.passed} overall={score.score.overall} byArea={score.score.byArea} retakeAt={retakeAllowedAt(a, score.at)} />;
  if (started && sink) {
    return (
      <BankProvider bundle={approvedBundle}>
        <LessonPlayer lesson={started.lesson} sink={sink} exitHref="/" showTranslit={false} test renderDone={() => <p className="p-6 text-muted">Scoring your answers…</p>} />
      </BankProvider>
    );
  }

  const begin = async () => {
    setBusy(true);
    setError(null);
    try {
      const ctx = { index: deviceStore().index, memory: l.memory, events: l.events, now: Date.now(), passedAssessments: passedAssessmentIds(l.attempts), overdueItems: 0 };
      const p = await prepareAttempt(deviceStore().store, ctx, a, profileId, steps, { now: Date.now(), newId: () => crypto.randomUUID() });
      // Every question was answered before the app closed: score it now.
      if (p.resumeAt >= p.lesson.steps.length) await finish(p);
      setStarted(p);
    } catch (e) {
      setError(e instanceof StorageError ? `Not saved: ${e.message}` : (e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const latest = [...l.attempts].filter((x) => x.assessmentId === id && x.finishedAt).sort((x, y) => x.finishedAt!.localeCompare(y.finishedAt!)).at(-1);
  const state = test.state;
  if (state.status === 'passed' && latest) return <Result a={a} passed overall={latest.overall ?? 1} byArea={latest.byArea ?? {}} />;
  if (state.status === 'wait' && latest) return <Result a={a} passed={false} overall={latest.overall ?? 0} byArea={latest.byArea ?? {}} retakeAt={state.retakeAt} />;
  if (state.status === 'locked') {
    return <Notice text={`${test.title} opens when every lesson before it is familiar.${latest ? ' After a try that didn’t pass, the lessons need to be familiar again.' : ''}`} href="/path/" />;
  }

  const floors = a.passRule?.areaFloors ?? {};
  return (
    <main data-hold-updates className="mx-auto max-w-[640px] px-4 pb-10 pt-10">
      <h1 className="font-serif text-3xl font-semibold">{test.title}</h1>
      {test.intro ? <p className="mt-3 text-[17px]">{test.intro}</p> : null}
      <ul className="mt-5 space-y-2 text-[16px]">
        <li>
          {test.items} questions, about {Math.max(5, Math.round((test.items * 18) / 60))} minutes.
        </li>
        <li>No feedback until the end. If you leave, your answers are kept and you carry on from where you stopped.</li>
        <li>To pass: {pct(a.passRule?.overall ?? 0.8)} overall, and at least {Object.entries(floors).map(([k, v]) => `${pct(v)} in ${AREA[k]?.name.toLowerCase() ?? k}`).join(', ')}.</li>
        <li>If you don&rsquo;t pass, you can try again the next day, after some practice.</li>
      </ul>
      {error ? (
        <p role="alert" className="mt-5 rounded-xl border border-wrong bg-wrong-wash p-3 text-[15px]">
          {error}
        </p>
      ) : null}
      <button type="button" onClick={() => void begin()} disabled={busy} className="mt-8 min-h-14 w-full rounded-xl bg-accent font-medium text-accent-ink disabled:opacity-50">
        {state.status === 'in_progress' ? 'Carry on' : 'Start'}
      </button>
      <Link href="/" className="mt-3 inline-flex min-h-12 w-full items-center justify-center rounded-xl border border-line">
        Not now
      </Link>
    </main>
  );
}

function Result({ a, passed, overall, byArea, retakeAt }: { a: ContentAssessment; passed: boolean; overall: number; byArea: Record<string, number>; retakeAt?: number }) {
  const floors = a.passRule?.areaFloors ?? {};
  const short = Object.entries(floors).filter(([k, v]) => (byArea[k] ?? 0) < v);
  return (
    <main className="mx-auto max-w-[640px] px-4 pb-10 pt-10" data-test-result={passed ? 'passed' : 'not-passed'}>
      <h1 className="font-serif text-3xl font-semibold">{passed ? 'Passed' : 'Not yet'}</h1>
      <p className="mt-3 text-[17px]">
        {a.title?.en ?? 'Test'}: {pct(overall)} overall.{' '}
        {passed ? 'Well done. The next unit is open.' : retakeAt ? `You can try again from ${when(retakeAt)}.` : ''}
      </p>
      <ul className="mt-6 space-y-3" aria-label="Score by area">
        {Object.entries(floors).map(([k, min]) => {
          const got = byArea[k] ?? 0;
          const ok = got >= min;
          return (
            <li key={k} data-area={k} className="flex items-center justify-between gap-3 rounded-xl border border-line bg-surface px-4 py-3">
              <span className="min-w-0">
                <span className="block font-medium">{AREA[k]?.name ?? k}</span>
                <span className="block text-[14px] text-muted">Needed {pct(min)}</span>
              </span>
              <span className={`shrink-0 font-semibold ${ok ? 'text-correct' : 'text-wrong'}`}>
                {pct(got)} {ok ? '✓' : '✕'}
              </span>
            </li>
          );
        })}
      </ul>
      {!passed && short.length ? (
        <div className="mt-6">
          <h2 className="font-serif text-xl font-semibold">What to practise</h2>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-[16px]">
            {short.map(([k]) => (
              <li key={k}>{AREA[k]?.tip ?? 'Practise this area.'}</li>
            ))}
          </ul>
        </div>
      ) : null}
      <Link href="/" className="mt-8 inline-flex min-h-12 w-full items-center justify-center rounded-xl bg-accent font-medium text-accent-ink">
        Done
      </Link>
    </main>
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
