import type { MastersScoreEntry, RoundRecord, WeeklyBookingRecord } from '../types';
import { bookingLineup } from './bookingDates';
import { COMPETITORS, FINAL_CONFIG, publicCards, validNine } from './mastersFinals';
import { parseScoreExtrasFromNote } from './scoreExtras';
import { seasonOfDate, seasonOpenerDate } from './season';

const DAY = 86400000;
export function shift(date: string, days: number) {
  return new Date(Date.parse(date) + days * DAY).toISOString().slice(0, 10);
}
export function monday(date: string) {
  return shift(date, -(new Date(date).getUTCDay() + 6) % 7);
}
export const weekLabel = (week: string) => week + ' 至 ' + shift(week, 6).slice(5);
export const names = (ids: string[]) => ids.join('、').toUpperCase();
const courseKey = (name: string) => name.trim().replace(/\s+/g, ' ').toLowerCase();
const average = (rows: RoundRecord[]) => rows.reduce((sum, r) => sum + r.score, 0) / rows.length;
export const recent = (rows: RoundRecord[]) => rows.length ? +average(rows.slice(-5)).toFixed(1) : null;
const finalDate = FINAL_CONFIG.finalDate;

export type Card = RoundRecord & {
  eagles: number; holeInOnes: number; week: string; group: string; improvement: number | null; monthlyBest: boolean; monthlyBreak: number | null;
};

// A booking can share its date and course with another tee time. Respect any
// explicit slot and group on the card, including cards entered from the home grid.
export function matchesBooking(card: Card, booking: Pick<WeeklyBookingRecord, 'playDate' | 'courseName'> &
    Partial<Pick<WeeklyBookingRecord, 'teeTime' | 'teeBox' | 'editStatus' | 'selectedPartners' | 'manualOnly'>>) {
  if (card.date !== booking.playDate || card.group === 'masters' ||
      courseKey(card.course) !== courseKey(booking.courseName || 'Bukit Jalil')) return false;
  const time = card.note?.match(/\b\d{1,2}:\d{2}\b/)?.[0];
  const tee = card.note?.match(/\bTee\s+(\w+)/i)?.[1];
  if (time && booking.teeTime && time.padStart(5,'0') !== booking.teeTime.split(':').slice(0,2).join(':').padStart(5,'0')) return false;
  if (tee && booking.teeBox && tee !== booking.teeBox) return false;
  const lineup = booking.editStatus === 'synced' ? bookingLineup(booking) : [];
  if (lineup.length) {
    const roster = [...lineup].sort();
    if (!roster.includes(card.playerId as (typeof roster)[number])) return false;
    if (card.group) return card.group.split('|').at(-1) === roster.join('/');
  }
  return Boolean(card.group) || !/同组[:：]/.test(card.note ?? '');
}

// A shared day and course alone cannot identify a flight. Match reciprocal rosters,
// including tee slots when available. Reject ambiguous duplicate cards in duels.
function flight(r: RoundRecord, bookings: WeeklyBookingRecord[]) {
  const course = courseKey(r.course);
  const prefix = r.date + '|' + course + '|';
  const note = r.note || '';
  const slot = note.match(/\b\d{1,2}:\d{2}\b|Tee \w+/gi)?.join(' ') || '';
  const tag = note.match(/(?:^|[·\s])同组[:：]\s*([a-z]+(?:\s*\/\s*[a-z]+)+)(?=\s|·|$)/i);
  if (tag) {
    const ids = tag[1].toLowerCase().split(/\s*\/\s*/).sort();
    if (!ids.includes(r.playerId) || ids.length > 4 || new Set(ids).size !== ids.length) return '';
    return prefix + slot + '|' + ids.join('/');
  }
  if (/同组[:：]/.test(note)) return '';
  const records = bookings.filter(b => b.editStatus === 'synced' && b.playDate === r.date &&
    courseKey(b.courseName) === course && bookingLineup(b).length);
  if (records.length !== 1) return '';
  const b = records[0];
  const ids = [...bookingLineup(b)].sort();
  const bookedSlot = [b.teeTime, b.teeBox && 'Tee ' + b.teeBox].filter(Boolean).join(' ');
  if (slot && slot !== bookedSlot) return '';
  return ids.includes(r.playerId as (typeof ids)[number]) ? prefix + bookedSlot + '|' + ids.join('/') : '';
}

