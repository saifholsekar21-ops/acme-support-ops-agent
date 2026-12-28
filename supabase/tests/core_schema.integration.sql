-- Full migration-chain and RLS regression tests on a disposable PostgreSQL database.
\set ON_ERROR_STOP on

insert into auth.users(id,email,raw_user_meta_data) values
 ('10000000-0000-4000-8000-000000000001','customer-a@example.test','{"full_name":"Customer A"}'),
 ('20000000-0000-4000-8000-000000000002','customer-b@example.test','{"full_name":"Customer B"}'),
 ('30000000-0000-4000-8000-000000000003','agent@example.test','{"full_name":"Support Agent"}');

update public.profiles set role='agent'
where id='30000000-0000-4000-8000-000000000003';

insert into public.tickets(id,subject,message,customer_email,created_by,status)
values
 ('a0000000-0000-4000-8000-000000000001','Customer A issue','This is a synthetic support request from customer A.','customer-a@example.test','10000000-0000-4000-8000-000000000001','open'),
 ('b0000000-0000-4000-8000-000000000002','Customer B issue','This is a synthetic support request from customer B.','customer-b@example.test','20000000-0000-4000-8000-000000000002','open');

insert into public.ticket_events(ticket_id,actor_id,event_type,details)
values
 ('a0000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','ticket_created','{"synthetic":true}'),
 ('b0000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000002','ticket_created','{"synthetic":true}');

insert into public.ticket_comments(ticket_id,author_id,body,is_internal)
values
 ('a0000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000003','Public reply for customer A',false),
 ('a0000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000003','Private staff note for customer A',true);

-- The auth trigger must create customer profiles and must not trust client-supplied roles.
do $$
begin
  if (select role from public.profiles where id='10000000-0000-4000-8000-000000000001') <> 'customer' then
    raise exception 'new auth users must receive the customer role';
  end if;
  if (select full_name from public.profiles where id='10000000-0000-4000-8000-000000000001') <> 'Customer A' then
    raise exception 'profile full_name metadata was not copied';
  end if;
end;
$$;

begin;
set local role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
do $$
begin
  if (select count(*) from public.tickets) <> 1 then
    raise exception 'customer A can see tickets outside their own account';
  end if;
  if (select count(*) from public.ticket_events) <> 1 then
    raise exception 'customer A can see another customer event';
  end if;
  if (select count(*) from public.ticket_comments) <> 1 then
    raise exception 'customer A can see a private staff note or another ticket comment';
  end if;
  if (select count(*) from public.profiles) <> 1 then
    raise exception 'customer A can see another customer profile';
  end if;
  if has_table_privilege(current_user,'public.profiles','UPDATE')
     or has_table_privilege(current_user,'public.tickets','INSERT')
     or has_table_privilege(current_user,'public.ticket_events','INSERT') then
    raise exception 'authenticated customers must not write privileged records directly';
  end if;
end;
$$;
rollback;

begin;
set local role authenticated;
select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000002',true);
do $$
begin
  if (select count(*) from public.tickets) <> 1
     or exists (select 1 from public.tickets where id='a0000000-0000-4000-8000-000000000001') then
    raise exception 'customer B can access customer A ticket data';
  end if;
  if (select count(*) from public.ticket_events) <> 1 then
    raise exception 'customer B can access customer A event data';
  end if;
end;
$$;
rollback;

begin;
set local role authenticated;
select set_config('request.jwt.claim.sub','30000000-0000-4000-8000-000000000003',true);
do $$
begin
  if (select count(*) from public.tickets) <> 2 then
    raise exception 'staff must be able to view the shared support queue';
  end if;
  if (select count(*) from public.profiles) <> 3 then
    raise exception 'staff must be able to view user profiles';
  end if;
  if (select count(*) from public.ticket_comments) <> 2 then
    raise exception 'staff must be able to view internal and public comments';
  end if;
end;
$$;
rollback;

select 'core schema, auth profile bootstrap, customer isolation and staff RLS tests passed' as result;


-- Extend coverage to helpdesk tables, activity privacy, SLA triggers and write grants.
insert into auth.users(id,email,raw_user_meta_data) values
 ('40000000-0000-4000-8000-000000000004','admin@example.test','{"full_name":"Support Admin"}');

update public.profiles set role='admin'
where id='40000000-0000-4000-8000-000000000004';

insert into public.teams(id,name,slug)
values ('50000000-0000-4000-8000-000000000005','General Support','general-support');
insert into public.team_members(team_id,user_id,team_role)
values ('50000000-0000-4000-8000-000000000005','30000000-0000-4000-8000-000000000003','lead');

insert into public.knowledge_articles(id,title,slug,summary,content,is_published,created_by)
values
 ('60000000-0000-4000-8000-000000000006','Published guide','published-guide','Public guide','Public help content',true,'30000000-0000-4000-8000-000000000003'),
 ('70000000-0000-4000-8000-000000000007','Draft guide','draft-guide','Private draft','Unpublished help content',false,'30000000-0000-4000-8000-000000000003');

insert into public.ticket_feedback(ticket_id,customer_id,rating,comment)
values
 ('a0000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001',5,'Synthetic positive feedback'),
 ('b0000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000002',2,'Synthetic private feedback');

