import type { CoreMemberId, RankingsData, WeeklyBookingRecord } from '../types';
import { bookingLineup, roundTiming, type bookingCycle } from './bookingDates';
import { matchesBooking, monday, report, type Card } from './club';
import { scheduleExpired } from './tourSchedule';

export type Versions = Record<string, string>;
export type Task = { date: string; label: string; admin: boolean };
export type ClubSignals = { versions: Versions; tasks: Task[] };

// Short change tokens only. Do not persist names, scores or the text of the articles.
export function version(value: unknown) {
  const text = JSON.stringify(value) ?? '';
  let n = 2166136261;
  for (let i = 0; i < text.length; i++) n = Math.imul(n ^ text.charCodeAt(i), 16777619);
  return (n >>> 0).toString(36);
}

export function tourSignals(data: RankingsData, now = new Date()): Versions {
  const result: Versions = {};
  const indoor: string[] = [];
  for (const tour of data.tours) {
    const key = 'rankings.' + tour.id;
    const next = tour.upcomingEvents.find(e => !scheduleExpired(e.dates, now));
    const stage = (tour.liveTournaments ?? []).map(t => [t.id,
      t.state === 'FINAL' ? 'final' : t.state === 'UPCOMING' ? 'next'
      : t.activeRound >= 4 ? 'last' : 'live']);
    const events = tour.pastEvents.slice(0, 3).map(e => [e.id, e.winner, e.winningScore]);
    if (tour.id.endsWith('GTOUR')) {
      indoor.push(version([tour.id, events, stage.filter(e => e[1] === 'final')]));
      continue;
    }
    result[key + '.live'] = version([next?.id, next?.dates, stage]);
    result[key + '.upcoming'] = version(tour.upcomingEvents.map(e => [e.id,e.dates,e.venue]));
    result[key + '.past'] = version(events);
  }
  result['rankings.gtour.golfzon'] = version(indoor);
  result['rankings.gtour.tgl'] = version([...(data.tgl ?? []), ...(data.wtgl ?? [])]
    .map(s => [s.year, s.matches.filter(m => m.score).map(m => [m.id,m.score])]));
  for (const [id, rows] of [['MEN_WORLD',data.menWorldRanking],['WOMEN_WORLD',data.womenWorldRanking]] as const) {
    result['rankings.world.' + id] = version(rows.map(r => [r.rank, r.player, r.points]));
  }
  return result;
}

export function clubSignals(cycle: ReturnType<typeof bookingCycle>, bookings: WeeklyBookingRecord[],
  skipped: string[], cards: Card[], member?: CoreMemberId | null): ClubSignals {
  const tasks: Task[] = [];
  const schedule: unknown[] = [];
  for (const date of cycle.scheduledDates) {
    const extra = cycle.extras.find(item => item.date === date);
    if (!extra && skipped.includes(date)) continue;
    const game = bookings.find(b => b.playDate === date);
    const tee = game?.teeTime || extra?.teeTime;
    const locked = game?.editStatus === 'synced';
    const lineup = locked ? bookingLineup(game) : [];
    const rsvp = member && game?.signups[member]?.status;
    const playing = !!member && rsvp !== 'out' && (locked ? lineup.includes(member) : rsvp === 'in');
    const failed = extra?.status === 'failed' || extra?.status === 'uncertain';
    const { scoresOpenAt, finishesAt } = roundTiming(date, tee);
    const interested = playing || rsvp === 'in' || rsvp === 'maybe' || member === 'jmh';
    schedule.push([date,extra?.title,interested && [tee,game?.teeBox,game?.courseName,locked,lineup]]);
    if (!member) continue;
    if (member === 'jmh' && cycle.now < finishesAt) {
      if (failed || game?.editStatus === 'failed') {
        tasks.push({date, label:'核实订场结果', admin:true});
      } else if ((game?.bookingId || tee) && !locked && (!game || game.editStatus === 'idle')) {
        tasks.push({date, label:'确认上场名单', admin:true});
      }
    }
    if (failed) continue;
    // The booking page accepts responses until the previous day.
    if (date > cycle.today && !locked && (!rsvp || rsvp === 'maybe') &&
        !(member === 'jmh' && !game?.manualOnly)) {
      tasks.push({date, label:'确认是否参加', admin:false});
    }
    if (cycle.now >= scoresOpenAt && playing && game && (!extra || ['manual','booked'].includes(extra.status)) &&
        !cards.some(card => card.playerId === member && matchesBooking(card,game))) {
      tasks.push({date, label:'提交成绩', admin:false});
    }
  }
  const scores = cards.map(c => [c.date,c.playerId,c.score,c.course]).sort();
  const week = monday(cycle.today);
  const latestWeek = cards.at(-1)?.week;
  const versions: Versions = {
    'squad.booking': version(schedule),
    'squad.leaderboard': version(scores),
    'squad.report': version(latestWeek ? report(latestWeek,cards,week) : ''),
    'squad.challenge': week,
  };
  return {tasks,versions};
}

export function acknowledge(seen: Versions, versions: Versions, ids: string[] = []) {
  let next = seen;
  for (const [id, value] of Object.entries(versions)) {
    if (seen[id] === value || (seen[id] !== undefined && !ids.includes(id))) continue;
    if (next === seen) next = {...seen};
    next[id] = value;
  }
  return next;
}

export function changed(seen: Versions, versions: Versions, prefix: string) {
  return Object.keys(versions).some(id => (id === prefix || id.startsWith(prefix + '.')) &&
    seen[id] !== undefined && seen[id] !== versions[id]);
}
