import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CalendarOff, Check, Info, Loader, ShieldAlert } from 'lucide-react';
import { saturdaySkips } from '../services/golfBackend';
import { addDaysIso, type bookingCycle } from '../utils/bookingDates';
import type { WeeklyBookingRecord } from '../types';
import { ScoreDialog } from './ScoreDialog';

type Cycle = ReturnType<typeof bookingCycle>;
const UPCOMING_SATURDAYS_COUNT = 12;

export function upcomingSaturdays(startSat: string, count = UPCOMING_SATURDAYS_COUNT): string[] {
  return Array.from({ length: count }, (_, idx) => addDaysIso(startSat, idx * 7));
}

export function useSaturdaySkips(enabled: boolean, initialDays: string[] = []) {
  const [days, setDays] = useState<string[]>(initialDays);
  const [loaded, setLoaded] = useState(!enabled);
  const [failed, setFailed] = useState(false);
  const [busyDate, setBusyDate] = useState<string | null>(null);
  const version = useRef(0);
  const saving = useRef(false);

  const load = useCallback(async (change?: { action: 'skip' | 'resume'; date: string }) => {
    if (saving.current) return;
    const n = ++version.current;
    if (change) {
      saving.current = true;
      setBusyDate(change.date);
    }
    try {
      const next = await saturdaySkips(change);
      if (n === version.current) {
        setDays(next);
        setLoaded(true);
        setFailed(false);
      }
    } catch (e) {
      if (change) throw e;
      if (n === version.current) {
        setLoaded(true);
        setFailed(true);
      }
    } finally {
      if (change) {
        saving.current = false;
        setBusyDate(null);
      }
    }
  }, []);

  useEffect(() => {
    if (!enabled) return;
    const update = () => {
      if (!document.hidden) void load();
    };
    update();
    const timer = window.setInterval(update, 60000);
    window.addEventListener('focus', update);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', update);
    };
  }, [enabled, load]);

  return { days, loaded, failed, busyDate, load };
}

export type SaturdaySkipManager = ReturnType<typeof useSaturdaySkips>;

function formatSatLabel(isoDate: string): string {
  const [year, month, day] = isoDate.split('-');
  return `${year}/${month}/${day} 周六`;
}

