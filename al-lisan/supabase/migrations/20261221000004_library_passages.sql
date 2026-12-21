-- Verified passages of Muhammad Shahrour's published works, for the analysis engine.
-- A passage is used by the engine only once a person has checked it against a printed copy
-- (verification = 'verified'). Store an exact quotation only where the law allows it (a short
-- quotation for research); otherwise store the page reference and a summary. Never store
-- whole chapters.

create table public.library_passages (
  id uuid primary key default gen_random_uuid(),
  work_id text not null,                       -- id from src/lib/shahrour/library.ts (WORKS)
  edition text,
  publisher text,
  publication_year text,
  chapter text,
  page text not null,
  quotation text check (quotation is null or char_length(quotation) <= 1200),
  summary text not null,
  verses text[] not null default '{}',          -- e.g. {'3:7','15:87'}
  concept_id text,                              -- id from CONCEPTS
  category text not null check (category in ('method','non-synonymy','book-quran','prophethood-message','umm-al-kitab','muhkam-mutashabih','tartil','limits','contemporary-reading')),
  verification text not null default 'unverified' check (verification in ('unverified','verified','rejected')),
  verified_by uuid references auth.users (id) on delete set null,
  verified_at timestamptz,
  created_at timestamptz not null default now()
);
create index library_passages_verses on public.library_passages using gin (verses);

alter table public.library_passages enable row level security;
create policy library_passages_read on public.library_passages for select using (verification = 'verified' or public.is_editor());
create policy library_passages_editor_write on public.library_passages for all using (public.is_editor()) with check (public.is_editor());
