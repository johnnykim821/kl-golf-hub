import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Plus, RefreshCw } from 'lucide-react';
import { CORE_SQUAD_OPTIONS, extraGames } from '../services/golfBackend';
import { ExternalRoundFields } from './ExternalRoundFields';
import { externalProblem, type ExternalDraft } from '../utils/externalRound';
import { coursePars, scoreCourses } from '../utils/useHoleScores';
import courseDirectory from '../data/courses.json';
import { addDaysIso, type bookingCycle } from '../utils/bookingDates';
import { NEW_YEAR_OPENER } from '../utils/season';
import type { ExtraRound, ExtraSchedule } from '../types';
import { ExtraRoundDialog } from './ExtraRoundDialog';

type Cycle = ReturnType<typeof bookingCycle>;
const memberIds = CORE_SQUAD_OPTIONS.map(m=>m.id);
const awayNames = [
  ...scoreCourses.filter(name=>!name.startsWith('Bukit Jalil')),
  ...courseDirectory.courses.filter(c=>!['bukit-jalil','the-mines','klgcc'].includes(c.id)).map(c=>c.nameEn),
];
const awayCourses = awayNames.map(name=>({name,scoring:!!coursePars(name)}));
const emptyExternal:ExternalDraft = {course:'',time:'',tee:'1',players:[]};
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
  extraAction,
}: {
  manager: Manager;
  cycle: Cycle;
  flash: (s: string) => void;
  extraAction?: ReactNode;
}) {
  const { data, busy, failed, load } = manager;
  const [shown, show] = useState(false);
  const [date, setDate] = useState('');
  const [title, setTitle] = useState('');
  const [homeAuto, setAuto] = useState(true);
  const [draft,setDraft] = useState(emptyExternal);
  const external = draft.course !== '';
  const auto = !external && homeAuto;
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
                : externalProblem(draft,awayNames,memberIds);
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
      if (external) {
        await load({action:'external',date,title,draft});
      } else {
        await load({ action: 'create', date, title, auto, late });
      }
      show(false);
      flash(date + (external ? ' 已登记外场球局及阵容，未向球会下单。' : auto ? ' 已提交，请核对 Mac 接收状态。' : ' 已加场，未安排抢位。'));
    } catch (e) {
      setError(e instanceof Error ? e.message : '提交未确认，请刷新核对。');
      void load();
    }
  }
  return (
    <>
      <div className="flex items-center justify-between gap-2 border-b border-[#0E3B2B]/10 px-3.5 py-1.5">
        <div className="flex flex-wrap items-center gap-x-2.5">
          <h2 className="text-sm font-semibold tracking-wide text-[#0E3B2B]">球局安排</h2>
          <button
            type="button"
            onClick={() => void load()}
            title={failed ? '加场未同步，点此重试' : '刷新球局和 Mac 状态'}
            className={`flex min-h-9 items-center gap-1 text-xs hover:underline ${failed || (data && !data.online) ? 'text-[#95551C]' : 'text-[#536759]'}`}
          >
            <RefreshCw size={12} aria-hidden="true" />
            {failed ? '加场未同步' : !data ? '正在核对球局' : data.online ? 'Mac 在线' : 'Mac 未在线'}
          </button>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          {extraAction}
          <button
            type="button"
            aria-haspopup="dialog"
            disabled={busy}
            onClick={() => {
              setDate('');
              setTitle('');
            setDraft(emptyExternal);
              setAuto(true);
              setError('');
              show(true);
              void load();
            }}
            className="inline-flex min-h-9 shrink-0 items-center gap-1 rounded-full border border-[#C59B42]/40 bg-[#C59B42]/10 px-2.5 py-1 text-xs font-medium text-[#0E3B2B] transition-colors hover:bg-[#C59B42]/20 active:bg-[#C59B42]/25 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C59B42] disabled:opacity-50"
          >
            <Plus size={14} className="text-[#A87C1F]" aria-hidden="true" />
            临时加场
          </button>
        </div>
      </div>
      {shown && (
        <ExtraRoundDialog
          external={external}
          courseFields={<ExternalRoundFields draft={draft} courses={awayCourses}
            members={memberIds} disabled={busy} onChange={next=>{setDraft(next);setError('');}}/>}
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
  external,
  manager,
  admin,
  flash,
  onCancelled,
}: {
  game: ExtraRound;
  external?: boolean;
  manager: Manager;
  admin: boolean;
  flash: (s: string) => void;
  onCancelled?: () => Promise<void> | void;
}) {
  const { busy, load, data, failed } = manager;
  const confirmed = Boolean(game.teeTime?.trim()) && game.status !== 'manual';
  const effectiveStatus = confirmed ? 'booked' : game.status;
  const waiting = ['scheduled', 'pending'].includes(effectiveStatus);
  const canCancel = admin && !confirmed && (external || waiting || effectiveStatus === 'manual' || effectiveStatus === 'failed');
  const cancel = async () => {
    const prompt = external
      ? '取消 ' + game.date + ' ' + game.title + '（外场登记）？将从首页下架并清空本场网站登记信息，不会影响球场订单。'
      : '取消 ' + game.date + ' ' + game.title + '？将从首页下架并停止尚未开始的抢位。不会退订球场订单。';
    if (!window.confirm(prompt)) return;
    try {
      await load({ action: 'cancel', id: game.id });
      await onCancelled?.();
      flash('已取消临时加场。');
    } catch (e) {
      flash(e instanceof Error ? e.message : '取消未确认，请刷新核对。');
      void load();
    }
  };
  return (
    <div className={`flex flex-wrap items-center justify-between gap-1 bg-[#F1F6F2] px-3 py-1 text-xs text-[#26573E] ${admin ? 'mx-3.5 rounded-lg' : 'rounded-b-xl'}`}>
      <span role="status">
        {external ? '外部订场 · 仅网站登记' : labels[effectiveStatus]}
        {waiting && ' · ' + addDaysIso(game.date, -3) + ' 00:00 开放'}
        {waiting && (failed || !data?.online) && ' · Mac 未在线，可能错过抢位'}
      </span>
      {canCancel && (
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
