'use client';

// The step components the pilot lessons need (requirements FR-020). Each shows one task;
// the player owns Check / Continue and the feedback. A step reports its answer through
// `onResponse` (null = not ready), or submits at once with `submit` for self-rated steps.

import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { GradeResult, Response } from '@/domain';
import type { ArabicText, Option, Step } from '@/content/types';
import { isSpeakable } from '@/lib/arabic.mjs';
import { Button } from '@/ui/Button';
import { ChoiceTile, TileGap, type TileState } from '@/ui/ChoiceTile';
import { Ar, AudioButton, AudioSource, BareAudioButton, useArabicVoice, useAudio } from './Ar';
import { SpeakPractice } from '@/features/audio/SpeakPractice';
import { useBank } from '@/features/teaching/bank';
import { GrammarMore, LearnCard } from '@/features/teaching/Teach';
import { morePoints } from '@/features/teaching/teaching';

export interface StepProps {
  step: Step;
  showTranslit: boolean;
  /** Set after Check: the step shows what was right and stops taking input. */
  result?: GradeResult;
  onResponse: (r: Response | null) => void;
  submit: (r: Response) => void;
  /** The pilot phone layout: teaching cards get more room (features/lesson/parts.tsx). */
  roomy?: boolean;
}

const hasArabic = (t?: ArabicText) => !!t && t.ar.trim() !== '';

/**
 * The instruction (English) and, when there is one, the Arabic on the copybook line.
 * `audio`: whether its Play button shows. Graded steps pass `!!result`, so hearing the prompt
 * can't give the answer away (e.g. "Is the l of al- pronounced here?"); it plays after Check.
 */
export function Prompt({ step, showTranslit, hero = 'large', audio = true }: { step: Step; showTranslit: boolean; hero?: 'hero' | 'large' | 'medium'; audio?: boolean }) {
  const p = step.prompt;
  return (
    <div className="mb-6">
      {p?.en ? <p className="text-heading leading-relaxed">{p.en}</p> : null}
      {hasArabic(p) ? (
        <div className="mt-5 flex flex-col items-center gap-3">
          <Ar text={p!} size={hero} rule translit={showTranslit} />
          {audio ? <AudioButton text={p} /> : null}
        </div>
      ) : null}
    </div>
  );
}

/** What a listening step plays. With no Arabic voice on the device, the text is shown instead so the step can still be done. */
function Listen({ say, showTranslit }: { say: ArabicText; showTranslit: boolean }) {
  const voice = useArabicVoice();
  return (
    <div className="mb-6 flex flex-col items-center gap-3">
      <AudioButton text={say} />
      {voice === null && !say.clips ? (
        <>
          <p className="text-small text-muted">Read it instead:</p>
          <Ar text={say} size="large" rule translit={showTranslit} />
        </>
      ) : null}
    </div>
  );
}

function OptionFace({ o, showTranslit }: { o: Option; showTranslit: boolean }) {
  if (o.text && hasArabic(o.text)) return <Ar text={o.text} size={o.text.diacritics === 'none' ? 'large' : 'medium'} translit={showTranslit} />;
  return <span className="text-heading">{o.text?.en}</span>;
}

/** A tile's look after Check: the learner's own pick is correct or wrong; the right answer they missed is revealed. */
function checked(isAnswer: boolean, isPick: boolean): TileState {
  if (isAnswer) return isPick ? 'correct' : 'revealed';
  return isPick ? 'wrong' : 'idle';
}

/** listen_choose, multiple_choice, image_choose, minimal_pair, quran_spot. */
export function ChoiceStep({ step, showTranslit, result, onResponse }: StepProps) {
  const [chosen, setChosen] = useState<string | null>(null);
  const options = step.payload?.options ?? [];
  const arabicOptions = options.every((o) => hasArabic(o.text));
  const answer = String(step.answer);
  return (
    <>
      <Prompt step={step} showTranslit={showTranslit} audio={!!result} />
      {step.payload?.say ? <Listen say={step.payload.say} showTranslit={showTranslit} /> : null}
      <div role="radiogroup" aria-label="Answers" className={arabicOptions ? 'grid grid-cols-3 gap-3' : 'flex flex-col gap-3'}>
        {options.map((o) => {
          const state = result ? checked(o.id === answer, o.id === chosen) : o.id === chosen ? 'selected' : 'idle';
          return (
            <ChoiceTile
              key={o.id}
              role="radio"
              aria-checked={o.id === chosen}
              aria-label={o.text?.en || undefined}
              data-option-id={o.id}
              disabled={!!result}
              state={state}
              align={arabicOptions ? 'center' : 'start'}
              onClick={() => {
                setChosen(o.id);
                onResponse({ choice: o.id });
              }}
            >
              <OptionFace o={o} showTranslit={showTranslit} />
            </ChoiceTile>
          );
        })}
      </div>
    </>
  );
}