export function mastersFinalRounds(
  finals: MastersScoreEntry[],
  ids: string[],
  today: string,
): RoundRecord[] {
  if (today < finalDate) return [];
  return publicCards(finals).scores
    .filter((s) => ids.includes(s.memberId))
    .map((s) => ({
      id: 'masters-' + s.memberId,
      playerId: s.memberId,
      date: finalDate,
      course: 'Bukit Jalil Masters',
      front9: s.front9,
      back9: s.back9,
      score: s.front9 + s.back9,
      pars: s.pars,
      birdies: s.birdies,
      putts: 0,
      note: s.note ?? '',
    }));
}

export function mergeUnifiedRounds(
  regularRounds: RoundRecord[],
  finals: MastersScoreEntry[],
  ids: string[],
  today: string,
): { rounds: RoundRecord[]; mastersIds: Set<string> } {
  const competitors: string[] = COMPETITORS;
  const official = mastersFinalRounds(finals, ids, today);
  const mastersIds = new Set(official.map((r) => r.id));
  const officialPlayerIds = new Set(official.map((r) => r.playerId));
  const dedupedRegular = regularRounds.filter(
    (r) => !(r.date === finalDate && (officialPlayerIds.has(r.playerId) || (official.length > 0 && competitors.includes(r.playerId)))),
  );
  const rounds = [...dedupedRegular, ...official].sort(
    (a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id),
  );
  return { rounds, mastersIds };
}

export function clubCards(rounds: RoundRecord[], bookings: WeeklyBookingRecord[], finals: MastersScoreEntry[],
  ids: string[], today: string): Card[] {
  const competitors: string[] = COMPETITORS;
  const official = mastersFinalRounds(finals, ids, today);
  const officialPlayerIds = new Set(official.map(r => r.playerId));
  // The championship owns this date for its six official players and any published guest card.
  // Never infer missing cards from other records or count a duplicate manual entry as a second round.
  const regular = rounds.filter(r => ids.includes(r.playerId) && r.date <= today &&
    /^\d{4}-\d{2}-\d{2}$/.test(r.date) && Number.isFinite(Date.parse(r.date)) && shift(r.date, 0) === r.date &&
    r.course?.trim() && validNine(r.front9) && validNine(r.back9) && r.front9 + r.back9 === r.score &&
    !(r.date === finalDate && (competitors.includes(r.playerId) || officialPlayerIds.has(r.playerId))));
  const history = new Map<string, RoundRecord[]>();
  const result: Card[] = [];
  for (const r of [...regular, ...official].sort((a,b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id))) {
    const past = history.get(r.playerId) ?? [];
    const prior = past.filter(p => p.date < r.date);
    const base = recent(prior);
    // Stored PB can already include this card. Derive monthly achievements only
    // from dated cards, so corrections and backfills also update past awards.
    const month = r.date.slice(0, 7);
    const earlier = past.filter(p => p.date.startsWith(month));
    const previousBest = Math.min(...earlier.map(p => p.score));
    const monthlyBreak = [80, 90, 100].find(limit => r.score < limit && previousBest >= limit);
    const { eagles: rawEagles, holeInOnes: rawHio } = parseScoreExtrasFromNote(r.note);
    const validBasic = [r.pars, r.birdies].every(v => Number.isInteger(v) && v >= 0) && r.pars + r.birdies <= 18;
    const validExtras = [r.pars, r.birdies, rawEagles, rawHio].every(v => Number.isInteger(v) && v >= 0) &&
      r.pars + r.birdies + rawEagles + rawHio <= 18;
    result.push({
      ...r,
      pars: validBasic ? r.pars : 0,
      birdies: validBasic ? r.birdies : 0,
      eagles: validExtras ? rawEagles : 0,
      holeInOnes: validExtras ? rawHio : 0,
      week: monday(r.date),
      group: official.includes(r) ? (competitors.includes(r.playerId) ? 'masters' : '') : flight(r, bookings),
      improvement: base === null ? null : +(base - r.score).toFixed(1),
      monthlyBest: earlier.length > 0 && r.score < previousBest,
      monthlyBreak: monthlyBreak ?? null,
    });
    past.push(r);
    history.set(r.playerId, past);
  }
  return result;
}

