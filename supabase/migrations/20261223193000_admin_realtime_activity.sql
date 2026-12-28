-- Admin-only realtime user activity telemetry.
-- User-generated events are not an immutable security audit log.
create table if not exists public.user_activity_sessions (
  user_id uuid not null references public.profiles(id) on delete cascade,
  session_id uuid not null,
  current_path text not null default '/',
  started_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  user_agent text,
  primary key (user_id, session_id),
  constraint user_activity_sessions_path_check check (char_length(current_path) between 1 and 500),
  constraint user_activity_sessions_user_agent_check check (user_agent is null or char_length(user_agent) <= 500)
);

create table if not exists public.user_activity_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  session_id uuid not null,
  event_type text not null check (event_type in ('login','page_view','heartbeat','ticket_submitted','ticket_reply','logout')),
  path text not null default '/',
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  constraint user_activity_events_path_check check (char_length(path) between 1 and 500),
  constraint user_activity_events_metadata_check check (pg_column_size(metadata) <= 4096)
);

create index if not exists user_activity_events_created_idx on public.user_activity_events(created_at desc);
create index if not exists user_activity_events_user_created_idx on public.user_activity_events(user_id, created_at desc);
create index if not exists user_activity_sessions_last_seen_idx on public.user_activity_sessions(last_seen_at desc);

alter table public.user_activity_sessions enable row level security;
alter table public.user_activity_events enable row level security;

drop policy if exists "Users insert own activity sessions" on public.user_activity_sessions;
create policy "Users insert own activity sessions" on public.user_activity_sessions
for insert to authenticated with check (user_id = (select auth.uid()));

drop policy if exists "Users update own activity sessions" on public.user_activity_sessions;
create policy "Users update own activity sessions" on public.user_activity_sessions
for update to authenticated using (user_id = (select auth.uid()))
with check (user_id = (select auth.uid()));

drop policy if exists "Users and admins read permitted activity sessions" on public.user_activity_sessions;
create policy "Users and admins read permitted activity sessions" on public.user_activity_sessions
for select to authenticated using (
  user_id = (select auth.uid())
  or exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role = 'admin')
);

drop policy if exists "Users insert own activity events" on public.user_activity_events;
create policy "Users insert own activity events" on public.user_activity_events
for insert to authenticated with check (user_id = (select auth.uid()));

drop policy if exists "Admins read all activity events" on public.user_activity_events;
create policy "Admins read all activity events" on public.user_activity_events
for select to authenticated using (
  exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role = 'admin')
);

revoke all on table public.user_activity_sessions, public.user_activity_events from anon;
grant select, insert, update on table public.user_activity_sessions to authenticated;
grant insert, select on table public.user_activity_events to authenticated;
grant all on table public.user_activity_sessions, public.user_activity_events to service_role;

do $$
begin
  alter publication supabase_realtime add table public.user_activity_sessions;
exception when duplicate_object then null;
end $$;
do $$
begin
  alter publication supabase_realtime add table public.user_activity_events;
exception when duplicate_object then null;
end $$;
