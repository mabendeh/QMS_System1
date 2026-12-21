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
npm test                                   # unit tests (vitest), 88 tests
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
- **Multi-layer analysis** (`/analysis`): a verse (with a context window of 0 to 5 verses), a passage, or a whole surah,
  in seven collapsible layers. Options: depth (quick / deep / research), contemporary layer on or off, strict grounding.
  - *Computed facts, no AI, always shown*: the text and its context, a word table (root, type, form) for ranges up to
    160 words, the main roots (count in the range / in the Quran), the particles the Corpus tags, and cross-reference
    candidates (verses outside the range sharing its roots, rarer roots weighing more; very common roots are skipped).
    Each candidate links to its verse with the shared word highlighted.
  - *Commentary, AI, on demand* (`POST /api/analysis`, one AI question, then saved in `analysis_reports` for everyone):
    1 text and context (with the occasion of revelation), 2 roots and lexicon, 3 particles and grammar,
    4 classification of the cross-references (clarifies / contrasts / develops), 5 contemporary and sunan readings with a
    confidence marker, 6 weighing the approaches, 7 synthesis with open questions.
  - *Checks applied to every reply before it is shown or saved* (`validateReport`): a cross-reference must be one of the
    computed candidates and share the stated root; any `surah:ayah` in the text must exist; contemporary, psychological
    or social wording is removed from layers 1 to 4; every synthesis entry lists the item ids it rests on; in strict
    mode an item without a verified evidence id is removed. The report shows how many items the checks removed.
  - *Export*: `GET /api/analysis/export?...&format=json|md`, and a print button for PDF.
  - **Limits, stated plainly**: no dictionary is integrated, so layer 2's lexical background is the model's own wording
    and cites only Corpus documents; cross-references are root-based, not semantic (no embeddings yet); layer 6 describes
    approaches without naming scholars and is not checked against sources; the occasion reports are not checked against
    printed sources; the layer-separation check is a wording check; nothing has been reviewed by specialists.
    Generating commentary needs `ANTHROPIC_API_KEY` and the service-role key.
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

- Unit (vitest, 88 tests): the analysis report (request parsing, computed facts on real verses, and each check: references, layer separation, traceability, grounding); Supabase project pinning; pattern detection (synthetic cases, and the real text: 55:13 ×31, 77:15 ×11, endings cover all 6,236 verses); root quiz (deterministic, answers match Corpus roots, server-side scoring); particles index
  totals; surah profile; Tanzil word alignment and basmala headings; Tanzil text byte-identical to the source file; ar/en key and placeholder parity; morphology parsing of the real 96:1 rows (including
  the preposition-vs-plural `P` case); Arabic normalization; data integrity (114 surahs, 6,236 verses; root قرأ = 88
  occurrences, matching the Corpus); search; related verses; route validation; rate limiting; entitlement grace
  periods; the webhook handler (mapping, idempotency, plan change via the portal, failed invoices, unknown customer);
  Stripe signature verification; retrieval and citation verification.
- Database: all migrations, the seed and the RLS tests on PostgreSQL 16. Users cannot read each other's data,
  cannot forge subscriptions or analysis reports, and cannot promote themselves; anonymous users read plans but not notes; the service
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
