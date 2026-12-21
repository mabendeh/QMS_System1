-- Row Level Security policies.
-- Principle: reference data is world-readable; user data is owner-only; billing tables are
-- written ONLY by the service role (Stripe webhook); admin changes go through is_admin().

-- Reference / research content: public read, editor/admin write.
do $$
declare t text;
begin
  foreach t in array array[
    'sources','surahs','verses','roots','lemmas','words','morphology_segments',
    'lexical_definitions','grammar_records','thinkers','books','scholarly_opinions',
    'verse_relationships','concepts','concept_relationships','research_studies','learning_paths'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy %I on public.%I for select using (true)', t || '_read', t);
    execute format(
      'create policy %I on public.%I for all using (public.is_editor()) with check (public.is_editor())',
      t || '_editor_write', t);
  end loop;
end $$;

-- Plans: public read (pricing page), admin write.
alter table public.plans enable row level security;
create policy plans_read on public.plans for select using (true);
create policy plans_admin on public.plans for all using (public.is_admin()) with check (public.is_admin());

-- Profiles: users read/update their own; admins read/update all. Role changes are
-- additionally blocked by the protect_profile_privileges trigger.
alter table public.profiles enable row level security;
create policy profiles_self_read on public.profiles for select using (id = auth.uid() or public.is_admin());
create policy profiles_self_update on public.profiles for update
  using (id = auth.uid() or public.is_admin()) with check (id = auth.uid() or public.is_admin());

-- Owner-only user content.
do $$
declare t text;
begin
  foreach t in array array[
    'bookmarks','notes','saved_roots','learning_progress','quiz_results','ai_conversations'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format(
      'create policy %I on public.%I for all using (user_id = auth.uid()) with check (user_id = auth.uid())',
      t || '_owner', t);
  end loop;
end $$;

-- AI messages/citations: owners may read; inserts happen server-side with the service role
-- so that quotas and citation verification cannot be bypassed.
alter table public.ai_messages enable row level security;
create policy ai_messages_owner_read on public.ai_messages for select using (user_id = auth.uid());

alter table public.ai_citations enable row level security;
create policy ai_citations_owner_read on public.ai_citations for select using (
  exists (select 1 from public.ai_messages m where m.id = message_id and m.user_id = auth.uid())
);

-- Billing & usage: users read their own rows; only the service role writes.
alter table public.usage_records enable row level security;
create policy usage_owner_read on public.usage_records for select using (user_id = auth.uid() or public.is_admin());

alter table public.billing_customers enable row level security;
create policy billing_customers_owner_read on public.billing_customers for select using (user_id = auth.uid());

alter table public.subscriptions enable row level security;
create policy subscriptions_owner_read on public.subscriptions for select using (user_id = auth.uid() or public.is_admin());

alter table public.payments enable row level security;
create policy payments_owner_read on public.payments for select using (user_id = auth.uid() or public.is_admin());

alter table public.stripe_events enable row level security;      -- service role only

alter table public.admin_activity enable row level security;
create policy admin_activity_read on public.admin_activity for select using (public.is_admin());
create policy admin_activity_insert on public.admin_activity for insert
  with check (public.is_admin() and actor_id = auth.uid());
