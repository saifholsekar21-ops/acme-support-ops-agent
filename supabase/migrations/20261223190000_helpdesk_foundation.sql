create table if not exists public.teams (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (char_length(trim(name)) between 2 and 80),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  created_at timestamptz not null default now()
);

create table if not exists public.team_members (
  team_id uuid not null references public.teams(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  team_role text not null default 'member' check (team_role in ('member','lead')),
  created_at timestamptz not null default now(),
  primary key (team_id, user_id)
);

alter table public.tickets
  add column if not exists team_id uuid references public.teams(id) on delete set null,
  add column if not exists first_response_due_at timestamptz,
  add column if not exists resolution_due_at timestamptz,
  add column if not exists first_responded_at timestamptz,
  add column if not exists resolved_at timestamptz;

create index if not exists tickets_team_id_idx on public.tickets(team_id);
create index if not exists tickets_assigned_to_idx on public.tickets(assigned_to);
create index if not exists tickets_sla_due_idx on public.tickets(resolution_due_at) where resolved_at is null;

create table if not exists public.ticket_comments (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null references public.tickets(id) on delete cascade,
  author_id uuid references public.profiles(id) on delete set null,
  body text not null check (char_length(trim(body)) between 1 and 10000),
  is_internal boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists ticket_comments_ticket_created_idx on public.ticket_comments(ticket_id, created_at desc);

create table if not exists public.knowledge_articles (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(trim(title)) between 3 and 180),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  summary text not null default '',
  content text not null,
  category text not null default 'General',
  is_published boolean not null default false,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists knowledge_articles_published_idx on public.knowledge_articles(is_published, updated_at desc);

create table if not exists public.ticket_feedback (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null unique references public.tickets(id) on delete cascade,
  customer_id uuid not null references public.profiles(id) on delete cascade,
  rating smallint not null check (rating between 1 and 5),
  comment text not null default '' check (char_length(comment) <= 2000),
  created_at timestamptz not null default now()
);
create index if not exists ticket_feedback_created_idx on public.ticket_feedback(created_at desc);

alter table public.teams enable row level security;
alter table public.team_members enable row level security;
alter table public.ticket_comments enable row level security;
alter table public.knowledge_articles enable row level security;
alter table public.ticket_feedback enable row level security;

drop policy if exists "Staff view teams" on public.teams;
create policy "Staff view teams" on public.teams for select to authenticated
using (exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role in ('agent','admin')));

drop policy if exists "Users view team membership" on public.team_members;
create policy "Users view team membership" on public.team_members for select to authenticated
using (user_id = (select auth.uid()) or exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role in ('agent','admin')));

drop policy if exists "Users view permitted ticket comments" on public.ticket_comments;
create policy "Users view permitted ticket comments" on public.ticket_comments for select to authenticated
using (
  exists (
    select 1 from public.tickets t
    where t.id = ticket_comments.ticket_id
      and (
        (t.created_by = (select auth.uid()) and ticket_comments.is_internal = false)
        or exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role in ('agent','admin'))
      )
  )
);

drop policy if exists "Users view published knowledge articles" on public.knowledge_articles;
create policy "Users view published knowledge articles" on public.knowledge_articles for select to authenticated
using (
  is_published = true
  or exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role in ('agent','admin'))
);

drop policy if exists "Users view permitted ticket feedback" on public.ticket_feedback;
create policy "Users view permitted ticket feedback" on public.ticket_feedback for select to authenticated
using (
  customer_id = (select auth.uid())
  or exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role in ('agent','admin'))
);


create or replace function public.apply_ticket_sla()
returns trigger language plpgsql set search_path = public as $$
declare p text; first_minutes integer; resolution_minutes integer;
begin
  p := lower(coalesce(new.priority, 'medium'));
  case p when 'critical' then first_minutes := 15; resolution_minutes := 240;
    when 'high' then first_minutes := 60; resolution_minutes := 1440;
    when 'low' then first_minutes := 480; resolution_minutes := 7200;
    else first_minutes := 240; resolution_minutes := 4320; end case;
  if tg_op = 'INSERT' or new.priority is distinct from old.priority then
    if new.first_responded_at is null then new.first_response_due_at := coalesce(new.created_at, now()) + make_interval(mins => first_minutes); end if;
    if new.resolved_at is null then new.resolution_due_at := coalesce(new.created_at, now()) + make_interval(mins => resolution_minutes); end if;
  end if;
  if new.status in ('closed','resolved') then new.resolved_at := coalesce(new.resolved_at, now());
  elsif tg_op = 'UPDATE' and old.status in ('closed','resolved') and new.status not in ('closed','resolved') then new.resolved_at := null; end if;
  return new;
end; $$;
drop trigger if exists tickets_apply_sla on public.tickets;
create trigger tickets_apply_sla before insert or update of priority, status on public.tickets for each row execute function public.apply_ticket_sla();

create or replace function public.mark_first_response()
returns trigger language plpgsql set search_path = public as $$
begin
  if new.is_internal = false then update public.tickets set first_responded_at = coalesce(first_responded_at, new.created_at), updated_at = now() where id = new.ticket_id; end if;
  return new;
end; $$;
drop trigger if exists ticket_comments_mark_first_response on public.ticket_comments;
create trigger ticket_comments_mark_first_response after insert on public.ticket_comments for each row execute function public.mark_first_response();
create index if not exists tickets_first_response_due_idx on public.tickets(first_response_due_at) where first_responded_at is null;
create index if not exists tickets_resolution_due_idx on public.tickets(resolution_due_at) where resolved_at is null;


