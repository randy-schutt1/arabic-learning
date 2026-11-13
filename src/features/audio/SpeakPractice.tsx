'use client';

// Speaking practice inside a speaking step (FR-053): hear the model, record yourself, play the
// two one after the other, then rate yourself (the step's own buttons). The recording stays in
// the page and is let go of when the step is left. Nothing is saved or sent.

import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { ArabicText } from '@/content/types';
import { AudioButton, useArabicVoice } from '@/features/steps/Ar';
import { Button } from '@/ui/Button';
import { IconStop } from '@/ui/icons';
import { playText, playUrl, stopAll } from './player';
import { readVoiceChoice } from './voice-choice';
import { browserRecordPlatform, captureMessage, Recorder, type CaptureFailure } from './recorder';

/** A recording stops by itself after this long: a speaking step is a word or a sentence. */
export const MAX_RECORDING_MS = 20_000;

type Phase = 'idle' | 'asking' | 'recording' | 'recorded';

const noSubscribe = () => () => {};

export function SpeakPractice({ model, respond = false }: { model?: ArabicText; respond?: boolean }) {
  const recorder = useRef<Recorder | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [phase, setPhase] = useState<Phase>('idle');
  const [url, setUrl] = useState<string | undefined>();
  const [problem, setProblem] = useState<CaptureFailure | undefined>();
  const [unsupported, setUnsupported] = useState(false);
  // Whether this browser can record at all: read once from the browser (true while prerendering).
  const canRecord = useSyncExternalStore(
    noSubscribe,
    () => new Recorder(browserRecordPlatform()).supported,
    () => true,
  );
  const supported = canRecord && !unsupported;
  const voice = useArabicVoice();

  useEffect(() => {
    const r = new Recorder(browserRecordPlatform());
    recorder.current = r;
    return () => {
      clearTimeout(timer.current);
      r.cancel();
      r.discard();
      stopAll();
    };
  }, []);

  const stop = async () => {
    clearTimeout(timer.current);
    const r = recorder.current;
    if (!r?.active) return;
    const out = await r.stop();
    if ('url' in out) {
      setUrl(out.url);
      setPhase('recorded');
      setProblem(undefined);
    } else {
      setProblem(out.failure);
      setPhase(url ? 'recorded' : 'idle');
    }
  };

  const record = async () => {
    const r = recorder.current;
    if (!r) return;
    stopAll();
    setProblem(undefined);
    setPhase('asking');
    const failure = await r.start();
    if (failure) {
      setProblem(failure);
      setPhase(url ? 'recorded' : 'idle');
      if (failure === 'unsupported') setUnsupported(true);
      return;
    }
    setPhase('recording');
    timer.current = setTimeout(() => void stop(), MAX_RECORDING_MS);
  };

  const both = async () => {
    if (!url) return;
    if (model) {
      const o = await playText({ text: model, voice: readVoiceChoice(), deviceVoice: !!voice });
      if (o === 'stopped') return;
    }
    await playUrl(url);
  };

  const modelName = respond ? 'Question' : 'Model';
  return (
    <section aria-label="Speaking practice" className="mt-2 rounded-xl border border-line bg-surface p-4">
      <p className="text-small text-muted">
        {respond
          ? 'Hear the question, answer aloud, and record your answer if you like. Then play them one after the other.'
          : 'Say it aloud. Record yourself, then play the model and your recording one after the other.'}
      </p>

      <div className="mt-4 flex flex-wrap items-start justify-center gap-x-8 gap-y-4">
        {model ? (
          <div className="flex flex-col items-center gap-1">
            <span className="text-caption font-medium text-muted">{modelName}</span>
            <AudioButton text={model} label="Hear it" />
          </div>
        ) : null}

        {supported ? (
          <div className="flex flex-col items-center gap-1">
            <span className="text-caption font-medium text-muted">You</span>
            {/* The recorder's buttons are the same size and shape as the Play beside them (one audio family). */}
            {phase === 'recording' ? (
              <button type="button" data-rec="stop" onClick={() => void stop()} className="inline-flex min-h-14 items-center gap-2 rounded-full border border-wrong bg-wrong-wash px-6 text-heading font-medium text-ink">
                <IconStop size={18} className="text-wrong" />
                Stop
              </button>
            ) : (
              <button
                type="button"
                data-rec="start"
                disabled={phase === 'asking'}
                onClick={() => void record()}
                className="inline-flex min-h-14 items-center gap-2 rounded-full border border-wrong px-6 text-heading font-medium text-wrong hover:bg-wrong-wash disabled:cursor-not-allowed disabled:border-line disabled:text-disabled-ink"
              >
                <span aria-hidden className="h-3 w-3 rounded-full bg-wrong" />
                {url ? 'Record again' : 'Record'}
              </button>
            )}
            <span className="text-caption text-muted" aria-live="polite">
              {phase === 'recording' ? 'Recording…' : phase === 'asking' ? 'Asking for the microphone…' : url ? 'Recorded' : ' '}
            </span>
          </div>
        ) : null}
      </div>

      {url && phase !== 'recording' ? (
        <div className="mt-4 grid grid-cols-2 gap-3">
          <Button variant="secondary" data-rec="mine" onClick={() => void playUrl(url)}>
            Play mine
          </Button>
          <Button variant="secondary" data-rec="both" onClick={() => void both()} disabled={!model}>
            {modelName}, then mine
          </Button>
        </div>
      ) : null}

      <p className="mt-3 text-small" aria-live="polite" data-rec-problem={problem ?? ''}>
        {problem ? captureMessage(problem) : !supported ? captureMessage('unsupported') : ''}
      </p>
      <p className="mt-1 text-caption text-muted">Your recording stays on this page and is gone when you move on. Nothing is uploaded or saved.</p>
    </section>
  );
}
