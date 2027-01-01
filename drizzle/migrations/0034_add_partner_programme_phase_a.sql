-- BookSuite partner programme, Phase A.

-- Admin or partner manager.
CREATE OR REPLACE FUNCTION public.can_manage_partners(_user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT public.has_role(_user_id, 'admin') OR public.has_role(_user_id, 'partner_manager')
$$;
REVOKE ALL ON FUNCTION public.can_manage_partners(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_manage_partners(uuid) TO authenticated, service_role;

-- On/off switch (one row, default off). Written by the server only.
CREATE TABLE public.partner_settings (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  live boolean NOT NULL DEFAULT false,
  updated_by uuid,
  updated_at timestamptz NOT NULL DEFAULT now()
);
REVOKE ALL ON public.partner_settings FROM anon, authenticated;
GRANT SELECT ON public.partner_settings TO authenticated;
GRANT ALL ON public.partner_settings TO service_role;
ALTER TABLE public.partner_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins view partner settings" ON public.partner_settings
  FOR SELECT TO authenticated USING ((select public.has_role((select auth.uid()), 'admin')));
INSERT INTO public.partner_settings (id, live) VALUES (true, false);

CREATE OR REPLACE FUNCTION public.partner_programme_live()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT COALESCE((SELECT live FROM public.partner_settings WHERE id), false)
$$;
REVOKE ALL ON FUNCTION public.partner_programme_live() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.partner_programme_live() TO anon, authenticated, service_role;

-- Partners. No user foreign key: rows are money records and outlive accounts.
CREATE TABLE public.partners (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL UNIQUE,
  kind text NOT NULL CHECK (kind IN ('business', 'creator')),
  code text NOT NULL UNIQUE CHECK (code ~ '^[A-Z0-9]{4,12}$'),
  status text NOT NULL CHECK (status IN ('pending', 'accepted', 'declined', 'closed')),
  tiktok text,
  instagram text,
  youtube text,
  follower_count integer CHECK (follower_count >= 0),
  niche text CHECK (char_length(niche) <= 80),
  note text CHECK (char_length(note) <= 500),
  applied_at timestamptz,
  decided_at timestamptz,
  decided_by uuid,
  demo_ends_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX partners_status_created_idx ON public.partners (status, created_at DESC);
REVOKE ALL ON public.partners FROM anon, authenticated;
GRANT SELECT ON public.partners TO authenticated;
GRANT ALL ON public.partners TO service_role;
ALTER TABLE public.partners ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Partners view own record, admins view all" ON public.partners
  FOR SELECT TO authenticated
  USING (user_id = (select auth.uid()) OR (select public.has_role((select auth.uid()), 'admin')));
CREATE TRIGGER partners_updated_at BEFORE UPDATE ON public.partners
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- One free demo per person, kept even if the account is deleted. Server only.
CREATE TABLE public.partner_demo_grants (
  email_hash text PRIMARY KEY,
  user_id uuid NOT NULL UNIQUE,
  granted_at timestamptz NOT NULL DEFAULT now(),
  ends_at timestamptz NOT NULL
);
REVOKE ALL ON public.partner_demo_grants FROM anon, authenticated;
GRANT ALL ON public.partner_demo_grants TO service_role;
ALTER TABLE public.partner_demo_grants ENABLE ROW LEVEL SECURITY;

-- Daily click counts, no visitor details. Server only.
CREATE TABLE public.partner_click_days (
  partner_id uuid NOT NULL REFERENCES public.partners(id) ON DELETE CASCADE,
  day date NOT NULL,
  clicks integer NOT NULL DEFAULT 0,
  PRIMARY KEY (partner_id, day)
);
REVOKE ALL ON public.partner_click_days FROM anon, authenticated;
GRANT ALL ON public.partner_click_days TO service_role;
ALTER TABLE public.partner_click_days ENABLE ROW LEVEL SECURITY;

-- Claimed referrals. Partners only ever get totals.
CREATE TABLE public.partner_referrals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  partner_id uuid NOT NULL REFERENCES public.partners(id),
  referred_user_id uuid NOT NULL UNIQUE,
  source text NOT NULL CHECK (source IN ('link', 'code')),
  stripe_customer_id text,
  claimed_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX partner_referrals_partner_idx ON public.partner_referrals (partner_id);
REVOKE ALL ON public.partner_referrals FROM anon, authenticated;
GRANT SELECT ON public.partner_referrals TO authenticated;
GRANT ALL ON public.partner_referrals TO service_role;
ALTER TABLE public.partner_referrals ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins view referrals" ON public.partner_referrals
  FOR SELECT TO authenticated USING ((select public.has_role((select auth.uid()), 'admin')));

-- Video submissions. Written by the server only.
CREATE TABLE public.partner_videos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  partner_id uuid NOT NULL REFERENCES public.partners(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  url text NOT NULL CHECK (url ~ '^https://' AND char_length(url) <= 500),
  platform text NOT NULL CHECK (platform IN ('tiktok', 'instagram', 'youtube')),
  status text NOT NULL DEFAULT 'waiting' CHECK (status IN ('waiting', 'approved', 'changes')),
  admin_note text CHECK (char_length(admin_note) <= 500),
  reviewed_at timestamptz,
  reviewed_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX partner_videos_partner_idx ON public.partner_videos (partner_id, created_at DESC);
CREATE INDEX partner_videos_user_idx ON public.partner_videos (user_id, created_at DESC);
REVOKE ALL ON public.partner_videos FROM anon, authenticated;
GRANT SELECT ON public.partner_videos TO authenticated;
GRANT ALL ON public.partner_videos TO service_role;
ALTER TABLE public.partner_videos ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Partners view own videos, managers view all" ON public.partner_videos
  FOR SELECT TO authenticated
  USING (user_id = (select auth.uid()) OR (select public.can_manage_partners((select auth.uid()))));

-- Demo accounts (future gift pack purchases must refuse these).
CREATE OR REPLACE FUNCTION public.is_demo_account(_user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.partners WHERE user_id = _user_id AND demo_ends_at > now())
$$;
REVOKE ALL ON FUNCTION public.is_demo_account(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.is_demo_account(uuid) TO service_role;

-- A paid or gift plan wins; otherwise a running demo counts as Platinum.
CREATE OR REPLACE FUNCTION public.get_active_tier(_user_id uuid)
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $function$
  SELECT COALESCE(
    (SELECT tier
       FROM public.subscriptions
      WHERE user_id = _user_id
        AND subscribed = true
        AND (current_period_end IS NULL OR current_period_end > now())
      ORDER BY created_at DESC
      LIMIT 1),
    CASE WHEN public.is_demo_account(_user_id) THEN 'platinum' END
  );
$function$;

CREATE OR REPLACE FUNCTION public.booking_fee_tier(_user_id uuid)
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $function$
  SELECT CASE
    WHEN s.tier IS NULL AND public.is_demo_account(_user_id) THEN 'platinum'
    WHEN s.tier IS NULL OR s.status = 'trialing' THEN 'silver'
    ELSE lower(s.tier)
  END
  FROM (SELECT NULL::int AS d) x
  LEFT JOIN LATERAL (
    SELECT tier, status FROM public.subscriptions
    WHERE user_id = _user_id AND subscribed = true
    ORDER BY created_at DESC LIMIT 1
  ) s ON true;
$function$;

CREATE OR REPLACE FUNCTION public.increment_partner_click(_code text)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  INSERT INTO public.partner_click_days (partner_id, day, clicks)
  SELECT p.id, (now() AT TIME ZONE 'Europe/London')::date, 1
    FROM public.partners p
   WHERE p.code = _code AND p.status = 'accepted' AND public.partner_programme_live()
  ON CONFLICT (partner_id, day) DO UPDATE SET clicks = public.partner_click_days.clicks + 1
$$;
REVOKE ALL ON FUNCTION public.increment_partner_click(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.increment_partner_click(text) TO service_role;

-- The signed-in partner's own totals.
CREATE OR REPLACE FUNCTION public.partner_stats()
RETURNS TABLE(clicks bigint, signups bigint)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT
    (SELECT COALESCE(sum(c.clicks), 0)::bigint FROM public.partner_click_days c WHERE c.partner_id = p.id),
    (SELECT count(*) FROM public.partner_referrals r WHERE r.partner_id = p.id)
  FROM public.partners p
  WHERE p.user_id = auth.uid()
$$;
REVOKE ALL ON FUNCTION public.partner_stats() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.partner_stats() TO authenticated, service_role;

-- Lists for admins and partner managers: sign-up counts only, no money.
CREATE OR REPLACE FUNCTION public.partner_admin_list(_status text, _limit integer DEFAULT 50, _offset integer DEFAULT 0)
RETURNS TABLE(
  id uuid, email text, display_name text, kind text, code text, status text,
  tiktok text, instagram text, youtube text, follower_count integer, niche text, note text,
  applied_at timestamptz, demo_ends_at timestamptz, created_at timestamptz,
  clicks bigint, signups bigint, total_count bigint
)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.can_manage_partners(auth.uid()) THEN
    RAISE EXCEPTION 'not authorized';
  END IF;
  RETURN QUERY
  SELECT p.id, u.email::text, pr.display_name, p.kind, p.code, p.status,
         p.tiktok, p.instagram, p.youtube, p.follower_count, p.niche, p.note,
         p.applied_at, p.demo_ends_at, p.created_at,
         (SELECT COALESCE(sum(c.clicks), 0)::bigint FROM public.partner_click_days c WHERE c.partner_id = p.id),
         (SELECT count(*) FROM public.partner_referrals r WHERE r.partner_id = p.id),
         count(*) OVER ()
    FROM public.partners p
    LEFT JOIN auth.users u ON u.id = p.user_id
    LEFT JOIN public.profiles pr ON pr.user_id = p.user_id
   WHERE p.status = _status
   ORDER BY p.created_at DESC, p.id
   LIMIT LEAST(GREATEST(_limit, 1), 200) OFFSET GREATEST(_offset, 0);
END;
$$;
REVOKE ALL ON FUNCTION public.partner_admin_list(text, integer, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.partner_admin_list(text, integer, integer) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.partner_admin_videos(_status text DEFAULT NULL, _limit integer DEFAULT 50, _offset integer DEFAULT 0)
RETURNS TABLE(
  id uuid, url text, platform text, status text, admin_note text, created_at timestamptz,
  email text, display_name text, code text, total_count bigint
)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.can_manage_partners(auth.uid()) THEN
    RAISE EXCEPTION 'not authorized';
  END IF;
  RETURN QUERY
  SELECT v.id, v.url, v.platform, v.status, v.admin_note, v.created_at,
         u.email::text, pr.display_name, p.code, count(*) OVER ()
    FROM public.partner_videos v
    JOIN public.partners p ON p.id = v.partner_id
    LEFT JOIN auth.users u ON u.id = p.user_id
    LEFT JOIN public.profiles pr ON pr.user_id = p.user_id
   WHERE _status IS NULL OR v.status = _status
   ORDER BY v.created_at DESC, v.id
   LIMIT LEAST(GREATEST(_limit, 1), 200) OFFSET GREATEST(_offset, 0);
END;
$$;
REVOKE ALL ON FUNCTION public.partner_admin_videos(text, integer, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.partner_admin_videos(text, integer, integer) TO authenticated, service_role;

-- Accept or decline a pending creator in one step. Returns the demo end date
-- when a demo was granted (never twice for the same person).
CREATE OR REPLACE FUNCTION public.decide_partner_application(
  _partner_id uuid, _accept boolean, _decided_by uuid, _email_hash text, _demo_days integer)
RETURNS timestamptz LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_user uuid;
  v_end timestamptz;
BEGIN
  UPDATE public.partners
     SET status = CASE WHEN _accept THEN 'accepted' ELSE 'declined' END,
         decided_at = now(), decided_by = _decided_by
   WHERE id = _partner_id AND status = 'pending' AND kind = 'creator'
  RETURNING user_id INTO v_user;
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'NOT_PENDING';
  END IF;
  IF _accept THEN
    INSERT INTO public.partner_demo_grants (email_hash, user_id, ends_at)
    VALUES (_email_hash, v_user, now() + make_interval(days => _demo_days))
    ON CONFLICT DO NOTHING
    RETURNING ends_at INTO v_end;
    IF v_end IS NOT NULL THEN
      UPDATE public.partners SET demo_ends_at = v_end WHERE id = _partner_id;
    END IF;
  END IF;
  RETURN v_end;
END;
$$;
REVOKE ALL ON FUNCTION public.decide_partner_application(uuid, boolean, uuid, text, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.decide_partner_application(uuid, boolean, uuid, text, integer) TO service_role;

-- Server-only helpers for giving the partner manager role by email.
CREATE OR REPLACE FUNCTION public.find_user_id_by_email(_email text)
RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT id FROM auth.users WHERE lower(email) = lower(trim(_email)) LIMIT 1
$$;
REVOKE ALL ON FUNCTION public.find_user_id_by_email(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.find_user_id_by_email(text) TO service_role;

CREATE OR REPLACE FUNCTION public.list_partner_managers()
RETURNS TABLE(user_id uuid, email text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT r.user_id, u.email::text
    FROM public.user_roles r JOIN auth.users u ON u.id = r.user_id
   WHERE r.role = 'partner_manager'
   ORDER BY u.email
$$;
REVOKE ALL ON FUNCTION public.list_partner_managers() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.list_partner_managers() TO service_role;