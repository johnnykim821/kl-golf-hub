import type { RankingsData, TglMatch, TourId } from '../types';
import type { WatchEntry } from '../components/WatchCenter';
import type { WatchLinkItem } from '../components/WatchLinks';
import { localText, teamKey, playerKey } from './tourDirectory';

export type League = 'tgl' | 'wtgl';
const video: Record<TourId, string> = {
  PGA: 'https://www.pgatour.com/watch/video/competition/highlights',
  LPGA: 'https://www.lpga.com/videos',
  DP_WORLD: 'https://www.europeantour.com/dpworld-tour/watch',
  GTOUR: 'https://www.youtube.com/@golfzon',
  WGTOUR: 'https://www.youtube.com/@golfzon',
};
export function tourLinks(id: TourId) {
  const links = [{ label: '官方视频', href: video[id] }];
  if (id === 'GTOUR' || id === 'WGTOUR')
    links.unshift({ label: '巡回赛官网', href: 'https://www.gtour.com/' });
  return links;
}
export function myt(instant: Date | string) {
  const time = new Date(instant).getTime();
  return Number.isFinite(time)
    ? new Date(time + 8 * 3600000).toISOString().slice(0, 16).replace('T', ' ')
    : '';
}
// Preserve the US broadcast date until a kickoff time is published.
function easternDay(now: Date) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/New_York',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  return ['year', 'month', 'day'].map((k) => parts.find((p) => p.type === k)?.value).join('-');
}
export function fixtureTime(m: TglMatch) {
  return m.start ? myt(m.start) : m.dateET ? m.dateET + ' 美东 · 时间待定' : '时间待定';
}
// A date-only tour schedule has no tee time. Never invent midnight in a viewer's timezone.
export function eventWindow(raw: string) {
  const m = raw.match(
    /^(\d{4})-(\d\d)(?:-(\d\d))?(?:\s*\([^)]*\))?(?:\s*~\s*(?:(\d{4})-)?(\d\d)-(\d\d))?/,
  );
  if (!m) return;
  const [, y, mo, day, ey, em, ed] = m;
  const start = y + '-' + mo + '-' + (day || '01');
  const lateMonth = !day && raw.match(/~\s*(\d\d)\s*月/);
  const month = lateMonth ? lateMonth[1] : mo;
  const monthEnd = new Date(Date.UTC(+y + Number(month < mo), +month, 0)).toISOString().slice(0, 10);
  const end = ed ? (ey || (em < mo ? String(+y + 1) : y)) + '-' + em + '-' + ed : day ? start : monthEnd;
  return { start, end, exact: !!day };
}
export function watchEntries(
  data: RankingsData,
  favorites: ReadonlySet<string>,
  now: Date,
): WatchEntry[] {
  const day = myt(now).slice(0, 10);
  const usDay = easternDay(now);
  const result: (WatchEntry & { sort: string })[] = [];
  for (const t of data.tours) {
    const tour = t.id === 'DP_WORLD' ? 'DP World Tour' : t.id;
    const links = tourLinks(t.id);
    const seen = new Set<string>();
    for (const e of [...(t.liveTournaments ?? []), ...t.upcomingEvents]) {
      const w = eventWindow(e.dates);
      const key = e.nameZh + '|' + w?.start;
      if (!w || seen.has(key) || w.end < day) continue;
      seen.add(key);
      if ('state' in e && e.state === 'FINAL') continue;
      const present =
        'leaders' in e ? e.leaders.filter((p) => favorites.has(playerKey(p.player, t.id))) : [];
      result.push({
        id: t.id + ':' + e.id,
        category: w.exact && w.start <= day ? 'today' : 'upcoming',
        sort: w.start,
        tour,
        title: localText(e.nameZh),
        when: localText(e.dates),
        detail: [localText(e.venue), ...present.map((p) => localText(p.player))].join(' · '),
        favorite: !!present.length,
        links,
      });
    }
    result.push({
      id: 'videos:' + t.id,
      category: 'replay',
      tour,
      title: tour + ' · 官方视频库',
      when: '赛事集锦',
      sort: '',
      links,
    });
  }
  for (const league of ['tgl', 'wtgl'] as const) {
    const tour = league.toUpperCase();
    const roster = data[league === 'tgl' ? 'tglRoster' : 'wtglRoster'];
    for (const season of data[league] ?? []) {
      const names = new Map(season.teams.map((t) => [t.code, t.name]));
      for (const m of season.matches) {
        const when = fixtureTime(m);
        const date = m.start ? when.slice(0, 10) : m.dateET;
        const replay = replayUrl(league, season.year, m);
        if (m.score ? !replay : !date || date < (m.start ? day : usDay)) continue;
        const favorite = [m.away, m.home].some(
          (code) =>
            favorites.has(teamKey(league, code)) ||
            (roster?.year === season.year &&
              roster.teams[code]?.some((p) => favorites.has(playerKey(p.name)))),
        );
        const site = 'https://' + league + 'golf.com';
        result.push({
          id: [league, season.year, m.id].join(':'),
          tour,
          sort: when,
          when,
          category: replay ? 'replay' : m.start && date === day ? 'today' : 'upcoming',
          title: [names.get(m.away) ?? m.away, names.get(m.home) ?? m.home].join(
            m.score ? '  ' + m.score.join(' : ') + '  ' : ' vs ',
          ),
          detail: m.stage,
          favorite,
          links: [
            { label: '比赛详情', href: site + '/match/' + season.year + '/' + m.id },
            replay
              ? { label: '爱奇艺回放', href: replay }
              : { label: '官方转播指南', href: site + '/how-to-watch' },
          ],
        });
      }
    }
    result.push({
      id: league + '-final',
      category: 'replay',
      tour,
      title: tour + ' · 决赛集锦',
      when: '官方视频',
      links: [{ label: '观看集锦', href: FINALS[league] }, ...CHANNELS.slice(1)],
      sort: '',
    });
  }
  return result.sort(
    (a, b) =>
      a.category.localeCompare(b.category) ||
      Number(!!b.favorite) - Number(!!a.favorite) ||
      (a.category === 'replay' ? -1 : 1) * a.sort.localeCompare(b.sort),
  );
}

