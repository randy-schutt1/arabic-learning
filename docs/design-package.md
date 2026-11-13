# Product & Design Package — Arabic Learning

**Status:** approved by the owner 2026-11-13 ("Approve, start DS1"). § C now lives in [`design-system.md`](design-system.md), which governs; this file stays as the record of the audit and the plan. DS1 built 2026-11-13 (branch `design-ds1-foundations`); DS2 built 2026-11-13 (branch `design-ds2-components`, stacked on DS1).
**Why it exists:** the owner's master instruction (2026-11-13) asks for a Product Blueprint, Visual Direction, Design System, Architecture and Implementation Plan before more significant UI work, so the app reads as one designed product rather than a set of screens.

This app is not greenfield. It is live (30 lessons, two learners), with a design brief from 2026-11-10 (`design-brief.md`), approved requirements and architecture, and a strong engine underneath. So this package does three things:

1. Records what the rendered app looks like today, with evidence (§ 0).
2. Keeps what is already right and confirmed, and points to the existing docs rather than restating them (A, D).
3. Proposes the one thing the app is missing: **a real component layer** that every screen must use (C), and a plan to move the existing screens onto it without slowing Course 1 (E).

---

## 0. Audit of the current UI (2026-11-13)

**Method:** the live site (build on `main`) at 375 px in light and dark and at 1280 px, through the built-in browser. The lesson player was checked in preview mode, which saves nothing. The branch `course1-m4-google-sync` (sign-in screen, Course tab, Start/Resume on Today) was read in code, not rendered, because its preview needs a Vercel login. Class usage was counted across `src/`.

### What is already right
- **The tokens.** `globals.css` has a coherent semantic palette (paper, surface, ink, muted, accent, mastery, correct, wrong, draft, washes) in light and dark, mapped into Tailwind. No hard-coded hex colours in components.
- **The tone.** The "quiet study desk" direction comes through: warm paper, serif headings, generous Arabic, no mascots or confetti.
- **The lesson flow.** Focus mode, a thin progress bar, one task per screen, a fixed bottom action bar, and a feedback sheet that names the right answer. The wrong-answer state is clear and pairs colour with an icon and words.
- **Accessibility groundwork.** 44 px targets, visible focus rings, reduced motion, axe checks in the browser tests, `lang="ar" dir="rtl"` on Arabic runs.

### What is inconsistent (measured)
| Area | Finding | Evidence |
|---|---|---|
| Components | Only two shared UI components exist (`PageTitle`, `Card` in `src/components/ui.tsx`, 14 lines). Every button, tile, pill and row is hand-assembled. | About 20 distinct class strings build a primary button; 34 build an outlined one. |
| Type scale | 25 different text sizes, 15 of them arbitrary pixel values. | `text-[11px]` … `text-[150px]`; body copy alone uses 13, 14, 15, 16 and 17 px. |
| Radii | Six radii in use. | `rounded-xl` 88, `-full` 35, `-lg` 18, `-2xl` 7, `-md` 1, `-sm` 1. |
| Disabled state | Two opacities for the same meaning. | `disabled:opacity-40` and `disabled:opacity-50`. |
| Audio | Three sizes of Play button on one lesson screen, two wordings of the source label ("Generated voice · not yet reviewed" and "Generated · not reviewed", the latter wrapping onto two lines). | U01.L05 new-phrase step. |
| Dialogue | Play buttons sit under bubbles at different offsets instead of aligning to the speaker's side. | U01.L05 dialogue step. |
| Notes | Filter chips wrap at 375 px, leaving "Lessons" alone on a second line. The letter card left-aligns its large glyph while everything else in the card is centred. | Notes tab. |
| Course list | Each locked row repeats "Opens when '…' is familiar" in full; with 24 Foundations lessons the list is a long wall of near-identical text. | Path/Course tab. |
| Desktop | The 640 px phone column floats in a wide empty canvas on every screen, including Notes and Progress, where a second column would help. | 1280 px. |
| Docs drift | The design brief names four tabs, Path, and Amiri Quran for Qur'anic text. The app has five tabs (Notes was added), is renaming Path to Course, and loads no Amiri font yet. | `design-brief.md` § 3–4 vs `AppShell.tsx`, `layout.tsx`. |

None of these is a defect a learner would report on its own. Together they are exactly the drift the master instruction is aimed at, and it will grow with the Library, the study calendar, placement and Friends unless components exist first.

---