export function SaturdaySkipControl({
  manager,
  cycle,
  weeklyBookings,
  flash,
}: {
  manager: SaturdaySkipManager;
  cycle: Cycle;
  weeklyBookings: WeeklyBookingRecord[];
  flash: (s: string) => void;
}) {
  const { days, loaded, failed, busyDate, load } = manager;
  const [shown, setShown] = useState(false);
  const [error, setError] = useState('');

  const saturdays = useMemo(() => upcomingSaturdays(cycle.defaultSat), [cycle.defaultSat]);
  const skippedSet = useMemo(() => new Set(days), [days]);
  const bookingByDate = useMemo(() => {
    const map = new Map<string, WeeklyBookingRecord>();
    for (const b of weeklyBookings) map.set(b.playDate, b);
    return map;
  }, [weeklyBookings]);

  const upcomingSkippedCount = useMemo(
    () => saturdays.filter((d) => skippedSet.has(d)).length,
    [saturdays, skippedSet],
  );

  const toggleDate = async (satDate: string) => {
    if (busyDate || failed || !loaded) return;
    const currentlySkipped = skippedSet.has(satDate);
    if (!currentlySkipped) {
      const existing = bookingByDate.get(satDate);
      const alreadyBooked = Boolean(existing?.bookingId || existing?.teeTime);
      if (alreadyBooked) {
        const ok = window.confirm(
          `${satDate.slice(5)} 周六已订场，设为休战仅更新网页状态并撤回待改单，不会自动退订球场订单，请自行到球场 App 退订。确认设为休战？`,
        );
        if (!ok) return;
      }
    }
    setError('');
    try {
      await load({ action: currentlySkipped ? 'resume' : 'skip', date: satDate });
      flash(
        currentlySkipped
          ? `✅ 已恢复 ${satDate.slice(5)} 周六球局`
          : `✅ 已将 ${satDate.slice(5)} 周六设为休战`,
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : '操作未确认，请刷新核对。');
      void load();
    }
  };

  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        disabled={Boolean(busyDate)}
        onClick={() => {
          setError('');
          setShown(true);
          void load();
        }}
        className={`inline-flex min-h-9 shrink-0 items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C59B42] disabled:opacity-50 ${
          upcomingSkippedCount > 0
            ? 'border-amber-400/70 bg-amber-50 text-amber-900 hover:bg-amber-100/80'
            : 'border-[#0E3B2B]/15 bg-[#F8F7F2] text-[#0E3B2B] hover:bg-[#0E3B2B]/[0.06]'
        }`}
      >
        <CalendarOff size={13} className={upcomingSkippedCount > 0 ? 'text-amber-700' : 'text-[#536759]'} aria-hidden="true" />
        <span>周六休战{upcomingSkippedCount > 0 ? ` (${upcomingSkippedCount})` : ''}</span>
      </button>

      {shown && (
        <ScoreDialog title="周六休战安排" busy={Boolean(busyDate)} onDismiss={() => setShown(false)}>
          <div className="space-y-3 text-[#0E3B2B]">
            <div className="flex items-start gap-2 rounded-2xl border border-[#0E3B2B]/12 bg-[#F8F7F2] px-3.5 py-2.5 text-xs leading-relaxed text-[#0E3B2B]/80">
              <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#0E3B2B]/70" aria-hidden="true" />
              <p className="min-w-0 flex-1">
                勾选不打的周六后，周三 00:00 将自动跳过抢坑并在首页显示休战提示；随时可恢复。已订场订单不会自动退订。
              </p>
            </div>

            {failed ? (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs leading-relaxed text-amber-950"
              >
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
                <p className="min-w-0 flex-1">
                  周六休战服务尚未连接，请先在 Supabase SQL Editor 执行 upgrade_saturday_skip.sql。
                </p>
              </div>
            ) : null}

            {error ? (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs leading-relaxed text-red-800"
              >
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
                <p className="min-w-0 flex-1">{error}</p>
              </div>
            ) : null}

            <div className="max-h-80 space-y-1.5 overflow-y-auto pr-0.5">
              {saturdays.map((satDate, idx) => {
                const isSkipped = skippedSet.has(satDate);
                const isBusy = busyDate === satDate;
                const booking = bookingByDate.get(satDate);
                const hasBooking = Boolean(booking?.bookingId || booking?.teeTime);
                return (
                  <button
                    key={satDate}
                    type="button"
                    disabled={Boolean(busyDate) || failed || !loaded}
                    aria-pressed={isSkipped}
                    onClick={() => void toggleDate(satDate)}
                    className={`flex min-h-11 w-full items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-55 ${
                      isSkipped
                        ? 'border-amber-300 bg-amber-50/90 text-amber-950 hover:bg-amber-100/70'
                        : 'border-[#0E3B2B]/12 bg-white text-[#0E3B2B] hover:border-[#C59B42]/70 hover:bg-[#FAF7EE]/60'
                    }`}
                  >
                    <div className="min-w-0 flex items-center gap-2">
                      <span
                        className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${
                          isSkipped
                            ? 'border-amber-600 bg-amber-600 text-white'
                            : 'border-[#0E3B2B]/25 bg-white text-transparent'
                        }`}
                      >
                        {isBusy ? (
                          <Loader className="h-3.5 w-3.5 animate-spin text-current" aria-hidden="true" />
                        ) : (
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-mono-num text-sm font-semibold">
                            {formatSatLabel(satDate)}
                          </span>
                          {idx === 0 && (
                            <span className="rounded-full bg-[#0E3B2B] px-1.5 py-0.5 text-[10px] font-semibold text-[#E5C16C]">
                              本周
                            </span>
                          )}
                          {hasBooking && (
                            <span className="rounded-full bg-emerald-100 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-800">
                              已订场{booking?.teeTime ? ` ${booking.teeTime}` : ''}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <span
                      className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                        isSkipped
                          ? 'bg-amber-200/80 text-amber-950'
                          : 'bg-[#F1F6F2] text-[#26573E]'
                      }`}
                    >
                      {isBusy ? '保存中...' : isSkipped ? '已休战' : '正常开打'}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="flex justify-end pt-1">
              <button
                type="button"
                disabled={Boolean(busyDate)}
                onClick={() => setShown(false)}
                className="min-h-10 rounded-xl border border-[#0E3B2B]/20 bg-white px-4 py-2 text-sm font-medium text-[#0E3B2B] hover:bg-[#0E3B2B]/[0.04] disabled:opacity-50"
              >
                完成
              </button>
            </div>
          </div>
        </ScoreDialog>
      )}
    </>
  );
}
