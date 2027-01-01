import { useRef, useState } from "react";
import { ChevronLeft, ChevronRight, RotateCcw } from "lucide-react";

function normalizeStartIndex(startHole: number, holeCount: number): number {
  if (holeCount <= 0 || !Number.isFinite(startHole)) return 0;
  const idx = Math.trunc(startHole) - 1;
  return idx >= 0 && idx < holeCount ? idx : 0;
}

function findEmptyHole(
  strokes: readonly (number | null)[],
  startIndex: number,
  holeCount: number,
  skipStart: boolean,
): number | null {
  const firstStep = skipStart ? 1 : 0;
  for (let step = firstStep; step < holeCount; step += 1) {
    const idx = (startIndex + step) % holeCount;
    if ((strokes[idx] ?? null) === null) return idx;
  }
  return null;
}

function formatDiffDisplay(diff: number): string {
  if (diff < 0) return `−${Math.abs(diff)}`;
  if (diff > 0) return `+${diff}`;
  return "0";
}

function formatDiffAria(diff: number): string {
  return diff > 0 ? `+${diff}` : `${diff}`;
}

function getScoreTextTone(diff: number): string {
  if (diff < 0) return "text-red-600";
  if (diff === 0) return "text-emerald-700";
  return "text-blue-600";
}

function getRelativeButtonTone(diff: number, selected: boolean): string {
  if (selected) {
    if (diff < 0) {
      return "border-red-600 bg-red-600 text-white shadow-sm ring-2 ring-[#C59B42] ring-offset-1";
    }
    if (diff === 0) {
      return "border-[#0E3B2B] bg-[#0E3B2B] text-white shadow-sm ring-2 ring-[#C59B42] ring-offset-1";
    }
    return "border-blue-600 bg-blue-600 text-white shadow-sm ring-2 ring-[#C59B42] ring-offset-1";
  }

  if (diff < 0) {
    return "border-red-200 bg-red-50/60 text-red-600 hover:border-red-300 hover:bg-red-50";
  }
  if (diff === 0) {
    return "border-emerald-200 bg-emerald-50/60 text-emerald-700 hover:border-emerald-300 hover:bg-emerald-50";
  }
  return "border-blue-200 bg-blue-50/60 text-blue-600 hover:border-blue-300 hover:bg-blue-50";
}

