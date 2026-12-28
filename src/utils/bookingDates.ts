import type { ExtraRound, WeeklyBookingRecord } from '../types';

export const MASTERS_BOOKING_DATE = '2026-12-26';

export function addDaysIso(isoDate: string, delta: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + delta)).toISOString().slice(0, 10);
}

// 周一 00:00 MYT 换周，周日仍保留刚结束的周六。
export function bookingCycle(now = Date.now(), rounds: ExtraRound[] = []) {
  const myt = new Date(now + 8 * 60 * 60 * 1000);
  const today = myt.toISOString().slice(0, 10);
  const day = myt.getUTCDay();
  const saturday = addDaysIso(today, day === 0 ? -1 : 6 - day);
  const mastersWeek = saturday === MASTERS_BOOKING_DATE;
  const defaultSat = mastersWeek ? addDaysIso(saturday, 7) : saturday;
  const local = myt.toISOString().slice(0, 16);
  const extras = rounds.filter((r) => local < addDaysIso(r.date, 1) + 'T23:59');
  const scheduledDates = [...new Set([defaultSat, ...extras.map((r) => r.date)])].sort();
  const next = addDaysIso(defaultSat, 7);
  return {
    today,
    hour: myt.getUTCHours(),
    mastersWeek,
    defaultSat,
    scheduledDates,
    extras,
    nextCycleSat: next === MASTERS_BOOKING_DATE ? addDaysIso(next, 7) : next,
  };
}

export function weeklyDates(
  records: WeeklyBookingRecord[],
  { defaultSat, mastersWeek, scheduledDates }: ReturnType<typeof bookingCycle>,
) {
  if (mastersWeek) return scheduledDates;
  const dates = new Set(scheduledDates);
  for (const b of records) {
    if (b.playDate === MASTERS_BOOKING_DATE || new Date(b.playDate).getUTCDay() !== 6) continue;
    if (b.playDate >= defaultSat || b.editStatus === 'pending' || b.editStatus === 'running') {
      dates.add(b.playDate);
    }
  }
  return Array.from(dates).sort();
}
