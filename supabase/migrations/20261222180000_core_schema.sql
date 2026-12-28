-- Reproducible Acme Support base schema. Apply before the helpdesk feature migrations.
-- This migration creates only application-owned tables; Supabase Auth owns auth.users.

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  role text not null default 'customer'
    check (role in ('customer','agent','admin')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create or replace function public.handle_new_support_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, full_name, role)
  values (
    new.id,
    nullif(trim(coalesce(new.raw_user_meta_data ->> 'full_name', '')), ''),
    'customer'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created_support_profile on auth.users;
create trigger on_auth_user_created_support_profile
after insert on auth.users
for each row execute function public.handle_new_support_user();

-- Security-definer helpers avoid recursive RLS policy evaluation on profiles.
create or replace function public.is_support_staff()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and role in ('agent','admin')
  );
$$;

create or replace function public.is_support_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and role = 'admin'
  );
$$;

revoke all on function public.handle_new_support_user() from public, anon, authenticated;
revoke all on function public.is_support_staff() from public, anon;
revoke all on function public.is_support_admin() from public, anon;
grant execute on function public.is_support_staff() to authenticated, service_role;
grant execute on function public.is_support_admin() to authenticated, service_role;

create table if not exists public.tickets (
  id uuid primary key default gen_random_uuid(),
  ticket_number text not null unique
    default ('AC-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10))),
  subject text not null check (char_length(trim(subject)) between 4 and 180),
  message text not null check (char_length(trim(message)) between 10 and 10000),
  customer_email text,
  created_by uuid not null references public.profiles(id) on delete restrict,
  category text,
  priority text check (priority is null or priority in ('Critical','High','Medium','Low')),
  sentiment text,
  department text,
  confidence numeric(5,4) check (confidence is null or confidence between 0 and 1),
  ai_reason text,
  draft_response text,
  ai_action text,
  status text not null default 'new'
    check (status in (
      'new','triage_pending','awaiting_review','awaiting_human_triage',
      'draft_approved_for_manual_send','escalated','open','in_progress',
      'resolved','closed'
    )),
  review_status text not null default 'pending'
    check (review_status in (
      'pending','awaiting_review','awaiting_human_triage',
      'approved_for_manual_send','escalated'
    )),
  assigned_to uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists tickets_created_by_created_at_idx
  on public.tickets(created_by, created_at desc);
create index if not exists tickets_status_created_at_idx
  on public.tickets(status, created_at desc);
create index if not exists tickets_assigned_to_idx
  on public.tickets(assigned_to);

create table if not exists public.ticket_events (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null references public.tickets(id) on delete cascade,
  actor_id uuid references public.profiles(id) on delete set null,
  event_type text not null check (char_length(trim(event_type)) between 1 and 100),
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists ticket_events_ticket_created_idx
  on public.ticket_events(ticket_id, created_at desc);
create index if not exists ticket_events_actor_id_idx
  on public.ticket_events(actor_id);

alter table public.profiles enable row level security;
alter table public.tickets enable row level security;
alter table public.ticket_events enable row level security;

drop policy if exists "Users read permitted profiles" on public.profiles;
create policy "Users read permitted profiles" on public.profiles
for select to authenticated
using (id = (select auth.uid()) or (select public.is_support_staff()));

drop policy if exists "Users read permitted tickets" on public.tickets;
create policy "Users read permitted tickets" on public.tickets
for select to authenticated
using (created_by = (select auth.uid()) or (select public.is_support_staff()));

drop policy if exists "Users read permitted ticket events" on public.ticket_events;
create policy "Users read permitted ticket events" on public.ticket_events
for select to authenticated
using (
  (select public.is_support_staff())
  or exists (
    select 1 from public.tickets t
    where t.id = ticket_events.ticket_id
      and t.created_by = (select auth.uid())
  )
);

revoke all on table public.profiles, public.tickets, public.ticket_events from anon;
revoke insert, update, delete, truncate, references, trigger
  on table public.profiles, public.tickets, public.ticket_events from authenticated;
grant select on table public.profiles, public.tickets, public.ticket_events to authenticated;
grant all on table public.profiles, public.tickets, public.ticket_events to service_role;
