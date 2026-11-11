'use client';

// How one item looks in Review (FR-070): its Arabic large, with English, transliteration and audio
// in each voice; then every other field, the flags, the source alignment and where it is used.
// Generic over item kinds, so nothing an item holds is hidden from the teacher.

import type { ReactNode } from 'react';
import type { ArabicText } from '@/content/types';
import { Ar, AudioButton } from '@/features/steps/Ar';
import type { ReviewItem } from './queue';

const HIDDEN = new Set(['review', 'reviewHash', 'sources', 'clips', 'kind', 'id', 'arBare', 'schemaVersion']);
const KIND_LABEL: Record<string, string> = { lesson: 'Lesson', step: 'Step', vocab: 'Word or phrase', grammar: 'Grammar point', sound: 'Letter' };
const FLAG_LABEL: Record<string, string> = {
  diacritics: 'harakat',
  translation: 'translation',
  grammar_explanation: 'grammar explanation',
  pronunciation: 'pronunciation',
  tajweed: 'Tajweed',
  quranic_citation: 'Qur’anic citation',
  religious_content: 'religious content',
  audio_quality: 'audio',
  cultural_note: 'cultural note',
  dialect_leak: 'dialect',
};

const isArabicText = (v: unknown): v is ArabicText => !!v && typeof v === 'object' && typeof (v as ArabicText).ar === 'string' && typeof (v as ArabicText).en === 'string';
const humanize = (k: string) => k.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/_/g, ' ').toLowerCase();

function ArabicRow({ t }: { t: ArabicText }) {
  return (
    <div className="flex flex-wrap items-center justify-end gap-3">
      <div className="flex min-w-0 flex-1 flex-col">
        <span className="text-[15px]">{t.en || <span className="text-muted">(no English)</span>}</span>
        {t.translit ? <span className="text-[14px] italic text-muted">{t.translit}</span> : null}
      </div>
      {t.ar ? <Ar text={t} size={t.diacritics === 'none' ? 'large' : 'medium'} /> : null}
      {t.clips?.tts.length ? (
        <span className="flex gap-1">
          {t.clips.tts.map((c, i) => (
            <AudioVoice key={c.voice} t={t} voice={c.voice!} n={i} />
          ))}
        </span>
      ) : t.ar && t.diacritics !== 'none' ? (
        <AudioButton text={t} compact />
      ) : null}
    </div>
  );
}

/** The teacher hears every voice a learner can choose, not only their own. */
function AudioVoice({ t, voice, n }: { t: ArabicText; voice: string; n: number }) {
  const only = { ...t, clips: { tts: t.clips!.tts.filter((c) => c.voice === voice) } };
  return <AudioButton text={only} compact label={`Play voice ${String.fromCharCode(65 + n)}`} />;
}

function Value({ v }: { v: unknown }): ReactNode {
  if (isArabicText(v)) return <ArabicRow t={v} />;
  if (Array.isArray(v)) {
    if (v.every((x) => typeof x !== 'object')) return <span>{v.join(', ')}</span>;
    return (
      <ol className="space-y-2">
        {v.map((x, i) => (
          <li key={i} className="rounded-lg border border-line p-2">
            <Value v={x} />
          </li>
        ))}
      </ol>
    );
  }
  if (v && typeof v === 'object') return <Fields obj={v as Record<string, unknown>} />;
  if (typeof v === 'string' && /[؀-ۿ]/.test(v)) return <span lang="ar" dir="rtl" className="ar text-[24px]">{v}</span>;
  return <span>{String(v)}</span>;
}

export function Fields({ obj }: { obj: Record<string, unknown> }) {
  const entries = Object.entries(obj).filter(([k, v]) => !HIDDEN.has(k) && v !== undefined && v !== '' && !(Array.isArray(v) && !v.length));
  return (
    <dl className="space-y-2">
      {entries.map(([k, v]) => (
        <div key={k} className="grid gap-1 sm:grid-cols-[9rem_1fr] sm:gap-3">
          <dt className="text-[13px] font-medium text-muted">{humanize(k)}</dt>
          <dd className="min-w-0 text-[15px]">
            <Value v={v} />
          </dd>
        </div>
      ))}
    </dl>
  );
}

function headline(item: ReviewItem): ArabicText | null {
  const d = item.data as Record<string, unknown>;
  for (const k of ['lemma', 'name', 'title', 'prompt']) if (isArabicText(d[k]) && (d[k] as ArabicText).ar) return d[k] as ArabicText;
  return null;
}

export function ItemView({ item, lessonTitle }: { item: ReviewItem; lessonTitle: (id: string) => string }) {
  const d = item.data as Record<string, unknown> & { steps?: Record<string, unknown>[]; letter?: string; sources?: { book: string; locator: string; relation?: string }[] };
  const head = headline(item);
  const rest: Record<string, unknown> = { ...d };
  delete rest.steps;
  if (head) for (const k of ['lemma', 'name', 'title']) if (rest[k] === head) delete rest[k];
  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-2 text-[13px]">
        <span className="font-semibold uppercase tracking-wide text-muted">{KIND_LABEL[item.kind]}</span>
        <span className="font-mono text-muted">{item.id}</span>
        {item.flags.map((f) => (
          <span key={f} className={`rounded-full border px-2 py-0.5 ${item.explicit && ['quranic_citation', 'religious_content', 'tajweed'].includes(f) ? 'border-wrong text-wrong' : 'border-draft text-draft'}`}>
            check {FLAG_LABEL[f] ?? f}
          </span>
        ))}
      </div>
      {d.letter ? (
        <p lang="ar" dir="rtl" className="ar mb-2 text-center text-[72px] leading-none">
          {d.letter}
        </p>
      ) : null}
      {head ? (
        <div className="mb-4 rounded-xl bg-paper p-3">
          <ArabicRow t={head} />
        </div>
      ) : null}
      <Fields obj={rest} />
      {d.steps?.length ? (
        <div className="mt-4">
          <p className="mb-2 text-[13px] font-medium text-muted">Its {d.steps.length} steps (approving the lesson approves these)</p>
          <ol className="space-y-2">
            {d.steps.map((s, i) => (
              <li key={String(s.id)}>
                <details className="rounded-lg border border-line">
                  <summary className="flex min-h-11 cursor-pointer items-center gap-2 px-3 text-[15px]">
                    <span className="text-muted">{i + 1}.</span> <span className="font-medium">{humanize(String(s.type))}</span>
                    {isArabicText(s.prompt) && s.prompt.en ? <span className="truncate text-muted">· {s.prompt.en}</span> : null}
                  </summary>
                  <div className="border-t border-line p-3">
                    <Fields obj={s} />
                  </div>
                </details>
              </li>
            ))}
          </ol>
        </div>
      ) : null}
      <div className="mt-4 space-y-1 text-[13px] text-muted">
        {d.sources?.length ? <p>Matches: {d.sources.map((s) => `${s.book} ${s.locator}${s.relation ? ` (${s.relation})` : ''}`).join('; ')}</p> : null}
        {item.kind !== 'lesson' ? <p>Used in: {item.usedIn.map(lessonTitle).join('; ')}</p> : null}
      </div>
    </div>
  );
}
