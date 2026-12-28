import { getMemberCultivation } from '../data/martialArts';
import type { AuthUser, ExtraRound, WeeklyBookingRecord } from '../types';
import { bookingCycle, MASTERS_BOOKING_DATE } from './bookingDates';
import { COMPETITORS, FINAL_CONFIG } from './mastersFinals';
import { names, monday, recent, type Card } from './club';

type Entry = { name: string; me: boolean; total: number };
export type PickEntry = Entry & { day: string; pick: string; title?: string };
export type Hub = {
  week: string; now: string; practice?:boolean; predictionVersion?:number;
  games: (Entry & { week: string; course: string; holes: 9 | 18 })[];
  picks: PickEntry[];
};
export type GameChoice = { course: string; holes: 9 | 18 };

function teeTime(tee?: string) {
  return tee && /^([01]?\d|2[0-3]):[0-5]\d$/.test(tee) ? tee.padStart(5,'0') : '';
}

export function fixture(day: string, bookings: WeeklyBookingRecord[]) {
  const masters = day === FINAL_CONFIG.finalDate;
  const slot = bookings.find(b => b.playDate === day);
  const players = masters ? [...COMPETITORS] :
    slot?.editStatus === 'synced' && slot.selectedPartners.length ? ['jmh', ...slot.selectedPartners] : [];
  const time = masters ? '07:33' : teeTime(slot?.teeTime);
  return { players, time, title: masters ? '年终总决赛' : new Date(day).getUTCDay() === 6 ? '周六球局' : '临时加场', course: slot?.courseName };
}

export type PredictionSchedule = { extras: ExtraRound[]; skipped: string[] };

export function predictionCalendar(now: number, schedule: PredictionSchedule,
  bookings: WeeklyBookingRecord[], picks: PickEntry[], extrasEnabled = true) {
  const cycle = bookingCycle(now, schedule.extras);
  const saturday = cycle.mastersWeek ? MASTERS_BOOKING_DATE : cycle.defaultSat;
  const skipped = schedule.skipped.includes(saturday);
  const scheduled = new Map(cycle.extras.map(g => [g.date, g]));
  const days = new Set([saturday, ...scheduled.keys(), ...picks.map(p => p.day)]);
  const options = [];
  for (const day of [...days].sort()) {
    const extra = scheduled.get(day);
    if (schedule.skipped.includes(day) || extra?.status === 'failed') continue;
    // Old picks may supply history but can never reopen an absent or cancelled event.
    if (!extra && day !== saturday && day >= cycle.today) continue;
    const match = fixture(day, bookings);
    const title = extra?.title || picks.find(p => p.day === day)?.title || match.title;
    const time = teeTime(extra?.teeTime) || match.time;
    const cutoff = time ? Date.parse(day+'T'+time+':00+08:00') : NaN;
    const locked = day < cycle.today || now >= cutoff;
    const waiting = extra?.status === 'uncertain' ? '订场结果待核实'
      : extra && !['manual','booked'].includes(extra.status) ? '等待订场确认'
      : !match.players.length ? '等待阵容确认' : !Number.isFinite(cutoff) ? '等待开球时间确认'
      : extra && !extrasEnabled ? '加场预测等待云端升级' : '';
    const status = locked ? '已封盘' : waiting || '可预测';
    const date = day.slice(0,4) === cycle.today.slice(0,4) ? day.slice(5) : day;
    const label = date+' 周'+'日一二三四五六'[new Date(day).getUTCDay()]+' · '+status+' · '+title;
    options.push({...match,day,title,time,cutoff,locked,waiting,label});
  }
  const upcoming = options.filter(o => !o.locked);
  const history = options.filter(o => o.locked).reverse();
  return {options:[...upcoming,...history], skipped, hasUpcoming:upcoming.length>0};
}

