# 09 — Third Source: *Durūs al-Lughah al-ʿArabiyyah*, Book 1 (the adult Madinah book)

**Status:** analysis done 2026-11-10. **The owner approved P1, P2, P3 and P5 the same day, and they are applied** (decision D11 in [03](03-level1-syllabus.md#1-design-decisions-and-the-evidence-for-them)). P4 (the dual) and P6 (a Unit 13) were not adopted.

**Source:** `دروس-اللغة-العربية-Madinah-Book-1.pdf` (gitignored).
- *Durūs al-Lughah al-ʿArabiyyah li-Ghayr al-Nāṭiqīn bihā*, Book 1, by Dr. V. ʿAbdur-Raḥīm, Islamic University of Madinah, 1418 AH. This copy is the Fatwa-Online scan with a UK Islamic Academy "Arabic Course for English-Speaking Students" cover.
- 128 PDF pages. **PDF page = printed page + 1.**
- Code used below: **DUR1**.

**Method:** every page was read as an image. Cited notes are in `source-notes/DUR1_*.md`. Example sentences in the notes are original; dialogues and exercises are summarised, not copied.

---

## 1. What it is, and how it relates to the children's reader (MAR1)

- It is the **adult, Arabic-only** first volume of the Madinah course: 23 lessons (contents page, printed pp.125–126). It has no English, no transliteration, no audio, no alphabet section and no stated rules. Meaning is carried by line drawings, and rules are shown only through examples. Exercise sentences are printed **without vowels from Lesson 1**, so full literacy is assumed (notes A).
- The inference in [01 § 1](01-textbook-comparison.md#1-identity-of-the-two-sources), that MAR1 repackages DUR1 Lessons 1–10, is **now verified**:
  - The order of topics matches lesson for lesson.
  - DUR1's versions usually teach more: L3 adds about 24 adjectives and adjective sentences; L4 adds the first past-tense verbs (ذَهَبَ, خَرَجَ); L6 adds feminine nouns without ة; L8 adds the لِـ + ال → لِلْـ spelling.
  - MAR1 adds what DUR1 lacks: English explanations, illustrations, and grammar terms explained in English.
- So **DUR1 Lessons 11–23 are new to us.** Neither of the original two books covers them, and they are exactly where our Level 1 had to fill gaps on its own.

## 2. Lesson map

| L | Printed / PDF | Teaches (in order) | MAR1? | Our curriculum |
|---|---|---|---|---|
| 1 | 5–11 / 6–12 | هٰذَا; مَا / مَنْ; أَ-questions; نَعَمْ / لَا | L1 | U1–U2 |
| 2 | 12–13 / 13–14 | ذٰلِكَ; near and far contrasted | L2 | U2 |
| 3 | 14–20 / 15–21 | ال; adjective predicates; sun and moon letters (table) | L3 | F2.L7, U3 |
| 4 | 21–26 / 22–27 | حروف الجر + genitive; أَيْنَ / مِنْ أَيْنَ; هُوَ هِيَ أَنَا أَنْتَ; first past verbs ذَهَبَ / خَرَجَ | L4 | U4 (past at U10) |
| 5 | 27–32 / 28–33 | iḍāfa (مضاف / مضاف إليه named); يَا; hamzat al-waṣl in ابن / اسم | L5 | U5, F2.L7 |
| 6 | 33–38 / 34–39 | هٰذِهِ; ة and agreement; feminine nouns without ة; لِـ / لِمَنْ | L6 | U2, U5 |
| 7 | 39–41 / 40–42 | تِلْكَ; demonstrative table | L7 | U2 |
| 8 | 42–46 / 43–47 | هٰذَا الرَّجُلُ…; لِلْـ; أَمَامَ / خَلْفَ; indeclinable ‑ā words | L8 | U4, U6 |
| 9 | 47–53 / 48–54 | adjective agreement (indefinite, definite, genitive); ‑ān adjectives; الَّذِي | L9 | U6 |
| 10 | 54–60 / 55–61 | possessive endings (singular); عِنْدَ / لِـ / مَعَ; أَبُوكَ / أَخُوكَ | L10 | U3, U5 |
| 11 | 61–62 / 62–63 | first reading text; فِيهِ / فِيهَا; أُحِبُّ (as a set phrase) | — | (chunks) |
| 12 | 63–67 / 64–68 | أَنْتِ / ‑كِ; الَّتِي; past tense "she" ‑َتْ | — | U1, U6, U10 |
| **13** | 68–81 / 69–82 | **Plurals:** هٰؤُلَاءِ / أُولٰئِكَ; هُمْ / هُنَّ with ‑هُمْ / ‑هُنَّ; about 40 singular–plural pairs (broken, ‑ُونَ, ‑َاتٌ); plural adjective agreement; ذَهَبُوا / ذَهَبْنَ | — | U12 |
| **14** | 82–86 / 83–87 | أَنْتُمْ / ‑كُمْ / ذَهَبْتُمْ; نَحْنُ / ‑نَا / ذَهَبْنَا; أَيُّ + genitive | — | U12, U10 |
| **15** | 87–91 / 88–92 | أَنْتُنَّ / ‑كُنَّ / ذَهَبْتُنَّ; مَتَى with قَبْلَ / بَعْدَ; pronoun table; past-tense tables (all ten non-dual persons across two tables) | — | U12, U7, U10 |
| **16** | 92–95 / 93–96 | Plural demonstratives by near/far × **human/non-human**; **non-human plurals take feminine singular** (هٰذِهِ بُيُوتٌ) | — | **missing** |
| **17** | 96–99 / 97–100 | Non-human plural subject + feminine singular predicate | — | **missing** |
| **18** | 100–104 / 101–105 | كَمْ + accusative; **the dual** (nominative ‑انِ / ‑تَانِ), هٰذَانِ / هَاتَانِ, هُمَا | — | U6 (كم); dual deferred to L2 |
| **19** | 105–108 / 106–109 | Numbers 3–10 with masculine nouns (the number takes ة) + genitive plural; prices | — | U6/U8 chunks; rule deferred to L2 |
| **20** | 109–113 / 110–114 | Numbers 3–10 with feminine nouns; **gender polarity** stated through examples | — | rule deferred to L2 |
| 21 | 114–116 / 115–117 | First prose passage (my school); review; ذَاكَ, لٰكِنْ, أَمْ | — | — |
| **22** | 117–119 / 118–120 | **Diptotes (المَمْنُوعُ مِنَ الصَّرْفِ)** in six classes, nominative | partly (MAR1 L8, ‑ā words) | **missing** |
| **23** | 120–123 / 121–124 | Diptotes in the genitive (a single fatḥa); with numbers | — | **missing** |

**Not in DUR1 Book 1 at all** (notes B, C):
- the present tense, apart from the set phrase أُحِبُّ
- the imperative and the future
- the ‑ِينَ (oblique) form of sound plurals and of the dual
- numbers above 10
- the remaining "five nouns"

ABY1.1 covers the present, the imperative and the future, so the three books complement each other.

## 3. What this confirms in our design

| Design decision ([03 § 1](03-level1-syllabus.md#1-design-decisions-and-the-evidence-for-them)) | DUR1 evidence |
|---|---|
| D2: the noun-phrase grammar spine from the Madinah course | Confirmed. DUR1 L1–10 is the same spine in the same order |
| D1: Foundations first | Strengthened. DUR1 prints unvowelled exercise sentences from L1, which assumes full literacy |
| D6: Unit 12 for the plural persons | Confirmed as essential. The plural persons take DUR1 L13–15, its longest lessons (L13 is 14 pages), so this is a major block, not an extra |
| D9: grammar terms in Arabic at "explain" level | DUR1 names مضاف / مضاف إليه, حروف الجر, المفرد / الجمع, العاقل / غير العاقل, المبتدأ, اسم إشارة, and الممنوع من الصرف |
| "Explanations in English" (our addition) | DUR1 explains nothing in words. MAR1's English notes, and ours, fill a real gap |

## 4. Where it differs from our curriculum

1. **Past before present.**
   - DUR1 uses past-tense verbs from L4 and finishes the non-dual past paradigm by L15. It never teaches the present.
   - Our curriculum, following ABY1.1's communicative order, teaches the present at U7 and the past at U10.
   - The past is the main narrative tense of the Qur'an, so DUR1's order favours reading. Ours favours daily speaking. **Recommendation:** keep our order, but let past chunks appear early (P5).
2. **Non-human plural agreement (DUR1 L16–17)** is missing from our Level 1. This is a high-frequency rule in both MSA and the Qur'an: "these are houses" is هٰذِهِ بُيُوتٌ, and "the houses are big" is الْبُيُوتُ كَبِيرَةٌ. Without it, Unit 12's plurals would teach learners to make wrong sentences.
3. **The dual (L18)** is in DUR1 Book 1, in the nominative only. We deferred it to Level 2.
4. **Numbers 3–10 with gender polarity (L19–20).**
   - DUR1 teaches this, and ABY1.1 drills it (U3, U8; [01](01-textbook-comparison.md)).
   - We treat it as fixed phrases with the rule in Level 2.
   - Two of our three sources put it in the first book.
5. **Diptotes (L22–23)** are absent from our Level 1. They govern how very common Qur'anic and Islamic names and plurals take their endings: إِبْرَاهِيمُ, مَسَاجِدُ, the genitive مِنْ زَيْنَبَ. A learner who reads with harakat needs to know why these words have no tanwīn.

## 5. Proposed changes to the approved Level 1 (P1, P2, P3, P5 applied 2026-11-10)

| # | Change | Where | Effect | Recommendation |
|---|---|---|---|---|
| P1 | Teach **non-human plural → feminine singular agreement**, including plural demonstratives split by human/non-human | Unit 12, one new lesson after broken plurals | +1 lesson | **Adopt.** Without it, Unit 12 teaches wrong sentences |
| P2 | Add **diptotes** at "use" level: no tanwīn on the six classes, and a single fatḥa in the genitive. Qur'an Bridge with names such as إِبْرَاهِيم | Unit 12, or a new short unit (see P6) | +1–2 lessons; add a grammar-lint rule so content can't put tanwīn on a known diptote | **Adopt** |
| P3 | Move **numbers 3–10 with gender polarity** from Level 2 into Level 1, as an explicit rule (keeping U6/U8 as chunks) | Unit 11 (Work: counting hours and children, as ABY1.1 U8 does) | +1 lesson | **Adopt** |
| P4 | Add the **dual** at recognition level (‑انِ / ‑تَانِ, هٰذَانِ / هَاتَانِ, هُمَا) | Unit 12 | +1 lesson | Optional: adopt for Qur'an reading, or keep in Level 2 |
| P5 | Use **ذَهَبَ / خَرَجَ / ذَهَبَتْ as past-tense chunks** from Unit 4 (where did he go?), as DUR1 does, before the full past paradigm in U10 | Unit 4 onwards | No new lessons | **Adopt.** Cheap, and it helps Qur'an reading |
| P6 | If P1–P4 are all adopted, **split Unit 12** into U12 "We and they" (pronouns, suffixes, sound and broken plurals, non-human agreement) and **U13 "Counting and endings"** (dual, diptotes) | Syllabus | Level 1 grows to 13 units, about 93–94 core lessons | Recommended if P2 and P4 are adopted |

**If adopted, these documents change together:**
- [03](03-level1-syllabus.md): unit specs
- [04](04-lesson-objectives.md): lesson rows
- [06](06-progression-maps.md): grammar table rows and the deferrals list
- [02](02-coverage-matrix.md): rows for the dual, diptotes, numbers and non-human agreement
- the content schema's `SourceRef.book`, which gains `"DUR1"`
- `arabic.mjs`, for P2's lint rule

The first build (Foundations + Unit 1) is **not affected** by any of these.

## 6. Use of this source in the app
Same rules as the other books:
- DUR1 is a reference for sequence and coverage only.
- No sentence, exercise, drawing or reading passage is used.
- The PDF stays gitignored and out of the build (the bundle scan checks for PDF data).
- One Qur'anic phrase in DUR1 L6 appears without a citation (notes A). It doesn't affect us, because Qur'anic text in the app comes only from the Tanzil file.
