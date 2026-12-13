ALTER TABLE public.employee_shifts
  ADD COLUMN break_minutes integer NOT NULL DEFAULT 0,
  ADD CONSTRAINT employee_shifts_break_minutes_check CHECK (break_minutes >= 0 AND break_minutes < 480);

ALTER TABLE public.employee_schedules
  ADD COLUMN break_minutes integer NOT NULL DEFAULT 0,
  ADD CONSTRAINT employee_schedules_break_minutes_check CHECK (break_minutes >= 0 AND break_minutes < 480);

CREATE TABLE public.employee_pay (
  employee_id uuid PRIMARY KEY REFERENCES public.employees(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  hourly_rate numeric(8,2) NOT NULL CHECK (hourly_rate >= 0),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX employee_pay_user_id_idx ON public.employee_pay (user_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.employee_pay TO authenticated;
GRANT ALL ON public.employee_pay TO service_role;
ALTER TABLE public.employee_pay ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Business owner manages hourly pay" ON public.employee_pay FOR ALL TO authenticated
  USING (user_id = (select auth.uid()))
  WITH CHECK (user_id = (select auth.uid()));
CREATE TRIGGER update_employee_pay_updated_at BEFORE UPDATE ON public.employee_pay
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE OR REPLACE FUNCTION public.apply_employee_schedule(_employee_id uuid, _from date DEFAULT CURRENT_DATE, _replace boolean DEFAULT true)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE s public.employee_schedules; v_start date; v_end date := CURRENT_DATE + 84; n integer;
BEGIN
  SELECT * INTO s FROM public.employee_schedules WHERE employee_id = _employee_id;
  IF auth.uid() IS NOT NULL AND NOT public.has_company_permission(auth.uid(),
       COALESCE(s.user_id, (SELECT user_id FROM public.employees WHERE id = _employee_id)), 'manage_settings') THEN
    RAISE EXCEPTION 'Not allowed';
  END IF;
  IF _replace THEN
    DELETE FROM public.employee_shifts WHERE employee_id = _employee_id AND shift_date >= GREATEST(_from, CURRENT_DATE) AND NOT is_override;
  END IF;
  IF s.id IS NULL THEN RETURN 0; END IF;
  v_start := GREATEST(_from, s.effective_from, CURRENT_DATE);
  INSERT INTO public.employee_shifts (user_id, employee_id, shift_date, start_time, end_time, break_minutes, is_override)
  SELECT s.user_id, s.employee_id, d::date, s.start_time, s.end_time, s.break_minutes, false
  FROM generate_series(v_start, v_end, interval '1 day') d
  WHERE EXTRACT(DOW FROM d)::int = ANY(s.weekdays)
    AND NOT EXISTS (SELECT 1 FROM public.employee_shift_skips k WHERE k.employee_id = s.employee_id AND k.skip_date = d::date)
  ON CONFLICT (employee_id, shift_date) DO NOTHING;
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN n;
END $$;