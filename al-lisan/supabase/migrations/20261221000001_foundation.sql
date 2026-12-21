-- AL-LISAN AL-MUBEEN — foundation schema
-- Target: Supabase (PostgreSQL 15+). Depends on Supabase's auth schema (auth.users, auth.uid()).

create extension if not exists pg_trgm;
create extension if not exists unaccent;

-- =====================================================================
-- Helpers
-- =====================================================================

-- Strip Arabic diacritics / Quranic marks and unify letter variants for search.
-- Mirrors src/lib/quran/arabic.ts normalizeArabic(); the displayed text is never changed.
create or replace function public.normalize_arabic(input text)
returns text language sql immutable parallel safe as $$
  select btrim(regexp_replace(
    translate(
      regexp_replace(coalesce(input, ''), '[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]', '', 'g'),
      'ٱآأإؤئىة', 'ااااوييه'
    ), 'ء', '', 'g'))
$$;

create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;

-- =====================================================================
-- Users: profiles, preferences, roles
-- =====================================================================

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text,
  preferred_locale text not null default 'ar' check (preferred_locale in ('ar', 'en')),
  role text not null default 'user' check (role in ('user', 'editor', 'admin')),
  status text not null default 'active' check (status in ('active', 'suspended')),
  quran_font_scale numeric(3,2) not null default 1.00 check (quran_font_scale between 0.75 and 2.00),
  reading_mode text not null default 'word-by-word' check (reading_mode in ('flow', 'word-by-word')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger profiles_touch before update on public.profiles
  for each row execute function public.touch_updated_at();

-- Create a profile row automatically when a user signs up.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, display_name, preferred_locale)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'display_name', split_part(new.email, '@', 1)),
    case when new.raw_user_meta_data ->> 'locale' = 'en' then 'en' else 'ar' end
  );
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin' and status = 'active')
$$;

create or replace function public.is_editor()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role in ('editor','admin') and status = 'active')
$$;

-- Users must not be able to promote themselves.
create or replace function public.protect_profile_privileges()
returns trigger language plpgsql as $$
begin
  if (new.role is distinct from old.role or new.status is distinct from old.status)
     and coalesce(auth.role(), '') <> 'service_role' and not public.is_admin() then
    raise exception 'insufficient privilege to change role/status';
  end if;
  return new;
end $$;
create trigger profiles_protect before update on public.profiles
  for each row execute function public.protect_profile_privileges();

-- =====================================================================
-- Sources (research provenance) — every non-Quranic record points here
-- =====================================================================

