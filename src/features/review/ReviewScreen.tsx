'use client';

// Review (FR-070–FR-073): the teacher approves, approves with an edit, or returns each draft item.
// A decision is shown as saved only after the database has answered that it was stored. It reaches
// learners only after the owner pulls it into the content and commits it (reviews-pull.mjs).

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Card, PageTitle } from '@/components/ui';
import { fetchDraftBundle } from '@/content/source';
import type { Bundle } from '@/content/types';
import { editableFields } from '@/lib/review-rules.mjs';
import { CloudError, callCloud, cloudConfig } from '@/services/cloud';
import { ItemView } from './ItemView';
import { buildQueue, currentDecisions, restOfLesson, type Decision, type LessonGroup, type ReviewItem } from './queue';
import { looksLikeCode, setTeacherCode, takeCodeFromAddress, useTeacherCode } from './teacher-code';

const BUILD = process.env.NEXT_PUBLIC_BUILD ?? 'development';
const newId = () => (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`);
const LABEL: Record<Decision['decision'], string> = { approve: 'Approved', approve_edit: 'Approved with edits', return: 'Returned' };

function errorText(e: unknown): string {
  return e instanceof CloudError ? e.message : 'Something went wrong. Try again.';
}

function CodeForm({ message }: { message?: string }) {
  const [code, setCode] = useState('');
  return (
    <Card>
      <h2 className="font-serif text-xl font-semibold">Teacher code</h2>
      <p className="mt-2 text-muted">Open the review link you were sent, or paste the code from it here.</p>
      {message ? (
        <p role="alert" className="mt-3 rounded-lg border border-wrong bg-wrong-wash p-3 text-[15px]">
          {message}
        </p>
      ) : null}
      <form
        className="mt-4 flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (looksLikeCode(code)) setTeacherCode(code.trim());
        }}
      >
        <label className="flex flex-col gap-1 text-[15px]">
          Code
          <input value={code} onChange={(e) => setCode(e.target.value)} autoComplete="off" spellCheck={false} className="min-h-12 rounded-lg border border-line bg-surface px-3 font-mono text-[15px]" />
        </label>
        <button type="submit" disabled={!looksLikeCode(code)} className="min-h-12 rounded-xl bg-accent font-medium text-accent-ink disabled:opacity-40">
          Open Review
        </button>
      </form>
    </Card>
  );
}

type Mode = 'idle' | 'edit' | 'return';

function DecisionForm({ item, decided, onSave }: { item: ReviewItem; decided?: Decision; onSave: (d: Omit<Decision, 'id'>, id?: string) => Promise<void> }) {
  const [mode, setMode] = useState<Mode>('idle');
  const [note, setNote] = useState('');
  const fields = useMemo(() => editableFields(item.data, { skipSteps: false }), [item.data]);
  const [values, setValues] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pendingId, setPendingId] = useState<string | undefined>();
  const [changing, setChanging] = useState(false);

  const edit = Object.fromEntries(fields.filter((f) => values[f.path] !== undefined && values[f.path].trim() !== '' && values[f.path] !== f.value).map((f) => [f.path, values[f.path]]));
  const save = async (decision: Decision['decision']) => {
    setSaving(true);
    setError(null);
    // One id per attempted decision: a retry after a failure is stored once (submit_reviews).
    const id = pendingId ?? newId();
    setPendingId(id);
    try {
      await onSave({ item_id: item.id, item_kind: item.kind, item_hash: item.hash, decision, edit: decision === 'approve_edit' ? edit : null, note: note.trim() || null, bulk: false }, id);
      setMode('idle');
      setPendingId(undefined);
      setChanging(false);
      setNote('');
      setValues({});
    } catch (e) {
      setError(errorText(e));
    } finally {
      setSaving(false);
    }
  };

  if (decided && !changing) {
    return (
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-paper p-3" data-decided={decided.decision}>
        <p className="text-[15px]">
          <span className={`font-semibold ${decided.decision === 'return' ? 'text-wrong' : 'text-correct'}`}>{LABEL[decided.decision]}</span>
          <span className="text-muted"> · saved{decided.bulk ? ' with the rest of the lesson' : ''}</span>
          {decided.note ? <span className="block text-muted">“{decided.note}”</span> : null}
        </p>
        <button type="button" onClick={() => setChanging(true)} className="min-h-11 px-3 text-sm text-accent underline">
          Change
        </button>
      </div>
    );
  }

  return (
    <div className="mt-4 border-t border-line pt-4" data-hold-updates={mode !== 'idle' || note ? '' : undefined}>
      {mode === 'idle' ? (
        <div className="grid grid-cols-3 gap-2">
          <button type="button" data-action="approve" disabled={saving} onClick={() => void save('approve')} className="min-h-12 rounded-xl bg-accent px-2 text-[15px] font-medium text-accent-ink disabled:opacity-50">
            Approve
          </button>
          <button type="button" data-action="edit" onClick={() => setMode('edit')} className="min-h-12 rounded-xl border border-accent px-2 text-[15px] text-accent">
            Approve with edit
          </button>
          <button type="button" data-action="return" onClick={() => setMode('return')} className="min-h-12 rounded-xl border border-wrong px-2 text-[15px] text-wrong">
            Return
          </button>
        </div>
      ) : null}

      {mode === 'edit' ? (
        <div className="space-y-3">
          <p className="text-[15px] text-muted">Correct any text below. Only what you change is sent.</p>
          {fields.map((f) => {
            const arabic = f.path.endsWith('.ar') || f.path === 'ar';
            return (
              <label key={f.path} className="flex flex-col gap-1 text-[13px] text-muted">
                <span className="font-mono">{f.path}{f.added ? ' (add)' : ''}</span>
                <input
                  value={values[f.path] ?? f.value}
                  onChange={(e) => setValues((v) => ({ ...v, [f.path]: e.target.value }))}
                  lang={arabic ? 'ar' : undefined}
                  dir={arabic ? 'rtl' : undefined}
                  spellCheck={!arabic}
                  data-field={f.path}
                  className={`min-h-12 rounded-lg border border-line bg-surface px-3 text-ink ${arabic ? 'ar text-[24px]' : 'text-[16px]'}`}
                />
              </label>
            );
          })}
        </div>
      ) : null}

      {mode !== 'idle' ? (
        <div className="mt-3 space-y-3">
          <label className="flex flex-col gap-1 text-[15px]">
            {mode === 'return' ? 'What needs changing? (required)' : 'Note (optional)'}
            <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={3} maxLength={2000} data-field="note" className="rounded-lg border border-line bg-surface p-3 text-[16px]" />
          </label>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={() => { setMode('idle'); setError(null); }} className="min-h-12 rounded-xl border border-line text-[15px]">
              Cancel
            </button>
            {mode === 'edit' ? (
              <button type="button" data-action="save-edit" disabled={saving || !Object.keys(edit).length} onClick={() => void save('approve_edit')} className="min-h-12 rounded-xl bg-accent text-[15px] font-medium text-accent-ink disabled:opacity-40">
                Approve with these edits
              </button>
            ) : (
              <button type="button" data-action="save-return" disabled={saving || !note.trim()} onClick={() => void save('return')} className="min-h-12 rounded-xl bg-wrong text-[15px] font-medium text-wrong-ink disabled:opacity-40">
                Return it
              </button>
            )}
          </div>
        </div>
      ) : null}
      {decided && changing ? (
        <button type="button" onClick={() => setChanging(false)} className="mt-2 min-h-11 px-1 text-sm text-muted underline">
          Keep my earlier decision
        </button>
      ) : null}
      {saving ? <p className="mt-2 text-sm text-muted" aria-live="polite">Saving…</p> : null}
      {error ? (
        <p role="alert" className="mt-2 rounded-lg border border-wrong bg-wrong-wash p-3 text-[15px]">
          Not saved. {error}
        </p>
      ) : null}
    </div>
  );
}

function LessonSection({ group, decided, lessonTitle, save, saveBulk }: { group: LessonGroup; decided: Map<string, Decision>; lessonTitle: (id: string) => string; save: (d: Omit<Decision, 'id'>, id?: string) => Promise<void>; saveBulk: (items: ReviewItem[]) => Promise<void> }) {
  const rest = restOfLesson(group, decided);
  const explicitLeft = group.items.filter((i) => !decided.has(i.id) && i.explicit).length;
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const done = group.items.filter((i) => decided.has(i.id)).length;
  return (
    <section aria-labelledby={`h-${group.lessonId}`} className="mb-8">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <h2 id={`h-${group.lessonId}`} className="font-serif text-2xl font-semibold">
          {group.title}
        </h2>
        <span className="text-sm text-muted" data-progress={group.lessonId}>
          {done} of {group.items.length} decided
        </span>
      </div>
      <div className="mb-3 flex flex-wrap items-center gap-3 text-[15px]">
        <Link href={`/lesson/?id=${encodeURIComponent(group.lessonId)}&mode=preview`} className="inline-flex min-h-11 items-center rounded-xl border border-accent px-4 font-medium text-accent">
          Play this lesson
        </Link>
        <span className="text-muted">See it as a learner will. Nothing is saved.</span>
      </div>
      <ol className="space-y-4">
        {group.items.map((item) => (
          <li key={item.id} data-item={item.id}>
            <Card>
              <ItemView item={item} lessonTitle={lessonTitle} />
              <DecisionForm item={item} decided={decided.get(item.id)} onSave={save} />
            </Card>
          </li>
        ))}
      </ol>
      {rest.length ? (
        <div className="mt-4">
          {confirming ? (
            <div className="rounded-xl border border-accent p-4">
              <p className="text-[15px]">
                Approve the {rest.length} item{rest.length === 1 ? '' : 's'} of this lesson you haven&rsquo;t decided yet?
                {explicitLeft ? ` ${explicitLeft} flagged Qur’anic, religious or Tajweed item${explicitLeft === 1 ? '' : 's'} still need${explicitLeft === 1 ? 's' : ''} your own decision.` : ''}
              </p>
              <div className="mt-3 grid grid-cols-2 gap-2">
                <button type="button" onClick={() => setConfirming(false)} className="min-h-12 rounded-xl border border-line">
                  Cancel
                </button>
                <button
                  type="button"
                  data-action="approve-rest-confirm"
                  onClick={() => {
                    setError(null);
                    saveBulk(rest).then(() => setConfirming(false), (e: unknown) => setError(errorText(e)));
                  }}
                  className="min-h-12 rounded-xl bg-accent font-medium text-accent-ink"
                >
                  Approve {rest.length}
                </button>
              </div>
            </div>
          ) : (
            <button type="button" data-action="approve-rest" onClick={() => setConfirming(true)} className="min-h-12 w-full rounded-xl border border-accent text-[15px] text-accent">
              Approve the rest of this lesson
            </button>
          )}
          {error ? (
            <p role="alert" className="mt-2 rounded-lg border border-wrong bg-wrong-wash p-3 text-[15px]">
              Not saved. {error}
            </p>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}

export function ReviewScreen() {
  const code = useTeacherCode();
  const [teacher, setTeacher] = useState<string | null | undefined>(undefined);
  const [problem, setProblem] = useState<string | undefined>();
  const [bundle, setBundle] = useState<Bundle | null>(null);
  const [decisions, setDecisions] = useState<Decision[]>([]);

  useEffect(() => takeCodeFromAddress(), []);

  useEffect(() => {
    if (!code) return;
    let live = true;
    (async () => {
      try {
        const who = await callCloud<{ teacher: string | null }>('whoami', {}, code);
        if (!live) return;
        if (!who?.teacher) {
          setTeacher(null);
          setProblem('This teacher code isn’t recognised. Check the link, or ask for a new one.');
          return;
        }
        const [b, mine] = await Promise.all([fetchDraftBundle(), callCloud<Decision[]>('my_reviews', {}, code)]);
        if (!live) return;
        setBundle(b);
        setDecisions(mine ?? []);
        setTeacher(who.teacher);
        setProblem(undefined);
      } catch (e) {
        if (live) {
          setTeacher(null);
          setProblem(errorText(e));
        }
      }
    })();
    return () => {
      live = false;
    };
  }, [code]);

  const groups = useMemo(() => (bundle ? buildQueue(bundle) : []), [bundle]);
  const decided = useMemo(() => currentDecisions(groups, decisions), [groups, decisions]);
  const titleOf = useCallback((id: string) => bundle?.lessons.find((l) => l.id === id)?.title.en ?? id, [bundle]);

  const send = useCallback(
    async (list: Decision[]) => {
      await callCloud<number>('submit_reviews', { decisions: list.map((d) => ({ ...d, content_version: BUILD })) }, code!);
      // Shown as saved only now, after the database has answered.
      setDecisions((prev) => [...prev, ...list.map((d) => ({ ...d, reviewer: teacher ?? undefined, decided_at: new Date().toISOString() }))]);
    },
    [code, teacher],
  );
  const save = useCallback((d: Omit<Decision, 'id'>, id?: string) => send([{ ...d, id: id ?? newId() }]), [send]);
  const saveBulk = useCallback((items: ReviewItem[]) => send(items.map((i) => ({ id: newId(), item_id: i.id, item_kind: i.kind, item_hash: i.hash, decision: 'approve', edit: null, note: null, bulk: true }))), [send]);

  const total = groups.reduce((n, g) => n + g.items.length, 0);
  const left = groups.reduce((n, g) => n + g.items.filter((i) => !decided.has(i.id)).length, 0);

  return (
    <>
      <PageTitle lead="Approve each item, correct it, or return it with a note. Your decisions reach learners after the owner brings them into the course.">Review</PageTitle>
      {!cloudConfig() ? (
        <Card>
          <p>This copy of the app isn&rsquo;t connected to the review database, so decisions can&rsquo;t be saved here.</p>
        </Card>
      ) : !code || teacher === null ? (
        <>
          <CodeForm message={code ? problem : undefined} />
          {code ? (
            <button type="button" onClick={() => setTeacherCode(null)} className="mt-3 min-h-11 px-1 text-sm text-muted underline">
              Forget this code
            </button>
          ) : null}
        </>
      ) : teacher === undefined ? (
        <p className="text-muted">Checking your code…</p>
      ) : (
        <>
          <Card className="mb-6">
            <p className="text-[15px]">
              Signed in to Review as <strong data-testid="reviewer">{teacher}</strong>. {left ? `${left} of ${total} items to decide.` : total ? `All ${total} items decided. Thank you.` : 'Nothing is waiting for review.'}
            </p>
            <button type="button" onClick={() => setTeacherCode(null)} className="mt-2 min-h-11 px-1 text-sm text-muted underline">
              Sign out of Review on this device
            </button>
          </Card>
          {groups.map((g) => (
            <LessonSection key={g.lessonId} group={g} decided={decided} lessonTitle={titleOf} save={save} saveBulk={saveBulk} />
          ))}
        </>
      )}
    </>
  );
}
