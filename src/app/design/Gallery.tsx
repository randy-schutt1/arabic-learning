'use client';

import { useState, type ReactNode } from 'react';
import { approvedBundle } from '@/content/source';
import {
  ActionBar,
  ArabicText,
  AudioButton,
  Banner,
  Button,
  ButtonLink,
  Card,
  ChoiceTile,
  Dialog,
  EmptyState,
  FeedbackSheet,
  IconAlert,
  IconButton,
  IconCheck,
  IconChevronDown,
  IconChevronLeft,
  IconClock,
  IconClose,
  IconCourse,
  IconCross,
  IconInfo,
  IconLock,
  IconNotes,
  IconPlay,
  IconProgress,
  IconReview,
  IconSettings,
  IconSpinner,
  IconStop,
  IconToday,
  PageHeader,
  ProgressBar,
  SkeletonLine,
  SkeletonStep,
  Skeleton,
  StatusPill,
  TileGap,
  type ArabicSize,
  type Status,
} from '@/ui';

// Arabic samples come from the course's own bank, never typed here (CLAUDE.md content rules).
function bankText(id: string): string {
  const item = [...approvedBundle.vocab, ...approvedBundle.sounds].find((x) => x.id === id);
  return item?.letter ?? item?.lemma?.ar ?? '';
}
const SAMPLE = {
  letter: bankText('s.ba'),
  word: bankText('v.talib'),
  phrase: bankText('p.ahlan.wa.sahlan'),
  sentence: bankText('p.min.ayna'),
  greeting: bankText('p.wa.alaykum.salam'),
};

const COLOURS = [
  'paper', 'surface', 'surface-sunk', 'ink', 'muted', 'line', 'rule',
  'accent', 'accent-ink', 'accent-wash', 'mastery', 'mastery-wash',
  'correct', 'correct-wash', 'correct-ink', 'wrong', 'wrong-wash', 'wrong-ink', 'draft', 'disabled-ink',
];

const ENGLISH = [
  { token: 'display', className: 'font-serif text-display font-semibold', text: 'Today' },
  { token: 'title', className: 'font-serif text-title font-semibold', text: 'Letters & short vowels' },
  { token: 'heading', className: 'text-heading font-semibold', text: 'Where is she from?' },
  { token: 'body', className: 'text-body', text: 'Each lesson opens when the one before it is familiar.' },
  { token: 'small', className: 'text-small text-muted', text: 'Opens when “Joining letters” is familiar.' },
  { token: 'caption', className: 'text-caption uppercase tracking-wide text-muted', text: 'New phrase' },
];

const ARABIC: { size: ArabicSize; sample: string; note: string }[] = [
  { size: 'letter', sample: SAMPLE.letter, note: '96 px · a letter on its learn card' },
  { size: 'hero', sample: SAMPLE.word, note: '64 px (72 from 640) · the word a step is about' },
  { size: 'large', sample: SAMPLE.phrase, note: '40 px (44) · phrases, worked examples' },
  { size: 'medium', sample: SAMPLE.sentence, note: '28 px (30) · sentences, the answer in feedback' },
  { size: 'small', sample: SAMPLE.greeting, note: '22 px · tiles, dialogue lines, tables' },
];

const STATUSES: Status[] = ['open', 'in_progress', 'due', 'familiar', 'passed', 'mastered', 'locked', 'not_yet', 'draft'];

function Section({ id, title, note, children }: { id: string; title: string; note?: string; children: ReactNode }) {
  return (
    <section data-gallery={id} aria-labelledby={`g-${id}`} className="border-t border-line py-8">
      <h2 id={`g-${id}`} className="font-serif text-title font-semibold">
        {title}
      </h2>
      {note ? <p className="mt-1 text-small text-muted">{note}</p> : null}
      <div className="mt-5">{children}</div>
    </section>
  );
}

function Specimen({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-2" data-specimen={name}>
      <p className="text-caption uppercase tracking-wide text-muted">{name}</p>
      <div className="flex flex-wrap items-center gap-3">{children}</div>
    </div>
  );
}

