\set ON_ERROR_STOP on

-- Synthetic end-to-end database workflow coverage. Runs only on disposable PostgreSQL.
insert into auth.users(id,email,raw_user_meta_data) values
 ('80000000-0000-4000-8000-000000000008','workflow-customer-a@example.test','{"full_name":"Workflow Customer A","role":"admin"}'),
 ('90000000-0000-4000-8000-000000000009','workflow-customer-b@example.test','{"full_name":"Workflow Customer B"}'),
 ('a2000000-0000-4000-8000-00000000000a','workflow-agent@example.test','{"full_name":"Workflow Agent"}'),
 ('b2000000-0000-4000-8000-00000000000b','workflow-admin@example.test','{"full_name":"Workflow Admin"}');

update public.profiles set role='agent'
where id='a2000000-0000-4000-8000-00000000000a';
do $ begin
  if (select role from public.profiles where id='80000000-0000-4000-8000-000000000008') <> 'customer' then
    raise exception 'user-supplied metadata must not grant an elevated profile role';
  end if;
end; $;
update public.profiles set role='admin'
where id='b2000000-0000-4000-8000-00000000000b';

begin;
set local role service_role;

do $$
declare
  customer_a constant uuid := '80000000-0000-4000-8000-000000000008';
  customer_b constant uuid := '90000000-0000-4000-8000-000000000009';
  agent_id constant uuid := 'a2000000-0000-4000-8000-00000000000a';
  ticket_a uuid;
  ticket_b uuid;
  v_team_id uuid;
  job public.ticket_triage_jobs%rowtype;
  first_response timestamptz;
begin
  insert into public.teams(name,slug)
  values ('Workflow Team','workflow-team')
  returning id into v_team_id;

  insert into public.team_members(team_id,user_id,team_role)
  values (v_team_id,agent_id,'lead');

  insert into public.tickets(subject,message,customer_email,created_by,status,priority,idempotency_key)
  values ('Workflow ticket A','Synthetic workflow test request for customer A.','workflow-customer-a@example.test',customer_a,'triage_pending','High',gen_random_uuid())
  returning id into ticket_a;

  insert into public.tickets(subject,message,customer_email,created_by,status,priority)
  values ('Workflow ticket B','Synthetic workflow test request for customer B.','workflow-customer-b@example.test',customer_b,'open','Medium')
  returning id into ticket_b;

  select * into job from public.ticket_triage_jobs where ticket_id=ticket_a;
  if job.id is null or job.status <> 'queued' then
    raise exception 'ticket creation must atomically enqueue triage';
  end if;

  select * into job from public.claim_ticket_triage_jobs(1);
  if job.id is null or job.status <> 'processing' or job.attempts <> 1 then
    raise exception 'worker must claim a queued job and increment attempts';
  end if;

  -- Simulate a worker interruption and verify stale-job recovery.
  update public.ticket_triage_jobs
  set status='processing',locked_at=now()-interval '6 minutes'
  where id=job.id;

  select * into job from public.claim_ticket_triage_jobs(1);
  if job.status <> 'processing' or job.attempts <> 2 then
    raise exception 'stale triage job must be reclaimed';
  end if;

  update public.tickets
  set category='Technical Support',priority='High',confidence=0.91,
      ai_reason='Synthetic integration test result',draft_response='A support agent will follow up.',
      status='awaiting_human_triage',review_status='awaiting_human_triage'
  where id=ticket_a and status='triage_pending';

  if not found then
    raise exception 'triage worker must update a pending ticket';
  end if;

  insert into public.ticket_events(ticket_id,actor_id,event_type,details)
  values (ticket_a,null,'ai_triage_completed','{"synthetic":true}');

  update public.ticket_triage_jobs
  set status='completed',locked_at=null,last_error=null,updated_at=now()
  where id=job.id;

  update public.tickets
  set assigned_to=agent_id,team_id=v_team_id
  where id=ticket_a;

  if not exists (
    select 1 from public.tickets
    where id=ticket_a and assigned_to=agent_id and team_id=v_team_id
  ) then
    raise exception 'ticket assignment to a team member must persist';
  end if;

  -- A private note must not satisfy the first-response SLA.
  insert into public.ticket_comments(ticket_id,author_id,body,is_internal)
  values (ticket_a,agent_id,'Synthetic private staff note',true);

  select first_responded_at into first_response
  from public.tickets where id=ticket_a;
  if first_response is not null then
    raise exception 'private staff notes must not count as first response';
  end if;

  insert into public.ticket_comments(ticket_id,author_id,body,is_internal)
  values (ticket_a,agent_id,'Synthetic public staff reply',false);

  select first_responded_at into first_response
  from public.tickets where id=ticket_a;
  if first_response is null then
    raise exception 'public staff reply must satisfy first-response SLA';
  end if;

  update public.tickets set status='resolved' where id=ticket_a;
  if not exists (select 1 from public.tickets where id=ticket_a and resolved_at is not null) then
    raise exception 'resolving a ticket must record resolved_at';
  end if;

  insert into public.ticket_feedback(ticket_id,customer_id,rating,comment)
  values (ticket_a,customer_a,5,'Synthetic workflow feedback');

  update public.tickets set status='open' where id=ticket_a;
  if not exists (
    select 1 from public.tickets
    where id=ticket_a and resolved_at is null and resolution_due_at > now()
  ) then
    raise exception 'reopening a ticket must clear resolved_at and start a new resolution window';
  end if;

  if not exists (select 1 from public.ticket_triage_jobs where ticket_id=ticket_a and status='completed') then
    raise exception 'successful triage must leave the queue job completed';
  end if;

  if not exists (select 1 from public.ticket_feedback where ticket_id=ticket_a and customer_id=customer_a and rating=5) then
    raise exception 'customer feedback must persist against its resolved ticket';
  end if;
