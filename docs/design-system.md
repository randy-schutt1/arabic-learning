# Design System — Arabic Learning

**Status:** approved by the owner 2026-11-13 (from `design-package.md` § C) · **Governs:** every screen and component. `design-brief.md` sets the tone; this file sets the exact values and parts.

**The rule:** new UI is built from `src/ui/` and these tokens. Feature code composes components; it doesn't restyle them. A new pattern is added here first, with its reason, then built once in `src/ui/`.

**Build state (2026-11-13):** § 1 foundations are in the theme (DS1). The DS2 components in § 2 are built in `src/ui/` and shown at `/design/`: Button, IconButton, AudioButton, SourceLabel, ArabicText, Card, PageHeader, StatusPill, ProgressBar, Banner, EmptyState, Skeleton. DS3 added ChoiceTile, ActionBar, FeedbackSheet and Dialog, and moved the lesson player, every step type, speaking practice, the recap and the checkpoint onto `src/ui` (no one-off styles left in them). The rest (SegmentedControl, RadioCard, TextField, ListRow, TabBar, DataTable) come with the screens that need them (DS4); TextField moved there because no lesson step takes typed input yet. Screens not yet migrated still hold one-off classes; the ratchet in § 3 lets that number only fall.

---

## 1. Foundations

### 1.1 Colour

Semantic roles only. Tailwind names: `bg-surface`, `text-muted`, `border-accent`, etc. Values live in `src/app/globals.css`, light by default and dark by system setting.

| Token | Light | Dark | Role |
|---|---|---|---|
| `paper` | #F7F3EA | #15130F | Page background |
| `surface` | #FFFDF8 | #1E1B16 | Cards, tiles, step canvas |
| `surface-sunk` | #EFE9DC | #2C2822 | Progress tracks, pressed rows, wells, skeletons; the disabled fill. In dark it sits a step *above* paper: a darker value (#110F0C, DS1) was indistinguishable from the page (1.03:1), found in the DS2 gallery |
| `ink` | #1E1B16 | #EFE9DC | Text, Arabic |
| `muted` | #6B6458 | #A39B8C | Secondary text |
| `line` | #E4DDCF | #34302A | Hairlines (decoration) |
| `rule` | #D8CCB4 | #4A4338 | The copybook baseline (decoration) |
| `accent` | #0F5E5A | #4FB3A9 | The next action, links, selection, focus |
| `accent-ink` | #FFFFFF | #0D1A19 | Text and marks on `accent` |
| `accent-wash` | #E3EFEC | #16302D | Selected tile or segment background |
| `mastery` | #A67C1F | #D9B25A | Mastered states only (the gold stroke) |
| `mastery-wash` | #F4EBD6 | #2B2414 | Mastered row tint |
| `correct` | #2F7D4F | #5CC08A | Correct: borders, badges, labels on surfaces |
| `correct-wash` | #E6F1EA | #1C2B22 | Correct feedback background |
| `correct-ink` | #FFFFFF | #15130F | Marks on `correct` |
| `wrong` | #B4492F | #E07A5F | Wrong and errors: borders, badges, labels on surfaces; danger buttons |
| `wrong-wash` | #F7E6E0 | #33201B | Wrong feedback and error banner background |
| `wrong-ink` | #FFFFFF | #15130F | Text and marks on `wrong` |
| `draft` | #7A4FB4 | #B18AE8 | Draft / unreviewed badge |
| `disabled-ink` | #AAA7A2 | #6D6961 | The one disabled treatment: this text on `surface-sunk` (replaces `opacity-40/50`) |

**Rules**
- **Checked, not eyeballed.** `scripts/design/contrast.mjs` checks every pairing in use against WCAG 2.2 AA (4.5:1 text, 3:1 UI parts) in both themes; it runs in `npm run build` and its own unit tests. A new pairing gets a row in its `PAIRS` list before it ships.
- **On the correct and wrong washes, text is `ink`.** `correct` and `wrong` reach only about 4.4:1 there in light mode: enough for borders, not for text.
- **Marks on a solid feedback colour use its `-ink` token, never white.** White on dark mode's `correct` is 2.2:1 (found and fixed in DS1).
- Colour is never the only signal: correct and wrong always carry an icon and words.
- One filled `accent` button per screen.

### 1.2 Typography

**English** (`text-display` … `text-caption`; rem, so Dynamic Type scales it; line heights are unitless ratios, so an inline badge inside a title keeps its own):

| Token | Size / line | Face | Use |
|---|---|---|---|
| `display` | 30 / 36 | Plex Serif 600 | Page titles |
| `title` | 22 / 28 | Plex Serif 600 | Section and card titles |
| `heading` | 17 / 24 | Plex Sans 600 | Step prompts, row titles |
| `body` | 16 / 24 | Plex Sans 400 | Running text |
| `small` | 14 / 20 | Plex Sans 400/500 | Secondary lines, lock reasons, row buttons |
| `caption` | 12 / 16 | Plex Sans 500 | Source labels; with `uppercase tracking-wide` it is the eyebrow ("NEW PHRASE") |

