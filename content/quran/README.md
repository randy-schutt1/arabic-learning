# Qur'an text

`quran-uthmani.txt` is the **Tanzil Project** Uthmani text, version 1.1 (https://tanzil.net), licensed CC BY 3.0. It has 6,236 ayahs in 114 surahs, one per line as `surah|ayah|text`, and Tanzil's copyright block is at the end.

- **Never edit it.** Tanzil's terms allow verbatim copies only. `sources.json` records its SHA-256, and the content validator refuses to run if the file differs.
- Lesson content never types Qur'anic text. A `quran_spot` step names an ayah and a word range (`ref`, `words`), and the build takes the text from this file. If a step also carries `text`, the validator requires it to match the file character for character.
- Anything that shows this text credits Tanzil Project with a link to tanzil.net (requirement NFR-010).
- Word numbering follows the file's own words, split on spaces with pause-mark tokens skipped. In the first ayah of every surah except 1 and 9, Tanzil puts the basmala in front, so those ayahs' word numbers include it.
