-- Additive login-only RPC for viewing archived 18-hole scorecards in Trends.
-- Apply after upgrade_hole_scores.sql. Never exposes per-hole data to logged-out visitors (D23).
begin;
create or replace function public.kl_round_hole_scores(
  p_token text,
  p_round_ids text[] default null
) returns jsonb language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
begin
  perform 1 from public.kl_sessions where token = nullif(p_token, '');
  if not found then
    raise exception '请先登录';
  end if;

  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'roundId', h.round_id,
      'player', h.player,
      'course', coalesce(h.slot->>0, r.course),
      'strokes', h.submitted
    ) order by h.day desc, h.player asc)
    from public.kl_hole_scores h
    join public.kl_rounds r on r.id = h.round_id
    where h.round_id is not null
      and h.submitted is not null
      and cardinality(h.submitted) = 18
      and array_position(h.submitted, null) is null
      and (p_round_ids is null or cardinality(p_round_ids) = 0 or h.round_id = any(p_round_ids))
  ), '[]'::jsonb);
end $$;

revoke all on function public.kl_round_hole_scores(text, text[]) from public;
grant execute on function public.kl_round_hole_scores(text, text[]) to anon, authenticated;
notify pgrst, 'reload schema';
commit;
