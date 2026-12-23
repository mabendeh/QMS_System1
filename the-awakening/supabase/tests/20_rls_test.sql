-- Each check raises on failure. Run with `npm run test:db`.
\set ON_ERROR_STOP on
begin;
insert into auth.users (id, email) values
 ('11111111-1111-1111-1111-111111111111','a@example.test'),('22222222-2222-2222-2222-222222222222','b@example.test'),
 ('33333333-3333-3333-3333-333333333333','boss@example.test'),('44444444-4444-4444-4444-444444444444','editor@example.test');
insert into awakening.profiles (id, role) values ('33333333-3333-3333-3333-333333333333','admin'),('44444444-4444-4444-4444-444444444444','editor');
create function pg_temp.be(who text) returns void language sql as $$ select set_config('request.jwt.claim.sub', who, true) $$;
-- Runs a statement and reports whether it was refused.
create function pg_temp.refused(q text) returns boolean language plpgsql as $$
begin execute q; return false; exception when insufficient_privilege or check_violation then return true; end $$;
create function pg_temp.want(ok boolean, what text) returns void language plpgsql as $$
begin if ok is not true then raise exception 'FAILED: %', what; end if; raise notice 'ok: %', what; end $$;

set local role authenticated;
select pg_temp.be('11111111-1111-1111-1111-111111111111');
select pg_temp.want(pg_temp.refused($$insert into awakening.profiles (id, role) values (auth.uid(),'admin')$$), 'cannot sign up as admin');
insert into awakening.profiles (id) values (auth.uid());
select pg_temp.want(pg_temp.refused($$update awakening.profiles set role='admin' where id=auth.uid()$$), 'cannot promote self');
select pg_temp.want(pg_temp.refused($$select awakening.set_role(auth.uid(),'admin')$$), 'player cannot call set_role');
select pg_temp.want(pg_temp.refused($$select awakening.stats()$$), 'player cannot read stats');
select pg_temp.want(pg_temp.refused($$select * from awakening.list_people()$$), 'player cannot list people');
insert into awakening.journeys values (auth.uid(), '{"done":["registry"]}');
insert into awakening.entries (user_id,id,kind,body) values (auth.uid(),'w1.registry.0','reflection','{"text":"secret"}');
select pg_temp.want(pg_temp.refused($$insert into awakening.entries (user_id,id,kind) values ('22222222-2222-2222-2222-222222222222','x','reflection')$$), 'cannot write as someone else');
select pg_temp.want(pg_temp.refused($$insert into awakening.memberships (plan_id,user_id,status) values ('traveller',auth.uid(),'active')$$), 'cannot grant self a plan');
select pg_temp.want(pg_temp.refused($$insert into awakening.texts (key,status,en) values ('w1.title','published','x')$$), 'player cannot edit text');
select pg_temp.want(pg_temp.refused($$insert into awakening.reviews (claim_id,decision,note) values ('x','approve','long enough note')$$), 'player cannot review');

select pg_temp.be('22222222-2222-2222-2222-222222222222');
select pg_temp.want((select count(*) from awakening.entries)=0 and (select count(*) from awakening.journeys)=0, 'other players see nothing');
select pg_temp.be('33333333-3333-3333-3333-333333333333');
select pg_temp.want((select count(*) from awakening.entries)=0 and (select count(*) from awakening.journeys)=0, 'ADMIN cannot read anyone''s writing or journey');
select pg_temp.want((awakening.stats()->'stages'->>'registry')::int=1, 'admin sees counts');
select pg_temp.want(pg_temp.refused($$select awakening.set_role(auth.uid(),'player')$$), 'last admin cannot be removed');
select awakening.set_role('11111111-1111-1111-1111-111111111111','reviewer');

select pg_temp.be('44444444-4444-4444-4444-444444444444');
insert into awakening.texts (key,status,en,ar) values ('w1.title','draft','Draft','مسودة'),('w1.intro.0.text','published','Live','منشور');
insert into awakening.sources (id,title,authors,year,venue,url,kind,checked_level) values ('s1','A title','Someone','2020','Venue','https://example.test','empirical','record');
insert into awakening.claims (id,world,stage,category,statement_en,statement_ar,summary_en,summary_ar,limits_en,limits_ar,link_en,link_ar)
 values ('c1',1,'registry','B','s','s','s','s','a limitation long enough','قيد طويل بما يكفي هنا','l','l');
select pg_temp.want(pg_temp.refused($$insert into awakening.reviews (claim_id,decision,note) values ('c1','approve','long enough note')$$), 'editor cannot approve claims');
select pg_temp.want(pg_temp.refused($$insert into awakening.claims select 'c2',1,'registry','A','s','s','s','s','','','l','l'$$), 'a claim without limitations is refused');
select pg_temp.want(pg_temp.refused($$select awakening.set_role(auth.uid(),'admin')$$), 'editor cannot promote self');

select pg_temp.be('11111111-1111-1111-1111-111111111111');
insert into awakening.reviews (claim_id,decision,note) values ('c1','approve','Read it, holds up.');
set local role anon;
select pg_temp.be('');
select pg_temp.want((select count(*) from awakening.claims)=0, 'approved claim with no source stays hidden');
set local role authenticated; select pg_temp.be('44444444-4444-4444-4444-444444444444');
insert into awakening.claim_sources values ('c1','s1');
set local role anon; select pg_temp.be('');
select pg_temp.want((select count(*) from awakening.claims)=1, 'approved and sourced claim is public');
select pg_temp.want((select string_agg(key,',') from awakening.texts)='w1.intro.0.text', 'drafts are not public');
select pg_temp.want(pg_temp.refused('select * from awakening.entries') and pg_temp.refused('select * from awakening.profiles'), 'visitors cannot touch private tables');
set local role authenticated; select pg_temp.be('44444444-4444-4444-4444-444444444444');
update awakening.claims set summary_en='changed' where id='c1';
set local role anon; select pg_temp.be('');
select pg_temp.want((select count(*) from awakening.claims)=0, 'editing an approved claim sends it back to review');

set local role authenticated; select pg_temp.be('33333333-3333-3333-3333-333333333333');
insert into awakening.groups (id,kind,name,seats) values ('99999999-9999-9999-9999-999999999999','family','F',1);
insert into awakening.memberships (plan_id,group_id,status) values ('family','99999999-9999-9999-9999-999999999999','active');
insert into awakening.group_members values ('99999999-9999-9999-9999-999999999999','22222222-2222-2222-2222-222222222222');
select pg_temp.want(pg_temp.refused($$insert into awakening.group_members values ('99999999-9999-9999-9999-999999999999','11111111-1111-1111-1111-111111111111')$$), 'seat limit holds');
select pg_temp.be('22222222-2222-2222-2222-222222222222');
select pg_temp.want((select plan_id from awakening.my_memberships())='family', 'group members inherit the plan');
select pg_temp.be('11111111-1111-1111-1111-111111111111');
select pg_temp.want((select count(*) from awakening.my_memberships())=0, 'outsiders do not');
rollback;
