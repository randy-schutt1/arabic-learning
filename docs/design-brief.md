# Design Brief — Arabic Learning v0.1

**Status:** tone and direction approved; built since M1 · **Date:** 2026-11-10, updated 2026-11-13 · The `frontend-design` skill will be applied when the UI is built (an `apps/` requirement).

> **Exact values now live in [`design-system.md`](design-system.md)** (approved 2026-11-13): tokens, type scales, radii, components and the checks that enforce them. This brief keeps the *why* and the tone; where the two differ, the design system wins.

## 1. Direction: "a quiet study desk"

The app should feel calm, scholarly and focused, like a well-made notebook rather than a game. **The Arabic is the hero of every screen.** It is large, beautifully set, and has room for its harakat. Progress is shown honestly and plainly. Any celebration is small and earned.

- **Inspiration:** the restraint of a printed muṣḥaf page (generous margins, centred text); Linear-like precision for controls; Duolingo's *flow* (one task at a time, instant feedback, a bottom action bar), without the confetti or the guilt mechanics.
- **Not wanted:** a cartoon mascot, streak-shaming, gradients, glassmorphism, generic dashboard cards.

## 2. Colour (with dark mode)

| Token | Light | Dark | Use |
|---|---|---|---|
| `paper` | #F7F3EA | #15130F | Background |
| `surface` | #FFFDF8 | #1E1B16 | Cards, step canvas |
| `ink` | #1E1B16 | #EFE9DC | Text, Arabic |
| `muted` | #6B6458 | #A39B8C | Secondary text |
| `accent` | #0F5E5A (deep teal) | #4FB3A9 | Primary action, focus |
| `mastery` | #A67C1F (muted gold) | #D9B25A | Mastered states only |
| `correct` | #2F7D4F | #5CC08A | Correct feedback, always paired with an icon and text |
| `wrong` | #B4492F | #E07A5F | Wrong feedback, always paired with an icon and text |
| `draft` | #7A4FB4 | #B18AE8 | Draft or unreviewed badge |

Every pairing must pass WCAG AA. Colour is never the only signal.

## 3. Typography

| Role | Typeface | Size (phone) | Notes |
|---|---|---|---|
| Arabic: study text | **Noto Naskh Arabic** (OFL, self-hosted) | 64–72 px for a single word, 28–30 px for sentences (raised from 34–44 with the pilot layout; see design-system § 1.2) | Clear letterforms; harakat render reliably; line-height ≥ 1.9 |
| Arabic: Qur'anic text | **Amiri Quran** (OFL, self-hosted) | 30–36 px | Used only for Tanzil text in Qur'an Bridge steps. Not loaded yet: arrives with the Qur'an Bridge lesson (design-system DS5) |
| Latin: UI and English | **IBM Plex Sans** (OFL) | 15–17 px | Neutral, legible, with a slight technical precision |
| Latin: headings | **IBM Plex Serif** | 20–28 px | Gives the study-desk tone |
| Transliteration | Plex Sans Italic | 15 px, `muted` | Only where the curriculum allows it |

Every Arabic run gets `lang="ar" dir="rtl"`. The app is never mirrored as a whole; English UI stays LTR and Arabic runs sit inside it.

## 4. Layout and navigation

- **Phone first (375 px).** A bottom tab bar with **Today · Course · Notes · Progress · Settings** (Notes added in M7b; Path renamed Course in Course 1 M1), and **Review** added only in teacher mode. New features join one of these five as a section, not a new tab (design-system § 4).
- **Lesson player:**
  - A full-screen focus mode with no tab bar.
  - A thin progress bar at the top and a close (×) button that asks for confirmation.
  - The step canvas sits in the centre.
  - A fixed **bottom action bar** holds "Check" / "Continue". Feedback slides up into this bar: correct or wrong, the message, the correct answer, and a ▶ audio button.
- **Course** (was Path): a vertical list of units, each expanding into lesson rows. Each row shows its state icon, title and a small mastery meter. Lock reasons are written out in words.
- **Tablet and desktop:** the content column is centred with a maximum width of about 640 px, and the tab bar becomes a left rail at 1024 px and above.

## 5. Components and density

- Large answer tiles (≥ 56 px tall) with Arabic at 26 px or more.
- A letter keyboard with harakat keys, shown only on steps that need them.
- Every Arabic display has a ▶ audio button inline, plus a source badge ("Generated voice", "Device voice" or "Recorded").
- Corners are rounded at 12 px. Borders are 1 px hairlines. There are no heavy shadows.
- Spacing follows a 4 px grid. Screens stay uncluttered, with one task per screen.

## 6. States

| State | Treatment |
|---|---|
| First run | Choose a name and a daily goal → one sentence explaining how mastery works → straight into F1.L01 |
| Empty review | "Nothing is due. Here's your next lesson." with a single button |
| Loading | A skeleton of the step canvas; never a blank screen (Principle 7 also requires this) |
| Error (storage) | A banner that says what failed and that the answer was **not** saved, with Retry and Export |
| Error (sync) | A quiet status line in Settings; studying is never blocked |
| Locked lesson | The lock icon, plus the name of the missing prerequisite and a link to it |
| Awaiting teacher | The draft badge with "Waiting for your teacher's approval" |
| Unsaved input | Typed input stops any update reload and asks before closing the lesson |
| Success | A calm check mark. A mastered lesson gets a gold stroke on its row, not fireworks |

## 7. Motion and accessibility

- Transitions are 150–200 ms, slide and fade only. All motion is turned off under `prefers-reduced-motion`.
- Audio never autoplays, except a model clip on the steps where the learner has started playback.
- Focus rings are always visible. Screen-reader labels give the English meaning and "Arabic word", not raw Arabic letters.
- Dynamic type is respected up to 200% without clipping harakat.
