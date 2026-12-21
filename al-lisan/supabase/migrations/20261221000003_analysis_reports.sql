-- Machine-generated commentary of the multi-layer analysis reports, one row per request
-- (range + options + language). Generated on demand by /api/analysis, checked by the server
-- (references, layer separation, traceability) and cached here so it is generated once.
-- Everyone may read; only the service role writes (no write policy), so a report cannot be
-- forged from the browser. Rows are unreviewed until an editor sets verification = 'reviewed'.

create table public.analysis_reports (
  key text primary key,
  surah smallint not null check (surah between 1 and 114),
  from_ayah smallint not null check (from_ayah >= 1),
  to_ayah smallint not null check (to_ayah >= from_ayah),
  locale text not null check (locale in ('ar', 'en')),
  options jsonb not null,
  report jsonb not null,
  model text not null,
  verification text not null default 'draft' check (verification in ('draft', 'reviewed', 'rejected')),
  generated_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create index analysis_reports_range on public.analysis_reports (surah, from_ayah, to_ayah);

alter table public.analysis_reports enable row level security;
create policy analysis_reports_read on public.analysis_reports for select using (verification <> 'rejected');
