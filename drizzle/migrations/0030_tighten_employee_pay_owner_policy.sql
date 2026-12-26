DROP POLICY IF EXISTS "Business owner manages hourly pay" ON public.employee_pay;

CREATE POLICY "Business owner manages hourly pay" ON public.employee_pay FOR ALL TO authenticated
  USING ((select auth.uid()) = user_id)
  WITH CHECK (
    (select auth.uid()) = user_id
    AND EXISTS (
      select 1 from public.employees e
      where e.id = employee_pay.employee_id
        and e.user_id = (select auth.uid())
    )
  );