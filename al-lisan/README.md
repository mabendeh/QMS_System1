# اللسان المبين · AL-LISAN AL-MUBEEN

A bilingual (Arabic RTL / English LTR) platform for studying the language, context and meanings of the Quran,
built on verified sources. Every analytical statement is labelled with its **evidence category**: Quranic text,
Arabic linguistics, grammar, classical tafsir, contemporary interpretation, personal reflection, psychological
application, empirical research, or hypothesis. These categories are never presented as interchangeable.

> **Status: Phase 1 (foundation).** The sections *What works*, *What was tested* and *What is not done yet* below are
> kept accurate. Nothing in the UI pretends to work when it doesn't. A missing integration shows a
> "not configured" notice and is never simulated.

---

## Architecture

| Layer | Choice |
|---|---|
| Web | Next.js 16 (App Router, React 19, TypeScript), Tailwind CSS 4 |
| i18n | `next-intl`. Routes `/ar/...` (default, RTL) and `/en/...` (LTR). The language is remembered in a cookie and in the user profile |
| Data (Quran) | Tanzil Uthmani text v1.1 (verbatim) for whole verses; Quranic Arabic Corpus v0.4 morphology for word-by-word analysis; surah metadata. Compiled to JSON at build time (`data/generated`) and optionally loaded into Postgres (`db:seed-quran`) |
| Database / Auth | Supabase (Postgres, Row-Level Security, Supabase Auth via `@supabase/ssr`) |
| Payments | Stripe Checkout, Billing Portal and signed, idempotent webhooks. Entitlements are decided **on the server** |
| AI | Provider abstraction (`src/lib/ai/provider.ts`) with an Anthropic implementation. Retrieval-augmented, with `[[doc-id]]` citations verified against the retrieved set |

```
src/
  proxy.ts                 locale routing, real 404s, session refresh, signed-out redirects
  i18n/                    routing, navigation, message loading
  app/[locale]/            pages: home, quran, quran/[surah], quran/[surah]/[ayah], root/[root],
                           search, assistant, pricing, dashboard, admin, auth/*, sources
  app/api/                 assistant (streaming), bookmarks, notes, preferences,
                           stripe/{checkout,portal,webhook}, auth/{callback,signout}
  lib/quran/               data access, morphology glossary/parser, Arabic normalization, related verses
  lib/analysis/curated.ts  hand-written, source-attributed analysis (currently 96:1, marked draft)
  lib/sources/registry.ts  every source with licence and verification status (shown at /sources)
  lib/billing/             plans, entitlements (pure, tested), Stripe webhook handler (pure, tested)
  lib/ai/                  provider interface, Anthropic provider, retrieval, prompts
supabase/migrations/       schema + RLS;  supabase/seed.sql: plans and sources
supabase/tests/            RLS tests run by `npm run test:db`
messages/{ar,en}.json      all interface text (Arabic uses full ICU plural forms)
data/sources/              upstream data with NOTICE files;  data/generated/ (gitignored) build output
tests/unit/                vitest;  scripts/e2e.mjs: browser checks in both directions
```

## Setup

Requirements: Node 20.9 or later. PostgreSQL 15+ only for the DB tests and the optional Quran DB seed.

```bash
npm install
cp .env.example .env.local      # fill in what you have; everything is optional
npm run dev                     # runs data:build first; open http://localhost:3000 (redirects to /ar)
```

Without any keys, the Quran reader, word/root analysis, search, context and sources pages are fully usable.
Sign-in, the assistant and payments show what is missing.

### Environment variables

See [`.env.example`](.env.example) for the full annotated list. Summary:

