import { useEffect, useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Flame,
  Heart,
  Loader2,
  LogIn,
  Megaphone,
  MessageCircleHeart,
  Send,
  Sparkles,
  ThumbsUp,
  UserPlus,
  X,
} from 'lucide-react';
import type {
  AuthUser,
  CoreMemberId,
  EventCheerEntry,
  SquadMember,
} from '../types';
import { toggleEventCheer } from '../services/golfBackend';

export type CheerParticipantStatus = 'playing' | 'in' | 'maybe' | 'out' | 'none';

interface EventCheersPanelProps {
  eventKey: string;
  eventLabel: string;
  members: (SquadMember & { isClaimed?: boolean; roundCount?: number })[];
  participantStatusMap: Partial<Record<CoreMemberId, CheerParticipantStatus>>;
  eventCheers: EventCheerEntry[];
  currentUser: AuthUser | null;
  onOpenAuth: (mode: 'login' | 'register') => void;
  onRefreshState: () => Promise<void>;
  onFlash: (msg: string) => void;
  /** Visual accent variant: Saturday match vs Year-End Masters */
  variant?: 'saturday' | 'masters';
}

const PRESET_SLOGANS_SATURDAY = [
  '加油破90！',
  '稳抓小鸟！',
  '开球笔直零OB！',
  '推杆必进！',
  '铁杆指哪打哪！',
  '周六状态拉满！',
] as const;

const PRESET_SLOGANS_MASTERS = [
  '绿夹克归你！',
  '决赛稳抓小鸟！',
  '净杆黑马冲冠！',
  '18洞零OB封神！',
  '推杆神准夺冠！',
  '看好你拿第一！',
] as const;

const STATUS_BADGE: Record<
  CheerParticipantStatus,
  { text: string; className: string } | null
> = {
  playing: {
    text: '已锁阵容',
    className: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  },
  in: {
    text: '参赛中',
    className: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  maybe: {
    text: '待定',
    className: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  out: {
    text: '暂未参赛',
    className: 'bg-stone-100 text-stone-500 border-stone-200',
  },
  none: null,
};

function formatCheerTime(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '';
  const diffSec = Math.max(0, Math.floor((Date.now() - dt.getTime()) / 1000));
  if (diffSec < 60) return '刚刚';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)} 分钟前`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)} 小时前`;
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  const hh = String(dt.getHours()).padStart(2, '0');
  const mm = String(dt.getMinutes()).padStart(2, '0');
  return `${m}/${d} ${hh}:${mm}`;
}

