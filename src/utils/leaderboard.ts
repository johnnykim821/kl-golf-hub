import type { ClubSyncState, CoreMemberId, SquadData } from '../types';
import { mergeUnifiedRounds } from './club';

// The PB table, trends and notifications must use the same roster and official cards.
export function squadRecords(data: SquadData, state: ClubSyncState, today: string) {
  const byId = new Map([...data.rounds, ...state.rounds].map(r => [r.id, r]));
  const regularRounds = [...byId.values()].sort((a, b) => a.date.localeCompare(b.date));
  const memberIds = data.members.map(m => m.id);
  const { rounds: allRounds, mastersIds: mastersRoundIds } =
    mergeUnifiedRounds(regularRounds, state.masters2026?.scores ?? [], memberIds, today);

  const mergedMembers = data.members.map(m => {
    const override = state.memberStats[m.id];
    const rounds = allRounds.filter(r => r.playerId === m.id);
    const pb = rounds.reduce((best, r) => r.score > 0 ? Math.min(best, r.score) : best, override?.pb ?? m.pb);
    return {
      ...m, pb,
      target: override?.target ?? m.target,
      motto: override?.motto || m.motto,
      avgScore: rounds.length ? Math.round((rounds.reduce((sum, r) => sum + r.score, 0) / rounds.length) * 10) / 10 : m.avgScore,
      isClaimed: state.claimedMemberIds.includes(m.id as CoreMemberId),
      roundCount: rounds.length,
    };
  });
  return { today, memberIds, regularRounds, allRounds, mastersRoundIds, mergedMembers };
}

export type BoardChange = {
  id: string;
  fromPb: number;
  pb: number;
  fromRank: number;
  rank: number;
};

// Preserve the table's stable roster order on tied PBs.
export function boardChanges(ids: string[], previous: number[], current: number[]): BoardChange[] {
  if (previous.length !== ids.length || current.length !== ids.length) return [];
  const order = (values: number[]) => values.map((_, i) => i).sort((i, j) => values[i] - values[j]);
  const before = order(previous);
  return order(current).map((i, index) => ({
    id: ids[i], fromPb: previous[i], pb: current[i], fromRank: before.indexOf(i) + 1, rank: index + 1,
  })).filter(c => c.pb < c.fromPb || c.rank !== c.fromRank);
}
