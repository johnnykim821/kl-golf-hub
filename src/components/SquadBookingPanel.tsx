import { useEffect, useMemo, useState } from 'react';
import {
  Calendar,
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
  Terminal,
  UserCheck,
  Users,
  AlertTriangle,
  X,
} from 'lucide-react';
import type {
  AuthUser,
  BookingRsvpStatus,
  CoreMemberId,
  SquadMember,
  StorageMode,
  WeeklyBookingRecord,
} from '../types';
import {
  adminCancelBookingEdit,
  adminSubmitBookingEdit,
  adminUpdateBookingMeta,
  getSharedMembershipPeer,
  saveBookingRsvp,
} from '../services/golfBackend';

interface SquadBookingPanelProps {
  members: (SquadMember & { isClaimed: boolean; roundCount: number })[];
  weeklyBookings: WeeklyBookingRecord[];
  currentUser: AuthUser | null;
  storageMode: StorageMode;
  onOpenAuth: (mode: 'login' | 'register') => void;
  onRefreshState: () => Promise<void>;
  onFlash: (msg: string) => void;
  onPrefillRound: (prefill: { date: string; course: string; note: string }) => void;
}

const PARTNER_CANDIDATE_IDS: CoreMemberId[] = ['adx', 'jhm', 'csl', 'clt', 'lmz', 'lj'];

