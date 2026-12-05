import type {
  LiveTournamentBoard,
  LiveTournamentLeader,
  TourData,
  TourEvent,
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
  Philippines: 'PHI',
  Switzerland: 'SUI',
  'Puerto Rico': 'PUR',
  Zimbabwe: 'ZIM',
  Paraguay: 'PAR',
  'Czech Republic': 'CZE',
  Czechia: 'CZE',
  Wales: 'WAL',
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

function normalizeNameForMatch(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/^the\s+/, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function namesMatch(a: string, b: string): boolean {
  const na = normalizeNameForMatch(a);
  const nb = normalizeNameForMatch(b);
  if (!na || !nb) return false;
  if (na === nb || na.includes(nb) || nb.includes(na)) return true;
  const wordsA = new Set(na.split(' ').filter((w) => w.length >= 3));
  const wordsB = nb.split(' ').filter((w) => w.length >= 3);
  if (wordsA.size === 0 || wordsB.length === 0) return false;
  const overlap = wordsB.filter((w) => wordsA.has(w)).length;
  return overlap >= Math.min(2, wordsB.length);
}

interface EspnLinescore {
  period?: number;
  value?: number;
  displayValue?: string;
  linescores?: unknown[];
}

interface EspnCompetitor {
  score?: string;
  status?: {
    displayValue?: string;
    type?: { shortDetail?: string; name?: string };
  };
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

interface EspnCalendarItem {
  id?: string;
  label?: string;
  startDate?: string;
  endDate?: string;
}

interface EspnScoreboardResponse {
  events?: EspnEvent[];
  leagues?: {
    calendar?: EspnCalendarItem[];
  }[];
}

function parseEspnEventToBoard(
  ev: EspnEvent,
  tourId: TourId,
  fallbackMeta?: { nameZh?: string; venue?: string; purse?: string; defaultVenue?: string },
): LiveTournamentBoard | null {
  const name = (ev.name || '').trim();
  if (!name) return null;
  const comp = ev.competitions?.[0];
  const competitors = comp?.competitors ?? [];

  const evStatus = ev.status?.type;
  const compStatus = comp?.status;
  const compType = compStatus?.type;
  const evState = (evStatus?.state || '').toLowerCase();
  const compState = (compType?.state || '').toLowerCase();
  const compTypeName = (compType?.name || '').toUpperCase();
  const activePeriod = Number(compStatus?.period || 1);

  let state: LiveTournamentBoard['state'] = 'UPCOMING';
  let statusLabel = compType?.shortDetail || evStatus?.shortDetail || '即将开杆';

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
  for (const c of competitors.slice(0, 15)) {
    for (const r of c.linescores ?? []) {
      const p = Number(r.period || 0);
      if (r.displayValue != null && p > maxScoredRound) {
        maxScoredRound = p;
      }
    }
  }

  const scoreCounts: Record<string, number> = {};
  for (const c of competitors) {
    const s = String(c.score ?? 'E').trim();
    scoreCounts[s] = (scoreCounts[s] || 0) + 1;
  }

  const leaders: LiveTournamentLeader[] = [];
  let lastScore: string | null = null;
  let lastRank = 1;

  competitors.forEach((c, idx) => {
    const total = String(c.score ?? (state === 'UPCOMING' ? '-' : 'E')).trim();
    if (total !== lastScore) {
      lastRank = idx + 1;
      lastScore = total;
    }
    const pos =
      state === 'UPCOMING'
        ? String(idx + 1)
        : scoreCounts[total] > 1
          ? `T${lastRank}`
          : String(lastRank);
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
    } else if (state === 'FINAL') {
      const playedRounds = [1, 2, 3, 4].filter((p) => typeof rMap.get(p)?.value === 'number').length;
      if (playedRounds > 0 && playedRounds < maxScoredRound) {
        thru = 'CUT';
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

  return {
    id: `live-${ev.id || name.slice(0, 12)}`,
    tourId,
    nameEn: name,
    nameZh: fallbackMeta?.nameZh || name,
    dates: fmtDateRange(ev.date, ev.endDate),
    venue: comp?.venue?.fullName || fallbackMeta?.venue || fallbackMeta?.defaultVenue || '官方球场',
    purse: fallbackMeta?.purse || '',
    state,
    statusLabel,
    activeRound: maxScoredRound,
    roundColLabel: `R${maxScoredRound}`,
    totalPlayers: competitors.length,
    leaders,
  };
}

/**
 * Fetches live real-time golf tournament leaderboards directly from ESPN's CORS-enabled
 * public scoreboard API. Returns FULL player fields (not truncated to 25).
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
    const json = (await resp.json()) as EspnScoreboardResponse;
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
      const curated = curatedByName.get(name.toLowerCase());
      const parsed = parseEspnEventToBoard(ev, tour.id, {
        nameZh: curated?.nameZh,
        venue: curated?.venue,
        purse: curated?.purse,
        defaultVenue: `${tour.nameZh}官方球场`,
      });
      if (parsed && parsed.totalPlayers > 0) {
        boards.push(parsed);
      }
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

export interface EventDetailFetchResult {
  board: LiveTournamentBoard | null;
  source: 'live-match' | 'espn-archive' | 'espn-field' | 'unreleased' | 'error';
  message?: string;
}

const eventDetailCache = new Map<string, EventDetailFetchResult>();

function extractStartDateYYYYMMDD(datesStr: string): string | null {
  const m = datesStr.match(/(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return null;
  return `${m[1]}${m[2]}${m[3]}`;
}

async function fetchJsonWithTimeout<T>(url: string, timeoutMs = 9500): Promise<T | null> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const resp = await fetch(url, { signal: controller.signal });
    if (!resp.ok) return null;
    return (await resp.json()) as T;
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
  }
}

/**
 * Fetches full final leaderboard (for PAST events) or confirmed player field/roster
 * (for UPCOMING events) on-demand when the user clicks a tournament card.
 */
export async function fetchEventFullDetail(
  tourId: TourId,
  event: TourEvent,
  existingLiveBoards: LiveTournamentBoard[] = [],
): Promise<EventDetailFetchResult> {
  // 1. If already loaded as an active live board (e.g., Hero World Challenge), return immediately!
  const matchedLive = existingLiveBoards.find((b) => namesMatch(b.nameEn, event.nameEn));
  if (matchedLive && matchedLive.leaders.length > 0) {
    return { board: matchedLive, source: 'live-match' };
  }

  const cacheKey = `${tourId}:${event.id}`;
  const cached = eventDetailCache.get(cacheKey);
  if (cached) return cached;

  const baseUrl = ESPN_TOUR_URL[tourId];
  if (!baseUrl) {
    return {
      board: null,
      source: 'unreleased',
      message: '该巡回赛暂不支持在线拉取完整明细名单。',
    };
  }

  const fallbackMeta = {
    nameZh: event.nameZh,
    venue: event.venue,
    purse: event.purse,
  };

  // 2. Try querying ESPN directly by the tournament's start date
  const dateParam = extractStartDateYYYYMMDD(event.dates);
  let matchedEvent: EspnEvent | null = null;
  let calendarItems: EspnCalendarItem[] = [];

  if (dateParam) {
    const byDate = await fetchJsonWithTimeout<EspnScoreboardResponse>(`${baseUrl}?dates=${dateParam}`);
    if (byDate) {
      calendarItems = byDate.leagues?.[0]?.calendar ?? [];
      const evs = byDate.events ?? [];
      matchedEvent =
        evs.find((e) => namesMatch(e.name || '', event.nameEn)) ??
        (evs.length === 1 ? evs[0] : null);
    }
  }

  // 3. Fallback: search the tour's ESPN season calendar by event name to get the exact official start date
  if (!matchedEvent) {
    if (calendarItems.length === 0) {
      const baseJson = await fetchJsonWithTimeout<EspnScoreboardResponse>(baseUrl);
      calendarItems = baseJson?.leagues?.[0]?.calendar ?? [];
    }
    const calHit = calendarItems.find((item) => namesMatch(item.label || '', event.nameEn));
    const calDate = calHit?.startDate ? calHit.startDate.slice(0, 10).replace(/-/g, '') : null;
    if (calDate && calDate !== dateParam) {
      const byCal = await fetchJsonWithTimeout<EspnScoreboardResponse>(`${baseUrl}?dates=${calDate}`);
      const evs = byCal?.events ?? [];
      matchedEvent =
        evs.find((e) => namesMatch(e.name || '', event.nameEn)) ??
        (evs.length === 1 ? evs[0] : null);
    }
  }

  if (matchedEvent) {
    const parsed = parseEspnEventToBoard(matchedEvent, tourId, fallbackMeta);
    if (parsed && parsed.leaders.length > 0) {
      const result: EventDetailFetchResult = {
        board: parsed,
        source: event.status === 'PAST' ? 'espn-archive' : 'espn-field',
      };
      eventDetailCache.set(cacheKey, result);
      return result;
    }
  }

  const emptyResult: EventDetailFetchResult =
    event.status === 'UPCOMING'
      ? {
          board: null,
          source: 'unreleased',
          message:
            '巡回赛官方尚未公布本场最终参赛名单（通常在开赛前约 5–7 天正式发布），发布后点击本卡片将自动直连显示全部参赛选手。',
        }
      : {
          board: null,
          source: 'unreleased',
          message: '暂未在官方实时接口匹配到该场历史完整排名，可稍后重试。',
        };

  eventDetailCache.set(cacheKey, emptyResult);
  return emptyResult;
}
