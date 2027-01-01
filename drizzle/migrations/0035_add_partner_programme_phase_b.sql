ALTER TABLE public.partners
  ADD COLUMN stripe_account_id text,
  ADD COLUMN stripe_account_env text CHECK (stripe_account_env IN ('sandbox', 'live'));

-- One payout per partner per month. Money records: server writes only.
CREATE TABLE public.partner_payouts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  partner_id uuid NOT NULL REFERENCES public.partners(id),
  period text NOT NULL CHECK (period ~ '^\d{4}-\d{2}$'),
  environment text NOT NULL CHECK (environment IN ('sandbox', 'live')),
  amount_minor integer NOT NULL CHECK (amount_minor > 0),
  status text NOT NULL DEFAULT 'processing' CHECK (status IN ('processing', 'paid', 'failed')),
  stripe_destination text,
  stripe_transfer_id text UNIQUE,
  error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  paid_at timestamptz,
  UNIQUE (partner_id, period)
);
CREATE INDEX partner_payouts_status_idx ON public.partner_payouts (status, created_at);

CREATE TABLE public.partner_commissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  partner_id uuid NOT NULL REFERENCES public.partners(id),
  referral_id uuid NOT NULL REFERENCES public.partner_referrals(id),
  referred_user_id uuid NOT NULL,
  stripe_invoice_id text NOT NULL UNIQUE,
  environment text NOT NULL CHECK (environment IN ('sandbox', 'live')),
  month_key text NOT NULL,
  billing_interval text NOT NULL CHECK (billing_interval IN ('month', 'year')),
  months integer NOT NULL CHECK (months BETWEEN 1 AND 12),
  base_minor integer NOT NULL CHECK (base_minor > 0),
  amount_minor integer NOT NULL CHECK (amount_minor > 0),
  status text NOT NULL CHECK (status IN ('pending', 'cleared', 'paid', 'reversed')),
  paid_at timestamptz NOT NULL,
  clears_at timestamptz NOT NULL,
  reversed_at timestamptz,
  reversed_reason text,
  payout_id uuid REFERENCES public.partner_payouts(id),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX partner_commissions_partner_idx ON public.partner_commissions (partner_id, status);
CREATE INDEX partner_commissions_referral_idx ON public.partner_commissions (referral_id);
CREATE INDEX partner_commissions_status_idx ON public.partner_commissions (status, clears_at);
CREATE INDEX partner_commissions_payout_idx ON public.partner_commissions (payout_id);

REVOKE ALL ON public.partner_commissions FROM anon, authenticated;
GRANT SELECT ON public.partner_commissions TO authenticated;
GRANT ALL ON public.partner_commissions TO service_role;
ALTER TABLE public.partner_commissions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins view commissions" ON public.partner_commissions
  FOR SELECT TO authenticated USING ((select public.has_role((select auth.uid()), 'admin')));

-- Partners read their own history, without the internal error or Stripe ids.
REVOKE ALL ON public.partner_payouts FROM anon, authenticated;
GRANT SELECT (id, partner_id, period, amount_minor, status, created_at, paid_at) ON public.partner_payouts TO authenticated;
GRANT ALL ON public.partner_payouts TO service_role;
ALTER TABLE public.partner_payouts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Partners view own payouts, admins view all" ON public.partner_payouts
  FOR SELECT TO authenticated
  USING (
    (select public.has_role((select auth.uid()), 'admin'))
    OR EXISTS (SELECT 1 FROM public.partners p WHERE p.id = partner_id AND p.user_id = (select auth.uid()))
  );

-- Creates this month's payout and attaches the cleared commissions in one step.
CREATE OR REPLACE FUNCTION public.reserve_partner_payout(_partner_id uuid, _period text, _env text, _min_minor integer)
RETURNS TABLE(payout_id uuid, total_minor integer)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_id uuid;
  v_sum integer;
BEGIN
  PERFORM 1 FROM public.partners p WHERE p.id = _partner_id AND p.status = 'accepted' FOR UPDATE;
  IF NOT FOUND THEN RETURN; END IF;
  SELECT COALESCE(sum(c.amount_minor), 0) INTO v_sum FROM public.partner_commissions c
   WHERE c.partner_id = _partner_id AND c.environment = _env AND c.status = 'cleared' AND c.payout_id IS NULL;
  IF v_sum < GREATEST(_min_minor, 1) THEN RETURN; END IF;
  INSERT INTO public.partner_payouts (partner_id, period, environment, amount_minor)
  VALUES (_partner_id, _period, _env, v_sum)
  ON CONFLICT (partner_id, period) DO NOTHING
  RETURNING id INTO v_id;
  IF v_id IS NULL THEN RETURN; END IF;
  UPDATE public.partner_commissions c SET payout_id = v_id
   WHERE c.partner_id = _partner_id AND c.environment = _env AND c.status = 'cleared' AND c.payout_id IS NULL;
  -- The total is exactly what was attached.
  SELECT sum(c.amount_minor) INTO v_sum FROM public.partner_commissions c WHERE c.payout_id = v_id;
  UPDATE public.partner_payouts p SET amount_minor = v_sum WHERE p.id = v_id;
  RETURN QUERY SELECT v_id, v_sum;
END;
$$;

