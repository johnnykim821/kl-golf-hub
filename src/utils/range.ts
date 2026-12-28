import type { RangeLog } from '../types';
import { seasonOfDate } from './season';

export const RANGE_STORAGE_KEY = 'kl_golf_custom_range_v1';
export const CHECKIN_AMOUNTS = [50, 100, 150] as const;
export type RangeBalls = typeof CHECKIN_AMOUNTS[number];

export function readRangeLogs(storage: Storage): RangeLog[] {
  const raw = storage.getItem(RANGE_STORAGE_KEY);
  if (raw === null) return [];
  const logs = JSON.parse(raw);
  if (!Array.isArray(logs) || !logs.every(log =>
    typeof log?.date === 'string' && Number.isSafeInteger(log.balls) && log.balls > 0 &&
    typeof log.focus === 'string' && typeof log.feeling === 'string'
  )) throw new Error('无法读取练习记录');
  return logs;
}

export function checkInRange(storage: Storage, date: string, balls: RangeBalls): RangeLog[] {
  // 每次读取最新记录，避免连续追加或切换标签页后用旧列表覆盖新打卡。
  const entry = { date, balls, focus: '练习场打卡', feeling: '' };
  const next = [entry, ...readRangeLogs(storage)];
  storage.setItem(RANGE_STORAGE_KEY, JSON.stringify(next));
  return next;
}

export function rangeStats(logs: RangeLog[], today: string) {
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
