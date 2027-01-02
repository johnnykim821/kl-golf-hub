import { useEffect, useMemo, useState } from 'react';
import {
  CalendarOff,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Flag,
  Loader2,
  RefreshCw,
  Send,
  Settings2,
  ShieldCheck,
  Sparkles,
  Flame,
  UserCheck,
  Users,
  AlertTriangle,
} from 'lucide-react';
import type {
  AuthUser,
  BookingRsvpStatus,
  CoreMemberId,
  EventCheerEntry,
  RoundRecord,
  SquadMember,
  StorageMode,
  WeeklyBookingRecord,
} from '../types';
import {
  EventCheersPanel,
  type CheerParticipantStatus,
} from './EventCheersPanel';
import {
  adminCancelBookingEdit,
  adminSubmitBookingEdit,
  adminUpdateBookingMeta,
  saveBookingRsvp,
} from '../services/golfBackend';
import { bookingCycle, bookingLineup, roundTiming, weeklyDates } from '../utils/bookingDates';
import { matchesBooking, type Card } from '../utils/club';
import { ScoreDialog, ScoreLaunchButton } from './ScoreDialog';
import { getWeeklyGolfMotivation } from '../data/weeklyGolfQuotes';
import { HoleScoreDialog, type WeeklyDraft, type WeeklyScoreDialogProps } from './WeeklyScoreDialog';
import { LiveScores, type ScorePlayer } from './LiveScores';
import courses from '../data/courses.json';
import { coursePars, scoreCourses, type HoleSession } from '../utils/useHoleScores';
import { summarize } from '../utils/holeScores';

interface SquadBookingPanelProps {
  live?: HoleSession;
  compact?: boolean;
  open?: (id:string)=>void;
  isSkippedSaturday?: boolean;
  onResumeSaturday?: () => Promise<void> | void;
  cards?: Card[];
  onScoreDraftChange?: (open: boolean) => void;
  onSubmitHoles?: (initial: WeeklyScoreDialogProps['initial'], draft: WeeklyDraft) => Promise<void>;
  onScore?: (booking: WeeklyBookingRecord, saved?: RoundRecord) => void;
  cycle?: ReturnType<typeof bookingCycle>;
  chosenDate?: string;
  setSelectedDate?: (date: string) => void;
  members: (SquadMember & { isClaimed: boolean; roundCount: number })[];
  weeklyBookings: WeeklyBookingRecord[];
  eventCheers: EventCheerEntry[];
  currentUser: AuthUser | null;
  storageMode: StorageMode;
  onOpenAuth: (mode: 'login' | 'register') => void;
  onRefreshState: () => Promise<void>;
  onFlash: (msg: string) => void;
}

const PARTNER_CANDIDATE_IDS: CoreMemberId[] = ['adx', 'jhm', 'csl', 'clt', 'lmz', 'lj'];
const ALL_CORE_MEMBER_IDS: CoreMemberId[] = ['jmh', 'adx', 'jhm', 'csl', 'clt', 'lmz', 'lj'];

function getWeekdayLabel(isoDate: string): string {
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return '';
  const d = new Date(parts[0], parts[1] - 1, parts[2]);
  return ['周日', '周一', '周二', '周三', '周四', '周五', '周六'][d.getDay()] ?? '';
}

function formatDateShort(isoDate: string): string {
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  return `${parts[1]}/${parts[2]} ${getWeekdayLabel(isoDate)}`;
}

const RSVP_META: Record<
  BookingRsvpStatus,
  { label: string; short: string; badgeClass: string; activeBtnClass: string }
> = {
  in: {
    label: '🙋 我打',
    short: '出战',
    badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-200',
    activeBtnClass: 'bg-[#0E3B2B] text-[#E5C16C] border-[#0E3B2B]',
  },
  maybe: {
    label: '🤔 待定',
    short: '待定',
    badgeClass: 'bg-amber-100 text-amber-800 border-amber-200',
    activeBtnClass: 'bg-amber-500 text-white border-amber-500',
  },
  out: {
    label: '🙅 请假',
    short: '请假',
    badgeClass: 'bg-stone-100 text-stone-500 border-stone-200',
    activeBtnClass: 'bg-stone-600 text-white border-stone-600',
  },
};

export function weeklyPrefill(date:string, record?:WeeklyBookingRecord) {
  const lineup = record?.editStatus==='synced' ? bookingLineup(record) : [];
  const note = [
    record?.teeTime,
    record?.teeBox && 'Tee ' + record.teeBox,
    lineup.length ? '同组: ' + lineup.join('/').toUpperCase() : '',
  ].filter(Boolean).join(' · ');
  return {date, course:record?.courseName || 'Bukit Jalil', note};
}

