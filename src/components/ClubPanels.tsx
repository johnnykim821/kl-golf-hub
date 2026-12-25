import { CareerHall } from './CareerHall';
import { useEffect, useState } from 'react';
import { Award, Copy, Trophy, X } from 'lucide-react';
import type { AuthUser, ClubSyncState, SquadMember } from '../types';
import { bookingCycle } from '../utils/bookingDates';
import { challenge, duel, monday, names, recent, report, reportWeek, shift, weekLabel, type archive, type Card, type Honor } from '../utils/club';
import { scrollToElementBelowHeader } from '../utils/scrollToElement';
import { GrowthArchive } from './GrowthArchive';
import { Predictions } from './ClubExtras';
import { fixture } from '../utils/clubExtras';
import { ClubHome, type ClubTab } from './ClubHome';
import { publicCards } from '../utils/mastersFinals';
import { activeSeason, seasonOfDate, seasonStatusTag } from '../utils/season';

const selectStyle = 'min-w-0 max-w-full rounded-lg border border-[#14533C]/25 bg-white p-2 text-sm font-semibold';
const hint = 'text-xs leading-relaxed text-[#52695D]';
const panelTitle = 'text-lg font-bold text-[#0E3B2B]';
const soft = 'rounded-xl bg-[#F1F6F2] p-3';
function WeekPicker({ weeks, week, onChange }: { weeks: string[]; week: string; onChange: (v: string) => void }) {
  return <select aria-label="选择周次" className={selectStyle} value={week} onChange={e => onChange(e.target.value)}>
    {weeks.map(w => <option key={w} value={w}>{weekLabel(w)}</option>)}
  </select>;
}

function ReportBody({ text, week }: { text: string; week: string }) {
  const [status, setStatus] = useState('');
  if (!text) return <p>本周暂无成绩。录入第一张球卡后自动生成战报。</p>;
  const [date, headline, stats, ...lines] = text.split('\n');
  const link = new URL(window.location.pathname, window.location.origin);
  link.hash = 'report-' + week;
  const shareText = text + '\n查看本周战报和交锋记录 ' + link.href;
  async function copy() {
    try {
      await navigator.clipboard.writeText(shareText);
      setStatus('战报已复制，可以粘贴到球友群。');
    } catch { setStatus('请长按下方文字手动复制。'); }
  }
  return <>
    <article className="space-y-2 rounded-xl bg-[#FAF7EE] p-4">
      <p className={hint}>{date}</p>
      <h4 className="font-serif text-xl font-bold">{headline}</h4>
      <p className="text-xs text-[#865E1C]">{stats}</p>
      {lines.map((line,i) => <p key={i} className="border-t border-[#C59B42]/25 pt-2">{line}</p>)}
    </article>
    <button type="button" onClick={copy} className="inline-flex items-center gap-2 rounded-lg bg-[#14533C] px-4 py-2 font-bold text-white">
      <Copy size={16}/>复制战报发球友群
    </button>
    <p role="status" className={hint}>{status || '复制战报和本周链接，不含订单和球友备注。补录或改分后自动更新。'}</p>
    {status.startsWith('请') && <textarea aria-label="战报全文" className="w-full" readOnly rows={7} value={shareText} onFocus={e => e.target.select()}/>}
  </>;
}

