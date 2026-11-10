# 06 — Vocabulary and Grammar Progression Maps

**Status:** shape approved 2026-11-10 · content pending teacher review

The **grammar levels** below match `GrammarPoint.level` in the schema:

| Level | Meaning |
|---|---|
| notice | Used only inside memorised phrases (chunks) |
| use | Produced by the learner |
| explain | The learner can name the rule and analyse it, at Qur'an-bridge depth |

---

## 1. Vocabulary progression

### 1.1 Load per unit

| Unit | New productive words | Cumulative | Recognition-only words | Main sets | Recycled from |
|---|---|---|---|---|---|
| F4 | 25 | 25 | 10 | formulas, digits | — |
| 1 | 45 | 70 | 5 | greetings, pronouns, 8 countries and their nisbas, 4 professions (m/f), 1–5 | F4 |
| 2 | 40 | 110 | 5 | objects, people, animals, ة-nouns, 6–10 | 1 |
| 3 | 40 | 150 | 5 | family (12), adjectives (7), photo | 1, 2 |
| 4 | 45 | 195 | 5 | rooms, furniture, town places, prepositions | 2, 3 |
| 5 | 35 | 230 | 5 | personal items, اِسْم / رَقْم / عُنْوَان | 2–4 |
| 6 | 40 | 270 | 5 | adjective opposites, ـَان adjectives | 3–5 |
| 7 | 45 | 315 | 5 | routine verbs, times of day, transport, days, ordinals (f.) | 1–6 |
| 8 | 45 | 360 | 5 | foods, drinks, meals, restaurant, preference verbs | 6, 7 |
| 9 | 40 | 400 | 5 | prayers, mosque, travel, state participles | 4, 7 |
| 10 | 40 | 440 | 5 | subjects, study places, school verbs | 7–9 |
| 11 | 40 | 480 | 5 | professions (12), workplaces, clock fractions | 1, 3, 7, 10 |
| 12 | 40 | 520 | — | plurals of known nouns, people nouns, diptote plurals and names | all |

**Totals:** about 520 items including the F4 formulas (about 495 Core words), plus about 60 recognition-only items.

**Benchmarks:**

| Source | Size | Where counted |
|---|---|---|
| ABY1.1 by-unit list | about 344 words for Units 1–8 | ABY pp.235–236, by count |
| MAR1 | about 250 distinct items | MAR notes § 3c [INF] |
| Overlap between the two books | about 100 shared words | [INF] |

The unified total is about the union of the two books plus the gap-fill sets. Those are Unit 12 plurals, more countries, the restaurant language that ABY1.1 lacks (ABY U5 notes), and the clock fractions.

### 1.2 Introduction and retention rules

1. **Lesson cap:** at most 8 new productive words per lesson, or 6 in child mode. Extra words in a lesson are recognition-only, and appear with a tap-to-gloss.
2. **Spaced repetition:** every productive word gets an FSRS card in four facets (recognize, recall, listen, spell). The spoken facet (produce_spoken) is added once the word reaches state 3 (see 05 § 4.1).
3. **Recycling rule:** each word must reappear in at least 2 later lessons of other units. The build's coverage checker reads each lesson's `recycles` list and flags any word that fails this.
4. **Gender pairs together:** m/f profession and nisba pairs are taught as one item with two forms. Feminine ordinals are taught alongside clock time, not as an isolated list. This avoids two ABY1.1 patterns: lists dropped after one unit (ABY p.63, p.89) and ordinals used before they are taught (ABY U3 floors, before p.89).
5. **Plurals:**
   - Broken plurals are stored on the `VocabItem` from the start (`plural`, `pluralType: "broken"`).
   - Learners see them at recognition level wherever they occur.
   - They become productive only in Unit 12, or in Level 2.

### 1.3 Qur'an Bridge vocabulary

**Candidate tagging (to verify).** Level 1 words are tagged `register: "msa_and_quranic"`, with a `quran.rootFrequencyBand`, when the word or its root is common in the Qur'an. The bands must come from a recognised corpus count, such as the Quranic Arabic Corpus morphology data, before approval. **The bands are not estimated by hand.**

**Expected high-value candidates already in Level 1** (all [INF]: frequency to be verified):
- **Function words:** مِنْ، فِي، عَلَى، إِلَى، لَا، مَا، مَنْ، هُوَ، هِيَ، هُمْ، هٰذَا، ذٰلِكَ، الَّذِي، الَّذِينَ
- **Nouns:** اللّٰه، رَبّ، يَوْم، كِتَاب، نَاس، بَيْت، أَب، اِبْن، أُمّ، أَخ، اِسْم، عِلْم، صَلَاة، أَرْض، سَمَاء، قَلْب، لَيْل
- **Roots via verbs:** ك ت ب، ق ر أ، ع ل م، ذ ه ب، ج ل س، أ ك ل، ش ر ب، د خ ل، خ ر ج

