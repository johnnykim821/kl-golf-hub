import { Flag } from 'lucide-react';
import type { WeeklyBookingRecord } from '../types';
import { MASTERS_BOOKING_DATE } from '../utils/bookingDates';

const LEADERS = ['jmh', 'lmz'] as const;

function minuteOfDay(time: string) {
  const [hour, minute] = time.split(':').map(Number);
  return hour * 60 + minute;
}

export function MastersTeeTimes({ booking }: { booking?: WeeklyBookingRecord }) {
  const record = booking?.playDate === MASTERS_BOOKING_DATE ? booking : undefined;
  const flights = LEADERS.map((id) => {
    const player = record?.syncedPlayers?.find((p) => p.squadMemberId === id && p.flight);
    if (player?.flight) return player.flight;
    // 兼容原单组脚本同步过的 JMH 订单，绝不从第一组时间推算第二组。
    if (id === 'jmh' && record?.bookingId && record.teeTime) return record;
    return undefined;
  });
  const [first, second] = flights;
  const together = first && second && first.teeBox && first.teeBox === second.teeBox &&
    minuteOfDay(second.teeTime) - minuteOfDay(first.teeTime) === 6;
  const summary = together ? '同一发球台 · 相隔 6 分钟'
    : first && second ? '请核对两组发球台和时间'
    : first || second ? '已确认 1 组，另一组待核实' : '待确认';
  return (
    <section aria-label="年终赛订场" className="rounded-xl border border-[#14533C]/20 bg-[#F3F8F5] p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-sm font-bold text-[#0E3B2B]">
          <Flag aria-hidden className="h-4 w-4" />
          12/26 周六 · Bukit Jalil 早场
        </h3>
        <span className={`text-xs font-bold ${together ? 'text-emerald-800' : 'text-amber-800'}`}>
          {summary}
        </span>
      </div>
      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        {LEADERS.map((id, i) => {
          const flight = flights[i];
          return (
            <div key={id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#14533C]/10 bg-white px-3 py-2.5">
              <div>
                <div className="text-xs font-bold text-[#0E3B2B]">第{['一', '二'][i]}组 · {id.toUpperCase()}</div>
                <div className="mt-1 text-[11px] text-[#4B6156]">1 位会员 + 2 位嘉宾</div>
              </div>
              {flight ? (
                <div className="text-right text-[#0E3B2B]">
                  <div className="font-mono-num text-lg font-extrabold leading-tight">{flight.teeTime}</div>
                  <div className="text-xs font-semibold">{flight.teeBox ? `Tee ${flight.teeBox}` : '发球台待核实'}</div>
                </div>
              ) : (
                <span className="text-xs font-medium text-[#756137]">暂无确认时间</span>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
