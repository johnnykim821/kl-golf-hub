import { useEffect, useMemo, useState } from 'react';
import { boardChanges, type squadRecords } from '../utils/leaderboard';
import { version } from '../utils/notices';

function load(key: string, count: number): number[] | undefined {
  try {
    const values = JSON.parse(localStorage.getItem(key) || 'null');
    if (Array.isArray(values) && values.length === count && values.every(n => Number.isInteger(n) && n > 0))
      return values;
  } catch { /* No previous snapshot on this device. */ }
}

type State = { key: string; seen: number[]; visit?: number[] };

export function useLeaderboard(account: string | undefined, records: ReturnType<typeof squadRecords>, viewing: boolean) {
  const { memberIds, mergedMembers } = records;
  // Store just the seven public PB values in roster order, never individual round details.
  const key = account && 'kl_pb_seen_v1:' + account + ':' + version(memberIds);
  const [state, setState] = useState<State>();
  const current = useMemo(() => mergedMembers.map(m => m.pb), [mergedMembers]);
  const saved = key && state?.key === key ? state : undefined;
  const seen = saved?.seen ?? (key ? load(key, current.length) : undefined);
  const baseline = (viewing && saved?.visit) || seen || current;
  const changes = boardChanges(memberIds, baseline, current);
  const unread = !viewing && changes.length > 0;

  useEffect(() => {
    if (!key) return;
    // Acknowledge on entry, but keep the comparison visible for the entire visit.
    const next = unread && seen ? seen : current;
    const visit = viewing ? baseline : undefined;
    const changed = !seen || next.some((n, i) => n !== seen[i]);
    if (changed) {
      try { localStorage.setItem(key, JSON.stringify(next)); } catch { /* In-memory fallback. */ }
    }
    if (!saved || saved.visit !== visit || changed) {
      setState({key, seen: next, visit});
    }
  }, [key, saved, seen, current, baseline, viewing, unread]);

  useEffect(() => {
    if (!key) return;
    function sync(e: StorageEvent) {
      if (!key || e.key !== key) return;
      // An older tab must not acknowledge or write back a different board.
      if (e.newValue === JSON.stringify(current)) {
        setState(old => ({key, seen: current, visit: old?.key === key ? old.visit : undefined}));
      }
    }
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, [key, current]);

  return { unread, changes };
}
