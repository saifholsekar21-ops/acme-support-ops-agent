-- Durable, retryable AI triage queue. Existing tickets remain readable and are never deleted.
alter table public.tickets add column if not exists idempotency_key uuid;
create unique index if not exists tickets_customer_idempotency_key_uidx
  on public.tickets(created_by, idempotency_key) where idempotency_key is not null;

create table if not exists public.ticket_triage_jobs (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null unique references public.tickets(id) on delete cascade,
  status text not null default 'queued' check (status in ('queued','processing','completed','failed')),
  attempts integer not null default 0 check (attempts >= 0),
  max_attempts integer not null default 5 check (max_attempts between 1 and 10),
  next_attempt_at timestamptz not null default now(),
  locked_at timestamptz,
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists ticket_triage_jobs_ready_idx
  on public.ticket_triage_jobs(status, next_attempt_at, created_at);

alter table public.ticket_triage_jobs enable row level security;
revoke all on table public.ticket_triage_jobs from anon, authenticated;
grant all on table public.ticket_triage_jobs to service_role;

create or replace function public.claim_ticket_triage_jobs(p_limit integer default 5)
returns setof public.ticket_triage_jobs
language plpgsql
security definer
set search_path = public
as $$
begin
  return query
  with candidates as (
    select id
    from public.ticket_triage_jobs
    where (
      (status = 'queued' and next_attempt_at <= now())
      or (status = 'processing' and locked_at < now() - interval '5 minutes')
    )
    order by next_attempt_at, created_at
    for update skip locked
    limit greatest(1, least(coalesce(p_limit, 5), 20))
  )
  update public.ticket_triage_jobs j
  set status = 'processing',
      attempts = j.attempts + 1,
      locked_at = now(),
      updated_at = now()
  from candidates c
  where j.id = c.id
  returning j.*;
end;
$$;
revoke all on function public.claim_ticket_triage_jobs(integer) from public, anon, authenticated;
grant execute on function public.claim_ticket_triage_jobs(integer) to service_role;

-- Enqueue in the same transaction as ticket creation so an Edge Function interruption
-- cannot leave a newly accepted ticket without a durable triage job.
create or replace function public.enqueue_ticket_triage_job()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.status = 'triage_pending' and new.idempotency_key is not null then
    insert into public.ticket_triage_jobs(ticket_id)
    values (new.id)
    on conflict (ticket_id) do nothing;
  end if;
  return new;
end;
$$;
drop trigger if exists tickets_enqueue_triage_job on public.tickets;
create trigger tickets_enqueue_triage_job
after insert on public.tickets
for each row execute function public.enqueue_ticket_triage_job();
revoke all on function public.enqueue_ticket_triage_job() from public, anon, authenticated;