export const CHANNELS: WatchLinkItem[] = [
  {
    label: '直播排期',
    kind: 'watch',
    href: 'https://www.spotvnow.com/upcoming/6875046bd3127919ef7f6fc2',
  },
  {
    label: '爱奇艺回看',
    kind: 'replay',
    href: 'https://sports.iqiyi.com/resource/pc/index_pc.html#/specialProgramNew/880459781',
  },
  { label: 'YouTube', kind: 'youtube', href: 'https://www.youtube.com/@TGL' },
];

export const FINALS: Record<League, string> = {
  tgl: 'https://www.youtube.com/playlist?list=PLMmPzrHqSGUrSopM5Fc3byG77y0Mavqwc',
  wtgl: 'https://www.youtube.com/watch?v=BhFoNF-Zb28',
};

// Match IDs and replay pages verified against the 2026 WTGL schedule on iQIYI Sports.
const WTGL_REPLAYS: Record<number, string> = {
  200: '2586kofow9g',
  201: '2cvhju2xyvg',
  202: '11lfrd1dumw',
  205: '15i0wq0dx9o',
};

export function replayUrl(league: League, year: number, match: TglMatch) {
  const id = league === 'wtgl' && year === 2026 && match.score && WTGL_REPLAYS[match.id];
  return id ? `https://sports.iqiyi.com/resource/pcw/play/${id}` : undefined;
}

export function teamFixtures(data: RankingsData, league: League, code: string, now: Date) {
  const current = myt(now);
  const usDay = easternDay(now);
  const rows = (data[league] ?? [])
    .flatMap((s) =>
      s.matches
        .filter((m) => m.home === code || m.away === code)
        .map((m) => {
          const date = fixtureTime(m);
          return {
            date,
            played: !!m.score,
            upcoming: m.start ? date >= current : !!m.dateET && m.dateET >= usDay,
            text:
              date +
              (m.start ? ' MYT' : '') +
              ' · ' +
              m.away +
              ' ' +
              (m.score?.join(' : ') ?? 'vs') +
              ' ' +
              m.home,
          };
        }),
    )
    .sort((a, b) => a.date.localeCompare(b.date));
  return {
    latest: rows.filter((r) => r.played).at(-1)?.text,
    next: rows.find((r) => !r.played && r.upcoming)?.text,
  };
}
