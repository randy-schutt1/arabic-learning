# Data Model — Arabic Learning v0.1

**Status:** draft plan · **Date:** 2026-11-10

The content entities (Lesson, Step, VocabItem, GrammarPoint, Assessment, ArabicText) are defined in [`curriculum/schema/lesson.schema.json`](curriculum/schema/lesson.schema.json) and documented in [curriculum 07](curriculum/07-lesson-schema.md). This file covers **learner data** (IndexedDB, synced) and **review data**.

## 1. IndexedDB (Dexie database `arabic-learning`, schema version 1)

### Profile
| Field | Type | Req | Notes |
|---|---|---|---|
| id | string (uuid) | yes | |
| name | string | yes | Display name |
| createdAt | ISO string | yes | |
| syncKeyHash | string | no | Present only when sync is on. The key itself is held in memory or in the device keychain-equivalent store, never in this table |
| mode | `"adult"` | yes | `"child"` is reserved for the future |

### Settings (one per profile; last-writer-wins doc)
| Field | Type | Notes |
|---|---|---|
| profileId | string | key |
| dailyGoalMinutes | 5 \| 10 \| 15 \| 20 | default 15 |
| translitOverride | `"curriculum"` \| `"always"` \| `"never"` | default `"curriculum"` |
| audioRate | 0.75 \| 1 | |
| deviceVoiceName | string? | |
| draftPreview | boolean | owner only |
| updatedAt | ISO string | for last-writer-wins |

### AnswerEvent and ExposureEvent (append-only; the source of truth)

The engine's types are in `src/domain/types.ts`. Each event has a `kind`: `answer` (graded) or `exposure` (an item was presented, which makes it Introduced). Each also has a `runId` for one lesson sitting, review session, remediation pack or assessment attempt. The exit check and assessment scoring read the first answer per step within a run.
| Field | Type | Req | Notes |
|---|---|---|---|
| id | string (uuid v7) | yes | Sortable by time; the merge key for sync |
| profileId | string | yes | |
| at | ISO string | yes | Device time at grading |
| contentVersion | string | yes | Build id of the content, so a changed item can be told apart from the old one |
| context | `"lesson"` \| `"review"` \| `"remediation"` \| `"assessment"` \| `"preview"` | yes | `preview` events are **excluded** from mastery |
| lessonId / assessmentId | string? | | |
| stepId | string | yes | |
| targets | string[] | yes | Bank ids credited |
| facet | Facet | yes | |
| response | JSON | yes | What the learner gave (tile order, choice id, typed text, self-rating) |
| correct | boolean | yes | |
| errorTag | string? | | |
| hinted | boolean | yes | A hint used makes the FSRS grade Hard at best |
| retried | boolean | no | A second try within the step: Hard at best |
| selfRating | again \| hard \| good \| easy | no | Self-graded steps (flashcard, speaking, tracing) |
| kind | `answer` \| `exposure` | yes | Exposure events carry `targets`, and since 2026-11-12 the `stepId` of the teaching step shown (older ones have none) |
| runId | string | yes | Groups one sitting; a remediation pack's run id is the pack id |
| latencyMs | number | yes | |

**As built (M4, `src/storage/db.ts`).** Tables: `profiles`, `settings`, `events`, `sessions`, `attempts`, `packs`, `syncQueue`.

**Projections are not stored** (decision log, M4). Item memory (FSRS cards per item and facet, attempts, first exposure), mastery levels, and lesson and unit states are computed from `events` by `src/domain`:
- loaded once per profile, by replaying the profile's events;
- then kept in step by folding in each new event after its transaction commits.

A test checks that this live projection equals a full rebuild after hundreds of answers, and equals what a reopened app computes. Replaying 20,000 events is well within the test's 3-second limit.

