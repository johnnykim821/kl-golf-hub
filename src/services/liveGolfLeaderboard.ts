import type {
  LiveTournamentBoard,
  LiveTournamentLeader,
  TourData,
  TourId,
} from '../types';

const ESPN_TOUR_URL: Partial<Record<TourId, string>> = {
  PGA: 'https://site.api.espn.com/apis/site/v2/sports/golf/pga/scoreboard',
  DP_WORLD: 'https://site.api.espn.com/apis/site/v2/sports/golf/eur/scoreboard',
  LPGA: 'https://site.api.espn.com/apis/site/v2/sports/golf/lpga/scoreboard',
};

const COUNTRY_NAME_TO_CODE: Record<string, string> = {
  USA: 'USA',
  'United States': 'USA',
  England: 'ENG',
  'Northern Ireland': 'NIR',
  Scotland: 'SCO',
  Ireland: 'IRL',
  Spain: 'ESP',
  Norway: 'NOR',
  Sweden: 'SWE',
  'South Korea': 'KOR',
  Korea: 'KOR',
  Japan: 'JPN',
  China: 'CHN',
  Thailand: 'THA',
  Australia: 'AUS',
  Canada: 'CAN',
  Mexico: 'MEX',
  'South Africa': 'RSA',
  Chile: 'CHI',
  Austria: 'AUT',
  France: 'FRA',
  Germany: 'GER',
  Italy: 'ITA',
  Denmark: 'DEN',
  'New Zealand': 'NZL',
  Argentina: 'ARG',
  Colombia: 'COL',
  Belgium: 'BEL',
  Netherlands: 'NED',
  Taiwan: 'TPE',
  'Chinese Taipei': 'TPE',
  Malaysia: 'MAS',
  India: 'IND',
  Venezuela: 'VEN',
  Finland: 'FIN',
  Poland: 'POL',
};

function normalizeCountry(raw?: string): string {
  const clean = (raw || '').trim();
  if (!clean) return '';
  if (COUNTRY_NAME_TO_CODE[clean]) return COUNTRY_NAME_TO_CODE[clean];
  if (clean.length === 3 && clean === clean.toUpperCase()) return clean;
  return clean.slice(0, 3).toUpperCase();
}

function fmtDateRange(startIso?: string, endIso?: string): string {
  const s = (startIso || '').slice(0, 10);
  const e = (endIso || '').slice(0, 10);
  if (s && e && s !== e) {
    return s.slice(0, 4) === e.slice(0, 4) ? `${s} ~ ${e.slice(5)}` : `${s} ~ ${e}`;
  }
  return s || e || '待定';
}

interface EspnLinescore {
  period?: number;
  value?: number;
  displayValue?: string;
  linescores?: unknown[];
}

interface EspnCompetitor {
  score?: string;
  athlete?: {
    displayName?: string;
    shortName?: string;
    flag?: { alt?: string };
  };
  linescores?: EspnLinescore[];
}

interface EspnEvent {
  id?: string;
  name?: string;
  date?: string;
  endDate?: string;
  status?: {
    type?: {
      state?: string;
      completed?: boolean;
      name?: string;
      shortDetail?: string;
    };
  };
  competitions?: {
    venue?: { fullName?: string };
    status?: {
      period?: number;
      type?: {
        state?: string;
        name?: string;
        shortDetail?: string;
      };
    };
    competitors?: EspnCompetitor[];
  }[];
}

/**
 * Fetches live real-time golf tournament leaderboards directly from ESPN's CORS-enabled
 * public scoreboard API. Falls back gracefully on timeout/network failure.
 */