create table public.sources (
  id text primary key,                       -- e.g. 'qac-morphology-0.4'
  kind text not null check (kind in ('quran-text','morphology','lexicon','tafsir','grammar','hadith','metadata','book','article','study')),
  title_ar text, title_en text,
  author_ar text, author_en text,
  publisher text,
  edition text,
  publication_year text,
  url text,
  language text not null,
  license text not null,
  retrieved_on date,
  verification text not null default 'pending' check (verification in ('integrated','referenced','pending','rejected')),
  notes_ar text, notes_en text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger sources_touch before update on public.sources
  for each row execute function public.touch_updated_at();

-- =====================================================================
-- Quran text and linguistics (loaded by scripts/seed-quran-db.ts)
-- =====================================================================

create table public.surahs (
  number smallint primary key check (number between 1 and 114),
  name_ar text not null,
  transliteration text not null,
  name_en text not null,
  revelation text not null check (revelation in ('meccan','medinan')),
  verse_count smallint not null
);

create table public.verses (
  surah smallint not null references public.surahs (number),
  ayah smallint not null,
  text_uthmani text not null,                 -- never modified after ingestion
  text_normalized text generated always as (public.normalize_arabic(text_uthmani)) stored,
  text_source text not null references public.sources (id),
  primary key (surah, ayah)
);
create index verses_norm_trgm on public.verses using gin (text_normalized gin_trgm_ops);

create table public.roots (
  root text primary key,                      -- Arabic letters, e.g. 'قرأ'
  root_normalized text generated always as (public.normalize_arabic(root)) stored,
  occurrence_count integer not null default 0
);
create index roots_norm on public.roots (root_normalized);

create table public.lemmas (
  id bigserial primary key,
  lemma text not null,
  root text references public.roots (root),
  unique (lemma, root)
);

create table public.words (
  surah smallint not null,
  ayah smallint not null,
  position smallint not null,
  text_uthmani text not null,
  text_normalized text generated always as (public.normalize_arabic(text_uthmani)) stored,
  root text references public.roots (root),
  lemma_id bigint references public.lemmas (id),
  primary key (surah, ayah, position),
  foreign key (surah, ayah) references public.verses (surah, ayah)
);
create index words_root on public.words (root);
create index words_norm on public.words (text_normalized);

-- Morphological segments exactly as tagged by the source corpus.
create table public.morphology_segments (
  surah smallint not null,
  ayah smallint not null,
  position smallint not null,
  segment smallint not null,
  form text not null,
  coarse_tag text not null check (coarse_tag in ('N','V','P')),
  features text not null,
  pos text,
  verb_form smallint,
  source_id text not null references public.sources (id),
  primary key (surah, ayah, position, segment),
  foreign key (surah, ayah, position) references public.words (surah, ayah, position)
);

-- Lexical definitions per root from classical dictionaries (curated, cited).
create table public.lexical_definitions (
  id bigserial primary key,
  root text not null references public.roots (root),
  source_id text not null references public.sources (id),
  citation text,                               -- volume/page/entry in the cited edition
  summary_ar text not null,                    -- paraphrase unless quotation is verified
  summary_en text,
  is_verbatim_quote boolean not null default false,
  verification text not null default 'draft' check (verification in ('draft','reviewed','rejected')),
  reviewed_by uuid references auth.users (id),
  created_at timestamptz not null default now()
);

-- Grammatical parsing (i'rab) per word, curated.
create table public.grammar_records (
  id bigserial primary key,
  surah smallint not null, ayah smallint not null, position smallint not null,
  irab_ar text not null,
  irab_en text,
  source_id text references public.sources (id),
  verification text not null default 'draft' check (verification in ('draft','reviewed','rejected')),
  foreign key (surah, ayah, position) references public.words (surah, ayah, position)
);

-- =====================================================================
-- Scholarship: thinkers, works, opinions, relationships
-- =====================================================================

create table public.thinkers (
  id text primary key,
  name_ar text not null, name_en text not null,
  era text check (era in ('classical','modern','contemporary')),
  death_year_ah integer, death_year_ce integer,
  biography_ar text, biography_en text,
  methodology_ar text, methodology_en text,
  identity_verified boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.books (
  id text primary key,
  thinker_id text references public.thinkers (id),
  source_id text references public.sources (id),
  title_ar text, title_en text
);

create type public.evidence_category as enum
  ('quran','linguistic','grammar','classical-tafsir','contemporary','reflection','psychology','science','hypothesis');

create table public.scholarly_opinions (
  id bigserial primary key,
  surah smallint, ayah smallint, position smallint,   -- target (verse or word); null for concept-level
  concept_id text,
  thinker_id text references public.thinkers (id),
  source_id text not null references public.sources (id),
  citation text,
  category public.evidence_category not null,
  summary_ar text not null, summary_en text,
  uncertainty_ar text, uncertainty_en text,
  is_verbatim_quote boolean not null default false,
  verification text not null default 'draft' check (verification in ('draft','reviewed','rejected')),
  created_at timestamptz not null default now()
);
create index opinions_verse on public.scholarly_opinions (surah, ayah);

create table public.verse_relationships (
  id bigserial primary key,
  from_surah smallint not null, from_ayah smallint not null,
  to_surah smallint not null, to_ayah smallint not null,
  relation text not null check (relation in ('shared-root','thematic','explains','contrast','parallel-wording')),
  basis text not null,                        -- the observable evidence for the link
  source_id text references public.sources (id),
  verification text not null default 'draft' check (verification in ('draft','reviewed','rejected')),
  foreign key (from_surah, from_ayah) references public.verses (surah, ayah),
  foreign key (to_surah, to_ayah) references public.verses (surah, ayah)
);

create table public.concepts (
  id text primary key,                         -- e.g. 'qalb', 'nafs'
  term_ar text not null, term_en text not null,
  root text references public.roots (root),
  description_ar text, description_en text
);

create table public.concept_relationships (
  from_concept text not null references public.concepts (id),
  to_concept text not null references public.concepts (id),
  relation text not null,
  basis text not null,
  source_id text references public.sources (id),
  primary key (from_concept, to_concept, relation)
);

-- Psychology / neuroscience studies are stored separately from religious content.
create table public.research_studies (
  id bigserial primary key,
  concept_id text references public.concepts (id),
  title text not null,
  authors text not null,
  journal text, year integer, doi text, url text,
  study_type text check (study_type in ('rct','meta-analysis','observational','review','theory','other')),
  finding_summary_en text not null,
  finding_summary_ar text,
  limitations text,
  peer_reviewed boolean not null default false,
  created_at timestamptz not null default now()
);

-- =====================================================================
-- User content: bookmarks, notes, journal, learning
-- =====================================================================

create table public.bookmarks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  surah smallint not null, ayah smallint not null,
  word_position smallint,
  created_at timestamptz not null default now(),
  unique nulls not distinct (user_id, surah, ayah, word_position)
);
create index bookmarks_user on public.bookmarks (user_id, created_at desc);

create table public.notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  surah smallint, ayah smallint, word_position smallint,
  kind text not null default 'note' check (kind in ('note','reflection','highlight')),
  body text not null check (char_length(body) between 1 and 20000),
  color text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index notes_user on public.notes (user_id, created_at desc);
create trigger notes_touch before update on public.notes
  for each row execute function public.touch_updated_at();

create table public.saved_roots (
  user_id uuid not null references auth.users (id) on delete cascade,
  root text not null references public.roots (root),
  created_at timestamptz not null default now(),
  primary key (user_id, root)
);

create table public.learning_paths (
  id text primary key,
  title_ar text not null, title_en text not null,
  description_ar text, description_en text,
  required_plan text not null default 'explorer',
  published boolean not null default false
);

create table public.learning_progress (
  user_id uuid not null references auth.users (id) on delete cascade,
  path_id text not null references public.learning_paths (id),
  step integer not null default 0,
  updated_at timestamptz not null default now(),
  primary key (user_id, path_id)
);

create table public.quiz_results (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  quiz_kind text not null check (quiz_kind in ('root','context','particle')),
  score integer not null, total integer not null,
  details jsonb,
  created_at timestamptz not null default now()
);

-- =====================================================================
-- AI: conversations, messages, citations, usage
-- =====================================================================

create table public.ai_conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  title text,
  context_verse text,                          -- e.g. '96:1'
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.ai_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.ai_conversations (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null check (role in ('user','assistant')),
  content text not null,
  locale text not null check (locale in ('ar','en')),
  model text,
  input_tokens integer, output_tokens integer,
  created_at timestamptz not null default now()
);
create index ai_messages_conv on public.ai_messages (conversation_id, created_at);

create table public.ai_citations (
  id bigserial primary key,
  message_id uuid not null references public.ai_messages (id) on delete cascade,
  doc_id text not null,                        -- retrieval document id, e.g. 'verse:96:1'
  source_id text references public.sources (id),
  verified boolean not null default false      -- true when doc_id was in the retrieved set
);

create table public.usage_records (
  id bigserial primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  feature text not null,                       -- 'ai_message', 'analysis', ...
  quantity integer not null default 1,
  cost_usd numeric(10,6),
  occurred_at timestamptz not null default now()
);
create index usage_user_day on public.usage_records (user_id, feature, occurred_at desc);

-- =====================================================================
-- Billing
-- =====================================================================

create table public.plans (
  id text primary key check (id in ('explorer','researcher','scholar')),
  name_ar text not null, name_en text not null,
  price_monthly_usd numeric(10,2) not null default 0,
  price_yearly_usd numeric(10,2) not null default 0,
  stripe_price_monthly text,
  stripe_price_yearly text,
  entitlements jsonb not null default '{}'::jsonb,
  sort_order smallint not null default 0,
  active boolean not null default true,
  updated_at timestamptz not null default now()
);
create trigger plans_touch before update on public.plans
  for each row execute function public.touch_updated_at();

create table public.billing_customers (
  user_id uuid primary key references auth.users (id) on delete cascade,
  stripe_customer_id text not null unique,
  created_at timestamptz not null default now()
);

create table public.subscriptions (
  id text primary key,                         -- Stripe subscription id
  user_id uuid not null references auth.users (id) on delete cascade,
  plan_id text not null references public.plans (id),
  status text not null,                        -- Stripe status: active, trialing, past_due, canceled, unpaid, incomplete...
  billing_interval text check (billing_interval in ('month','year')),
  cancel_at_period_end boolean not null default false,
  current_period_end timestamptz,
  updated_at timestamptz not null default now()
);
create index subscriptions_user on public.subscriptions (user_id, updated_at desc);

create table public.payments (
  id text primary key,                         -- Stripe invoice id
  user_id uuid references auth.users (id) on delete set null,
  subscription_id text,
  amount_cents integer not null,
  currency text not null,
  status text not null,                        -- paid, open, uncollectible, void, failed
  hosted_invoice_url text,
  invoice_pdf text,
  created_at timestamptz not null default now()
);

-- Idempotency: every processed Stripe event is recorded once.
create table public.stripe_events (
  id text primary key,
  type text not null,
  processed_at timestamptz not null default now()
);

-- =====================================================================
-- Admin audit log
-- =====================================================================

create table public.admin_activity (
  id bigserial primary key,
  actor_id uuid references auth.users (id),
  action text not null,
  target text,
  details jsonb,
  created_at timestamptz not null default now()
);
