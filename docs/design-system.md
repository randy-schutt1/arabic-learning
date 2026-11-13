# Design System — Arabic Learning

**Status:** approved by the owner 2026-11-13 (from `design-package.md` § C) · **Governs:** every screen and component. `design-brief.md` sets the tone; this file sets the exact values and parts.

**The rule:** new UI is built from `src/ui/` and these tokens. Feature code composes components; it doesn't restyle them. A new pattern is added here first, with its reason, then built once in `src/ui/`.

**Build state:** § 1 foundations are in the theme (DS1, 2026-11-13). The components in § 2 are specified, not yet built (DS2–DS4). Until a screen is migrated it may still use the older one-off classes; the lint rule in § 3 arrives with DS2 and is tightened as screens move.

---

## 1. Foundations

### 1.1 Colour

Semantic roles only. Tailwind names: `bg-surface`, `text-muted`, `border-accent`, etc. Values live in `src/app/globals.css`, light by default and dark by system setting.

| Token | Light | Dark | Role |
|---|---|---|---|
| `paper` | #F7F3EA | #15130F | Page background |
| `surface` | #FFFDF8 | #1E1B16 | Cards, tiles, step canvas |
| `surface-sunk` | #EFE9DC | #110F0C | Progress tracks, pressed rows, wells; the disabled fill |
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

**English** (`text-display` … `text-caption`; rem, so Dynamic Type scales it):

| Token | Size / line | Face | Use |
|---|---|---|---|
| `display` | 30 / 36 | Plex Serif 600 | Page titles |
| `title` | 22 / 28 | Plex Serif 600 | Section and card titles |
| `heading` | 17 / 24 | Plex Sans 600 | Step prompts, row titles |
| `body` | 16 / 24 | Plex Sans 400 | Running text |
| `small` | 14 / 20 | Plex Sans 400/500 | Secondary lines, lock reasons, row buttons |
| `caption` | 12 / 16 | Plex Sans 500 | Source labels; with `uppercase tracking-wide` it is the eyebrow ("NEW PHRASE") |

**Arabic** (`text-ar-*`, always with `.ar`, `lang="ar" dir="rtl"`). These are the sizes the app already uses at phone width; from 640 px the `ArabicText` component (DS2) steps hero, large and medium up one notch (72, 44, 30), as `Ar.tsx` does today.

| Token | Phone size | Use |
|---|---|---|
| `ar-letter` | 96 | A single letter on a learn card |
| `ar-hero` | 64 | The one word a step is about |
| `ar-large` | 40 | Short phrases, worked examples |
| `ar-medium` | 28 | Sentences, the answer in the feedback sheet |
| `ar-small` | 22 | Tiles, dialogue lines, table cells |
| `quran` | 32 | Tanzil text only, in Amiri Quran (DS5), always with its citation |

- `.ar` sets line height 2, so harakat never clip. It is unlayered CSS, so it also overrides Tailwind `leading-*` utilities on the same element; `ArabicText` (DS2) will own line height per size instead.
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
150–200 ms, ease-out, slide and fade only. Allowed: the feedback sheet, dialogs, row expand (the Course chevron). Everything is off under `prefers-reduced-motion`.

### 1.9 Accessibility
WCAG 2.2 AA. Targets: 44 px minimum, 48 px for primary actions, 56 px for the lesson action bar and answer tiles. A visible focus ring on everything interactive. Screen-reader labels give the English meaning for Arabic. The app is never mirrored; Arabic runs are isolated.

---

## 2. Components (specified; built in DS2–DS4)

One implementation each, in `src/ui/`.

| Component | Variants | States |
|---|---|---|
| **Button** | `primary` (one per screen), `secondary` (outlined), `quiet` (text), `danger`; `md` 48 px, `lg` 56 px; `block` | default, hover, active, focus, disabled, busy (spinner, label kept) |
| **IconButton** | `ghost`, `outlined`; 44 px | as Button |
| **AudioButton** | `lg` (labelled "Play"), `sm` (44 px round); always with SourceLabel | idle, loading, playing (Stop), unavailable, held until Check |
| **SourceLabel** | Generated / Device / Recorded / Recitation | one wording each; never wraps |
| **ArabicText** | `letter`, `hero`, `large`, `medium`, `small`, `inline`, `quran`; copybook baseline on hero and letter | — |
| **ChoiceTile** | text, Arabic, letter; single or multi | default, selected, correct, wrong, revealed-correct, disabled |
| **SegmentedControl** | 2–4 options; scrolls, never wraps | default, selected, focus |
| **RadioCard** | with a trailing slot (e.g. AudioButton) | default, selected, focus |
| **TextField** | text, Arabic (RTL, harakat keyboard) | default, focus, error with message, disabled |
| **Card** | `plain`, `inset`, `interactive` | default, hover/press (interactive) |
| **ListRow** | lesson, unit, note; leading mark, title, subtitle, trailing pill or chevron | default, current, locked, familiar, mastered (gold stroke), pressed |
| **StatusPill** | Open, In progress, Familiar, Mastered, Locked, Draft, Due, Passed | — |
| **ProgressBar** | lesson (thin, top), meter (in a row) | — |
| **ActionBar** | lesson bar with one Button, hosting FeedbackSheet | idle, ready, feedback-correct, feedback-wrong |
| **FeedbackSheet** | correct, wrong, info | — |
| **Dialog** | confirm (Stay / Leave), info | open, closing |
| **Banner** | info, warning (offline, unsaved), error (says *not saved*, offers Retry and Export) | dismissible or fixed |
| **EmptyState** | title, one sentence, at most one Button | — |
| **Skeleton** | line, block, step canvas | — |
| **PageHeader** | title + lead; optional back | — |
| **TabBar / Rail** | phone bar, desktop rail; at most five destinations (Review the conditional sixth) | active, focus |
| **DataTable** | grammar tables; stacks into label/value rows under 480 px | — |

**Not in the system:** toasts. Every message appears where the thing happened (inline or as a Banner), so nothing important disappears on a timer.

## 3. Enforcement
- **Contrast** (live, DS1): `scripts/design/contrast.mjs`, in the build and in `tests/unit/design-contrast.test.ts`.
- **Gallery** (DS2): a `/design/` route, built only for preview and development, showing every component in every state, light and dark; screenshot-compared in WebKit and Chromium, with the axe and 44 px checks.
- **Lint** (DS2, tightened through DS4): outside `src/ui/`, no hand-built button recipes, no arbitrary `text-[NNpx]` sizes, no retired radii. An exception carries a comment with its reason.

## 4. Navigation and templates
Five destinations: Today, Course, Notes (later the Library), Progress, Settings; Review only with a teacher code. New features join a destination as a section: the study calendar and Friends inside Progress, placement inside first run and Course. Templates: **Overview** (Today, Progress, Settings), **List → detail** (Course, Notes), **Focus** (lesson, practice, checkpoint: no navigation, one exit with a confirm), **Gate** (sign-in, first run).
