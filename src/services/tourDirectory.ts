import type { NewsItem, RankingsData } from '../types';
import { normalizeFavoritePlayerKey as normalize } from './golfBackend';
import translations from '../data/golfzonLanguages.json';
import archive from '../data/golfzonResults.json';
import dynamic from '../data/playerProfilesDynamic.json';
import { CURATED_PLAYER_PROFILES, getLocalPlayerPhotoUrl } from '../data/playerProfiles';

export type Lang = 'zh' | 'ko';
export function localText(s: string, lang: Lang = 'zh') {
  const fromSource = lang === 'zh' ? /[가-힣]/.test(s) : /[\u4e00-\u9fff]/.test(s);
  return fromSource ? (translations as Record<string, string>)[s] || s : s;
}
export const teamKey = (league: string, code: string) => normalize('team ' + league + ' ' + code);
const aliases = new Map<string, string>();
for (const p of CURATED_PLAYER_PROFILES) {
  for (const name of p.aliases ?? []) aliases.set(normalize(name), normalize(p.nameEn));
}
export function playerKey(name: string, tour = '') {
  if (tour === 'GTOUR' || tour === 'WGTOUR') {
    // Keep suffixes for same-name players. The existing cloud key accepts ASCII.
    return (
      'golfzon ' +
      tour.toLowerCase() +
      ' ' +
      Array.from(name.normalize('NFC'))
        .map((c) => c.codePointAt(0)!.toString(16))
        .join(' ')
    );
  }
  const key = normalize(name);
  return aliases.get(key) || key;
}
export interface RecordLine {
  date: string;
  title: string;
  result: string;
}
export interface Subject {
  id: string;
  name: string;
  zh?: string;
  ko?: string;
  country?: string;
  countryZh?: string;
  type: 'team' | 'player';
  tours: string[];
  labels: string[];
  koLabels?: string[];
  records: RecordLine[];
  teams: string[];
  roster?: string[];
  gender?: 'men' | 'women';
  league?: 'tgl' | 'wtgl';
  code?: string;
  photo?: string;
}
function init(id: string, name: string, type: Subject['type'] = 'player'): Subject {
  return { id, name, type, tours: [], labels: [], records: [], teams: [] };
}
export function buildDirectory(data: RankingsData) {
  const map = new Map<string, Subject>();
  function add(id: string, name: string, tour: string, type: Subject['type'] = 'player') {
    const entry = map.get(id) ?? init(id, name, type);
    if (tour && !entry.tours.includes(tour)) entry.tours.push(tour);
    map.set(id, entry);
    return entry;
  }
  for (const gender of ['men', 'women'] as const) {
    for (const r of [
      ...(gender === 'men' ? data.menWorldRanking : data.womenWorldRanking),
      ...((gender === 'men' ? data.menChinaOutsideTop100 : data.womenChinaOutsideTop100) ?? []),
    ]) {
      const p = add(playerKey(r.player), r.player, gender === 'men' ? 'OWGR' : 'Rolex');
      p.zh = r.playerZh;
      p.gender = gender;
      p.country = r.country;
      p.labels.push('世界排名 #' + r.rank);
    }
  }
  for (const t of data.tours) {
    const kr = t.id === 'GTOUR' || t.id === 'WGTOUR';
    const entry = (name: string, country: string) => {
      const p = add(playerKey(name, t.id), name.split(' (')[0], t.id);
      p.country ||= country;
      if (kr) {
        p.ko = name;
        p.zh = localText(name);
        p.gender = t.id === 'GTOUR' ? 'men' : 'women';
      } else p.zh ||= name.match(/[（(]([^()（）]+)[)）]/)?.[1];
      return p;
    };
    for (const r of t.standings) {
      const p = entry(r.player, r.country);
      if (kr) p.koLabels = [t.id + ' #' + r.rank + ' · ' + r.points];
      p.labels.push(t.id + ' #' + r.rank + ' · ' + localText(r.points));
    }
    for (const b of t.liveTournaments ?? []) {
      for (const r of b.leaders) {
        const p = entry(r.player, r.country);
        if (b.state !== 'UPCOMING')
          p.records.push({ date: b.dates, title: b.nameZh, result: [r.pos, r.total].join(' · ') });
      }
    }
    for (const ev of t.pastEvents) {
      if (!ev.winner) continue;
      const p = map.get(playerKey(ev.winner, t.id));
      if (p && !p.records.some((r) => r.title === ev.nameZh))
        p.records.push({ date: ev.dates, title: ev.nameZh, result: ev.winningScore || ev.winner });
    }
  }
  for (const league of ['tgl', 'wtgl'] as const) {
    const roster = league === 'tgl' ? data.tglRoster : data.wtglRoster;
    const seasons = data[league] ?? [];
    for (const season of seasons) {
      for (const t of season.teams) {
        const s = add(teamKey(league, t.code), t.name, league.toUpperCase(), 'team');
        s.league = league;
        s.code = t.code;
        if (!s.labels.length)
          s.labels.push(season.year + ' · ' + t.points + ' 分 · ' + t.won + ' 胜 ' + t.lost + ' 负');
        if (roster?.year === season.year) {
          s.roster = [];
          for (const person of roster.teams[t.code] ?? []) {
            const p = add(playerKey(person.name), person.name, league.toUpperCase());
            p.gender ||= league === 'tgl' ? 'men' : 'women';
            p.country ||= person.country;
            p.teams.push(s.id);
            s.roster.push(p.id);
          }
        }
      }
    }
  }
  for (const r of [...CURATED_PLAYER_PROFILES, ...Object.values(dynamic.profiles)]) {
    const tour = r.tour?.split(' / ')[0] || '';
    const p = add(
      playerKey(r.nameEn),
      r.nameEn,
      (
        {
          'PGA TOUR': 'PGA',
          'PGA Tour': 'PGA',
          'LPGA Tour': 'LPGA',
          'DP World Tour': 'DP_WORLD',
        } as Record<string, string>
      )[tour] || tour,
    );
    p.zh ||= r.nameZh;
    p.country ||= r.country;
    p.countryZh ||= r.countryZh;
    if ('hasLocalPhoto' in r && r.hasLocalPhoto) p.photo = getLocalPlayerPhotoUrl(r.slug);
    if (!p.gender && r.tour?.includes('LPGA')) p.gender = 'women';
    if (!p.gender && /^(PGA|DP World)/.test(tour)) p.gender = 'men';
  }
  const korean = new Map<string, Subject | null>();
  for (const p of map.values()) if (p.ko) korean.set(p.ko, korean.has(p.ko) ? null : p);
  const chinaKeys = new Map<string, string>();
  const names = Array.from(map.values()).filter((p) => p.type === 'player' && !p.ko && p.zh);
  const countries: Record<string, string> = { KR: 'KOR', CN: 'CHN' };
  const regions = new Map(Object.values(dynamic.profiles).map((p) => [p.country, p.countryZh]));
  const tokens = (name: string) => normalize(name).split(' ').sort().join(' ');
  for (const row of archive.leaderboard) {
    const named = names.filter(
      (p) =>
        p.zh === row.nameCn &&
        p.country === countries[row.country] &&
        tokens(p.name) === tokens(row.nameEn),
    );
    const same =
      (row.country === 'KR' ? korean.get(row.nameKr) : null) ??
      (named.length === 1 ? named[0] : undefined);
    const key = same?.id || 'china open ' + row.playerCode;
    const p = add(key, row.nameEn, 'China Open');
    p.zh ||= row.nameCn;
    p.ko ||= row.nameKr;
    p.country ||= row.country;
    if (same?.id.startsWith('golfzon ')) p.name = row.nameEn;
    p.records.push({
      date: '2026-12-20',
      title: 'GOLFZON China Open',
      result: row.pos + ' · ' + row.total + ' (' + row.rounds.join(' / ') + ')',
    });
    chinaKeys.set(row.playerCode, p.id);
  }
  for (const p of map.values()) {
    if (p.country) p.countryZh ||= regions.get(countries[p.country] || p.country);
    p.records.sort((a, b) => b.date.localeCompare(a.date));
  }
  return { map, chinaKeys };
}
export function nameOf(p: Subject, lang: Lang = 'zh') {
  return lang === 'ko' ? p.ko || p.name : p.zh || p.name;
}
const compact = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\s\p{P}\p{M}]/gu, '');
// Headlines outrank passing mentions and publisher tags.
export function relevance(item: NewsItem, people: Subject[]) {
  const names = people
    .flatMap((p) => [p.name, p.zh, p.ko])
    .filter((n): n is string => !!n && (n.length >= 3 || /^[\p{Script=Han}]{2}$/u.test(n)))
    .map(compact)
    .filter(Boolean);
  const has = (raw: string) => {
    const text = compact(raw);
    return names.some((n) => text.includes(n));
  };
  if (has(item.titleZh || '') || has(item.titleEn || '')) return 3;
  if (has(item.summaryZh || '') || has(item.keyTakeaway || '')) return 2;
  return item.tags?.some(has) ? 1 : 0;
}
export function mentions(item: NewsItem, people: Subject[]) {
  return relevance(item, people) > 0;
}
export function matchesName(p: Subject, q: string) {
  const query = compact(q);
  if (!query) return true;
  return [p.name, p.zh, p.ko, p.country, p.countryZh, p.code, ...p.tours].some(
    (n) => n && compact(n).includes(query),
  );
}

const directories = new WeakMap<RankingsData, ReturnType<typeof buildDirectory>>();
export function directoryFor(data: RankingsData) {
  let directory = directories.get(data);
  if (!directory) {
    directory = buildDirectory(data);
    directories.set(data, directory);
  }
  return directory;
}
export function followedPeople(data: RankingsData, keys: ReadonlySet<string>) {
  const { map } = directoryFor(data);
  return Array.from(keys, (k) => map.get(k) ?? init(k, k, k.startsWith('team ') ? 'team' : 'player'));
}
export function recordText(r: RecordLine, lang: Lang = 'zh') {
  return [localText(r.date, lang), localText(r.title, lang), localText(r.result, lang)].join(' · ');
}
