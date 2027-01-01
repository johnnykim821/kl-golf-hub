import {useState} from 'react';
import {ChevronDown} from 'lucide-react';
import {summarize} from '../utils/holeScores';
import type {Card} from '../utils/club';

export type ScorePlayer = {id:string; card?:Card; strokes?: (number|null)[]};
const relative = (n:number) => n===0?'E':n>0?'+'+n:String(n);

export function HoleScoreGrid({
  strokes,
  pars,
  className = '',
}: {
  strokes: (number | null)[];
  pars: number[];
  className?: string;
}) {
  return (
    <div className={className}>
      {[0, 9].map((start) => (
        <div
          key={start}
          className="mt-2 grid grid-cols-9 border-t border-green-950/10 pt-2 text-center tabular-nums"
        >
          {pars.slice(start, start + 9).map((par, i) => {
            const value = strokes[start + i];
            const diff = value === null ? null : value - par;
            const mark =
              diff === null
                ? 'text-stone-400'
                : diff === 0
                  ? 'font-bold'
                  : diff < 0
                    ? 'rounded-full border border-red-500 text-red-700'
                    : 'border border-blue-500 text-blue-800';
            return (
              <div key={i} className="flex flex-col items-center gap-1 text-[11px]">
                <b>{start + i + 1}</b>
                <span className="text-stone-500">P{par}</span>
                <span
                  className={
                    'grid size-5 place-items-center text-xs ' +
                    mark +
                    (diff !== null && Math.abs(diff) >= 2 ? ' border-double border-[3px]' : '')
                  }
                >
                  {value ?? '—'}
                </span>
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}

function Breakdown({player,pars}:{player:ScorePlayer;pars:number[]}) {
  const {strokes,card} = player;
  const totals = strokes && summarize(pars,strokes);
  return <div className="mt-3 rounded-xl border border-green-950/10 bg-white p-2.5 text-[#0E3B2B]">
    <div className="flex flex-wrap items-center justify-between gap-1 text-xs font-semibold">
      <b>{player.id.toUpperCase()}</b>
      {card ? <span>前九 {card.front9}　后九 {card.back9}　总杆 {card.score}</span> :
        totals && <span>{totals.played} 洞 · {totals.total} 杆（{relative(totals.relative)}）</span>}
    </div>
    {strokes && <HoleScoreGrid strokes={strokes} pars={pars}/>}
  </div>;
}

export function LiveScores({players,pars,compact=false,loggedIn}:{
  players:ScorePlayer[];pars:number[];compact?:boolean;loggedIn:boolean;
}) {
  const [selected,setSelected]=useState('');
  if (!loggedIn || !players.length) return null;
  const current=players.find(p=>p.id===selected);
  return <div className="min-w-0">
    <div className="grid grid-flow-col auto-cols-fr gap-1.5 text-[#0E3B2B]">
      {players.map(player=>{
        const {id,strokes,card}=player;
        const summary=strokes && summarize(pars,strokes);
        const canView=!!(card || summary?.played);
        const label=<>
          <span className="flex items-center justify-center text-[11px] font-semibold text-[#536759]">
            {id.toUpperCase()}
            {canView && !compact && <ChevronDown size={13} className={selected===id?'rotate-180':''}/>}
          </span>
          <span className="block text-base font-bold leading-tight tabular-nums">
            {card ? card.score : summary?.played ? relative(summary.relative) : '—'}
          </span>
          {!card && !!summary?.played && <span className="block text-[11px] text-[#536759]">{summary.played}洞</span>}
        </>;
        return compact ? <div key={id} className="text-center">{label}</div> :
          <button type="button" key={id} disabled={!canView} aria-expanded={id===selected}
            className="min-h-16 rounded-xl border border-green-950/10 bg-white py-1.5 aria-expanded:border-[#C59B42] aria-expanded:bg-[#FCF8EB] enabled:hover:bg-[#F1F6F2]"
            onClick={()=>setSelected(selected===id?'':id)}>{label}</button>;
      })}
    </div>
    {!compact && current && <Breakdown player={current} pars={pars}/>}
  </div>;
}
