import { Play, RefreshCw, Trophy } from 'lucide-react';

export function WeeklyGameBoard({
  weeks,
  week,
  onWeek,
  courses,
  course,
  onCourse,
  holes,
  onHoles,
  rows,
  onPlay,
  scope,
  onRefresh,
}: {
  weeks: string[];
  week: string;
  onWeek: (v: string) => void;
  courses: { id: string; name: string }[];
  course: string;
  onCourse: (v: string) => void;
  holes: 9 | 18;
  onHoles: (v: 9 | 18) => void;
  rows: { name: string; score: number; toPar: number; me: boolean; note?: string }[];
  onPlay?: () => void;
  scope: string;
  onRefresh: () => void;
}) {
  let rank = 1;
  const fmtPar = (v: number) => (v === 0 ? 'E' : v > 0 ? `+${v}` : String(v));

  return (
    <section className="min-w-0 rounded-2xl border border-[#E5C16C]/30 bg-[#0E3B2B] p-4 text-[#FAF6EE] shadow-lg">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <h3 className="pr-12 text-base font-semibold tracking-tight text-[#E5C16C] break-words">
            每周小游戏排行榜
          </h3>
          <p className="mt-1 text-xs text-[#FAF6EE]/75 break-words">
            {scope} · 周一吉隆坡时间换榜，每人按球场洞数取当周最佳
          </p>
        </div>
      </div>

      <div className="mt-3 grid gap-3 md:grid-cols-[220px_minmax(0,1fr)]">
        <div className="min-w-0 space-y-2.5 rounded-xl border border-[#FAF6EE]/10 bg-[#FAF6EE]/[0.04] p-3">
          <select
            value={week}
            onChange={(e) => onWeek(e.target.value)}
            aria-label="选择比赛周"
            className="w-full rounded-lg border border-[#FAF6EE]/20 bg-[#0E3B2B] px-2.5 py-1.5 text-xs tabular-nums text-[#FAF6EE] focus:border-[#E5C16C] focus:outline-none"
          >
            {weeks.map((w) => (
              <option key={w} value={w}>
                {w}
              </option>
            ))}
          </select>

          <select
            value={course}
            onChange={(e) => onCourse(e.target.value)}
            aria-label="选择球场"
            className="w-full rounded-lg border border-[#FAF6EE]/20 bg-[#0E3B2B] px-2.5 py-1.5 text-xs text-[#FAF6EE] focus:border-[#E5C16C] focus:outline-none"
          >
            {courses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>

          <div className="grid grid-cols-2 gap-1.5" role="group" aria-label="选择洞数">
            {([9, 18] as const).map((h) => (
              <button
                key={h}
                type="button"
                onClick={() => onHoles(h)}
                aria-label={`${h}洞`}
                aria-pressed={holes === h}
                className={`rounded-lg border py-1.5 text-xs font-semibold tabular-nums transition ${
                  holes === h
                    ? 'border-[#E5C16C] bg-[#E5C16C] text-[#0E3B2B]'
                    : 'border-[#FAF6EE]/20 bg-[#FAF6EE]/5 text-[#FAF6EE] hover:border-[#E5C16C]/50'
                }`}
              >
                {h} 洞
              </button>
            ))}
          </div>

          <div className="flex flex-wrap gap-2 pt-1">
            {onPlay && (
              <button
                type="button"
                onClick={onPlay}
                aria-label="进入游戏"
                className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg bg-[#E5C16C] px-3 py-1.5 text-xs font-semibold text-[#0E3B2B] transition hover:bg-[#E5C16C]/90"
              >
                <Play className="h-3.5 w-3.5" /> 进入游戏
              </button>
            )}
            <button
              type="button"
              onClick={onRefresh}
              aria-label="刷新排行榜"
              className="inline-flex items-center justify-center gap-1 rounded-lg border border-[#FAF6EE]/20 px-2.5 py-1.5 text-xs text-[#FAF6EE] transition hover:border-[#E5C16C]/50"
            >
              <RefreshCw className="h-3.5 w-3.5" /> 刷新
            </button>
          </div>
        </div>

        <div className="min-w-0 rounded-xl border border-[#FAF6EE]/10 bg-[#FAF6EE]/[0.04] p-3">
          {rows.length === 0 ? (
            <div className="py-6 text-center text-xs text-[#FAF6EE]/65">
              本周暂无成绩，快去挑战拿下榜首吧
            </div>
          ) : (
            <ul className="space-y-1.5">
              {rows.map((r, i) => {
                if (i > 0 && r.score !== rows[i - 1].score) rank = i + 1;
                return (
                  <li
                    key={`${r.name}-${i}`}
                    className={`flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-xs ${
                      r.me ? 'border border-[#E5C16C]/50 bg-[#E5C16C]/15 font-semibold' : 'bg-[#FAF6EE]/5'
                    }`}
                  >
                    <span className="flex min-w-0 items-center gap-2 truncate">
                      <span className="inline-flex w-5 shrink-0 items-center justify-center tabular-nums text-[#E5C16C]">
                        {rank === 1 ? <Trophy className="h-3.5 w-3.5" /> : rank}
                      </span>
                      <span className="min-w-0 whitespace-normal break-words">{r.name}
                        {r.note && <small className="block text-[11px] font-normal text-[#FAF6EE]/80">{r.note}</small>}
                      </span>
                    </span>
                    <span className="shrink-0 tabular-nums">
                      <span className="font-semibold text-[#FAF6EE]">{r.score}</span>
                      <span className="ml-1.5 text-[#E5C16C]">({fmtPar(r.toPar)})</span>
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}
