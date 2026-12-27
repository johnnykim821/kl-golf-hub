import type { MastersPublicState } from '../types';
import { calculateFinals, publicCards } from './mastersFinals';

// Only the published 2026 result belongs in the archive. No notes, vote data,
// user IDs or editing credentials cross this boundary.
export function finalsArchive(state?: MastersPublicState) {
  if (!state) return null;
  const { scores } = publicCards(state.scores ?? []);
  if (!scores.length) return null;
  const { teams, players, dinner, complete } = calculateFinals(scores, [], state.bets ?? []);
  if (!complete || !dinner || dinner.pending.length) return null;
  // All six pairings were confirmed at the close. Never show a partial dinner list.
  if ([...dinner.payers, ...dinner.free].some((p) => !p.bettor)) return null;
  const group = (rows: typeof dinner.payers) => rows.map(({ playerId, bettor }) => ({ playerId, bettor }));
  return {
    date: '2026-12-26',
    teams: teams.map(({ rank, names, total, champion }) => ({ rank, names, total, champion })),
    players: players.map(({ rank, id, front, back, gross, handicap, net }) => ({
      rank,
      id,
      front,
      back,
      gross,
      handicap,
      net,
    })),
    dinner: {
      payers: group(dinner.payers),
      free: group(dinner.free),
      payerCount: dinner.payerHeadcount,
      freeCount: dinner.freeHeadcount,
    },
  };
}