## A. Product Blueprint

The full requirements live in `requirements.md`; the curriculum in `curriculum/`. This section is the short form the design work answers to.

### Purpose
A private daily study habit that takes an adult from zero to reading vowelled Arabic and holding simple conversations, building toward understanding the Qur'an. It is honest about what is retained, and it never loses progress.

### People
| Persona | Confirmed / assumed | Needs |
|---|---|---|
| **The owner** | Confirmed | Studies daily on the phone, sometimes on the Mac. Also runs the project: wants to see what is weak and what is next, and to trust the Arabic. |
| **The owner's wife** | Confirmed | Studies on her own phone with her own account. Probably less interested in the system's internals; wants to open the app and know what to do in one glance. |
| **Another adult family member** | Assumed (requirements allow it) | Same as above; may start later and need placement (Course 1 step 6). |
| **A teacher** | Dormant (none available, 2026-11-12) | The Review screen stays, hidden unless a code is present. Design it once well; don't extend it. |

### Core journeys (the ones the design must make effortless)
1. **The daily session.** Open → Today says exactly one thing to do (due reviews, or Start/Resume the next lesson, with time and what it teaches) → focus mode → recap that says ready or not, and what to practise → back to Today, which now says "done for now" with the next review time.
2. **Interrupted lesson.** Leave mid-lesson (or the phone kills the tab) → Today offers Resume → the lesson continues with the same retries and recap.
3. **Not ready yet.** Exit check fails → recap names the skills and items → one button into targeted practice → recheck.
4. **Checkpoint / unit test.** Opens when its lessons are familiar → a test-mode screen (no hints, no feedback until the end) → a result that opens the next unit or names what to repair.
5. **Look something up.** Notes (later, the Library): find a letter, rule or word fast, hear it, read the explanation. Never graded.
6. **New device / first open.** Sign in with Google → pick or bring a profile → Today. Restore from backup lives inside this flow.

### Confirmed vs assumed
- **Confirmed:** phone first, Mac second; adults only; the quiet study-desk tone; no streak shaming; sign-in first (branch); each learner picks their voice and other taste settings; review gate off.
- **Assumed, to confirm:** iPhone Safari as the main browser (the tests already weight WebKit); system light/dark only, no in-app theme switch; English as the only UI language; tablet is not a target of its own (it gets the phone layout widened, not a third design).

### Gaps the design work surfaces
- There is no defined place yet for the **Library**, the **study calendar**, **placement** or **Friends** in the navigation (§ D proposes one).
- **Qur'anic text styling** (Amiri Quran, ayah markers, citation line) is specified but not built; it's needed for the Qur'an Bridge lesson, which is next on the content list.

---

## B. Visual Direction

### Keep the direction: "a quiet study desk"
The 2026-11-10 brief is right for these users and this subject, and the live app already carries it. This package does not change the aesthetic. It makes it **exact**: fewer sizes, one of each component, and a clear rule for where the one bold device (the copybook baseline) and the one motion (the feedback sheet) are allowed.

### References and what we take from each
Drawn from general product knowledge of these apps, not a fresh visual study this session. Principles only; no copied branding, layouts or assets.

| Reference | What it does well | What we take |
|---|---|---|
| A printed muṣḥaf page / Quran.com reading view | Arabic with room to breathe; centred, generous line height; the text is the page | Arabic is always the largest thing on a study screen; harakat never clipped; Qur'anic text visually distinct and cited |
| Duolingo's lesson player | One task, instant feedback, a bottom action bar the thumb can reach | Already adopted; keep the bar and sheet identical across every step type |
| Anki / honest SRS tools | Due counts are real; no fake progress | Numbers shown are earned numbers; empty states say what will fill them |
| Things / Linear | Precision: one radius, one hairline, one accent, quiet hierarchy | Three radii, one border weight, accent reserved for the next action |
| Kindle / Apple Books dictionary lookups | Reference content that is fast, plain and never in the way | The Notes/Library pattern: list → detail with audio, no chrome |

### Guiding principles (in priority order, after content accuracy)
1. **The Arabic is the hero.** On any study screen the Arabic is the largest, highest-contrast element.
2. **One next action.** Each screen has at most one filled accent button. Everything else is secondary or quiet.
3. **Calm feedback.** Correct and wrong are colour + icon + words; motion only answers the learner's own action.
4. **Earned, plain progress.** No celebration beyond a check mark and the gold mastery stroke.
5. **Same thing, same look.** A Play button, a status pill, a lesson row looks the same on every screen it appears on.

