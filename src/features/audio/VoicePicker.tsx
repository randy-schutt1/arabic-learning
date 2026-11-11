'use client';

// Settings → Voice: each learner chooses the generated voice they like by ear (decision log, M6).
// The labels are the blind letters of the voice comparison page, so Voice A here is Voice A there.

import type { VoiceOption } from '@/content/types';
import { playUrl } from './player';
import { setVoiceChoice, useVoiceChoice } from './voice-choice';

export function VoicePicker({ voices, sampleNote }: { voices: VoiceOption[]; sampleNote?: string }) {
  const chosen = useVoiceChoice();
  const current = chosen && voices.some((v) => v.id === chosen) ? chosen : voices[0]?.id;
  if (!voices.length) return <p className="text-muted">No generated voices yet. Lessons use your device&rsquo;s Arabic voice.</p>;
  return (
    <div>
      <div role="radiogroup" aria-label="Voice" className="mt-3 flex flex-col gap-2">
        {voices.map((v) => (
          <div key={v.id} className={`flex min-h-14 items-center justify-between gap-3 rounded-xl border px-3 ${v.id === current ? 'border-accent ring-2 ring-accent' : 'border-line'}`}>
            <button type="button" role="radio" aria-checked={v.id === current} data-voice={v.id} onClick={() => setVoiceChoice(v.id)} className="flex min-h-12 flex-1 items-center gap-3 text-left">
              <span aria-hidden className={`flex h-5 w-5 items-center justify-center rounded-full border-2 ${v.id === current ? 'border-accent' : 'border-line'}`}>
                {v.id === current ? <span className="h-2.5 w-2.5 rounded-full bg-accent" /> : null}
              </span>
              <span className="font-medium">{v.label}</span>
            </button>
            {v.sample ? (
              <button type="button" aria-label={`Hear ${v.label}`} onClick={() => void playUrl(`/${v.sample}`)} className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-accent text-accent hover:bg-accent hover:text-accent-ink">
                <svg width={14} height={14} viewBox="0 0 24 24" fill="currentColor" aria-hidden>
                  <path d="M8 5v14l11-7z" />
                </svg>
              </button>
            ) : null}
          </div>
        ))}
      </div>
      <p className="mt-3 text-[13px] text-muted">
        {chosen ? 'Your choice is used for every word and sentence.' : `Until you choose, ${voices[0].label} is used.`} All of them are generated voices, labelled as such until a teacher&rsquo;s recording replaces them. Qur&rsquo;anic text is never read by a generated voice.
        {sampleNote ? ` ${sampleNote}` : ''}
      </p>
    </div>
  );
}
