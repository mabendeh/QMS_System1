-- The Awakening. Everything lives in its own schema, so it can share a Supabase project
-- with another app without touching that app's tables. After applying, add `awakening` under
-- Project Settings > API > Exposed schemas.
create schema if not exists awakening;
grant usage on schema awakening to anon, authenticated, service_role;

-- ---------------------------------------------------------------- people
create table awakening.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  role text not null default 'player' check (role in ('player', 'editor', 'reviewer', 'admin')),
  locale text not null default 'en' check (locale in ('en', 'ar')),
  created_at timestamptz not null default now()
);

-- True when the caller holds one of the roles. Admins hold them all.
create function awakening.has_role(variadic wanted text[]) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from awakening.profiles p
                 where p.id = (select auth.uid()) and (p.role = 'admin' or p.role = any (wanted)));
$$;

-- ---------------------------------------------------------------- the player's own data
create table awakening.journeys (
  user_id uuid primary key references auth.users (id) on delete cascade,
  progress jsonb not null check (jsonb_typeof(progress) = 'object' and octet_length(progress::text) < 60000),
  updated_at timestamptz not null default now()
);
-- Reflections, beliefs and field experiments. Written only when the player switches backup on.
create table awakening.entries (
  user_id uuid not null references auth.users (id) on delete cascade,
  id text not null check (length(id) between 1 and 80),
  kind text not null check (kind in ('reflection', 'beliefs', 'experiment')),
  body jsonb check (octet_length(body::text) < 30000),
  deleted boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (user_id, id),
  check (not deleted or body is null)
);

-- ---------------------------------------------------------------- content
create table awakening.worlds (
  n integer primary key check (n between 1 and 99),
  title_en text not null, title_ar text not null,
  question_en text not null default '', question_ar text not null default '',
  experience_en text not null default '', experience_ar text not null default '',
  published boolean not null default false,
  updated_by uuid default auth.uid() references auth.users (id) on delete set null,
  updated_at timestamptz not null default now()
);
-- Edits laid over the text shipped in code. A draft and a published row can coexist.
create table awakening.texts (
  key text not null check (length(key) between 3 and 160),
  status text not null check (status in ('draft', 'published')),
  en text not null default '', ar text not null default '',
  updated_by uuid default auth.uid() references auth.users (id) on delete set null,
  updated_at timestamptz not null default now(),
  primary key (key, status)
);