function DuelPanel({ cards, ids, first, second }: { cards: Card[]; ids: string[]; first: string; second: string }) {
  const [a,setA] = useState(first);
  const [b,setB] = useState(second);
  const d = duel(cards,a,b);
  const opponents = ids.filter(id => id !== a).map(id => ({ id, count: duel(cards,a,id).games.length }))
    .filter(r => r.count > 0).sort((x,y) => y.count - x.count);
  const options = ids.map(id => <option key={id} value={id}>{id.toUpperCase()}</option>);
  return <>
    <h3 className={panelTitle}>历史交锋</h3>
    <div className="flex items-center gap-3">
      <select aria-label="球友" className={selectStyle} value={a} onChange={e => {
        if (e.target.value === b) setB(a);
        setA(e.target.value);
      }}>{options}</select>
      <span className="font-serif italic text-[#976B25]">VS</span>
      <select aria-label="对手" className={selectStyle} value={b} onChange={e => {
        if (e.target.value === a) setA(b);
        setB(e.target.value);
      }}>{options}</select>
    </div>
    {opponents.length > 0 && <div className="flex flex-wrap gap-2">
      {opponents.map(o => <button type="button" key={o.id} onClick={() => setB(o.id)} aria-pressed={b === o.id}
        className="rounded-full border border-[#14533C]/25 px-3 py-1.5 text-xs aria-pressed:bg-[#14533C] aria-pressed:text-white">
        {o.id.toUpperCase()} · {o.count} 场
      </button>)}
    </div>}
    {d.games.length ? <>
      <div className={soft + ' space-y-1.5'}>
        <p className="text-base font-bold">{a.toUpperCase()} · {d.wins}胜 {d.ties}平 {d.losses}负</p>
        <p>近 {Math.min(5,d.games.length)} 场（最新在左） {d.games.slice(0,5).map(g => g.result).join(' · ')}
          {d.streak > 1 && '　' + d.streak + ' 连' + d.games[0].result}</p>
        <p className={hint}>平均分差 {d.margin} 杆{d.best > 0 && ' · 最大胜差 ' + d.best + ' 杆'}</p>
      </div>
      <ul className="max-h-72 divide-y divide-green-900/10 overflow-auto">
        {d.games.map(g => <li key={g.left.id} className="flex flex-wrap justify-between gap-1 py-2">
          <span>{g.left.date} · {g.left.course}</span>
          <strong>{g.left.score} ∶ {g.right.score}　{g.result}</strong>
        </li>)}
      </ul>
    </> : <p className={soft}>还没有这两位球友可以确认的同场成绩。</p>}
    <p className={hint}>按总杆比较。周六请从「完赛录成绩」交卡，保留同组信息。旧球卡可在双方简记中填入相同的「同组: {a.toUpperCase()}/{b.toUpperCase()}」。日期、球场和组别须一致，重复或分组不明的球卡不计。年终赛交齐后按同一赛事统计。</p>
  </>;
}

function HonorPanel({ awards, ids, month, me }: { awards: Honor[]; ids: string[]; month: string; me?: string | null }) {
  const [person,setPerson] = useState('');
  const shown = awards.filter(h => h.date.startsWith(month) && (!person || h.ids.includes(person)));
  return <>
    <h3 className={panelTitle}>本月荣誉殿堂</h3>
    <div className="flex flex-wrap gap-2">
      <span className="self-center text-xs font-bold">{month} · 暂列</span>
      <select aria-label="获奖球友" className={selectStyle} value={person} onChange={e => setPerson(e.target.value)}>
        <option value="">全队</option>
        {ids.map(id => <option key={id} value={id}>{id === me ? '我的荣誉' : id.toUpperCase()}</option>)}
      </select>
    </div>
    {!shown.length && <p>这段时间还没有获奖记录。录入实战成绩即可参与月度评选。</p>}
    <div className="grid max-h-[60vh] gap-2 overflow-auto sm:grid-cols-2 lg:grid-cols-3">
      {shown.map((h,i) => <div key={i} className="rounded-xl border border-[#C59B42]/30 bg-[#FFFBF1] p-3">
        <div className="flex items-center gap-2 font-bold"><Award className="shrink-0 text-[#A26B10]" size={18}/>{h.title}</div>
        <p className="my-1 font-bold">{names(h.ids)}</p>
        <p className={hint}>{h.date} · {h.value}</p>
      </div>)}
    </div>
    <p className={hint}>每月按站内球卡重新计算。首次破关只显示当场达到的最高门槛。刷新本月最佳须低于本人本月此前的最低杆。两项都与生涯 PB 分开统计。</p>
    <p className={hint}>并列共享。进步看单场比此前最多五场均杆少几杆，稳定看当月至少三场的最高与最低杆差，逆转看前九比后九多几杆。每周挑战在周一归档，跨月按周日计。</p>
  </>;
}

