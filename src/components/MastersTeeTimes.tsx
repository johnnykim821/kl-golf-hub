import { Bell } from 'lucide-react';

// 出发顺序独立于计分搭档和球场订单的主订人。
const GROUPS = [
  { label: '第一组', players: ['ADX', 'JHM', 'LJ'] },
  { label: '第二组', players: ['JMH', 'CLT', 'CSL', 'LMZ'] },
] as const;

export function MastersTeeTimes() {
  return (
    <section
      aria-label="出发安排"
      className="w-full min-w-0 overflow-hidden rounded-xl border border-[#C9A227]/40 bg-white text-[#0E3B2B] shadow-sm"
    >
      <p className="flex items-center gap-2 bg-[#FFF3D6] px-4 py-2 text-sm font-semibold text-[#694408]">
        <Bell aria-hidden="true" className="size-4 shrink-0" />
        <span>请于 <time dateTime="2026-12-26T07:10:00+08:00" className="text-lg font-bold tabular-nums">07:10</time> 集合</span>
      </p>
      <div className="flex flex-wrap items-center justify-between gap-2 bg-[#0E3B2B] px-4 py-3 text-white">
        <div className="flex flex-wrap items-baseline gap-x-2">
          <span className="text-sm font-semibold">出发时间</span>
          <time dateTime="2026-12-26T07:33:00+08:00" className="text-2xl font-bold tabular-nums text-[#E5C16C]">07:33</time>
        </div>
        <span className="rounded border border-[#E5C158]/50 bg-[#164D3A] px-2 py-0.5 text-base font-bold text-[#F3E5AB]">
          Tee 10
        </span>
      </div>
      <div className="bg-[#F2F7F4] px-4 py-3">
        <h3 className="mb-2 text-xs font-semibold tracking-wider text-[#0E3B2B]/80">
          出发分组
        </h3>
        <ol className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {GROUPS.map(({ label, players }) => (
            <li
              key={label}
              className="min-w-0 rounded-lg border border-[#0E3B2B]/15 bg-white px-3 py-2"
            >
              <div className="mb-1.5 text-xs font-semibold text-[#0E3B2B]">
                {label}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {players.map((player) => (
                  <span
                    key={player}
                    className="rounded bg-[#E6F0EB] px-1.5 py-0.5 text-sm font-bold text-[#0E3B2B]"
                  >
                    {player}
                  </span>
                ))}
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