**Arabic** (`text-ar-*`, always with `.ar`, `lang="ar" dir="rtl"`). These are the sizes the app already uses at phone width; from 640 px hero, large and medium step up one notch (72, 44, 30) through the `-wide` tokens (`sm:text-ar-hero-wide` …), in `ArabicText` and in `Ar.tsx`. `ar-trace` (150) is the faint guide letter in the tracing box and nothing else.

| Token | Phone size | Use |
|---|---|---|
| `ar-letter` | 96 | A single letter on a learn card |
| `ar-hero` | 64 | The one word a step is about |
| `ar-large` | 40 | Short phrases, worked examples |
| `ar-medium` | 28 | Sentences, the answer in the feedback sheet |
| `ar-small` | 22 | Tiles, dialogue lines, table cells |
| `quran` | 32 | Tanzil text only, in Amiri Quran (DS5), always with its citation |

- `.ar` sets line height 2, so harakat never clip. It is unlayered CSS, so it also overrides Tailwind `leading-*` utilities on the same element (the `leading-none` on some older screens has no effect). `ArabicText` doesn't use `.ar`: it sets line height per size (2 for words and sentences, 1.6 for a single letter).
- The design brief's earlier 34–44 px for a single word was raised to 64–72 px with the pilot layout (M5, Course 1 M1); the table records what was approved in use.
- Arabic inside an English line uses `.ar-inline` (1.18 em) through `components/Mixed.tsx`.

### 1.3 Spacing
4 px grid. Allowed steps: 4, 8, 12, 16, 24, 32, 48 (Tailwind 1, 2, 3, 4, 6, 8, 12). Screen gutter 16 px on phones, 24 px from 768 px.

### 1.4 Radii
Three, all Tailwind's own names: `rounded-lg` 8 px (chips, small pills, tiles inside a card), `rounded-xl` 12 px (buttons, answer tiles, cards, inputs), `rounded-full` (round icon and audio buttons, status pills). `rounded-2xl`, `-md` and `-sm` are retired as screens migrate.

### 1.5 Borders and elevation
1 px `line` hairlines; 2 px only for selected or focused. No shadows on cards. One raised layer: the feedback sheet and dialogs (a soft shadow plus a top hairline).

### 1.6 Layout and breakpoints
Content column 640 px max. Phone < 768; tablet 768–1023 is the phone layout with a wider gutter; desktop ≥ 1024 has the side rail, and overview screens (Course, Notes, Progress) may use two columns. Study screens (lesson, practice, checkpoint) stay one 640 px column at every width. Fixed bars respect the safe-area insets.

### 1.7 Icons
`src/ui/icons.tsx` is the only icon set: 24-unit grid, `currentColor`, `aria-hidden` beside a text label (or inside a control with an `aria-label`). Sizes 14–22 px as used; target stroke 1.8 (a few icons keep their older 2–2.2 until their screen migrates). The Google mark is a brand mark and lives with the sign-in button.

### 1.8 Motion
150–200 ms, ease-out, slide and fade only. Allowed: the feedback sheet, dialogs, row expand (the Course chevron), and the busy spinner in Button and AudioButton (it shows work is happening; added DS2). Skeletons stay still. Everything is off under `prefers-reduced-motion`.

### 1.9 Accessibility
WCAG 2.2 AA. Targets: 44 px minimum, 48 px for primary actions, 56 px for the lesson action bar and answer tiles. A visible focus ring on everything interactive. Screen-reader labels give the English meaning for Arabic. The app is never mirrored; Arabic runs are isolated.

---

## 2. Components

One implementation each, in `src/ui/` (import from `@/ui`). `src/ui` imports nothing from features, domain, storage or content: playback decides *what* plays and passes `state` and `source` to AudioButton. A component's `className` prop is for spacing from its neighbours, never colour, size or shape. Built in DS2 (✓) or to come with its screens.

