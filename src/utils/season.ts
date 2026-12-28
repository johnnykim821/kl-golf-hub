// Season engine: each season concludes on its annual Bukit Jalil Masters Finals date.
// Dates after the finals count toward the new season, even before its first fixture.
export const NEW_YEAR_OPENER = '2027-01-01';
export const KNOWN_SEASON_FINALS: Record<number, string> = {
  2026: '2026-12-26',
};

function addDaysIso(isoDate: string, delta: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + delta)).toISOString().slice(0, 10);
}

// Finals date for a given season: pinned date if known, otherwise last Saturday of December.
export function seasonFinalsDate(season: number): string {
  if (KNOWN_SEASON_FINALS[season]) return KNOWN_SEASON_FINALS[season];
  const dec31 = new Date(Date.UTC(season, 11, 31));
  const day = dec31.getUTCDay(); // 6 = Saturday
  const offset = (day + 1) % 7;
  return new Date(Date.UTC(season, 11, 31 - offset)).toISOString().slice(0, 10);
}

// Usually the first Saturday after the finals. In 2027 we play on New Year's Day too.
export function seasonOpenerDate(season: number): string {
  if (season === 2027) return NEW_YEAR_OPENER;
  const prevFinals = seasonFinalsDate(season - 1);
  const [y, m, d] = prevFinals.split('-').map(Number);
  const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  const daysToNextSat = ((6 - dow + 7) % 7) || 7;
  return addDaysIso(prevFinals, daysToNextSat);
}

// Season number for a YYYY-MM-DD (or YYYY-MM) date string.
export function seasonOfDate(date: string): number {
  const year = Number(date.slice(0, 4));
  if (!Number.isFinite(year)) return 2026;
  if (date.length <= 7) return year;
  return date > seasonFinalsDate(year) ? year + 1 : year;
}

export function isSeasonConcluded(
  season: number,
  today: string,
  revealedFinalsSeasons: ReadonlySet<number> = new Set(),
): boolean {
  return today > seasonFinalsDate(season) || revealedFinalsSeasons.has(season);
}

// Current active target season: rolls over immediately once the current season's finals conclude.
export function activeSeason(
  today: string,
  revealedFinalsSeasons: ReadonlySet<number> = new Set(),
): number {
  const base = seasonOfDate(today);
  return isSeasonConcluded(base, today, revealedFinalsSeasons) ? base + 1 : base;
}

export function seasonStatusTag({
  today,
  defaultSat,
  mastersWeek,
  finalsRevealed,
  seasonRoundDates,
  scheduledDates,
}: {
  today: string;
  defaultSat: string;
  mastersWeek: boolean;
  finalsRevealed: boolean;
  seasonRoundDates: string[];
  scheduledDates?: string[];
}): string {
  if (mastersWeek) {
    const s = seasonOfDate(today);
    return finalsRevealed
      ? `${s} 赛季已收官 · 下场开启 ${s + 1} 赛季`
      : `${s} 赛季 · 收官总决赛`;
  }
  const s = seasonOfDate(defaultSat);
  const opener = seasonOpenerDate(s);
  if (opener === defaultSat || (today <= opener && scheduledDates?.includes(opener))) {
    return `${s} 赛季 · 揭幕战 ${opener.slice(5)}`;
  }
  const playedDays = new Set(seasonRoundDates.filter(d => seasonOfDate(d) === s)).size;
  return playedDays > 0 ? `${s} 赛季 · 已战 ${playedDays} 场` : `${s} 赛季`;
}
