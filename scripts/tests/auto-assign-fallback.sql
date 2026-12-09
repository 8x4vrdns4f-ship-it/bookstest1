-- Rollback-only regression test. bookings.user_id references auth.users, so
-- use a transaction-local booking table and a copy of the installed trigger.
-- Availability and all staff/settings/resource fixtures use real tables.
BEGIN;
DO $test$
DECLARE
  owner_id uuid := gen_random_uuid();
  usual_id uuid := gen_random_uuid();
  cover_id uuid := gen_random_uuid();
  unlinked_id uuid := gen_random_uuid();
  table_id uuid := gen_random_uuid();
  result_id uuid;
  definition text;
BEGIN
  PERFORM set_config('request.jwt.claims', '{"role":"service_role"}', true);
  CREATE TEMP TABLE fallback_bookings (LIKE public.bookings INCLUDING DEFAULTS) ON COMMIT DROP;
  SELECT pg_get_functiondef('public.auto_assign_booking()'::regprocedure) INTO definition;
  definition := replace(definition, 'public.auto_assign_booking()', 'pg_temp.auto_assign_booking_copy()');
  definition := replace(definition, 'public.bookings', 'pg_temp.fallback_bookings');
  EXECUTE definition;
  CREATE TRIGGER fallback_test BEFORE INSERT ON fallback_bookings
    FOR EACH ROW EXECUTE FUNCTION pg_temp.auto_assign_booking_copy();

  INSERT INTO public.business_settings(user_id, auto_assign_mode)
    VALUES(owner_id, 'resource');
  INSERT INTO public.subscriptions(user_id,email,subscribed,tier,current_period_end,status)
    VALUES(owner_id,'fallback-qa@example.invalid',true,'platinum',now()+interval '1 day','active');
  INSERT INTO public.employees(id,user_id,name,email,created_at) VALUES
    (usual_id,owner_id,'Fallback QA usual','usual@example.invalid',now()),
    (cover_id,owner_id,'Fallback QA cover','cover@example.invalid',now()),
    (unlinked_id,owner_id,'Fallback QA no tables','unlinked@example.invalid',now()-interval '1 day');
  INSERT INTO public.resources(id,user_id,name,default_employee_id) VALUES
    (table_id,owner_id,'Fallback QA table 1',usual_id),
    (gen_random_uuid(),owner_id,'Fallback QA table 2',cover_id);
  INSERT INTO public.employee_shifts(user_id,employee_id,shift_date,start_time,end_time) VALUES
    (owner_id,cover_id,'2026-12-10','09:00','17:00'),
    (owner_id,unlinked_id,'2026-12-10','09:00','17:00');

  -- (i) Default false: off-duty usual person leaves the booking unassigned.
  IF (SELECT auto_assign_fallback FROM public.business_settings WHERE user_id=owner_id) IS DISTINCT FROM false THEN
    RAISE EXCEPTION 'FAIL i: fallback must default false';
  END IF;
  INSERT INTO fallback_bookings(user_id,client_name,service,booking_date,booking_time,duration_minutes,resource_id)
    VALUES(owner_id,'QA i','QA','2026-12-10','10:00',60,table_id) RETURNING assigned_employee_id INTO result_id;
  IF result_id IS NOT NULL THEN RAISE EXCEPTION 'FAIL i: expected unassigned'; END IF;
  RAISE NOTICE 'PASS i: fallback off leaves booking unassigned';

  -- (ii) Enable cover: another on-shift table person receives the booking.
  UPDATE public.business_settings SET auto_assign_fallback=true WHERE user_id=owner_id;
  INSERT INTO fallback_bookings(user_id,client_name,service,booking_date,booking_time,duration_minutes,resource_id)
    VALUES(owner_id,'QA ii','QA','2026-12-10','10:00',60,table_id) RETURNING assigned_employee_id INTO result_id;
  IF result_id IS DISTINCT FROM cover_id THEN RAISE EXCEPTION 'FAIL ii: expected table cover'; END IF;
  RAISE NOTICE 'PASS ii: fallback on assigns on-shift table cover';

  -- (iii) Usual person retains priority even with a higher booking count.
  INSERT INTO public.employee_shifts(user_id,employee_id,shift_date,start_time,end_time)
    VALUES(owner_id,usual_id,'2026-12-10','09:00','17:00');
  INSERT INTO fallback_bookings(user_id,client_name,service,booking_date,booking_time,assigned_employee_id)
    SELECT owner_id,'QA load','QA','2026-12-10','09:00',usual_id FROM generate_series(1,3);
  INSERT INTO fallback_bookings(user_id,client_name,service,booking_date,booking_time,duration_minutes,resource_id)
    VALUES(owner_id,'QA iii','QA','2026-12-10','10:00',60,table_id) RETURNING assigned_employee_id INTO result_id;
  IF result_id IS DISTINCT FROM usual_id THEN RAISE EXCEPTION 'FAIL iii: expected usual person'; END IF;
  RAISE NOTICE 'PASS iii: on-shift usual person retains assignment';

  -- (iv) Only the employee with no tables is on shift: never pick them.
  INSERT INTO public.employee_shifts(user_id,employee_id,shift_date,start_time,end_time)
    VALUES(owner_id,unlinked_id,'2026-12-11','09:00','17:00');
  INSERT INTO fallback_bookings(user_id,client_name,service,booking_date,booking_time,duration_minutes,resource_id)
    VALUES(owner_id,'QA iv','QA','2026-12-11','10:00',60,table_id) RETURNING assigned_employee_id INTO result_id;
  IF result_id IS NOT NULL THEN RAISE EXCEPTION 'FAIL iv: employee without tables was selected'; END IF;
  RAISE NOTICE 'PASS iv: employee with no tables is never selected';

  -- Cover picks the lowest daily load, ignoring cancelled/declined bookings.
  INSERT INTO fallback_bookings(user_id,client_name,service,booking_date,booking_time,status,assigned_employee_id)
    SELECT owner_id,'QA ignored','QA','2026-12-10','09:00','cancelled',cover_id FROM generate_series(1,5);
  INSERT INTO fallback_bookings(user_id,client_name,service,booking_date,booking_time,status,assigned_employee_id)
    SELECT owner_id,'QA ignored','QA','2026-12-10','09:00','declined',cover_id FROM generate_series(1,5);
  INSERT INTO fallback_bookings(user_id,client_name,service,booking_date,booking_time,duration_minutes)
    VALUES(owner_id,'QA load choice','QA','2026-12-10','10:00',60) RETURNING assigned_employee_id INTO result_id;
  IF result_id IS DISTINCT FROM cover_id THEN RAISE EXCEPTION 'FAIL: fewest active daily bookings'; END IF;

  UPDATE public.business_settings SET auto_assign_mode='off' WHERE user_id=owner_id;
  INSERT INTO fallback_bookings(user_id,client_name,service,booking_date,booking_time,duration_minutes)
    VALUES(owner_id,'QA off','QA','2026-12-10','10:00',60) RETURNING assigned_employee_id INTO result_id;
  IF result_id IS NOT NULL THEN RAISE EXCEPTION 'FAIL: off mode must not assign'; END IF;
  INSERT INTO fallback_bookings(user_id,client_name,service,booking_date,booking_time,duration_minutes,assigned_employee_id)
    VALUES(owner_id,'QA manual','QA','2026-12-10','10:00',60,unlinked_id) RETURNING assigned_employee_id INTO result_id;
  IF result_id IS DISTINCT FROM unlinked_id THEN RAISE EXCEPTION 'FAIL: manual assignment must be preserved'; END IF;
  RAISE NOTICE 'PASS: load ordering, off mode and manual assignment';
END;
$test$;
ROLLBACK;
