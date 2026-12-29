import type { MastersScoreEntry, SquadMember, WeeklyBookingRecord } from '../types';
import { type bookingCycle, bookingLineup, isRoundFinished } from './bookingDates';
import { careerMedals, type MedalBook } from './careerMedals';
import { monday, names, shift, type Card } from './club';
import { calculateFinals, FINAL_CONFIG, publicCards } from './mastersFinals';

export interface NewsItem {
  id: string;
  kind: 'weekly' | 'extra' | 'result' | 'medal' | 'banter';
  date: string;
  title: string;
  detail: string;
}

type Cycle = ReturnType<typeof bookingCycle>;
interface NewsInput {
  cycle: Cycle;
  bookings: WeeklyBookingRecord[];
  skipped: string[];
  cards: Card[];
  members: SquadMember[];
  finals?: MastersScoreEntry[];
  medals?: NewsItem[];
}

function dayLabel(date: string, today: string) {
  const day = '周' + '日一二三四五六'[new Date(date).getUTCDay()];
  if (date === today) return '今天' + day;
  if (monday(date) === monday(today)) return '本' + day;
  return monday(date) === shift(monday(today), 7) ? '下' + day : day;
}

// Match only complete flights. Course and date alone never establish a rivalry.
function flightResult(group: Card[]): NewsItem | undefined {
  const { date, group: key } = group[0];
  const roster = key.split('|').at(-1)?.split('/') ?? [];
  if (roster.length < 2 || roster.length !== group.length ||
      roster.some(id => group.filter(c => c.playerId === id).length !== 1)) return;
  const sorted = [...group].sort((a, b) => a.score - b.score);
  const low = sorted[0].score;
  const leaders = sorted.filter(c => c.score === low);
  const top = names(leaders.map(c => c.playerId));
  const second = sorted.filter(c => c.score === sorted[1].score);
  const title = leaders.length > 1
    ? `${top} 同打 ${low} 杆，${leaders.length === group.length ? '握手言和' : '并列最低杆'}`
    : `${top} 以 ${sorted[1].score - low} 杆优势战胜 ${names(second.map(c => c.playerId))}`;
  return {
    id: 'result-' + sorted[0].id, kind: 'result', date, title,
    detail: '同组总杆 · ' + sorted.map(c => c.playerId.toUpperCase() + ' ' + c.score).join(' / '),
  };
}