### What changes visually (small, deliberate)
- One Play button family (two sizes) with one source-label wording.
- Course rows: locked rows collapse to one line ("Locked · after Joining letters") with the full reason on tap; the current unit opens by default.
- Notes chips become a horizontally scrolling segmented row that never wraps.
- Desktop: study screens stay at the 640 px column; reference and overview screens (Notes, Progress, Course) may use a two-column layout at ≥ 1024 px.

---

## C. Design System Specification (proposed)

Once approved, this section moves into `docs/design-system.md` as the governing spec, `design-brief.md` gets a pointer to it, and **every new screen must be built from these components.**

### C1. Foundations

**Colour (semantic roles).** Keep every existing token. Add four so components stop improvising:

| New token | Light | Dark | Role |
|---|---|---|---|
| `surface-sunk` | #EFE9DC | #110F0C | Track of progress bars, pressed rows, code-like wells |
| `accent-wash` | #E3EFEC | #16302D | Selected tile / selected segment background |
| `mastery-wash` | #F4EBD6 | #2B2414 | Mastered row tint (with the gold stroke) |
| `disabled` | ink at 38% | ink at 38% | The single disabled treatment (replaces opacity 40/50) |

Values above are starting points; each pairing is checked for WCAG AA (4.5:1 text, 3:1 UI) by a script before adoption, not by eye. Colour is never the only signal.

**Typography.** Replace 25 sizes with two scales.

| Token | Size / line height | Face | Use |
|---|---|---|---|
| `display` | 30/36 | Plex Serif 600 | Page titles |
| `title` | 22/28 | Plex Serif 600 | Section and card titles |
| `heading` | 17/24 | Plex Sans 600 | Step prompts, row titles |
| `body` | 16/24 | Plex Sans 400 | All running text |
| `small` | 14/20 | Plex Sans 400/500 | Secondary lines, lock reasons, buttons in rows |
| `caption` | 12/16 | Plex Sans 500 | Source labels, eyebrows (uppercase, +0.04em) |

| Arabic token | Size / line height | Use |
|---|---|---|
| `ar-hero` | 44/88 (72 for a single letter) | The one word or letter a step is about |
| `ar-large` | 30/60 | Sentences, answer tiles |
| `ar-body` | 22/44 | Dialogue lines, tables, Notes rows |
| `ar-inline` | 1.18em | Arabic inside an English line (existing `.ar-inline`) |
| `quran` | 32/72, Amiri Quran | Tanzil text only, always with its citation |

Arabic line height stays ≥ 1.9 except inline. Sizes are rem-based so Dynamic Type up to 200% never clips harakat.

**Spacing.** 4 px grid; the allowed steps are 4, 8, 12, 16, 24, 32, 48. Screen gutter 16 px on phones, 24 px from 768 px.

**Radii.** Three: `sm` 8 px (chips, small pills), `md` 12 px (buttons, tiles, cards, inputs), `full` (round icon and audio buttons, status pills). Retire `2xl`, `md`, `sm` one-offs.

**Borders and elevation.** 1 px `line` hairlines everywhere; 2 px only for the selected or focused state. No shadows on cards. One elevation: the feedback sheet and dialogs (a soft shadow plus a top hairline).

**Layout.** Content column 640 px max. Breakpoints: phone < 768, tablet 768–1023 (phone layout, wider gutter), desktop ≥ 1024 (side rail; two columns allowed on overview screens only). Fixed bottom bars respect `safe-area-inset-bottom`.

**Icons.** One stroke icon set at 1.8 px, 20 and 24 px sizes, drawn on a 24 grid, `currentColor`, always `aria-hidden` next to a text label. Move the inline SVGs into `src/ui/icons.tsx`.

**Motion.** 150–200 ms, ease-out, slide and fade only. Allowed: the feedback sheet, dialog in/out, row expand. Nothing else moves. All off under reduced motion (already in place).

**Accessibility standard.** WCAG 2.2 AA; 44 px minimum target (48 for primary actions, 56 for the lesson action bar and answer tiles); visible focus ring on every interactive element; screen-reader labels give the English meaning for Arabic; the app is never mirrored, Arabic runs are isolated (`unicode-bidi: isolate`).

### C2. Components

One implementation each, in a new `src/ui/` folder. Feature code may compose them but not restyle them.

