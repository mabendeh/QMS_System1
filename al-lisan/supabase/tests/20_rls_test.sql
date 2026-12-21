-- RLS behaviour tests. Run via `npm run test:db`. Any failure raises an exception.
\set ON_ERROR_STOP on
begin;

insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'a@example.test'),
  ('22222222-2222-2222-2222-222222222222', 'b@example.test');

-- Signup trigger created profiles.
do $$ begin
  if (select count(*) from public.profiles) <> 2 then raise exception 'profiles not auto-created'; end if;
end $$;

-- Normalization function.
do $$ begin
  if public.normalize_arabic('ٱقْرَأْ') <> 'اقرا' then
    raise exception 'normalize_arabic wrong: %', public.normalize_arabic('ٱقْرَأْ');
  end if;
end $$;

-- User A writes a note.
set local role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', true);
select set_config('request.jwt.claim.role', 'authenticated', true);
insert into public.notes (user_id, surah, ayah, body) values (auth.uid(), 96, 1, 'note A');
insert into public.bookmarks (user_id, surah, ayah) values (auth.uid(), 96, 1);

-- A cannot write a note as B.
do $$ begin
  begin
    insert into public.notes (user_id, surah, ayah, body)
      values ('22222222-2222-2222-2222-222222222222', 1, 1, 'forged');
    raise exception 'RLS FAIL: forged insert succeeded';
  exception when insufficient_privilege then null;
  end;
end $$;

-- A cannot promote themselves to admin.
do $$ begin
  begin
    update public.profiles set role = 'admin' where id = auth.uid();
    raise exception 'RLS FAIL: self-promotion succeeded';
  exception when raise_exception then
    if sqlerrm like 'RLS FAIL%' then raise; end if;
  end;
end $$;

-- A cannot grant themselves a subscription.
do $$ begin
  begin
    insert into public.subscriptions (id, user_id, plan_id, status)
      values ('sub_forged', auth.uid(), 'scholar', 'active');
    raise exception 'RLS FAIL: forged subscription succeeded';
  exception when insufficient_privilege then null;
  end;
end $$;

-- B cannot see A's notes or bookmarks.
select set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', true);
do $$ begin
  if (select count(*) from public.notes) <> 0 then raise exception 'RLS FAIL: B sees A notes'; end if;
  if (select count(*) from public.bookmarks) <> 0 then raise exception 'RLS FAIL: B sees A bookmarks'; end if;
  if (select count(*) from public.profiles) <> 1 then raise exception 'RLS FAIL: B sees other profiles'; end if;
end $$;

-- Anonymous users can read public reference data (plans) but not user data.
reset role;
set local role anon;
select set_config('request.jwt.claim.sub', '', true);
do $$ begin
  if (select count(*) from public.plans) <> 3 then raise exception 'anon cannot read plans'; end if;
  if (select count(*) from public.notes) <> 0 then raise exception 'RLS FAIL: anon sees notes'; end if;
end $$;

-- Anonymous users cannot write an analysis report (only the server's service role may).
do $$ begin
  begin
    insert into public.analysis_reports (key, surah, from_ayah, to_ayah, locale, options, report, model) values ('forged', 1, 1, 1, 'ar', '{}', '{}', 'forged');
    raise exception 'RLS FAIL: anon wrote an analysis report';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.library_passages (work_id, page, summary, category, verification) values ('kitab-quran', '1', 'forged', 'method', 'verified');
    raise exception 'RLS FAIL: anon wrote a library passage';
  exception when insufficient_privilege then null;
  end;
end $$;

-- Service role (webhook) can write subscriptions.
reset role;
set local role service_role;
insert into public.subscriptions (id, user_id, plan_id, status)
  values ('sub_ok', '11111111-1111-1111-1111-111111111111', 'researcher', 'active');

-- Service role saves analysis reports; everyone can then read them, except rejected ones.
insert into public.analysis_reports (key, surah, from_ayah, to_ayah, locale, options, report, model) values
  ('k1', 1, 1, 1, 'ar', '{}', '{}', 'test-model'),
  ('k2', 1, 2, 2, 'ar', '{}', '{}', 'test-model');
update public.analysis_reports set verification = 'rejected' where key = 'k2';
insert into public.library_passages (work_id, page, summary, verses, category, verification) values
  ('kitab-quran', '51', 'verified', '{3:7}', 'muhkam-mutashabih', 'verified'),
  ('kitab-quran', '52', 'draft', '{3:7}', 'muhkam-mutashabih', 'unverified');
reset role;
set local role anon;
do $$ begin
  if (select count(*) from public.analysis_reports) <> 1 then raise exception 'anon must read exactly the non-rejected report'; end if;
  if (select count(*) from public.library_passages) <> 1 then raise exception 'anon must read only verified passages'; end if;
end $$;
reset role;

-- Research review: readers see approved sections only and cannot write; the log is editors' only.
set local role service_role;
insert into public.surah_sections (surah, from_ayah, to_ayah, kind, status) values (91, 1, 6, 'creation', 'approved'), (91, 1, 10, 'self', 'superseded');
insert into public.verse_classifications (surah, ayah, status, primary_kind) values (91, 9, 'approved', 'self');
insert into public.research_review_log (entity, surah, action) values ('verse', 91, 'approve');
reset role;
set local role anon;
do $$ begin
  if (select count(*) from public.surah_sections) <> 1 then raise exception 'anon must read only approved sections'; end if;
  if (select count(*) from public.verse_classifications) <> 1 then raise exception 'anon must read verse decisions'; end if;
  if (select count(*) from public.research_review_log) <> 0 then raise exception 'anon must not read the review log'; end if;
  begin
    insert into public.verse_classifications (surah, ayah, status, primary_kind) values (1, 1, 'approved', 'law');
    raise exception 'anon must not write verse decisions';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

rollback;
\echo 'RLS tests passed'
