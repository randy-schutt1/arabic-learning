# Risk Register — Arabic Learning

| # | Risk | Impact | Likelihood | Mitigation | Owner | Status |
|---|---|---|---|---|---|---|
| R1 | **Wrong Arabic reaches a learner**: a diacritic, gloss or āyah is in error | High | Medium | Teacher approval gate (FR-061); build checks for tashkil, grammar lint and Tanzil match; the learner bundle carries only approved content | Owner + teacher | Open |
| R2 | **Content production is the bottleneck**: 31 lessons need writing, audio and review | High | High | Build the engine against 3 pilot lessons first; batch reviews by unit; pipeline scripts do the mechanical work | Owner | Open |
| R3 | Generated voices mispronounce vowelled MSA | Medium | High | Teacher listens during review; clips labelled; per-clip "returned" flag; recordings replace TTS over time | Teacher | Open |
| R4 | Progress lost (IndexedDB eviction, bad import) | High | Low | Sync; export/import validated and applied whole or not at all; append-only events; `storage.persist()` | Owner | Open |
| R5 | An update arrives mid-lesson, or the app shows a stale build | Medium | Medium | keep-current holds off during sessions; WebKit update test locally and live (NFR-008) | Owner | Open |
| R6 | A shared Supabase migration damages another app | High | Low | Isolated schema; only ever append to the exposed-schemas list; owner's yes for every migration; no `db push` | Owner | Open |
| R7 | Over-building (child mode, Tajweed, dashboards) before v0.1 is used | Medium | Medium | Strict MVP list in requirements § 2; backlog holds everything else | Owner | Open |
| R8 | Arabic rendering bugs: clipped harakat, wrong joining, RTL inside LTR | Medium | Medium | Self-hosted fonts; line-height rule; Playwright layout tests at phone size in WebKit | Owner | Open |
| R9 | Textbook material leaks into the repo or the build | Medium | Low | PDFs gitignored; bundle scan; source-notes kept out of the app | Owner | Open |
| R10 | The speaking feature gives false confidence | Low | Medium | Never labelled "grading"; self-rating only; human review in V2 | Owner | Open |
| R11 | The teacher finds the review UI awkward | Medium | Medium | Pilot with the teacher on 3 lessons before the full batch; printable packet as a fallback | Owner + teacher | Open |