| Variable | Needed for |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (or `..._ANON_KEY`) | auth, bookmarks, notes, plans, dashboard |
| `SUPABASE_SERVICE_ROLE_KEY` (server only) | Stripe webhook writes, AI usage records, admin statistics |
| `ANTHROPIC_API_KEY`; optional `AI_MODEL` (default `claude-opus-5-5`), `AI_EFFORT` (default `medium`), `AI_PROVIDER` | Reflection Companion |
| `AI_ALLOW_ANONYMOUS=true` | local testing of the assistant **without** Supabase (no quota persistence) |
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_PRICE_{RESEARCHER,SCHOLAR}_{MONTHLY,YEARLY}` | subscriptions |
| `NEXT_PUBLIC_SITE_URL` | absolute redirect URLs for Stripe and auth emails |
| `DATABASE_URL` | scripts only (`test:db`, `db:seed-quran`) |

Secrets live only in `.env.local` (gitignored) or your host's secret store. No secret is read in client code.

### Supabase

1. Create a project. Then either run `supabase db push`, or run `supabase/migrations/*.sql` in order followed by `supabase/seed.sql` in the SQL editor.
2. Auth → URL configuration: add `https://YOUR_SITE/api/auth/callback` to the redirect URLs (used for email
   confirmation and password reset).
3. Make yourself an administrator (the role cannot be changed from the client; a trigger blocks it):
   `update profiles set role = 'admin' where id = '<your auth user id>';` run as the service role or in the SQL editor.
4. Optional: `DATABASE_URL=... npm run db:seed-quran` loads surahs, verses, words, morphology segments, roots and
   lemmas into Postgres (6,236 verses, 77,429 words, 130,030 segments, 1,651 roots) for SQL-side search and research.
   The web app itself reads the generated JSON, so this step is not required.

### Stripe

1. Create Products "Researcher" and "Scholar", each with a monthly and a yearly recurring Price. Put the `price_...` IDs in
   the env vars, or enter them per plan in `/admin` (admin values take precedence).
2. Add a webhook endpoint `https://YOUR_SITE/api/stripe/webhook` with the events `checkout.session.completed`,
   `customer.subscription.created|updated|deleted`, `invoice.paid` and `invoice.payment_failed`. Put its signing secret in
   `STRIPE_WEBHOOK_SECRET`. Locally: `stripe listen --forward-to localhost:3000/api/stripe/webhook`.
3. Enable the Customer Portal (Settings → Billing → Customer portal).

Access is granted **only** from subscription rows written by the verified webhook. A `past_due` subscription keeps
access for a 7-day grace period; a cancelled one keeps it until the end of the paid period. The checkout success page
does not grant anything.

Default plans (editable in `/admin`): Explorer (free), Researcher $9.99/mo or $89/yr, Scholar $19.99/mo or $179/yr.

### Deployment (Vercel + Supabase)

1. Import the repo, set **Root Directory** to `al-lisan`, and add the environment variables.
2. `npm run build` runs `data:build` automatically. The generated JSON is bundled with the server via
   `outputFileTracingIncludes`.
3. Point the Supabase auth redirect URL and the Stripe webhook at the production domain.

## Tests

```bash
npm test                                   # unit tests (vitest), 102 tests
npm run typecheck && npm run lint
DATABASE_URL=postgresql://postgres@localhost:5432/postgres npm run test:db   # migrations + RLS (throwaway DB)
npm run build && npm start &               # then:
BASE_URL=http://localhost:3000 npm run test:e2e -- ./screenshots           # browser checks, both directions
```

The e2e script uses Playwright (`npx playwright install chromium` if it isn't already available).

## What works (Phase 1)

- **Bilingual routing and design system**: `/ar` (RTL) and `/en` (LTR) on every page, correct `lang`/`dir`, a language switch that
  keeps the current path and query, the preference saved to the profile when signed in, Arabic plural rules, Arabic-Indic numerals in Arabic.
  The Quranic text always uses the Quranic typeface and RTL direction, in both interface languages.
- **Quran text**: the Tanzil Uthmani text (v1.1), unmodified, with credit and a link to tanzil.net as its terms require.
  Tanzil's file prefixes the basmala to verse 1 of 112 surahs; the build splits it off as the surah heading by whole words
  (keeping Tanzil's own spelling, e.g. بِّسْمِ in 95 and 97) and fails if it is not exactly there. Clickable words use
  Tanzil's words wherever they match the Corpus segmentation letter for letter (6,230 verses).
- **Particles** (`/particles`): all 104 particles the Corpus tags (40 tag types), each with its written forms and every
  occurrence, linked from the word analysis. Items without a Corpus lemma (Quranic initials, addressee marker) are listed
  by written form and say so.
- **Patterns** (`/patterns`): what can be detected mechanically in the text, computed at build time by
  `src/lib/quran/patterns-build.ts`:
  - *refrains*: 96 verses repeated word for word (e.g. 55:13, 31 times);
  - *recurring phrases*: the 240 most prominent 3 to 8 word sequences (fragments of an equally frequent longer phrase are dropped);
  - *root pairs*: 80 pairs of roots that share a verse far more often than chance (pointwise mutual information, at least 15 shared verses);
  - *verse endings*: the final written letter of every verse per surah (a letter count, not a phonetic rhyme analysis).

  Each has a detail page listing its verses; the verse page shows the refrain and phrases a verse belongs to, and the
  Companion receives them as a citable document. **These are counts, not interpretations**: the pages say so, attach no
  meaning to a repetition, and make no numerical-miracle claims.
- **Practice** (`/learn`): a root quiz for any surah ("which root is this word built on?"), generated only from Corpus
  data. Answers are never sent to the browser; the server rebuilds the quiz from its seed to score it and saves the
  result for signed-in users (shown on the dashboard).
- **Surah structure**: verse and word counts, shortest and longest verse, opening initials, most frequent roots and the
  most distinctive roots (relative frequency vs. the whole Quran with a minimum count, labelled as a vocabulary
  statistic, not a thematic claim).
- **Quran reader**: all 114 surahs, word-by-word links, adjustable text size, verse-by-verse or flowing mode.
- **Word analysis workflow** (`/[locale]/quran/96/1?w=1`): for every word, the root, lemma, part of speech, verb form and pattern,
  aspect, mood, voice, case, person/gender/number, prefixes and suffixes, all from the Quranic Arabic Corpus. Also: other
  occurrences of the root, verses sharing vocabulary (IDF-weighted), the previous/next verse, recurring roots in the passage,
  and reflection questions. For **96:1** there is additional curated content: iʿrāb, lexical notes (Ibn Fāris), contextual
  readings (al-Zamakhsharī, al-Ṭabarī, Ibn ʿĀshūr), with evidence categories and stated disagreement. **It is marked
  "draft – needs scholarly review"**: the quotations are paraphrases pending verification against the printed editions.
- **Analysis engine** (`/analysis`, the core of the platform): a verse (with 0 to 5 context verses), a passage or a
  whole surah, read in ten modes: 1 linguistic analysis, 2 word analysis, 3 non-synonymy (نفي الترادف), 4 thematic
  tartil (الترتيل الموضوعي), 5 reading by Muhammad Shahrour's method, 6 comparison of readings, 7 theory of limits,
  8 context and structure, 9 reflection and application, 10 research trail (كيف وصلنا إلى المعنى؟).
  Options: depth, mode 9 on/off, strict grounding.
  - *Pipeline* (`src/lib/analysis/`): `report-input.ts` computes the evidence from the corpus and the library (no AI):
    text and context; word table (root, full morphology, occurrences in the Quran); particles; key roots and their
    spread (Meccan/Medinan); tartil candidates (verses sharing the range's rarer subject roots; roots in more than a
    tenth of all verses and a short list of generic roots never link verses on their own); synonymy pairs touching
    the range with counted usage (`src/lib/quran/terms.ts`); Shahrour concepts matched by term or central verse; the
    theory-of-limits example the verse belongs to, if any; verified passages of his books, if any. Each becomes a
    citable document. `report.ts` holds the prompt, the schema and `validateReport`; `/api/analysis` generates the
    commentary once, checks it, and caches it in `analysis_reports`.
  - *Checks on every reply*: a word must be a word of the range; a tartil verse must be a computed candidate sharing
    the stated root; a synonymy verdict must concern a pair the evidence raised; any `surah:ayah` must exist;
    contemporary, psychological or scientific wording is removed from modes 1 to 4 and from the textual observations
    of mode 8; **anything that looks like a quotation of Shahrour or cites a page is removed unless it cites a verified
    passage**; a "Shahrour framework" position needs a library concept in the range; research-trail entries must name
    the items they rest on; strict mode removes items without verified evidence. The page shows what was removed.
  - *No verified source → fixed disclosure*: when no verified passage of his covers the range, mode 5 always shows
    the statement that what follows is an application of his tools, not his position.
- **Word comparison** (`/compare`): nine preset pairs (النبي/الرسول، الكتاب/القرآن، الإيمان/الإسلام، القلب/الفؤاد،
  النظر/البصر، العلم/المعرفة، الخوف/الخشية، الرحمن/الرحيم، جاء/أتى) or any two roots or words: counts, forms,
  Meccan/Medinan spread, roots distinctive of each, roots shared, every verse where both occur (both words
  highlighted), and every occurrence of each. Usage only: it does not decide whether a distinction holds.
- **Shahrour library** (`/library`, data in `src/lib/shahrour/library.ts`, passages in `library_passages`): nine
  works (titles and years as generally cited), thirteen concepts in nine categories, each with his framework, the
  usual understanding, the main objections, the open question and the central verses; the six cases of the theory
  of limits with their usual examples. **No text of his books is held yet: every summary is labelled as an editorial
  summary, not page-checked and not a quotation.** Verified passages (work, edition, chapter, page, a short quotation
  where the law allows, verses) are added by editors in `library_passages` after checking a printed copy; only rows
  marked `verified` are read by the engine.
- **Known limits**: no licensed translation is shown; no dictionary is integrated (lexical background is the model's
  own wording); tartil is root-based, so verses on the same subject in different words are reached only through the
  word pairs (no embeddings yet); classical tafsir is described as an approach, not quoted; the separation and
  attribution checks are wording checks; nothing has been reviewed by specialists.
- **Search**: by verse reference (`2:255`), surah number or name, root, or Arabic text. It ignores diacritics and normalizes alif and hamza forms.
- **Auth**: sign up, sign in, password reset and sign out with Supabase. Signed-out visits to `/dashboard` and `/admin` get a 307 to sign-in; the pages
  also check on the server.
- **Dashboard**: plan, AI usage, bookmarks, notes (plan limits enforced by the API with a 402).
- **Billing**: Checkout, Portal, and a webhook that is signature-verified, idempotent, and maps subscriptions by price. Server-side entitlements gate
  root occurrences, related verses and AI quota.
- **Reflection Companion**: streaming answers grounded in retrieved documents (verse, morphology, curated analysis, root profiles).
  Inline citations are checked on the server, and unverified ones are flagged in red. A "How did you arrive at this meaning?" mode gives a 7-step
  explanation. Conversations, citations and usage are persisted, with a per-plan daily quota and a burst limit.
- **Admin**: statistics, plan price, quota and Stripe price editing, and an audit log.
- **HTTP semantics**: real 404s for unknown routes, surahs, verses, roots, particles and patterns. Security headers are set.

## What was tested

- Unit (vitest, 102 tests): the analysis engine on the six validation passages (33:40, 15:1 and 15:87, 49:14, 4:11 and 2:229, 91:7-10, 23:12-14): correct text, pairs raised with their counts, concepts and limits examples, tartil candidates that really share roots, no quotation in any document; every check on the model's reply (references, pairs, separation, attribution, traceability, grounding); term comparison counts (الكتاب 260 / القرآن 70, النبي 75 / الرسول 332, الرحمن 57 / الرحيم 116); every verse cited by the library exists; Supabase project pinning; pattern detection (synthetic cases, and the real text: 55:13 ×31, 77:15 ×11, endings cover all 6,236 verses); root quiz (deterministic, answers match Corpus roots, server-side scoring); particles index
  totals; surah profile; Tanzil word alignment and basmala headings; Tanzil text byte-identical to the source file; ar/en key and placeholder parity; morphology parsing of the real 96:1 rows (including
  the preposition-vs-plural `P` case); Arabic normalization; data integrity (114 surahs, 6,236 verses; root قرأ = 88
  occurrences, matching the Corpus); search; related verses; route validation; rate limiting; entitlement grace
  periods; the webhook handler (mapping, idempotency, plan change via the portal, failed invoices, unknown customer);
  Stripe signature verification; retrieval and citation verification.
- Database: all migrations, the seed and the RLS tests on PostgreSQL 16. Users cannot read each other's data,
  cannot forge subscriptions or analysis reports, cannot read unverified library passages, and cannot promote themselves; anonymous users read plans but not notes; the service
  role writes billing data.
- Browser (Playwright, Chromium): both directions, the reader, word selection, the root page, search, particles, patterns (index, refrain, root pair, verse links), the surah profile, the quiz, a 404, pricing, a
  language switch in both directions keeping path and query, the signed-out redirect, mobile overflow, and no client errors.
  The screenshots were reviewed by eye.
- **Not tested live:** Supabase Auth against a real project, Stripe in test mode, and Anthropic API calls. No keys were
  available in the build environment. The code paths are type-checked, and the pure logic behind them is unit-tested.

## What is not done yet

- **Word alignment, 6 verses**: clickable words show Tanzil's spelling in 6,230 of 6,236 verses (strict 1:1 letter match
  with the Corpus segmentation). In 2:181, 8:6, 12:39, 12:41, 13:37 and 37:130 the sources split or spell a word
  differently, so those verses show the Corpus words; a reviewed alignment table would close the gap.
- The tafsir library, thinker profiles (including **Yasser al-Adrqawi**: the name's exact identity and spelling must be
  verified before anything is attributed), psychology, spiritual concepts, parables, learning paths, context and particle quizzes,
  concept maps and PDF reports. The database tables exist and the UI does not offer these yet.
- Curated analysis exists only for 96:1 and awaits scholarly review. No translations of the Quran are shown, because
  no translation with a redistribution licence has been integrated yet.
- **Patterns are surface-level**: matching ignores diacritics, so a phrase can group occurrences with different case
  endings; root pairs work at root level (ن ه ر covers both نهار and أنهار); verse endings count letters, not sounds.
  Ring structure, thematic sections and Makki/Madani style comparisons are not attempted, because they need scholarly
  judgement and sourced references, not counting.
- AI retrieval is lexical (roots, references, normalized text). Next step: pgvector embeddings over licensed
  tafsir and lexicon texts.
- In-memory rate limiting is per server instance. Use Redis or Upstash in multi-instance deployments.

## Data and licensing

- **Quranic Arabic Corpus v0.4** morphology (Kais Dukes, University of Leeds), GNU GPL. Used via the Arabic-script
  conversion by mustafa0x. See `data/sources/quranic-arabic-corpus/NOTICE.md`. The GPL has implications if you
  redistribute this data; review them before a commercial launch.
- **Tanzil Quran Text** (Uthmani v1.1) © 2007-2026 Tanzil Project, CC BY 3.0. Verbatim copies only. Credited with a link to
  https://tanzil.net in the footer and on `/sources`. See `data/sources/tanzil/NOTICE.md`.
- Surah names and verse counts come from the `quran-json` package (CC BY-SA 4.0); only metadata is used.
- No tafsir, translation or book text is redistributed. Classical works are cited by author and title only.
