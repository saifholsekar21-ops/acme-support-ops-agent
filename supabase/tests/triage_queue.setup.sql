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