insert into public.user_activity_sessions(user_id,session_id,current_path)
values
 ('10000000-0000-4000-8000-000000000001','80000000-0000-4000-8000-000000000008','/customer'),
 ('20000000-0000-4000-8000-000000000002','90000000-0000-4000-8000-000000000009','/customer');
insert into public.user_activity_events(user_id,session_id,event_type,path)
values
 ('10000000-0000-4000-8000-000000000001','80000000-0000-4000-8000-000000000008','page_view','/customer'),
 ('20000000-0000-4000-8000-000000000002','90000000-0000-4000-8000-000000000009','page_view','/customer');

-- Customer A sees only published knowledge, own feedback and own activity session.
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
do $$
begin
  if (select count(*) from public.knowledge_articles) <> 1 then
    raise exception 'customer must only see published knowledge articles';
  end if;
  if (select count(*) from public.ticket_feedback) <> 1 then
    raise exception 'customer can see another customer feedback';
  end if;
  if (select count(*) from public.user_activity_sessions) <> 1 then
    raise exception 'customer can see another user activity session';
  end if;
  if (select count(*) from public.user_activity_events) <> 0 then
    raise exception 'customer must not read admin-only activity events';
  end if;
  if (select count(*) from public.teams) <> 0
     or (select count(*) from public.team_members) <> 0 then
    raise exception 'customer can see staff team data';
  end if;
  if has_table_privilege(current_user,'public.ticket_comments','INSERT')
     or has_table_privilege(current_user,'public.knowledge_articles','UPDATE')
     or has_table_privilege(current_user,'public.ticket_feedback','INSERT') then
    raise exception 'customer has direct write access to staff-managed helpdesk tables';
  end if;
end;
$$;
rollback;

-- Staff can work the shared queue and access team, KB and feedback records.
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub','30000000-0000-4000-8000-000000000003',true);
do $$
begin
  if (select count(*) from public.teams) <> 1
     or (select count(*) from public.team_members) <> 1 then
    raise exception 'staff cannot view team configuration';
  end if;
  if (select count(*) from public.knowledge_articles) <> 2 then
    raise exception 'staff cannot view published and draft knowledge articles';
  end if;
  if (select count(*) from public.ticket_feedback) <> 2 then
    raise exception 'staff cannot view feedback across the support queue';
  end if;
  if (select count(*) from public.user_activity_sessions) <> 1 then
    raise exception 'non-admin staff must not read other users activity sessions';
  end if;
  if (select count(*) from public.user_activity_events) <> 0 then
    raise exception 'non-admin staff must not read admin-only activity events';
  end if;
  if has_table_privilege(current_user,'public.teams','INSERT')
     or has_table_privilege(current_user,'public.team_members','DELETE')
     or has_table_privilege(current_user,'public.knowledge_articles','UPDATE') then
    raise exception 'staff browser role has direct write access to privileged tables';
  end if;
end;
$$;
rollback;

-- Admin activity visibility is deliberately broader than agent visibility.
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub','40000000-0000-4000-8000-000000000004',true);
do $$
begin
  if (select count(*) from public.user_activity_sessions) <> 2
     or (select count(*) from public.user_activity_events) <> 2 then
    raise exception 'admin cannot view all activity telemetry';
  end if;
end;
$$;
rollback;

-- SLA deadlines and first-response attribution are enforced by database triggers.
insert into public.tickets(id,subject,message,created_by,priority,status)
values ('a1000000-0000-4000-8000-00000000000a','SLA regression ticket','Synthetic message for SLA trigger regression.','10000000-0000-4000-8000-000000000001','Critical','open');

do $$
declare created timestamptz; first_due timestamptz; resolution_due timestamptz;
begin
  select created_at,first_response_due_at,resolution_due_at
    into created,first_due,resolution_due
  from public.tickets where id='a1000000-0000-4000-8000-00000000000a';
  if first_due - created <> interval '15 minutes' then
    raise exception 'Critical first-response SLA must be 15 minutes';
  end if;
  if resolution_due - created <> interval '4 hours' then
    raise exception 'Critical resolution SLA must be 4 hours';
  end if;
end;
$$;

insert into public.ticket_comments(ticket_id,author_id,body,is_internal)
values ('a1000000-0000-4000-8000-00000000000a','10000000-0000-4000-8000-000000000001','Customer acknowledgement',false);
do $$
begin
  if (select first_responded_at from public.tickets where id='a1000000-0000-4000-8000-00000000000a') is not null then
    raise exception 'customer reply must not satisfy staff first-response SLA';
  end if;
end;
$$;

insert into public.ticket_comments(ticket_id,author_id,body,is_internal)
values ('a1000000-0000-4000-8000-00000000000a','30000000-0000-4000-8000-000000000003','Staff public response',false);
do $$
begin
  if (select first_responded_at from public.tickets where id='a1000000-0000-4000-8000-00000000000a') is null then
    raise exception 'staff public reply must satisfy first-response SLA';
  end if;
end;
$$;

update public.tickets set status='resolved'
where id='a1000000-0000-4000-8000-00000000000a';
do $$
begin
  if (select resolved_at from public.tickets where id='a1000000-0000-4000-8000-00000000000a') is null then
    raise exception 'resolved ticket must receive resolved_at timestamp';
  end if;
end;
$$;

select 'helpdesk tables, activity privacy, SLA triggers and write grants passed' as result;
