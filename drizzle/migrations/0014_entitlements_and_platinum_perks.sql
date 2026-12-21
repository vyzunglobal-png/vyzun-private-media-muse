CREATE OR REPLACE FUNCTION public.active_plan(_user uuid) RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT s.plan FROM public.subscriptions s
  WHERE s.user_id = _user AND s.state IN ('active', 'trialing') AND (s.current_period_end IS NULL OR s.current_period_end > now())
  ORDER BY (s.plan = 'prime_creator') DESC LIMIT 1
$$;
REVOKE ALL ON FUNCTION public.active_plan(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.active_plan(uuid) TO authenticated, service_role;
CREATE INDEX IF NOT EXISTS subscriptions_user_state_idx ON public.subscriptions (user_id, state);

CREATE TABLE public.creator_frames (
  user_id uuid PRIMARY KEY,
  frame text NOT NULL CHECK (frame IN ('aurora', 'gold', 'neon')),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.creator_frames TO authenticated;
GRANT ALL ON public.creator_frames TO service_role;
ALTER TABLE public.creator_frames ENABLE ROW LEVEL SECURITY;
CREATE POLICY "creator frame owner read" ON public.creator_frames FOR SELECT TO authenticated USING (user_id = (select auth.uid()));

CREATE FUNCTION public.set_creator_frame(_frame text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _me uuid := auth.uid();
BEGIN
  IF _me IS NULL THEN RAISE EXCEPTION 'not_signed_in'; END IF;
  IF public.active_plan(_me) IS DISTINCT FROM 'prime_creator' THEN RAISE EXCEPTION 'creator_plan_required'; END IF;
  IF coalesce(_frame, '') = '' THEN
    DELETE FROM public.creator_frames WHERE user_id = _me;
  ELSE
    INSERT INTO public.creator_frames (user_id, frame) VALUES (_me, _frame)
    ON CONFLICT (user_id) DO UPDATE SET frame = EXCLUDED.frame, updated_at = now();
  END IF;
END $$;
REVOKE ALL ON FUNCTION public.set_creator_frame(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_creator_frame(text) TO authenticated;

CREATE FUNCTION public.public_perks(_ids uuid[]) RETURNS TABLE (user_id uuid, plan text, frame text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT u.id, a.plan, CASE WHEN a.plan = 'prime_creator' THEN f.frame END
  FROM (SELECT DISTINCT id FROM unnest(_ids[1:200]) AS t(id)) u
  CROSS JOIN LATERAL (SELECT public.active_plan(u.id) AS plan) a
  LEFT JOIN public.creator_frames f ON f.user_id = u.id
  WHERE a.plan IS NOT NULL
$$;
REVOKE ALL ON FUNCTION public.public_perks(uuid[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.public_perks(uuid[]) TO anon, authenticated, service_role;

CREATE TABLE public.spotlight_credit_uses (
  user_id uuid NOT NULL,
  month date NOT NULL,
  pin_id uuid,
  used_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, month)
);
GRANT SELECT ON public.spotlight_credit_uses TO authenticated;
GRANT ALL ON public.spotlight_credit_uses TO service_role;
ALTER TABLE public.spotlight_credit_uses ENABLE ROW LEVEL SECURITY;
CREATE POLICY "spotlight credit owner read" ON public.spotlight_credit_uses FOR SELECT TO authenticated USING (user_id = (select auth.uid()));

CREATE TABLE public.campus_spotlights (
  pin_id uuid PRIMARY KEY REFERENCES public.campus_pins(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  tier text NOT NULL DEFAULT 'credit' CHECK (tier IN ('credit', 'standard', 'pro', 'takeover')),
  ends_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX campus_spotlights_user_idx ON public.campus_spotlights (user_id);
CREATE INDEX campus_spotlights_ends_idx ON public.campus_spotlights (ends_at);
GRANT SELECT ON public.campus_spotlights TO anon, authenticated;
GRANT ALL ON public.campus_spotlights TO service_role;
ALTER TABLE public.campus_spotlights ENABLE ROW LEVEL SECURITY;
CREATE POLICY "spotlights read active" ON public.campus_spotlights FOR SELECT TO anon, authenticated USING (ends_at > now());

CREATE TABLE public.campus_pin_stats (
  pin_id uuid PRIMARY KEY REFERENCES public.campus_pins(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  views integer NOT NULL DEFAULT 0,
  taps integer NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX campus_pin_stats_user_idx ON public.campus_pin_stats (user_id);
GRANT ALL ON public.campus_pin_stats TO service_role;
ALTER TABLE public.campus_pin_stats ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.campus_pins DROP CONSTRAINT campus_pins_user_id_key;
CREATE INDEX campus_pins_user_idx ON public.campus_pins (user_id, expires_at DESC);

CREATE OR REPLACE FUNCTION public.campus_pin_window()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
DECLARE
  _plan text := public.active_plan(NEW.user_id);
  _limit integer := CASE WHEN _plan = 'prime_creator' THEN 3 ELSE 1 END;
BEGIN
  NEW.created_at := now();
  NEW.expires_at := now() + CASE WHEN _plan IS NULL THEN interval '24 hours' ELSE interval '48 hours' END;
  IF auth.uid() IS NOT NULL THEN
    IF TG_OP = 'INSERT' THEN NEW.glow := false; ELSE NEW.glow := OLD.glow; END IF;
  END IF;
  IF TG_OP = 'INSERT' THEN
    PERFORM pg_advisory_xact_lock(hashtextextended(NEW.user_id::text, 42));
    IF (SELECT count(*) FROM public.campus_pins WHERE user_id = NEW.user_id AND expires_at > now()) >= _limit THEN
      RAISE EXCEPTION 'pin_limit';
    END IF;
  END IF;
  RETURN NEW;
END $$;

DROP FUNCTION public.save_campus_pin(text, text, double precision, double precision, integer, text);
CREATE FUNCTION public.save_campus_pin(_emoji text, _note text, _lat double precision, _lng double precision, _hint_price_cents integer DEFAULT NULL, _hint text DEFAULT NULL, _pin_id uuid DEFAULT NULL)
RETURNS uuid LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
DECLARE
  _me uuid := auth.uid();
  _pin uuid;
  _live integer;
  _limit integer;
  _text text := nullif(btrim(coalesce(_hint, '')), '');
  _price integer := CASE WHEN nullif(btrim(coalesce(_hint, '')), '') IS NULL THEN NULL ELSE _hint_price_cents END;
BEGIN
  IF _me IS NULL THEN RAISE EXCEPTION 'not_signed_in'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(_me::text, 42));
  DELETE FROM public.campus_pins WHERE user_id = _me AND expires_at <= now();
  _limit := CASE WHEN public.active_plan(_me) = 'prime_creator' THEN 3 ELSE 1 END;
  IF _pin_id IS NOT NULL THEN
    SELECT id INTO _pin FROM public.campus_pins WHERE id = _pin_id AND user_id = _me;
    IF _pin IS NULL THEN RAISE EXCEPTION 'pin_not_found'; END IF;
  ELSE
    SELECT count(*) INTO _live FROM public.campus_pins WHERE user_id = _me;
    IF _live >= _limit THEN
      IF _limit > 1 THEN RAISE EXCEPTION 'pin_limit'; END IF;
      SELECT id INTO _pin FROM public.campus_pins WHERE user_id = _me ORDER BY created_at DESC LIMIT 1;
    END IF;
  END IF;
  IF _pin IS NULL THEN
    INSERT INTO public.campus_pins (user_id, emoji, note, lat, lng, hint_price_cents)
    VALUES (_me, _emoji, left(coalesce(_note, ''), 80), _lat, _lng, _price)
    RETURNING id INTO _pin;
  ELSE
    UPDATE public.campus_pins SET emoji = _emoji, note = left(coalesce(_note, ''), 80), lat = _lat, lng = _lng, hint_price_cents = _price WHERE id = _pin;
  END IF;
  IF _price IS NULL THEN
    DELETE FROM public.campus_pin_hints WHERE pin_id = _pin;
  ELSE
    INSERT INTO public.campus_pin_hints (pin_id, user_id, hint) VALUES (_pin, _me, left(_text, 120))
    ON CONFLICT (pin_id) DO UPDATE SET hint = EXCLUDED.hint, updated_at = now();
  END IF;
  RETURN _pin;
END $$;
REVOKE ALL ON FUNCTION public.save_campus_pin(text, text, double precision, double precision, integer, text, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_campus_pin(text, text, double precision, double precision, integer, text, uuid) TO authenticated;

CREATE FUNCTION public.use_spotlight_credit(_pin uuid) RETURNS timestamptz
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _me uuid := auth.uid(); _ends timestamptz := now() + interval '24 hours';
BEGIN
  IF _me IS NULL THEN RAISE EXCEPTION 'not_signed_in'; END IF;
  IF public.active_plan(_me) IS DISTINCT FROM 'prime_creator' THEN RAISE EXCEPTION 'creator_plan_required'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.campus_pins WHERE id = _pin AND user_id = _me AND expires_at > now()) THEN RAISE EXCEPTION 'pin_not_found'; END IF;
  INSERT INTO public.spotlight_credit_uses (user_id, month, pin_id)
  VALUES (_me, date_trunc('month', now() AT TIME ZONE 'utc')::date, _pin) ON CONFLICT DO NOTHING;
  IF NOT FOUND THEN RAISE EXCEPTION 'credit_used'; END IF;
  INSERT INTO public.campus_spotlights (pin_id, user_id, tier, ends_at) VALUES (_pin, _me, 'credit', _ends)
  ON CONFLICT (pin_id) DO UPDATE SET ends_at = greatest(public.campus_spotlights.ends_at, now()) + interval '24 hours'
  RETURNING ends_at INTO _ends;
  RETURN _ends;
END $$;
REVOKE ALL ON FUNCTION public.use_spotlight_credit(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.use_spotlight_credit(uuid) TO authenticated;

CREATE FUNCTION public.track_pin_events(_views uuid[] DEFAULT '{}', _tap uuid DEFAULT NULL) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  INSERT INTO public.campus_pin_stats (pin_id, user_id, views, taps)
  SELECT p.id, p.user_id, (p.id = ANY (_views[1:50]))::int, (p.id IS NOT DISTINCT FROM _tap)::int
  FROM public.campus_pins p
  WHERE (p.id = ANY (_views[1:50]) OR p.id = _tap) AND p.user_id IS DISTINCT FROM (select auth.uid()) AND p.expires_at > now()
  ON CONFLICT (pin_id) DO UPDATE SET views = public.campus_pin_stats.views + EXCLUDED.views, taps = public.campus_pin_stats.taps + EXCLUDED.taps, updated_at = now()
$$;
REVOKE ALL ON FUNCTION public.track_pin_events(uuid[], uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.track_pin_events(uuid[], uuid) TO anon, authenticated;

CREATE FUNCTION public.my_pin_analytics() RETURNS TABLE (pin_id uuid, emoji text, note text, views integer, taps integer, expires_at timestamptz)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE _me uuid := auth.uid();
BEGIN
  IF _me IS NULL THEN RAISE EXCEPTION 'not_signed_in'; END IF;
  IF public.active_plan(_me) IS DISTINCT FROM 'prime_creator' THEN RAISE EXCEPTION 'creator_plan_required'; END IF;
  RETURN QUERY SELECT p.id, p.emoji, p.note, coalesce(s.views, 0), coalesce(s.taps, 0), p.expires_at
    FROM public.campus_pins p LEFT JOIN public.campus_pin_stats s ON s.pin_id = p.id
    WHERE p.user_id = _me ORDER BY p.created_at DESC;
END $$;
REVOKE ALL ON FUNCTION public.my_pin_analytics() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_pin_analytics() TO authenticated;

CREATE FUNCTION public.my_entitlements() RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE _me uuid := auth.uid(); s public.subscriptions; _plan text;
BEGIN
  IF _me IS NULL THEN RETURN jsonb_build_object('plan', NULL); END IF;
  _plan := public.active_plan(_me);
  IF _plan IS NULL THEN RETURN jsonb_build_object('plan', NULL); END IF;
  SELECT * INTO s FROM public.subscriptions x WHERE x.user_id = _me AND x.plan = _plan AND x.state IN ('active', 'trialing')
    AND (x.current_period_end IS NULL OR x.current_period_end > now()) ORDER BY x.current_period_end DESC NULLS FIRST LIMIT 1;
  RETURN jsonb_build_object(
    'plan', _plan,
    'period_end', s.current_period_end,
    'cancel_at_period_end', coalesce(s.cancel_at_period_end, false),
    'frame', CASE WHEN _plan = 'prime_creator' THEN (SELECT f.frame FROM public.creator_frames f WHERE f.user_id = _me) END,
    'spotlight_used', EXISTS (SELECT 1 FROM public.spotlight_credit_uses u WHERE u.user_id = _me AND u.month = date_trunc('month', now() AT TIME ZONE 'utc')::date)
  );
END $$;
REVOKE ALL ON FUNCTION public.my_entitlements() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_entitlements() TO authenticated;

ALTER TABLE public.unlocked_hints DROP CONSTRAINT unlocked_hints_source_check;
ALTER TABLE public.unlocked_hints ADD CONSTRAINT unlocked_hints_source_check CHECK (source IN ('ad', 'payment', 'plan'));
ALTER TABLE public.unlocked_hints DROP CONSTRAINT unlocked_hints_target_kind_check;
ALTER TABLE public.unlocked_hints ADD CONSTRAINT unlocked_hints_target_kind_check CHECK (target_kind IN ('secret', 'post', 'pin'));

CREATE OR REPLACE FUNCTION public.start_rewarded_ad(_kind text, _target uuid, _tier smallint)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _id uuid; _uid uuid := auth.uid();
BEGIN
  IF _uid IS NULL THEN RAISE EXCEPTION 'Sign in to unlock hints'; END IF;
  IF _tier NOT BETWEEN 1 AND 3 OR _kind NOT IN ('secret', 'post', 'pin') THEN RAISE EXCEPTION 'Invalid hint'; END IF;
  IF _kind = 'pin' THEN
    IF _tier <> 1 OR NOT EXISTS (SELECT 1 FROM public.campus_pins p WHERE p.id = _target AND p.user_id <> _uid AND p.expires_at > now() AND p.hint_price_cents < 99) THEN
      RAISE EXCEPTION 'This hint is not a free teaser';
    END IF;
  ELSIF public.hint_sender(_kind, _target) IS NULL THEN RAISE EXCEPTION 'Hints are not available for this message';
  END IF;
  IF (SELECT count(*) FROM public.rewarded_ad_views WHERE viewer_id = _uid AND started_at > now() - interval '1 hour') >= 20 THEN RAISE EXCEPTION 'Reward video limit reached. Try again later.'; END IF;
  INSERT INTO public.rewarded_ad_views (viewer_id, target_kind, target_id, tier) VALUES (_uid, _kind, _target, _tier) RETURNING id INTO _id;
  RETURN _id;
END $$;

CREATE FUNCTION public.claim_plan_hint(_kind text, _target uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _uid uuid := auth.uid();
BEGIN
  IF _uid IS NULL THEN RAISE EXCEPTION 'not_signed_in'; END IF;
  IF public.active_plan(_uid) IS NULL THEN RAISE EXCEPTION 'plan_required'; END IF;
  IF _kind = 'pin' THEN
    IF NOT EXISTS (SELECT 1 FROM public.campus_pins p WHERE p.id = _target AND p.user_id <> _uid AND p.expires_at > now() AND p.hint_price_cents < 99) THEN RAISE EXCEPTION 'hint_unavailable'; END IF;
  ELSIF _kind IN ('secret', 'post') THEN
    IF public.hint_sender(_kind, _target) IS NULL THEN RAISE EXCEPTION 'hint_unavailable'; END IF;
  ELSE RAISE EXCEPTION 'hint_unavailable';
  END IF;
  INSERT INTO public.unlocked_hints (viewer_id, target_kind, target_id, tier, source) VALUES (_uid, _kind, _target, 1, 'plan') ON CONFLICT DO NOTHING;
END $$;
REVOKE ALL ON FUNCTION public.claim_plan_hint(text, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.claim_plan_hint(text, uuid) TO authenticated;

CREATE FUNCTION public.reveal_pin_hint(_pin uuid) RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT h.hint FROM public.campus_pin_hints h JOIN public.campus_pins p ON p.id = h.pin_id
  WHERE h.pin_id = _pin AND p.expires_at > now()
    AND EXISTS (SELECT 1 FROM public.unlocked_hints u WHERE u.viewer_id = (select auth.uid()) AND u.target_kind = 'pin' AND u.target_id = _pin
      AND (u.source = 'payment' OR p.hint_price_cents < 99))
$$;
REVOKE ALL ON FUNCTION public.reveal_pin_hint(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.reveal_pin_hint(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.reveal_hints(_kind text, _target uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE _uid uuid := auth.uid(); _sender uuid; _tiers smallint[]; _full smallint[]; _previews smallint[]; p public.profiles; _ig text; _mutual text[]; _out jsonb := '{}'::jsonb;
BEGIN
  IF _uid IS NULL THEN RETURN jsonb_build_object('available', false, 'tiers', '[]'::jsonb); END IF;
  _sender := public.hint_sender(_kind, _target);
  IF _sender IS NULL THEN RETURN jsonb_build_object('available', false, 'tiers', '[]'::jsonb); END IF;
  SELECT coalesce(array_agg(DISTINCT tier ORDER BY tier), '{}'), coalesce(array_agg(DISTINCT tier ORDER BY tier) FILTER (WHERE tier = 1 OR source <> 'ad'), '{}')
    INTO _tiers, _full FROM public.unlocked_hints WHERE viewer_id = _uid AND target_kind = _kind AND target_id = _target;
  SELECT coalesce(array_agg(t ORDER BY t), '{}') INTO _previews FROM unnest(_tiers) AS t WHERE NOT (t = ANY (_full));
  SELECT * INTO p FROM public.profiles WHERE id = _sender;
  IF 1 = ANY(_tiers) THEN
    _out := _out || jsonb_build_object('major', nullif(p.metadata->>'major',''), 'zodiac', nullif(p.metadata->>'zodiac',''));
  END IF;
  IF 2 = ANY(_tiers) THEN
    SELECT coalesce(array_agg(pr.username ORDER BY pr.username), '{}') INTO _mutual FROM public.social_connections a
      JOIN public.social_connections b ON b.following_id = a.following_id AND b.follower_id = _sender AND b.state = 'active'
      JOIN public.profiles pr ON pr.id = a.following_id
      WHERE a.follower_id = _uid AND a.state = 'active';
    _out := _out || jsonb_build_object('mutual_count', coalesce(array_length(_mutual,1),0));
    IF 2 = ANY(_full) THEN
      _ig := nullif(regexp_replace(coalesce(p.metadata->>'instagram',''), '^@', ''), '');
      _out := _out || jsonb_build_object('mutual_names', to_jsonb(_mutual[1:3]),
        'instagram', CASE WHEN _ig IS NULL THEN NULL WHEN length(_ig) <= 2 THEN '@' || left(_ig,1) || '****' ELSE '@' || left(_ig,1) || '****' || right(_ig,1) END);
    END IF;
  END IF;
  IF 3 = ANY(_tiers) THEN
    _out := _out || jsonb_build_object('zone', nullif(coalesce(p.metadata->>'campus_zone', p.metadata->>'city'),''));
    IF 3 = ANY(_full) THEN _out := _out || jsonb_build_object('avatar_url', p.avatar_url); END IF;
  END IF;
  RETURN jsonb_build_object('available', true, 'tiers', to_jsonb(_tiers), 'previews', to_jsonb(_previews), 'data', _out);
END $$;