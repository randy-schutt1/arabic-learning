'use client';

// The teaching layer's views (curriculum 05 § 9, approved 2026-11-11):
//   LearnCard     T1: a new word, phrase or letter, drawn from its bank item
//   GrammarMore   T2/T6: the full explanation, the table, and "Watch out"
//   LessonSummary T4: "You can now…" and the lesson's new items (end screen and Notes)
// None of this is graded.

import { useState } from 'react';
import type { ArabicText, BankItem, GrammarTable, Lesson } from '@/content/types';
import { isSpeakable } from '@/lib/arabic.mjs';
import { Ar, AudioButton } from '@/features/steps/Ar';
import { useBank, type Bank } from './bank';
import { Mixed } from '@/components/Mixed';
import { introducedOf, paragraphs, watchOutOrder } from './teaching';

const FORMS: { key: 'isolated' | 'initial' | 'medial' | 'final'; label: string }[] = [
  { key: 'isolated', label: 'Alone' },
  { key: 'initial', label: 'At the start' },
  { key: 'medial', label: 'In the middle' },
  { key: 'final', label: 'At the end' },
];

function Said({ t, big = false, showTranslit }: { t: ArabicText; big?: boolean; showTranslit: boolean }) {
  return (
    <div className="flex flex-col items-center gap-3">
      <Ar text={t} size={big ? 'hero' : 'large'} rule={big} translit={showTranslit} />
      {isSpeakable(t) ? <AudioButton text={t} big={big} /> : null}
    </div>
  );
}

export function LetterCard({ item, bank, showTranslit }: { item: BankItem; bank: Bank; showTranslit: boolean }) {
  const contrasts = (item.contrasts ?? []).map((id) => bank.get(id)).filter(Boolean) as BankItem[];
  return (
    <div data-learn="letter">
      <p className="mb-4 text-[15px] font-medium uppercase tracking-wide text-muted">New letter</p>
      <p lang="ar" dir="rtl" className="ar copybook mx-auto mb-2 w-fit text-center text-[96px] leading-none">
        {item.letter}
      </p>
      {item.name ? (
        <div className="mb-5 flex flex-col items-center gap-2">
          <p className="text-[19px]">
            <span className="font-semibold">{item.name.en}</span>
          </p>
          <Said t={item.name} showTranslit={showTranslit} />
        </div>
      ) : null}
      {item.forms ? (
        <div className="mb-5">
          <p className="mb-2 text-[15px] text-muted">Its shape changes with its place in a word:</p>
          <ol className="grid grid-cols-4 gap-2" dir="rtl" aria-label="Letter forms">
            {FORMS.map((f) =>
              item.forms?.[f.key] ? (
                <li key={f.key} className="flex flex-col items-center rounded-xl border border-line bg-surface px-1 py-2" dir="ltr">
                  <span lang="ar" dir="rtl" className="ar text-[40px] leading-tight">
                    {item.forms[f.key]}
                  </span>
                  <span className="text-center text-[12px] leading-tight text-muted">{f.label}</span>
                </li>
              ) : null,
            )}
          </ol>
        </div>
      ) : null}
      {item.articulation ? (
        <p className="mb-3 text-[16px]">
          <span className="font-semibold">How to say it: </span>
          {item.articulation}
        </p>
      ) : null}
      {contrasts.length ? (
        <p className="text-[16px]">
          <span className="font-semibold">Don&rsquo;t confuse it with </span>
          {contrasts.map((c, i) => (
            <span key={c.id}>
              {i ? ' or ' : ''}
              <span lang="ar" dir="rtl" className="ar text-[24px]">
                {c.letter}
              </span>{' '}
              ({c.name?.en})
            </span>
          ))}
          .
        </p>
      ) : null}
    </div>
  );
}

export function WordCard({ item, showTranslit }: { item: BankItem; showTranslit: boolean }) {
  const phrase = item.pos === 'phrase' || item.id.startsWith('p.');
  const gender = item.gender === 'f' ? 'feminine' : item.gender === 'm' ? 'masculine' : null;
  return (
    <div data-learn={phrase ? 'phrase' : 'word'}>
      <p className="mb-4 text-[15px] font-medium uppercase tracking-wide text-muted">{phrase ? 'New phrase' : 'New word'}</p>
      {item.lemma ? <Said t={item.lemma} big showTranslit={showTranslit} /> : null}
      <p className="mt-5 text-center text-[22px] font-semibold">{item.lemma?.en}</p>
      {gender && !phrase ? <p className="mt-1 text-center text-[15px] text-muted">{gender}</p> : null}
      {item.feminine ? (
        <div className="mt-6 rounded-xl border border-line bg-surface p-4">
          <p className="mb-2 text-[15px] text-muted">{phrase ? 'To a woman:' : 'For a woman:'}</p>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="min-w-0 text-[16px]">{item.feminine.en}</span>
            <span className="flex min-w-0 flex-wrap items-center justify-end gap-3">
              <Ar text={item.feminine} size="medium" translit={showTranslit} />
              {isSpeakable(item.feminine) ? <AudioButton text={item.feminine} compact /> : null}
            </span>
          </div>
        </div>
      ) : null}
      {item.plural ? (
        <div className="mt-3 flex items-center justify-between gap-3 rounded-xl border border-line bg-surface p-4">
          <span className="min-w-0 text-[15px] text-muted">Plural</span>
          <span className="flex shrink-0 items-center gap-3">
            <Ar text={item.plural} size="medium" translit={showTranslit} />
            {isSpeakable(item.plural) ? <AudioButton text={item.plural} compact /> : null}
          </span>
        </div>
      ) : null}
    </div>
  );
}

