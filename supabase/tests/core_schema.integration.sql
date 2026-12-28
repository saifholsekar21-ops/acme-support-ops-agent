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
