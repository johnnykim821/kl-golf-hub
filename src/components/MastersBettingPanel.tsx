import { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Crown,
  Gift,
  Loader2,
  Lock,
  LogIn,
  Sparkles,
  Target,
  Trash2,
  UserPlus,
  UtensilsCrossed,
} from 'lucide-react';
import type {
  AuthUser,
  CoreMemberId,
  MastersBetEntry,
  MastersLockInfo,
  MastersPublicState,
  SquadMember,
} from '../types';
import { cancelMastersBet, placeMastersBet } from '../services/golfBackend';

interface MastersBettingPanelProps {
  members: (SquadMember & { isClaimed?: boolean; roundCount?: number })[];
  mastersState: MastersPublicState;
  lockInfo: MastersLockInfo;
  currentUser: AuthUser | null;
  onOpenAuth: (mode: 'login' | 'register') => void;
  onRefreshState: () => Promise<void>;
  onFlash: (msg: string) => void;
}

function formatMonthDay(iso: string | null): string {
  if (!iso) return '';
  const parts = iso.split('-');
  if (parts.length !== 3) return iso;
  return `${parts[1]}/${parts[2]}`;
}

function formatBettorLabel(bet: MastersBetEntry): string {
  return bet.bettorMemberId
    ? `${bet.bettorMemberId.toUpperCase()}（@${bet.bettorUsername}）`
    : `@${bet.bettorUsername}`;
}

