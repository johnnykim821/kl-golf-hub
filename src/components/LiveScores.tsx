import {useId, useState, type ReactNode} from 'react';
import {ChevronDown} from 'lucide-react';
import {summarize} from '../utils/holeScores';
import type {Card} from '../utils/club';

export type ScorePlayer = {id:string; card?:Card; strokes?: (number|null)[]};
export type LiveScoresEditor = {id:string; content:ReactNode; busy:boolean};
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

function Breakdown({id,player,pars}:{id?:string;player:ScorePlayer;pars:number[]}) {
  const {strokes,card} = player;
  const totals = strokes && summarize(pars,strokes);
  return <div
    id={id}
    role="region"
    aria-label={`${player.id.toUpperCase()} 逐洞成绩`}
    className="mt-3 rounded-xl border border-green-950/10 bg-white p-2.5 text-[#0E3B2B]"
  >
    <div className="flex flex-wrap items-center justify-between gap-1 text-xs font-semibold">
      <b>{player.id.toUpperCase()}</b>
      {card ? <span>前九 {card.front9}　后九 {card.back9}　总杆 {card.score}</span> :
        totals && <span>{totals.played} 洞 · {totals.total} 杆（{relative(totals.relative)}）</span>}
    </div>
    {strokes && <HoleScoreGrid strokes={strokes} pars={pars}/>}
  </div>;
}

export function LiveScores({players,pars,compact=false,loggedIn,editor}:{
  players:ScorePlayer[];pars:number[];compact?:boolean;loggedIn:boolean;editor?:LiveScoresEditor;
}) {
  const [selected,setSelected]=useState('');
  const panelId=useId();
  if (!loggedIn || !players.length) return null;

  const items=players.map(player=>{
    const summary=player.strokes && summarize(pars,player.strokes);
    const canView=Boolean(player.card || summary?.played);
    const isEditable=!compact && editor?.id===player.id;
    const canOpen=isEditable || canView;
    return {player,summary,canView,isEditable,canOpen};
  });
  const currentItem=!compact ? items.find(item=>item.player.id===selected && item.canOpen) : undefined;
  const expandedId=currentItem?.player.id ?? '';
  const isEditing=Boolean(editor && currentItem?.isEditable);
  const busy=!compact && Boolean(editor?.busy);

  return <div className="min-w-0">
    <div className="grid grid-flow-col auto-cols-fr gap-1.5 text-[#0E3B2B]">
      {items.map(({player,summary,canView,isEditable,canOpen})=>{
        const {id,card}=player;
        const name=id.toUpperCase();
        const isExpanded=id===expandedId;
        const disabled=!canOpen || busy;
        const scoreText=card
          ? String(card.score)
          : summary?.played
            ? `${relative(summary.relative)} ${summary.played}洞`
            : '暂无成绩';
        const ariaLabel=isEditable
          ? `${name} ${scoreText} 记分`
          : canView
            ? `${name} ${scoreText} 查看成绩`
            : `${name} 暂无成绩`;

        const label=<>
          <span className="flex w-full min-w-0 items-center justify-center gap-0.5 text-[11px] font-semibold text-[#536759]">
            <span className="truncate">{name}</span>
            {canOpen && !compact && (
              <ChevronDown
                size={13}
                aria-hidden="true"
                className={`shrink-0 transition-transform ${isExpanded?'rotate-180':''}`}
              />
            )}
          </span>
          <span className="block w-full truncate text-base font-bold leading-tight tabular-nums">
            {card ? card.score : summary?.played ? relative(summary.relative) : '—'}
          </span>
          {isEditable ? (
            !card && summary?.played ? (
              <span className="block w-full truncate text-[10px] leading-tight text-[#536759]">
                {summary.played}洞·<span className="font-semibold text-[#7A5A12]">记分</span>
              </span>
            ) : (
              <span className="mt-0.5 inline-flex max-w-full items-center justify-center rounded-full bg-[#FCF8EB] px-1.5 py-0.5 text-[10px] font-semibold leading-none text-[#7A5A12] ring-1 ring-inset ring-[#C59B42]/40 group-aria-expanded:bg-white/80">
                <span className="truncate">记分</span>
              </span>
            )
          ) : (
            !card && !!summary?.played && (
              <span className="block w-full truncate text-[11px] text-[#536759]">{summary.played}洞</span>
            )
          )}
        </>;

        if (compact) {
          return <div key={id} className="min-w-0 text-center">{label}</div>;
        }

        const borderClass=isEditable ? 'border-[#C59B42]/45' : 'border-green-950/10';
        const stateClass=busy && canOpen
          ? 'cursor-not-allowed' + (isExpanded ? '' : ' opacity-60')
          : canOpen ? 'cursor-pointer enabled:hover:bg-[#F1F6F2]' : 'cursor-default';

        return <button
          type="button"
          key={id}
          disabled={disabled}
          aria-expanded={isExpanded}
          aria-controls={isExpanded ? panelId : undefined}
          aria-label={ariaLabel}
          aria-busy={isEditable && busy ? true : undefined}
          className={`group flex min-h-16 w-full min-w-0 flex-col items-center justify-center rounded-xl border bg-white px-1 py-1.5 text-center transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C59B42] aria-expanded:border-[#C59B42] aria-expanded:bg-[#FCF8EB] ${borderClass} ${stateClass}`}
          onClick={()=>{
            if (disabled) return;
            setSelected(isExpanded ? '' : id);
          }}
        >
          {label}
        </button>;
      })}
    </div>
    {!compact && currentItem && (
      isEditing && editor ? (
        <div
          id={panelId}
          role="region"
          aria-label={`${currentItem.player.id.toUpperCase()} 记分`}
          aria-busy={busy || undefined}
          className="mt-3 min-w-0"
        >
          {editor.content}
        </div>
      ) : (
        <Breakdown id={panelId} player={currentItem.player} pars={pars}/>
      )
    )}
  </div>;
}