export function clubNews({ cycle, bookings, skipped, cards, members, finals = [], medals = [] }: NewsInput): NewsItem[] {
  const { today, defaultSat, extras } = cycle;
  const since = shift(today, -28);
  const upcoming: NewsItem[] = [];
  const recent: NewsItem[] = [];
  const groups = new Map<string, Card[]>();
  for (const card of cards) {
    if (!card.group || card.group === 'masters' || card.date < since || card.date > today) continue;
    const rows = groups.get(card.group) ?? [];
    rows.push(card);
    groups.set(card.group, rows);
  }
  for (const group of groups.values()) {
    const result = flightResult(group);
    if (result) recent.push(result);
  }

  // Use the same published net standings as the finals board, never raw partial cards.
  const published = publicCards(finals).scores;
  const date = FINAL_CONFIG.finalDate;
  if (published.length && date >= since && date <= today) {
    const board = calculateFinals(published, [], []);
    const champ = board.teams.find(t => t.champion);
    const winner = board.players[0];
    if (champ && board.players[1]?.rank !== 1) {
      recent.push({
        id: 'finals-' + date, kind: 'result', date,
        title: `年终总决赛 · ${winner.id.toUpperCase()} 夺得个人冠军`,
        detail: `个人净杆 ${winner.net} 杆，${champ.names} 以净杆合计 ${champ.total} 杆拿下团队冠军。`,
      });
    }
  }

  for (const day of cycle.scheduledDates) {
    const extra = extras.find(g => g.date === day);
    const game = bookings.find(b => b.playDate === day);
    const when = dayLabel(day, today);
    const kind = extra ? 'extra' : 'weekly';
    const id = kind + '-' + day;
    if (!extra && day === defaultSat && skipped.includes(day)) {
      upcoming.push({ id, kind, date: day, title: when + '休战', detail: '固定球局暂停，球杆也放一天假。' });
      continue;
    }
    if (recent.some(r => r.kind === 'result' && r.date === day)) continue;
    const time = game?.teeTime || extra?.teeTime;
    const confirmed = game?.editStatus === 'synced';
    const label = extra ? '临时加场' : '固定球局';
    const count = cards.filter(c => c.date === day && c.group && c.group !== 'masters').length;
    if (isRoundFinished(cycle.now, day, time) || (day === today && count > 0)) {
      if (count) recent.push({ id, kind, date: day, title: label + '正在收卡', detail: '同组成绩尚未核齐，胜负待定。' });
      continue;
    }
    const problem = extra?.status === 'failed' || extra?.status === 'uncertain';
    const schedule = problem ? (extra.status === 'failed' ? '抢位未成功' : '订场结果待核实')
      : time ? time + ' 开球' : '开球时间待定';
    const title = extra ? when + '临时加场' : when + (time || confirmed ? '照常下场' : '球局筹备中');
    const roster = confirmed ? bookingLineup(game) : [];
    const lineup = roster.length ? names(roster) + ' 已组队' : '';
    upcoming.push({
      id, kind, date: day, title,
      detail: [extra?.title || game?.courseName || 'Bukit Jalil', schedule, !problem && lineup].filter(Boolean).join(' · '),
    });
  }

  recent.push(...medals);

  // Don't infer that someone skipped a game from an absent score or unconfirmed RSVP.
  const quit = (game: WeeklyBookingRecord, id: string) =>
    game.signups?.[id as keyof typeof game.signups]?.status === 'out' &&
    !bookingLineup(game).some(p => p === id) && !cards.some(c => c.date === game.playDate && c.playerId === id);
  const weekly = bookings.filter(b => b.playDate >= since && b.playDate <= defaultSat &&
    new Date(b.playDate).getUTCDay() === 6 && !skipped.includes(b.playDate) && b.playDate !== date)
    .sort((a,b) => b.playDate.localeCompare(a.playDate));
  const latest = weekly[0];
  if (latest && latest.playDate === defaultSat) {
    const out = members.filter(m => quit(latest, m.id)).map(m => m.id);
    if (out.length) {
      const again = out.length === 1 && weekly[1] && quit(weekly[1], out[0]);
      recent.push({
        id: 'banter-' + defaultSat, kind: 'banter', date: defaultSat,
        title: names(out) + (again ? ' 又请假啦' : ' 这场请假'),
        detail: again ? '球杆又放假了，下回可得来过过招！' : '这回先让大家几杆，下次球场见！',
      });
    }
  }

  // Keep the latest completed flight visible even on busy weeks with many awards.
  recent.sort((a, b) => b.date.localeCompare(a.date));
  const latestResult = recent.findIndex(item => item.kind === 'result');
  if (latestResult < 0) return [...upcoming, ...recent];
  const [headline] = recent.splice(latestResult, 1);
  return [...upcoming.slice(0, 2), headline, ...upcoming.slice(2), ...recent];
}

// Reuse the hall's exact unlock dates. Historical PB and manual claims
// must not appear as new on-course accomplishments.
export function recentMedals(members: SquadMember[], cards: Card[], today: string,
  finals: MastersScoreEntry[], book?: MedalBook): NewsItem[] {
  const since = shift(today, -28);
  const stories: NewsItem[] = [];
  const published = publicCards(finals).scores;
  for (const member of members) {
    const medals = careerMedals(member, cards, book?.members[member.id], {
      members, today, finals: published, historyMap: book?.members,
    });
    const days = new Map<string, string[]>();
    for (const medal of medals) {
      if (!medal.unlocked || !medal.date || medal.date < since || medal.date > today ||
          !['event', 'card'].includes(medal.source)) continue;
      const titles = days.get(medal.date) ?? [];
      titles.push(medal.title);
      days.set(medal.date, titles);
    }
    for (const [date, titles] of days) {
      stories.push({
        id: 'medal-' + member.id + date, kind: 'medal', date,
        title: `${member.id.toUpperCase()} 解锁 ${titles.length} 枚奖章`,
        detail: titles.join('、'),
      });
    }
  }
  return stories;
}