function getUpcomingSaturdayIso(): string {
  const now = new Date();
  const day = now.getDay(); // 0=Sun .. 6=Sat
  const daysAhead = (6 - day + 7) % 7;
  const target = new Date(now.getFullYear(), now.getMonth(), now.getDate() + daysAhead);
  const y = target.getFullYear();
  const m = String(target.getMonth() + 1).padStart(2, '0');
  const d = String(target.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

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

export function SquadBookingPanel({
  members,
  weeklyBookings,
  currentUser,
  storageMode,
  onOpenAuth,
  onRefreshState,
  onFlash,
  onPrefillRound,
}: SquadBookingPanelProps) {
  const myMemberId = currentUser?.squadMemberId ?? null;
  const isAdmin = myMemberId === 'jmh';

  const defaultSat = useMemo(() => getUpcomingSaturdayIso(), []);

  // Build selectable date tabs: upcoming Saturday + any synced upcoming/recent bookings
  const dateOptions = useMemo(() => {
    const todayIso = new Date().toISOString().slice(0, 10);
    const set = new Set<string>([defaultSat]);
    for (const b of weeklyBookings) {
      if (b.playDate >= todayIso || b.editStatus === 'pending' || b.editStatus === 'running') {
        set.add(b.playDate);
      }
    }
    // Also show latest 1 past booking if no extra upcoming bookings exist
    if (set.size === 1 && weeklyBookings.length > 0) {
      set.add(weeklyBookings[0].playDate);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [defaultSat, weeklyBookings]);

  const [selectedDate, setSelectedDate] = useState<string>(defaultSat);

  // If there is an active synced/pending booking and defaultSat has no bookingId yet, keep defaultSat selectable
  useEffect(() => {
    if (!dateOptions.includes(selectedDate)) {
      setSelectedDate(defaultSat);
    }
  }, [dateOptions, selectedDate, defaultSat]);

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

  // Auto-poll Supabase while edit task is pending or running so user watches live completion
  useEffect(() => {
    if (storageMode !== 'supabase') return;
    if (activeRecord.editStatus !== 'pending' && activeRecord.editStatus !== 'running') return;
    const timer = window.setInterval(() => {
      void onRefreshState();
    }, 5000);
    return () => window.clearInterval(timer);
  }, [activeRecord.editStatus, storageMode, onRefreshState]);

  const memberById = useMemo(() => {
    const map = new Map<string, (typeof members)[number]>();
    members.forEach((m) => map.set(m.id, m));
    return map;
  }, [members]);

  // Local RSVP note state
  const myExistingSignup = myMemberId ? activeRecord.signups[myMemberId] : undefined;
  const [myNote, setMyNote] = useState(myExistingSignup?.note ?? '');
  const [savingRsvpKey, setSavingRsvpKey] = useState<string | null>(null);

  useEffect(() => {
    setMyNote(myExistingSignup?.note ?? '');
  }, [selectedDate, myExistingSignup?.note]);

  // Admin selection state for the 3 playing partners
  const [pickedPartners, setPickedPartners] = useState<CoreMemberId[]>([]);
  const [requireBuggy, setRequireBuggy] = useState(false);
  const [submittingEdit, setSubmittingEdit] = useState(false);

  useEffect(() => {
    if (activeRecord.selectedPartners && activeRecord.selectedPartners.length > 0) {
      setPickedPartners(activeRecord.selectedPartners);
    } else {
      // Pre-suggest up to 3 signed-up ('in') non-conflict partners when idle
      const suggested: CoreMemberId[] = [];
      for (const id of PARTNER_CANDIDATE_IDS) {
        if (activeRecord.signups[id]?.status !== 'in') continue;
        const peer = getSharedMembershipPeer(id);
        if (peer && suggested.includes(peer)) continue;
        suggested.push(id);
        if (suggested.length === 3) break;
      }
      setPickedPartners(suggested);
    }
    setRequireBuggy(Boolean(activeRecord.requireBuggy));
  }, [selectedDate, activeRecord.selectedPartners, activeRecord.requireBuggy, activeRecord.signups]);

  // Admin manual booking metadata editor
  const [showMetaEditor, setShowMetaEditor] = useState(false);
  const [metaBookingId, setMetaBookingId] = useState('');
  const [metaTeeTime, setMetaTeeTime] = useState('');
  const [metaTeeBox, setMetaTeeBox] = useState('');
  const [metaCourse, setMetaCourse] = useState('Bukit Jalil');
  const [savingMeta, setSavingMeta] = useState(false);

  const [copiedRecap, setCopiedRecap] = useState(false);
  const [copiedCli, setCopiedCli] = useState(false);
  const [showCliFallback, setShowCliFallback] = useState(false);

  const openMetaEditor = () => {
    setMetaBookingId(activeRecord.bookingId || '');
    setMetaTeeTime(activeRecord.teeTime || '07:33');
    setMetaTeeBox(activeRecord.teeBox || '1');
    setMetaCourse(activeRecord.courseName || 'Bukit Jalil');
    setShowMetaEditor((prev) => !prev);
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
        targetId ? activeRecord.signups[targetId]?.note ?? '' : myNote,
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
      const peer = getSharedMembershipPeer(id);
      if (peer && prev.includes(peer)) {
        onFlash(`⚠️ ${id.toUpperCase()} 与 ${peer.toUpperCase()} 共用同一球场会员号，不能同时勾选`);
        return prev;
      }
      if (prev.length >= 3) {
        onFlash('⚠️ 每张订单除主订人 JMH 外最多勾选 3 位同组球友');
        return prev;
      }
      return [...prev, id];
    });
  };

  const handleSubmitEdit = async () => {
    if (!isAdmin) return;
    if (pickedPartners.length === 0) {
      onFlash('请至少勾选 1 位同组球友');
      return;
    }
    setSubmittingEdit(true);
    try {
      await adminSubmitBookingEdit({
        playDate: selectedDate,
        selectedPartners: pickedPartners,
        bookingId: activeRecord.bookingId || undefined,
        requireBuggy,
      });
      await onRefreshState();
      onFlash(
        `⚡ 已提交改单任务：JMH + ${pickedPartners.map((p) => p.toUpperCase()).join(' / ')}，本机脚本将自动更新球场订单！`,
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
      onFlash('已取消排队中的改单任务');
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
        requireBuggy,
      });
      await onRefreshState();
      setShowMetaEditor(false);
      onFlash(`✅ 已更新 ${formatDateShort(selectedDate)} 的订单基础信息`);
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
    return [...PARTNER_CANDIDATE_IDS].sort((a, b) => rank(a) - rank(b));
  }, [activeRecord.signups]);

  // Determine the 4-slot flight lineup to display
  const activeFlightIds: CoreMemberId[] = useMemo(() => {
    const partners =
      activeRecord.editStatus === 'synced' && activeRecord.selectedPartners.length > 0
        ? activeRecord.selectedPartners
        : pickedPartners;
    return ['jmh', ...partners];
  }, [activeRecord.editStatus, activeRecord.selectedPartners, pickedPartners]);

  // Stepper progress (1..4)
  const hasBooking = Boolean(activeRecord.bookingId || activeRecord.teeTime);
  const hasRoster = activeFlightIds.length >= 2;
  const isSynced = activeRecord.editStatus === 'synced';
  const stepIndex = isSynced ? 4 : hasRoster ? 3 : hasBooking ? 2 : 1;

  const cliCommand = useMemo(() => {
    const memberArg = pickedPartners.length > 0 ? pickedPartners.join(',') : 'jhm,adx,clt';
    const parts = [
      '/opt/homebrew/bin/python3 scripts/golf_edit_booking.py',
      activeRecord.bookingId ? `--booking-id ${activeRecord.bookingId}` : `--date ${selectedDate}`,
      `--members ${memberArg}`,
      requireBuggy ? '--buggy' : '',
    ].filter(Boolean);
    return parts.join(' ');
  }, [pickedPartners, activeRecord.bookingId, selectedDate, requireBuggy]);

  const handleCopyRecap = async () => {
    const lineupStr = activeFlightIds.map((id, i) => `${i + 1}. ${id.toUpperCase()}`).join('\n');
    const lines = [
      `⛳ ${activeRecord.courseName || 'Bukit Jalil'} 18洞约战`,
      `📅 日期：${selectedDate} (${getWeekdayLabel(selectedDate)})`,
      activeRecord.teeTime
        ? `⏰ 开球：${activeRecord.teeTime}${activeRecord.teeBox ? ` · Tee ${activeRecord.teeBox}` : ''}`
        : '⏰ 开球：待确认',
      activeRecord.bookingId ? `🎫 订单号：${activeRecord.bookingId}` : '',
      `👥 阵容 (${activeFlightIds.length}/4)：`,
      lineupStr,
      isSynced ? '✅ 球场 App 会员名单已提交确认' : '📝 阵容确认中',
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

  const handleCopyCli = async () => {
    try {
      await navigator.clipboard.writeText(cliCommand);
      setCopiedCli(true);
      setTimeout(() => setCopiedCli(false), 2000);
    } catch {
      // ignore
    }
  };

  const handleJumpScorecard = () => {
    const teammates = activeFlightIds.map((id) => id.toUpperCase()).join('/');
    const slotNote = [
      activeRecord.teeTime ? `${activeRecord.teeTime}` : '',
      activeRecord.teeBox ? `Tee ${activeRecord.teeBox}` : '',
      `同组: ${teammates}`,
    ]
      .filter(Boolean)
      .join(' · ');
    onPrefillRound({
      date: selectedDate,
      course: activeRecord.courseName || 'Bukit Jalil',
      note: slotNote,
    });
  };

  return (
    <div className="overflow-hidden rounded-2xl border border-[#C59B42]/45 bg-gradient-to-br from-white via-[#FCFBF7] to-[#F4F8F5] p-4 shadow-sm sm:p-5">
      {/* Top Header + Date Switcher + Actions */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#0E3B2B] px-3 py-1 text-xs font-bold text-[#E5C16C]">
              <Flag className="h-3.5 w-3.5" />
              18 洞下场报名 & 订单同步
            </span>

            {activeRecord.editStatus === 'synced' && (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
                <CheckCircle2 className="h-3.5 w-3.5" />
                球场会员名单已同步
              </span>
            )}
            {(activeRecord.editStatus === 'pending' || activeRecord.editStatus === 'running') && (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-900">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                {activeRecord.editStatus === 'running' ? '本机脚本改单中...' : '排队等本机自动改单'}
              </span>
            )}
            {activeRecord.editStatus === 'failed' && (
              <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2.5 py-0.5 text-[11px] font-bold text-rose-800">
                <AlertTriangle className="h-3.5 w-3.5" />
                改单失败 · 可重试
              </span>
            )}
            {activeRecord.editStatus === 'idle' && (
              <span className="inline-flex items-center gap-1 rounded-full border border-[#14533C]/20 bg-white px-2.5 py-0.5 text-[11px] font-semibold text-[#3C5045]">
                <Clock className="h-3.5 w-3.5 text-[#C59B42]" />
                {hasBooking ? '已占坑 · 待提交会员号' : '报名收集中'}
              </span>
            )}
          </div>

          <div className="mt-2 flex flex-wrap items-center gap-2">
            <h3 className="text-lg font-bold text-[#0E3B2B]">
              {activeRecord.courseName || 'Bukit Jalil'} · {formatDateShort(selectedDate)}
            </h3>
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
          </div>
        </div>

        {/* Right Controls */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Date Pills */}
          <div className="flex items-center gap-1 rounded-xl border border-[#14533C]/15 bg-white p-1">
            {dateOptions.map((d) => {
              const active = d === selectedDate;
              return (
                <button
                  key={d}
                  type="button"
                  onClick={() => setSelectedDate(d)}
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

          {myMemberId && (
            <button
              type="button"
              onClick={handleJumpScorecard}
              className="cursor-pointer inline-flex items-center gap-1 rounded-xl border border-[#C59B42]/60 bg-[#FAF7EE] px-3 py-1.5 text-xs font-bold text-[#6E4F0E] transition hover:bg-[#F2E9CF]"
            >
              <Calendar className="h-3.5 w-3.5" />
              完赛录成绩
            </button>
          )}

          {isAdmin && (
            <button
              type="button"
              onClick={openMetaEditor}
              className="cursor-pointer inline-flex items-center gap-1 rounded-xl border border-[#0E3B2B]/25 bg-white px-3 py-1.5 text-xs font-bold text-[#0E3B2B] transition hover:bg-[#E8F0EC]"
            >
              <Settings2 className="h-3.5 w-3.5 text-[#C59B42]" />
              订单信息
            </button>
          )}
        </div>
      </div>

      {/* 4-Step Weekly Workflow Progress Strip */}
      <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {[
          { n: 1, title: '周三零点抢坑', desc: hasBooking ? `${activeRecord.teeTime || '已登记'} 订单` : '读抢坑日志自动上墙' },
          { n: 2, title: '确定上场人选', desc: signedInIds.length > 0 ? `已报名 ${signedInIds.length} 人 · 队长可直接勾选` : '队长可直接勾选 1~3 人' },
          {
            n: 3,
            title: '提交自动改单',
            desc:
              activeRecord.editStatus === 'pending' || activeRecord.editStatus === 'running'
                ? '本机脚本执行中'
                : isSynced
                  ? '已删 2 Guest 写会员号'
                  : `已勾选 ${pickedPartners.length}/3 位`,
          },
          { n: 4, title: '正式开球', desc: isSynced ? '4 人会员已锁定' : '等待提交确认' },
        ].map((step) => {
          const done = step.n < stepIndex || (step.n === 4 && isSynced);
          const current = step.n === stepIndex && !done;
          return (
            <div
              key={step.n}
              className={`rounded-xl border px-3 py-2 text-xs transition ${
                done
                  ? 'border-emerald-200 bg-emerald-50/80 text-emerald-900'
                  : current
                    ? 'border-[#C59B42] bg-[#FAF7EE] text-[#0E3B2B]'
                    : 'border-[#14533C]/10 bg-white/80 text-[#64786D]'
              }`}
            >
              <div className="flex items-center gap-1.5 font-bold">
                <span
                  className={`font-mono-num flex h-4 w-4 items-center justify-center rounded-full text-[10px] ${
                    done
                      ? 'bg-emerald-600 text-white'
                      : current
                        ? 'bg-[#0E3B2B] text-[#E5C16C]'
                        : 'bg-[#E5ECE7] text-[#5B6E64]'
                  }`}
                >
                  {done ? '✓' : step.n}
                </span>
                <span>{step.title}</span>
              </div>
              <div className="mt-0.5 truncate text-[11px] opacity-85">{step.desc}</div>
            </div>
          );
        })}
      </div>

      {/* Admin Manual Booking Meta Form */}
      {showMetaEditor && isAdmin && (
        <form
          onSubmit={handleSaveMeta}
          className="mt-4 rounded-xl border border-[#0E3B2B]/20 bg-white p-3.5 shadow-sm"
        >
          <div className="mb-2.5 flex items-center justify-between">
            <span className="text-xs font-bold text-[#0E3B2B]">
              维护 {formatDateShort(selectedDate)} 的球场订单信息（周三抢坑后本机也会自动读取日志同步）
            </span>
            <button
              type="button"
              onClick={() => setShowMetaEditor(false)}
              className="cursor-pointer text-[#5B6E64] hover:text-[#0E3B2B]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="grid gap-2.5 sm:grid-cols-4">
            <div>
              <label className="block text-[11px] font-bold text-[#3C5045]">订单号 BookingID</label>
              <input
                value={metaBookingId}
                onChange={(e) => setMetaBookingId(e.target.value)}
                placeholder="例如：12122026-004"
                className="font-mono-num mt-1 w-full rounded-lg border border-[#14533C]/20 px-2.5 py-1.5 text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-[#3C5045]">开球时间 Tee Time</label>
              <input
                value={metaTeeTime}
                onChange={(e) => setMetaTeeTime(e.target.value)}
                placeholder="07:33"
                className="font-mono-num mt-1 w-full rounded-lg border border-[#14533C]/20 px-2.5 py-1.5 text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-[#3C5045]">发球台 Tee Box</label>
              <input
                value={metaTeeBox}
                onChange={(e) => setMetaTeeBox(e.target.value)}
                placeholder="1 或 10"
                className="font-mono-num mt-1 w-full rounded-lg border border-[#14533C]/20 px-2.5 py-1.5 text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-[#3C5045]">球场</label>
              <input
                value={metaCourse}
                onChange={(e) => setMetaCourse(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#14533C]/20 px-2.5 py-1.5 text-xs"
              />
            </div>
          </div>
          <div className="mt-3 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowMetaEditor(false)}
              className="cursor-pointer rounded-lg border border-[#14533C]/20 px-3 py-1.5 text-xs font-semibold text-[#4B6156]"
            >
              取消
            </button>
            <button
              type="submit"
              disabled={savingMeta}
              className="cursor-pointer rounded-lg bg-[#0E3B2B] px-3.5 py-1.5 text-xs font-bold text-[#E5C16C] hover:bg-[#14533C] disabled:opacity-60"
            >
              {savingMeta ? '保存中...' : '保存订单信息'}
            </button>
          </div>
        </form>
      )}

      {/* Main 2-Column Body: Left = 7-Member RSVP | Right = 4-Slot Lineup + JMH Auto-Edit Submit */}
      <div className="mt-4 grid gap-4 lg:grid-cols-12">
        {/* Left: RSVP Signup Board */}
        <div className="rounded-xl border border-[#14533C]/12 bg-white p-3.5 lg:col-span-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="flex items-center gap-1.5 text-xs font-bold text-[#0E3B2B]">
              <Users className="h-3.5 w-3.5 text-[#C59B42]" />
              7 位球友报名接龙（{signedInIds.length} 人确认出战）
            </h4>
            <button
              type="button"
              onClick={() => void onRefreshState()}
              className="cursor-pointer inline-flex items-center gap-1 text-[11px] font-semibold text-[#4B6156] hover:text-[#0E3B2B]"
            >
              <RefreshCw className="h-3 w-3" />
              刷新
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
              <span>登录后一键报名本周六下场，方便队长选人提交球场</span>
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
              const peer = getSharedMembershipPeer(id);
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
                      {id === 'jmh' && (
                        <span className="rounded bg-[#0E3B2B] px-1 py-0.5 text-[9px] font-bold text-[#E5C16C]">
                          主订
                        </span>
                      )}
                      {peer && (
                        <span className="rounded bg-[#F3F1E8] px-1 py-0.5 text-[9px] font-semibold text-[#64786D]">
                          与{peer.toUpperCase()}共号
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
        </div>

        {/* Right: 4-Slot Flight Roster + JMH Automated Club Edit Trigger */}
        <div className="rounded-xl border border-[#14533C]/12 bg-white p-3.5 lg:col-span-6">
          <div className="flex items-center justify-between gap-2">
            <h4 className="flex items-center gap-1.5 text-xs font-bold text-[#0E3B2B]">
              <UserCheck className="h-3.5 w-3.5 text-[#14533C]" />
              {isSynced ? '球场已锁定 4 人会员阵容' : '本组 Flight 1 阵容（1 主订 + 3 会员）'}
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
                    #{slotIdx + 1} {slotIdx === 0 ? '主订人' : '球友位'}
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
                      <div className="mt-0.5 text-[10px] text-[#A8B6AE]">Guest 占位</div>
                    </>
                  )}
                </div>
              );
            })}
          </div>

          {/* JMH Admin Picker + Auto-Submit to Golf Club Script */}
          {isAdmin ? (
            <div className="mt-3 rounded-xl border border-[#0E3B2B]/15 bg-[#F4F8F5] p-3">
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#0E3B2B]">
                  <ShieldCheck className="h-3.5 w-3.5 text-[#C59B42]" />
                  <span>队长直接勾选本周上场球友（1~3 位）· 提交即触发自动改单</span>
                </div>
                <label className="cursor-pointer inline-flex items-center gap-1 text-[11px] font-semibold text-[#3C5045]">
                  <input
                    type="checkbox"
                    checked={requireBuggy}
                    onChange={(e) => setRequireBuggy(e.target.checked)}
                    className="h-3.5 w-3.5 accent-[#0E3B2B]"
                  />
                  需球车
                </label>
              </div>
              <p className="mt-1 text-[10px] text-[#5B6E64]">
                球友不上网站点报名也没关系：直接勾选 1~3 人点击提交，本机 25 秒内自动删 2 Guest 并写入会员号（共号球友自动互斥）。
              </p>

              <div className="mt-2 grid grid-cols-3 gap-1.5">
                {orderedCandidates.map((id) => {
                  const selected = pickedPartners.includes(id);
                  const peer = getSharedMembershipPeer(id);
                  const conflictWithPeer = Boolean(peer && pickedPartners.includes(peer));
                  const rsvp = activeRecord.signups[id]?.status;
                  const disabled =
                    conflictWithPeer ||
                    (!selected && pickedPartners.length >= 3) ||
                    submittingEdit;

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
                        {selected
                          ? '✓'
                          : conflictWithPeer
                            ? '共号'
                            : rsvp === 'in'
                              ? '🙋'
                              : rsvp === 'maybe'
                                ? '🤔'
                                : ''}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="mt-2.5 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={submittingEdit || pickedPartners.length === 0}
                  onClick={() => void handleSubmitEdit()}
                  className="cursor-pointer inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#0E3B2B] px-3.5 py-2 text-xs font-bold text-[#E5C16C] shadow-sm transition hover:bg-[#14533C] disabled:cursor-not-allowed disabled:opacity-55"
                >
                  {submittingEdit ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Send className="h-3.5 w-3.5" />
                  )}
                  {submittingEdit
                    ? '提交中...'
                    : `提交这 ${pickedPartners.length} 位球友到球场订单`}
                </button>

                {(activeRecord.editStatus === 'pending' || activeRecord.editStatus === 'failed') && (
                  <button
                    type="button"
                    onClick={() => void handleCancelEdit()}
                    className="cursor-pointer rounded-xl border border-[#14533C]/20 bg-white px-2.5 py-2 text-[11px] font-semibold text-[#5B6E64] hover:bg-stone-50"
                  >
                    取消排队
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setShowCliFallback((v) => !v)}
                  title="查看/复制本机命令"
                  className="cursor-pointer inline-flex items-center gap-1 rounded-xl border border-[#14533C]/20 bg-white px-2.5 py-2 text-[11px] font-semibold text-[#3C5045] hover:bg-[#E8F0EC]"
                >
                  <Terminal className="h-3.5 w-3.5" />
                  命令
                </button>
              </div>

              {showCliFallback && (
                <div className="mt-2 flex items-center justify-between gap-2 rounded-lg bg-[#0E3B2B]/5 px-2.5 py-1.5">
                  <code className="overflow-x-auto text-[10px] text-[#0E3B2B]">{cliCommand}</code>
                  <button
                    type="button"
                    onClick={handleCopyCli}
                    className="cursor-pointer shrink-0 rounded border border-[#14533C]/20 bg-white px-2 py-0.5 text-[10px] font-bold text-[#0E3B2B]"
                  >
                    {copiedCli ? '已复制' : '复制'}
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="mt-3 rounded-xl border border-[#14533C]/12 bg-[#FAF9F4] px-3 py-2.5 text-[11px] text-[#5B6E64]">
              阵容由队长 <strong className="font-mono-num text-[#0E3B2B]">JMH</strong> 确认后一键同步到 Bukit Jalil 球场系统（不对外展示个人会员号）。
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
              {activeRecord.editMessage}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
