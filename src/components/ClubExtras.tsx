import { useEffect, useRef, useState } from 'react';
import { GAME_COURSES } from '../data/gameCourses';
import { clubHub } from '../services/golfBackend';
import squad from '../data/squad.json';
import { getMemberCultivation } from '../data/martialArts';
import type { AuthUser, GamePbEntry, MemberStatOverride, WeeklyBookingRecord } from '../types';
import { predictionCalendar, type PredictionSchedule, standings, martialProfile, type Profile, type GameChoice, type Hub } from '../utils/clubExtras';
import { monday, type Card } from '../utils/club';
import { bookingCycle } from '../utils/bookingDates';
import { PredictionPicker } from './PredictionPicker';
import { FunPrediction } from './FunPrediction';
import { WeeklyGameBoard } from './WeeklyGameBoard';

function useHub(revision: string, user: AuthUser|null) {
  const [data, setData] = useState<Hub>();
  const [error, setError] = useState(false);
  const seq = useRef(0);
  async function load() {
    const id = ++seq.current;
    try {
      const next = await clubHub(user);
      if (seq.current === id) { setData(next); setError(false); }
    } catch { if (seq.current === id) setError(true); }
  }
  useEffect(() => {
    void load();
    window.addEventListener('focus', load);
    return () => { ++seq.current; window.removeEventListener('focus',load); };
  }, [revision,user?.id]);
  const accept = (next:Hub) => { ++seq.current; setData(next); setError(false); };
  return {data,load,accept,error};
}

function Retry({load}:{load:()=>void}) {
  return <button type="button" className="rounded-lg bg-amber-100 p-3 text-sm text-amber-950" onClick={load}>
    云端暂时无法连接，点击重新加载
  </button>;
}

export type PredictionSource = {
  bookings: WeeklyBookingRecord[];
  schedule: PredictionSchedule;
  ready: boolean;
  failed: boolean;
  refresh: () => void;
};

export function Predictions({cards,source,user,profiles,onLogin,today}:{
  cards: Card[]; source:PredictionSource; user:AuthUser|null; profiles:Profile[]; onLogin:()=>void; today:string;
}) {
  const {bookings,schedule,ready,failed,refresh} = source;
  const revision = cards.map(c=>c.id + ':' + c.score).join('|');
  const {data,load,error,accept} = useHub(today+revision,user);
  const [selected,setSelected] = useState('');
  const [clock,setClock] = useState(Date.now);
  useEffect(() => {
    const timer = window.setInterval(()=>setClock(Date.now()),10000);
    return () => window.clearInterval(timer);
  }, []);
  const serverTime = data ? Date.parse(data.now+'+08:00') : 0;
  const now = Math.max(clock,serverTime || 0);
  const {options,skipped,hasUpcoming} = predictionCalendar(now,schedule,bookings,data?.picks ?? [],
    !!data?.practice || data?.predictionVersion === 2);
  const game = options.find(o=>o.day===selected) ?? options[0];
  const day = game?.day;
  // Refresh sealed picks when the tee time passes, even if another round becomes the default.
  const finished = new Set(options.filter(o=>o.locked).map(o=>o.day));
  const closed = [...finished].join();
  const previous = useRef(closed);
  useEffect(()=>{
    if (closed !== previous.current) {
      previous.current = closed;
      void load();
    }
  },[closed]);
  const refreshAll = () => { refresh(); void load(); };
  if (error || failed) return <Retry load={refreshAll}/>;
  if (!ready || !data) return <p>正在核对球局安排和预测…</p>;
  const message = [skipped && '本周六休战。',!hasUpcoming && '暂无待开球场次。'].filter(Boolean).join('');
  const picker = <PredictionPicker options={options} value={day ?? ''} onChange={setSelected}
    onRefresh={refreshAll} message={message}/>;
  if (!game) return picker;
  const saved = data.picks.find(p=>p.day===day && p.me);
  const revealed = data.picks.filter(p=>finished.has(p.day));
  const {board,detail} = standings(day,cards,bookings,revealed);
  const pending = !game.locked && game.waiting;
  async function save(pick:string,total:number) {
    if (pending || game.locked) throw new Error('当前场次暂不可预测。');
    const next = await clubHub(user,{day,pick,total},bookings,schedule);
    if (!next.picks.some(p=>p.me && p.day===day && p.pick===pick && p.total===total))
      throw new Error('预测未确认，请重新加载。');
    accept(next);
  }
  return <div className="space-y-3">
    {picker}
    <FunPrediction key={day} event={game.title+' · 赛前趣味预测'}
      deadline={day+' '+(game.time || '开球时间待定')} players={game.players} locked={game.locked} saved={saved}
      pending={pending || undefined}
      result={game.locked ? detail || (game.players.length ? '等待全部参赛球友交卡' : '') : ''}
      insights={Object.fromEntries(profiles.filter(m=>game.players.includes(m.id)).map(m=>[m.id,martialProfile(m,cards,day)]))}
      canPlay={!!user} onLogin={onLogin} onSave={save} board={board}
      scope={data.practice ? '仅本机练习，预测和积分不上传。截止前可改。' : '截止前可改，截止后公开预测。按比赛所在月份计分，交齐后结算。'}
      revealed={revealed.filter(p=>p.day===day)}/>
  </div>;
}