export function standings(day: string, cards: Card[], bookings: WeeklyBookingRecord[], picks: PickEntry[]) {
  function result(d: string) {
    const {players, course} = fixture(d, bookings);
    if (!players.length) return null;
    const rows = cards.filter(c => c.date === d && players.includes(c.playerId) &&
      (d === FINAL_CONFIG.finalDate ? c.group === 'masters' :
        c.group && course?.trim().toLowerCase() === c.course.trim().toLowerCase() &&
        c.group.split('|').at(-1) === [...players].sort().join('/')));
    if (rows.length !== players.length || new Set(rows.map(r=>r.group)).size !== 1 ||
        new Set(rows.map(r=>r.playerId)).size !== players.length) return null;
    const low = Math.min(...rows.map(c => c.score));
    return { low, rows, leaders: rows.filter(r=>r.score === low).map(r=>r.playerId) };
  }
  const current = result(day);
  let detail = current ? names(current.leaders) + ' 最低总杆 ' + current.low + ' 杆' : '';
  const board = new Map<string,{name:string;points:number;me:boolean}>();
  for (const p of picks) {
    if (p.day.slice(0,7) !== day.slice(0,7)) continue;
    const r = result(p.day);
    const card = r?.rows.find(c => c.playerId === p.pick);
    if (!r || !card) continue;
    const points = (card.score === r.low ? 3 : 0) + Math.max(0, 2 - Math.abs(card.score - p.total));
    const prev = board.get(p.name);
    board.set(p.name, {name:p.name, me:p.me, points:(prev?.points ?? 0)+points});
    if (p.me && p.day === day) detail += ' · 你本场获得 ' + points + ' 分';
  }
  return { detail, board: [...board.values()].sort((a,b) => b.points - a.points) };
}



export type Profile = {id:string;pb:number;target:number};
export function martialProfile(player: Profile, cards: Card[], before?: string) {
  const c = getMemberCultivation(player.id,player.pb);
  if (!c) return null;
  const past = cards.filter(r=>r.playerId===player.id && (!before || r.date<before));
  const avg = recent(past);
  const move = Math.max(0,...past.map(r=>r.front9-r.back9));
  return { ...c, pb:player.pb, average:avg, comeback:move,
    title:c.skill.icon+' '+c.skill.skillName, count:Math.min(past.length,5) };
}

export type Change = {day:string;pick:string;total:number} | (GameChoice & {total:number});
type LocalRows = {
  games:(Hub['games'][number] & {owner:string})[];
  picks:(PickEntry & {owner:string;cutoff:number})[];
};

// Separate practice results from the shared server. Do not backdate a local
// pick or send it to a later round when the database becomes available.
export function practiceHub(user:AuthUser|null, change:Change|undefined, slots:WeeklyBookingRecord[], now=Date.now(),
  schedule:PredictionSchedule={extras:[],skipped:[]}):Hub {
  const key='kl_club_practice_v1';
  const iso=new Date(now+8*3600000).toISOString().slice(0,19);
  const week=monday(iso.slice(0,10));
  const data:LocalRows=JSON.parse(localStorage.getItem(key) || '{"games":[],"picks":[]}');
  if (change) {
    if (!user) throw new Error('请先登录。');
    const owner=user.id;
    const name=user.squadMemberId?.toUpperCase() ?? '@'+user.username;
    if ('day' in change) {
      const event=predictionCalendar(now,schedule,slots,[]).options.find(o=>o.day===change.day);
      if (!event || event.locked || event.waiting || !event.players.includes(change.pick) ||
          !Number.isInteger(change.total) || change.total<50 || change.total>190) throw new Error('预测已截止或内容无效。');
      data.picks=data.picks.filter(p=>p.owner!==owner || p.day!==change.day);
      data.picks.push({...change,name,owner,cutoff:event.cutoff,title:event.title,me:true});
    } else {
      const old=data.games.find(g=>g.owner===owner && g.week===week && g.course===change.course && g.holes===change.holes);
      if(old) old.total=Math.min(old.total,change.total);
      else data.games.push({...change,week,name,owner,me:true});
    }
    localStorage.setItem(key,JSON.stringify(data));
  }
  return {week,now:iso,practice:true,
    games:data.games.map(({owner,...g})=>({...g,me:owner===user?.id})),
    picks:data.picks.filter(p=>p.owner===user?.id || p.cutoff<=now)
      .map(({owner,cutoff,...p})=>({...p,me:owner===user?.id}))};
}