### Session (one sitting; its id is the events' `runId`)
`id`, `profileId`, `kind` (lesson, review, remediation, assessment, preview), `lessonId?`, `assessmentId?`, `packId?`, `part?` (`recheck`: a lesson run of the exit check alone), `warmup?` (step ids from earlier lessons this run brought in), `status` (open, done, abandoned), `stepIndex` (the furthest step reached in content order), `startedAt`, `updatedAt`, `endedAt?`.

A lesson is resumed by **replaying its run's events** through the queue rules (`replayQueue`, `src/features/lesson/queue.ts`), so retries and the recap survive a reload. `stepIndex` is used only for runs saved before exposures carried their step id.

### AssessmentAttempt
`id`, `profileId`, `assessmentId`, `seed`, `items[]` (stepId, skill, area), `startedAt`, `finishedAt?`, `overall?`, `bySkill?`, `byArea?`, `passed?`.

### RemediationPack
`id`, `profileId`, `tag`, `createdAt`, `explainStepId?`, `itemStepIds[]`, `exitStepId`, `clearedAt?`.

### SyncQueue (used from M8)
`eventId`, `profileId`, `attempts`, `lastError?`.

### Backup file (`src/services/backup.ts`)
`{format: "arabic-learning-backup", version: 1, exportedAt, app, profile, settings, events, sessions, attempts, packs}`, validated in full with zod before anything is written.

Import adds only:
- events, sessions, attempts and packs are merged by id;
- settings go to whichever copy was changed last;
- nothing is deleted.

The whole import runs in one transaction. A bad file, or an id already used by another profile on the device, changes nothing.

### Local storage keys (localStorage)
Only non-critical conveniences go here: `al.activeProfileId`, `al.lastBuildId`. Nothing in localStorage is needed to rebuild progress.

## 2. Supabase schema `arabic_learning` (apply only on the owner's yes)

| Table | Columns | Access |
|---|---|---|
| `profiles` | `key_hash` (pk), `name`, `created_at` | RPC with the key only |
| `answer_events` | the AnswerEvent columns + `key_hash`, unique `id` | insert or select through RPC, scoped by `key_hash`; **no update or delete** |
| `settings_docs` | `key_hash`, `doc` jsonb, `updated_at` | upsert through RPC, last-writer-wins |
| `content_reviews` | `seq`, `id` (made by the app), `item_id`, `item_kind` (lesson, step, vocab, grammar, sound), `item_hash` (the item as the teacher saw it), `content_version`, `decision` (approve, approve_edit, return), `edit` jsonb, `note`, `bulk`, `reviewer` (from the code), `decided_at` (the database's time) | insert through `submit_reviews` with the teacher code; append-only; read by `reviews-pull` with the owner's CLI login. No `pulled_at`: the pull writes nothing back, and a decision's id is recorded in the content (`review.decisionId`) instead |
| `teacher_codes` | `code_hash`, `reviewer_name`, `active` | managed by hand through SQL |

The schema is added to the API's exposed-schemas list by **appending only**. That list is shared with the owner's other apps (a QCM lesson).

## 3. Example records

```json
{ "id": "0193a1f2-…", "profileId": "p-1", "at": "2026-11-12T07:41:03Z", "contentVersion": "b7k2q",
  "context": "lesson", "lessonId": "L1.F1.L01", "stepId": "ex.L1.F1.L01.04",
  "targets": ["s.ba"], "facet": "listen", "response": { "choice": "o2" },
  "correct": true, "hinted": false, "latencyMs": 2140 }
```

```json
{ "item_id": "v.bayt", "item_kind": "vocab", "content_version": "b7k2q",
  "decision": "approve_edit", "edit": { "lemma.en": "house; home" },
  "note": "Add 'home' for 3:… usage", "reviewer": "Ustadh …", "decided_at": "2026-11-20T18:00:00Z" }
```

## 4. Relationships

- A profile has one Settings document, many AnswerEvents, ItemMemory projections, LessonProgress records, AssessmentAttempts and RemediationPacks.
- AnswerEvent.targets point to bank items (content). stepId, lessonId and assessmentId point to content.
- A ContentReview points to a content item at a given `content_version`.