| Component | Variants | States | Replaces |
|---|---|---|---|
| **Button** | `primary` (filled accent, one per screen), `secondary` (outlined), `quiet` (text), `danger` (wrong colour, for destructive confirms); sizes `md` 48 px, `lg` 56 px; `block` | default, hover, active, focus, disabled, busy (spinner + label kept) | about 54 one-off button class recipes |
| **IconButton** | `ghost`, `outlined`; 44 px | as Button | Close ×, small round play |
| **AudioButton** | `lg` (labelled "Play", for the item a step is about), `sm` (44 px round, inline); always with `SourceLabel` | idle, loading, playing (Stop), unavailable ("No audio"), held (until Check) | the three Play sizes |
| **SourceLabel** | Generated / Device / Recorded / Recitation | one wording each, never wraps | two wordings today |
| **ArabicText** | `hero`, `large`, `body`, `inline`, `quran`; optional copybook baseline (hero only) | — | `Ar.tsx`, `.ar` usages |
| **ChoiceTile** | text, Arabic, letter; single or multi | default, selected, correct, wrong, revealed-correct, disabled | choice, match, tiles steps |
| **SegmentedControl** | 2–4 options | default, selected, focus | minutes a day, Notes filter |
| **RadioCard** | with trailing slot (e.g. AudioButton) | default, selected, focus | voice picker |
| **TextField** | text, Arabic (RTL, with harakat keyboard) | default, focus, error with message, disabled | fill steps, name, sign-in |
| **Card** | `plain`, `inset` (sunk), `interactive` | default, hover/press (interactive only) | `Card` (kept, tightened) |
| **ListRow** | lesson, unit, note; leading icon, title, subtitle, trailing pill/chevron | default, current, locked, familiar, mastered (gold stroke), pressed | Course rows, Notes rows, Settings rows |
| **StatusPill** | Open, In progress, Familiar, Mastered, Locked, Draft, Due | — | the various pill strings |
| **ProgressBar** | lesson (thin, top), meter (row) | — | lesson bar, mastery meter |
| **ActionBar** | lesson bar with one Button; with FeedbackSheet | idle, ready, feedback-correct, feedback-wrong | player footer |
| **FeedbackSheet** | correct, wrong, info | — | already close to spec; moves to `src/ui/` |
| **Dialog** | confirm (Stay / Leave), info | open, closing | leave-lesson dialog |
| **Banner** | info, warning (unsaved / offline), error (save failed: says *not saved*, offers Retry and Export) | dismissible or not | storage and sync messages |
| **EmptyState** | title, one sentence, optional one Button | — | Progress "Nothing yet", Today "done for now" |
| **Skeleton** | line, block, step canvas | — | blank waits (Principle 7 says never blank) |
| **PageHeader** | title + lead; optional back | — | `PageTitle` |
| **TabBar / Rail** | phone bar, desktop rail; max 5 destinations | active, focus | `AppShell` nav |
| **DataTable** | Notes grammar tables; stacks into label/value rows under 480 px | — | ad-hoc tables in Teach/ItemView |

**Toasts are not in the system.** Every message appears where the thing happened (inline or Banner), so nothing important disappears on a timer.

### C3. Enforcement (deterministic, Workspace Principle 1)
- A `/design/` gallery route (built only in preview and development, never in the learner build) shows every component in every state, in light and dark.
- A browser test screenshots the gallery in WebKit and Chromium, light and dark, and compares against committed baselines; the axe and 44 px checks run on it.
- A lint check fails the build if feature code uses raw `bg-accent` button recipes, arbitrary `text-[NNpx]` sizes or radii outside `src/ui/`. Exceptions need a comment naming the reason.

---

## D. Application Architecture (design-relevant view)

The full architecture is in `architecture.md`; the data model in `data-model.md`. Nothing here changes the domain, storage, sync or content pipeline.

### Sitemap: today and proposed
```
Sign-in (branch)          → Google → choose/bring profile (restore backup inside)
Today            /         one next action; due reviews; Start/Resume; done-for-now
Course           /path/    units → lessons → (lesson player)        [rename route to /course/ later, with a redirect]
  Lesson         /lesson/  focus mode: learn → practice → check → recap
  Practice       /practice/ focus mode
  Checkpoint     /checkpoint/ focus mode, test rules
Notes → Library  /notes/   letters · grammar · words · lessons      [step 7 grows this into the Library]
Progress         /progress/ earned numbers; items by mastery
  Calendar       (section of Progress, step 7)                       [proposed home]
  Friends        (section of Progress, step 8, private)              [proposed home]
Settings         /settings/ you, daily goal, voice, account & sync, backup
Review           /review/  only on a device with a teacher code
Placement        (inside first run and Course, step 6)               [proposed home]
```