/** match: tap one on the right, then its partner on the left (Arabic reads right to left). */
export function MatchStep({ step, showTranslit, result, onResponse }: StepProps) {
  const left = step.payload?.left ?? [];
  const right = step.payload?.right ?? [];
  const answer = (step.answer ?? {}) as Record<string, string>;
  const [pairs, setPairs] = useState<Record<string, string>>({});
  const [pick, setPick] = useState<string | null>(null);
  const update = (next: Record<string, string>) => {
    setPairs(next);
    onResponse(Object.keys(next).length === left.length ? { pairs: next } : null);
  };
  const number = (leftId: string) => left.findIndex((l) => l.id === leftId) + 1;
  const pairedLeftOf = (rightId: string) => Object.keys(pairs).find((l) => pairs[l] === rightId);
  const choose = (side: 'l' | 'r', id: string) => {
    if (result) return;
    if (side === 'l') {
      if (pairs[id]) {
        const next = { ...pairs };
        delete next[id];
        update(next);
        return;
      }
      setPick(id);
      return;
    }
    const owner = pairedLeftOf(id);
    if (owner) {
      const next = { ...pairs };
      delete next[owner];
      update(next);
      return;
    }
    if (pick) {
      update({ ...pairs, [pick]: id });
      setPick(null);
    }
  };
  const cell = (side: 'l' | 'r', id: string, text: ArabicText) => {
    const leftId = side === 'l' ? id : pairedLeftOf(id);
    const n = leftId && pairs[leftId] ? number(leftId) : null;
    const wrong = result && leftId && pairs[leftId] && answer[leftId] !== pairs[leftId];
    const state: TileState = result ? (wrong ? 'wrong' : 'correct') : side === 'l' && pick === id ? 'selected' : 'idle';
    return (
      <ChoiceTile
        key={id}
        data-match-id={id}
        aria-pressed={!!n || pick === id}
        disabled={!!result}
        state={state}
        onClick={() => choose(side, id)}
        badge={n ? <span aria-label={`pair ${n}`}>{n}</span> : undefined}
      >
        {hasArabic(text) ? <Ar text={text} size={text.diacritics === 'none' ? 'large' : 'small'} translit={showTranslit} /> : <span>{text.en}</span>}
      </ChoiceTile>
    );
  };
  return (
    <>
      <Prompt step={step} showTranslit={showTranslit} audio={!!result} />
      <p className="mb-3 text-small text-muted">Tap a letter or word, then its partner. Tap again to undo.</p>
      {/* One grid, a row per pair of tiles, so both tiles in a row are the same height and the two
          columns stay level however different their contents are (a letter beside a name). In
          right-to-left order the first column is on the right. */}
      <div className="grid grid-cols-2 gap-3" dir="rtl" data-match-grid>
        {Array.from({ length: Math.max(left.length, right.length) }, (_, i) => [
          left[i] ? cell('l', left[i].id, left[i].text) : <span key={`l${i}`} />,
          right[i] ? cell('r', right[i].id, right[i].text) : <span key={`r${i}`} />,
        ])}
      </div>
      {result && !result.correct ? (
        <ul className="mt-4 space-y-1 text-small" aria-label="Correct pairs">
          {left.map((l) => (
            <li key={l.id} className="flex items-center gap-3" dir="rtl">
              <Ar text={l.text} size="small" /> ←→ <Ar text={right.find((r) => r.id === answer[l.id])!.text} size="small" />
            </li>
          ))}
        </ul>
      ) : null}
    </>
  );
}