interface Props {
  user: AuthUser | null; members: SquadMember[]; state: ClubSyncState; club: ReturnType<typeof archive>;
  onLogin:()=>void;
  cycle: ReturnType<typeof bookingCycle>; onBooking: () => void;
}
export function ClubPanels({ user, members, state, club, cycle, onBooking, onLogin }: Props) {
  const linkedWeek = () => typeof window === 'undefined' ? '' : reportWeek(window.location.hash);
  const [active, setActive] = useState<ClubTab | null>(() => linkedWeek() ? 'report' : null);
  const [chosenWeek,setWeek] = useState(linkedWeek);
  useEffect(() => {
    function openReport() {
      const w = linkedWeek();
      if (!w) return;
      setWeek(w);
      setActive('report');
      requestAnimationFrame(() => scrollToElementBelowHeader('club-detail'));
    }
    openReport();
    window.addEventListener('hashchange', openReport);
    return () => window.removeEventListener('hashchange', openReport);
  }, []);
  const {today, defaultSat, mastersWeek, hour} = cycle;
  const current = monday(today);
  const month = today.slice(0,7);
  const me = user?.squadMemberId;
  const ids = members.map(m => m.id);
  const { cards, weeks, awards } = club;
  const mine = cards.filter(r => r.playerId === me);
  const profile = members.find(m => m.id === me);
  const booking = state.weeklyBookings?.find(b => b.playDate === defaultSat);
  const lineup: string[] = booking?.editStatus === 'synced' ? ['jmh', ...booking.selectedPartners] : [];
  const rsvp = me && booking?.signups[me]?.status;
  const status = me && lineup.includes(me) ? '已入组' : rsvp ? { in: '已报名', maybe: '待定', out: '已请假' }[rsvp] : '';
  const finished = today > defaultSat || (today === defaultSat && hour >= 15);
  const first = me || cards.find(c => c.group)?.playerId || ids[0];
  const rivals = ids.filter(id => id !== first).map(id => ({ id, ...duel(cards, first, id) }))
    .sort((a,b) => Number(lineup.includes(b.id)) - Number(lineup.includes(a.id)) || b.games.length - a.games.length);
  const rival = rivals.find(r => r.games.length) ?? rivals[0];
  const week = chosenWeek || (active === 'report' ? weeks[0] : current) || current;
  const thisWeek = challenge(current,cards);
  const competition = challenge(week,cards);
  const tip = me && thisWeek.title === '战胜自己' && mine.some(r => r.date < today)
    ? ' · 挑战 ' + (Math.ceil(recent(mine.filter(r => r.date < today))!) - 1) + ' 杆以内' : '';
  const latest = cards.filter(c => c.week === weeks[0]);
  const monthly = awards.filter(h => h.date.startsWith(month));
  const reportText = active === 'report' ? report(week,cards,current) : '';
  const bookingLabel = mastersWeek ? '12 月 26 日 · 年终总决赛' :
    [defaultSat.slice(5), booking?.teeTime || '周六球局', finished ? '已完赛' : status, lineup.length ? lineup.length + '/4 人' : ''].filter(Boolean).join(' · ');
  const finalsRevealed = publicCards(state.masters2026?.scores ?? []).scores.length > 0;
  const revealedSeasons = new Set<number>(finalsRevealed ? [2026] : []);
  const season = activeSeason(today, revealedSeasons);
  const seasonTag = seasonStatusTag({
    today,
    defaultSat,
    mastersWeek,
    finalsRevealed,
    seasonRoundDates: cards.map(c => c.date),
  });
  const seasonCount = mine.filter(r => seasonOfDate(r.date) === season).length;
  const saturday = shift(current,5);
  const event = fixture(saturday,state.weeklyBookings ?? []);
  const cutoff = Date.parse(saturday+'T'+event.time+':00+08:00');
  function toggle(tab: ClubTab) {
    if (linkedWeek()) window.history.replaceState(null, '', '#squad');
    setWeek('');
    setActive(active === tab ? null : tab);
    if (active !== tab) requestAnimationFrame(() => scrollToElementBelowHeader('club-detail'));
  }
  return <div className="space-y-3 [overflow-wrap:anywhere]">
    <ClubHome
      greeting={user ? '欢迎回来，' + (me?.toUpperCase() ?? user.username) : '周六球友俱乐部'}
      seasonTag={seasonTag}
      summary={profile ? ['个人最佳 ' + profile.pb + ' 杆', '目标 ' + profile.target + ' 杆',
        mine.length ? '近 ' + Math.min(mine.length,5) + ' 场均杆 ' + recent(mine) : '等你交第一张球卡',
        '本月 ' + monthly.filter(h => h.ids.includes(profile.id)).length + ' 项荣誉'].join(' · ') :
        user ? '查看球局，给上场的朋友加油。' : '登录后查看你的报名、战绩与荣誉。'}
      booking={bookingLabel} action={mastersWeek ? '进入总决赛' : finished ? '查看本场' : '查看周六球局'}
      onBooking={mastersWeek ? () => scrollToElementBelowHeader('masters-2026-panel') : onBooking}
      active={active} onTab={toggle}
      teasers={{
        growth: mine.length ? '最近一场 · ' + mine.at(-1)!.score + ' 杆' : '看趋势与目标',
        prediction: !event.players.length ? '等待阵容确认' : Date.now() >= cutoff ? '已截止 · 看积分' : '周六 ' + event.time + ' 截止',
        year: me ? season + ' 赛季 · ' + seasonCount + ' 场' : '回顾赛季精彩表现',
        challenge: thisWeek.title + tip + (thisWeek.winners.length ? ' · ' + names(thisWeek.winners) + ' 领先' : ''),
        duel: rival.games.length ? (me ? '对 ' : first.toUpperCase() + ' 对 ') + rival.id.toUpperCase() + ' · ' + rival.wins + '胜 ' + rival.ties + '平 ' + rival.losses + '负' : '选择两位球友看战绩',
        report: latest.length ? latest.at(-1)!.date.slice(5) + ' · 周最低 ' + Math.min(...latest.map(r => r.score)) + ' 杆' : '交卡后自动生成',
        honors: monthly.length ? '本月 ' + monthly.length + ' 项 · ' + monthly[0].title : '本月实战与里程碑',
        career: '七大武林成就 · 五级稀有度',
      }}
    />
    {active && <section id="club-detail" className="relative space-y-3 rounded-2xl border border-[#C59B42]/40 bg-white p-4 text-sm leading-relaxed text-[#143D30] shadow-sm sm:p-5">
      <button type="button" aria-label="收起详情" onClick={() => { toggle(active); scrollToElementBelowHeader('club-start'); }}
        className="absolute right-3 top-3 rounded-full bg-[#F1F6F2] p-2"><X size={17}/></button>
      {(active === 'growth' || active === 'year') &&
        <GrowthArchive mode={active} players={members} cards={cards} awards={awards} me={me} year={season}/>}
      {active === 'prediction' && <Predictions today={today} user={user} profiles={members} onLogin={onLogin}
        bookings={state.weeklyBookings ?? []} cards={cards}/>}
      {active === 'duel' && <DuelPanel cards={cards} ids={ids} first={first} second={rival.id}/>}
      {active === 'career' && <CareerHall members={members} cards={cards} finals={state.masters2026?.scores ?? []} today={today} user={user} onLogin={onLogin}/>}
      {active === 'honors' && <HonorPanel awards={monthly} ids={ids} month={month} me={me}/>}
      {active === 'report' && <>
        <h3 className={panelTitle}>每周战报</h3>
        {!!weeks.length && <WeekPicker weeks={[...new Set([...weeks, week])]} week={week} onChange={w => {
          setWeek(w);
          if (linkedWeek()) window.history.replaceState(null, '', '#report-' + w);
        }}/>}
        <ReportBody key={reportText} text={reportText} week={week}/>
      </>}
      {active === 'challenge' && <>
        <h3 className={panelTitle}>每周趣味挑战</h3>
        <WeekPicker weeks={[...new Set([current,...weeks])]} week={week} onChange={setWeek}/>
        <div className={soft}>
          <h4 className="text-base font-bold">{competition.title}{week === current && tip}</h4>
          <p>{competition.rule}</p>
        </div>
        <p className={hint}>吉隆坡时间周一至周日，交卡自动参赛，每人取最佳一场。{week === current ? '本周暂列，周一归档。' : '已归档。'}</p>
        {!competition.table.length && <p>暂无达到挑战条件的成绩。</p>}
        {competition.table.map(t => <p key={t.id} className="flex items-center gap-2 border-b border-green-900/10 pb-2">
          {t.first && <Trophy size={16} className="text-[#A26B10]"/>}
          <strong>{t.id.toUpperCase()}{me === t.id && '（我）'}</strong>
          {t.first && (week === current ? '领先' : '周冠军')}<span className="ml-auto">{t.value}</span>
        </p>)}
        <p className={hint}>下周挑战 · {challenge(shift(week,7),[]).title}</p>
      </>}
    </section>}
  </div>;
}