-- Keep all writes behind authenticated Edge Functions; the service role remains backend-only.
revoke all on table public.teams, public.team_members, public.ticket_comments, public.knowledge_articles, public.ticket_feedback from anon;
revoke insert, update, delete, truncate, references, trigger on table public.teams, public.team_members, public.ticket_comments, public.knowledge_articles, public.ticket_feedback from authenticated;
grant select on table public.teams, public.team_members, public.ticket_comments, public.knowledge_articles, public.ticket_feedback to authenticated;
grant all on table public.teams, public.team_members, public.ticket_comments, public.knowledge_articles, public.ticket_feedback to service_role;

create or replace function public.apply_ticket_sla()
returns trigger language plpgsql set search_path = public as $$
declare p text; first_minutes integer; resolution_minutes integer; priority_changed boolean;
begin
  if tg_op = 'INSERT' then priority_changed := true; else priority_changed := new.priority is distinct from old.priority; end if;
  p := lower(coalesce(new.priority, 'medium'));
  case p when 'critical' then first_minutes := 15; resolution_minutes := 240;
    when 'high' then first_minutes := 60; resolution_minutes := 1440;
    when 'low' then first_minutes := 480; resolution_minutes := 7200;
    else first_minutes := 240; resolution_minutes := 4320; end case;
  if priority_changed then
    if new.first_responded_at is null then new.first_response_due_at := coalesce(new.created_at, now()) + make_interval(mins => first_minutes); end if;
    if new.resolved_at is null then new.resolution_due_at := coalesce(new.created_at, now()) + make_interval(mins => resolution_minutes); end if;
  end if;
  if new.status in ('closed','resolved') then new.resolved_at := coalesce(new.resolved_at, now());
  elsif tg_op = 'UPDATE' and old.status in ('closed','resolved') and new.status not in ('closed','resolved') then new.resolved_at := null; end if;
  return new;
end; $$;
create or replace function public.mark_first_response()
returns trigger language plpgsql set search_path = public as $$
begin
  if new.is_internal = false then update public.tickets set first_responded_at = coalesce(first_responded_at, new.created_at), updated_at = now() where id = new.ticket_id; end if;
  return new;
end; $$;


-- Count only staff-authored public replies toward the first-response SLA.
create or replace function public.mark_first_response()
returns trigger language plpgsql set search_path = public as $$
begin
  if new.is_internal = false and exists (select 1 from public.profiles p where p.id = new.author_id and p.role in ('agent','admin')) then
    update public.tickets set first_responded_at = coalesce(first_responded_at, new.created_at), updated_at = now() where id = new.ticket_id;
  end if;
  return new;
end; $$;


-- Cover foreign keys used in joins and policy checks; remove the duplicate resolution index.
create index if not exists knowledge_articles_created_by_idx on public.knowledge_articles(created_by);
create index if not exists team_members_user_id_idx on public.team_members(user_id);
create index if not exists ticket_comments_author_id_idx on public.ticket_comments(author_id);
create index if not exists ticket_events_actor_id_idx on public.ticket_events(actor_id);
create index if not exists ticket_feedback_customer_id_idx on public.ticket_feedback(customer_id);
create index if not exists tickets_created_by_idx on public.tickets(created_by);
drop index if exists public.tickets_sla_due_idx;


-- Reopening a resolved ticket starts a fresh resolution window.
create or replace function public.apply_ticket_sla()
returns trigger language plpgsql set search_path = public as $$
declare p text; first_minutes integer; resolution_minutes integer; priority_changed boolean; reopened boolean;
begin
  if tg_op = 'INSERT' then priority_changed := true; reopened := false;
  else priority_changed := new.priority is distinct from old.priority; reopened := old.status in ('closed','resolved') and new.status not in ('closed','resolved'); end if;
  p := lower(coalesce(new.priority, 'medium'));
  case p when 'critical' then first_minutes := 15; resolution_minutes := 240; when 'high' then first_minutes := 60; resolution_minutes := 1440; when 'low' then first_minutes := 480; resolution_minutes := 7200; else first_minutes := 240; resolution_minutes := 4320; end case;
  if priority_changed then if new.first_responded_at is null then new.first_response_due_at := coalesce(new.created_at, now()) + make_interval(mins => first_minutes); end if; if new.resolved_at is null then new.resolution_due_at := coalesce(new.created_at, now()) + make_interval(mins => resolution_minutes); end if; end if;
  if new.status in ('closed','resolved') then new.resolved_at := coalesce(new.resolved_at, now()); elsif reopened then new.resolved_at := null; new.resolution_due_at := now() + make_interval(mins => resolution_minutes); end if;
  return new;
end; $$;


-- Backfill SLA deadlines for tickets created before the SLA triggers were installed.
update public.tickets
set first_response_due_at = coalesce(first_response_due_at, created_at + case lower(coalesce(priority,'medium')) when 'critical' then interval '15 minutes' when 'high' then interval '1 hour' when 'low' then interval '8 hours' else interval '4 hours' end),
    resolution_due_at = coalesce(resolution_due_at, created_at + case lower(coalesce(priority,'medium')) when 'critical' then interval '4 hours' when 'high' then interval '24 hours' when 'low' then interval '120 hours' else interval '72 hours' end),
    resolved_at = case when status in ('closed','resolved') then coalesce(resolved_at, updated_at) else resolved_at end
where first_response_due_at is null or resolution_due_at is null or (status in ('closed','resolved') and resolved_at is null);
update public.tickets t set first_responded_at = first_staff_reply.first_reply_at
from (select c.ticket_id, min(c.created_at) as first_reply_at from public.ticket_comments c join public.profiles p on p.id = c.author_id where c.is_internal = false and p.role in ('agent','admin') group by c.ticket_id) first_staff_reply
where t.id = first_staff_reply.ticket_id and t.first_responded_at is null;
