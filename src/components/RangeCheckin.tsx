import { useId } from 'react';
import { Flame } from 'lucide-react';
import { CHECKIN_AMOUNTS, type RangeBalls } from '../utils/range';

interface RangeCheckinProps {
  season: number;
  seasonBalls: number;
  totalBalls: number;
  todayBalls: number;
  disabled: boolean;
  onCheckin: (balls: RangeBalls) => void;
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

      <div className="space-y-2">
        <div
          className="grid grid-cols-3 gap-2"
          role="group"
          aria-label="练习球数快捷打卡"
        >
          {CHECKIN_AMOUNTS.map((balls) => (
            <button
              key={balls}
              type="button"
              disabled={disabled}
              onClick={() => onCheckin(balls)}
              className="inline-flex min-h-[48px] w-full min-w-0 cursor-pointer disabled:cursor-wait disabled:opacity-60 items-center justify-center rounded-xl border border-[#E5C16C]/50 bg-[#0E3B2B] px-1.5 py-2.5 text-white transition hover:border-[#E5C16C] hover:bg-[#0E3B2B]/90 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5C16C] focus-visible:ring-offset-2 focus-visible:ring-offset-white"
            >
              <span className="inline-flex items-baseline gap-0.5 whitespace-nowrap">
                <span className="font-mono-num text-base font-bold leading-none tracking-tight sm:text-lg">
                  +{balls}
                </span>{' '}
                <span className="text-xs font-medium leading-none text-[#E5C16C]">
                  颗
                </span>
              </span>
            </button>
          ))}
        </div>

        <div className="space-y-0.5 text-xs leading-relaxed">
          <p className="text-[#0E3B2B]/80">每点一次，球数就会累加。</p>
          <p className="text-[#0E3B2B]/70">
            仅统计自己账号的练习记录。
          </p>
        </div>
      </div>
    </section>
  );
}