| Component | Variants | States |
|---|---|---|
| **Button** ✓ (+ ButtonLink) | `primary` (one per screen), `secondary` (outlined), `quiet` (text), `danger`; `md` 48 px, `lg` 56 px; `block` | default, hover, active, focus, disabled, busy (spinner, keeps its colour, refuses presses via `aria-disabled`) |
| **IconButton** ✓ | `ghost`, `outlined`; 44 px; a label is required | default, hover, focus, disabled |
| **AudioButton** ✓ | `lg` (labelled "Play", for the item a step is about: the prompt, a listening step, a learn card, a worked example, the speaking model), `sm` (44 px round, beside Arabic in a row: examples, the answer in feedback, dialogue lines); always with SourceLabel. In feature code, `features/steps/Ar.tsx` `AudioButton` (or `useAudio` for a layout that places the label apart) is the only way to play | idle, loading, playing (Stop), unavailable (words, no button), held until Check ("Plays after you check") |
| **SourceLabel** ✓ | Generated / Device / Recorded / Recitation | one wording per source, the same under both sizes ("Generated voice · not yet reviewed"); one line under `lg`, at most two balanced lines under `sm` (DS3: a single line under a 44 px button squeezed the row it sat in) |
| **ArabicText** ✓ | `letter`, `hero`, `large`, `medium`, `small`, `inline` (`quran` is its own component, DS5); copybook baseline on hero and letter; optional transliteration | — |
| **ChoiceTile** ✓ | `answer` (64 px, rounded-xl), `word` (48 px, rounded-lg; with TileGap for a moved word); `align` start for English answers; optional corner `badge` (match pair number) | idle, selected (accent ring), correct (your right pick: ring + ✓), wrong (your wrong pick: ring + ✕), revealed (the right answer you missed: wash + ✓); disabled after Check keeps its look |
| **SegmentedControl** | 2–4 options; scrolls, never wraps | default, selected, focus |
| **RadioCard** | with a trailing slot (e.g. AudioButton) | default, selected, focus |
| **TextField** (DS4) | text, Arabic (RTL, harakat keyboard) | default, focus, error with message, disabled |
| **Card** ✓ | `plain`, `inset`, `interactive` (with `href`) | default, hover/press (interactive) |
| **ListRow** | lesson, unit, note; leading mark, title, subtitle, trailing pill or chevron | default, current, locked, familiar, mastered (gold stroke), pressed |
| **StatusPill** ✓ | Open, In progress, Due, Familiar, Passed, Mastered (gold border on its tint, ink text), Locked, Not yet, Draft; `label` for detail ("Passed · 85%") | — |
| **ProgressBar** ✓ | lesson (thin, top), meter (in a row); `mastery` tone; track `surface-sunk` | — |
| **ActionBar** ✓ | lesson bar with one `lg` Button (Check, Next, Continue), hosting FeedbackSheet; fixed above the safe area | idle (paper), correct, wrong, info (surface): after Check it takes the tone, slides up and casts the one soft shadow |
| **FeedbackSheet** ✓ | correct (✓), wrong (✕, with the right answer and its `sm` Play), info ("Noted." for self-rated steps, which the app never marks right or wrong) | the only `role="status"` on a lesson screen |
| **Dialog** ✓ | confirm (Stay, the safe choice, first; then Leave) | a native modal `<dialog>`: focus stays inside, Escape closes |
| **Banner** ✓ | info, warning (offline, unsaved), error (says *not saved*, offers Retry and Export; `role="alert"`) | dismissible or fixed |
| **EmptyState** ✓ | title, one sentence, at most one Button | — |
| **Skeleton** ✓ | line, block, step canvas; one "Loading" for screen readers; still | — |
| **PageHeader** ✓ | title + lead; optional back link (`PageTitle` in older screens is this component) | — |
| **TabBar / Rail** | phone bar, desktop rail; at most five destinations (Review the conditional sixth) | active, focus |
| **DataTable** | grammar tables; stacks into label/value rows under 480 px | — |

**Not in the system:** toasts. Every message appears where the thing happened (inline or as a Banner), so nothing important disappears on a timer.

## 3. Enforcement
- **Contrast** (live, DS1): `scripts/design/contrast.mjs`, in the build and in `tests/unit/design-contrast.test.ts`.
- **Gallery** (live, DS2): `/design/` shows every built component in every state; it has no tab bar and needs no sign-in. `scripts/build-app.mjs` removes it from production builds (`VERCEL_ENV=production`), so it exists locally and on previews only. `tests/e2e/design.spec.ts` checks it in WebKit and Chromium, light and dark: every section present, Arabic samples drawn from the bank, fits the screen, 44 px targets, axe clean, no console errors; each section compared with a committed screenshot (`tests/e2e/design.spec.ts-snapshots/`); keyboard focus and hover on desktop. A deliberate change: `npx playwright test design --update-snapshots`, then look at every changed image before committing.
- **Style ratchet** (live, DS2, `scripts/design/style-ratchet.mjs`, `npm run style`): outside `src/ui/`, counts arbitrary `text-[NNpx]` sizes, retired radii, `disabled:opacity-*`, hand-built filled buttons and inline `<svg>` per file against `scripts/design/style-baseline.json`. A rise or a new file fails the build; a fall also fails until `npm run style -- --update` locks it in. Started at 215 in 19 files; after DS3, 139 in 10 files (the lesson player, steps, speaking practice, recap and checkpoint are at zero); DS4 takes the rest towards zero (the Google mark's `<svg>` stays).

## 4. Navigation and templates
Five destinations: Today, Course, Notes (later the Library), Progress, Settings; Review only with a teacher code. New features join a destination as a section: the study calendar and Friends inside Progress, placement inside first run and Course. Templates: **Overview** (Today, Progress, Settings), **List → detail** (Course, Notes), **Focus** (lesson, practice, checkpoint: no navigation, one exit with a confirm), **Gate** (sign-in, first run).
