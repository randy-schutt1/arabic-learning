'use client';

// Notes (curriculum 05 § 9, T3): reread what has been taught. Learners see approved content only;
// ?mode=preview shows the drafts, marked as drafts, for the owner and the teacher. Nothing here is graded.

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { Card, PageTitle } from '@/components/ui';
import { approvedBundle, fetchDraftBundle } from '@/content/source';
import type { BankItem, Bundle } from '@/content/types';
import { isSpeakable } from '@/lib/arabic.mjs';
import { Ar, AudioButton } from '@/features/steps/Ar';
import { BankProvider, bankOf } from './bank';
import { GrammarDetail, LessonSummary, LetterCard } from './Teach';

const SECTIONS = [
  { id: 'letters', label: 'Letters' },
  { id: 'grammar', label: 'Grammar' },
  { id: 'words', label: 'Words' },
  { id: 'lessons', label: 'Lessons' },
] as const;

function lessonsInOrder(b: Bundle) {
  const order = new Map(b.units.flatMap((u) => u.lessons.map((l, i) => [l.id, u.order * 1000 + i] as const)));
  return [...b.lessons].sort((x, y) => (order.get(x.id) ?? 0) - (order.get(y.id) ?? 0));
}

export function NotesScreen() {
  const preview = useSearchParams().get('mode') === 'preview';
  const [draft, setDraft] = useState<Bundle | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (preview) fetchDraftBundle().then(setDraft, (e: Error) => setError(e.message));
  }, [preview]);
  const bundle = preview ? draft : approvedBundle;
  const bank = useMemo(() => (bundle ? bankOf(bundle) : new Map()), [bundle]);

  if (error) return <p role="alert">{error}</p>;
  if (!bundle) return <p className="text-muted">Loading…</p>;
  const lessons = lessonsInOrder(bundle);
  const taughtIn = new Map<string, string>();
  for (const l of lessons) for (const id of Object.values(l.introduces ?? {}).flat()) if (!taughtIn.has(id)) taughtIn.set(id, l.id);
  const byLesson = (kind: string) => [...bank.values()].filter((i) => i.kind === kind).sort((a, b) => lessons.findIndex((l) => l.id === taughtIn.get(a.id)) - lessons.findIndex((l) => l.id === taughtIn.get(b.id)));
  const letters = byLesson('sound');
  const grammar = byLesson('grammar');
  const words = byLesson('vocab');

  return (
    <BankProvider bundle={bundle}>
      <PageTitle lead={preview ? 'Draft notes: everything written so far, including what your teacher has not approved yet.' : 'Everything you have been taught, to read again. Nothing here is a test.'}>
        Notes{preview ? <span className="ml-3 rounded-full border border-draft px-2 py-0.5 align-middle text-[13px] font-normal text-draft">Draft</span> : null}
      </PageTitle>
      <nav aria-label="Notes sections" className="mb-6 flex flex-wrap gap-2">
        {SECTIONS.map((s) => (
          <a key={s.id} href={`#${s.id}`} className="inline-flex min-h-11 items-center rounded-full border border-line px-4 text-[15px] hover:border-accent">
            {s.label}
          </a>
        ))}
      </nav>
      {!lessons.length ? (
        <Card>
          <p>Notes fill in as your lessons are approved by your teacher.</p>
          <Link href="/notes/?mode=preview" className="mt-3 inline-flex min-h-11 items-center text-accent underline">
            See the draft notes
          </Link>
        </Card>
      ) : null}

      <section id="letters" aria-labelledby="h-letters" className="mb-10 scroll-mt-6">
        <h2 id="h-letters" className="mb-3 font-serif text-2xl font-semibold">Letters</h2>
        {letters.length ? (
          <ol className="space-y-4">
            {letters.map((l) => (
              <li key={l.id}>
                <Card>
                  <LetterCard item={l} bank={bank} showTranslit />
                </Card>
              </li>
            ))}
          </ol>
        ) : (
          <p className="text-muted">None yet.</p>
        )}
      </section>

      <section id="grammar" aria-labelledby="h-grammar" className="mb-10 scroll-mt-6">
        <h2 id="h-grammar" className="mb-3 font-serif text-2xl font-semibold">Grammar</h2>
        {grammar.length ? (
          <ol className="space-y-4">
            {grammar.map((g: BankItem) => (
              <li key={g.id}>
                <Card>
                  <h3 className="text-[19px] font-semibold">{g.name?.en}</h3>
                  {g.name?.ar ? <Ar text={g.name} size="small" className="mt-1" /> : null}
                  {g.explanation?.short ? <p className="mt-3 text-[16px]">{g.explanation.short}</p> : null}
                  {g.examples?.length ? (
                    <ul className="my-4 space-y-2">
                      {g.examples.map((e, i) => (
                        <li key={i} className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-2">
                          <span className="min-w-0 text-[15px] text-muted">{e.en}</span>
                          <span className="flex min-w-0 flex-wrap items-center justify-end gap-3">
                            <Ar text={e} size="medium" />
                            {isSpeakable(e) ? <AudioButton text={e} size="sm" /> : null}
                          </span>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                  <GrammarDetail point={g} />
                </Card>
              </li>
            ))}
          </ol>
        ) : (
          <p className="text-muted">None yet.</p>
        )}
      </section>

      <section id="words" aria-labelledby="h-words" className="mb-10 scroll-mt-6">
        <h2 id="h-words" className="mb-3 font-serif text-2xl font-semibold">Words and phrases</h2>
        {words.length ? (
          <Card>
            <ul className="divide-y divide-line">
              {words.map((w: BankItem) => (
                <li key={w.id} className="flex min-h-14 flex-wrap items-center justify-between gap-3 py-2">
                  <span className="min-w-0 text-[15px]">
                    {w.lemma?.en}
                    {w.feminine ? <span className="block text-[13px] text-muted">for a woman: {w.feminine.ar}</span> : null}
                  </span>
                  <span className="flex min-w-0 flex-wrap items-center justify-end gap-3">
                    {w.lemma ? <Ar text={w.lemma} size="small" /> : null}
                    {w.lemma && isSpeakable(w.lemma) ? <AudioButton text={w.lemma} size="sm" /> : null}
                  </span>
                </li>
              ))}
            </ul>
          </Card>
        ) : (
          <p className="text-muted">None yet.</p>
        )}
      </section>

      <section id="lessons" aria-labelledby="h-lessons" className="mb-10 scroll-mt-6">
        <h2 id="h-lessons" className="mb-3 font-serif text-2xl font-semibold">Lessons</h2>
        {lessons.length ? (
          <ol className="space-y-4">
            {lessons.map((l) => (
              <li key={l.id}>
                <Card>
                  <h3 className="mb-3 text-[19px] font-semibold">{l.title.en}</h3>
                  <LessonSummary lesson={l} heading="What it teaches" />
                </Card>
              </li>
            ))}
          </ol>
        ) : (
          <p className="text-muted">None yet.</p>
        )}
      </section>
    </BankProvider>
  );
}