**Target:**
- **About 120 tagged lemmas** by the end of Level 1. **[INF]**: candidates only, until the corpus check is done.
- The progress screen's **Qur'an Bridge meter** (05 § 8) counts these lemmas once they reach state 4.

---

## 2. Grammar progression

### 2.1 Sequence by unit and level

| # | Grammar point (id) | F | U1 | U2 | U3 | U4 | U5 | U6 | U7 | U8 | U9 | U10 | U11 | U12 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | `g.script.harakat` reading vowelled text | explain | | | | | | | | | | | | |
| 2 | `g.al.sunmoon` ال reading, waṣl, pausal form | use | | | explain | | | | | | | | | |
| 3 | `g.nominal.sentence` verbless sentence | | use | | | | | | | | explain | | | |
| 4 | `g.pron.indep.sg` singular pronouns | | use | | | | | | | | | | | |
| 5 | `g.gender.taa` ة feminine | | use | explain | | | | | | | | | | |
| 6 | `g.nisba` | | use | | | | | | | | | | | |
| 7 | `g.q.yesno` هَلْ, أَ, نَعَمْ / لَا | | use | use | | | | | | | | | | |
| 8 | `g.tanwin.indef` | | use | | explain | | | | | | | | | |
| 9 | `g.dem.near.far` هٰذَا هٰذِهِ ذٰلِكَ تِلْكَ | | notice | explain | | | | | | | | | | |
| 10 | `g.q.ma.man` | | notice | explain | | | | | | | | | | |
| 11 | `g.wa.conj` | | | use | | | | | | | | | | |
| 12 | `g.al.definite` | | notice | notice | explain | | | | | | | | | |
| 13 | `g.adj.predicate` | | | | explain | | | | | | | | | |
| 14 | `g.pron.attached.sg` | | notice | | explain | | | | | | | | | |
| 15 | `g.prep.genitive` | | notice | | notice | explain | | | | | | | | |
| 16 | `g.case.nom.gen` (named) | | | | | explain | | | | | | | | |
| 17 | `g.zarf.place` تَحْتَ أَمَامَ… | | | | | use | | | | | | | | |
| 18 | `g.presentative` هٰذَا هُوَ… | | | | | use | | | | | | | | |
| 19 | `g.idafa` | | notice | | notice | notice | explain | | | | | | | |
| 20 | `g.li.possession` لِـ / لِمَنْ | | | | | | use | | | | | | explain | |
| 21 | `g.inda.ladayna` | | | | | notice | use | | | | | | | |
| 22 | `g.five.nouns.basic` أَبُو / أَخُو | | | | | | use | | | | | | | |
| 23 | `g.vocative` يَا | | | notice | | | use | | | | | | | |
| 24 | `g.naat.agreement` | | | | | | | explain | | | | | | |
| 25 | `g.dem.plus.al` هٰذَا البَيْتُ | | | | | | | explain | | | | | | |
| 26 | `g.adj.aan` ـَان | | | | | | | use | | | | | | |
| 27 | `g.rel.alladhi` الَّذِي / الَّتِي | | | | | | | use | | | | | | |
| 28 | `g.kam.tamyiz` | | | | | | | use | | | | | | |
| 29 | `g.num.3to10` (gender polarity; DUR1 L19–20) | | | | | | | notice | | notice | | | explain | |
| 30 | `g.verb.chunks` أَسْكُنُ، أُرِيدُ… | | notice | notice | notice | notice | notice | notice | | | | | | |
| 31 | `g.present.sg` paradigm | | | | | | | | explain | | | | | |
| 32 | `g.q.verbal` مَاذَا مَتَى أَيْنَ كَيْفَ + verb | | | | | | | | use | | | | | |
| 33 | `g.neg.la.present` | | use (لَا as "no") | | | | | | explain | | | | | |
| 34 | `g.time.hours` | | | | | | | | use | | | | use (fractions) | |
| 35 | `g.bi.transport` | | | | | | | | use | | | | | |
| 36 | `g.case.acc` (named) | | | | | | | | | explain | | | | |
| 37 | `g.future.sa` | | | | | | | | notice | use | | | | |
| 38 | `g.prohibition` m / f | | | | | | | | | use | | | | |
| 39 | `g.imperative` m / f, waṣl vowel | | | | | | | | | | explain | | | |
| 40 | `g.limadha.li` purpose | | | | | | | | | | use | | | |
| 41 | `g.mubtada.khabar` (terms) | | | | | | | | | | explain | | | |
| 42 | `g.participle.predicate` | | | | | | | | | | use | | | |
| 43 | `g.past.sg` paradigm (chunks ذَهَبَ/خَرَجَ from U4; DUR1 L4) | | | | | notice | | | | | | explain | | |
| 44 | `g.neg.ma.past` | | | | | | | | | | | use | | |
| 45 | `g.kana.notice` سَأَكُونُ | | | | | | | | | | | notice | | |
| 46 | `g.aw.ayy` أَوْ / أَيّ | | | | | | | | | | | use | | |
| 47 | `g.qarib.baid` | | | | | | | | | | | use | | |
| 48 | `g.khabar.muqaddam` لِي + noun | | | | | | notice | | | | | | use | |
| 49 | `g.root.pattern` | | | | | | | | | | | | explain | |
| 50 | `g.pron.plural` (independent and attached) | | | | | | | | | | | | | explain |
| 51 | `g.plural.sound` | | | | | | | | | | | | | use |
| 52 | `g.dem.plural` هٰؤُلَاءِ / أُولٰئِكَ | | | | | | | | | | | | | use |
| 52a | `g.plural.nonhuman` feminine singular agreement (DUR1 L16–17) | | | | | | | | | | | | | explain |
| 53 | `g.present.pl` | | | | | | | | | | | | | use |
| 54 | `g.rel.alladhina` | | | | | | | | | | | | | use |
| 55 | `g.past.pl.recog` | | | | | | | | | | | | | notice |
| 56 | `g.diptote` المَمْنُوعُ مِنَ الصَّرْفِ, common classes (DUR1 L22–23; MAR1 L8 for ‑ā words) | | notice (names) | | | | notice | | | | | | | use |