const courses = GAME_COURSES.map(c=>({id:c.id,name:c.nameZh}));
export function GameWeeks({user,stats,pbs,initial,onPlay,revision=0}:{
  user:AuthUser|null;stats?:Record<string,MemberStatOverride>;pbs?:GamePbEntry[];
  initial?:GameChoice;onPlay?:(choice:GameChoice)=>void;revision?:number;
}) {
  const [course,setCourse] = useState(initial?.course ?? courses[0].id);
  const [holes,setHoles] = useState<9|18>(initial?.holes ?? 9);
  const [chosen,setChosen] = useState('');
  const [localWeek,setLocalWeek] = useState(()=>monday(bookingCycle().today));
  useEffect(()=>{
    const timer = window.setInterval(()=>setLocalWeek(monday(bookingCycle().today)),60000);
    return ()=>window.clearInterval(timer);
  },[]);
  const {data,error,load} = useHub(localWeek+':'+revision,user);
  if (!data) return error ? <Retry load={load}/> : <p>正在读取小游戏周榜…</p>;
  const weeks = [...new Set([data.week,...data.games.map(g=>g.week)])].sort().reverse();
  const week = weeks.includes(chosen) ? chosen : data.week;
  const par = GAME_COURSES.find(c=>c.id===course)!.holes.slice(0,holes).reduce((sum,h)=>sum+h.par,0);
  const rows = data.games.filter(g=>g.week===week && g.course===course && g.holes===holes)
    .map(g=>{
      const m = squad.members.find(m=>m.id.toUpperCase()===g.name);
      const art = m && getMemberCultivation(m.id,stats?.[m.id]?.pb ?? m.pb);
      const best = pbs?.find(p=>p.courseId===course && p.holeCount===holes && (m
        ? p.playerKey==='squad:'+m.id : p.playerType==='registered' && '@'+p.displayName===g.name))?.bestScore;
      const record = best && (best===g.total ? '游戏 PB' : best<g.total ? '距游戏 PB '+(g.total-best)+' 杆' : '低于游戏旧纪录');
      const note = [art && art.skill.icon+art.skill.skillName+' · '+art.stageNum+'重',record].filter(Boolean).join(' · ');
      return {...g,score:g.total,toPar:g.total-par,note};
    }).sort((a,b)=>a.score-b.score);
  return <>
    {error && <Retry load={load}/>}
    <WeeklyGameBoard weeks={weeks} week={week} onWeek={setChosen} courses={courses} course={course} onCourse={setCourse}
      holes={holes} onHoles={setHoles} rows={rows} onPlay={onPlay ? ()=>onPlay({course,holes}) : undefined}
      scope={data.practice ? '本机练习榜 · 不上传周榜' : '云端周榜 · 登录后完赛自动入榜'} onRefresh={load}/>
  </>;
}
