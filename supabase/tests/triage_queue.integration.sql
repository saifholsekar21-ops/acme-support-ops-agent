-- Runs against a fresh, disposable PostgreSQL database.
\set ON_ERROR_STOP on

create role anon;
create role authenticated;
create role service_role;

create table public.tickets (
  id uuid primary key default gen_random_uuid(),
  created_by uuid not null,
  status text not null,
  created_at timestamptz not null default now()
);

do $$
declare
  owner_id uuid := gen_random_uuid();
  first_ticket uuid;
  first_job public.ticket_triage_jobs%rowtype;
  reclaimed_job public.ticket_triage_jobs%rowtype;
  claimed_count integer;
  total_jobs integer;
begin
  insert into public.tickets(created_by, status, idempotency_key)
  values (owner_id, 'triage_pending', gen_random_uuid())
  returning id into first_ticket;

  select * into first_job from public.ticket_triage_jobs where ticket_id = first_ticket;
  if first_job.id is null or first_job.status <> 'queued' then
    raise exception 'ticket insert did not atomically enqueue a queued job';
  end if;

  insert into public.tickets(created_by, status)
  values (owner_id, 'triage_pending');
  select count(*) into total_jobs from public.ticket_triage_jobs;
  if total_jobs <> 1 then
    raise exception 'tickets without an idempotency key must not enqueue jobs';
  end if;

  begin
    insert into public.tickets(created_by, status, idempotency_key)
    select owner_id, 'triage_pending', idempotency_key
    from public.tickets where id = first_ticket;
    raise exception 'duplicate customer idempotency key was accepted';
  exception when unique_violation then
    null;
  end;

  select * into first_job from public.claim_ticket_triage_jobs(1);
  if first_job.id is null or first_job.status <> 'processing' or first_job.attempts <> 1 then
    raise exception 'first claim must atomically mark the job processing and increment attempts';
  end if;

  update public.ticket_triage_jobs
  set locked_at = now() - interval '6 minutes'
  where id = first_job.id;

  select * into reclaimed_job from public.claim_ticket_triage_jobs(1);
  if reclaimed_job.id <> first_job.id or reclaimed_job.attempts <> 2 then
    raise exception 'stale processing job was not reclaimed with an incremented attempt count';
  end if;

  update public.ticket_triage_jobs set status = 'completed', locked_at = null where id = first_job.id;

  insert into public.tickets(created_by, status, idempotency_key)
  select owner_id, 'triage_pending', gen_random_uuid()
  from generate_series(1, 22);

  select count(*) into claimed_count from public.claim_ticket_triage_jobs(100);
  if claimed_count <> 20 then
    raise exception 'claim function must cap a requested batch at 20, got %', claimed_count;
  end if;

  if has_table_privilege('anon', 'public.ticket_triage_jobs', 'SELECT')
     or has_table_privilege('authenticated', 'public.ticket_triage_jobs', 'SELECT') then
    raise exception 'triage queue table must not be readable by anon or authenticated roles';
  end if;
  if not (
    has_table_privilege('service_role', 'public.ticket_triage_jobs', 'SELECT')
    and has_table_privilege('service_role', 'public.ticket_triage_jobs', 'INSERT')
    and has_table_privilege('service_role', 'public.ticket_triage_jobs', 'UPDATE')
    and has_table_privilege('service_role', 'public.ticket_triage_jobs', 'DELETE')
  ) then
    raise exception 'service_role must retain queue table access';
  end if;
  if has_function_privilege('anon', 'public.claim_ticket_triage_jobs(integer)', 'EXECUTE')
     or has_function_privilege('authenticated', 'public.claim_ticket_triage_jobs(integer)', 'EXECUTE') then
    raise exception 'claim function must not be executable by anon or authenticated roles';
  end if;
  if not has_function_privilege('service_role', 'public.claim_ticket_triage_jobs(integer)', 'EXECUTE') then
    raise exception 'service_role must be able to claim jobs';
  end if;
end;
$$;

select 'triage queue integration tests passed' as result;