export function Gallery() {
  const noop = () => undefined;
  const [dialog, setDialog] = useState(false);
  return (
    <main className="mx-auto w-full max-w-[640px] px-4 pb-16 pt-6">
      <PageHeader lead="Every component in every state, in this device's light or dark setting. Built from docs/design-system.md; not part of the learner app.">Design system</PageHeader>

      <Section id="colour" title="Colour" note="Semantic tokens. Every pairing in use is checked by scripts/design/contrast.mjs.">
        <ul className="grid grid-cols-2 gap-3">
          {COLOURS.map((c) => (
            <li key={c} className="flex items-center gap-3">
              <span aria-hidden className="h-10 w-10 shrink-0 rounded-lg border border-line" style={{ background: `var(--${c})` }} />
              <span className="text-small">{c}</span>
            </li>
          ))}
        </ul>
      </Section>

      <Section id="type" title="Type" note="English: IBM Plex. Arabic: Noto Naskh Arabic, line height 2.">
        <div className="space-y-4">
          {ENGLISH.map((t) => (
            <div key={t.token} className="flex items-baseline justify-between gap-4">
              <p className={t.className}>{t.text}</p>
              <span className="shrink-0 text-caption text-muted">{t.token}</span>
            </div>
          ))}
        </div>
      </Section>

      <Section id="arabic" title="Arabic text" note="Samples are taken from the course's bank.">
        <div className="space-y-6">
          {ARABIC.map((a) => (
            <div key={a.size} className="flex flex-col items-center gap-1 text-center" data-sample={a.size}>
              <ArabicText size={a.size}>{a.sample}</ArabicText>
              <span className="text-caption text-muted">
                {a.size} · {a.note}
              </span>
            </div>
          ))}
          <div className="flex flex-col items-center gap-1">
            <ArabicText size="hero" rule>
              {SAMPLE.word}
            </ArabicText>
            <span className="text-caption text-muted">hero on the copybook baseline</span>
          </div>
          <p className="text-body">
            Inline, inside English: the word <ArabicText size="inline">{SAMPLE.word}</ArabicText> means a student.
          </p>
        </div>
      </Section>

      <Section id="button" title="Button" note="One primary per screen. md 48 px, lg 56 px.">
        <div className="space-y-5">
          <Specimen name="primary">
            <Button>Start lesson</Button>
            <Button disabled>Check</Button>
            <Button busy>Saving</Button>
          </Specimen>
          <Specimen name="secondary">
            <Button variant="secondary">Practise these</Button>
            <Button variant="secondary" disabled>
              Practise these
            </Button>
          </Specimen>
          <Specimen name="quiet">
            <Button variant="quiet">Add another person on this device</Button>
            <Button variant="quiet" disabled>
              Unavailable
            </Button>
          </Specimen>
          <Specimen name="danger">
            <Button variant="danger">Leave lesson</Button>
            <Button variant="danger" disabled>
              Leave lesson
            </Button>
          </Specimen>
          <Specimen name="lg · block (the lesson action bar)">
            <Button size="lg" block>
              Continue
            </Button>
          </Specimen>
          <Specimen name="link">
            <ButtonLink href="/design/">Start lesson</ButtonLink>
            <ButtonLink href="/design/" variant="secondary">
              Take the check again
            </ButtonLink>
          </Specimen>
        </div>
      </Section>

      <Section id="icon-button" title="Icon button" note="44 px, always labelled.">
        <Specimen name="ghost · outlined · disabled">
          <IconButton label="Leave lesson">
            <IconClose size={22} />
          </IconButton>
          <IconButton label="Hear Voice A" variant="outlined">
            <IconPlay size={14} />
          </IconButton>
          <IconButton label="Hear Voice B" variant="outlined" disabled>
            <IconPlay size={14} />
          </IconButton>
        </Specimen>
      </Section>

      <Section id="audio" title="Audio button" note="Every playable button carries its source in one wording: one line under lg, two at most under sm.">
        <div className="space-y-5">
          <Specimen name="lg: idle · loading · playing">
            <AudioButton source="Generated voice · not yet reviewed" onPress={noop} />
            <AudioButton state="loading" source="Generated voice · not yet reviewed" onPress={noop} />
            <AudioButton state="playing" source="Generated voice · not yet reviewed" onPress={noop} />
          </Specimen>
          <Specimen name="lg: held until Check · unavailable">
            <AudioButton state="held" onPress={noop} />
            <AudioButton state="unavailable" unavailableText="No Arabic voice on this device" />
          </Specimen>
          <Specimen name="sm: the same wording, in two lines at most">
            <AudioButton size="sm" meaning="a student" source="Generated voice · not yet reviewed" onPress={noop} />
          </Specimen>
          <Specimen name="sm: idle · playing · held">
            <AudioButton size="sm" meaning="a student" source="Device voice" onPress={noop} />
            <AudioButton size="sm" state="playing" meaning="a student" source="Recorded · reviewed" onPress={noop} />
            <AudioButton size="sm" state="held" meaning="a student" onPress={noop} />
          </Specimen>
        </div>
      </Section>

      <Section id="choice" title="Choice tile" note="Every answer the learner taps. After Check a mark is drawn as well as the colour.">
        <div className="space-y-5">
          <Specimen name="answer: idle · selected">
            <div className="grid w-full grid-cols-3 gap-3">
              <ChoiceTile onClick={noop}>
                <ArabicText size="large">{SAMPLE.letter}</ArabicText>
              </ChoiceTile>
              <ChoiceTile state="selected" onClick={noop}>
                <ArabicText size="large">{SAMPLE.letter}</ArabicText>
              </ChoiceTile>
              <ChoiceTile disabled>
                <ArabicText size="large">{SAMPLE.letter}</ArabicText>
              </ChoiceTile>
            </div>
          </Specimen>
          <Specimen name="after Check: correct · wrong · revealed">
            <div className="grid w-full grid-cols-3 gap-3">
              <ChoiceTile state="correct" disabled>
                <ArabicText size="large">{SAMPLE.letter}</ArabicText>
              </ChoiceTile>
              <ChoiceTile state="wrong" disabled>
                <ArabicText size="large">{SAMPLE.letter}</ArabicText>
              </ChoiceTile>
              <ChoiceTile state="revealed" disabled>
                <ArabicText size="large">{SAMPLE.letter}</ArabicText>
              </ChoiceTile>
            </div>
          </Specimen>
          <Specimen name="answer, English: idle · selected · with a pair number">
            <div className="flex w-full flex-col gap-3">
              <ChoiceTile align="start" onClick={noop}>
                <span className="text-heading">a student</span>
              </ChoiceTile>
              <ChoiceTile align="start" state="selected" onClick={noop}>
                <span className="text-heading">a student</span>
              </ChoiceTile>
              <ChoiceTile badge="1" onClick={noop}>
                <ArabicText size="small">{SAMPLE.word}</ArabicText>
              </ChoiceTile>
            </div>
          </Specimen>
          <Specimen name="word: idle · placed · gap · correct · wrong">
            <div dir="rtl" className="flex flex-wrap gap-3 px-2 pt-2">
              <ChoiceTile size="word" onClick={noop}>
                <ArabicText size="small">{SAMPLE.word}</ArabicText>
              </ChoiceTile>
              <ChoiceTile size="word" state="selected" onClick={noop}>
                <ArabicText size="small">{SAMPLE.word}</ArabicText>
              </ChoiceTile>
              <TileGap />
              <ChoiceTile size="word" state="correct" disabled>
                <ArabicText size="small">{SAMPLE.word}</ArabicText>
              </ChoiceTile>
              <ChoiceTile size="word" state="wrong" disabled>
                <ArabicText size="small">{SAMPLE.word}</ArabicText>
              </ChoiceTile>
            </div>
          </Specimen>
        </div>
      </Section>

      <Section id="feedback" title="Action bar and feedback" note="Fixed to the bottom of the lesson; drawn in place here. After Check it is the one raised layer.">
        <div className="space-y-5">
          <Specimen name="idle: ready to check · nothing chosen yet">
            <div className="w-full overflow-hidden rounded-xl border border-line">
              <ActionBar docked={false}>
                <Button size="lg" block onClick={noop}>
                  Check
                </Button>
              </ActionBar>
            </div>
            <div className="w-full overflow-hidden rounded-xl border border-line">
              <ActionBar docked={false}>
                <Button size="lg" block disabled>
                  Check
                </Button>
              </ActionBar>
            </div>
          </Specimen>
          <Specimen name="correct · wrong (with the answer) · info (self-rated)">
            <div className="w-full overflow-hidden rounded-xl border border-line">
              <ActionBar tone="correct" docked={false}>
                <FeedbackSheet tone="correct" title="Correct." />
                <Button size="lg" block onClick={noop}>
                  Continue
                </Button>
              </ActionBar>
            </div>
            <div className="w-full overflow-hidden rounded-xl border border-line">
              <ActionBar tone="wrong" docked={false}>
                <FeedbackSheet tone="wrong" title="Not quite. Here is the answer:">
                  <div className="flex items-center gap-3">
                    <ArabicText size="medium">{SAMPLE.word}</ArabicText>
                    <AudioButton size="sm" meaning="a student" source="Generated voice · not yet reviewed" onPress={noop} />
                  </div>
                </FeedbackSheet>
                <Button size="lg" block onClick={noop}>
                  Continue
                </Button>
              </ActionBar>
            </div>
            <div className="w-full overflow-hidden rounded-xl border border-line">
              <ActionBar tone="info" docked={false}>
                <FeedbackSheet tone="info" title="Noted." />
                <Button size="lg" block onClick={noop}>
                  Continue
                </Button>
              </ActionBar>
            </div>
          </Specimen>
        </div>
      </Section>

      <Section id="dialog" title="Dialog" note="A native modal dialog: focus stays inside, Escape closes it. The safe choice comes first.">
        <Specimen name="confirm">
          <Button variant="secondary" onClick={() => setDialog(true)}>
            Open the leave dialog
          </Button>
          <Dialog
            open={dialog}
            onClose={() => setDialog(false)}
            label="Leave lesson"
            heading="Leave this lesson?"
            actions={
              <>
                <Button variant="secondary" onClick={() => setDialog(false)}>
                  Stay
                </Button>
                <Button onClick={() => setDialog(false)}>Leave</Button>
              </>
            }
          >
            Your answers so far are saved. You can pick up where you left off.
          </Dialog>
        </Specimen>
      </Section>

      <Section id="status" title="Status pill">
        <div className="flex flex-wrap gap-2">
          {STATUSES.map((s) => (
            <StatusPill key={s} status={s} />
          ))}
          <StatusPill status="passed" label="Passed · 85%" />
        </div>
      </Section>

      <Section id="progress" title="Progress bar">
        <div className="space-y-4">
          <Specimen name="lesson (top of the player)">
            <div className="flex w-full items-center">
              <ProgressBar variant="lesson" value={40} label="Lesson progress" />
            </div>
          </Specimen>
          <Specimen name="meter: empty · part · complete · mastered">
            <div className="grid w-full gap-3">
              <ProgressBar value={0} max={8} label="Empty" />
              <ProgressBar value={3} max={8} label="Part" />
              <ProgressBar value={8} max={8} label="Complete" />
              <ProgressBar value={8} max={8} tone="mastery" label="Mastered" />
            </div>
          </Specimen>
        </div>
      </Section>

      <Section id="card" title="Card">
        <div className="space-y-3">
          <Card>
            <p className="font-serif text-title font-semibold">plain</p>
            <p className="mt-1 text-muted">The app&apos;s card: a hairline on surface.</p>
          </Card>
          <Card variant="inset">
            <p className="font-semibold">inset</p>
            <p className="mt-1 text-muted">Sunk into the page, for quiet asides.</p>
          </Card>
          <Card variant="interactive" href="/design/">
            <p className="font-semibold">interactive</p>
            <p className="mt-1 text-muted">The whole card goes somewhere.</p>
          </Card>
        </div>
      </Section>

      <Section id="banner" title="Banner" note="No toasts: messages stay where the thing happened.">
        <div className="space-y-3">
          <Banner tone="info">3 saves waiting to go to your account. They go when you&apos;re back online.</Banner>
          <Banner tone="warning" title="You're offline">Keep studying; your answers are saved on this phone.</Banner>
          <Banner
            tone="error"
            title="That answer was not saved"
            actions={
              <>
                <Button size="md">Try again</Button>
                <Button size="md" variant="secondary">
                  Save a backup
                </Button>
              </>
            }
          >
            The phone&apos;s storage refused it. Nothing after it was lost.
          </Banner>
          <Banner tone="info" onDismiss={noop}>
            A dismissible note.
          </Banner>
        </div>
      </Section>

      <Section id="empty" title="Empty state">
        <EmptyState title="Nothing yet" action={<ButtonLink href="/design/">Start your first lesson</ButtonLink>}>
          Words, letters and rules appear here once you have answered them.
        </EmptyState>
      </Section>

      <Section id="skeleton" title="Skeleton" note="Still, no shimmer.">
        <div className="space-y-6">
          <Skeleton label="Loading a list" className="space-y-2">
            <SkeletonLine className="w-2/3" />
            <SkeletonLine />
            <SkeletonLine className="w-1/2" />
          </Skeleton>
          <SkeletonStep />
        </div>
      </Section>

      <Section id="header" title="Page header">
        <PageHeader back={{ href: '/design/', label: 'Notes' }} lead="A screen below a tab gets a way back.">
          Short vowels
        </PageHeader>
      </Section>

      <Section id="icons" title="Icons" note="24-unit grid, currentColor.">
        <ul className="grid grid-cols-6 gap-4 text-ink">
          {[IconToday, IconCourse, IconNotes, IconProgress, IconSettings, IconReview, IconPlay, IconStop, IconClose, IconCheck, IconCross, IconInfo, IconAlert, IconClock, IconLock, IconChevronDown, IconChevronLeft, IconSpinner].map((Icon, i) => (
            <li key={i} className="flex h-10 items-center justify-center">
              <Icon size={22} />
            </li>
          ))}
        </ul>
      </Section>
    </main>
  );
}