/** sentence_build, word_order: tap tiles into the answer line (right to left); tap a placed tile to take it back. */
export function TilesStep({ step, showTranslit, result, onResponse }: StepProps) {
  const tiles = step.payload?.tiles ?? [];
  const [placed, setPlaced] = useState<number[]>([]);
  const update = (next: number[]) => {
    setPlaced(next);
    onResponse(next.length ? { tiles: next.map((i) => tiles[i]) } : null);
  };
  const tone = result ? (result.correct ? 'border-correct bg-correct-wash' : 'border-wrong bg-wrong-wash') : 'border-line';
  return (
    <>
      <Prompt step={step} showTranslit={showTranslit} audio={!!result} />
      <div dir="rtl" aria-label="Your answer" className={`mb-5 flex min-h-20 flex-wrap items-center gap-2 rounded-xl border-b-2 border-dashed px-2 py-3 ${tone}`}>
        {placed.map((i) => (
          <ChoiceTile key={i} size="word" data-tile={tiles[i]} disabled={!!result} state={result ? (result.correct ? 'correct' : 'wrong') : 'selected'} onClick={() => update(placed.filter((x) => x !== i))}>
            <Ar text={tiles[i]} size="small" />
          </ChoiceTile>
        ))}
      </div>
      <div dir="rtl" aria-label="Words" className="flex flex-wrap justify-center gap-2">
        {tiles.map((t, i) =>
          placed.includes(i) ? (
            <TileGap key={i} />
          ) : (
            <ChoiceTile key={i} size="word" data-tile={t} disabled={!!result} onClick={() => update([...placed, i])}>
              <Ar text={t} size="small" />
            </ChoiceTile>
          ),
        )}
      </div>
    </>
  );
}

/** fill_blank with a word bank: choose the word that completes the sentence. */
export function FillStep({ step, showTranslit, result, onResponse }: StepProps) {
  const [chosen, setChosen] = useState<string | null>(null);
  const [before, after] = (step.payload?.template ?? '___').split('___');
  const tone = result ? (result.correct ? 'text-correct' : 'text-wrong') : 'text-accent';
  return (
    <>
      <Prompt step={step} showTranslit={showTranslit} audio={!!result} />
      <p dir="rtl" lang="ar" className="ar mb-6 text-center text-ar-medium sm:text-ar-medium-wide">
        {before}
        <span className={`mx-2 inline-block min-w-24 border-b-2 border-rule ${tone}`}>{chosen ?? ' '}</span>
        {after}
      </p>
      <div dir="rtl" className="flex flex-wrap justify-center gap-2">
        {(step.payload?.bank ?? []).map((w) => (
          <ChoiceTile
            key={w}
            size="word"
            data-bank={w}
            aria-pressed={chosen === w}
            disabled={!!result}
            state={result ? checked(w === String(step.answer), w === chosen) : chosen === w ? 'selected' : 'idle'}
            onClick={() => {
              setChosen(w);
              onResponse({ text: w });
            }}
          >
            <Ar text={w} size="small" />
          </ChoiceTile>
        ))}
      </div>
    </>
  );
}

function SelfRate({ submit, good, again }: { submit: StepProps['submit']; good: string; again: string }) {
  return (
    // The two answers weigh the same, so neither is the easy one to press: rating is honest by design.
    <div className="mt-6 grid grid-cols-2 gap-3">
      <Button variant="secondary" size="lg" data-self="again" onClick={() => submit({ selfRating: 'again' })}>
        {again}
      </Button>
      <Button variant="secondary" size="lg" data-self="good" onClick={() => submit({ selfRating: 'good' })}>
        {good}
      </Button>
    </div>
  );
}

/**
 * read_aloud, shadow, speak_respond: say it, record it if you like, play it beside the model,
 * then rate yourself. Never graded by machine (curriculum 05 § 7). flashcard: recall, then rate.
 */
export function SpeakStep({ step, showTranslit, submit }: StepProps) {
  const respond = step.type === 'speak_respond';
  const speaking = step.type !== 'flashcard';
  return (
    <>
      <Prompt step={step} showTranslit={showTranslit} hero="large" audio={!speaking} />
      {speaking ? (
        <SpeakPractice model={hasArabic(step.prompt) ? step.prompt : undefined} respond={respond} />
      ) : (
        <p className="text-small text-muted">Say it to yourself, then be honest.</p>
      )}
      <SelfRate submit={submit} good={respond ? 'I answered well' : 'I said it well'} again="Not yet" />
    </>
  );
}