CREATE OR REPLACE FUNCTION public.finish_partner_payout(_payout_id uuid, _transfer_id text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  UPDATE public.partner_payouts
     SET status = 'paid', stripe_transfer_id = _transfer_id, error = NULL, paid_at = now(), updated_at = now()
   WHERE id = _payout_id AND status = 'processing';
  IF FOUND THEN
    UPDATE public.partner_commissions SET status = 'paid' WHERE payout_id = _payout_id;
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.fail_partner_payout(_payout_id uuid, _error text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  UPDATE public.partner_payouts
     SET status = 'failed', error = left(_error, 300), updated_at = now()
   WHERE id = _payout_id AND status = 'processing';
  IF FOUND THEN
    UPDATE public.partner_commissions SET payout_id = NULL WHERE payout_id = _payout_id;
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.reserve_partner_payout(uuid, text, text, integer) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.finish_partner_payout(uuid, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.fail_partner_payout(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reserve_partner_payout(uuid, text, text, integer) TO service_role;
GRANT EXECUTE ON FUNCTION public.finish_partner_payout(uuid, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.fail_partner_payout(uuid, text) TO service_role;

-- The signed-in partner's own money totals.
CREATE OR REPLACE FUNCTION public.partner_money()
RETURNS TABLE(earned bigint, pending bigint, cleared bigint, paid bigint, paying_businesses bigint)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT
    COALESCE(sum(c.amount_minor) FILTER (WHERE c.status <> 'reversed'), 0)::bigint,
    COALESCE(sum(c.amount_minor) FILTER (WHERE c.status = 'pending'), 0)::bigint,
    COALESCE(sum(c.amount_minor) FILTER (WHERE c.status = 'cleared'), 0)::bigint,
    COALESCE(sum(c.amount_minor) FILTER (WHERE c.status = 'paid'), 0)::bigint,
    count(DISTINCT c.referred_user_id) FILTER (WHERE c.status <> 'reversed')
  FROM public.partners p
  LEFT JOIN public.partner_commissions c ON c.partner_id = p.id
  WHERE p.user_id = auth.uid()
$$;
REVOKE ALL ON FUNCTION public.partner_money() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.partner_money() TO authenticated, service_role;

-- Money views for full admins only (not partner managers).
CREATE OR REPLACE FUNCTION public.partner_admin_money_totals()
RETURNS TABLE(pending bigint, cleared bigint, paid bigint, reversed bigint, failed_payouts bigint)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'not authorized';
  END IF;
  RETURN QUERY
  SELECT
    COALESCE(sum(c.amount_minor) FILTER (WHERE c.status = 'pending'), 0)::bigint,
    COALESCE(sum(c.amount_minor) FILTER (WHERE c.status = 'cleared'), 0)::bigint,
    COALESCE(sum(c.amount_minor) FILTER (WHERE c.status = 'paid'), 0)::bigint,
    COALESCE(sum(c.amount_minor) FILTER (WHERE c.status = 'reversed'), 0)::bigint,
    (SELECT count(*) FROM public.partner_payouts x WHERE x.status = 'failed')
  FROM public.partner_commissions c;
END;
$$;

CREATE OR REPLACE FUNCTION public.partner_admin_commissions(_limit integer DEFAULT 50, _offset integer DEFAULT 0)
RETURNS TABLE(
  id uuid, partner_email text, code text, business_name text, base_minor integer, amount_minor integer,
  status text, paid_at timestamptz, clears_at timestamptz, reversed_reason text, total_count bigint
)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'not authorized';
  END IF;
  RETURN QUERY
  SELECT c.id, u.email::text, p.code, b.business_name, c.base_minor, c.amount_minor,
         c.status, c.paid_at, c.clears_at, c.reversed_reason, count(*) OVER ()
    FROM public.partner_commissions c
    JOIN public.partners p ON p.id = c.partner_id
    LEFT JOIN auth.users u ON u.id = p.user_id
    LEFT JOIN public.business_settings b ON b.user_id = c.referred_user_id
   ORDER BY c.paid_at DESC, c.id
   LIMIT LEAST(GREATEST(_limit, 1), 200) OFFSET GREATEST(_offset, 0);
END;
$$;

CREATE OR REPLACE FUNCTION public.partner_admin_payouts(_limit integer DEFAULT 50, _offset integer DEFAULT 0)
RETURNS TABLE(
  id uuid, partner_email text, code text, period text, amount_minor integer, status text, error text,
  paid_at timestamptz, total_count bigint
)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'not authorized';
  END IF;
  RETURN QUERY
  SELECT x.id, u.email::text, p.code, x.period, x.amount_minor, x.status, x.error, x.paid_at, count(*) OVER ()
    FROM public.partner_payouts x
    JOIN public.partners p ON p.id = x.partner_id
    LEFT JOIN auth.users u ON u.id = p.user_id
   ORDER BY x.created_at DESC, x.id
   LIMIT LEAST(GREATEST(_limit, 1), 200) OFFSET GREATEST(_offset, 0);
END;
$$;

REVOKE ALL ON FUNCTION public.partner_admin_money_totals() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.partner_admin_commissions(integer, integer) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.partner_admin_payouts(integer, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.partner_admin_money_totals() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.partner_admin_commissions(integer, integer) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.partner_admin_payouts(integer, integer) TO authenticated, service_role;
