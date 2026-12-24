-- Run only against a disposable database.
BEGIN;
SET LOCAL ROLE anon;
DO $test$
DECLARE
  result jsonb;
  session_token text;
BEGIN
  result := public.kl_submit_game_score(NULL,'fixture-only','klgcc',9,43,7);
  ASSERT result->'entry'->>'playerType' = 'guest';
  ASSERT result->>'isNewPb' = 'true';
  result := public.kl_submit_game_score('guest:no-session','fixture-only','klgcc',9,47,11);
  ASSERT result->'entry'->>'bestScore' = '43';
  ASSERT result->'entry'->>'roundsPlayed' = '2';
  ASSERT result->>'isNewPb' = 'false';
  result := public.kl_submit_game_score('','fixture-only','klgcc',9,39,3);
  ASSERT result->'entry'->>'bestScore' = '39';
  ASSERT result->'entry'->>'roundsPlayed' = '3';
  session_token := public.kl_register('demo-player','offline-only')->>'token';
  result := public.kl_submit_game_score(session_token,'fixture-only','klgcc',9,44,8);
  ASSERT result->'entry'->>'playerType' = 'registered';
  ASSERT result->'entry'->>'roundsPlayed' = '1';
END
$test$;
ROLLBACK;
