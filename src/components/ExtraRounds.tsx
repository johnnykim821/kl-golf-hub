import { useCallback, useEffect, useRef, useState } from 'react';
import { CalendarPlus, RefreshCw } from 'lucide-react';
import { extraGames } from '../services/golfBackend';
import { addDaysIso, type bookingCycle } from '../utils/bookingDates';
import { NEW_YEAR_OPENER } from '../utils/season';
import type { ExtraRound, ExtraSchedule } from '../types';
import { ExtraRoundDialog } from './ExtraRoundDialog';

type Cycle = ReturnType<typeof bookingCycle>;
const labels = {
  manual: '仅建球局',
  pending: '等待 Mac 接收',
  scheduled: '已设置定时',
  running: '正在抢位',
  booked: '抢位成功',
  failed: '抢位失败',
  uncertain: '结果待核实，请查球场 App',
};

export function useExtraRounds(enabled: boolean) {
  const [data, setData] = useState<ExtraSchedule>();
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const version = useRef(0);
  const saving = useRef(false);
  const load = useCallback(async (change?: Parameters<typeof extraGames>[0]) => {
    if (saving.current) return;
    const n = ++version.current;
    if (change) {
      saving.current = true;
      setBusy(true);
    }
    try {
      const next = await extraGames(change);
      if (n === version.current) {
        setData(next);
        setFailed(false);
      }
    } catch (e) {
      if (change) throw e;
      if (n === version.current) setFailed(true);
    } finally {
      if (change) {
        saving.current = false;
        setBusy(false);
      }
    }
  }, []);
  const watching = data?.rounds.some((g) => ['pending', 'scheduled', 'running'].includes(g.status));
  useEffect(() => {
    if (!enabled) return;
    const update = () => {
      if (!document.hidden) void load();
    };
    update();
    const timer = window.setInterval(update, watching ? 15000 : 60000);
    window.addEventListener('focus', update);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', update);
    };
  }, [enabled, load, watching]);
  return { data, failed, busy, load };
}
type Manager = ReturnType<typeof useExtraRounds>;

export function ExtraControls({
  manager,
  cycle,
  flash,
}: {
  manager: Manager;
  cycle: Cycle;
  flash: (s: string) => void;
}) {
  const { data, busy, failed, load } = manager;
  const [shown, show] = useState(false);
  const [date, setDate] = useState('');
  const [title, setTitle] = useState('');
  const [auto, setAuto] = useState(true);
  const [error, setError] = useState('');
  const valid = /^\d{4}-\d{2}-\d{2}$/.test(date) && Number.isFinite(Date.parse(date));
  const opening = valid ? addDaysIso(date, -3) : '';
  const late = auto && !!opening && cycle.today >= opening;
  const problem =
    !data || failed
      ? '加场服务尚未连接，目前仅可预览，未安排抢位。'
      : !date
        ? ''
        : !valid || date < cycle.today
          ? '请选择今天或之后的日期。'
          : new Date(date).getUTCDay() === 6
            ? '周六已安排固定球局，请选其他日期。'
            : cycle.scheduledDates.includes(date)
              ? '这一天已有球局。'
              : auto && date === cycle.today && cycle.hour >= 12
                ? '早场已结束，可以关闭自动抢位。'
                : '';
  const preview = !valid
    ? ''
    : [
        auto && !late && addDaysIso(date, -4) + ' 23:58 预登录',
        auto && (late ? '已到开抢时间，Mac 接收后立即尝试。' : opening + ' 00:00 开抢（吉隆坡时间）'),
        addDaysIso(date, 1) + ' 23:59 从首页下架',
      ]
        .filter(Boolean)
        .join('\n');
  async function create() {
    if (busy || problem || !valid) return;
    try {
      await load({ action: 'create', date, title, auto, late });
      show(false);
      flash(date + (auto ? ' 已提交，请核对 Mac 接收状态。' : ' 已加场，未安排抢位。'));
    } catch (e) {
      setError(e instanceof Error ? e.message : '提交未确认，请刷新核对。');
      void load();
    }
  }
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-1">
        <button
          type="button"
          onClick={() => void load()}
          className="flex min-h-10 items-center gap-1 text-xs text-[#536759]"
        >
          <RefreshCw size={13} />
          {failed
            ? '加场未同步，点此重试'
            : !data
              ? '正在核对球局'
              : data.online
                ? 'Mac 在线'
                : 'Mac 未在线'}
        </button>
        <button
          type="button"
          aria-haspopup="dialog"
          disabled={busy}
          onClick={() => {
            setDate('');
            setTitle('');
            setAuto(true);
            setError('');
            show(true);
            void load();
          }}
          className="flex min-h-10 items-center gap-1 rounded-xl bg-[#0E3B2B] px-4 text-sm font-bold text-white disabled:opacity-50"
        >
          <CalendarPlus size={16} className="text-[#E5C16C]" />
          临时加场
        </button>
      </div>
      {shown && (
        <ExtraRoundDialog
          {...{ date, title, auto, preview, late, busy }}
          min={cycle.today}
          offline={!!data && !failed && !data.online}
          problem={problem || error}
          onDismiss={() => show(false)}
          onConfirm={() => void create()}
          onDate={(s) => {
            setDate(s);
            setError('');
            setTitle((prev) =>
              !prev || prev === '新赛季揭幕战' ? (s === NEW_YEAR_OPENER ? '新赛季揭幕战' : '') : prev,
            );
          }}
          onTitle={(s) => {
            setTitle(s);
            setError('');
          }}
          onAuto={(v) => {
            setAuto(v);
            setError('');
          }}
        />
      )}
    </>
  );
}

export function ExtraStatus({
  game,
  manager,
  admin,
  flash,
}: {
  game: ExtraRound;
  manager: Manager;
  admin: boolean;
  flash: (s: string) => void;
}) {
  const { busy, load, data, failed } = manager;
  const waiting = ['scheduled', 'pending'].includes(game.status);
  const cancel = async () => {
    if (
      !window.confirm(
        '取消 ' + game.date + ' ' + game.title + '？将从首页下架并停止尚未开始的抢位。不会退订球场订单。',
      )
    )
      return;
    try {
      await load({ action: 'cancel', id: game.id });
      flash('已取消临时加场。');
    } catch (e) {
      flash(e instanceof Error ? e.message : '取消未确认，请刷新核对。');
      void load();
    }
  };
  return (
    <div className="flex flex-wrap items-center justify-between gap-1 rounded-b-xl bg-[#F1F6F2] px-3 py-1 text-xs text-[#26573E]">
      <span role="status">
        {labels[game.status]}
        {waiting && ' · ' + addDaysIso(game.date, -3) + ' 00:00 开放'}
        {waiting && (failed || !data?.online) && ' · Mac 未在线，可能错过抢位'}
      </span>
      {admin && (waiting || game.status === 'manual' || game.status === 'failed') && (
        <button
          type="button"
          disabled={busy}
          onClick={() => void cancel()}
          className="min-h-9 font-semibold text-[#923F28]"
        >
          取消加场
        </button>
      )}
    </div>
  );
}
