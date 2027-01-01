ALTER TABLE public.gift_codes
  ADD COLUMN months integer NOT NULL DEFAULT 1 CHECK (months BETWEEN 1 AND 12),
  ADD COLUMN stripe_checkout_session_id text UNIQUE,
  ADD COLUMN stripe_payment_intent_id text,
  ADD COLUMN amount_minor integer CHECK (amount_minor >= 0),
  ADD COLUMN environment text CHECK (environment IN ('sandbox', 'live')),
  ADD COLUMN expires_at timestamptz,
  ADD COLUMN refunded_at timestamptz,
  ADD COLUMN stripe_refund_id text,
  ADD COLUMN applied_as text CHECK (applied_as IN ('access', 'credit')),
  ADD COLUMN ends_at timestamptz,
  ADD COLUMN stripe_credit_id text;
CREATE INDEX gift_codes_redeemed_by_idx ON public.gift_codes (redeemed_by);
CREATE INDEX gift_codes_payment_intent_idx ON public.gift_codes (stripe_payment_intent_id);

-- The monthly limit is for free codes only.
CREATE OR REPLACE FUNCTION public.enforce_gift_code_monthly_limit()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE
  v_count integer;
  v_month_start timestamptz := date_trunc('month', now());
BEGIN
  IF NEW.stripe_checkout_session_id IS NOT NULL THEN
    RETURN NEW;
  END IF;
  SELECT COUNT(*) INTO v_count
    FROM public.gift_codes
    WHERE created_by = NEW.created_by
      AND stripe_checkout_session_id IS NULL
      AND created_at >= v_month_start;
  IF v_count >= 5 THEN
    RAISE EXCEPTION 'TIER_LIMIT_GIFT_CODES: You can create up to 5 gift codes per month (used %)', v_count;
  END IF;
  RETURN NEW;
END;
$function$;

-- Is a redeemed gift still running for this person? (Older rows lasted 30 days.)
CREATE OR REPLACE FUNCTION public.gift_running(_user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.gift_codes
    WHERE redeemed_by = _user_id AND COALESCE(ends_at, redeemed_at + interval '30 days') > now()
  )
$$;
REVOKE ALL ON FUNCTION public.gift_running(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.gift_running(uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.redeem_gift_code(p_code text)
RETURNS TABLE(out_tier text, out_period_end timestamp with time zone)
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE
  v_uid uuid := auth.uid();
  v_email text := auth.jwt() ->> 'email';
  v_gc public.gift_codes%ROWTYPE;
  v_end timestamptz;
  v_bought boolean;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;
  -- One redemption at a time per person.
  PERFORM pg_advisory_xact_lock(hashtext('gift-redeem:' || v_uid::text));

  SELECT * INTO v_gc FROM public.gift_codes
    WHERE upper(gift_codes.code) = upper(p_code)
    FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'INVALID_CODE: That code is not valid';
  END IF;
  IF v_gc.refunded_at IS NOT NULL THEN
    RAISE EXCEPTION 'REFUNDED: This code has been refunded';
  END IF;
  IF v_gc.redeemed_at IS NOT NULL THEN
    RAISE EXCEPTION 'ALREADY_USED: This code has already been redeemed';
  END IF;
  IF v_gc.expires_at IS NOT NULL AND v_gc.expires_at <= now() THEN
    RAISE EXCEPTION 'EXPIRED: This code has expired';
  END IF;

  v_bought := v_gc.stripe_checkout_session_id IS NOT NULL;
  IF v_bought AND public.is_demo_account(v_uid) THEN
    RAISE EXCEPTION 'DEMO_RUNNING: Use this code after your demo ends';
  END IF;
  IF v_bought AND public.gift_running(v_uid) THEN
    RAISE EXCEPTION 'GIFT_RUNNING: You already have gift months running';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.subscriptions s
    WHERE s.user_id = v_uid
      AND s.subscribed = true
      AND (s.current_period_end IS NULL OR s.current_period_end > now())
  ) THEN
    RAISE EXCEPTION 'ACTIVE_SUBSCRIPTION: You already have an active subscription';
  END IF;

  v_end := now() + CASE WHEN v_bought THEN make_interval(months => v_gc.months) ELSE interval '30 days' END;

  UPDATE public.gift_codes
    SET redeemed_by = v_uid, redeemed_at = now(), applied_as = 'access', ends_at = v_end
    WHERE id = v_gc.id;

  INSERT INTO public.subscriptions (user_id, email, subscribed, status, tier, price_id, current_period_end, updated_at)
  VALUES (v_uid, v_email, true, 'active', v_gc.tier, 'gift_' || v_gc.tier, v_end, now())
  ON CONFLICT (user_id) DO UPDATE
    SET subscribed = true,
        status = 'active',
        stripe_subscription_id = NULL,
        trial_end = NULL,
        tier = EXCLUDED.tier,
        price_id = EXCLUDED.price_id,
        current_period_end = EXCLUDED.current_period_end,
        updated_at = now();

  out_tier := v_gc.tier;
  out_period_end := v_end;
  RETURN NEXT;
END;
$function$;

-- A paying subscriber takes a bought code as Stripe credit: claim it first.
CREATE OR REPLACE FUNCTION public.claim_gift_credit(_code_id uuid, _user_id uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('gift-redeem:' || _user_id::text));
  IF public.gift_running(_user_id) THEN
    RETURN false;
  END IF;
  UPDATE public.gift_codes
     SET redeemed_by = _user_id, redeemed_at = now(), applied_as = 'credit',
         ends_at = now() + make_interval(months => months)
   WHERE id = _code_id AND redeemed_at IS NULL AND refunded_at IS NULL
     AND (expires_at IS NULL OR expires_at > now()) AND stripe_checkout_session_id IS NOT NULL;
  RETURN FOUND;
END;
$$;
REVOKE ALL ON FUNCTION public.claim_gift_credit(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_gift_credit(uuid, uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.admin_gift_code_buyers()
RETURNS TABLE(code_id uuid, email text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'not authorized';
  END IF;
  RETURN QUERY
  SELECT g.id, u.email::text FROM public.gift_codes g
    JOIN auth.users u ON u.id = g.created_by
   WHERE g.stripe_checkout_session_id IS NOT NULL;
END;
$$;
REVOKE ALL ON FUNCTION public.admin_gift_code_buyers() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_gift_code_buyers() TO authenticated, service_role;
