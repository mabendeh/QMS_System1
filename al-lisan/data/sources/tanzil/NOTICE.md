# Tanzil Quran Text (Uthmani, Version 1.1)

- File: `quran-uthmani.txt`. A **verbatim, unmodified** copy, including its copyright block.
- Source: https://tanzil.net/download/ (options: Uthmani, with pause marks, sajdah signs and tatweel; format `sura|aya|text`)
- Retrieved: 2026-12-21
- Copyright © 2007-2026 Tanzil Project. License: Creative Commons Attribution 3.0.
- Terms: verbatim copies only, no changes; the source must be clearly indicated, with a link to https://tanzil.net
  so that users can keep track of changes; the copyright notice is kept in this file.

How it is used: `scripts/build-data.ts` reads each verse's text **unchanged** and uses it wherever a whole verse is
displayed. The Quranic Arabic Corpus segmentation is used only for word-by-word analysis. The build fails if the
verse numbering of the two sources differs. The site footer and the `/sources` page credit Tanzil with a link.
Check for updates at https://tanzil.net/updates/.
