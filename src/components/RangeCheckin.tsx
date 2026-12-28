import { useId, useState } from 'react';
import { Check, Flame } from 'lucide-react';
import {
  CHECKIN_AMOUNTS,
  sumSelectedBalls,
  type RangeBalls,
  type RangeCheckinAmount,
} from '../utils/range';

interface RangeCheckinProps {
  season: number;
  seasonBalls: number;
  totalBalls: number;
  todayBalls: number;
  disabled: boolean;
  onCheckin: (balls: RangeBalls) => Promise<boolean> | boolean | void;
}

const formatBallCount = new Intl.NumberFormat('zh-CN').format;

export function RangeCheckin({
  season,
  seasonBalls,
  totalBalls,
  todayBalls,
  disabled,
  onCheckin,
}: RangeCheckinProps) {
  const headingId = useId();
  const [selected, setSelected] = useState<RangeCheckinAmount[]>([]);
  const selectedTotal = sumSelectedBalls(selected);

  const toggleAmount = (amount: RangeCheckinAmount) => {
    if (disabled) return;
    setSelected((prev) =>
      prev.includes(amount) ? prev.filter((item) => item !== amount) : [...prev, amount],
    );
  };

  const handleSubmit = async () => {
    if (disabled || selectedTotal === 0) return;
    const ok = await onCheckin(selectedTotal);
    if (ok !== false) {
      setSelected([]);
    }
  };

  return (
    <section aria-labelledby={headingId} className="w-full min-w-0 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5">
        <div className="flex min-w-0 items-center gap-2">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#0E3B2B] text-[#E5C16C]">
            <Flame className="h-4 w-4" aria-hidden="true" />
          </span>
          <h2
            id={headingId}
            className="text-base font-semibold leading-tight tracking-tight text-[#0E3B2B]"
          >
            练习打卡
          </h2>
        </div>

        <div className="inline-flex max-w-full flex-wrap items-baseline gap-x-1 rounded-full bg-[#E8F0EC] px-2.5 py-1 text-xs font-medium text-[#0E3B2B]">
          <span className="text-[#0E3B2B]/80">今日已练</span>{' '}
          <span className="font-mono-num break-all font-semibold tabular-nums text-[#0E3B2B]">
            {formatBallCount(todayBalls)}
          </span>{' '}
          <span className="text-[#0E3B2B]/80">颗</span>
        </div>
      </div>

      <dl className="grid grid-cols-2 gap-2.5">
        {[
          { label: `${season} 赛季练习球数`, value: seasonBalls },
          { label: '累计练习球数', value: totalBalls },
        ].map(({ label, value }) => (
          <div key={label} className="flex min-w-0 flex-col justify-between rounded-xl border border-[#0E3B2B]/10 bg-[#E8F0EC] px-2 py-2 sm:px-3 sm:py-2.5">
            <dt className="text-[11px] font-medium leading-snug text-[#0E3B2B]/80 min-[360px]:text-xs">
              {label}
            </dt>
            <dd className="mt-1 flex min-w-0 flex-wrap items-baseline gap-x-1 gap-y-0.5 text-[#0E3B2B]">
              <span className="font-mono-num break-all text-lg font-bold leading-tight tracking-tight tabular-nums sm:text-xl">
                {formatBallCount(value)}
              </span>{' '}
              <span className="shrink-0 text-xs font-medium text-[#0E3B2B]/75">
                颗
              </span>
            </dd>
          </div>
        ))}
      </dl>

      <div className="space-y-2.5">
        <div
          className="grid grid-cols-3 gap-2"
          role="group"
          aria-label="选择本次练习球数（可多选）"
        >
          {CHECKIN_AMOUNTS.map((balls) => {
            const isSelected = selected.includes(balls);
            return (
              <button
                key={balls}
                type="button"
                aria-pressed={isSelected}
                disabled={disabled}
                onClick={() => toggleAmount(balls)}
                className={`relative inline-flex min-h-[48px] w-full min-w-0 cursor-pointer items-center justify-center rounded-xl border px-1.5 py-2.5 transition active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C59B42] focus-visible:ring-offset-2 focus-visible:ring-offset-white disabled:cursor-wait disabled:opacity-60 ${
                  isSelected
                    ? 'border-[#C59B42] bg-[#0E3B2B] text-white shadow-sm ring-2 ring-[#C59B42]/40'
                    : 'border-[#0E3B2B]/20 bg-[#FAF8F2] text-[#0E3B2B] hover:border-[#0E3B2B]/50 hover:bg-[#E8F0EC]/70'
                }`}
              >
                {isSelected && (
                  <span className="absolute right-1.5 top-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-[#E5C16C] text-[#0E3B2B]">
                    <Check className="h-3 w-3" strokeWidth={3} aria-hidden="true" />
                  </span>
                )}
                <span className="inline-flex items-baseline gap-0.5 whitespace-nowrap">
                  <span className="font-mono-num text-base font-bold leading-none tracking-tight sm:text-lg">
                    {balls}
                  </span>{' '}
                  <span
                    className={`text-xs font-medium leading-none ${
                      isSelected ? 'text-[#E5C16C]' : 'text-[#0E3B2B]/75'
                    }`}
                  >
                    颗
                  </span>
                </span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          disabled={disabled || selectedTotal === 0}
          onClick={() => void handleSubmit()}
          className={`inline-flex min-h-[48px] w-full items-center justify-center rounded-xl px-4 py-2.5 text-sm font-bold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C59B42] focus-visible:ring-offset-2 focus-visible:ring-offset-white ${
            selectedTotal > 0 && !disabled
              ? 'cursor-pointer bg-[#0E3B2B] text-[#E5C16C] shadow-xs hover:bg-[#14533C] active:scale-[0.99]'
              : 'cursor-not-allowed bg-[#E8F0EC] text-[#5B6E64]'
          }`}
        >
          {selectedTotal > 0 ? `提交打卡（+${formatBallCount(selectedTotal)} 颗）` : '请选择球数后提交'}
        </button>

        <div className="space-y-0.5 text-xs leading-relaxed">
          <p className="text-[#0E3B2B]/80">
            可单选或多选球数（如同时选 100 与 150 记为 250 颗），点击提交后才会记录。
          </p>
          <p className="text-[#0E3B2B]/70">
            仅统计自己账号的练习记录。
          </p>
        </div>
      </div>
    </section>
  );
}