export function duel(cards: Card[], a: string, b: string) {
  const groups = new Map<string, Card[]>();
  for (const r of cards) {
    if (!r.group || ![a,b].includes(r.playerId)) continue;
    const group = groups.get(r.group) ?? [];
    group.push(r);
    groups.set(r.group, group);
  }
  const games = [...groups.values()].flatMap(group => {
    const left = group.find(r => r.playerId === a);
    const right = group.find(r => r.playerId === b);
    if (!left || !right || left === right || group.length !== 2) return [];
    const diff = right.score - left.score;
    return [{ left, right, diff, result: diff > 0 ? '胜' : diff < 0 ? '负' : '平' }];
  }).reverse();
  const wins = games.filter(g => g.diff > 0).length;
  const losses = games.filter(g => g.diff < 0).length;
  const streak = games.findIndex(g => g.result !== games[0].result);
  return { games, wins, losses, ties: games.length - wins - losses,
    streak: streak < 0 ? games.length : streak,
    margin: games.length ? +(games.reduce((s,g) => s + Math.abs(g.diff),0) / games.length).toFixed(1) : 0,
    best: Math.max(0, ...games.map(g => g.diff)) };
}

// Metrics are sorted high to low. Negative values reward smaller gaps and scores.
const themes = [
  ['战胜自己', '比此前最多五场的均杆少得最多，至少有一场历史成绩。', (r: Card) => r.improvement, 0.1, '少', '杆'],
  ['后九逆转', '后九比前九少得最多，至少少一杆。', (r: Card) => r.front9 - r.back9, 1, '少', '杆'],
  ['保帕大战', '单场保帕最多，至少保一个帕。', (r: Card) => r.pars, 1, '', '个帕'],
  ['稳扎稳打', '前后九杆数相差最小。', (r: Card) => -Math.abs(r.front9 - r.back9), -Infinity, '相差', '杆'],
  ['捕鸟行动', '单场小鸟最多，至少抓一只。', (r: Card) => r.birdies, 1, '', '只小鸟'],
  ['后九冲刺', '单场后九总杆最低。', (r: Card) => -r.back9, -Infinity, '后九 ', '杆'],
] as const;
export function challenge(week: string, rows: Card[]) {
  const index = Math.floor((Date.parse(week) - Date.parse('2026-12-21')) / DAY / 7);
  const [title, rule, metric, minimum, prefix, unit] = themes[(index % themes.length + themes.length) % themes.length];
  const scores = new Map<string, number>();
  for (const r of rows) {
    if (r.week !== week) continue;
    const n = metric(r);
    if (n === null || n < minimum) continue;
    scores.set(r.playerId, Math.max(n, scores.get(r.playerId) ?? -Infinity));
  }
  const sorted = [...scores].sort((a,b) => b[1] - a[1]);
  const table = sorted.map(([id,n]) => ({ id, value: prefix + Math.abs(n) + unit, first: n === sorted[0][1] }));
  const winners = table.filter(t => t.first).map(t => t.id);
  return { title, rule, table, winners };
}

export type Honor = { title: string; ids: string[]; value: string; date: string };
export function honors(cards: Card[], month: string): Honor[] {
  const rows = cards.filter(r => r.date.startsWith(month));
  const people = [...new Set(rows.map(r => r.playerId))];
  const awards: Honor[] = [];
  function award(title: string, metric: (rs: Card[]) => number, unit: string, minimum = -Infinity) {
    const values = people.map(id => metric(rows.filter(r => r.playerId === id)));
    const best = Math.max(...values);
    if (!Number.isFinite(best) || best < minimum) return;
    awards.push({ title, ids: people.filter((_,i) => values[i] === best), date: month, value: Math.abs(best) + unit });
  }
  award('月度最低杆', rs => -Math.min(...rs.map(r => r.score)), '杆');
  award('进步之星', rs => Math.max(...rs.map(r => r.improvement ?? 0)), '杆', 0.1);
  award('捕鸟达人', rs => rs.reduce((s,r) => s + r.birdies,0), '只小鸟', 1);
  award('稳定之星', rs => rs.length < 3 ? -Infinity :
    Math.min(...rs.map(r => r.score)) - Math.max(...rs.map(r => r.score)), '杆极差');
  award('后九之王', rs => -Math.min(...rs.map(r => r.back9)), '杆');
  award('逆转之王', rs => Math.max(...rs.map(r => r.front9 - r.back9)), '杆', 1);
  award('铁杆球友', rs => rs.length, '场');
  for (const r of rows) {
    const add = (title: string) => awards.push({ title, ids: [r.playerId], date: r.date, value: r.score + '杆' });
    if (r.monthlyBest) add('刷新本月最佳');
    if (r.monthlyBreak) add('本月首次破' + r.monthlyBreak);
  }
  return awards;
}