export function EventCheersPanel({
  eventKey,
  eventLabel,
  members,
  participantStatusMap,
  eventCheers,
  currentUser,
  onOpenAuth,
  onRefreshState,
  onFlash,
  variant = 'saturday',
}: EventCheersPanelProps) {
  // Strictly ONLY registered logged-in users who are NOT one of the 7 core squad members can cheer
  const isCoreSquadMember = Boolean(currentUser?.squadMemberId);
  const canCheer = Boolean(currentUser && !currentUser.squadMemberId);

  const [localCheers, setLocalCheers] = useState<EventCheerEntry[]>(eventCheers);
  const [busyMemberId, setBusyMemberId] = useState<CoreMemberId | null>(null);
  const [sloganTargetId, setSloganTargetId] = useState<CoreMemberId | null>(null);
  const [sloganDraft, setSloganDraft] = useState('');
  const [showAllMembers, setShowAllMembers] = useState(false);
  const [showFeed, setShowFeed] = useState(true);

  useEffect(() => {
    setLocalCheers(eventCheers);
  }, [eventCheers]);

  // Filter cheers belonging to this exact event
  const cheersForEvent = useMemo(
    () =>
      localCheers
        .filter((c) => c.eventKey === eventKey)
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
    [localCheers, eventKey],
  );

  // Aggregate by target member
  const cheersByMember = useMemo(() => {
    const map = new Map<CoreMemberId, EventCheerEntry[]>();
    for (const c of cheersForEvent) {
      const arr = map.get(c.targetMemberId) ?? [];
      arr.push(c);
      map.set(c.targetMemberId, arr);
    }
    return map;
  }, [cheersForEvent]);

  const uniqueSupporterCount = useMemo(() => {
    return new Set(cheersForEvent.map((c) => c.userId)).size;
  }, [cheersForEvent]);

  // Find popularity leader(s) for this event
  const topCheerCount = useMemo(() => {
    let max = 0;
    cheersByMember.forEach((arr) => {
      if (arr.length > max) max = arr.length;
    });
    return max;
  }, [cheersByMember]);

  const popularityLeaders = useMemo(() => {
    if (topCheerCount <= 0) return [] as CoreMemberId[];
    const ids: CoreMemberId[] = [];
    cheersByMember.forEach((arr, id) => {
      if (arr.length === topCheerCount) ids.push(id);
    });
    return ids;
  }, [cheersByMember, topCheerCount]);

  // Determine confirmed participants vs remaining squad members
  const { activeMembers, otherMembers } = useMemo(() => {
    const active: typeof members = [];
    const other: typeof members = [];
    const priorityOrder: Record<CheerParticipantStatus, number> = {
      playing: 0,
      in: 1,
      maybe: 2,
      none: 3,
      out: 4,
    };

    for (const m of members) {
      const id = m.id as CoreMemberId;
      const st = participantStatusMap[id] ?? 'none';
      if (st === 'playing' || st === 'in') {
        active.push(m);
      } else {
        other.push(m);
      }
    }

    const sortByStatusAndCheers = (a: (typeof members)[number], b: (typeof members)[number]) => {
      const aId = a.id as CoreMemberId;
      const bId = b.id as CoreMemberId;
      const stDiff =
        priorityOrder[participantStatusMap[aId] ?? 'none'] -
        priorityOrder[participantStatusMap[bId] ?? 'none'];
      if (stDiff !== 0) return stDiff;
      const cheerDiff =
        (cheersByMember.get(bId)?.length ?? 0) - (cheersByMember.get(aId)?.length ?? 0);
      if (cheerDiff !== 0) return cheerDiff;
      return a.pb - b.pb;
    };

    active.sort(sortByStatusAndCheers);
    other.sort(sortByStatusAndCheers);
    return { activeMembers: active, otherMembers: other };
  }, [members, participantStatusMap, cheersByMember]);

  // If nobody has confirmed yet, display all 7 members directly so fans can cheer right away
  const hasConfirmedParticipants = activeMembers.length > 0;
  const displayedMembers =
    !hasConfirmedParticipants || showAllMembers ? [...activeMembers, ...otherMembers] : activeMembers;

  const presetSlogans =
    variant === 'masters' ? PRESET_SLOGANS_MASTERS : PRESET_SLOGANS_SATURDAY;

  const handleToggleLike = async (targetMemberId: CoreMemberId) => {
    if (!currentUser) {
      onOpenAuth('register');
      return;
    }
    if (isCoreSquadMember) {
      onFlash('⛳ 点赞助威专供非 7 位核心球友的注册账号使用，核心球友请安心备战！');
      return;
    }

    setBusyMemberId(targetMemberId);
    try {
      const res = await toggleEventCheer({
        currentUser,
        eventKey,
        targetMemberId,
      });
      setLocalCheers(res.eventCheers);
      const code = targetMemberId.toUpperCase();
      if (res.action === 'added') {
        onFlash(
          res.scope === 'local'
            ? `❤️ 已为 ${code} 点赞助威！（本地生效，云端同步请先在 Supabase 执行 upgrade_cheers.sql）`
            : `❤️ 已为 ${code} 点赞助威！可点击「喊口号」留下专属加油话语`,
        );
        // Open slogan composer conveniently for the player just cheered
        setSloganTargetId(targetMemberId);
        setSloganDraft('');
      } else {
        onFlash(`已取消对 ${code} 的助威`);
        if (sloganTargetId === targetMemberId) {
          setSloganTargetId(null);
          setSloganDraft('');
        }
      }
      if (res.scope === 'cloud') {
        void onRefreshState();
      }
    } catch (err) {
      onFlash(`⚠️ ${err instanceof Error ? err.message : '助威操作失败，请稍后重试'}`);
    } finally {
      setBusyMemberId(null);
    }
  };

  const handleOpenSlogan = (targetMemberId: CoreMemberId) => {
    if (!canCheer) return;
    if (sloganTargetId === targetMemberId) {
      setSloganTargetId(null);
      return;
    }
    const existing = cheersForEvent.find(
      (c) => c.targetMemberId === targetMemberId && c.userId === currentUser?.id,
    );
    setSloganTargetId(targetMemberId);
    setSloganDraft(existing?.message ?? '');
  };

  const handleSubmitSlogan = async (targetMemberId: CoreMemberId, messageText: string) => {
    if (!canCheer || !currentUser) return;
    const clean = messageText.trim().slice(0, 40);
    setBusyMemberId(targetMemberId);
    try {
      const res = await toggleEventCheer({
        currentUser,
        eventKey,
        targetMemberId,
        message: clean,
      });
      setLocalCheers(res.eventCheers);
      setSloganTargetId(null);
      setSloganDraft('');
      const code = targetMemberId.toUpperCase();
      onFlash(
        clean
          ? `📣 已为 ${code} 送上加油口号：「${clean}」`
          : `✅ 已更新对 ${code} 的点赞助威`,
      );
      if (res.scope === 'cloud') {
        void onRefreshState();
      }
    } catch (err) {
      onFlash(`⚠️ ${err instanceof Error ? err.message : '发送口号失败，请稍后重试'}`);
    } finally {
      setBusyMemberId(null);
    }
  };

  const isMasters = variant === 'masters';

  return (
    <div
      className={`mt-4 min-w-0 overflow-hidden rounded-2xl border p-3.5 sm:p-4 ${
        isMasters
          ? 'border-[#C59B42]/45 bg-gradient-to-br from-[#FCF9F0] via-[#FFFDF8] to-[#F5F9F6]'
          : 'border-[#14533C]/15 bg-gradient-to-br from-[#FAF9F4] via-white to-[#F4F8F5]'
      }`}
    >
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                isMasters
                  ? 'bg-[#0E3B2B] text-[#E5C16C]'
                  : 'bg-rose-50 text-rose-700 border border-rose-200'
              }`}
            >
              <Megaphone className="h-3 w-3" />
              场外球友应援席
            </span>
            <h4 className="text-xs font-extrabold text-[#0E3B2B] sm:text-sm">
              为「{eventLabel}」参赛球友点赞助威
            </h4>
          </div>
          <p className="mt-0.5 text-[11px] text-[#5B6E64]">
            专供非 7 位核心球友的注册账号点赞打 Call · 全员实时可见应援人气与加油口号
          </p>
        </div>

        {/* Summary Counters */}
        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
          <span className="font-mono-num inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50/90 px-2.5 py-0.5 font-bold text-rose-700">
            <Heart className="h-3 w-3 fill-rose-500 text-rose-500" />
            {cheersForEvent.length} 助威
          </span>
          {uniqueSupporterCount > 0 && (
            <span className="font-mono-num rounded-full border border-[#14533C]/15 bg-white px-2.5 py-0.5 font-semibold text-[#3C5045]">
              {uniqueSupporterCount} 位球友打 Call
            </span>
          )}
          {popularityLeaders.length > 0 && (
            <span className="inline-flex items-center gap-1 rounded-full border border-[#C59B42]/50 bg-[#FAF3DE] px-2.5 py-0.5 font-extrabold text-[#7A5913]">
              <Flame className="h-3 w-3 text-amber-600" />
              人气王 {popularityLeaders.map((id) => id.toUpperCase()).join('/')}
            </span>
          )}
        </div>
      </div>

      {/* Role-Specific Permission Banner */}
      <div
        className={`mt-3 flex flex-col gap-2 rounded-xl border px-3 py-2 text-[11px] sm:flex-row sm:items-center sm:justify-between ${
          canCheer
            ? 'border-emerald-300/80 bg-emerald-50/75 text-emerald-950'
            : isCoreSquadMember
              ? 'border-[#C59B42]/40 bg-[#FAF7EE] text-[#5B4514]'
              : 'border-[#14533C]/15 bg-white text-[#465B50]'
        }`}
      >
        {canCheer ? (
          <div className="flex items-center gap-2">
            <Sparkles className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
            <span>
              你已登录普通球友账号 <strong className="text-[#0E3B2B]">@{currentUser?.username}</strong> —
              快为看好的参赛球友点击「点赞助威」并送上专属加油口号吧！（支持同时为多位球友打 Call）
            </span>
          </div>
        ) : isCoreSquadMember ? (
          <div className="flex items-center gap-2">
            <MessageCircleHeart className="h-3.5 w-3.5 shrink-0 text-[#C59B42]" />
            <span>
              你是核心参赛成员 <strong className="font-mono-num">{currentUser?.squadMemberId?.toUpperCase()}</strong>：
              点赞助威专供<strong>非 7 位核心球友</strong>的注册账号使用，快来看看场外球友都在给谁打 Call 吧！
            </span>
          </div>
        ) : (
          <>
            <div className="flex items-center gap-2">
              <ThumbsUp className="h-3.5 w-3.5 shrink-0 text-[#0E3B2B]" />
              <span>
                注册一个<strong>普通球友账号</strong>（非 7 人核心小分队），登录后即可为周六球赛与年终大赛的参赛球友点赞助威、喊加油口号！
              </span>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={() => onOpenAuth('login')}
                className="cursor-pointer inline-flex items-center gap-1 rounded-lg border border-[#14533C]/20 bg-white px-2.5 py-1 text-[11px] font-bold text-[#0E3B2B] hover:bg-[#E8F0EC]"
              >
                <LogIn className="h-3 w-3" />
                登录
              </button>
              <button
                type="button"
                onClick={() => onOpenAuth('register')}
                className="cursor-pointer inline-flex items-center gap-1 rounded-lg bg-[#0E3B2B] px-2.5 py-1 text-[11px] font-bold text-[#E5C16C] hover:bg-[#14533C]"
              >
                <UserPlus className="h-3 w-3" />
                注册助威
              </button>
            </div>
          </>
        )}
      </div>

      {/* Participant Context Hint */}
      {!hasConfirmedParticipants && (
        <p className="mt-2.5 text-[11px] text-[#64786D]">
          本场暂未有人确认出战，已先展示全部 7 位核心球友，场外球友可提前为心仪选手点赞预热！
        </p>
      )}

      {/* Player Cheer Cards Grid */}
      <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
        {displayedMembers.map((member) => {
          const memberId = member.id as CoreMemberId;
          const status = participantStatusMap[memberId] ?? 'none';
          const badge = STATUS_BADGE[status];
          const list = cheersByMember.get(memberId) ?? [];
          const count = list.length;
          const isLeader = topCheerCount > 0 && count === topCheerCount;
          const myCheer = currentUser
            ? list.find((c) => c.userId === currentUser.id) ?? null
            : null;
          const isCheeredByMe = Boolean(myCheer);
          const isBusy = busyMemberId === memberId;
          const isComposing = sloganTargetId === memberId;

          const supporterNames = list.slice(0, 2).map((c) => `@${c.username}`);
          const supporterText =
            count === 0
              ? '暂无人助威'
              : count <= 2
                ? `${supporterNames.join('、')} 助威`
                : `${supporterNames.join('、')} 等 ${count} 人`;

          return (
            <div
              key={memberId}
              className={`min-w-0 rounded-xl border p-2.5 transition ${
                isCheeredByMe
                  ? 'border-rose-300 bg-rose-50/55 shadow-xs'
                  : isLeader
                    ? 'border-[#C59B42]/70 bg-[#FAF7EE]'
                    : 'border-[#14533C]/12 bg-white'
              }`}
            >
              <div className="flex items-start justify-between gap-1.5">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1">
                    <span className="font-mono-num text-sm font-extrabold text-[#0E3B2B]">
                      {memberId.toUpperCase()}
                    </span>
                    {badge && (
                      <span
                        className={`rounded-full border px-1.5 py-0.2 text-[9px] font-bold ${badge.className}`}
                      >
                        {badge.text}
                      </span>
                    )}
                    {isLeader && (
                      <span className="rounded-full bg-[#C59B42]/20 px-1.5 py-0.2 text-[9px] font-extrabold text-[#7A5913]">
                        🔥 人气
                      </span>
                    )}
                  </div>
                  <div className="mt-0.5 truncate text-[10px] text-[#64786D]">
                    PB {member.pb} · {supporterText}
                  </div>
                </div>

                {/* Live Count Pill */}
                <div
                  className={`font-mono-num inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-xs font-extrabold ${
                    count > 0
                      ? 'bg-rose-100 text-rose-700'
                      : 'bg-stone-100 text-stone-400'
                  }`}
                >
                  <Heart
                    className={`h-3 w-3 ${count > 0 ? 'fill-rose-500 text-rose-500' : 'text-stone-400'}`}
                  />
                  {count}
                </div>
              </div>

              {/* Latest Cheer Slogan Preview for this player */}
              {myCheer?.message ? (
                <div className="mt-1.5 truncate rounded-lg bg-white/90 px-2 py-1 text-[10px] font-medium text-rose-800 border border-rose-200/70">
                  我的口号：「{myCheer.message}」
                </div>
              ) : list.find((c) => c.message) ? (
                <div className="mt-1.5 truncate rounded-lg bg-[#F6F8F6] px-2 py-1 text-[10px] text-[#465B50]">
                  @{list.find((c) => c.message)!.username}：「{list.find((c) => c.message)!.message}」
                </div>
              ) : null}

              {/* Action Buttons */}
              <div className="mt-2 flex items-center gap-1.5">
                {canCheer ? (
                  <>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleToggleLike(memberId)}
                      className={`cursor-pointer inline-flex flex-1 items-center justify-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-bold transition disabled:opacity-55 ${
                        isCheeredByMe
                          ? 'border border-rose-300 bg-rose-500 text-white hover:bg-rose-600'
                          : 'border border-[#0E3B2B]/20 bg-[#0E3B2B] text-[#E5C16C] hover:bg-[#14533C]'
                      }`}
                    >
                      {isBusy ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : isCheeredByMe ? (
                        <Heart className="h-3 w-3 fill-white" />
                      ) : (
                        <ThumbsUp className="h-3 w-3" />
                      )}
                      {isCheeredByMe ? '已助威' : '点赞助威'}
                    </button>

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleOpenSlogan(memberId)}
                      title="为 TA 留下加油口号"
                      className={`cursor-pointer shrink-0 rounded-lg border px-2 py-1.5 text-[11px] font-bold transition ${
                        isComposing
                          ? 'border-[#C59B42] bg-[#FAF3DE] text-[#7A5913]'
                          : 'border-[#14533C]/18 bg-white text-[#3C5045] hover:border-[#C59B42]'
                      }`}
                    >
                      {myCheer?.message ? '改口号' : '喊口号'}
                    </button>
                  </>
                ) : isCoreSquadMember ? (
                  <div
                    title="专供非 7 位核心球友的注册账号点赞助威"
                    className="flex w-full items-center justify-center gap-1 rounded-lg border border-dashed border-[#14533C]/18 bg-[#FAF9F4] px-2 py-1.5 text-[10px] font-semibold text-[#6A7D72]"
                  >
                    {currentUser?.squadMemberId === memberId
                      ? count > 0
                        ? `🎉 收到 ${count} 位场外球友助威`
                        : '⛳ 等待场外球友为你打 Call'
                      : count > 0
                        ? `已获 ${count} 次场外助威`
                        : '专供场外注册球友助威'}
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => onOpenAuth('register')}
                    className="cursor-pointer inline-flex w-full items-center justify-center gap-1 rounded-lg border border-[#14533C]/20 bg-[#FAF9F4] px-2.5 py-1.5 text-[11px] font-bold text-[#0E3B2B] transition hover:border-[#C59B42] hover:bg-[#FAF7EE]"
                  >
                    <ThumbsUp className="h-3 w-3 text-[#C59B42]" />
                    登录后为 {memberId.toUpperCase()} 助威
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Expand/Collapse Remaining Non-Confirmed Squad Members */}
      {hasConfirmedParticipants && otherMembers.length > 0 && (
        <div className="mt-2.5 flex justify-center">
          <button
            type="button"
            onClick={() => setShowAllMembers((v) => !v)}
            className="cursor-pointer inline-flex items-center gap-1 rounded-full border border-[#14533C]/15 bg-white px-3 py-1 text-[11px] font-semibold text-[#465B50] hover:border-[#C59B42] hover:text-[#0E3B2B]"
          >
            {showAllMembers ? (
              <>
                <ChevronUp className="h-3.5 w-3.5" />
                仅看已确认参赛球友（{activeMembers.length} 人）
              </>
            ) : (
              <>
                <ChevronDown className="h-3.5 w-3.5" />
                展开其他 {otherMembers.length} 位球友（可提前预热打 Call）
              </>
            )}
          </button>
        </div>
      )}

      {/* Inline Quick Slogan Composer (only for non-7 registered users) */}
      {canCheer && sloganTargetId && (
        <div className="mt-3 rounded-xl border border-[#C59B42]/55 bg-[#FAF7EE] p-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-extrabold text-[#0E3B2B]">
              📣 为 <span className="font-mono-num">{sloganTargetId.toUpperCase()}</span> 送上加油口号
            </span>
            <button
              type="button"
              onClick={() => {
                setSloganTargetId(null);
                setSloganDraft('');
              }}
              className="cursor-pointer rounded-md p-1 text-[#64786D] hover:bg-white hover:text-[#0E3B2B]"
              aria-label="关闭口号编辑"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="mt-2 flex flex-wrap gap-1.5">
            {presetSlogans.map((preset) => (
              <button
                key={preset}
                type="button"
                disabled={busyMemberId === sloganTargetId}
                onClick={() => void handleSubmitSlogan(sloganTargetId, preset)}
                className="cursor-pointer rounded-full border border-[#C59B42]/45 bg-white px-2.5 py-1 text-[11px] font-bold text-[#0E3B2B] transition hover:bg-[#0E3B2B] hover:text-[#E5C16C] disabled:opacity-50"
              >
                {preset}
              </button>
            ))}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleSubmitSlogan(sloganTargetId, sloganDraft);
            }}
            className="mt-2.5 flex items-center gap-2"
          >
            <input
              type="text"
              maxLength={40}
              value={sloganDraft}
              onChange={(e) => setSloganDraft(e.target.value)}
              placeholder={`自定义对 ${sloganTargetId.toUpperCase()} 的助威口号（最多40字）`}
              className="min-w-0 flex-1 rounded-lg border border-[#14533C]/20 bg-white px-3 py-1.5 text-base text-[#0E3B2B] sm:text-xs focus:border-[#0E3B2B] focus:outline-none"
            />
            <button
              type="submit"
              disabled={busyMemberId === sloganTargetId}
              className="cursor-pointer inline-flex shrink-0 items-center gap-1 rounded-lg bg-[#0E3B2B] px-3 py-1.5 text-xs font-bold text-[#E5C16C] hover:bg-[#14533C] disabled:opacity-55"
            >
              {busyMemberId === sloganTargetId ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Send className="h-3.5 w-3.5" />
              )}
              发送
            </button>
          </form>
        </div>
      )}

      {/* Live Cheer Feed */}
      {cheersForEvent.length > 0 && (
        <div className="mt-3 border-t border-[#14533C]/10 pt-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold text-[#3C5045]">
              最新助威动态（{cheersForEvent.length} 条）
            </span>
            {cheersForEvent.length > 4 && (
              <button
                type="button"
                onClick={() => setShowFeed((v) => !v)}
                className="cursor-pointer text-[11px] font-semibold text-[#0E3B2B] hover:underline"
              >
                {showFeed ? '收起动态' : '展开动态'}
              </button>
            )}
          </div>

          {showFeed && (
            <div className="mt-1.5 max-h-40 space-y-1.5 overflow-y-auto pr-0.5">
              {cheersForEvent.slice(0, 15).map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-2 rounded-lg bg-white/85 px-2.5 py-1.5 text-[11px] border border-[#14533C]/8"
                >
                  <div className="min-w-0 truncate text-[#2B3E34]">
                    <span className="font-bold text-[#0E3B2B]">@{item.username}</span>{' '}
                    <span className="text-[#64786D]">为</span>{' '}
                    <span className="font-mono-num rounded bg-[#E8F0EC] px-1.5 py-0.5 text-[10px] font-extrabold text-[#0E3B2B]">
                      {item.targetMemberId.toUpperCase()}
                    </span>{' '}
                    <span className="text-rose-600 font-semibold">点赞助威</span>
                    {item.message && (
                      <span className="ml-1 text-[#3C5045]">· 「{item.message}」</span>
                    )}
                  </div>
                  <span className="shrink-0 text-[10px] text-[#83948A]">
                    {formatCheerTime(item.updatedAt)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
