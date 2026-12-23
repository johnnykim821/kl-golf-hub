import { Lock } from 'lucide-react';

export function CardProgress({
  players,
  teams,
  summary,
}: {
  players: readonly { id: string; handicap: number; result: string }[];
  teams: readonly { id: string; names: string }[];
  summary: string;
}) {
  return (
    <section
      aria-label="交卡进度"
      className="min-w-0 rounded-lg border border-[#0E3B2B]/20 bg-white p-3 text-sm text-[#0E3B2B] shadow-xs"
    >
      <div className="flex flex-wrap items-center justify-between gap-1.5 border-b border-[#0E3B2B]/15 pb-2">
        <h2 className="flex items-center gap-1.5 text-sm font-semibold">
          <Lock className="size-3.5 shrink-0 text-[#B8860B]" aria-hidden="true" />
          <span>交卡进度</span>
        </h2>
        <span className="rounded-full border border-[#B8860B]/40 bg-[#B8860B]/10 px-2 py-0.5 text-[11px] font-medium text-[#8B6508]">
          等待交齐
        </span>
      </div>
      <p className="mt-2 break-words text-[#0E3B2B]/80">{summary}</p>
      <h3 className="mt-3 font-semibold">计分搭档</h3>
      <ul className="mt-1 flex flex-wrap gap-1.5">
        {teams.map((team) => (
          <li key={team.id} className="break-words rounded bg-[#0E3B2B]/5 px-2 py-1 font-medium">
            {team.names}
          </li>
        ))}
      </ul>
      <ul className="mt-2 divide-y divide-[#0E3B2B]/10">
        {players.map((p) => (
          <li key={p.id} className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 py-1">
            <span className="font-semibold break-all">{p.id.toUpperCase()}</span>
            <span className="text-[#0E3B2B]/75">让杆 {p.handicap}</span>
            <span className="break-words font-medium text-[#8B6508]">{p.result}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