### 2.2 Prerequisite graph (`dependsOn`)

```
script.harakat ─┬─ al.sunmoon ── al.definite ─┬─ adj.predicate ── naat.agreement ─┬─ dem.plus.al
                │                              ├─ prep.genitive ── case.nom.gen ───┼─ idafa ── five.nouns.basic
                │                              │                                   └─ case.acc (U8)
                ├─ tanwin.indef ───────────────┘
                └─ nominal.sentence ── pron.indep.sg ── pron.attached.sg ─┬─ idafa
                                                                          ├─ li.possession ── khabar.muqaddam
                                                                          └─ pron.plural (U12)
gender.taa ── dem.near.far ── dem.plus.al ── dem.plural ── plural.nonhuman (also needs naat.agreement, plural.sound)
           └─ naat.agreement ── rel.alladhi ── rel.alladhina
verb.chunks ── present.sg ─┬─ neg.la.present
                           ├─ future.sa ── kana.notice
                           ├─ prohibition ── imperative
                           ├─ past.sg ── neg.ma.past ── past.pl.recog
                           └─ present.pl
q.ma.man ── q.verbal ── kam.tamyiz (needs case.acc chunk) ── num.3to10 (U11)
case.nom.gen + idafa ── diptote (U12)
```

**Checks:**
- Every edge points forward in the unit order, so the graph has no cycles.
- The build re-checks this automatically (07 § 5, rule 4).

### 2.3 Deliberate deferrals to Level 2

| Point | Reason |
|---|---|
| Numbers 11–99 and their agreement | 3–10 with gender polarity moved into Unit 11 (D11, from DUR1 L19–20); the rest is beyond A1 |
| كَانَ and its sisters (full treatment) | Needs the accusative case and the past paradigm to be mastered first |
| Weak-verb system (hollow, defective, assimilated) | Level 1 teaches the needed forms as words, flagged "learn as is" |
| Broken-plural patterns (أَفْعَال، فُعُول…) | Level 1 teaches them as vocabulary only |
| Dual | Low frequency in everyday speech; DUR1 teaches its nominative in L18 (proposal P4, not adopted). In the Qur'an it is common enough to deserve a Level 2 Qur'an Bridge |
| Full diptote classification | Level 1 covers the common classes in U12 (D11); the rest comes in Level 2 |
| Remaining "five nouns" (حَمٌ، فُو، ذُو) | Rare. ذُو is deferred to Level 2 |
| Colours | The adjective pattern أَفْعَلُ / فَعْلَاءُ is irregular |
| Verb forms II–X as a system | Unit 11 gives root awareness only |