-- ---------------------------------------------------------------- research
create table awakening.sources (
  id text primary key check (id ~ '^[a-z0-9-]{2,60}$'),
  title text not null check (length(trim(title)) > 3),
  authors text not null check (length(trim(authors)) > 1),
  year text not null check (length(trim(year)) > 1),
  venue text not null check (length(trim(venue)) > 1),
  url text not null check (url ~ '^https://'),
  doi text check (doi is null or doi ~ '^10\.\d{4,9}/\S+$'),
  kind text not null check (kind in ('empirical', 'meta-analysis', 'review', 'reference', 'primary-text')),
  checked_on date not null default current_date,
  checked_level text not null check (checked_level in ('record', 'abstract', 'secondary')),
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create table awakening.claims (
  id text primary key check (id ~ '^[a-z0-9-]{2,60}$'),
  world integer not null check (world between 1 and 99),
  stage text not null check (length(stage) between 2 and 40),
  category text not null check (category in ('A', 'B', 'C', 'D')),
  statement_en text not null, statement_ar text not null,
  summary_en text not null, summary_ar text not null,
  limits_en text not null check (length(trim(limits_en)) >= 20),
  limits_ar text not null check (length(trim(limits_ar)) >= 20),
  link_en text not null, link_ar text not null,
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create table awakening.claim_sources (
  claim_id text not null references awakening.claims (id) on delete cascade,
  source_id text not null references awakening.sources (id) on delete restrict,
  primary key (claim_id, source_id)
);
create index claim_sources_source on awakening.claim_sources (source_id);
-- Append-only review history. claim_id may also name a claim shipped in code, so that existing
-- material can be reviewed and retired. The newest decision counts.
create table awakening.reviews (
  id bigint generated always as identity primary key,
  claim_id text not null,
  decision text not null check (decision in ('approve', 'changes', 'retire')),
  note text not null check (length(trim(note)) >= 10),
  reviewer uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create index reviews_claim on awakening.reviews (claim_id, id desc);

create function awakening.claim_decisions() returns table (claim_id text, decision text)
language sql stable security definer set search_path = '' as $$
  select distinct on (r.claim_id) r.claim_id, r.decision from awakening.reviews r order by r.claim_id, r.id desc;
$$;
-- A database claim is public only when its latest review approves it AND it has a source.
create function awakening.is_public_claim(cid text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select r.decision = 'approve' from awakening.reviews r where r.claim_id = cid order by r.id desc limit 1), false)
     and exists (select 1 from awakening.claim_sources s where s.claim_id = cid);
$$;
-- Editing an approved claim sends it back to review.
create function awakening.reopen_claim() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from awakening.reviews r where r.claim_id = new.id) then
    insert into awakening.reviews (claim_id, decision, note) values (new.id, 'changes', 'Text edited after review; needs a new decision.');
  end if;
  return new;
end $$;
create trigger claim_edited after update on awakening.claims for each row when (old is distinct from new) execute function awakening.reopen_claim();

-- ---------------------------------------------------------------- media
create table awakening.media (
  id text primary key check (id ~ '^[a-z0-9-]{2,60}$'),
  slot text not null check (length(slot) between 2 and 60),
  provider text not null check (provider in ('file', 'youtube', 'vimeo')),
  ref text not null check (length(ref) between 3 and 500),
  origin text not null check (origin in ('original', 'ai-generated', 'licensed')),
  objective_en text not null check (length(trim(objective_en)) >= 10),
  objective_ar text not null check (length(trim(objective_ar)) >= 10),
  captions_en text, captions_ar text,
  status text not null default 'draft' check (status in ('draft', 'ready')),
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------- plans (no payment provider connected yet)
create table awakening.plans (
  id text primary key check (id in ('explorer', 'traveller', 'family', 'institution', 'research')),
  name_en text not null, name_ar text not null,
  about_en text not null, about_ar text not null
);
insert into awakening.plans values
  ('explorer', 'Explorer', 'المستكشف', 'World 1, the evidence library, the journal and every privacy tool. Free, always.', 'العالم الأوّل ومكتبة الأدلّة والدفتر وكلّ أدوات الخصوصيّة. مجّانًا دائمًا.'),
  ('traveller', 'Traveller', 'المسافر', 'The full journey for one person.', 'الرحلة الكاملة لشخص واحد.'),
  ('family', 'Family', 'العائلة', 'The full journey for a household. Journals stay private from each other.', 'الرحلة الكاملة لأفراد البيت، ويبقى دفتر كلّ منهم خاصًّا به.'),
  ('institution', 'Institution', 'المؤسّسة', 'Seats for a school, university or organisation.', 'مقاعد لمدرسة أو جامعة أو مؤسّسة.'),
  ('research', 'Research library', 'مكتبة الأبحاث', 'Extended reading beyond the claims used in the game.', 'قراءات موسّعة تتجاوز ما ورد في اللعبة.');

create table awakening.groups (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('family', 'institution')),
  name text not null,
  seats integer not null check (seats between 1 and 100000),
  owner uuid references auth.users (id) on delete set null
);
create table awakening.group_members (
  group_id uuid not null references awakening.groups (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  primary key (group_id, user_id)
);
create index group_members_user on awakening.group_members (user_id);
create table awakening.memberships (
  id uuid primary key default gen_random_uuid(),
  plan_id text not null references awakening.plans (id),
  user_id uuid references auth.users (id) on delete cascade,
  group_id uuid references awakening.groups (id) on delete cascade,
  status text not null check (status in ('active', 'past_due', 'canceled')),
  period_end timestamptz,
  check ((user_id is null) <> (group_id is null))
);
create index memberships_user on awakening.memberships (user_id);
create index memberships_group on awakening.memberships (group_id);

create function awakening.check_seats() returns trigger language plpgsql security definer set search_path = '' as $$
declare allowed integer;
begin
  select g.seats into allowed from awakening.groups g where g.id = new.group_id for update; -- serialises concurrent joins
  if (select count(*) from awakening.group_members m where m.group_id = new.group_id) >= allowed then
    raise exception 'no seats left' using errcode = 'check_violation';
  end if;
  return new;
end $$;
create trigger seats before insert on awakening.group_members for each row execute function awakening.check_seats();

create function awakening.my_memberships() returns table (plan_id text, status text, period_end timestamptz)
language sql stable security definer set search_path = '' as $$
  select m.plan_id, m.status, m.period_end from awakening.memberships m
  where m.user_id = (select auth.uid())
     or m.group_id in (select gm.group_id from awakening.group_members gm where gm.user_id = (select auth.uid()));
$$;

-- ---------------------------------------------------------------- administration
create function awakening.set_role(target uuid, new_role text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not awakening.has_role('admin') then raise exception 'admins only' using errcode = 'insufficient_privilege'; end if;
  lock table awakening.profiles in share row exclusive mode;
  if new_role <> 'admin' and (select count(*) from awakening.profiles where role = 'admin' and id <> target) = 0 then
    raise exception 'the last admin cannot be removed' using errcode = 'check_violation';
  end if;
  update awakening.profiles set role = new_role where id = target;
end $$;
create function awakening.list_people(search text default '') returns table (id uuid, email text, role text, created_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not awakening.has_role('admin') then raise exception 'admins only' using errcode = 'insufficient_privilege'; end if;
  return query select p.id, u.email::text, p.role, p.created_at from awakening.profiles p join auth.users u on u.id = p.id
    where strpos(lower(u.email::text), lower(search)) > 0 order by p.created_at desc limit 100;
end $$;
-- Counts only. Nothing here can show what any person wrote, believed or scored.
create function awakening.stats() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not awakening.has_role('editor', 'reviewer') then raise exception 'staff only' using errcode = 'insufficient_privilege'; end if;
  return jsonb_build_object(
    'players', (select count(*) from awakening.profiles),
    'journeys', (select count(*) from awakening.journeys),
    'finished', (select count(*) from awakening.journeys j where j.progress ? 'finishedAt'),
    'stages', (select coalesce(jsonb_object_agg(s, c), '{}') from
       (select s, count(*) c from awakening.journeys j, jsonb_array_elements_text(j.progress -> 'done') s group by s) x));
end $$;

-- ---------------------------------------------------------------- row level security
do $$ declare t text; begin
  foreach t in array array['profiles','journeys','entries','worlds','texts','sources','claims','claim_sources','reviews','media','plans','groups','group_members','memberships'] loop
    execute format('alter table awakening.%I enable row level security', t);
  end loop;
end $$;

-- Own rows only. There is deliberately no staff policy on journeys or entries.
create policy own on awakening.journeys for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy own on awakening.entries for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy own_read on awakening.profiles for select to authenticated using (id = (select auth.uid()));
create policy own_create on awakening.profiles for insert to authenticated with check (id = (select auth.uid()) and role = 'player');
create policy own_update on awakening.profiles for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy read_published on awakening.worlds for select using (true);
create policy staff_write on awakening.worlds for all to authenticated using (awakening.has_role('editor')) with check (awakening.has_role('editor'));
create policy read_published on awakening.texts for select using (status = 'published');
create policy staff_write on awakening.texts for all to authenticated using (awakening.has_role('editor')) with check (awakening.has_role('editor'));
create policy read_all on awakening.sources for select using (true);
create policy staff_write on awakening.sources for all to authenticated using (awakening.has_role('editor', 'reviewer')) with check (awakening.has_role('editor', 'reviewer'));
create policy read_public on awakening.claims for select using (awakening.is_public_claim(id));
create policy staff_write on awakening.claims for all to authenticated using (awakening.has_role('editor', 'reviewer')) with check (awakening.has_role('editor', 'reviewer'));
create policy read_public on awakening.claim_sources for select using (awakening.is_public_claim(claim_id));
create policy staff_write on awakening.claim_sources for all to authenticated using (awakening.has_role('editor', 'reviewer')) with check (awakening.has_role('editor', 'reviewer'));
create policy staff_read on awakening.reviews for select to authenticated using (awakening.has_role('editor', 'reviewer'));
create policy reviewer_add on awakening.reviews for insert to authenticated with check (awakening.has_role('reviewer') and reviewer = (select auth.uid()));
create policy read_ready on awakening.media for select using (status = 'ready');
create policy staff_write on awakening.media for all to authenticated using (awakening.has_role('editor')) with check (awakening.has_role('editor'));
create policy read_all on awakening.plans for select using (true);
create policy admin_all on awakening.groups for all to authenticated using (awakening.has_role('admin')) with check (awakening.has_role('admin'));
create policy admin_all on awakening.group_members for all to authenticated using (awakening.has_role('admin')) with check (awakening.has_role('admin'));
create policy admin_all on awakening.memberships for all to authenticated using (awakening.has_role('admin')) with check (awakening.has_role('admin'));

-- ---------------------------------------------------------------- privileges
grant select on awakening.worlds, awakening.texts, awakening.sources, awakening.claims, awakening.claim_sources, awakening.media, awakening.plans to anon, authenticated;
grant insert, update, delete on awakening.worlds, awakening.texts, awakening.sources, awakening.claims, awakening.claim_sources, awakening.media to authenticated;
grant select, insert on awakening.reviews to authenticated;
grant select, insert, update, delete on awakening.journeys, awakening.entries, awakening.groups, awakening.group_members, awakening.memberships to authenticated;
grant select, insert on awakening.profiles to authenticated;
grant update (locale) on awakening.profiles to authenticated; -- never `role`
grant all on all tables in schema awakening to service_role;
revoke execute on all functions in schema awakening from public;
grant execute on function awakening.has_role(text[]), awakening.is_public_claim(text), awakening.claim_decisions() to anon, authenticated, service_role;
grant execute on function awakening.my_memberships(), awakening.set_role(uuid, text), awakening.list_people(text), awakening.stats() to authenticated, service_role;
