-- Human review of the explorer's computed research: surah divisions and verse discourse kinds.
-- The platform proposes both automatically from the Quran's words; nothing computed is
-- authoritative. An editor approves, corrects or rejects; only approved rows reach readers,
-- and every decision is kept in research_review_log with what changed.

create table public.surah_sections (
  id uuid primary key default gen_random_uuid(),
  surah smallint not null check (surah between 1 and 114),
  from_ayah smallint not null check (from_ayah >= 1),
  to_ayah smallint not null,
  kind text not null check (kind in ('story','law','theology','argument','guidance','ethics','creation','hereafter','parable','self','general')),
  title_ar text check (title_ar is null or char_length(title_ar) <= 200),
  title_en text check (title_en is null or char_length(title_en) <= 200),
  note text check (note is null or char_length(note) <= 2000),
  status text not null default 'approved' check (status in ('approved','superseded')),
  version integer not null default 1,
  reviewed_by uuid references auth.users (id) on delete set null,
  reviewed_at timestamptz not null default now(),
  check (to_ayah >= from_ayah)
);
create index surah_sections_current on public.surah_sections (surah, from_ayah) where status = 'approved';

create table public.verse_classifications (
  surah smallint not null check (surah between 1 and 114),
  ayah smallint not null check (ayah >= 1),
  status text not null check (status in ('approved','rejected')),
  primary_kind text check (primary_kind in ('story','law','theology','argument','guidance','ethics','creation','hereafter','parable','self','general')),
  secondary_kinds text[] not null default '{}',
  note text check (note is null or char_length(note) <= 2000),
  reviewed_by uuid references auth.users (id) on delete set null,
  reviewed_at timestamptz not null default now(),
  primary key (surah, ayah),
  check (status = 'rejected' or primary_kind is not null),
  check (secondary_kinds <@ array['story','law','theology','argument','guidance','ethics','creation','hereafter','parable','self']::text[])
);

create table public.research_review_log (
  id bigint generated always as identity primary key,
  entity text not null check (entity in ('sections','verse')),
  surah smallint not null,
  ayah smallint,
  action text not null,
  before jsonb,
  after jsonb,
  actor uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create index research_review_log_surah on public.research_review_log (surah, created_at desc);

alter table public.surah_sections enable row level security;
alter table public.verse_classifications enable row level security;
alter table public.research_review_log enable row level security;

-- Readers see approved decisions only; editors see and write everything.
create policy surah_sections_read on public.surah_sections for select using (status = 'approved' or public.is_editor());
create policy surah_sections_write on public.surah_sections for all using (public.is_editor()) with check (public.is_editor());
create policy verse_classifications_read on public.verse_classifications for select using (true);
create policy verse_classifications_write on public.verse_classifications for all using (public.is_editor()) with check (public.is_editor());
create policy research_review_log_read on public.research_review_log for select using (public.is_editor());
create policy research_review_log_insert on public.research_review_log for insert with check (public.is_editor() and actor = auth.uid());