export function HolePad({
  pars,
  strokes,
  onPick,
  disabled,
  startHole = 1,
}: {
  pars: readonly number[];
  strokes: readonly (number | null)[];
  onPick: (index: number, value: number | null) => void;
  disabled: boolean;
  startHole?: number;
}) {
  const controls = useRef<HTMLElement>(null);
  const holeCount = pars.length;
  const initialStartIndex = normalizeStartIndex(startHole, holeCount);

  const [prevStartHole, setPrevStartHole] = useState(startHole);
  const [activeIndex, setActiveIndex] = useState(() =>
    holeCount > 0
      ? (findEmptyHole(strokes, initialStartIndex, holeCount, false) ?? initialStartIndex)
      : 0,
  );

  if (startHole !== prevStartHole) {
    setPrevStartHole(startHole);
    if (holeCount > 0) {
      setActiveIndex(
        findEmptyHole(strokes, initialStartIndex, holeCount, false) ?? initialStartIndex,
      );
    }
  }

  if (holeCount === 0) return null;

  const currentIndex =
    activeIndex >= 0 && activeIndex < holeCount ? activeIndex : 0;
  const holeNumber = currentIndex + 1;
  const par = pars[currentIndex] ?? 4;
  const currentStroke = strokes[currentIndex] ?? null;

  const prevIndex = (currentIndex - 1 + holeCount) % holeCount;
  const nextIndex = (currentIndex + 1) % holeCount;

  const minDiff = Math.max(-2, 1 - par);
  const maxDiff = Math.max(0, par);
  const diffs: number[] = [];
  for (let d = minDiff; d <= maxDiff; d += 1) {
    diffs.push(d);
  }

  const handlePick = (value: number) => {
    if (disabled) return;
    onPick(currentIndex, value);
    const nextEmpty = findEmptyHole(strokes, currentIndex, holeCount, true);
    if (nextEmpty !== null) {
      setActiveIndex(nextEmpty);
    }
  };

  const handleClear = () => {
    if (disabled || currentStroke === null) return;
    onPick(currentIndex, null);
  };

  const halves: { label: string; start: number; end: number }[] = [
    { label: "前九 1–9", start: 0, end: Math.min(9, holeCount) },
  ];
  if (holeCount > 9) {
    halves.push({ label: "后九 10–18", start: 9, end: holeCount });
  }

  return (
    <div className="w-full min-w-0 space-y-2.5 text-[#0E3B2B]">
      {/* 当前洞操作与相对杆选择区 */}
      <section ref={controls} className="rounded-xl border border-[#0E3B2B]/20 bg-white p-2 shadow-sm">
        <div className="mb-2 flex items-center justify-between gap-1.5 border-b border-[#0E3B2B]/10 pb-2">
          <div className="min-w-0 flex-1">
            <div className="text-[15px] font-bold leading-tight text-[#0E3B2B] tabular-nums">
              第{holeNumber}洞
            </div>
            <div className="mt-1 flex items-center gap-1.5 text-[11px] leading-none tabular-nums">
              <span className="rounded bg-[#C59B42]/15 px-1.5 py-0.5 font-semibold text-[#7E5D14]">
                Par {par}
              </span>
              <span className="text-[#0E3B2B]/70">
                {currentStroke === null ? "未填" : `${currentStroke}杆`}
              </span>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={() => setActiveIndex(prevIndex)}
              aria-label={`上一洞，第${prevIndex + 1}洞`}
              className="flex size-9 items-center justify-center rounded-lg border border-[#0E3B2B]/20 bg-white text-[#0E3B2B] transition-colors hover:bg-[#0E3B2B]/5 active:bg-[#0E3B2B]/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C59B42]"
            >
              <ChevronLeft className="size-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => setActiveIndex(nextIndex)}
              aria-label={`下一洞，第${nextIndex + 1}洞`}
              className="flex size-9 items-center justify-center rounded-lg border border-[#0E3B2B]/20 bg-white text-[#0E3B2B] transition-colors hover:bg-[#0E3B2B]/5 active:bg-[#0E3B2B]/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C59B42]"
            >
              <ChevronRight className="size-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={handleClear}
              disabled={disabled || currentStroke === null}
              aria-label={`清除第${holeNumber}洞成绩`}
              className="flex h-9 items-center justify-center gap-0.5 rounded-lg border border-[#0E3B2B]/20 bg-white px-2 text-[11px] font-medium text-[#0E3B2B] transition-colors hover:bg-[#0E3B2B]/5 active:bg-[#0E3B2B]/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C59B42] disabled:cursor-not-allowed disabled:opacity-40"
            >
              <RotateCcw className="size-3.5 shrink-0" aria-hidden="true" />
              <span>清除</span>
            </button>
          </div>
        </div>

        <div
          className={`grid gap-1.5 ${par === 3 ? "grid-cols-3" : "grid-cols-4"}`}
        >
          {diffs.map((diff) => {
            const value = par + diff;
            const selected = currentStroke === value;
            return (
              <button
                key={diff}
                type="button"
                disabled={disabled}
                aria-pressed={selected}
                aria-label={`第${holeNumber}洞 相对标准杆${formatDiffAria(diff)}，${value}杆`}
                onClick={() => handlePick(value)}
                className={`flex min-h-[54px] min-w-0 flex-col items-center justify-center rounded-lg border px-1 py-1.5 transition-colors active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C59B42] disabled:cursor-not-allowed disabled:opacity-45 ${getRelativeButtonTone(diff, selected)}`}
              >
                <span className="text-xl font-bold leading-none tabular-nums">
                  {formatDiffDisplay(diff)}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* 1-9 / 10-18 紧凑记分卡 */}
      <div className="space-y-2">
        {halves.map((half) => {
          let parSum = 0;
          let strokeSum = 0;
          let filledCount = 0;
          const indices: number[] = [];

          for (let i = half.start; i < half.end; i += 1) {
            indices.push(i);
            parSum += pars[i] ?? 0;
            const s = strokes[i] ?? null;
            if (s !== null) {
              strokeSum += s;
              filledCount += 1;
            }
          }

          return (
            <section
              key={half.label}
              className="rounded-xl border border-[#0E3B2B]/15 bg-white p-2"
            >
              <div className="mb-1.5 flex items-center justify-between gap-2 border-b border-[#0E3B2B]/10 pb-1 text-xs tabular-nums">
                <span className="font-bold text-[#0E3B2B]">{half.label}</span>
                <div className="flex items-center gap-2">
                  <span className="text-[#0E3B2B]/65">Par {parSum}</span>
                  <span className="font-bold text-[#0E3B2B]">
                    小计{" "}
                    <span
                      className={
                        filledCount > 0 ? "text-[#0E3B2B]" : "text-neutral-400"
                      }
                    >
                      {filledCount > 0 ? strokeSum : "—"}
                    </span>
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-1.5">
                {indices.map((idx) => {
                  const num = idx + 1;
                  const holePar = pars[idx] ?? 4;
                  const stroke = strokes[idx] ?? null;
                  const isActive = idx === currentIndex;
                  const diff = stroke === null ? null : stroke - holePar;

                  return (
                    <button
                      key={num}
                      type="button"
                      onClick={() => {
                        setActiveIndex(idx);
                        controls.current?.scrollIntoView({block: "nearest"});
                      }}
                      aria-current={isActive ? "true" : undefined}
                      aria-label={`第${num}洞，标准杆${holePar}，${stroke === null ? "空白" : `${stroke}杆`}`}
                      className={`flex min-h-[46px] min-w-0 flex-col justify-between rounded-lg border px-1.5 py-1 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C59B42] ${
                        isActive
                          ? "border-[#C59B42] bg-[#C59B42]/15 ring-1 ring-[#C59B42]"
                          : stroke !== null
                            ? "border-[#0E3B2B]/15 bg-[#0E3B2B]/5 hover:border-[#0E3B2B]/35"
                            : "border-neutral-200 bg-white hover:border-[#0E3B2B]/30"
                      }`}
                    >
                      <div className="flex w-full items-center justify-between gap-1 leading-none tabular-nums">
                        <span className="text-[11px] font-bold text-[#0E3B2B]">
                          {num}洞
                        </span>
                        <span className="text-[10px] font-medium text-[#0E3B2B]/60">
                          P{holePar}
                        </span>
                      </div>
                      <div className="mt-1 flex w-full items-baseline justify-between gap-1 leading-none tabular-nums">
                        <span
                          className={`text-base font-bold ${
                            diff === null
                              ? "text-neutral-400"
                              : getScoreTextTone(diff)
                          }`}
                        >
                          {stroke ?? "—"}
                        </span>
                        {diff !== null && (
                          <span
                            className={`text-[10px] font-semibold ${getScoreTextTone(diff)}`}
                          >
                            {diff === 0 ? "E" : formatDiffDisplay(diff)}
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