/** trace_letter: trace over the guide with a finger, then self-check (stroke scoring is V2). */
export function TraceStep({ step, showTranslit, submit }: StepProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const [drawn, setDrawn] = useState(false);
  const letter = step.payload?.letter ?? '';

  useEffect(() => {
    const c = canvas.current;
    if (!c) return;
    const ratio = window.devicePixelRatio || 1;
    const rect = c.getBoundingClientRect();
    c.width = rect.width * ratio;
    c.height = rect.height * ratio;
    const ctx = c.getContext('2d');
    ctx?.scale(ratio, ratio);
  }, []);

  const point = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top] as const;
  };
  const ink = () => getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#0f5e5a';

  return (
    <>
      <Prompt step={step} showTranslit={showTranslit} />
      <div className="relative mx-auto aspect-[4/3] w-full max-w-sm overflow-hidden rounded-xl border border-line bg-surface">
        <div aria-hidden className="pointer-events-none absolute inset-x-4 top-[38%] border-t border-dashed border-rule" />
        <div aria-hidden className="pointer-events-none absolute inset-x-4 top-[66%] border-t-2 border-rule" />
        <span aria-hidden lang="ar" className="ar pointer-events-none absolute inset-0 flex items-center justify-center text-ar-trace text-ink opacity-15">
          {letter}
        </span>
        <canvas
          ref={canvas}
          aria-label={`Tracing area for the letter ${letter}`}
          className="absolute inset-0 h-full w-full touch-none"
          onPointerDown={(e) => {
            drawing.current = true;
            e.currentTarget.setPointerCapture(e.pointerId);
            const ctx = e.currentTarget.getContext('2d')!;
            const [x, y] = point(e);
            ctx.beginPath();
            ctx.moveTo(x, y);
            ctx.lineWidth = 9;
            ctx.lineCap = 'round';
            ctx.lineJoin = 'round';
            ctx.strokeStyle = ink();
          }}
          onPointerMove={(e) => {
            if (!drawing.current) return;
            const ctx = e.currentTarget.getContext('2d')!;
            const [x, y] = point(e);
            ctx.lineTo(x, y);
            ctx.stroke();
            setDrawn(true);
          }}
          onPointerUp={() => (drawing.current = false)}
        />
      </div>
      <div className="mt-3 flex justify-center">
        <Button
          variant="quiet"
          onClick={() => {
            const c = canvas.current!;
            c.getContext('2d')!.clearRect(0, 0, c.width, c.height);
            setDrawn(false);
          }}
        >
          Clear
        </Button>
      </div>
      {drawn ? <SelfRate submit={submit} good="Looks right" again="Not yet" /> : <p className="mt-6 text-center text-small text-muted">Trace the letter to continue.</p>}
    </>
  );
}

/** learn (curriculum 05 § 9, T1): meet a new word, phrase or letter, drawn from its bank item. Not graded. */
export function LearnStep({ step, showTranslit }: StepProps) {
  return <LearnCard targets={step.targets} showTranslit={showTranslit} />;
}

/** explain: a short rule with examples on the copybook line, and "More" for the full explanation (T2). Not graded. */
export function ExplainStep({ step, showTranslit, roomy }: StepProps) {
  const examples = step.payload?.examples ?? [];
  const bank = useBank();
  const more = morePoints(step.targets, bank);
  if (roomy) return <RoomyExplain step={step} showTranslit={showTranslit} examples={examples} more={more} />;
  return (
    <>
      <Prompt step={step} showTranslit={showTranslit} hero="large" />
      {examples.length ? (
        <ul className="space-y-4">
          {examples.map((e, i) => (
            <li key={i} className="flex items-center justify-between gap-3 border-b border-line pb-3">
              {/* The Arabic and its audio never shrink; the English wraps (WebKit otherwise squeezes the audio label off-screen). */}
              <span className="min-w-0 text-small text-muted">{e.en}</span>
              <span className="flex shrink-0 items-center gap-3">
                <Ar text={e} size={e.diacritics === 'none' ? 'large' : 'medium'} translit={showTranslit} />
                {isSpeakable(e) ? <AudioButton text={e} size="sm" /> : null}
              </span>
            </li>
          ))}
        </ul>
      ) : null}
      <GrammarMore points={more} />
    </>
  );
}

/**
 * The pilot layout of an explain card: the rule in readable type; its Arabic as a worked example on
 * the copybook line with a large Play button; then each example on a card of its own, the Arabic
 * large, with its sound and meaning. Same content, more room.
 */
