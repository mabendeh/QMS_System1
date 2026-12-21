-- AI-generated verse analysis, one row per verse and interface language.
-- Generated on demand by /api/verse-analysis and cached here so a verse is generated once.
-- Everyone may read; only the service role writes (no write policy), so the text
-- cannot be forged from the browser. Rows are machine-generated and unreviewed until
-- an editor sets verification = 'reviewed'.

create table public.verse_analyses (
  surah smallint not null check (surah between 1 and 114),
  ayah smallint not null check (ayah >= 1),
  locale text not null check (locale in ('ar', 'en')),
  sections jsonb not null,
  model text not null,
  verification text not null default 'draft' check (verification in ('draft', 'reviewed', 'rejected')),
  generated_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (surah, ayah, locale)
);

alter table public.verse_analyses enable row level security;
create policy verse_analyses_read on public.verse_analyses for select using (verification <> 'rejected');
