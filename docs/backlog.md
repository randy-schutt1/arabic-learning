# Backlog — Arabic Learning

## Must have (v0.1)
The full list is in [requirements § 2.1](requirements.md#21-mvp-v01-build-now). In summary: Foundations + Unit 1 content approved by the teacher; the engine (FSRS, mastery, gating, remediation, assessments); profiles, sync and backup; audio and speaking; the teacher review queue; the content pipeline; always-current deploys; Forge wiring.

## Should have (V2)
- Linked-item partial credit in review (curriculum 05 § 4.1), deferred in M3; needs a design that doesn't distort FSRS
- Validator rule: each item a lesson introduces appears in ≥ 3 graded steps of that lesson (needed for Familiar in one sitting; see the decision log)
- Core Units 2–6 and the midterm, added through the same pipeline, one unit at a time
- Recorded audio replacing TTS, item by item
- Audio speed (0.75× / 1×) in Settings (FR-170): `playText` already takes a rate; it needs the Settings screen (M10)
- Browser ASR shown as "heard: …" on speaking steps (FR-053), deferred in M6: optional, never grading
- Two generated voices for dialogues (a man's and a woman's line), independent of the learner's chosen voice
- A teacher "verified" mark on generated clips, set from the M7 Review screen
- Stroke-similarity scoring for `trace_letter` (needs teacher-approved stroke data)
- A speaking review queue (recordings in a private bucket, reviewed by a person, needed for level exams)
- Placement test
- Progress: skill radar and the Qur'an Bridge meter, once enough tagged lemmas exist
- `image_choose` and `error_spot` step types (needed from Unit 2)

## Could have (Future)
- Units 7–12, the final exam, and Level 2
- The optional Tajweed track T1–T10 (gated by the teacher)
- Child mode
- A family or teacher dashboard covering several profiles
- Printable handwriting worksheets (open decision)
- A content-authoring helper that drafts lesson JSON from the curriculum tables for human editing

## Won't do now
- Offline mode (Principle 7), accounts with email, social features, leaderboards, AI grading, runtime AI content, dialects, notifications beyond an optional daily reminder

## Future backend ideas
- A private storage bucket for recordings (V2 speaking review)
- Server-side counts per content item (which items cause the most errors) to guide revisions. This would be aggregated with no learner identity, and only with the owner's yes.

## Known improvements
- Compute the Qur'an frequency bands from a corpus ([curriculum 06 § 1.3](curriculum/06-progression-maps.md#13-quran-bridge-vocabulary))
- A style guide for spelling conventions ([curriculum 08 § 2](curriculum/08-qa-report.md#2-manual-review-of-arabic-english-and-diacritics)) before content production starts
