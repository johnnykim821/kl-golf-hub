import { useEffect, useMemo, useReducer } from 'react';
import { GAME_COURSES } from '../data/gameCourses';
import { getStoredToken, liveHoles, type HoleChange, type HoleRow, type HoleSlot } from '../services/golfBackend';
import type { AuthUser, WeeklyBookingRecord } from '../types';
import { roundTiming, type bookingCycle } from './bookingDates';

// Only scorecards with known layouts. Never guess the pars for an unfamiliar course.
export const scoreCourses = GAME_COURSES.map(c => c.nameEn);
export function coursePars(course:string) {
  const name = course.trim().toLowerCase();
  return GAME_COURSES.find(c => name === c.nameEn.toLowerCase() ||
    (c.id === 'bukit-jalil' && name === 'bukit jalil'))?.holes.map(h => h.par);
}
type Value = number | null;
const blank = ():Value[] => Array(18).fill(null);
function valid(values:Value[], pars:number[]) {
  return Array.isArray(values) && values.length === 18 &&
    values.every((v,i) => v === null || (Number.isInteger(v) && v >= pars[i]-2 && v <= 2*pars[i]));
}

export type HoleSession = ReturnType<typeof scoreSession>['view'];

// A per-user outbox survives navigation/network loss. Each change compares only
// the affected hole. Unrelated edits from another device are merged on refresh.
function scoreSession(token:string, account:string, member:string|null, day:string, slot:HoleSlot,
  pars:number[], render:()=>void) {
  const key = 'kl_holes_v1:' + JSON.stringify([account,member,day,slot]);
  let base = blank();
  let current = blank();
  let rows:HoleRow[] = [];
  let online = false;
  let durable = true;
  let active = false;
  let controller:AbortController | undefined;
  let conflict = -1;
  let reason = '';
  let readFirst = true;
  try {
    const cached = member && JSON.parse(localStorage.getItem(key) || 'null');
    if (cached && valid(cached.base,pars) && valid(cached.current,pars)) {
      base = cached.base;
      current = cached.current;
    }
  } catch { durable = false; }

  const pending = () => current.some((v,i)=>v!==base[i]);
  function cache() {
    if (!member) return;
    try {
      localStorage.setItem(key, JSON.stringify({base,current}));
      durable = true;
    } catch { durable = false; }
  }

  async function sync() {
    if (!active || controller || getStoredToken() !== token) return;
    const request = new AbortController();
    controller = request;
    const timeout = window.setTimeout(()=>request.abort(),12000);
    const sent:HoleChange[] = [];
    if (!readFirst && conflict < 0) current.forEach((value,index)=>{
      if (value !== base[index]) sent.push({index,value,before:base[index]});
    });
    let again = false;
    try {
      const fresh = await liveHoles(token,day,slot,sent,request.signal);
      if (!active || request.signal.aborted) return;
      rows = fresh.filter(r => valid(r.strokes,pars) && (!r.submitted || valid(r.submitted,pars)));
      const remote = rows.find(r=>r.player===member)?.strokes ?? blank();
      conflict = -1;
      const next = current.slice();
      for (let i=0; i<18; i++) {
        const patch = sent.find(c=>c.index===i);
        if (patch) {
          // A second tap while this request was in flight must survive its response.
          base[i] = remote[i];
        } else if (current[i] === base[i] || current[i] === remote[i]) {
          next[i] = base[i] = remote[i];
        } else if (base[i] !== remote[i]) {
          conflict = i;
        }
      }
      current = next;
      online = true;
      reason = '';
      readFirst = false;
      cache();
      again = pending() && conflict < 0;
    } catch (error) {
      if (!active || controller !== request) return;
      reason = error instanceof Error ? error.message : '';
      if (/请先登录|请重新登录/.test(reason)) rows = [];
      online = false;
      readFirst = true;
      again = reason.includes('HOLE_CONFLICT') && sent.length > 0;
    } finally {
      window.clearTimeout(timeout);
      if (controller === request) {
        controller = undefined;
        if (active) render();
        if (again) void sync();
      }
    }
  }
  function pick(index:number,value:Value) {
    if (!active || !member || token !== getStoredToken() || !Number.isInteger(index) || index<0 || index>=18) return;
    const next = current.slice();
    next[index] = value;
    if (!valid(next,pars)) return;
    const remote = rows.find(r=>r.player===member)?.strokes[index] ?? null;
    if (conflict === index) {
      base[index] = remote;
      conflict = -1;
      readFirst = true;
    }
    current = next;
    cache();
    render();
    void sync();
  }

  return {
    start() {
      active = true;
      const refresh = () => { if (!document.hidden) void sync(); };
      refresh();
      const timer = window.setInterval(refresh, 6000);
      window.addEventListener('online',refresh);
      document.addEventListener('visibilitychange',refresh);
      return () => {
        active = false;
        controller?.abort();
        controller = undefined;
        window.clearInterval(timer);
        window.removeEventListener('online',refresh);
        document.removeEventListener('visibilitychange',refresh);
      };
    },
    get view() {
      const count = current.filter(v=>v!==null).length;
      const other = rows.find(r=>r.player===member)?.strokes[conflict];
      const message = conflict >= 0
        ? '第'+(conflict+1)+'洞在其他设备改为'+(other===null?'空白':other+'杆')+'，请重新选择该洞确认。'
        : !durable && pending() ? '本机无法保存，请保持页面开启直至同步完成'
        : /仅限|请先登录|请重新登录|球局已变更|还没到/.test(reason) ? reason
        : !online ? (reason ? '已保存在本机，等待同步' : '正在同步')
        : pending() ? '已保存在本机，同步中' : '已同步 '+count+' 洞';
      return {
        rows, slot, token, pars, strokes:current, onPick:pick, startHole:slot[2]==='10'?10:1,
        message, pending:!online || pending() || conflict>=0, refresh:sync,
      };
    },
  };
}

export function useHoleScores(user:AuthUser|null, bookings:WeeklyBookingRecord[],
    cycle:ReturnType<typeof bookingCycle>, skips:string[], enabled:boolean) {
  const [,render] = useReducer(n=>n+1,0);
  const token = enabled && user ? getStoredToken() : null;
  const key = JSON.stringify(bookings.filter(b => cycle.scheduledDates.includes(b.playDate) &&
    !skips.includes(b.playDate) && cycle.now >= roundTiming(b.playDate,b.teeTime).scoresOpenAt &&
    coursePars(b.courseName || 'Bukit Jalil')).map(b =>
      [b.playDate,[b.courseName || 'Bukit Jalil', b.teeTime || '', b.teeBox || '']]));
  const sessions = useMemo(()=>{
    const result = new Map<string,ReturnType<typeof scoreSession>>();
    if (token && user) for (const [day,slot] of JSON.parse(key) as [string,HoleSlot][]) {
      result.set(day,scoreSession(token,user.id,user.squadMemberId,day,slot,coursePars(slot[0])!,render));
    }
    return result;
  },[key,token,user?.id,user?.squadMemberId]);
  useEffect(()=>{
    const stop = Array.from(sessions.values(),s=>s.start());
    return ()=>stop.forEach(fn=>fn());
  },[sessions]);
  return (day:string) => sessions.get(day)?.view;
}