end;
$$;

commit;

-- Customer A sees only their ticket and public conversation, never private notes.
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub','80000000-0000-4000-8000-000000000008',true);
do $$
begin
  if (select count(*) from public.tickets) <> 1 then
    raise exception 'customer A must see only their own workflow ticket';
  end if;
  if (select count(*) from public.ticket_comments) <> 1 then
    raise exception 'customer A must see the public reply but not the internal note';
  end if;
  if (select count(*) from public.ticket_feedback) <> 1 then
    raise exception 'customer A must see their own feedback';
  end if;
  if has_table_privilege(current_user,'public.ticket_triage_jobs','SELECT') then
    raise exception 'customers must not have direct read access to triage jobs';
  end if;
end;
$$;
rollback;

-- Customer B cannot see Customer A's ticket, comments, events, or feedback.
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub','90000000-0000-4000-8000-000000000009',true);
do $$
begin
  if (select count(*) from public.tickets) <> 1
     or exists (select 1 from public.tickets where subject='Workflow ticket A') then
    raise exception 'customer B must not see customer A tickets';
  end if;
  if (select count(*) from public.ticket_comments) <> 0 then
    raise exception 'customer B must not see customer A comments';
  end if;
  if (select count(*) from public.ticket_events) <> 0 then
    raise exception 'customer B must not see customer A events';
  end if;
  if (select count(*) from public.ticket_feedback) <> 0 then
    raise exception 'customer B must not see customer A feedback';
  end if;
end;
$$;
rollback;

-- Staff can work the shared queue and inspect internal notes; browser DML remains denied.
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub','a2000000-0000-4000-8000-00000000000a',true);
do $$
begin
  if (select count(*) from public.tickets where subject like 'Workflow ticket %') <> 2 then
    raise exception 'staff must see both synthetic workflow tickets';
  end if;
  if (select count(*) from public.ticket_comments c join public.tickets t on t.id=c.ticket_id where t.subject='Workflow ticket A') <> 2 then
    raise exception 'staff must see both public replies and private notes';
  end if;
  if not (select public.is_support_staff()) then
    raise exception 'agent role must be recognized as staff';
  end if;
  if has_table_privilege(current_user,'public.tickets','UPDATE')
     or has_table_privilege(current_user,'public.ticket_comments','INSERT') then
    raise exception 'staff browser sessions must use authorized Edge Function writes';
  end if;
end;
$$;
rollback;

select 'ticket creation, queue recovery, triage, assignment, replies, private notes, SLA, feedback and RLS workflow tests passed' as result;