/** T1: the card for whatever the learn step presents. */
export function LearnCard({ targets, showTranslit }: { targets?: string[]; showTranslit: boolean }) {
  const bank = useBank();
  const item = bank.get(targets?.[0] ?? '');
  if (!item) return <p className="text-muted">This card&rsquo;s item isn&rsquo;t in the content.</p>;
  return item.kind === 'sound' ? <LetterCard item={item} bank={bank} showTranslit={showTranslit} /> : <WordCard item={item} showTranslit={showTranslit} />;
}

function Cell({ c }: { c: string | ArabicText }) {
  if (typeof c === 'string') {
    // A cell of Arabic letters (e.g. the sun letters) in the Arabic font, right to left, spaced out.
    if (/[؀-ۿ]/.test(c) && !/[A-Za-z]/.test(c)) {
      return (
        <span lang="ar" dir="rtl" className="ar text-[24px] [word-spacing:0.35em]">
          {c}
        </span>
      );
    }
    return <>{c}</>;
  }
  return (
    <span className="inline-flex flex-col items-center gap-1">
      <Ar text={c} size="small" />
      {isSpeakable(c) ? <AudioButton text={c} compact /> : null}
    </span>
  );
}

export function Table({ table }: { table: GrammarTable }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-left text-[15px]">
        <thead>
          <tr>
            {table.head.map((h, i) => (
              <th key={i} scope="col" className="border-b border-line px-2 py-2 font-semibold text-muted">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {table.rows.map((row, r) => (
            <tr key={r}>
              {row.map((c, i) => (
                <td key={i} className="border-b border-line px-2 py-2 align-middle">
                  <Cell c={c} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** T2: what "More" shows for one grammar point. With `reteachTag` (T6), the matching "Watch out" comes first. */
export function GrammarDetail({ point, reteachTag }: { point: BankItem; reteachTag?: string }) {
  const watch = watchOutOrder(point, reteachTag);
  return (
    <div className="space-y-4" data-grammar-more={point.id}>
      {paragraphs(point.explanation?.full).map((p, i) => (
        <p key={i} className="text-[16px] leading-relaxed">
          {p}
        </p>
      ))}
      {point.explanation?.table ? <Table table={point.explanation.table} /> : null}
      {watch.length ? (
        <div className="rounded-xl border border-wrong bg-wrong-wash p-3">
          <p className="mb-2 font-semibold">Watch out</p>
          <ul className="space-y-2 text-[15px]">
            {watch.map((e) => (
              <li key={e.tag} data-watch-out={e.tag}>
                Not <span className="line-through">{e.wrong}</span> but <strong>{e.right}</strong>. {e.why}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}

/** T2: the "More" button under an explain card, and what it opens. A re-teach (T6) opens it at once. */
export function GrammarMore({ points, reteachTag }: { points: BankItem[]; reteachTag?: string }) {
  const [open, setOpen] = useState(!!reteachTag);
  if (!points.length) return null;
  return (
    <div className="mt-6">
      <button type="button" aria-expanded={open} data-action="more" onClick={() => setOpen((o) => !o)} className="min-h-11 rounded-xl border border-accent px-4 text-[15px] font-medium text-accent">
        {open ? 'Less' : 'More'}
      </button>
      {open ? (
        <div className="mt-4 space-y-6">
          {points.map((p) => (
            <GrammarDetail key={p.id} point={p} reteachTag={reteachTag} />
          ))}
        </div>
      ) : null}
    </div>
  );
}

/** T4: "You can now…" and the lesson's new items, with audio. */
export function LessonSummary({ lesson, heading = 'You can now' }: { lesson: Pick<Lesson, 'id' | 'objectives' | 'introduces'>; heading?: string }) {
  const bank = useBank();
  const items = introducedOf(lesson as { introduces?: Record<string, string[]> })
    .map((id) => bank.get(id))
    .filter(Boolean) as (BankItem & { kind: string })[];
  return (
    <div className="text-left" data-summary={lesson.id}>
      <p className="mb-2 font-semibold">{heading}</p>
      <ul className="mb-5 list-disc space-y-1 pl-5 text-[16px]">
        {lesson.objectives.map((o) => (
          <li key={o.id}>
            <Mixed text={o.canDo.replace(/^I can /, '')} />
          </li>
        ))}
      </ul>
      {items.length ? (
        <>
          <p className="mb-2 font-semibold">New in this lesson</p>
          <ul className="divide-y divide-line">
            {items.map((it) => {
              const t = it.kind === 'sound' ? it.name : it.kind === 'grammar' ? it.name : it.lemma;
              return (
                <li key={it.id} className="flex min-h-14 flex-wrap items-center justify-between gap-3 py-2">
                  <span className="min-w-0 text-[15px]">{it.kind === 'grammar' ? `Rule: ${it.name?.en}` : t?.en}</span>
                  <span className="flex min-w-0 flex-wrap items-center justify-end gap-3">
                    {it.kind === 'sound' ? (
                      <span lang="ar" dir="rtl" className="ar text-[32px]">
                        {it.letter}
                      </span>
                    ) : t?.ar ? (
                      <Ar text={t} size="small" />
                    ) : null}
                    {t && isSpeakable(t) ? <AudioButton text={t} compact /> : null}
                  </span>
                </li>
              );
            })}
          </ul>
        </>
      ) : null}
    </div>
  );
}