export function SquadBookingPanel({
  compact, open, live, isSkippedSaturday = false, onResumeSaturday, cards = [], onScore, onSubmitHoles, onScoreDraftChange,
  cycle = bookingCycle(), chosenDate = cycle.defaultSat, setSelectedDate,
  members,
  weeklyBookings,
  eventCheers,
  currentUser,
  storageMode,
  onOpenAuth,
  onRefreshState,
  onFlash,
}: SquadBookingPanelProps) {
  const myMemberId = currentUser?.squadMemberId ?? null;
  const isAdmin = myMemberId === 'jmh';

  const { defaultSat, nextCycleSat, mastersWeek, today } = cycle;
  const dateOptions = weeklyDates(weeklyBookings, cycle);
  const selectedDate = dateOptions.includes(chosenDate) ? chosenDate : defaultSat;
  const extra = cycle.extras?.find(r => r.date === selectedDate);
  const isSkipped = Boolean(isSkippedSaturday && !extra && selectedDate === defaultSat);
  const matchTitle = extra?.title || '周六球局';
  const dateLabel = mastersWeek ? `${selectedDate.slice(0, 4)}/${formatDateShort(selectedDate)}` : formatDateShort(selectedDate);

  const activeRecord: WeeklyBookingRecord = useMemo(() => {
    const found = weeklyBookings.find((b) => b.playDate === selectedDate);
    return (
      found ?? {
        playDate: selectedDate,
        courseName: 'Bukit Jalil',
        bookingId: '',
        teeTime: '',
        teeBox: '',
        sessionName: 'Morning',
        pax: 3,
        requireBuggy: false,
        signups: {},
        selectedPartners: [],
        editStatus: 'idle',
        editMessage: '',
        syncedPlayers: [],
      }
    );
  }, [weeklyBookings, selectedDate]);
  const isManualOnly = Boolean(activeRecord.manualOnly);
  const maxPickCount = isManualOnly ? 4 : 3;
  const candidatePool = isManualOnly ? ALL_CORE_MEMBER_IDS : PARTNER_CANDIDATE_IDS;
  const { scoresOpenAt, startsAt, finishesAt } = roundTiming(selectedDate, activeRecord.teeTime || extra?.teeTime);
  const scoresOpen = cycle.now >= scoresOpenAt && !isSkipped &&
    (!extra || extra.status === 'manual' || extra.status === 'booked');

  // Auto-poll Supabase ONLY when booking exists and worker is actively running/claiming the edit
  const hasBooking = Boolean(activeRecord.bookingId || activeRecord.teeTime);
  const canSyncLineup = hasBooking;
  const isScheduledAutoEdit = !isManualOnly && activeRecord.editStatus === 'pending' && !canSyncLineup;
  const isEditInFlight = !isManualOnly && (activeRecord.editStatus === 'running' ||
    (activeRecord.editStatus === 'pending' && canSyncLineup));
  useEffect(() => {
    if (storageMode !== 'supabase') return;
    if (!isEditInFlight) return;
    const timer = window.setInterval(() => {
      void onRefreshState();
    }, 5000);
    return () => window.clearInterval(timer);
  }, [isEditInFlight, storageMode, onRefreshState]);

  const memberById = useMemo(() => {
    const map = new Map<string, (typeof members)[number]>();
    members.forEach((m) => map.set(m.id, m));
    return map;
  }, [members]);

  // Build participant status map for the Fan Cheering bar
  const { cheerParticipantStatusMap, isCoreNonParticipant } = useMemo(() => {
    const map: Partial<Record<CoreMemberId, CheerParticipantStatus>> = {};
    const lineup = bookingLineup(activeRecord);
    const hasLockedLineup = lineup.length > 0;
    const lockedSet = new Set<CoreMemberId>(lineup);
    if (!isManualOnly && (hasLockedLineup || activeRecord.bookingId || activeRecord.teeTime)) {
      lockedSet.add('jmh');
    }
    for (const m of members) {
      const id = m.id as CoreMemberId;
      const rsvp = activeRecord.signups[id]?.status;
      if (lockedSet.has(id) && rsvp !== 'out') {
        map[id] = 'playing';
      } else if (rsvp) {
        map[id] = rsvp;
      } else {
        map[id] = 'none';
      }
    }

    let nonParticipant = false;
    if (myMemberId) {
      const myRsvp = activeRecord.signups[myMemberId]?.status;
      const inLockedLineup = hasLockedLineup && lockedSet.has(myMemberId);
      nonParticipant =
        myRsvp === 'out' || (hasLockedLineup && !inLockedLineup && myRsvp !== 'in');
    }
    return { cheerParticipantStatusMap: map, isCoreNonParticipant: nonParticipant };
  }, [
    members,
    myMemberId,
    isManualOnly,
    activeRecord,
  ]);

  // Local RSVP note state
  const myExistingSignup = myMemberId ? activeRecord.signups[myMemberId] : undefined;
  const [myNote, setMyNote] = useState(myExistingSignup?.note ?? '');
  const [savingRsvpKey, setSavingRsvpKey] = useState<string | null>(null);

  useEffect(() => {
    setMyNote(myExistingSignup?.note ?? '');
  }, [selectedDate, myExistingSignup?.note]);

  // Admin selection state for the 3 playing partners
  const [pickedPartners, setPickedPartners] = useState<CoreMemberId[]>([]);
  const [submittingEdit, setSubmittingEdit] = useState(false);

  useEffect(() => {
    if (activeRecord.selectedPartners && activeRecord.selectedPartners.length > 0) {
      setPickedPartners(
        isManualOnly
          ? activeRecord.selectedPartners.slice(0, 4)
          : activeRecord.selectedPartners.filter((id) => id !== 'jmh').slice(0, 3),
      );
    } else {
      // Pre-suggest up to 4 (external mode) or 3 (auto mode) signed-up ('in') players when idle
      const suggested: CoreMemberId[] = [];
      for (const id of candidatePool) {
        if (activeRecord.signups[id]?.status !== 'in') continue;
        suggested.push(id);
        if (suggested.length === maxPickCount) break;
      }
      setPickedPartners(suggested);
    }
  }, [selectedDate, isManualOnly, maxPickCount, candidatePool, activeRecord.selectedPartners, activeRecord.signups]);

  // Admin manual booking metadata editor
  const [showMetaEditor, setShowMetaEditor] = useState(false);
  const [metaBookingId, setMetaBookingId] = useState('');
  const [metaTeeTime, setMetaTeeTime] = useState('');
  const [metaTeeBox, setMetaTeeBox] = useState('');
  const [metaCourse, setMetaCourse] = useState('Bukit Jalil');
  const [metaManualOnly, setMetaManualOnly] = useState(false);
  const [savingMeta, setSavingMeta] = useState(false);

  const [copiedRecap, setCopiedRecap] = useState(false);
  const [refreshingBooking, setRefreshingBooking] = useState(false);

  const handleManualRefresh = async () => {
    setRefreshingBooking(true);
    try {
      await onRefreshState();
      onFlash('✅ 已刷新最新约球与报名数据');
    } finally {
      setRefreshingBooking(false);
    }
  };

  useEffect(() => setShowMetaEditor(false), [selectedDate]);

  const openMetaEditor = () => {
    setMetaBookingId(activeRecord.bookingId || '');
    setMetaTeeTime(activeRecord.teeTime || '07:33');
    setMetaTeeBox(activeRecord.teeBox || '1');
    setMetaCourse(activeRecord.courseName || 'Bukit Jalil');
    setMetaManualOnly(Boolean(activeRecord.manualOnly));
    setShowMetaEditor(true);
  };

  const handleRsvp = async (status: BookingRsvpStatus, targetId?: CoreMemberId) => {
    if (!myMemberId) {
      onOpenAuth('login');
      return;
    }
    const effectiveTarget = targetId ?? myMemberId;
    setSavingRsvpKey(`${effectiveTarget}:${status}`);
    try {
      await saveBookingRsvp(
        selectedDate,
        status,
        targetId || compact ? activeRecord.signups[effectiveTarget]?.note ?? '' : myNote,
        effectiveTarget,
      );
      await onRefreshState();
      onFlash(
        `✅ 已更新 ${effectiveTarget.toUpperCase()} 在 ${formatDateShort(selectedDate)} 的报名：${RSVP_META[status].short}`,
      );
    } catch (err) {
      onFlash(err instanceof Error ? err.message : '报名更新失败');
    } finally {
      setSavingRsvpKey(null);
    }
  };

  const togglePartner = (id: CoreMemberId) => {
    setPickedPartners((prev) => {
      if (prev.includes(id)) {
        return prev.filter((item) => item !== id);
      }
      if (prev.length >= maxPickCount) {
        onFlash(
          isManualOnly
            ? '⚠️ 外部订场模式单组最多勾选 4 位上场球友'
            : '⚠️ 每张订单除主订人 JMH 外最多勾选 3 位同组球友',
        );
        return prev;
      }
      return [...prev, id];
    });
  };

  const handleSubmitEdit = async () => {
    if (!isAdmin) return;
    if (pickedPartners.length === 0) {
      onFlash(isManualOnly ? '请至少勾选 1 位上场球友' : '请至少勾选 1 位同组球友');
      return;
    }
    setSubmittingEdit(true);
    try {
      await adminSubmitBookingEdit({
        playDate: selectedDate,
        selectedPartners: pickedPartners,
        bookingId: activeRecord.bookingId || undefined,
        requireBuggy: false,
        manualOnly: isManualOnly,
      });
      await onRefreshState();
      const names = pickedPartners.map((p) => p.toUpperCase()).join(' / ');
      onFlash(
        isManualOnly
          ? `✅ 已保存本场网站名单：${names}（外部订场，未触发球场改单）`
          : canSyncLineup
            ? `✅ 已提交本场阵容：JMH + ${names}，正在同步更新`
            : `✅ 已预留本场阵容：JMH + ${names}，待订场确认后自动同步`,
      );
    } catch (err) {
      onFlash(err instanceof Error ? err.message : '提交改单任务失败');
    } finally {
      setSubmittingEdit(false);
    }
  };

  const handleCancelEdit = async () => {
    if (!isAdmin) return;
    try {
      await adminCancelBookingEdit(selectedDate);
      await onRefreshState();
      onFlash('已撤回本次提交');
    } catch (err) {
      onFlash(err instanceof Error ? err.message : '取消失败');
    }
  };

  const handleSaveMeta = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) return;
    setSavingMeta(true);
    try {
      await adminUpdateBookingMeta({
        playDate: selectedDate,
        bookingId: metaBookingId,
        teeTime: metaTeeTime,
        teeBox: metaTeeBox,
        courseName: metaCourse,
        requireBuggy: false,
        manualOnly: metaManualOnly,
      });
      await onRefreshState();
      setShowMetaEditor(false);
      onFlash(
        metaManualOnly
          ? `✅ 已保存 ${formatDateShort(selectedDate)} 外部订场信息（仅网站展示，不触发球场自动改单）`
          : `✅ 已更新 ${formatDateShort(selectedDate)} 的订单基础信息`,
      );
    } catch (err) {
      onFlash(err instanceof Error ? err.message : '更新订单信息失败');
    } finally {
      setSavingMeta(false);
    }
  };

  // Counts & ordered partner candidates (put 'in' first!)
  const signedInIds = useMemo(
    () =>
      members
        .map((m) => m.id as CoreMemberId)
        .filter((id) => activeRecord.signups[id]?.status === 'in'),
    [members, activeRecord.signups],
  );

  const orderedCandidates = useMemo(() => {
    const rank = (id: CoreMemberId) => {
      const st = activeRecord.signups[id]?.status;
      if (st === 'in') return 0;
      if (st === 'maybe') return 1;
      if (st === 'out') return 3;
      return 2;
    };
    return [...candidatePool].sort((a, b) => rank(a) - rank(b));
  }, [activeRecord.signups, candidatePool]);

  // Determine the 4-slot flight lineup to display
  const activeFlightIds: CoreMemberId[] = useMemo(() => {
    if (isManualOnly) {
      return activeRecord.editStatus === 'synced' && activeRecord.selectedPartners.length > 0
        ? activeRecord.selectedPartners
        : pickedPartners;
    }
    const partners =
      activeRecord.editStatus === 'synced' && activeRecord.selectedPartners.length > 0
        ? activeRecord.selectedPartners
        : pickedPartners;
    return ['jmh', ...partners];
  }, [isManualOnly, activeRecord.editStatus, activeRecord.selectedPartners, pickedPartners]);

  // Weekly rotating golf quote & squad banter (updates once per week based on selectedDate)
  const weeklyQuote = useMemo(() => getWeeklyGolfMotivation(selectedDate), [selectedDate]);

  // Independent status flags for the 4-step workflow (selecting players must NOT mark step 1 as booked!)
  const isRosterFull = pickedPartners.length === maxPickCount;
  const hasAnyPartner = pickedPartners.length > 0;
  const isSynced = activeRecord.editStatus === 'synced';
  const isCurrentLineupSubmitted = useMemo(() => {
    const submitted = activeRecord.selectedPartners ?? [];
    if (submitted.length === 0 || pickedPartners.length !== submitted.length) return false;
    if (
      activeRecord.editStatus !== 'synced' &&
      activeRecord.editStatus !== 'pending' &&
      activeRecord.editStatus !== 'running'
    ) {
      return false;
    }
    const a = [...pickedPartners].sort().join(',');
    const b = [...submitted].sort().join(',');
    return a === b;
  }, [activeRecord.editStatus, activeRecord.selectedPartners, pickedPartners]);

  const handleCopyRecap = async () => {
    const lineupStr = activeFlightIds.map((id, i) => `${i + 1}. ${id.toUpperCase()}`).join('\n');
    const lines = [
      `⛳ ${activeRecord.courseName || 'Bukit Jalil'} ${extra ? matchTitle : '18洞约战'}`,
      `📅 日期：${selectedDate} (${getWeekdayLabel(selectedDate)})`,
      activeRecord.teeTime
        ? `⏰ 开球：${activeRecord.teeTime}${activeRecord.teeBox ? ` · Tee ${activeRecord.teeBox}` : ''}`
        : '⏰ 开球：待确认',
      activeRecord.bookingId ? `🎫 订单号：${activeRecord.bookingId}` : '',
      `👥 阵容 (${activeFlightIds.length}/4)：`,
      lineupStr,
      isSynced ? '✅ 本场 4 人名单已确认' : '📝 阵容确认中',
    ].filter(Boolean);
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopiedRecap(true);
      setTimeout(() => setCopiedRecap(false), 2000);
      onFlash('📋 已复制微信约球接龙文案！');
    } catch {
      onFlash('复制失败，请手动复制');
    }
  };

  const matching = scoresOpen ? cards.filter(c=>matchesBooking(c,activeRecord)) : [];
  const confirmed:CoreMemberId[] = !isSynced ? [] :
    !isManualOnly && !activeRecord.selectedPartners.length ? ['jmh'] : bookingLineup(activeRecord);
  const eligibleForHoles = myMemberId && (isSynced && activeRecord.selectedPartners.length
    ? confirmed.includes(myMemberId)
    : myExistingSignup?.status === 'in' || (isAdmin && !isManualOnly && myExistingSignup?.status !== 'out'));
  const playerIds = confirmed.length && activeRecord.selectedPartners.length ? confirmed :
    [...new Set([...activeFlightIds, ...(eligibleForHoles && myMemberId ? [myMemberId] : []), ...matching.map(c=>c.playerId), ...(live?.rows.map(r=>r.player) ?? [])])];
  const players:ScorePlayer[] = playerIds.map(id=>{
    const results = matching.filter(c=>c.playerId===id);
    const card = results.length===1 ? results[0] : undefined;
    const row = live?.rows.find(r=>r.player===id);
    let strokes = id===myMemberId ? live?.strokes : row?.strokes;
    if (card) {
      // Keep an in-progress correction separate from the last official scorecard.
      const saved = live && row?.submitted && row.roundId===card.id ? summarize(live.pars,row.submitted) : null;
      strokes = saved && saved.front===card.front9 && saved.back===card.back9 ? row?.submitted ?? undefined : undefined;
    }
    return {id,card,strokes};
  });
  const count = players.filter(p=>p.card).length;
  const isFinished = cycle.now >= finishesAt || (scoresOpen && confirmed.length>0 && count===confirmed.length);
  const roundStatus = isFinished ? '已完赛' : startsAt && cycle.now >= startsAt ? '进行中' : '可记分';
  const scoreProps = {players, pars:live?.pars ?? [], loggedIn:!!currentUser};

  if (compact && open) {
    const row = 'lg:grid lg:grid-cols-[1fr_1fr_0.8fr_1.25fr] lg:items-center lg:gap-x-5 lg:pt-3';
    const card = isAdmin ? 'px-3.5 pb-3' :
      'rounded-2xl border bg-white px-4 pb-3 shadow-xs ' + (isSkipped ? 'border-stone-200/90' : 'border-[#C59B42]/40');
    const details = 'flex min-h-11 w-full items-center justify-between gap-1 text-left text-sm font-bold text-[#0E3B2B] lg:flex-col lg:items-start lg:justify-center lg:rounded-lg lg:hover:bg-[#0E3B2B]/5';
    const venue = 'flex flex-wrap items-center justify-between gap-1 lg:flex-col lg:items-start lg:border-l lg:border-green-950/10 lg:pl-5';
    if (isSkipped) {
      return <section className={card + ' ' + row}>
        <button type="button" onClick={()=>open('booking')} className={details}>
          <span className="flex min-w-0 items-center gap-1.5 break-all">
            <CalendarOff size={16} className="text-amber-700"/>周六球局
            <span className="shrink-0 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-900">本周休战</span>
          </span>
          <span className="shrink-0 text-xs font-medium text-[#64786D]">查看详情 ›</span>
        </button>
        <div className={venue}>
          <p className="text-base font-bold text-[#0E3B2B]">{selectedDate.slice(5).replace('-','/')} · {activeRecord.courseName || 'Bukit Jalil'}</p>
          <span className="text-xs font-semibold text-amber-800">暂停下场</span>
        </div>
        <p className="mt-2 lg:col-span-2 lg:mt-0 rounded-xl bg-[#FAF8F2] px-3 py-2 text-xs text-[#536759]">
          本周六暂停下场，敬请期待下周。
        </p>
      </section>;
    }
    const inFlight = !!myMemberId && isSynced && activeFlightIds.includes(myMemberId);
    const scoreDay = today >= selectedDate;
    const rsvp = myExistingSignup?.status;
    const canRespond = !scoreDay && myMemberId && !isSynced;
    const status = scoresOpen ? roundStatus : inFlight ? '已入组' : rsvp ? {in:'已报名',maybe:'待定',out:'已请假'}[rsvp] : '';

    return <section className={card + ' ' + row}>
      <button type="button" onClick={()=>open('booking')} className={details}>
        <span className="flex min-w-0 items-center gap-1.5 break-all">
          <Flag size={16} className="text-[#A87C1F]"/>{matchTitle}
          {extra && <span className="shrink-0 rounded-full bg-[#FAF1D9] px-2 py-0.5 text-xs text-[#785918]">{getWeekdayLabel(selectedDate)}</span>}
        </span>
        <span className="shrink-0 text-xs font-medium text-[#785918]">{scoresOpen?'查看成绩':'球局详情'} ›</span>
      </button>
      <div className={venue}>
        <p className="text-base font-bold text-[#0E3B2B]">{selectedDate.slice(5).replace('-','/')} · {activeRecord.courseName || 'Bukit Jalil'}</p>
        <b className="text-sm tabular-nums text-[#0E3B2B]">{activeRecord.teeTime || '时间待定'}</b>
      </div>
      {scoresOpen && currentUser ? (
        <div className="mt-2 lg:col-span-2 lg:mt-0 lg:flex lg:items-center lg:gap-4">
          <div className="mb-1.5 flex justify-between text-xs text-[#536759] lg:mb-0 lg:flex-col lg:gap-1">
            <span className="font-semibold text-[#14533C]">{status}</span>
            {!!confirmed.length && <span>已交卡 {count}/{confirmed.length}</span>}
          </div>
          <div className="lg:flex-1"><LiveScores {...scoreProps} compact/></div>
        </div>
      ) : (
        <div className={'my-2 flex flex-wrap justify-between gap-1 text-xs text-[#536759] lg:my-0 lg:text-sm ' +
          (canRespond ? 'lg:flex-col lg:items-start' : 'lg:col-span-2 lg:items-center')}>
          <span>{isSynced ? activeFlightIds.join(' · ').toUpperCase() : '已报名 '+signedInIds.length+' 人'}</span>
          <span>{status}</span>
        </div>
      )}
      {canRespond && <div className="grid grid-cols-3 gap-2">
        {(['in','maybe','out'] as const).map(st=><button key={st} type="button" disabled={!!savingRsvpKey}
          aria-pressed={st===rsvp} onClick={()=>void handleRsvp(st)}
          className={'min-h-11 rounded-xl border text-sm font-bold disabled:opacity-60 '+(st===rsvp?'border-[#0E3B2B] bg-[#0E3B2B] text-white':'border-green-950/15 text-[#0E3B2B]')}>
          {savingRsvpKey===myMemberId+':'+st?'保存中':({in:'参加',maybe:'待定',out:'请假'})[st]}
        </button>)}
      </div>}
    </section>;
  }

  if (isSkipped) {
    return (
      <div className="overflow-hidden rounded-2xl border border-amber-300/60 bg-gradient-to-br from-white via-[#FCFBF7] to-[#FAF7EE] p-4 shadow-sm sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-950">
                <CalendarOff className="h-3.5 w-3.5 text-amber-700" />
                周六 18 洞 · 本周休战
              </span>
            </div>
            <h3 className="mt-2 text-lg font-bold text-[#0E3B2B]">
              {activeRecord.courseName || 'Bukit Jalil'} · {dateLabel}
            </h3>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {dateOptions.length > 1 && (
              <div className="flex flex-wrap items-center gap-1 rounded-xl border border-[#14533C]/15 bg-white p-1">
                {dateOptions.map((d) => {
                  const active = d === selectedDate;
                  return (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setSelectedDate?.(d)}
                      className={`cursor-pointer font-mono-num rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                        active
                          ? 'bg-[#0E3B2B] text-[#E5C16C]'
                          : 'text-[#4B6156] hover:bg-[#F3F1E8]'
                      }`}
                    >
                      {formatDateShort(d)}
                    </button>
                  );
                })}
              </div>
            )}
            {isAdmin && onResumeSaturday && (
              <button
                type="button"
                onClick={() => void onResumeSaturday()}
                className="cursor-pointer rounded-xl bg-[#0E3B2B] px-3.5 py-1.5 text-xs font-bold text-[#E5C16C] hover:bg-[#14533C]"
              >
                恢复本周六球局
              </button>
            )}
          </div>
        </div>

        <p className="mt-4 rounded-xl border border-[#0E3B2B]/10 bg-white px-4 py-3 text-sm text-[#3C5045]">
          本周六暂停下场，自动抢坑已暂停，敬请期待下周。
        </p>

        {hasBooking && (
          <div className="mt-3 flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-950">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
            <span>
              本周六已有订场记录（{activeRecord.teeTime || activeRecord.bookingId}）。休战不会自动退订球场订单，如需退订请自行到球场 App 操作。
            </span>
          </div>
        )}
      </div>
    );
  }

  const mine = matching.filter(c=>c.playerId===myMemberId);
  const inLineup = isSynced && activeRecord.selectedPartners.length
    ? !!myMemberId && activeFlightIds.includes(myMemberId) : !isCoreNonParticipant;
  const canScore = scoresOpen && onScore && cycle.scheduledDates.includes(selectedDate) &&
    (!currentUser || (myMemberId && inLineup));
  const initial = { ...weeklyPrefill(selectedDate, activeRecord), fromBooking: true, saved: mine[0] };
  const editor = canScore && mine.length <= 1 && myMemberId && eligibleForHoles && live && onSubmitHoles
    ? {
        id: myMemberId, strokes: live.strokes,
        renderDialog: (close: () => void) => <HoleScoreDialog initial={initial} player={myMemberId}
          holes={live} onClose={close} onScoreDraftChange={onScoreDraftChange}
          onSave={draft => onSubmitHoles(initial, draft)}/>,
      } : undefined;
  const scoreBoard = scoresOpen && currentUser && (
    <div className="mt-4">
      <div className="mb-2 flex items-center justify-between text-xs font-semibold text-[#536759]">
        <span>本场成绩</span>
        {!!confirmed.length && <span>已交卡 {count}/{confirmed.length}</span>}
      </div>
      <LiveScores key={JSON.stringify([selectedDate, myMemberId, live?.slot])} {...scoreProps} editor={editor}/>
    </div>
  );
  const scoreAction = canScore && (
    <div className="mt-4">
      {mine.length > 1 ? (
        <p role="status" className="text-sm text-amber-900">找到多张可能属于本场的球卡，请在「战绩趋势」中核对后修改。</p>
      ) : (
        <ScoreLaunchButton
          label={!currentUser ? '登录后快速录入' : mine.length ? '快速录入 · 修改成绩' : '快速录入'}
          onClick={() => currentUser ? onScore(activeRecord, mine[0]) : onOpenAuth('login')}
        />
      )}
    </div>
  );

  if (isFinished || (scoresOpen && isSynced)) {
    return (
      <div className="overflow-hidden rounded-2xl border border-[#C59B42]/45 bg-gradient-to-br from-white via-[#FCFBF7] to-[#F4F8F5] p-4 shadow-sm sm:p-5">
        {/* Scorecard header */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#0E3B2B] px-3 py-1 text-xs font-bold text-[#E5C16C]">
                <Flag className="h-3.5 w-3.5" />
                {isFinished ? (extra ? matchTitle + ' · 本场已完赛' : '周六 18 洞 · 本周已完赛') : matchTitle + ' · ' + roundStatus}
              </span>
              {mine.length === 1 && <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-extrabold text-emerald-800">
                <CheckCircle2 className="h-3.5 w-3.5" />
                已交卡 · {mine[0].score} 杆
              </span>}
            </div>

            <div className="mt-2 flex flex-wrap items-center gap-2">
              <h3 className="text-lg font-bold text-[#0E3B2B]">
                {activeRecord.courseName || 'Bukit Jalil'} · {dateLabel}
              </h3>
              {hasBooking && activeRecord.teeTime && (
                <span className="font-mono-num rounded-lg bg-[#E8F0EC] px-2 py-0.5 text-xs font-extrabold text-[#0E3B2B]">
                  {activeRecord.teeTime}
                  {activeRecord.teeBox ? ` · Tee ${activeRecord.teeBox}` : ''}
                </span>
              )}
              {isAdmin && hasBooking && activeRecord.bookingId && (
                <span className="font-mono-num rounded-lg border border-[#C59B42]/50 bg-[#FAF7EE] px-2 py-0.5 text-[11px] font-bold text-[#7A5913]">
                  订单 #{activeRecord.bookingId}
                </span>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {dateOptions.length > 1 && (
              <div className="flex flex-wrap items-center gap-1 rounded-xl border border-[#14533C]/15 bg-white p-1">
                {dateOptions.map((d) => {
                  const active = d === selectedDate;
                  return (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setSelectedDate?.(d)}
                      className={`cursor-pointer font-mono-num rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                        active
                          ? 'bg-[#0E3B2B] text-[#E5C16C]'
                          : 'text-[#4B6156] hover:bg-[#F3F1E8]'
                      }`}
                    >
                      {formatDateShort(d)}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {scoreAction}
        {scoreBoard}
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-2xl border border-[#C59B42]/45 bg-gradient-to-br from-white via-[#FCFBF7] to-[#F4F8F5] p-4 shadow-sm sm:p-5">
      {/* Top Header + Weekly Motivation Ribbon + Date Switcher & Actions */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="shrink-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#0E3B2B] px-3 py-1 text-xs font-bold text-[#E5C16C]">
              <Flag className="h-3.5 w-3.5" />
              {extra ? matchTitle + ' · ' + getWeekdayLabel(selectedDate) + ' 18 洞' : '周六 18 洞约球 & 阵容确认'}
            </span>

            {isManualOnly && (
              <span className="inline-flex items-center gap-1 rounded-full border border-[#C59B42]/50 bg-[#FAF7EE] px-2.5 py-0.5 text-[11px] font-bold text-[#7A5913]">
                外部订场 · 不自动改单
              </span>
            )}
            {activeRecord.editStatus === 'synced' && (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
                <CheckCircle2 className="h-3.5 w-3.5" />
                名单已确认
              </span>
            )}
            {isScheduledAutoEdit && (
              <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-[11px] font-bold text-amber-900">
                <Clock className="h-3.5 w-3.5 text-amber-600" />
                阵容已预留 · 待订场
              </span>
            )}
            {isEditInFlight && (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-900">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                {activeRecord.editStatus === 'running' ? '正在更新名单...' : '名单同步中...'}
              </span>
            )}
            {activeRecord.editStatus === 'failed' && (
              <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2.5 py-0.5 text-[11px] font-bold text-rose-800">
                <AlertTriangle className="h-3.5 w-3.5" />
                同步未完成 · 可重试
              </span>
            )}
            {activeRecord.editStatus === 'idle' && (
              hasBooking ? (
                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
                  <Clock className="h-3.5 w-3.5 text-emerald-600" />
                  已订场 · 待确认名单
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-[11px] font-bold text-amber-900">
                  <Clock className="h-3.5 w-3.5 text-amber-600" />
                  待订场
                </span>
              )
            )}
          </div>

          <div className="mt-2 flex flex-wrap items-center gap-2">
            <h3 className="text-lg font-bold text-[#0E3B2B]">
              {activeRecord.courseName || 'Bukit Jalil'} · {dateLabel}
            </h3>
            {hasBooking ? (
              <>
                {activeRecord.teeTime && (
                  <span className="font-mono-num rounded-lg bg-[#E8F0EC] px-2 py-0.5 text-xs font-extrabold text-[#0E3B2B]">
                    {activeRecord.teeTime}
                    {activeRecord.teeBox ? ` · Tee ${activeRecord.teeBox}` : ''}
                  </span>
                )}
                {activeRecord.bookingId && (
                  <span className="font-mono-num rounded-lg border border-[#C59B42]/50 bg-[#FAF7EE] px-2 py-0.5 text-[11px] font-bold text-[#7A5913]">
                    订单 #{activeRecord.bookingId}
                  </span>
                )}
              </>
            ) : (
              <span className="rounded-lg border border-dashed border-amber-400 bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-800">
                ⏳ 待订场（尚未出开球时间）
              </span>
            )}
          </div>
        </div>

        {/* Center: Weekly Golf Motivation Headline (fills the top-center open area!) */}
        <div className="min-w-0 flex-1 rounded-xl border border-[#C59B42]/35 bg-[#FAF7EE]/85 px-3.5 py-2 lg:mx-2">
          <div className="flex items-center gap-1.5 text-[10px] font-bold text-[#8E640C]">
            <Sparkles className="h-3 w-3 shrink-0 text-[#C59B42]" />
            <span>每周出征金句 · 第 {weeklyQuote.week} 周</span>
            <span className="rounded bg-[#F2E9CF] px-1.5 py-0.5 text-[9px] text-[#6E4F0E]">
              {weeklyQuote.theme}
            </span>
          </div>
          <p className="mt-0.5 text-xs font-semibold leading-snug text-[#0E3B2B]">
            “{weeklyQuote.headline}”
          </p>
        </div>

        {/* Right Controls */}
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {/* Date Pills */}
          <div className="flex flex-wrap items-center gap-1 rounded-xl border border-[#14533C]/15 bg-white p-1">
            {dateOptions.map((d) => {
              const active = d === selectedDate;
              return (
                <button
                  key={d}
                  type="button"
                  onClick={() => setSelectedDate?.(d)}
                  className={`cursor-pointer font-mono-num rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                    active
                      ? 'bg-[#0E3B2B] text-[#E5C16C]'
                      : 'text-[#4B6156] hover:bg-[#F3F1E8]'
                  }`}
                >
                  {formatDateShort(d)}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={handleCopyRecap}
            className="cursor-pointer inline-flex items-center gap-1 rounded-xl border border-[#14533C]/20 bg-white px-3 py-1.5 text-xs font-bold text-[#0E3B2B] transition hover:bg-[#E8F0EC]"
          >
            {copiedRecap ? <Check className="h-3.5 w-3.5 text-emerald-700" /> : <Copy className="h-3.5 w-3.5" />}
            {copiedRecap ? '已复制接龙' : '复制群接龙'}
          </button>

          {isAdmin && (
            <button
              type="button"
              aria-haspopup="dialog"
              onClick={openMetaEditor}
              className="cursor-pointer inline-flex items-center gap-1 rounded-xl border border-[#0E3B2B]/25 bg-white px-3 py-1.5 text-xs font-bold text-[#0E3B2B] transition hover:bg-[#E8F0EC]"
            >
              <Settings2 className="h-3.5 w-3.5 text-[#C59B42]" />
              订单信息
            </button>
          )}
        </div>
      </div>

      {scoreAction}
      {scoreBoard}

      {/* 4-Step Weekly Workflow Progress Strip */}
      <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {[
          {
            n: 1,
            title: '确认开球时间',
            badge: hasBooking ? '已订场' : '待订场',
            desc: hasBooking
              ? `${activeRecord.teeTime || '已出单'}${activeRecord.teeBox ? ` · Tee ${activeRecord.teeBox}` : ''}`
              : '等待球场确认时间',
            state: (hasBooking ? 'done' : 'waiting') as 'done' | 'waiting' | 'current' | 'idle',
          },
          {
            n: 2,
            title: '确定上场人选',
            badge: isRosterFull || isSynced ? '已选齐' : undefined,
            desc:
              isRosterFull || isSynced
                ? `已选定 ${activeFlightIds.length} 人阵容`
                : hasAnyPartner
                  ? `已选 ${pickedPartners.length}/${maxPickCount} 位球友`
                  : signedInIds.length > 0
                    ? `已报名 ${signedInIds.length} 人`
                    : '待确认同组球友',
            state: (isRosterFull || isSynced ? 'done' : hasAnyPartner || hasBooking ? 'current' : 'idle') as
              | 'done'
              | 'waiting'
              | 'current'
              | 'idle',
          },
          {
            n: 3,
            title: '提交最终名单',
            badge: isEditInFlight ? '同步中' : isScheduledAutoEdit ? '已预留' : undefined,
            desc: isEditInFlight
              ? '名单同步更新中'
              : isScheduledAutoEdit
                ? '已预留，待订场后确认'
                : isSynced
                  ? isManualOnly
                    ? '网站展示名单已保存'
                    : '名单已提交确认'
                  : isManualOnly
                    ? `已选 ${pickedPartners.length}/${maxPickCount} 位 · 仅保存网站`
                    : !hasBooking
                      ? '可提前选定本场阵容'
                      : `已选 ${pickedPartners.length}/3 位 · 待提交`,
            state: (isSynced
              ? 'done'
              : isEditInFlight || isScheduledAutoEdit || (hasBooking && hasAnyPartner)
                ? 'current'
                : 'idle') as 'done' | 'waiting' | 'current' | 'idle',
          },
          {
            n: 4,
            title: '准时开球',
            badge: isSynced && hasBooking ? '已锁定' : undefined,
            desc: isSynced && hasBooking ? '4 人阵容已锁定' : '等待订场与确认',
            state: (isSynced && hasBooking ? 'done' : 'idle') as 'done' | 'waiting' | 'current' | 'idle',
          },
        ].map((step) => {
          const isDone = step.state === 'done';
          const isWaiting = step.state === 'waiting';
          const isCurrent = step.state === 'current';
          return (
            <div
              key={step.n}
              className={`rounded-xl border px-3 py-2 text-xs transition ${
                isDone
                  ? 'border-emerald-200 bg-emerald-50/80 text-emerald-900'
                  : isWaiting
                    ? 'border-amber-300 bg-amber-50/90 text-amber-950'
                    : isCurrent
                      ? 'border-[#C59B42] bg-[#FAF7EE] text-[#0E3B2B]'
                      : 'border-[#14533C]/10 bg-white/80 text-[#64786D]'
              }`}
            >
              <div className="flex items-center justify-between gap-1 font-bold">
                <div className="flex items-center gap-1.5">
                  <span
                    className={`font-mono-num flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[10px] ${
                      isDone
                        ? 'bg-emerald-600 text-white'
                        : isWaiting
                          ? 'bg-amber-500 text-white'
                          : isCurrent
                            ? 'bg-[#0E3B2B] text-[#E5C16C]'
                            : 'bg-[#E5ECE7] text-[#5B6E64]'
                    }`}
                  >
                    {isDone ? '✓' : step.n}
                  </span>
                  <span>{step.title}</span>
                </div>
                {step.badge && (
                  <span
                    className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-bold ${
                      isDone
                        ? 'bg-emerald-100 text-emerald-800'
                        : isWaiting
                          ? 'bg-amber-200/80 text-amber-950'
                          : 'bg-[#E8F0EC] text-[#0E3B2B]'
                    }`}
                  >
                    {step.badge}
                  </span>
                )}
              </div>
              <div className="mt-0.5 truncate text-[11px] opacity-85">{step.desc}</div>
            </div>
          );
        })}
      </div>

      {/* Admin Manual Booking Meta Dialog */}
      {showMetaEditor && isAdmin && (
        <ScoreDialog
          title={`维护 ${formatDateShort(selectedDate)} 的订场信息`}
          busy={savingMeta}
          onDismiss={() => setShowMetaEditor(false)}
        >
          <form onSubmit={handleSaveMeta} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-bold text-[#3C5045]">
                  开球时间 Tee Time
                </label>
                <input
                  value={metaTeeTime}
                  onChange={(e) => setMetaTeeTime(e.target.value)}
                  placeholder="07:33"
                  disabled={savingMeta}
                  className="font-mono-num mt-1 h-10 w-full rounded-xl border border-[#14533C]/20 bg-white px-3 text-sm text-[#0E3B2B] focus:border-[#0E3B2B] focus:ring-2 focus:ring-[#E5C16C]/50 focus:outline-none disabled:opacity-60"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#3C5045]">
                  发球台 Tee Box
                </label>
                <input
                  value={metaTeeBox}
                  onChange={(e) => setMetaTeeBox(e.target.value)}
                  placeholder="1 或 10"
                  disabled={savingMeta}
                  className="font-mono-num mt-1 h-10 w-full rounded-xl border border-[#14533C]/20 bg-white px-3 text-sm text-[#0E3B2B] focus:border-[#0E3B2B] focus:ring-2 focus:ring-[#E5C16C]/50 focus:outline-none disabled:opacity-60"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#3C5045]">球场</label>
                <input
                  list="score-course-list"
                  value={metaCourse}
                  onChange={(e) => setMetaCourse(e.target.value)}
                  disabled={savingMeta}
                  className="mt-1 h-10 w-full rounded-xl border border-[#14533C]/20 bg-white px-3 text-sm text-[#0E3B2B] focus:border-[#0E3B2B] focus:ring-2 focus:ring-[#E5C16C]/50 focus:outline-none disabled:opacity-60"
                />
                <datalist id="score-course-list">
                  <option value="Bukit Jalil"/>
                  {scoreCourses.map(name=><option key={name} value={name}/>)}
                  {courses.courses.filter(c=>!['bukit-jalil','klgcc','the-mines'].includes(c.id))
                    .map(c=><option key={c.id} value={c.nameEn}/>)}
                </datalist>
                {!coursePars(metaCourse) && <p className="mt-1 text-xs text-[#785918]">无已核对的逐洞标准杆，仅支持快速录入。</p>}
              </div>
              <div>
                <label className="block text-xs font-bold text-[#3C5045]">
                  订单号 BookingID{metaManualOnly ? '（可选）' : ''}
                </label>
                <input
                  value={metaBookingId}
                  onChange={(e) => setMetaBookingId(e.target.value)}
                  placeholder={metaManualOnly ? '外部订单可留空' : '例如：12122026-004'}
                  disabled={savingMeta}
                  className="font-mono-num mt-1 h-10 w-full rounded-xl border border-[#14533C]/20 bg-white px-3 text-sm text-[#0E3B2B] focus:border-[#0E3B2B] focus:ring-2 focus:ring-[#E5C16C]/50 focus:outline-none disabled:opacity-60"
                />
              </div>
            </div>

            <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-[#C59B42]/45 bg-[#FAF7EE] px-3.5 py-3 text-xs text-[#0E3B2B]">
              <input
                type="checkbox"
                checked={metaManualOnly}
                disabled={savingMeta}
                onChange={(e) => setMetaManualOnly(e.target.checked)}
                className="mt-0.5 h-4 w-4 shrink-0 accent-[#0E3B2B]"
              />
              <span>
                <strong className="font-bold">使用他人/外部订单（仅更新网站展示，不触发球场自动改单）</strong>
                <span className="mt-1 block text-[11px] leading-relaxed text-[#536759]">
                  开启后可从全部 7 位核心球友中自由选 1~4 人（不强制含 JMH），保存阵容直接绿灯展示，不会调用本机改单脚本。
                </span>
              </span>
            </label>

            {!metaManualOnly &&
              ((Boolean(activeRecord.teeTime) && metaTeeTime.trim() !== activeRecord.teeTime) ||
                (metaCourse.trim() !== '' && metaCourse.trim().toLowerCase() !== 'bukit jalil')) && (
                <p className="rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs leading-relaxed text-amber-900">
                  提示：检测到开球时间或球场变更。如果已取消原订单、改用队友或外部订场，请勾选上方选项以避免触发自动改单。
                </p>
              )}

            <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
              <button
                type="button"
                disabled={savingMeta}
                onClick={() => setShowMetaEditor(false)}
                className="cursor-pointer min-h-10 rounded-xl border border-[#14533C]/20 bg-white px-4 py-2 text-xs font-semibold text-[#4B6156] hover:bg-stone-50 disabled:opacity-50"
              >
                取消
              </button>
              <button
                type="submit"
                disabled={savingMeta}
                className="cursor-pointer min-h-10 rounded-xl bg-[#0E3B2B] px-5 py-2 text-xs font-bold text-[#E5C16C] shadow-sm hover:bg-[#14533C] disabled:opacity-60"
              >
                {savingMeta ? '保存中...' : '保存订单信息'}
              </button>
            </div>
          </form>
        </ScoreDialog>
      )}

      {/* Main 2-Column Body: Left = 7-Member RSVP | Right = 4-Slot Lineup + JMH Auto-Edit Submit */}
      <div className="mt-4 grid gap-4 lg:grid-cols-12">
        {/* Left: RSVP Signup Board + Weekly Squad Banter */}
        <div className="flex flex-col rounded-xl border border-[#14533C]/12 bg-white p-3.5 lg:col-span-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="flex items-center gap-1.5 text-xs font-bold text-[#0E3B2B]">
              <Users className="h-3.5 w-3.5 text-[#C59B42]" />
              7 位球友报名接龙（{signedInIds.length} 人确认出战）
            </h4>
            <button
              type="button"
              disabled={refreshingBooking}
              onClick={() => void handleManualRefresh()}
              className="cursor-pointer inline-flex items-center gap-1 text-[11px] font-semibold text-[#4B6156] hover:text-[#0E3B2B] disabled:opacity-60"
            >
              <RefreshCw className={`h-3 w-3 ${refreshingBooking ? 'animate-spin' : ''}`} />
              {refreshingBooking ? '刷新中...' : '刷新'}
            </button>
          </div>

          {/* Quick Self-RSVP Bar */}
          {myMemberId ? (
            <div className="mt-2.5 rounded-xl border border-[#C59B42]/40 bg-[#FAF7EE] p-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-bold text-[#0E3B2B]">
                  我的报名（<span className="font-mono-num">{myMemberId.toUpperCase()}</span>）：
                </span>
                <div className="flex items-center gap-1.5">
                  {(['in', 'maybe', 'out'] as BookingRsvpStatus[]).map((st) => {
                    const active = myExistingSignup?.status === st;
                    const busy = savingRsvpKey === `${myMemberId}:${st}`;
                    return (
                      <button
                        key={st}
                        type="button"
                        disabled={Boolean(savingRsvpKey)}
                        onClick={() => void handleRsvp(st)}
                        className={`cursor-pointer rounded-lg border px-2.5 py-1 text-[11px] font-bold transition ${
                          active
                            ? RSVP_META[st].activeBtnClass
                            : 'border-[#14533C]/20 bg-white text-[#354B40] hover:border-[#C59B42]'
                        }`}
                      >
                        {busy ? '...' : RSVP_META[st].label}
                      </button>
                    );
                  })}
                </div>
              </div>
              <input
                value={myNote}
                onChange={(e) => setMyNote(e.target.value)}
                maxLength={60}
                placeholder="可选备注（例如：准时出发 / 拼车 / 打完要赶午饭），点上方按钮即保存"
                className="mt-2 w-full rounded-lg border border-[#14533C]/15 bg-white px-2.5 py-1 text-[11px] text-[#18241E]"
              />
            </div>
          ) : (
            <div className="mt-2.5 flex items-center justify-between gap-2 rounded-xl border border-dashed border-[#14533C]/20 bg-[#FAF9F4] px-3 py-2 text-[11px] text-[#5B6E64]">
              <span>登录后可报名 {formatDateShort(selectedDate)} 的球局</span>
              <button
                type="button"
                onClick={() => onOpenAuth('login')}
                className="cursor-pointer shrink-0 rounded-lg bg-[#0E3B2B] px-2.5 py-1 font-bold text-[#E5C16C]"
              >
                去登录
              </button>
            </div>
          )}

          {/* 7-Member Status Grid */}
          <div className="mt-3 grid gap-1.5 sm:grid-cols-2">
            {members.map((m) => {
              const id = m.id as CoreMemberId;
              const signup = activeRecord.signups[id];
              const inFlight = activeFlightIds.includes(id);
              return (
                <div
                  key={id}
                  className={`flex items-center justify-between gap-2 rounded-xl border px-2.5 py-2 text-xs ${
                    inFlight
                      ? 'border-[#C59B42]/70 bg-[#FAF7EE]/80'
                      : 'border-[#14533C]/10 bg-[#FCFBF8]'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono-num font-extrabold text-[#0E3B2B]">
                        {id.toUpperCase()}
                      </span>
                      {id === 'adx' && (
                        <span className="rounded bg-[#C59B42] px-1.5 py-0.5 text-[9px] font-extrabold text-[#0E3B2B]">
                          队长
                        </span>
                      )}
                      {id === 'jmh' && (
                        <span className="rounded bg-[#0E3B2B] px-1 py-0.5 text-[9px] font-bold text-[#E5C16C]">
                          管理
                        </span>
                      )}
                    </div>
                    {signup?.note ? (
                      <div className="mt-0.5 truncate text-[10px] text-[#5B6E64]">{signup.note}</div>
                    ) : (
                      <div className="mt-0.5 text-[10px] text-[#7B8D82]">PB {m.pb}</div>
                    )}
                  </div>

                  <div className="flex shrink-0 items-center gap-1">
                    {isAdmin ? (
                      (['in', 'maybe', 'out'] as BookingRsvpStatus[]).map((st) => {
                        const active = signup?.status === st;
                        return (
                          <button
                            key={st}
                            type="button"
                            title={`帮 ${id.toUpperCase()} 标记为：${RSVP_META[st].short}`}
                            disabled={Boolean(savingRsvpKey)}
                            onClick={() => void handleRsvp(st, id)}
                            className={`cursor-pointer rounded px-1.5 py-0.5 text-[10px] font-bold transition ${
                              active
                                ? RSVP_META[st].activeBtnClass
                                : 'bg-white text-[#7A8D82] ring-1 ring-[#14533C]/15 hover:text-[#0E3B2B]'
                            }`}
                          >
                            {st === 'in' ? '打' : st === 'maybe' ? '待' : '假'}
                          </button>
                        );
                      })
                    ) : signup ? (
                      <span
                        className={`rounded-md border px-2 py-0.5 text-[10px] font-bold ${RSVP_META[signup.status].badgeClass}`}
                      >
                        {RSVP_META[signup.status].short}
                      </span>
                    ) : (
                      <span className="rounded-md bg-stone-100 px-2 py-0.5 text-[10px] text-stone-400">
                        未报
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Bottom-Left Weekly Squad Banter (balances the 7-member grid cleanly!) */}
          <div className="mt-auto pt-3">
            <div className="flex items-start gap-2 rounded-xl border border-orange-200/80 bg-orange-50/75 px-3 py-2.5 text-[11px] leading-relaxed text-orange-950">
              <Flame className="mt-0.5 h-3.5 w-3.5 shrink-0 text-orange-500" />
              <div>
                <span className="font-bold text-orange-800">赛前调侃：</span>
                <span>{weeklyQuote.banter}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Right: 4-Slot Flight Roster + JMH Picker + Weekly Motivation & Banter */}
        <div className="flex flex-col rounded-xl border border-[#14533C]/12 bg-white p-3.5 lg:col-span-6">
          <div className="flex items-center justify-between gap-2">
            <h4 className="flex items-center gap-1.5 text-xs font-bold text-[#0E3B2B]">
              <UserCheck className="h-3.5 w-3.5 text-[#14533C]" />
              {isSynced ? '本场已确认 4 人阵容' : '本组 Flight 1 阵容'}
            </h4>
            <span className="font-mono-num rounded-full bg-[#E8F0EC] px-2 py-0.5 text-[10px] font-bold text-[#0E3B2B]">
              {activeFlightIds.length} / 4 人
            </span>
          </div>

          {/* 4 Visual Flight Slots */}
          <div className="mt-2.5 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {[0, 1, 2, 3].map((slotIdx) => {
              const syncedPlayer = activeRecord.syncedPlayers?.[slotIdx];
              const slotMemberId = activeFlightIds[slotIdx];
              const m = slotMemberId ? memberById.get(slotMemberId) : null;
              const isConfirmedMember =
                syncedPlayer && syncedPlayer.guestType?.toUpperCase() === 'MEMBER';

              return (
                <div
                  key={slotIdx}
                  className={`rounded-xl border p-2.5 text-center transition ${
                    slotMemberId
                      ? isSynced
                        ? 'border-emerald-300 bg-emerald-50/70'
                        : 'border-[#C59B42]/70 bg-[#FAF7EE]'
                      : 'border-dashed border-[#14533C]/20 bg-[#FAF9F4]'
                  }`}
                >
                  <div className="font-mono-num text-[10px] font-bold text-[#7A5913]">
                    #{slotIdx + 1} {!isManualOnly && slotIdx === 0 ? '订场人' : '球友位'}
                  </div>
                  {slotMemberId ? (
                    <>
                      <div className="font-mono-num mt-1 text-sm font-extrabold text-[#0E3B2B]">
                        {slotMemberId.toUpperCase()}
                      </div>
                      <div className="mt-0.5 truncate text-[10px] text-[#5B6E64]">
                        {isConfirmedMember
                          ? syncedPlayer.name
                          : m
                            ? `PB ${m.pb}`
                            : '待同步'}
                      </div>
                    </>
                  ) : syncedPlayer ? (
                    <>
                      <div className="mt-1 text-xs font-bold text-[#64786D]">
                        {syncedPlayer.guestType}
                      </div>
                      <div className="mt-0.5 truncate text-[10px] text-[#83948A]">
                        {syncedPlayer.name}
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="mt-1 text-xs font-semibold text-[#94A39A]">待选人</div>
                      <div className="mt-0.5 text-[10px] text-[#A8B6AE]">空位</div>
                    </>
                  )}
                </div>
              );
            })}
          </div>

          {/* JMH Admin Picker */}
          {isAdmin ? (
            <div className="mt-3 rounded-xl border border-[#0E3B2B]/15 bg-[#F4F8F5] p-3">
              <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#0E3B2B]">
                <ShieldCheck className="h-3.5 w-3.5 text-[#C59B42]" />
                <span>
                  {isManualOnly
                    ? '管理员登记本场上场球友（7 位任选 1~4 位，不强制含 JMH）'
                    : '管理员确认本场上场球友（选 1~3 位）'}
                </span>
              </div>

              <div className="mt-2 grid grid-cols-3 gap-1.5">
                {orderedCandidates.map((id) => {
                  const selected = pickedPartners.includes(id);
                  const rsvp = activeRecord.signups[id]?.status;
                  const disabled = (!selected && pickedPartners.length >= maxPickCount) || submittingEdit;

                  return (
                    <button
                      key={id}
                      type="button"
                      disabled={disabled}
                      onClick={() => togglePartner(id)}
                      className={`cursor-pointer flex items-center justify-between rounded-lg border px-2.5 py-1.5 text-left text-xs font-bold transition disabled:cursor-not-allowed disabled:opacity-45 ${
                        selected
                          ? 'border-[#0E3B2B] bg-[#0E3B2B] text-[#E5C16C] shadow-sm'
                          : rsvp === 'in'
                            ? 'border-emerald-300 bg-white text-[#0E3B2B] hover:border-[#C59B42]'
                            : 'border-[#14533C]/15 bg-white/80 text-[#4B6156] hover:border-[#C59B42]'
                      }`}
                    >
                      <span className="font-mono-num">{id.toUpperCase()}</span>
                      <span className="text-[10px] font-semibold">
                        {selected ? '✓' : rsvp === 'in' ? '🙋' : rsvp === 'maybe' ? '🤔' : ''}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="mt-2.5 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={submittingEdit || pickedPartners.length === 0 || isCurrentLineupSubmitted}
                  onClick={() => void handleSubmitEdit()}
                  className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                    isCurrentLineupSubmitted
                      ? 'cursor-not-allowed border border-stone-300 bg-stone-200 text-stone-500 shadow-none'
                      : 'cursor-pointer bg-[#0E3B2B] text-[#E5C16C] shadow-sm hover:bg-[#14533C] disabled:cursor-not-allowed disabled:opacity-55'
                  }`}
                >
                  {submittingEdit ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : isCurrentLineupSubmitted ? (
                    <CheckCircle2 className="h-3.5 w-3.5" />
                  ) : (
                    <Send className="h-3.5 w-3.5" />
                  )}
                  {submittingEdit
                    ? '保存中...'
                    : isCurrentLineupSubmitted
                      ? isManualOnly
                        ? '已保存网站阵容'
                        : '已经提交'
                      : isManualOnly
                        ? `仅保存网站阵容（${pickedPartners.length} 位 · 不改球场订单）`
                        : canSyncLineup
                          ? `确认并提交这 ${pickedPartners.length} 位球友`
                          : isScheduledAutoEdit
                            ? `更新预留的这 ${pickedPartners.length} 位球友`
                            : `保存这 ${pickedPartners.length} 位球友阵容`}
                </button>

                {(activeRecord.editStatus === 'pending' || activeRecord.editStatus === 'failed') && (
                  <button
                    type="button"
                    title="撤回当前待处理阵容，稍后可重新选择"
                    onClick={() => void handleCancelEdit()}
                    className="cursor-pointer rounded-xl border border-[#14533C]/20 bg-white px-2.5 py-2 text-[11px] font-semibold text-[#5B6E64] hover:bg-stone-50"
                  >
                    撤回
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="mt-3 rounded-xl border border-[#14533C]/12 bg-[#FAF9F4] px-3 py-2.5 text-[11px] text-[#5B6E64]">
              本场阵容由管理员 <strong className="font-mono-num text-[#0E3B2B]">JMH</strong> 统一确认并登记开球名单。
            </div>
          )}

          {/* Live Sync Status Message */}
          {activeRecord.editMessage && (
            <div
              className={`mt-2.5 rounded-xl border px-3 py-2 text-[11px] font-medium ${
                activeRecord.editStatus === 'synced'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                  : activeRecord.editStatus === 'failed'
                    ? 'border-rose-200 bg-rose-50 text-rose-800'
                    : 'border-amber-200 bg-amber-50 text-amber-900'
              }`}
            >
              {extra && isEditInFlight && activeRecord.editStatus === 'pending' && !activeRecord.bookingId
                ? '名单提交处理中，请稍候...'
                : activeRecord.editMessage}
            </div>
          )}

          {/* Bottom-Right Weekly Motivation Card (fills bottom-right space!) */}
          <div className="mt-auto pt-3">
            <div className="rounded-xl border border-[#C59B42]/35 bg-gradient-to-br from-[#FAF7EE] via-[#FCFBF7] to-[#F4F8F5] p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#0E3B2B]">
                  <Sparkles className="h-3.5 w-3.5 text-[#C59B42]" />
                  本场实战激励 · {weeklyQuote.title}
                </span>
                <span className="font-mono-num rounded-full bg-[#E8F0EC] px-2 py-0.5 text-[10px] font-bold text-[#0E3B2B]">
                  W{weeklyQuote.week}
                </span>
              </div>
              <p className="mt-1 text-[11px] leading-relaxed text-[#3C5045]">
                {weeklyQuote.body}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Fan & Non-Participant Cheering Section for this Saturday Match */}
      <div className="px-4 pb-4 sm:px-5 sm:pb-5">
        <EventCheersPanel
          eventKey={`booking:${activeRecord.playDate}`}
          eventLabel={`${formatDateShort(activeRecord.playDate)} ${matchTitle}`}
          members={members}
          participantStatusMap={cheerParticipantStatusMap}
          eventCheers={eventCheers}
          currentUser={currentUser}
          isCoreNonParticipant={isCoreNonParticipant}
          coreNeedRsvpOutHint="如你本场不参加，先在上方点击「🙅 请假」即可解锁为参赛队友点赞助威！"
          onOpenAuth={onOpenAuth}
          onRefreshState={onRefreshState}
          onFlash={onFlash}
          variant="saturday"
        />
      </div>
    </div>
  );
}
