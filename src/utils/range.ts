import type { RangeLog } from '../types';
import { seasonOfDate } from './season';

export const RANGE_STORAGE_KEY = 'kl_golf_custom_range_v1';
export const CHECKIN_AMOUNTS = [50, 100, 150] as const;
export const RANGE_ALLOWED_BALLS = [50, 100, 150, 200, 250, 300] as const;
export type RangeCheckinAmount = typeof CHECKIN_AMOUNTS[number];
export type RangeBalls = typeof RANGE_ALLOWED_BALLS[number];
export type RangeRow = { id: string; date: string; balls: RangeBalls };
export type RangeEntry = Omit<RangeRow, 'date'> & { date?: string };

export function isValidRangeBalls(value: unknown): value is RangeBalls {
  return typeof value === 'number' && (RANGE_ALLOWED_BALLS as readonly number[]).includes(value);
}

export function sumSelectedBalls(selected: Iterable<RangeCheckinAmount>): RangeBalls | 0 {
  const unique = new Set<RangeCheckinAmount>();
  for (const amount of selected) {
    if ((CHECKIN_AMOUNTS as readonly number[]).includes(amount)) unique.add(amount);
  }
  let total = 0;
  for (const amount of unique) total += amount;
  return isValidRangeBalls(total) ? total : 0;
}

type LegacyLog = RangeLog & { id?: string; imported?: boolean };

// Keep the old data (including notes) on this browser. Only selected dates,
// counts and stable identifiers are sent. Equal entries are distinct sessions.
export function pendingRangeLogs(storage: Storage, confirmed: RangeRow[]): RangeRow[] {
  const raw = storage.getItem(RANGE_STORAGE_KEY);
  if (raw === null) return [];
  const logs: LegacyLog[] = JSON.parse(raw);
  if (!Array.isArray(logs)) throw new Error('无法读取练习记录');
  const saved = new Set(confirmed.map(row => row.id));
  const pending: RangeRow[] = [];
  let changed = false;
  for (const log of logs) {
    if (typeof log?.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(log.date) ||
        !isValidRangeBalls(log.balls)) throw new Error('旧打卡格式有误');
    if (log.imported) continue;
    if (!log.id) {
      log.id = crypto.randomUUID();
      changed = true;
    }
    if (saved.has(log.id)) {
      log.imported = true;
      changed = true;
    } else {
      pending.push({ id: log.id, date: log.date, balls: log.balls });
    }
  }
  if (changed) storage.setItem(RANGE_STORAGE_KEY, JSON.stringify(logs));
  return pending;
}

export function rangeStats(logs: Pick<RangeLog, 'date' | 'balls'>[], today: string) {
  const season = seasonOfDate(today);
  let seasonBalls = 0;
  let totalBalls = 0;
  let todayBalls = 0;
  for (const { date, balls } of logs) {
    totalBalls += balls;
    if (seasonOfDate(date) === season) seasonBalls += balls;
    if (date === today) todayBalls += balls;
  }
  return { season, seasonBalls, totalBalls, todayBalls };
}

// Separate keys allow different tabs to save independently. Only unconfirmed
// taps stay here. A lost response is safe to replay with the original UUID.
function pendingPrefix(account: string) {
  return 'kl_range_pending_v1:' + account + ':';
}

export function queueTap(storage: Storage, account: string, row: RangeRow) {
  storage.setItem(pendingPrefix(account) + row.id, JSON.stringify(row));
}

export function queuedTaps(storage: Storage, account: string): RangeRow[] {
  const prefix = pendingPrefix(account);
  const rows: RangeRow[] = [];
  for (let i = 0; i < storage.length; i++) {
    const key = storage.key(i);
    if (!key?.startsWith(prefix)) continue;
    const row = JSON.parse(storage.getItem(key) ?? 'null');
    if (row && key === prefix + row.id && isValidRangeBalls(row.balls) &&
        typeof row.date === 'string') rows.push({ id: row.id, balls: row.balls, date: row.date });
  }
  return rows;
}

export function confirmTaps(storage: Storage, account: string, rows: RangeRow[]) {
  for (const row of rows) storage.removeItem(pendingPrefix(account) + row.id);
}

export function removePendingTap(storage: Storage, account: string, id: string) {
  storage.removeItem(pendingPrefix(account) + id);
}