function RoomyExplain({ step, showTranslit, examples: all, more }: { step: Step; showTranslit: boolean; examples: ArabicText[]; more: ReturnType<typeof morePoints> }) {
  const p = step.prompt;
  // The worked example is not listed again among the examples.
  const examples = all.filter((e) => e.ar !== p?.ar);
  return (
    <div data-layout="roomy">
      <p className="mb-2 text-caption font-semibold uppercase tracking-[0.08em] text-accent">The rule</p>
      {p?.en ? <p className="text-heading leading-relaxed">{p.en}</p> : null}
      {hasArabic(p) ? (
        <figure className="mt-7 rounded-xl border border-line bg-surface px-4 pb-5 pt-4" data-worked-example>
          <figcaption className="mb-1 text-caption font-semibold uppercase tracking-[0.08em] text-muted">Worked example</figcaption>
          <div className="flex flex-col items-center gap-4">
            <Ar text={p!} size="hero" rule translit={showTranslit} />
            {isSpeakable(p!) ? <AudioButton text={p} label="Hear it" /> : null}
          </div>
        </figure>
      ) : null}
      {examples.length ? (
        <>
          <p className="mb-3 mt-8 text-caption font-semibold uppercase tracking-[0.08em] text-muted">{examples.length === 1 ? 'Example' : 'Examples'}</p>
          <ul className="grid gap-3">
            {examples.map((e, i) => (
              <li key={i} className="flex items-center justify-between gap-4 rounded-xl border border-line bg-surface px-4 py-3">
                <span className="min-w-0 text-body text-muted">{e.en}</span>
                <span className="flex shrink-0 items-center gap-3">
                  <Ar text={e} size="large" translit={showTranslit} />
                  {isSpeakable(e) ? <AudioButton text={e} size="sm" /> : null}
                </span>
              </li>
            ))}
          </ul>
        </>
      ) : null}
      <GrammarMore points={more} />
    </div>
  );
}

/**
 * dialogue: lines with the speaker, each playable; the meaning shows on tap. Not graded.
 * Each speaker keeps one side, by order of first appearance (the first on the right, as Arabic
 * reads), and the small Play sits beside the line on the inner side, with its source label under
 * it on the same side, so every line lines up the same way.
 */
export function DialogueStep({ step, showTranslit }: StepProps) {
  const [shown, setShown] = useState<number[]>([]);
  const lines = step.payload?.lines ?? [];
  const speakers = [...new Set(lines.map((l) => l.speaker))];
  return (
    <>
      <p className="mb-5 text-heading">Listen to the conversation. Tap a line to see what it means.</p>
      <ol className="space-y-5">
        {lines.map((l, i) => (
          <DialogueLine
            key={i}
            line={l}
            right={speakers.indexOf(l.speaker) % 2 === 0}
            open={shown.includes(i)}
            toggle={() => setShown((s) => (s.includes(i) ? s.filter((x) => x !== i) : [...s, i]))}
            showTranslit={showTranslit}
          />
        ))}
      </ol>
    </>
  );
}

function DialogueLine({ line, right, open, toggle, showTranslit }: { line: { speaker: string; text: ArabicText }; right: boolean; open: boolean; toggle: () => void; showTranslit: boolean }) {
  const audio = useAudio({ text: line.text });
  return (
    <li data-side={right ? 'right' : 'left'} className={`flex flex-col gap-1 ${right ? 'items-end' : 'items-start'}`}>
      <span className="text-caption font-medium text-muted">{line.speaker}</span>
      <div className={`flex max-w-full items-center gap-2 ${right ? 'flex-row-reverse' : ''}`}>
        <button type="button" aria-expanded={open} onClick={toggle} className="min-w-0 rounded-xl border border-line bg-surface px-4 py-1 text-right">
          <Ar text={line.text} size="small" translit={showTranslit} />
        </button>
        <BareAudioButton audio={audio} meaning={line.text.en} />
      </div>
      {open ? <span className="text-small text-muted">{line.text.en}</span> : null}
      <AudioSource audio={audio} />
    </li>
  );
}

export const STEP_COMPONENTS: Record<string, (p: StepProps) => ReactNode> = {
  learn: LearnStep,
  explain: ExplainStep,
  dialogue: DialogueStep,
  listen_choose: ChoiceStep,
  multiple_choice: ChoiceStep,
  image_choose: ChoiceStep,
  minimal_pair: ChoiceStep,
  quran_spot: ChoiceStep,
  translate_ar_en: ChoiceStep,
  write_letter_form: ChoiceStep,
  match: MatchStep,
  sentence_build: TilesStep,
  word_order: TilesStep,
  fill_blank: FillStep,
  read_aloud: SpeakStep,
  shadow: SpeakStep,
  speak_respond: SpeakStep,
  flashcard: SpeakStep,
  trace_letter: TraceStep,
};

/** Self-rated steps submit from their own buttons, so the player shows no Check button for them. */
export const SELF_SUBMITTING = new Set(['read_aloud', 'shadow', 'speak_respond', 'flashcard', 'trace_letter']);
