\set ON_ERROR_STOP on

do $$
declare
  test_user uuid := gen_random_uuid();
  request_number integer;
begin
  insert into auth.users(id, email, raw_user_meta_data)
  values (test_user, 'rate-limit-test-' || test_user::text || '@example.test', '{}'::jsonb);

  for request_number in 1..10 loop
    if not public.consume_ticket_submission_rate_limit(test_user, 10, 60) then
      raise exception 'request % should be allowed within the configured window', request_number;
    end if;
  end loop;

  if public.consume_ticket_submission_rate_limit(test_user, 10, 60) then
    raise exception 'the 11th request must be rate limited';
  end if;

  -- A short window verifies that the counter resets without waiting a full minute.
  perform pg_sleep(1.1);
  if not public.consume_ticket_submission_rate_limit(test_user, 10, 1) then
    raise exception 'expired rate-limit window should reset';
  end if;

  begin
    perform public.consume_ticket_submission_rate_limit(test_user, 0, 60);
    raise exception 'invalid rate-limit parameters must be rejected';
  exception when raise_exception then
    if sqlerrm = 'invalid rate-limit parameters must be rejected' then
      raise;
    end if;
  end;

  if has_table_privilege('anon', 'public.ticket_submission_rate_limits', 'SELECT')
     or has_table_privilege('authenticated', 'public.ticket_submission_rate_limits', 'SELECT') then
    raise exception 'browser roles must not read rate-limit counters';
  end if;
  if has_function_privilege('anon', 'public.consume_ticket_submission_rate_limit(uuid,integer,integer)', 'EXECUTE')
     or has_function_privilege('authenticated', 'public.consume_ticket_submission_rate_limit(uuid,integer,integer)', 'EXECUTE') then
    raise exception 'browser roles must not execute the rate-limit function';
  end if;
  if not has_function_privilege('service_role', 'public.consume_ticket_submission_rate_limit(uuid,integer,integer)', 'EXECUTE') then
    raise exception 'service_role must execute the rate-limit function';
  end if;
end;
$$;

select 'ticket submission rate-limit integration tests passed' as result;
