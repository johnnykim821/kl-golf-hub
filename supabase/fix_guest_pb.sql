-- Replace only the game score RPC, preserving stored results and permissions.
CREATE OR REPLACE FUNCTION public.kl_submit_game_score(
  p_token text DEFAULT NULL,
  p_guest_id text DEFAULT NULL,
  p_course_id text DEFAULT 'bukit-jalil',
  p_hole_count int DEFAULT 18,
  p_score int DEFAULT 72,
  p_to_par int DEFAULT 0,
  p_birdies int DEFAULT 0,
  p_pars int DEFAULT 0
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_user record;
  v_player_key text;
  v_player_type text;
  v_display_name text;
  v_guest_key text;
  v_guest_num int;
  v_row_id text;
  v_existing public.kl_game_pbs%ROWTYPE;
  v_is_new_pb boolean := false;
  v_saved public.kl_game_pbs%ROWTYPE;
BEGIN
  IF p_course_id NOT IN ('bukit-jalil', 'klgcc', 'the-mines') THEN
    RAISE EXCEPTION '无效球场 ID';
  END IF;
  IF p_hole_count NOT IN (9, 18) THEN
    RAISE EXCEPTION '无效洞数（仅支持 9 洞或 18 洞）';
  END IF;
  IF p_score < 18 OR p_score > 200 THEN
    RAISE EXCEPTION '无效总杆数';
  END IF;

  -- 1. 判定玩家身份与榜上展示名
  -- SELECT INTO sets the record shape even when there is no guest session.
  SELECT u.id, u.username, u.squad_member_id
  INTO v_user
  FROM public.kl_sessions s
  JOIN public.kl_users u ON u.id = s.user_id
  WHERE s.token = NULLIF(btrim(p_token), '');

  IF v_user.id IS NOT NULL THEN
    IF v_user.squad_member_id IS NOT NULL THEN
      v_player_key := 'squad:' || v_user.squad_member_id;
      v_player_type := 'squad';
      v_display_name := upper(v_user.squad_member_id);
    ELSE
      v_player_key := 'user:' || v_user.id::text;
      v_player_type := 'registered';
      v_display_name := v_user.username;
    END IF;
  ELSE
    v_guest_key := NULLIF(btrim(coalesce(p_guest_id, '')), '');
    IF v_guest_key IS NULL THEN
      v_guest_key := 'anon-' || gen_random_uuid()::text;
    END IF;

    INSERT INTO public.kl_guest_identities (guest_id)
    VALUES (v_guest_key)
    ON CONFLICT (guest_id) DO NOTHING;

    SELECT guest_num INTO v_guest_num
    FROM public.kl_guest_identities
    WHERE guest_id = v_guest_key;

    v_player_key := 'guest:' || v_guest_key;
    v_player_type := 'guest';
    v_display_name := '访客' || v_guest_num::text;
  END IF;

  v_row_id := p_course_id || ':' || p_hole_count::text || ':' || v_player_key;

  SELECT * INTO v_existing FROM public.kl_game_pbs WHERE id = v_row_id;

  IF NOT FOUND THEN
    v_is_new_pb := true;
    INSERT INTO public.kl_game_pbs (
      id, course_id, hole_count, player_key, player_type, display_name,
      best_score, to_par, birdies, pars, rounds_played, updated_at
    ) VALUES (
      v_row_id, p_course_id, p_hole_count, v_player_key, v_player_type, v_display_name,
      p_score, p_to_par, greatest(0, p_birdies), greatest(0, p_pars), 1, now()
    )
    RETURNING * INTO v_saved;
  ELSIF p_score < v_existing.best_score THEN
    v_is_new_pb := true;
    UPDATE public.kl_game_pbs SET
      display_name = v_display_name,
      best_score = p_score,
      to_par = p_to_par,
      birdies = greatest(0, p_birdies),
      pars = greatest(0, p_pars),
      rounds_played = v_existing.rounds_played + 1,
      updated_at = now()
    WHERE id = v_row_id
    RETURNING * INTO v_saved;
  ELSE
    v_is_new_pb := false;
    UPDATE public.kl_game_pbs SET
      display_name = v_display_name,
      rounds_played = v_existing.rounds_played + 1
    WHERE id = v_row_id
    RETURNING * INTO v_saved;
  END IF;

  RETURN jsonb_build_object(
    'isNewPb', v_is_new_pb,
    'entry', jsonb_build_object(
      'id', v_saved.id,
      'courseId', v_saved.course_id,
      'holeCount', v_saved.hole_count,
      'playerKey', v_saved.player_key,
      'playerType', v_saved.player_type,
      'displayName', v_saved.display_name,
      'bestScore', v_saved.best_score,
      'toPar', v_saved.to_par,
      'birdies', v_saved.birdies,
      'pars', v_saved.pars,
      'roundsPlayed', v_saved.rounds_played,
      'updatedAt', v_saved.updated_at
    )
  );
END;
$$;