export function MastersBettingPanel({
  members,
  mastersState,
  lockInfo,
  currentUser,
  onOpenAuth,
  onRefreshState,
  onFlash,
}: MastersBettingPanelProps) {
  const myMemberId = currentUser?.squadMemberId ?? null;
  const isCoreSquadMember = Boolean(myMemberId);
  const mySignupStatus = myMemberId ? mastersState.signups[myMemberId]?.status ?? null : null;
  const isCoreAbsent = isCoreSquadMember && mySignupStatus === 'out';
  const isCoreParticipant = isCoreSquadMember && mySignupStatus === 'in';

  // Eligible bettors: non-7 registered users OR core squad members who chose 'out' (not playing)
  const canBetRole = Boolean(currentUser && (!isCoreSquadMember || isCoreAbsent));
  const isLocked = lockInfo.isLocked;

  const [localBets, setLocalBets] = useState<MastersBetEntry[]>(mastersState.bets ?? []);
  const [joinDinner, setJoinDinner] = useState(true);
  const [betNote, setBetNote] = useState('');
  const [busyKey, setBusyKey] = useState<string | null>(null);

  useEffect(() => {
    setLocalBets(mastersState.bets ?? []);
  }, [mastersState.bets]);

  const myBet = useMemo(
    () => (currentUser ? localBets.find((b) => b.bettorUserId === currentUser.id) ?? null : null),
    [localBets, currentUser],
  );

  useEffect(() => {
    if (myBet) {
      setJoinDinner(myBet.joinDinner);
      setBetNote(myBet.note ?? '');
    }
  }, [myBet?.id, myBet?.joinDinner, myBet?.note]);

  const betByTarget = useMemo(() => {
    const map = new Map<CoreMemberId, MastersBetEntry>();
    for (const b of localBets) {
      map.set(b.targetMemberId, b);
    }
    return map;
  }, [localBets]);

  const confirmedParticipants = useMemo(() => {
    return members
      .filter((m) => mastersState.signups[m.id as CoreMemberId]?.status === 'in')
      .sort((a, b) => a.pb - b.pb);
  }, [members, mastersState.signups]);

  const dinnerGuests = useMemo(
    () => localBets.filter((b) => b.joinDinner),
    [localBets],
  );

  const officialHandicaps = mastersState.config?.finalHandicaps ?? {};

  const handlePlaceBet = async (targetMemberId: CoreMemberId) => {
    if (!currentUser) {
      onOpenAuth('register');
      return;
    }
    if (isLocked) {
      onFlash(
        `🔒 年终大赛押注已于开赛前 2 天（${formatMonthDay(lockInfo.lockDate)} 00:00 MYT）自动锁定停止！`,
      );
      return;
    }
    if (!canBetRole) {
      onFlash(
        isCoreParticipant
          ? '🏆 你是本次年终大赛参赛选手，无法参与押注，静候场外球友押注与你同享奖惩！'
          : '如本次年终大赛不参加，请先在上方点击「🙅 遗憾缺席」，即可解锁押注与晚饭局报名！',
      );
      return;
    }

    setBusyKey(targetMemberId);
    try {
      const res = await placeMastersBet({
        currentUser,
        targetMemberId,
        joinDinner,
        note: betNote,
        mastersState,
      });
      setLocalBets(res.bets);
      const code = targetMemberId.toUpperCase();
      onFlash(
        res.scope === 'local'
          ? `🎯 已独家押注 ${code}${joinDinner ? ' 并登记赛后晚饭局' : ''}！（本地生效，云端同步请执行 upgrade_cheers.sql）`
          : `🎯 押注成功！你已独家锁定 ${code}${joinDinner ? '，并成功登记参加大赛当天晚饭局 🍽️' : ''}，同享本场奖惩！`,
      );
      if (res.scope === 'cloud') {
        void onRefreshState();
      }
    } catch (err) {
      onFlash(`⚠️ ${err instanceof Error ? err.message : '押注失败，请稍后重试'}`);
    } finally {
      setBusyKey(null);
    }
  };

  const handleCancelBet = async () => {
    if (!currentUser || !myBet) return;
    if (isLocked) {
      onFlash('🔒 开赛前 2 天已锁定截止，押注无法再取消或更改！');
      return;
    }

    setBusyKey('cancel');
    try {
      const res = await cancelMastersBet({ currentUser, mastersState });
      setLocalBets(res.bets);
      setBetNote('');
      onFlash(`已取消对 ${myBet.targetMemberId.toUpperCase()} 的押注，名额已释放`);
      if (res.scope === 'cloud') {
        void onRefreshState();
      }
    } catch (err) {
      onFlash(`⚠️ ${err instanceof Error ? err.message : '取消押注失败'}`);
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <div className="mt-4 min-w-0 overflow-hidden rounded-2xl border border-[#C59B42]/55 bg-gradient-to-br from-[#FFFDF7] via-[#FAF6EA] to-[#F3F8F5] p-3.5 shadow-xs sm:p-4">
      {/* Header Row */}
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1 rounded-full bg-[#0E3B2B] px-2.5 py-0.5 text-[10px] font-extrabold text-[#E5C16C]">
              <Target className="h-3 w-3" />
              年终大赛独家押注 · 晚饭局
            </span>
            <h4 className="text-xs font-extrabold text-[#0E3B2B] sm:text-sm">
              1对1 独家押注参赛球友 · 同享奖惩 & 共赴赛后晚饭局
            </h4>
          </div>
          <p className="mt-0.5 text-[11px] text-[#5B6E64]">
            专供<strong>非 7 位核心球友</strong>及<strong>大赛不参赛球友</strong>参与 · 每人限押 1 位、每位参赛者仅可被押 1 次
          </p>
        </div>

        {/* Lock Countdown Pill */}
        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
          {isLocked ? (
            <span className="inline-flex items-center gap-1 rounded-full border border-rose-300 bg-rose-50 px-2.5 py-1 font-extrabold text-rose-700">
              <Lock className="h-3 w-3" />
              已锁定截止（{formatMonthDay(lockInfo.lockDate)}）
            </span>
          ) : lockInfo.lockDate ? (
            <span className="font-mono-num inline-flex items-center gap-1 rounded-full border border-[#C59B42]/55 bg-[#FAF2DC] px-2.5 py-1 font-bold text-[#7A5913]">
              <Clock className="h-3 w-3" />
              {formatMonthDay(lockInfo.lockDate)} 00:00 锁定
              {typeof lockInfo.daysUntilLock === 'number' && lockInfo.daysUntilLock >= 0
                ? ` · 剩 ${lockInfo.daysUntilLock} 天`
                : ''}
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 rounded-full border border-[#14533C]/18 bg-white px-2.5 py-1 font-semibold text-[#465B50]">
              <Clock className="h-3 w-3 text-[#C59B42]" />
              开赛前 2 天自动锁定
            </span>
          )}
          <span className="font-mono-num inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 font-bold text-emerald-800">
            <UtensilsCrossed className="h-3 w-3" />
            已押 {localBets.length}/{confirmedParticipants.length} 组
          </span>
        </div>
      </div>

      {/* 3 Core Rules Strip */}
      <div className="mt-3 grid gap-2 sm:grid-cols-3">
        <div className="flex items-start gap-2 rounded-xl border border-[#C59B42]/30 bg-white/90 px-3 py-2 text-[11px] text-[#354B40]">
          <Target className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#C59B42]" />
          <div>
            <strong className="text-[#0E3B2B]">1对1 独家绑定</strong>：每人仅可押注 1 位参赛球友，每位参赛球友仅能被押注 1 次（先到先得）。
          </div>
        </div>
        <div className="flex items-start gap-2 rounded-xl border border-[#C59B42]/30 bg-white/90 px-3 py-2 text-[11px] text-[#354B40]">
          <Gift className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-600" />
          <div>
            <strong className="text-[#0E3B2B]">同享奖励与惩罚</strong>：押注人与所押参赛球友结成搭档，赛后共同分享该选手的奖励与惩罚！
          </div>
        </div>
        <div className="flex items-start gap-2 rounded-xl border border-[#C59B42]/30 bg-white/90 px-3 py-2 text-[11px] text-[#354B40]">
          <UtensilsCrossed className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-700" />
          <div>
            <strong className="text-[#0E3B2B]">大赛晚饭局入场</strong>：想参加大赛当天赛后晚饭局的场外/不参赛球友，选择押注即可加入！
          </div>
        </div>
      </div>

      {/* Role Status & My Bet Controls */}
      <div
        className={`mt-3 rounded-xl border px-3 py-2.5 text-[11px] ${
          isLocked
            ? 'border-rose-200 bg-rose-50/75 text-rose-900'
            : myBet
              ? 'border-emerald-300 bg-emerald-50/80 text-emerald-950'
              : canBetRole
                ? 'border-[#C59B42]/50 bg-[#FAF4E1] text-[#4E390B]'
                : 'border-[#14533C]/15 bg-white text-[#465B50]'
        }`}
      >
        {isLocked ? (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Lock className="h-4 w-4 shrink-0 text-rose-600" />
              <span>
                <strong>开赛前 2 天已自动锁定截止</strong>（{formatMonthDay(lockInfo.lockDate)} 00:00 MYT）：
                年终大赛各项投票与押注均已封盘，静待开杆揭晓最终奖惩与晚饭局狂欢！
              </span>
            </div>
            {myBet && (
              <span className="rounded-full bg-[#0E3B2B] px-2.5 py-0.5 font-bold text-[#E5C16C]">
                我的已锁押注：{myBet.targetMemberId.toUpperCase()}
              </span>
            )}
          </div>
        ) : myBet ? (
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-2">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
              <div>
                <span>
                  你已独家押注{' '}
                  <strong className="font-mono-num rounded bg-[#0E3B2B] px-1.5 py-0.5 text-[#E5C16C]">
                    {myBet.targetMemberId.toUpperCase()}
                  </strong>
                  ，同享本场年终大赛奖励与惩罚！
                </span>
                {myBet.joinDinner && (
                  <span className="ml-1.5 inline-flex items-center gap-1 rounded-full bg-white px-2 py-0.5 text-[10px] font-bold text-emerald-800 border border-emerald-200">
                    🍽️ 已登记参加赛后晚饭局
                  </span>
                )}
                {myBet.note && (
                  <span className="ml-1.5 text-[#3C5045]">· 宣言：「{myBet.note}」</span>
                )}
              </div>
            </div>

            <button
              type="button"
              disabled={busyKey !== null}
              onClick={() => void handleCancelBet()}
              className="cursor-pointer inline-flex shrink-0 items-center justify-center gap-1 rounded-lg border border-rose-300 bg-white px-2.5 py-1 text-[11px] font-bold text-rose-700 hover:bg-rose-50 disabled:opacity-50"
            >
              {busyKey === 'cancel' ? (
                <Loader2 className="h-3 w-3 animate-spin" />
              ) : (
                <Trash2 className="h-3 w-3" />
              )}
              取消押注（可改押他人）
            </button>
          </div>
        ) : canBetRole ? (
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <Sparkles className="h-3.5 w-3.5 shrink-0 text-[#C59B42]" />
              <span>
                {isCoreAbsent ? (
                  <>
                    不参赛核心球友 <strong className="font-mono-num text-[#0E3B2B]">{myMemberId?.toUpperCase()}</strong>：
                  </>
                ) : (
                  <>
                    普通球友 <strong className="text-[#0E3B2B]">@{currentUser?.username}</strong>：
                  </>
                )}{' '}
                你具备独家押注资格！从下方挑一位「虚位以待」的参赛球友押注即可锁定 1对1 羁绊。
              </span>
            </div>

            {/* Dinner opt-in & optional note before clicking a player */}
            <div className="flex flex-col gap-2 pt-0.5 sm:flex-row sm:items-center">
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#C59B42]/45 bg-white px-2.5 py-1.5 font-bold text-[#0E3B2B]">
                <input
                  type="checkbox"
                  checked={joinDinner}
                  onChange={(e) => setJoinDinner(e.target.checked)}
                  className="h-3.5 w-3.5 accent-[#0E3B2B]"
                />
                <span>🍽️ 我要参加大赛当天晚饭局</span>
              </label>
              <input
                type="text"
                maxLength={40}
                value={betNote}
                onChange={(e) => setBetNote(e.target.value)}
                placeholder="可选：留一句拉钩宣言，例如「赢了一起加菜，输了陪喝！」"
                className="min-w-0 flex-1 rounded-lg border border-[#14533C]/20 bg-white px-2.5 py-1.5 text-base text-[#0E3B2B] sm:text-[11px] focus:border-[#0E3B2B] focus:outline-none"
              />
            </div>
          </div>
        ) : isCoreParticipant ? (
          <div className="flex items-center gap-2">
            <Crown className="h-4 w-4 shrink-0 text-[#C59B42]" />
            <span>
              你是本次年终大赛参赛选手 <strong className="font-mono-num">{myMemberId?.toUpperCase()}</strong>，无法参与押注。
              {betByTarget.get(myMemberId!) ? (
                <>
                  {' '}🎉 已有 <strong>{formatBettorLabel(betByTarget.get(myMemberId!)!)}</strong> 独家押注了你，与你同享本场奖惩！
                </>
              ) : (
                ' 快看看哪位场外球友会抢先独家押注你吧！'
              )}
            </span>
          </div>
        ) : isCoreSquadMember ? (
          <div className="flex items-center gap-2">
            <Target className="h-4 w-4 shrink-0 text-[#C59B42]" />
            <span>
              如你本次年终大赛不参加、但想押注一位队友并参加赛后晚饭局，请先在上方点击「🙅 遗憾缺席」即可解锁押注！
            </span>
          </div>
        ) : (
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2">
              <UtensilsCrossed className="h-4 w-4 shrink-0 text-[#0E3B2B]" />
              <span>
                非 7 位核心球友注册登录普通账号后，可独家押注 1 位参赛球友，同享奖惩并加入大赛当天晚饭局！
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
                注册押注
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Confirmed Participants 1-on-1 Betting Grid */}
      {confirmedParticipants.length === 0 ? (
        <div className="mt-3 rounded-xl border border-dashed border-[#C59B42]/45 bg-white/80 px-3 py-4 text-center text-xs text-[#64786D]">
          目前暂未有核心球友点击「🏆 确认参赛」，待参赛球友报名后即可在此开放 1对1 独家押注！
        </div>
      ) : (
        <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {confirmedParticipants.map((member) => {
            const memberId = member.id as CoreMemberId;
            const bet = betByTarget.get(memberId) ?? null;
            const isMine = Boolean(bet && currentUser && bet.bettorUserId === currentUser.id);
            const isTakenByOther = Boolean(bet && !isMine);
            const isBusy = busyKey === memberId;
            const hcp = officialHandicaps[memberId];
            const canClickBet =
              canBetRole && !isLocked && !bet && !myBet && myMemberId !== memberId;

            return (
              <div
                key={memberId}
                className={`min-w-0 rounded-xl border p-2.5 transition ${
                  isMine
                    ? 'border-emerald-400 bg-emerald-50/75 shadow-xs'
                    : isTakenByOther
                      ? 'border-[#C59B42]/45 bg-[#FAF8F2]'
                      : 'border-[#14533C]/15 bg-white hover:border-[#C59B42]'
                }`}
              >
                <div className="flex items-start justify-between gap-1.5">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1">
                      <span className="font-mono-num text-sm font-extrabold text-[#0E3B2B]">
                        {memberId.toUpperCase()}
                      </span>
                      <span className="rounded-full bg-emerald-100 px-1.5 py-0.2 text-[9px] font-bold text-emerald-800">
                        参赛中
                      </span>
                    </div>
                    <div className="mt-0.5 text-[10px] text-[#64786D]">
                      PB {member.pb}
                      {typeof hcp === 'number' ? ` · 让 ${hcp} 杆` : ''}
                    </div>
                  </div>

                  {isMine ? (
                    <span className="shrink-0 rounded-full bg-[#0E3B2B] px-2 py-0.5 text-[10px] font-extrabold text-[#E5C16C]">
                      ⭐ 我的押注
                    </span>
                  ) : isTakenByOther ? (
                    <span className="shrink-0 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900">
                      🔒 已被押注
                    </span>
                  ) : (
                    <span className="shrink-0 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700 border border-emerald-200">
                      🟢 虚位以待
                    </span>
                  )}
                </div>

                {/* Pairing Details */}
                {bet ? (
                  <div className="mt-2 rounded-lg border border-[#C59B42]/30 bg-white/90 px-2 py-1.5 text-[10px] text-[#2D4136]">
                    <div className="flex items-center justify-between gap-1">
                      <span className="truncate font-bold text-[#0E3B2B]">
                        押注人：{formatBettorLabel(bet)}
                      </span>
                      {bet.joinDinner && (
                        <span className="shrink-0 rounded bg-emerald-50 px-1 py-0.5 text-[9px] font-bold text-emerald-800">
                          🍽️ 晚饭局
                        </span>
                      )}
                    </div>
                    {bet.note && (
                      <div className="mt-0.5 truncate text-[#5B6E64]">「{bet.note}」</div>
                    )}
                  </div>
                ) : (
                  <div className="mt-2">
                    {canClickBet ? (
                      <button
                        type="button"
                        disabled={busyKey !== null}
                        onClick={() => void handlePlaceBet(memberId)}
                        className="cursor-pointer inline-flex w-full items-center justify-center gap-1 rounded-lg bg-[#0E3B2B] px-2.5 py-1.5 text-[11px] font-extrabold text-[#E5C16C] shadow-xs transition hover:bg-[#14533C] disabled:opacity-55"
                      >
                        {isBusy ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <Target className="h-3 w-3" />
                        )}
                        独家押注 {memberId.toUpperCase()}
                        {joinDinner ? ' · 约晚饭' : ''}
                      </button>
                    ) : !currentUser && !isLocked ? (
                      <button
                        type="button"
                        onClick={() => onOpenAuth('register')}
                        className="cursor-pointer inline-flex w-full items-center justify-center gap-1 rounded-lg border border-[#14533C]/20 bg-[#FAF9F4] px-2.5 py-1.5 text-[11px] font-bold text-[#0E3B2B] hover:border-[#C59B42]"
                      >
                        <Target className="h-3 w-3 text-[#C59B42]" />
                        登录后独家押注
                      </button>
                    ) : (
                      <div className="rounded-lg border border-dashed border-[#14533C]/18 bg-[#FAF9F4] px-2 py-1.5 text-center text-[10px] font-semibold text-[#7A8D82]">
                        {isLocked
                          ? '已锁定截止 · 无人押注'
                          : myBet
                            ? `你已押注 ${myBet.targetMemberId.toUpperCase()}（限押1位）`
                            : '暂待场外/不参赛球友押注'}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Dinner Party Summary Strip */}
      {localBets.length > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-[#C59B42]/25 pt-2.5 text-[11px]">
          <span className="inline-flex items-center gap-1 font-extrabold text-[#0E3B2B]">
            <UtensilsCrossed className="h-3.5 w-3.5 text-[#C59B42]" />
            大赛赛后晚饭局 · 押注嘉宾（{dinnerGuests.length} 人）：
          </span>
          {dinnerGuests.length > 0 ? (
            dinnerGuests.map((b) => (
              <span
                key={b.id}
                className="inline-flex items-center gap-1 rounded-full border border-[#C59B42]/40 bg-white px-2.5 py-0.5 text-[10px] font-bold text-[#0E3B2B]"
              >
                {formatBettorLabel(b)}
                <span className="text-[#8E640C]">→</span>
                <span className="font-mono-num text-emerald-800">
                  {b.targetMemberId.toUpperCase()}
                </span>
              </span>
            ))
          ) : (
            <span className="text-[#64786D]">暂无勾选晚饭局的押注嘉宾</span>
          )}
        </div>
      )}
    </div>
  );
}
