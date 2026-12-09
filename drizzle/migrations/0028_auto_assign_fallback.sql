ALTER TABLE public.business_settings ADD COLUMN auto_assign_fallback boolean NOT NULL DEFAULT false;

CREATE OR REPLACE FUNCTION public.auto_assign_booking()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE _mode text; _emp uuid; _fallback boolean;
BEGIN
  IF NEW.assigned_employee_id IS NOT NULL THEN RETURN NEW; END IF;
  SELECT auto_assign_mode, auto_assign_fallback INTO _mode, _fallback FROM public.business_settings WHERE user_id = NEW.user_id;
  IF _mode = 'resource' AND NEW.resource_id IS NOT NULL THEN
    SELECT r.default_employee_id INTO _emp FROM public.resources r
     WHERE r.id = NEW.resource_id AND r.user_id = NEW.user_id;
    IF _emp IS NOT NULL AND public.employee_available_at(_emp, NEW.booking_date, NEW.booking_time, NEW.duration_minutes) THEN
      NEW.assigned_employee_id := _emp;
    END IF;
  ELSIF _mode = 'service' AND NEW.service_id IS NOT NULL THEN
    SELECT se.employee_id INTO _emp FROM public.service_employees se
     WHERE se.service_id = NEW.service_id AND se.user_id = NEW.user_id
       AND public.employee_available_at(se.employee_id, NEW.booking_date, NEW.booking_time, NEW.duration_minutes)
     ORDER BY (SELECT count(*) FROM public.bookings b WHERE b.assigned_employee_id = se.employee_id
                 AND b.booking_date = NEW.booking_date AND b.status NOT IN ('cancelled','declined')), se.created_at
     LIMIT 1;
    IF _emp IS NOT NULL THEN NEW.assigned_employee_id := _emp; END IF;
  END IF;
  IF NEW.assigned_employee_id IS NULL AND _fallback = true AND _mode IN ('resource','service') THEN
    SELECT e.id INTO _emp FROM public.employees e
     WHERE e.user_id = NEW.user_id
       AND (
         (_mode = 'resource' AND EXISTS (
           SELECT 1 FROM public.resources r
           WHERE r.user_id = NEW.user_id AND r.default_employee_id = e.id
         ))
         OR (_mode = 'service' AND EXISTS (
           SELECT 1 FROM public.service_employees se
           WHERE se.user_id = NEW.user_id AND se.employee_id = e.id
         ))
       )
       AND public.employee_available_at(e.id, NEW.booking_date, NEW.booking_time, NEW.duration_minutes)
     ORDER BY (SELECT count(*) FROM public.bookings b WHERE b.assigned_employee_id = e.id
                 AND b.booking_date = NEW.booking_date AND b.status NOT IN ('cancelled','declined')), e.created_at
     LIMIT 1;
    IF _emp IS NOT NULL THEN NEW.assigned_employee_id := _emp; END IF;
  END IF;
  RETURN NEW;
END;
$function$;