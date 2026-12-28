-- Atomic per-user ticket submission rate limiting.
-- Redis remains an optional fast path; this database guard is always available.
create table if not exists public.ticket_submission_rate_limits (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  window_started_at timestamptz not null default clock_timestamp(),
  request_count integer not null default 0 check (request_count >= 0)
);

alter table public.ticket_submission_rate_limits enable row level security;
revoke all on table public.ticket_submission_rate_limits from public, anon, authenticated;
grant all on table public.ticket_submission_rate_limits to service_role;

create or replace function public.consume_ticket_submission_rate_limit(
  p_user_id uuid,
  p_limit integer default 10,
  p_window_seconds integer default 60
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  current_count integer;
  window_expired boolean;
begin
  if p_user_id is null
     or p_limit is null or p_limit < 1 or p_limit > 100
     or p_window_seconds is null or p_window_seconds < 1 or p_window_seconds > 3600 then
    raise exception 'invalid ticket submission rate-limit parameters';
  end if;

  insert into public.ticket_submission_rate_limits as rate_limit (
    user_id, window_started_at, request_count
  )
  values (p_user_id, clock_timestamp(), 1)
  on conflict (user_id) do update
  set
    window_started_at = case
      when rate_limit.window_started_at <= clock_timestamp() - make_interval(secs => p_window_seconds)
        then clock_timestamp()
      else rate_limit.window_started_at
    end,
    request_count = case
      when rate_limit.window_started_at <= clock_timestamp() - make_interval(secs => p_window_seconds)
        then 1
      else rate_limit.request_count + 1
    end
  returning request_count into current_count;

  return current_count <= p_limit;
end;
$$;

revoke all on function public.consume_ticket_submission_rate_limit(uuid, integer, integer)
  from public, anon, authenticated;
grant execute on function public.consume_ticket_submission_rate_limit(uuid, integer, integer)
  to service_role;
