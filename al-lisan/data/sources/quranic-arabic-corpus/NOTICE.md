# Quranic Arabic Corpus — Morphology v0.4 (Arabic-script fork)

- **File:** `quran-morphology.txt`
- **Upstream:** Quranic Arabic Corpus, Morphology v0.4 — Kais Dukes, University of Leeds — https://corpus.quran.com
- **Arabic-script fork used here:** https://github.com/mustafa0x/quran-morphology (Buckwalter converted to Arabic script, with documented root/lemma corrections — see that repository's `apply-changes.py`).
- **Retrieved:** 2026-12-21 from `raw.githubusercontent.com/mustafa0x/quran-morphology/master/quran-morphology.txt`
- **License:** GNU General Public License (as stated by the Quranic Arabic Corpus). The upstream terms require
  attribution to the Quranic Arabic Corpus and that the data is not modified in a way that misrepresents it.
  Redistributing this file means this data component is distributed under the GPL.
- **Verification status in this app:** `corpus-verified` — the corpus is a peer-reviewed, crowd-checked research
  resource, but it is known to contain occasional tagging errors. The UI labels all of its data with its source.

## Format

`surah:ayah:word:segment<TAB>arabic form<TAB>coarse tag (N/V/P)<TAB>features separated by |`

The Quranic word text shown in the reader is reconstructed by concatenating each word's segments. That text
originates from the Tanzil Uthmani text on which the corpus was built. See `/sources` in the app for the
plan to cross-check it against the official Tanzil distribution.