export async function fetchLiveTourLeaderboards(
  tour: TourData,
): Promise<{ boards: LiveTournamentBoard[]; fetchedAt: string } | null> {
  const url = ESPN_TOUR_URL[tour.id];
  if (!url) return null;

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 9000);

  try {
    const resp = await fetch(`${url}?_t=${Math.floor(Date.now() / 30000)}`, {
      signal: controller.signal,
    });
    if (!resp.ok) return null;
    const json = (await resp.json()) as { events?: EspnEvent[] };
    const events = json.events ?? [];

    const curatedByName = new Map<string, { nameZh: string; venue: string; purse?: string }>();
    for (const ev of [...tour.upcomingEvents, ...tour.pastEvents]) {
      curatedByName.set(ev.nameEn.toLowerCase(), {
        nameZh: ev.nameZh,
        venue: ev.venue,
        purse: ev.purse,
      });
    }
    for (const snap of tour.liveTournaments ?? []) {
      if (!curatedByName.has(snap.nameEn.toLowerCase())) {
        curatedByName.set(snap.nameEn.toLowerCase(), {
          nameZh: snap.nameZh,
          venue: snap.venue,
          purse: snap.purse,
        });
      }
    }

    const boards: LiveTournamentBoard[] = [];

    for (const ev of events.slice(0, 3)) {
      const name = (ev.name || '').trim();
      if (!name) continue;
      const comp = ev.competitions?.[0];
      const competitors = comp?.competitors ?? [];
      if (competitors.length === 0) continue;

      const evStatus = ev.status?.type;
      const compStatus = comp?.status;
      const compType = compStatus?.type;
      const evState = (evStatus?.state || '').toLowerCase();
      const compState = (compType?.state || '').toLowerCase();
      const compTypeName = (compType?.name || '').toUpperCase();
      const activePeriod = Number(compStatus?.period || 1);

      let state: LiveTournamentBoard['state'] = 'UPCOMING';
      let statusLabel = compType?.shortDetail || '即将开杆';

      if (evState === 'post' || evStatus?.completed) {
        state = 'FINAL';
        statusLabel = 'Final · 已完赛';
      } else if (evState === 'in' && (compState === 'post' || compTypeName.includes('COMPLETE'))) {
        state = 'BREAK';
        statusLabel = compType?.shortDetail || `R${activePeriod} 完赛休整`;
      } else if (evState === 'in') {
        state = 'LIVE';
        statusLabel = compType?.shortDetail || `Round ${activePeriod} 激战中`;
      }

      let maxScoredRound = activePeriod;
      for (const c of competitors.slice(0, 10)) {
        for (const r of c.linescores ?? []) {
          const p = Number(r.period || 0);
          if (r.displayValue != null && p > maxScoredRound) {
            maxScoredRound = p;
          }
        }
      }

      const slice = competitors.slice(0, 25);
      const scoreCounts: Record<string, number> = {};
      for (const c of slice) {
        const s = String(c.score ?? 'E').trim();
        scoreCounts[s] = (scoreCounts[s] || 0) + 1;
      }

      const leaders: LiveTournamentLeader[] = [];
      let lastScore: string | null = null;
      let lastRank = 1;

      slice.forEach((c, idx) => {
        const total = String(c.score ?? 'E').trim();
        if (total !== lastScore) {
          lastRank = idx + 1;
          lastScore = total;
        }
        const pos = scoreCounts[total] > 1 ? `T${lastRank}` : String(lastRank);
        const fullName = c.athlete?.displayName || c.athlete?.shortName || 'Unknown';
        const shortName = c.athlete?.shortName || fullName;
        const country = normalizeCountry(c.athlete?.flag?.alt);

        const rMap = new Map<number, EspnLinescore>();
        for (const r of c.linescores ?? []) {
          const p = Number(r.period || 0);
          if (p > 0) rMap.set(p, r);
        }

        const curR = rMap.get(maxScoredRound);
        const roundScore = curR?.displayValue != null ? String(curR.displayValue) : '-';
        let thru = '-';
        if (curR) {
          const holeCount = curR.linescores?.length ?? 0;
          if (holeCount >= 18 || (curR.value != null && holeCount === 0)) {
            thru = 'F';
          } else if (holeCount > 0) {
            thru = String(holeCount);
          }
        }

        const rounds: (number | null)[] = [1, 2, 3, 4].map((p) => {
          const v = rMap.get(p)?.value;
          return typeof v === 'number' ? Math.round(v) : null;
        });

        leaders.push({
          pos,
          player: fullName,
          shortName,
          country,
          roundScore,
          thru,
          total,
          rounds,
        });
      });

      const curated = curatedByName.get(name.toLowerCase());
      boards.push({
        id: `live-${ev.id || name.slice(0, 12)}`,
        tourId: tour.id,
        nameEn: name,
        nameZh: curated?.nameZh || name,
        dates: fmtDateRange(ev.date, ev.endDate),
        venue: comp?.venue?.fullName || curated?.venue || `${tour.nameZh}官方球场`,
        purse: curated?.purse || '',
        state,
        statusLabel,
        activeRound: maxScoredRound,
        roundColLabel: `R${maxScoredRound}`,
        totalPlayers: competitors.length,
        leaders,
      });
    }

    const now = new Date();
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    const ss = String(now.getSeconds()).padStart(2, '0');

    return { boards, fetchedAt: `${hh}:${mm}:${ss}` };
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
  }
}
