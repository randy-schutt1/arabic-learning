import { cx } from './cx';
import { IconPlay, IconSpinner, IconStop } from './icons';

// AudioButton and SourceLabel (design-system § 2). This is the look only: what plays, and from
// where, is decided by features/audio (playback.ts) and passed in as `state` and `source`.
//
// lg: the labelled Play under the word a step is about. sm: a 44 px round button for inline use.
// Every playable button carries its source label in one wording per source: on one line under lg,
// in at most two balanced lines under sm (so a row of Arabic never has to make room for it).

export type AudioState = 'idle' | 'loading' | 'playing' | 'unavailable' | 'held';

/** The clip's source in words, e.g. "Generated voice · not yet reviewed". `narrow`: two balanced lines at most, under a small button. */
export function SourceLabel({ children, source, narrow = false }: { children: string; source?: string; narrow?: boolean }) {
  return (
    <span className={narrow ? 'max-w-32 text-balance text-center text-caption text-muted' : 'whitespace-nowrap text-caption text-muted'} data-audio-source={source}>
      {children}
    </span>
  );
}

type Props = {
  size?: 'lg' | 'sm';
  state?: AudioState;
  /** The button's word: Play, Hear it. */
  label?: string;
  /** What is played, in English, for screen readers on the round button ("Play: a student"). */
  meaning?: string;
  /** The source label (from playback.ts). */
  source?: string;
  /** data-audio-source, for tests: file source or 'device'. */
  sourceKind?: string;
  /** Shown instead of a button when nothing can play ("No Arabic voice on this device"). */
  unavailableText?: string;
  onPress?: () => void;
};

export function AudioButton({ size = 'lg', state = 'idle', label = 'Play', meaning, source, sourceKind, unavailableText = 'No audio', onPress }: Props) {
  if (state === 'unavailable') {
    return (
      <span className="text-small text-muted" data-audio-source="none">
        {unavailableText}
      </span>
    );
  }
  const playing = state === 'playing';
  const word = playing ? 'Stop' : label;
  const icon = state === 'loading' ? <IconSpinner size={size === 'lg' ? 20 : 16} /> : playing ? <IconStop size={size === 'lg' ? 18 : 14} /> : <IconPlay size={size === 'lg' ? 20 : 14} />;
  const base = 'inline-flex items-center justify-center border border-accent text-accent hover:bg-accent-wash aria-pressed:bg-accent-wash disabled:cursor-not-allowed disabled:border-line disabled:text-disabled-ink disabled:hover:bg-transparent';
  return (
    <span className="inline-flex flex-col items-center gap-1">
      <button
        type="button"
        onClick={onPress}
        disabled={state === 'held'}
        aria-busy={state === 'loading' || undefined}
        aria-pressed={playing}
        aria-label={size === 'sm' ? `${word}${meaning ? `: ${meaning}` : ''}` : undefined}
        className={cx(base, size === 'lg' ? 'min-h-14 gap-2 rounded-full px-7 text-heading font-medium' : 'h-11 w-11 rounded-full')}
      >
        {icon}
        {size === 'lg' ? word : null}
      </button>
      {state === 'held' ? (
        <SourceLabel narrow={size === 'sm'}>Plays after you check</SourceLabel>
      ) : source ? (
        <SourceLabel source={sourceKind} narrow={size === 'sm'}>
          {source}
        </SourceLabel>
      ) : null}
    </span>
  );
}