**Navigation rule:** the tab bar stays at five destinations: Today, Course, Notes (later Library), Progress, Settings. New features join an existing destination as a section, not a new tab. Review remains the conditional sixth. Focus mode (lesson, practice, checkpoint) hides navigation and has one exit with a confirm.

### Shared page templates
1. **Overview** (Today, Progress, Settings): PageHeader, stacked Cards, 640 px; Progress may go two-column on desktop.
2. **List → detail** (Course, Notes/Library): PageHeader, SegmentedControl or unit sections, ListRows; detail opens in place on phones and beside the list on desktop.
3. **Focus** (lesson, practice, checkpoint): top progress + close, step canvas, ActionBar.
4. **Gate** (sign-in, first run): centred, one column, one primary action.

### Component layering
```
src/ui/          design-system primitives (new; no feature imports, no domain imports)
src/components/  app-level compositions (AppShell, Mixed) built from src/ui
src/features/    screens and step components, built from src/ui and src/components only
```

---

## E. Implementation Plan

Sequenced so it does not block Course 1: step 4 (sign-in and sync) is waiting on a real phone sign-in, not on design. Each milestone is its own branch, ends with checks, and is merged and deployed only at the owner's yes.

| # | Milestone | Done when |
|---|---|---|
| **DS0** | Approve this package; move § C to `design-system.md`; correct `design-brief.md` drift (five tabs, Course, Amiri pending) | Owner's yes; docs agree with each other |
| **DS1** | Foundations: new tokens, type and Arabic scales as Tailwind theme values, radii, icons file; contrast script | Contrast script passes every pairing in light and dark; no visual change yet except where a token replaces an equal value |
| **DS2** | Core components in `src/ui/`: Button, IconButton, AudioButton + SourceLabel, ArabicText, Card, StatusPill, ProgressBar, PageHeader, Banner, EmptyState, Skeleton; `/design/` gallery; gallery screenshot test | Every component in every state appears in the gallery, light and dark, WebKit and Chromium; axe clean; 44 px check passes |
| **DS3** | Lesson player and steps migrated: ChoiceTile, TextField, ActionBar, FeedbackSheet, Dialog; dialogue alignment; one Play family | All existing lesson, practice and checkpoint browser tests pass unchanged; the pilot lessons look identical across step types (screenshots attached to the PR) |
| **DS4** | Shell and screens migrated: TabBar/Rail, Today, Course (collapsed locked rows), Notes (segmented filter, centred letter card), Progress (empty states), Settings (SegmentedControl, RadioCard), sign-in | No raw button recipes or arbitrary sizes left outside `src/ui/` (lint passes with zero exceptions or each one justified) |
| **DS5** | Desktop two-column for Course, Notes, Progress; Qur'anic text style (Amiri Quran + citation) ready for the Qur'an Bridge lesson | 1280 px screenshots reviewed; Qur'an style shown in the gallery with a real Tanzil ayah |

**Testing strategy**, on top of the existing 190+ unit and 64+ browser tests:
- The gallery screenshot comparison catches unintended visual change component by component.
- Every migrated screen keeps its existing browser test; a migration that needs a test changed is suspect.
- Phase 8 visual QA on every milestone: render, screenshot at 375 and 1280 in light and dark, check focus, disabled, error, empty and loading states, and record what was looked at in the changelog. No milestone is called visually checked without screenshots.
- Principle 7 update test after DS4 (the shell changes).

**Effort, roughly:** DS1–DS2 one focused session each; DS3 and DS4 one to two each; DS5 one. They can interleave with content batches because content files don't touch `src/ui/`.

---

## Decisions for the owner
1. **Approve the direction as is** (keep the quiet study desk, make it exact), or ask for a visual refresh first.
2. **Approve the five-destination rule**, with Calendar and Friends inside Progress and placement inside first run/Course.
3. **Order:** start DS1–DS2 now alongside content, or finish Course 1 step 5 (the Qur'an Bridge lesson and Unit 1 test) first.
4. **Confirm the assumptions** in A: iPhone Safari first, system light/dark only, English UI only, no separate tablet design.