export function archive(cards: Card[], current: string) {
  const weeks = [...new Set(cards.map(c => c.week))].reverse();
  const awards = [...new Set(cards.map(c => c.date.slice(0, 7)))].flatMap(m => honors(cards, m));
  for (const w of weeks) {
    if (w === current) continue;
    const c = challenge(w, cards);
    if (c.winners.length) awards.push({
      title: '周冠军 · ' + c.title, ids: c.winners, date: shift(w, 6), value: c.table[0].value,
    });
  }
  awards.sort((a, b) => b.date.localeCompare(a.date));
  return { cards, weeks, awards };
}

export function reportWeek(hash: string) {
  const week = /^#report-(\d{4}-\d{2}-\d{2})$/.exec(hash)?.[1];
  return week && Number.isFinite(Date.parse(week)) && monday(week) === week ? week : '';
}

// Highlight just one verified encounter, preferring a comeback or close finish.
function highlight(rows: Card[]) {
  const ids = [...new Set(rows.map(r => r.playerId))];
  const games = ids.flatMap((a, i) => ids.slice(i + 1).flatMap(b => duel(rows, a, b).games));
  const closest = games.sort((a, b) => Math.abs(a.diff) - Math.abs(b.diff))[0];
  if (!closest) return '';
  const [winner, other] = closest.diff >= 0 ? [closest.left, closest.right] : [closest.right, closest.left];
  const a = winner.playerId.toUpperCase();
  const b = other.playerId.toUpperCase();
  const gap = winner.front9 - other.front9;
  const margin = Math.abs(closest.diff);
  if (!margin) return a + ' 和 ' + b + ' 打成平手，两人都交出 ' + winner.score + ' 杆。';
  if (gap > 0) return a + ' 前九落后 ' + b + ' ' + gap + ' 杆，后九打出 ' + winner.back9 + ' 杆，最终反超 ' + margin + ' 杆。';
  return a + ' 和 ' + b + ' 同场交锋，' + a + ' 以 ' + margin + ' 杆优势胜出。';
}

export function report(week: string, cards: Card[], currentWeek: string) {
  const rows = cards.filter(r => r.week === week);
  if (!rows.length) return '';
  const best = Math.min(...rows.map(r => r.score));
  const leaders = [...new Set(rows.filter(r => r.score === best).map(r => r.playerId))];
  const games = challenge(week, rows);
  const season = seasonOfDate(rows.at(-1)!.date);
  const opener = seasonOpenerDate(season);
  const isOpener = rows.some(row => row.date === opener);
  const lines = ['⛳ KL Fairway 球友周报 · ' + season + ' 赛季 · ' + weekLabel(week) + (isOpener ? '（揭幕战）' : ''),
    names(leaders) + ' 打出本周最低 ' + best + ' 杆',
    '已录入 ' + new Set(rows.map(r => r.playerId)).size + ' 人 · ' + rows.length + ' 张球卡（总杆）'];
  const story = highlight(rows);
  if (story) lines.push('本周看点 · ' + story);
  for (const r of rows) {
    const facts = [r.monthlyBreak && '本月首次破' + r.monthlyBreak, r.monthlyBest && '刷新本月最佳', r.improvement && r.improvement > 0 && '比近期均杆少 ' + r.improvement + ' 杆',
      r.front9 > r.back9 && '后九比前九少 ' + (r.front9 - r.back9) + ' 杆', r.holeInOnes > 0 && '一杆进洞 ' + r.holeInOnes + ' 次', r.eagles > 0 && '抓鹰 ' + r.eagles + ' 只', r.birdies > 0 && '抓鸟 ' + r.birdies + ' 只',
      r.pars > 0 && '保帕 ' + r.pars + ' 个'].filter(Boolean);
    lines.push(r.date.slice(5) + ' · ' + r.course + ' · ' + names([r.playerId]) + ' ' + r.score +
      ' 杆（' + r.front9 + ' + ' + r.back9 + '）' + (facts.length ? '，' + facts.join('，') : ''));
  }
  if (games.winners.length) lines.push('🏆 ' + games.title + (week === currentWeek ? ' 暂时领先' : ' 胜出') +
    ' · ' + names(games.winners) + ' · ' + games.table[0].value);
  lines.push('下周挑战 · ' + challenge(shift(week,7), []).title);
  return lines.join('\n');
}
