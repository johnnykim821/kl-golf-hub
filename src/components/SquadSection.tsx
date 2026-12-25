import { useEffect, useMemo, useState } from 'react';
import { scrollToElementBelowHeader } from '../utils/scrollToElement';
import {
  Trophy,
  TrendingDown,
  PlusCircle,
  Flame,
  Calendar,
  Users,
  Pencil,
  Trash2,
  Lock,
  LogIn,
  ShieldCheck,
  Save,
  X,
  Briefcase,
} from 'lucide-react';
import type { CustomAvatarConfig } from '../data/avatarConfig';
import {
  NONE_EQUIPMENT_ID,
  findEquipmentItem,
  resolveMemberBag,
  type MemberBagConfig,
} from '../data/equipmentCatalog';
import { EquipmentBagModal } from './EquipmentBagModal';
import { WeeklyScoreDialog, type WeeklyDraft } from './WeeklyScoreDialog';
import { archive, clubCards, monday } from '../utils/club';
import { careerMedals } from '../utils/careerMedals';
import {
  encodeScoreExtrasInNote,
  parseScoreExtrasFromNote,
  stripScoreExtrasTags,
} from '../utils/scoreExtras';
import { ClubPanels } from './ClubPanels';
import { bookingCycle } from '../utils/bookingDates';
import { SquadBookingPanel } from './SquadBookingPanel';
import { MastersTournamentPanel } from './MastersTournamentPanel';
import { getMemberCultivation } from '../data/martialArts';
import type {
  AuthUser,
  ClubSyncState,
  CoreMemberId,
  MastersPublicState,
  RangeLog,
  RoundRecord,
  SquadData,
  SquadMember,
  StorageMode,
} from '../types';
import {
  getMedalBook,
  removeMemberRound,
  saveMemberProfile,
  saveMemberRound,
} from '../services/golfBackend';

interface SquadSectionProps {
  data: SquadData;
  currentUser: AuthUser | null;
  syncState: ClubSyncState;
  storageMode: StorageMode;
  onOpenAuth: (mode: 'login' | 'register') => void;
  onRefreshState: () => Promise<void>;
  onScoresUpdated: (state: MastersPublicState) => void;
  onScoreDraftChange: (dirty: boolean) => void;
}

const RANGE_STORAGE_KEY = 'kl_golf_custom_range_v1';

export function SquadSection({
  data,
  currentUser,
  syncState,
  storageMode,
  onOpenAuth,
  onRefreshState,
  onScoresUpdated,
  onScoreDraftChange,
}: SquadSectionProps) {
  const [cycle, setCycle] = useState(() => bookingCycle());
  useEffect(() => {
    // 已打开的网页跨过午夜或从后台回来时，也要切换到正确的场次。
    const update = () => setCycle(bookingCycle());
    const timer = window.setInterval(update, 60_000);
    window.addEventListener('focus', update);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', update);
    };
  }, []);
  const [chosenDate, setSelectedDate] = useState('');
  const myMemberId = currentUser?.squadMemberId ?? null;
  const [selectedMemberId, setSelectedMemberId] = useState<string>('ALL');
  const [extraRange, setExtraRange] = useState<RangeLog[]>([]);

  // Round add/edit form states
  const [showRoundForm, setShowRoundForm] = useState(false);
  const [editingRoundId, setEditingRoundId] = useState<string | null>(null);
  const [roundTargetMemberId, setRoundTargetMemberId] = useState<CoreMemberId>('jmh');
  const [roundDate, setRoundDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [course, setCourse] = useState('Bukit Jalil');
  const [front9, setFront9] = useState('46');
  const [back9, setBack9] = useState('46');
  const [pars, setPars] = useState('5');
  const [birdies, setBirdies] = useState('0');
  const [eagles, setEagles] = useState('0');
  const [holeInOnes, setHoleInOnes] = useState('0');
  const [note, setNote] = useState('');
  const [savingRound, setSavingRound] = useState(false);

  // Keep the Saturday card independent of any open profile editor.
  const [weeklyCard, setWeeklyCard] = useState<Pick<WeeklyDraft, 'date' | 'course' | 'note'> | null>(null);
  const [scoreNotice, setScoreNotice] = useState<{ date: string; message: string } | null>(null);

  useEffect(() => {
    if (!scoreNotice) return;
    const timer = window.setTimeout(() => setScoreNotice(null), 8000);
    return () => window.clearTimeout(timer);
  }, [scoreNotice]);

  // PB / Target / Motto edit states (supports multi-member batch editing for JMH admin)
  const [showPbEditor, setShowPbEditor] = useState(false);
  const [pbTargetMemberId, setPbTargetMemberId] = useState<CoreMemberId>('jmh');
  const [pbDraftsByMember, setPbDraftsByMember] = useState<
    Partial<Record<CoreMemberId, { pb: string; target: string; motto: string }>>
  >({});
  const [savingPb, setSavingPb] = useState(false);

  const [feedback, setFeedback] = useState<string | null>(null);

  // 7-Member Equipment Bag (WITB) Modal State
  const [localBags, setLocalBags] = useState<Record<string, Partial<MemberBagConfig>>>({});
  const [bagModalOpen, setBagModalOpen] = useState(false);
  const [bagModalPlayerId, setBagModalPlayerId] = useState<CoreMemberId>('jmh');

  const mergedBags = useMemo(
    () => ({
      ...((syncState.bags as Record<string, Partial<MemberBagConfig>> | undefined) ?? {}),
      ...localBags,
    }),
    [syncState.bags, localBags],
  );

  const openBagFor = (memberId: CoreMemberId) => {
    setBagModalPlayerId(memberId);
    setBagModalOpen(true);
  };

  const handleBagSaved = (
    playerId: CoreMemberId,
    bag: MemberBagConfig,
    scope: 'cloud' | 'local',
  ) => {
    setLocalBags((prev) => ({ ...prev, [playerId]: bag }));
    flash(
      scope === 'cloud'
        ? `🎒 已将 ${playerId.toUpperCase()} 的专属装备库同步到云端！`
        : `🎒 已在本机保存 ${playerId.toUpperCase()} 的装备库（登录后可云端同步）`,
    );
    if (scope === 'cloud') {
      void onRefreshState();
    }
  };

  useEffect(() => {
    try {
      const l = localStorage.getItem(RANGE_STORAGE_KEY);
      if (l) setExtraRange(JSON.parse(l));
    } catch {
      // ignore
    }
  }, []);

  const flash = (msg: string, ms = 3500) => {
    setFeedback(msg);
    setTimeout(() => setFeedback(null), ms);
  };

  // Merge static seed rounds with synced cloud/local rounds (synced overrides by ID)
  const allRounds = useMemo(() => {
    const byId = new Map<string, RoundRecord>();
    data.rounds.forEach((r) => byId.set(r.id, r));
    syncState.rounds.forEach((r) => byId.set(r.id, r));
    return Array.from(byId.values()).sort((a, b) => a.date.localeCompare(b.date));
  }, [data.rounds, syncState.rounds]);

  const club = useMemo(() => archive(clubCards(
    allRounds, syncState.weeklyBookings ?? [], syncState.masters2026?.scores ?? [],
    data.members.map(m => m.id), cycle.today,
  ), monday(cycle.today)), [allRounds, syncState.weeklyBookings, syncState.masters2026?.scores, data.members, cycle.today]);

  const syncedRoundIds = useMemo(
    () => new Set(syncState.rounds.map((r) => r.id)),
    [syncState.rounds],
  );

  // Merge member baseline data with PB/Target/Motto overrides + best recorded round
  const mergedMembers: (SquadMember & { isClaimed: boolean; roundCount: number })[] = useMemo(() => {
    return data.members.map((m) => {
      const override = syncState.memberStats[m.id];
      const memberRounds = allRounds.filter((r) => r.playerId === m.id);
      const effectivePb = override?.pb ?? m.pb;
      const effectiveTarget = override?.target ?? m.target;
      const effectiveMotto = override?.motto || m.motto;
      const avgScore =
        memberRounds.length > 0
          ? Math.round((memberRounds.reduce((a, b) => a + b.score, 0) / memberRounds.length) * 10) / 10
          : m.avgScore;
      return {
        ...m,
        pb: effectivePb,
        target: effectiveTarget,
        motto: effectiveMotto,
        avgScore,
        isClaimed: syncState.claimedMemberIds.includes(m.id as CoreMemberId),
        roundCount: memberRounds.length,
      };
    });
  }, [data.members, syncState.memberStats, syncState.claimedMemberIds, allRounds]);

  const memberById = useMemo(() => {
    const map = new Map<string, (typeof mergedMembers)[number]>();
    mergedMembers.forEach((m) => map.set(m.id, m));
    return map;
  }, [mergedMembers]);

  const myProfile = useMemo(
    () => (myMemberId ? memberById.get(myMemberId) ?? null : null),
    [memberById, myMemberId],
  );

  const isAllView = selectedMemberId === 'ALL';

  const selectedMember = useMemo(
    () => (isAllView ? mergedMembers[0] : memberById.get(selectedMemberId) || mergedMembers[0]),
    [isAllView, mergedMembers, memberById, selectedMemberId],
  );

  const selectedRounds = useMemo(
    () => (isAllView ? allRounds : allRounds.filter((r) => r.playerId === selectedMember.id)),
    [isAllView, allRounds, selectedMember.id],
  );

  const isAdmin = myMemberId === 'jmh';
  const canEditSelected = Boolean(
    myMemberId && !isAllView && (isAdmin || myMemberId === selectedMember.id),
  );

  const getBaselinePbDraft = (targetId: CoreMemberId) => {
    const profile = memberById.get(targetId);
    return {
      pb: String(profile?.pb ?? 90),
      target: String(profile?.target ?? 89),
      motto: profile?.motto ?? '',
    };
  };

  const activePbTargetId: CoreMemberId = isAdmin ? pbTargetMemberId : (myMemberId || 'jmh');
  const currentPbDraft = pbDraftsByMember[activePbTargetId] ?? getBaselinePbDraft(activePbTargetId);
  const dirtyPbIds = Object.keys(pbDraftsByMember) as CoreMemberId[];

  const updateCurrentPbDraft = (patch: Partial<{ pb: string; target: string; motto: string }>) => {
    setPbDraftsByMember((prev) => ({
      ...prev,
      [activePbTargetId]: {
        ...(prev[activePbTargetId] ?? getBaselinePbDraft(activePbTargetId)),
        ...patch,
      },
    }));
  };

  const loadPbFieldsFor = (targetId: CoreMemberId) => {
    setPbTargetMemberId(targetId);
  };

  const openPbEditor = (explicitTarget?: CoreMemberId) => {
    if (!myMemberId) return;
    const defaultTarget: CoreMemberId = isAdmin
      ? explicitTarget || (!isAllView ? (selectedMember.id as CoreMemberId) : 'jmh')
      : myMemberId;
    setPbDraftsByMember({});
    setPbTargetMemberId(defaultTarget);
    setShowPbEditor(true);
  };

  const handleSavePb = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!myMemberId) return;
    const idsToSave: CoreMemberId[] =
      isAdmin && dirtyPbIds.length > 0 ? dirtyPbIds : [activePbTargetId];

    setSavingPb(true);
    try {
      for (const id of idsToSave) {
        const targetProfile = memberById.get(id);
        if (!targetProfile) continue;
        const draft = pbDraftsByMember[id] ?? getBaselinePbDraft(id);
        await saveMemberProfile(
          id,
          Number(draft.pb) || targetProfile.pb,
          Number(draft.target) || targetProfile.target,
          draft.motto,
        );
      }
      await onRefreshState();
      setPbDraftsByMember({});
      setShowPbEditor(false);
      flash(
        idsToSave.length > 1
          ? `✅ 已一次性保存全部 ${idsToSave.length} 位球友的 PB 与目标！`
          : `✅ 已保存 ${idsToSave[0].toUpperCase()} 的个人最佳 PB 与目标！`,
      );
    } catch (err) {
      flash(err instanceof Error ? err.message : '保存失败');
    } finally {
      setSavingPb(false);
    }
  };

  const scrollToRoundForm = () => {
    window.setTimeout(() => {
      scrollToElementBelowHeader('squad-round-form', 14);
    }, 60);
  };

  const openNewRoundForm = (explicitTarget?: CoreMemberId) => {
    if (!myMemberId) {
      onOpenAuth('login');
      return;
    }
    const defaultTarget: CoreMemberId = isAdmin
      ? explicitTarget || (!isAllView ? (selectedMember.id as CoreMemberId) : 'jmh')
      : myMemberId;
    setRoundTargetMemberId(defaultTarget);
    setEditingRoundId(null);
    setRoundDate(new Date().toISOString().slice(0, 10));
    setCourse('Bukit Jalil');
    setFront9('46');
    setBack9('46');
    setPars('5');
    setBirdies('0');
    setEagles('0');
    setHoleInOnes('0');
    setNote('');
    setShowRoundForm(true);
    scrollToRoundForm();
  };

  const openEditRoundForm = (r: RoundRecord) => {
    if (!myMemberId) return;
    if (!isAdmin && r.playerId !== myMemberId) return;
    setRoundTargetMemberId(r.playerId as CoreMemberId);
    setEditingRoundId(r.id);
    setRoundDate(r.date);
    setCourse(r.course);
    setFront9(String(r.front9));
    setBack9(String(r.back9));
    setPars(String(r.pars));
    setBirdies(String(r.birdies));
    const extras = parseScoreExtrasFromNote(r.note);
    setEagles(String(extras.eagles));
    setHoleInOnes(String(extras.holeInOnes));
    setNote(stripScoreExtrasTags(r.note));
    setShowRoundForm(true);
    scrollToRoundForm();
  };

  const persistRound = async (target: CoreMemberId, input: Parameters<typeof saveMemberRound>[1]) => {
    if (!myMemberId || (!isAdmin && target !== myMemberId) || !memberById.has(target)) {
      throw new Error('请先登录有权录入本场成绩的球友账号。');
    }
    const savedRound = await saveMemberRound(target, input);
    const total = input.front9 + input.back9;
    const name = target.toUpperCase();
    const profile = memberById.get(target);
    let message = input.id
      ? `已更新 ${name} 的下场记录！`
      : `已保存 ${name} 本场 ${total} 杆实战记录！`;
    // The round has already been saved. A PB sync failure must not invite a duplicate submission.
    let nextPb = profile?.pb ?? total;
    if (profile && total < profile.pb) {
      nextPb = total;
      try {
        await saveMemberProfile(target, total, profile.target, profile.motto);
        message = `🎉 ${name} 刷新个人 PB 至 ${total} 杆！下场记录已保存`;
      } catch {
        message = `已保存 ${name} 本场 ${total} 杆，个人 PB 未能同步，请核对个人档案。`;
      }
    }
    // Check newly unlocked career medals (best-effort, never blocks save).
    try {
      if (profile) {
        const book = storageMode === 'supabase' ? await getMedalBook(currentUser).catch(() => undefined) : undefined;
        const beforeCtx = { members: mergedMembers, today: cycle.today, historyMap: book?.members };
        const beforeIds = new Set(
          careerMedals(profile, club.cards, book?.members[target], beforeCtx)
            .filter((m) => m.unlocked)
            .map((m) => m.id),
        );
        const nextRound: RoundRecord = savedRound ?? {
          id: input.id || 'pending-' + Date.now(),
          playerId: target,
          date: input.date,
          course: input.course,
          front9: input.front9,
          back9: input.back9,
          score: total,
          pars: input.pars,
          birdies: input.birdies,
          putts: input.putts,
          note: input.note,
        };
        const mergedRounds = [...allRounds.filter((r) => r.id !== nextRound.id), nextRound];
        const nextMembers = mergedMembers.map((m) => (m.id === target ? { ...m, pb: Math.min(m.pb, nextPb) } : m));
        const nextCards = clubCards(
          mergedRounds,
          syncState.weeklyBookings ?? [],
          syncState.masters2026?.scores ?? [],
          nextMembers.map((m) => m.id),
          cycle.today,
        );
        const nextProfile = { ...profile, pb: Math.min(profile.pb, nextPb) };
        const afterCtx = { members: nextMembers, today: cycle.today, historyMap: book?.members };
        const newlyUnlocked = careerMedals(nextProfile, nextCards, book?.members[target], afterCtx)
          .filter((m) => m.unlocked && !beforeIds.has(m.id));
        if (newlyUnlocked.length > 0) {
          const preview = newlyUnlocked.slice(0, 3).map((m) => m.title).join('、');
          const more = newlyUnlocked.length > 3 ? ` 等 ${newlyUnlocked.length} 枚` : '';
          message += ` 🏅 已自动解锁生涯荣誉：${preview}${more}！`;
        }
      }
    } catch {
      // Never fail scorecard submission over medal celebration check.
    }
    await onRefreshState();
    return message;
  };

  const saveWeeklyScore = async (target: CoreMemberId, draft: WeeklyDraft) => {
    const eaglesCount = Number(draft.eagles) || 0;
    const hioCount = Number(draft.holeInOnes) || 0;
    const message = await persistRound(target, {
      date: draft.date, course: draft.course,
      note: encodeScoreExtrasInNote(draft.note, { eagles: eaglesCount, holeInOnes: hioCount }),
      front9: Number(draft.front), back9: Number(draft.back),
      pars: Number(draft.pars), birdies: Number(draft.birdies), putts: 34,
    });
    setScoreNotice({ date: weeklyCard?.date ?? draft.date, message: `${draft.date} · ${message}` });
  };

  const handleSaveRound = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!myMemberId) return;
    const targetId: CoreMemberId = isAdmin ? roundTargetMemberId : myMemberId;
    const parsNum = Number(pars || 0);
    const birdiesNum = Number(birdies || 0);
    const eaglesNum = Number(eagles || 0);
    const hioNum = Number(holeInOnes || 0);
    if (![parsNum, birdiesNum, eaglesNum, hioNum].every((n) => Number.isInteger(n) && n >= 0) || parsNum + birdiesNum + eaglesNum + hioNum > 18) {
      flash('保帕、小鸟、老鹰和一杆进洞须为非负整数，合计不超过 18 洞。');
      return;
    }
    setSavingRound(true);
    try {
      const message = await persistRound(targetId, {
        id: editingRoundId || undefined,
        date: roundDate || new Date().toISOString().slice(0, 10),
        course,
        front9: Number(front9) || 47,
        back9: Number(back9) || 47,
        pars: parsNum,
        birdies: birdiesNum,
        putts: 34,
        note: encodeScoreExtrasInNote(note, { eagles: eaglesNum, holeInOnes: hioNum }),
      });
      flash(message, message.includes('自动解锁生涯荣誉') ? 7000 : 3500);
      setShowRoundForm(false);
      setEditingRoundId(null);
      setEagles('0');
      setHoleInOnes('0');
      setNote('');
    } catch (err) {
      flash(err instanceof Error ? err.message : '保存下场记录失败');
    } finally {
      setSavingRound(false);
    }
  };

  const handleDeleteRound = async (roundId: string) => {
    if (!myMemberId) return;
    if (!window.confirm('确定要删除这条下场记录吗？删除后无法恢复。')) return;
    try {
      await removeMemberRound(myMemberId, roundId);
      if (editingRoundId === roundId) {
        setShowRoundForm(false);
        setEditingRoundId(null);
      }
      await onRefreshState();
      flash('已删除该条下场记录');
    } catch (err) {
      flash(err instanceof Error ? err.message : '删除失败');
    }
  };

  const allRangeLogs = useMemo(
    () => [...extraRange, ...data.rangeLogs],
    [extraRange, data.rangeLogs],
  );

  const totalRangeBalls = useMemo(
    () => allRangeLogs.reduce((acc, log) => acc + log.balls, 0),
    [allRangeLogs],
  );

  const handleQuickRangeCheckin = () => {
    const today = new Date().toISOString().slice(0, 10);
    const entry: RangeLog = {
      date: today,
      balls: 150,
      focus: '晚饭后固定 150 颗球：挖起杆 + 7号铁 + 一号木',
      feeling: '保持每日手感',
    };
    const next = [entry, ...extraRange];
    setExtraRange(next);
    try {
      localStorage.setItem(RANGE_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
    flash('今日 150 颗球练习场已打卡！');
  };

  const latestScore = selectedRounds[selectedRounds.length - 1]?.score ?? selectedMember.pb;

  // Dynamic Pure SVG Trend Chart dimensions adapting to member's score range
  const chartW = 640;
  const chartH = 220;
  const padX = 44;
  const padY = 26;
  const scoresForScale = [
    ...selectedRounds.map((r) => r.score),
    selectedMember.target,
    selectedMember.pb,
  ];
  const minY = Math.max(65, Math.floor((Math.min(...scoresForScale) - 4) / 5) * 5);
  const maxY = Math.min(135, Math.ceil((Math.max(...scoresForScale) + 4) / 5) * 5);
  const gridTicks = useMemo(() => {
    const step = maxY - minY > 25 ? 10 : 5;
    const ticks: number[] = [];
    for (let v = minY; v <= maxY; v += step) ticks.push(v);
    if (!ticks.includes(selectedMember.target)) ticks.push(selectedMember.target);
    return Array.from(new Set(ticks)).sort((a, b) => b - a);
  }, [minY, maxY, selectedMember.target]);

  const yPos = (score: number) => {
    const span = Math.max(10, maxY - minY);
    const clamped = Math.max(minY, Math.min(maxY, score));
    return padY + ((maxY - clamped) / span) * (chartH - padY * 2);
  };

  const xPos = (index: number, total: number) => {
    if (total <= 1) return chartW / 2;
    return padX + (index / (total - 1)) * (chartW - padX * 2);
  };

  const polylinePoints = selectedRounds
    .map((r, idx) => `${xPos(idx, selectedRounds.length)},${yPos(r.score)}`)
    .join(' ');

  const scrollToSquadSection = (elementId: string) => {
    scrollToElementBelowHeader(elementId, 14);
  };

  return (
    <section id="club-start" className="space-y-6">
      <ClubPanels
        key={currentUser?.id ?? 'guest'}
        user={currentUser} members={mergedMembers} state={syncState} club={club} cycle={cycle}
        onLogin={() => onOpenAuth('login')}
        onBooking={() => {
          setSelectedDate(cycle.defaultSat);
          scrollToSquadSection('squad-sec-booking');
        }}
      />
      {/* Top Quick-Jump Section Bar (instant navigation on mobile without long scrolling) */}
      <div className="rounded-2xl border border-[#C59B42]/45 bg-gradient-to-r from-[#FAF7EE] via-white to-[#F4F8F5] px-3.5 py-3 shadow-xs sm:px-4">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <span className="shrink-0 text-[11px] font-extrabold text-[#0E3B2B]">
            ⚡ 快速直达板块
          </span>
          <div className="flex flex-wrap gap-1.5">
            {[
              { id: 'squad-sec-booking', label: '📅 周六球赛' },
              { id: 'masters-2026-panel', label: '🏆 年终大赛' },
              { id: 'squad-sec-analytics', label: '📈 战绩趋势' },
              { id: 'squad-sec-leaderboard', label: '🥇 7人排行榜' },
              { id: 'squad-sec-range', label: '🔥 练习场打卡' },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => scrollToSquadSection(item.id)}
                className="cursor-pointer rounded-xl border border-[#14533C]/18 bg-white px-2.5 py-1.5 text-[11px] font-bold text-[#0E3B2B] shadow-2xs transition hover:border-[#C59B42] hover:bg-[#0E3B2B] hover:text-[#E5C16C] active:scale-95"
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Feedback Toast */}
      {feedback && (
        <div className="rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-2.5 text-xs font-bold text-emerald-900 shadow-sm">
          {feedback}
        </div>
      )}

      {/* Header Summary + Auth Status Banner */}
      <div className="overflow-hidden rounded-2xl border border-[#14533C]/15 bg-white p-4 shadow-sm sm:p-5">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center gap-1.5 rounded-full bg-[#E8F0EC] px-3 py-1 text-xs font-bold text-[#0E3B2B]">
                <Users className="h-3.5 w-3.5" />
                <span>{data.groupName}</span>
              </div>
              <span className="rounded-full border border-[#14533C]/15 bg-[#FAF8F2] px-2.5 py-0.5 text-[11px] font-semibold text-[#4B6156]">
                {storageMode === 'supabase' ? '☁️ 云端多手机实时同步' : '💻 本机演示模式'}
              </span>
            </div>
            <h2 className="mt-2 text-2xl font-bold text-[#0E3B2B]">
              周六球友战绩榜 & 个人 PB 档案
            </h2>
            <p className="mt-1 text-xs text-[#54685D]">{data.weeklySchedule}</p>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => openBagFor((myMemberId || 'jmh') as CoreMemberId)}
              className="cursor-pointer inline-flex items-center gap-1.5 rounded-xl border border-[#C59B42]/60 bg-[#FAF7EE] px-3.5 py-2 text-xs font-bold text-[#0E3B2B] transition hover:bg-[#F2E9CF]"
            >
              <Briefcase className="h-4 w-4 text-[#9B7218]" />
              7 人装备库 (WITB)
            </button>
            {myMemberId ? (
              <>
                <button
                  onClick={() => {
                    if (showRoundForm) {
                      setShowRoundForm(false);
                      setEditingRoundId(null);
                    } else {
                      openNewRoundForm();
                    }
                  }}
                  className="cursor-pointer inline-flex items-center gap-1.5 rounded-xl bg-[#0E3B2B] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#14533C]"
                >
                  <PlusCircle className="h-4 w-4 text-[#E5C16C]" />
                  {showRoundForm
                    ? '收起记分卡'
                    : isAdmin
                      ? '录入球友下场成绩'
                      : `记录 ${myMemberId.toUpperCase()} 下场成绩`}
                </button>
                <button
                  onClick={() => openPbEditor()}
                  className="cursor-pointer inline-flex items-center gap-1.5 rounded-xl border border-[#0E3B2B]/25 bg-white px-3.5 py-2 text-xs font-bold text-[#0E3B2B] transition hover:bg-[#E8F0EC]"
                >
                  <Pencil className="h-3.5 w-3.5 text-[#C59B42]" />
                  {isAdmin ? '编辑全队 PB' : '编辑我的 PB'}
                </button>
              </>
            ) : (
              <button
                onClick={() => onOpenAuth(currentUser ? 'login' : 'register')}
                className="cursor-pointer inline-flex items-center gap-1.5 rounded-xl bg-[#0E3B2B] px-4 py-2 text-xs font-bold text-[#E5C16C] transition hover:bg-[#14533C]"
              >
                <LogIn className="h-4 w-4" />
                {currentUser ? '切换 7 位核心球友账号编辑 PB' : '登录 / 认领身份以编辑 PB 与记分'}
              </button>
            )}
            <button
              onClick={handleQuickRangeCheckin}
              className="cursor-pointer inline-flex items-center gap-1.5 rounded-xl border border-[#C59B42] bg-[#FAF7EE] px-4 py-2 text-xs font-bold text-[#6E4F0E] transition hover:bg-[#F3E9CE]"
            >
              <Flame className="h-4 w-4 text-orange-600" />
              今日 +150 颗球打卡
            </button>
          </div>
        </div>

        {/* Auth Permission Banner */}
        <div
          className={`mt-4 flex flex-col gap-2 rounded-xl border px-3.5 py-2.5 text-xs sm:flex-row sm:items-center sm:justify-between ${
            myMemberId
              ? 'border-[#C59B42]/50 bg-[#FAF7EE] text-[#0E3B2B]'
              : 'border-[#14533C]/12 bg-[#F8F7F2] text-[#4C6055]'
          }`}
        >
          {isAdmin ? (
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 shrink-0 text-[#C59B42]" />
              <span>
                <strong className="rounded bg-[#0E3B2B] px-1.5 py-0.5 text-[10px] text-[#E5C16C]">
                  网站管理员
                </strong>{' '}
                已登录为 <strong className="font-mono-num">JMH</strong>（@{currentUser?.username}）—
                你拥有全队专属管理权限，可编辑<strong>所有 7 位球友</strong>的 PB / 目标 / 签名，并代为录入、修改或删除任何人的每场下场记录。
              </span>
            </div>
          ) : myMemberId ? (
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 shrink-0 text-[#C59B42]" />
              <span>
                已登录为 <strong className="font-mono-num">{myMemberId.toUpperCase()}</strong>（@{currentUser?.username}）—
                你可以自由编辑自己的 <strong>PB / 目标 / 个性签名</strong>，并新增、修改或删除个人每次下场记录。
              </span>
            </div>
          ) : currentUser ? (
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-600" />
              <span>
                已登录普通球友账号 <strong>@{currentUser.username}</strong> — 你可以在下方<strong>「周六球赛」</strong>和<strong>「2026 年终总决赛」</strong>为参赛球友点赞助威，还可以参与年终大赛 <strong>1对1 独家押注 & 晚饭局</strong>！（PB 与下场流水仅限 7 位核心球友维护）
              </span>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <Lock className="h-4 w-4 shrink-0 text-[#64786D]" />
              <span>
                7 位核心球友可认领维护 PB 与下场战绩；非 7 位核心球友注册普通账号后，可为周六球赛与年终总决赛点赞助威，并参与年终大赛独家押注与赛后晚饭局！
              </span>
            </div>
          )}
          {!currentUser && (
            <div className="flex shrink-0 gap-2">
              <button
                type="button"
                onClick={() => onOpenAuth('login')}
                className="cursor-pointer rounded-lg border border-[#14533C]/20 bg-white px-2.5 py-1 text-[11px] font-bold text-[#0E3B2B] hover:bg-[#E8F0EC]"
              >
                登录
              </button>
              <button
                type="button"
                onClick={() => onOpenAuth('register')}
                className="cursor-pointer rounded-lg bg-[#0E3B2B] px-2.5 py-1 text-[11px] font-bold text-[#E5C16C] hover:bg-[#14533C]"
              >
                立即注册认领
              </button>
            </div>
          )}
        </div>

        {/* Personal / Admin PB / Target / Motto Editor */}
        {showPbEditor && myProfile && (
          <form
            data-update-draft=""
            onSubmit={handleSavePb}
            className="mt-4 rounded-xl border border-[#0E3B2B]/25 bg-[#F4F8F5] p-4"
          >
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-[#0E3B2B]">
                编辑 {(isAdmin ? memberById.get(pbTargetMemberId)?.name : myProfile.name) || '球友'} 的档案与 PB
              </h3>
              <button
                type="button"
                onClick={() => setShowPbEditor(false)}
                className="cursor-pointer text-[#5B6E64] hover:text-[#0E3B2B]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {isAdmin && (
              <div className="mb-3 flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-bold text-[#3C5045]">选择要编辑的球友：</span>
                {mergedMembers.map((m) => {
                  const active = pbTargetMemberId === m.id;
                  const draftForM = pbDraftsByMember[m.id as CoreMemberId];
                  const shownPb = draftForM?.pb || m.pb;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => loadPbFieldsFor(m.id as CoreMemberId)}
                      className={`cursor-pointer inline-flex items-center gap-1 font-mono-num rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                        active
                          ? 'bg-[#0E3B2B] text-[#E5C16C]'
                          : 'border border-[#14533C]/20 bg-white text-[#354B40] hover:border-[#C59B42]'
                      }`}
                    >
                      <span>
                        {m.id.toUpperCase()} ({shownPb})
                      </span>
                      {Boolean(draftForM) && (
                        <span
                          title="有未保存的修改"
                          className="h-1.5 w-1.5 rounded-full bg-amber-400"
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            )}

            <div className="grid gap-3 sm:grid-cols-4">
              <div>
                <label className="block text-[11px] font-bold text-[#3C5045]">个人最好成绩 (PB)</label>
                <input
                  type="number"
                  min={55}
                  max={180}
                  required
                  value={currentPbDraft.pb}
                  onChange={(e) => updateCurrentPbDraft({ pb: e.target.value })}
                  className="font-mono-num mt-1 w-full rounded-lg border border-[#14533C]/20 bg-white px-3 py-1.5 text-sm font-bold text-[#0E3B2B]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[#3C5045]">阶段目标杆数</label>
                <input
                  type="number"
                  min={55}
                  max={180}
                  required
                  value={currentPbDraft.target}
                  onChange={(e) => updateCurrentPbDraft({ target: e.target.value })}
                  className="font-mono-num mt-1 w-full rounded-lg border border-[#14533C]/20 bg-white px-3 py-1.5 text-sm font-bold text-[#0E3B2B]"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-bold text-[#3C5045]">高球宣言 / 备注</label>
                <input
                  type="text"
                  maxLength={80}
                  value={currentPbDraft.motto}
                  onChange={(e) => updateCurrentPbDraft({ motto: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-[#14533C]/20 bg-white px-3 py-1.5 text-xs text-[#18241E]"
                />
              </div>
            </div>
            <div className="mt-3 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setPbDraftsByMember({});
                  setShowPbEditor(false);
                }}
                className="cursor-pointer rounded-lg border border-[#14533C]/20 bg-white px-3 py-1.5 text-xs font-semibold text-[#4B6156]"
              >
                取消
              </button>
              <button
                type="submit"
                disabled={savingPb}
                className="cursor-pointer inline-flex items-center gap-1 rounded-lg bg-[#0E3B2B] px-4 py-1.5 text-xs font-bold text-[#E5C16C] hover:bg-[#14533C] disabled:opacity-60"
              >
                <Save className="h-3.5 w-3.5" />
                {savingPb
                  ? `保存中 (${dirtyPbIds.length || 1} 人)...`
                  : isAdmin && dirtyPbIds.length > 1
                    ? `一次保存全部 ${dirtyPbIds.length} 位球友 PB`
                    : `保存 ${activePbTargetId.toUpperCase()} 的 PB`}
              </button>
            </div>
          </form>
        )}

        {/* Collapsible Add / Edit Round Form */}
        {showRoundForm && myMemberId && (
          <form
            id="squad-round-form"
            onSubmit={handleSaveRound}
            className="scroll-mt-36 mt-4 rounded-xl border border-[#C59B42]/45 bg-[#FAF8F0] p-4"
          >
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#0E3B2B]">
                {editingRoundId
                  ? `修改 ${(isAdmin ? roundTargetMemberId : myMemberId).toUpperCase()} 的下场记录`
                  : `为 ${(isAdmin ? roundTargetMemberId : myMemberId).toUpperCase()} 新增 18 洞下场记录`}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setShowRoundForm(false);
                  setEditingRoundId(null);
                }}
                className="cursor-pointer text-[#5B6E64] hover:text-[#0E3B2B]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {isAdmin && (
              <div className="mb-3 flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-bold text-[#3C5045]">归属球友：</span>
                {mergedMembers.map((m) => {
                  const active = roundTargetMemberId === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setRoundTargetMemberId(m.id as CoreMemberId)}
                      className={`cursor-pointer font-mono-num rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                        active
                          ? 'bg-[#0E3B2B] text-[#E5C16C]'
                          : 'border border-[#14533C]/20 bg-white text-[#354B40] hover:border-[#C59B42]'
                      }`}
                    >
                      {m.id.toUpperCase()}
                    </button>
                  );
                })}
              </div>
            )}

            <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-6">
              <div>
                <label className="block text-[11px] font-bold text-[#3C5045]">下场日期</label>
                <input
                  type="date"
                  required
                  value={roundDate}
                  onChange={(e) => setRoundDate(e.target.value)}
                  className="font-mono-num mt-1 w-full rounded-lg border border-[#14533C]/20 bg-white px-2.5 py-1.5 text-xs"
                />
              </div>
              <div className="md:col-span-3">
                <label className="block text-[11px] font-bold text-[#3C5045]">球场</label>
                <input
                  value={course}
                  onChange={(e) => setCourse(e.target.value)}
                  placeholder="例如：Bukit Jalil / KLGCC / The Mines"
                  className="mt-1 w-full rounded-lg border border-[#14533C]/20 bg-white px-3 py-1.5 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[#3C5045]">前九 OUT</label>
                <input
                  type="number"
                  min={25}
                  max={95}
                  value={front9}
                  onChange={(e) => setFront9(e.target.value)}
                  className="font-mono-num mt-1 w-full rounded-lg border border-[#14533C]/20 bg-white px-3 py-1.5 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[#3C5045]">后九 IN</label>
                <input
                  type="number"
                  min={25}
                  max={95}
                  value={back9}
                  onChange={(e) => setBack9(e.target.value)}
                  className="font-mono-num mt-1 w-full rounded-lg border border-[#14533C]/20 bg-white px-3 py-1.5 text-xs"
                />
              </div>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div>
                <label className="block text-[11px] font-bold text-[#3C5045]">保帕数</label>
                <input
                  type="number"
                  min={0}
                  max={18}
                  value={pars}
                  onChange={(e) => setPars(e.target.value)}
                  placeholder="Par"
                  aria-label="保帕数"
                  className="font-mono-num mt-1 w-full rounded-lg border border-[#14533C]/20 bg-white px-2.5 py-1.5 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[#3C5045]">小鸟数</label>
                <input
                  type="number"
                  min={0}
                  max={18}
                  value={birdies}
                  onChange={(e) => setBirdies(e.target.value)}
                  placeholder="鸟"
                  aria-label="小鸟数"
                  className="font-mono-num mt-1 w-full rounded-lg border border-[#14533C]/20 bg-white px-2.5 py-1.5 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[#3C5045]">老鹰数</label>
                <input
                  type="number"
                  min={0}
                  max={18}
                  value={eagles}
                  onChange={(e) => setEagles(e.target.value)}
                  placeholder="鹰"
                  aria-label="老鹰数"
                  className="font-mono-num mt-1 w-full rounded-lg border border-[#14533C]/20 bg-white px-2.5 py-1.5 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[#3C5045]">一杆进洞</label>
                <input
                  type="number"
                  min={0}
                  max={18}
                  value={holeInOnes}
                  onChange={(e) => setHoleInOnes(e.target.value)}
                  placeholder="HIO"
                  aria-label="一杆进洞"
                  className="font-mono-num mt-1 w-full rounded-lg border border-[#14533C]/20 bg-white px-2.5 py-1.5 text-xs"
                />
              </div>
            </div>

            <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-end">
              <div className="flex-1">
                <label className="block text-[11px] font-bold text-[#3C5045]">复盘简记</label>
                <input
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="例如：第 8 洞短三杆抓鸟，零 OB！"
                  className="mt-1 w-full rounded-lg border border-[#14533C]/20 bg-white px-3 py-1.5 text-xs"
                />
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {editingRoundId && (
                  <button
                    type="button"
                    onClick={() => handleDeleteRound(editingRoundId)}
                    className="cursor-pointer inline-flex items-center gap-1 rounded-lg border border-rose-300 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700 hover:bg-rose-100"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    删除这条记录
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setShowRoundForm(false);
                    setEditingRoundId(null);
                  }}
                  className="cursor-pointer rounded-lg border border-[#14533C]/20 bg-white px-3.5 py-2 text-xs font-bold text-[#4B6156] hover:bg-[#F3F1E8] hover:text-[#0E3B2B]"
                >
                  取消
                </button>
                <button
                  type="submit"
                  disabled={savingRound}
                  className="cursor-pointer rounded-lg bg-[#0E3B2B] px-4 py-2 text-xs font-bold text-[#E5C16C] hover:bg-[#14533C] disabled:opacity-60"
                >
                  {savingRound
                    ? '保存中...'
                    : `${editingRoundId ? '更新' : '保存'}记录（总杆 ${(Number(front9) || 0) + (Number(back9) || 0)}）`}
                </button>
              </div>
            </div>
          </form>
        )}
      </div>

      {/* Weekly 18-Hole Booking Roster & Automated Club Edit Panel */}
      <div id="squad-sec-booking" className="scroll-mt-36">
        <SquadBookingPanel
          cycle={cycle} chosenDate={chosenDate} setSelectedDate={setSelectedDate}
          members={mergedMembers}
          weeklyBookings={syncState.weeklyBookings ?? []}
          eventCheers={syncState.eventCheers ?? []}
          currentUser={currentUser}
          storageMode={storageMode}
          onOpenAuth={onOpenAuth}
          onRefreshState={onRefreshState}
          onFlash={flash}
          scoreNotice={scoreNotice}
          onPrefillRound={(prefill) => {
            setScoreNotice(null);
            setWeeklyCard(prefill);
          }}
        />
        {weeklyCard && myMemberId && (
          <WeeklyScoreDialog
            initial={weeklyCard}
            initialTarget={isAdmin && !isAllView ? selectedMember.id as CoreMemberId : myMemberId}
            targets={isAdmin ? mergedMembers.map((m) => m.id as CoreMemberId) : [myMemberId]}
            onSave={saveWeeklyScore}
            onClose={() => setWeeklyCard(null)}
            onScoreDraftChange={onScoreDraftChange}
          />
        )}
      </div>

      {/* 2026 Year-End Championship: Bukit Jalil Masters */}
      <MastersTournamentPanel
        members={mergedMembers}
        mastersState={syncState.masters2026}
        eventCheers={syncState.eventCheers ?? []}
        currentUser={currentUser}
        onOpenAuth={onOpenAuth}
        onRefreshState={onRefreshState}
        onFlash={flash}
        onScoresUpdated={onScoresUpdated}
        onScoreDraftChange={onScoreDraftChange}
      />

      {/* Main Analytics + Leaderboard */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left: One-Tap 7-Member Switcher + All-Squad Feed / Individual Trend Chart */}
        <div
          id="squad-sec-analytics"
          className="min-w-0 scroll-mt-36 overflow-hidden rounded-2xl border border-[#14533C]/15 bg-white p-4 shadow-sm sm:p-5 lg:col-span-7"
        >
          {/* One-Tap Quick Switcher Bar */}
          <div className="mb-4 flex max-w-full gap-1.5 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => setSelectedMemberId('ALL')}
              className={`cursor-pointer inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                isAllView
                  ? 'bg-[#0E3B2B] text-[#E5C16C] shadow-sm'
                  : 'border border-[#14533C]/15 bg-[#FAF8F2] text-[#354B40] hover:border-[#C59B42]'
              }`}
            >
              <Users className="h-3.5 w-3.5" />
              全队 7 人汇总
              <span
                className={`font-mono-num rounded px-1.5 py-0.5 text-[10px] ${
                  isAllView ? 'bg-white/15 text-white' : 'bg-[#E8F0EC] text-[#0E3B2B]'
                }`}
              >
                {allRounds.length}场
              </span>
            </button>

            {mergedMembers.map((m) => {
              const active = !isAllView && selectedMember.id === m.id;
              const isMe = myMemberId === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setSelectedMemberId(m.id)}
                  className={`cursor-pointer inline-flex shrink-0 items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                    active
                      ? 'bg-[#0E3B2B] text-[#E5C16C] shadow-sm'
                      : 'border border-[#14533C]/15 bg-[#FAF8F2] text-[#354B40] hover:border-[#C59B42]'
                  }`}
                >
                  <span className="font-mono-num">{m.id.toUpperCase()}</span>
                  {isMe && (
                    <span
                      className={`text-[10px] ${active ? 'text-[#E5C16C]' : 'text-[#9B7218]'}`}
                    >
                      (我)
                    </span>
                  )}
                  <span
                    className={`font-mono-num text-[10px] font-semibold ${
                      active ? 'text-[#CFE2D7]' : 'text-[#6A7D72]'
                    }`}
                  >
                    {m.pb}
                  </span>
                </button>
              );
            })}
          </div>

          {isAllView ? (
            <>
              {/* All-Squad PB Overview Header */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="flex items-center gap-2 text-base font-bold text-[#0E3B2B]">
                    <Trophy className="h-4 w-4 text-[#C59B42]" />
                    全队 7 人 PB 实力横评 & 最新战报汇总
                  </h3>
                  <p className="text-xs text-[#64786D]">
                    点击上方任意球友代码或下方实力条，即可查看该球友专属 18 洞趋势曲线
                  </p>
                </div>
                <span className="font-mono-num rounded-full bg-[#E8F0EC] px-2.5 py-1 text-[11px] font-bold text-[#0E3B2B]">
                  全队累计 {allRounds.length} 场战绩
                </span>
              </div>

              {/* Compact 7-Member PB Visual Comparison Bars */}
              <div className="mt-4 grid gap-2 sm:grid-cols-2">
                {[...mergedMembers]
                  .sort((a, b) => a.pb - b.pb)
                  .map((m, idx) => {
                    // Lower PB = longer bar (68..120 scale)
                    const pct = Math.max(18, Math.min(100, Math.round(((122 - m.pb) / 48) * 100)));
                    const isMe = myMemberId === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setSelectedMemberId(m.id)}
                        className={`cursor-pointer rounded-xl border px-3 py-2.5 text-left transition hover:border-[#C59B42] ${
                          isMe
                            ? 'border-[#C59B42]/70 bg-[#FAF7EE]'
                            : 'border-[#14533C]/12 bg-[#FCFBF8]'
                        }`}
                      >
                        <div className="flex items-center justify-between text-xs">
                          <div className="flex items-center gap-1.5 font-bold text-[#0E3B2B]">
                            <span className="font-mono-num text-[10px] text-[#7A5913]">
                              #{idx + 1}
                            </span>
                            <span className="font-mono-num">{m.id.toUpperCase()}</span>
                            {isMe && (
                              <span className="rounded bg-[#0E3B2B] px-1 py-0.5 text-[9px] text-[#E5C16C]">
                                我
                              </span>
                            )}
                            <span className="text-[10px] font-normal text-[#64786D]">
                              {m.roundCount}场
                            </span>
                          </div>
                          <div className="font-mono-num text-xs font-extrabold text-[#0E3B2B]">
                            PB {m.pb}
                            <span className="ml-1 text-[10px] font-normal text-[#64786D]">
                              / 目标{m.target}
                            </span>
                          </div>
                        </div>
                        <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#E5ECE7]">
                          <div
                            className={`h-full rounded-full ${
                              idx === 0 ? 'bg-[#C59B42]' : 'bg-[#14533C]'
                            }`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </button>
                    );
                  })}
              </div>

              {/* All-Squad Combined Recent Rounds Feed */}
              <div className="mt-5 space-y-2 border-t border-[#14533C]/10 pt-4">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold text-[#0E3B2B]">
                    全队最新 18 洞实战流水（按日期倒序 · 共 {allRounds.length} 场）
                  </h4>
                  {myMemberId && (
                    <button
                      type="button"
                      onClick={() => openNewRoundForm()}
                      className="cursor-pointer text-[11px] font-bold text-[#14533C] hover:underline"
                    >
                      {isAdmin ? '+ 录入球友新一场' : `+ 记录 ${myMemberId.toUpperCase()} 新一场`}
                    </button>
                  )}
                </div>

                {allRounds.length > 0 ? (
                  <div className="space-y-2">
                    {[...allRounds].reverse().map((r) => {
                      const player = memberById.get(r.playerId);
                      const isMine = Boolean(myMemberId && r.playerId === myMemberId);
                      const canManageRound = Boolean(myMemberId && (isAdmin || isMine));
                      const canDeleteRound = canManageRound && syncedRoundIds.has(r.id);
                      const isPbRound = player ? r.score <= player.pb : false;
                      return (
                        <div
                          key={r.id}
                          className="flex flex-col gap-1.5 rounded-xl bg-[#F9F8F3] px-3.5 py-2.5 text-xs sm:flex-row sm:items-center sm:justify-between"
                        >
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                onClick={() => setSelectedMemberId(r.playerId)}
                                className={`cursor-pointer font-mono-num rounded-md px-2 py-0.5 text-[11px] font-extrabold transition ${
                                  isMine
                                    ? 'bg-[#C59B42] text-[#0E3B2B]'
                                    : 'bg-[#0E3B2B] text-[#E5C16C] hover:bg-[#14533C]'
                                }`}
                              >
                                {r.playerId.toUpperCase()}
                              </button>
                              <span className="font-mono-num font-bold text-[#0E3B2B]">
                                {r.date}
                              </span>
                              <span className="font-semibold text-[#1E3328]">{r.course}</span>
                              {isPbRound && (
                                <span className="rounded bg-[#FAF2DC] px-1.5 py-0.5 text-[10px] font-bold text-[#8E640C]">
                                  PB 最佳
                                </span>
                              )}
                            </div>
                            <p className="mt-0.5 text-[11px] text-[#5B6E64]">{stripScoreExtrasTags(r.note)}</p>
                          </div>
                          <div className="flex flex-wrap items-center gap-2 sm:justify-end sm:text-right">
                            <span className="font-mono-num text-[11px] text-[#5C7065]">
                              {r.front9}/{r.back9} · {r.pars}帕 {r.birdies}鸟{parseScoreExtrasFromNote(r.note).eagles > 0 ? ` ${parseScoreExtrasFromNote(r.note).eagles}鹰` : ''}{parseScoreExtrasFromNote(r.note).holeInOnes > 0 ? ` 一杆进洞×${parseScoreExtrasFromNote(r.note).holeInOnes}` : ''}
                            </span>
                            <span className="font-mono-num rounded-lg bg-[#0E3B2B] px-2.5 py-1 text-sm font-bold text-[#E5C16C]">
                              {r.score}
                            </span>
                            {canManageRound && (
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => openEditRoundForm(r)}
                                  title="编辑本场"
                                  className="cursor-pointer inline-flex items-center gap-1 rounded-md border border-[#14533C]/20 bg-white px-2 py-1 text-[11px] font-semibold text-[#0E3B2B] hover:bg-[#E8F0EC]"
                                >
                                  <Pencil className="h-3 w-3" />
                                  编辑
                                </button>
                                {canDeleteRound && (
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteRound(r.id)}
                                    title="删除本场"
                                    className="cursor-pointer inline-flex items-center gap-1 rounded-md border border-rose-200 bg-rose-50 px-2 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-100"
                                  >
                                    <Trash2 className="h-3 w-3" />
                                    删除
                                  </button>
                                )}
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <p className="text-[11px] text-[#64786D]">暂无全队实战记录。</p>
                )}
              </div>
            </>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="flex items-center gap-2 text-base font-bold text-[#0E3B2B]">
                    <TrendingDown className="h-4 w-4 text-[#14533C]" />
                    {selectedMember.name} 的 18 洞杆数趋势（目标：{selectedMember.target} 杆）
                  </h3>
                  <p className="text-xs text-[#64786D]">
                    个人最佳 PB：<span className="font-mono-num font-bold text-[#0E3B2B]">{selectedMember.pb} 杆</span> ·
                    近期均杆：<span className="font-mono-num font-bold text-[#0E3B2B]">{selectedMember.avgScore} 杆</span> ·
                    最近一场：<span className="font-mono-num font-bold text-[#0E3B2B]">{latestScore} 杆</span>
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {canEditSelected && (
                    <button
                      type="button"
                      onClick={() => openPbEditor(selectedMember.id as CoreMemberId)}
                      className="cursor-pointer inline-flex items-center gap-1 rounded-full border border-[#C59B42] bg-[#FAF2DC] px-2.5 py-1 text-[11px] font-bold text-[#7A5913] hover:bg-[#F3E5BF]"
                    >
                      <Pencil className="h-3 w-3" />
                      改 {selectedMember.id.toUpperCase()} PB
                    </button>
                  )}
                  <span className="rounded-full bg-[#E8F0EC] px-2.5 py-1 text-[11px] font-bold text-[#0E3B2B]">
                    {selectedMember.pb <= selectedMember.target
                      ? '🏆 已达成目标！'
                      : `距目标差 ${selectedMember.pb - selectedMember.target} 杆`}
                  </span>
                </div>
              </div>

              {selectedRounds.length > 0 ? (
                <div className="mt-4 w-full overflow-hidden">
                  <svg viewBox={`0 0 ${chartW} ${chartH}`} className="h-auto w-full">
                    {gridTicks.map((val) => {
                      const y = yPos(val);
                      const isTarget = val === selectedMember.target;
                      return (
                        <g key={val}>
                          <line
                            x1={padX}
                            x2={chartW - padX}
                            y1={y}
                            y2={y}
                            stroke={isTarget ? '#C59B42' : '#E5ECE7'}
                            strokeWidth={isTarget ? 1.8 : 1}
                            strokeDasharray={isTarget ? '6 5' : undefined}
                          />
                          <text
                            x={padX - 8}
                            y={y + 4}
                            textAnchor="end"
                            fontSize="11"
                            fill={isTarget ? '#9B7218' : '#6A7D72'}
                            fontWeight={isTarget ? 700 : 500}
                          >
                            {val}
                          </text>
                          {isTarget && (
                            <text
                              x={chartW - padX}
                              y={y - 6}
                              textAnchor="end"
                              fontSize="10"
                              fill="#9B7218"
                              fontWeight={700}
                            >
                              ★ 目标 {selectedMember.target} 杆
                            </text>
                          )}
                        </g>
                      );
                    })}

                    {selectedRounds.length > 1 && (
                      <polyline
                        fill="none"
                        stroke="#14533C"
                        strokeWidth="2.8"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        points={polylinePoints}
                      />
                    )}

                    {selectedRounds.map((r, idx) => {
                      const cx = xPos(idx, selectedRounds.length);
                      const cy = yPos(r.score);
                      const isPB = r.score <= selectedMember.pb;
                      return (
                        <g key={r.id}>
                          <circle
                            cx={cx}
                            cy={cy}
                            r={isPB ? 6.5 : 4.5}
                            fill={isPB ? '#C59B42' : '#0E3B2B'}
                            stroke="#FFFFFF"
                            strokeWidth="2"
                          />
                          <text
                            x={cx}
                            y={cy - 11}
                            textAnchor="middle"
                            fontSize="11"
                            fontWeight={700}
                            fill={isPB ? '#8E640C' : '#0E3B2B'}
                          >
                            {r.score}
                            {isPB ? ' PB' : ''}
                          </text>
                          <text
                            x={cx}
                            y={chartH - 5}
                            textAnchor="middle"
                            fontSize="10"
                            fill="#6A7D72"
                          >
                            {r.date.slice(5)}
                          </text>
                        </g>
                      );
                    })}
                  </svg>
                </div>
              ) : (
                <div className="mt-4 rounded-xl border border-dashed border-[#14533C]/20 bg-[#FAF9F4] p-6 text-center text-xs text-[#5B6E64]">
                  <p className="font-semibold text-[#0E3B2B]">
                    {selectedMember.name} 暂未录入 18 洞实战记录
                  </p>
                  <p className="mt-1">
                    {canEditSelected
                      ? '点击上方「记录下场成绩」，开启你的专属杆数进化曲线！'
                      : `可点击上方切换其他球友，或登录为 ${selectedMember.id.toUpperCase()} 后录入战绩。`}
                  </p>
                  {canEditSelected && (
                    <button
                      type="button"
                      onClick={() => openNewRoundForm(selectedMember.id as CoreMemberId)}
                      className="cursor-pointer mt-3 inline-flex items-center gap-1 rounded-lg bg-[#0E3B2B] px-3.5 py-1.5 text-xs font-bold text-[#E5C16C] hover:bg-[#14533C]"
                    >
                      <PlusCircle className="h-3.5 w-3.5" />
                      录入第一场成绩
                    </button>
                  )}
                </div>
              )}

              {/* Recent Round Table */}
              <div className="mt-4 space-y-2 border-t border-[#14533C]/10 pt-4">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold text-[#0E3B2B]">
                    {selectedMember.name} 的近期 18 洞实战流水（共 {selectedRounds.length} 场）
                  </h4>
                  {canEditSelected && (
                    <button
                      type="button"
                      onClick={() => openNewRoundForm(selectedMember.id as CoreMemberId)}
                      className="cursor-pointer text-[11px] font-bold text-[#14533C] hover:underline"
                    >
                      + 为 {selectedMember.id.toUpperCase()} 新增一场
                    </button>
                  )}
                </div>

                {selectedRounds.length > 0 ? (
                  <div className="space-y-2">
                    {[...selectedRounds].reverse().map((r) => {
                      const isOwnSynced = canEditSelected && syncedRoundIds.has(r.id);
                      return (
                        <div
                          key={r.id}
                          className="flex flex-col gap-1.5 rounded-xl bg-[#F9F8F3] px-3.5 py-2.5 text-xs sm:flex-row sm:items-center sm:justify-between"
                        >
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-mono-num font-bold text-[#0E3B2B]">{r.date}</span>
                              <span className="font-semibold text-[#1E3328]">{r.course}</span>
                              {r.score <= selectedMember.pb && (
                                <span className="rounded bg-[#C59B42] px-1.5 py-0.5 text-[10px] font-bold text-[#0E3B2B]">
                                  PB 最佳
                                </span>
                              )}
                            </div>
                            <p className="mt-0.5 text-[11px] text-[#5B6E64]">{stripScoreExtrasTags(r.note)}</p>
                          </div>
                          <div className="flex flex-wrap items-center gap-2 sm:justify-end sm:text-right">
                            <span className="font-mono-num text-[11px] text-[#5C7065]">
                              {r.front9}/{r.back9} · {r.pars}帕 {r.birdies}鸟{parseScoreExtrasFromNote(r.note).eagles > 0 ? ` ${parseScoreExtrasFromNote(r.note).eagles}鹰` : ''}{parseScoreExtrasFromNote(r.note).holeInOnes > 0 ? ` 一杆进洞×${parseScoreExtrasFromNote(r.note).holeInOnes}` : ''}
                            </span>
                            <span className="font-mono-num rounded-lg bg-[#0E3B2B] px-2.5 py-1 text-sm font-bold text-[#E5C16C]">
                              {r.score}
                            </span>
                            {canEditSelected && (
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => openEditRoundForm(r)}
                                  title="编辑本场"
                                  className="cursor-pointer inline-flex items-center gap-1 rounded-md border border-[#14533C]/20 bg-white px-2 py-1 text-[11px] font-semibold text-[#0E3B2B] hover:bg-[#E8F0EC]"
                                >
                                  <Pencil className="h-3 w-3" />
                                  编辑
                                </button>
                                {isOwnSynced && (
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteRound(r.id)}
                                    title="删除本场"
                                    className="cursor-pointer inline-flex items-center gap-1 rounded-md border border-rose-200 bg-rose-50 px-2 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-100"
                                  >
                                    <Trash2 className="h-3 w-3" />
                                    删除
                                  </button>
                                )}
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <p className="text-[11px] text-[#64786D]">暂无实战记录。</p>
                )}
              </div>
            </>
          )}
        </div>

        {/* Right: Squad Leaderboard (Clickable!) + 150-Ball Driving Range Log */}
        <div className="min-w-0 space-y-6 lg:col-span-5">
          {/* Squad Members */}
          <div
            id="squad-sec-leaderboard"
            className="scroll-mt-36 overflow-hidden rounded-2xl border border-[#14533C]/15 bg-white p-4 shadow-sm sm:p-5"
          >
            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-2 text-base font-bold text-[#0E3B2B]">
                <Trophy className="h-4 w-4 text-[#C59B42]" />
                7 位球友 PB 排行榜
              </h3>
              <span className="text-[11px] text-[#64786D]">点击球友查看曲线</span>
            </div>
            <div className="mt-3 space-y-2.5">
              {[...mergedMembers]
                .sort((a, b) => a.pb - b.pb)
                .map((m, i) => {
                  const isSelected = !isAllView && m.id === selectedMember.id;
                  const isLoggedMe = myMemberId === m.id;
                  const medals = club.awards.filter(h => h.ids.includes(m.id));
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setSelectedMemberId(m.id)}
                      className={`cursor-pointer w-full rounded-xl border p-3.5 text-left transition ${
                        isSelected
                          ? 'border-[#C59B42] bg-[#FAF7EE] shadow-sm'
                          : 'border-[#14533C]/12 bg-[#FCFBF8] hover:border-[#14533C]/35'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex min-w-0 items-start gap-2.5">
                          <span className="font-mono-num mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#0E3B2B] text-xs font-bold text-[#E5C16C]">
                            {i + 1}
                          </span>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5 text-sm font-bold text-[#14251D]">
                              <span>{m.name}</span>
                              {medals.length > 0 && (
                                <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] text-amber-900">
                                  🏅 {medals.length} · {medals[0].title}
                                </span>
                              )}
                              {m.id === 'adx' && (
                                <span className="rounded bg-[#C59B42] px-1.5 py-0.5 text-[10px] font-extrabold text-[#0E3B2B]">
                                  👑 队长
                                </span>
                              )}
                              {isLoggedMe && (
                                <span className="rounded bg-[#0E3B2B] px-1.5 py-0.5 text-[10px] font-bold text-[#E5C16C]">
                                  当前登录
                                </span>
                              )}
                              {m.isClaimed && !isLoggedMe && (
                                <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-800">
                                  已认领
                                </span>
                              )}
                              <span className="text-[11px] font-medium text-[#64786D]">
                                {m.role}
                              </span>
                            </div>
                            <div className="mt-0.5 text-[11px] text-[#5B6E64]">{m.motto}</div>
                            {(() => {
                              const mBag = resolveMemberBag(m.id, mergedBags);
                              const drv = findEquipmentItem('driver', mBag.driver);
                              const irn = findEquipmentItem('irons', mBag.irons);
                              const ptr = findEquipmentItem('putter', mBag.putter);
                              return (
                                <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[10px]">
                                  <span className="rounded bg-[#F3F1E8] px-1.5 py-0.5 font-semibold text-[#3C5045]">
                                    🪵 {drv.id === NONE_EQUIPMENT_ID ? '无' : `${drv.brand} ${drv.model}`}
                                  </span>
                                  <span className="rounded bg-[#F3F1E8] px-1.5 py-0.5 font-semibold text-[#3C5045]">
                                    ⚔️ {irn.id === NONE_EQUIPMENT_ID ? '无' : irn.model}
                                  </span>
                                  <span className="hidden rounded bg-[#F3F1E8] px-1.5 py-0.5 font-semibold text-[#3C5045] sm:inline">
                                    ⛳ {ptr.id === NONE_EQUIPMENT_ID ? '无' : ptr.model}
                                  </span>
                                  <span
                                    role="button"
                                    tabIndex={0}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      openBagFor(m.id as CoreMemberId);
                                    }}
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter' || e.key === ' ') {
                                        e.stopPropagation();
                                        openBagFor(m.id as CoreMemberId);
                                      }
                                    }}
                                    className="rounded bg-[#0E3B2B] px-2 py-0.5 font-bold text-[#E5C16C] hover:bg-[#14533C]"
                                  >
                                    🎒 装备库
                                  </span>
                                </div>
                              );
                            })()}
                          </div>
                        </div>
                        <div className="shrink-0 text-right">
                          <div className="font-mono-num text-base font-bold text-[#0E3B2B]">
                            PB {m.pb}
                          </div>
                          <div className="font-mono-num text-[10px] text-[#7A5913]">
                            目标 {m.target} · {m.roundCount}场
                          </div>
                        </div>
                      </div>

                      {(() => {
                        const cult = getMemberCultivation(m.id, m.pb);
                        if (!cult) return null;
                        return (
                          <div className="mt-2.5 rounded-lg border border-[#C59B42]/30 bg-gradient-to-r from-[#FAF7EE] via-[#FCFBF7] to-[#F4F8F5] px-2.5 py-2">
                            <div className="flex flex-wrap items-center justify-between gap-1 text-[11px]">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="font-bold text-[#0E3B2B]">
                                  {cult.skill.icon} {cult.skill.skillName}
                                </span>
                                <span className="rounded bg-[#0E3B2B] px-1.5 py-0.5 text-[9px] font-bold text-[#E5C16C]">
                                  {cult.stageLabel}
                                </span>
                              </div>
                              <span className="font-mono-num text-[10px] font-extrabold text-[#8E640C]">
                                功力 {cult.percent}%
                              </span>
                            </div>
                            <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#E5ECE7]">
                              <div
                                className={`h-full rounded-full transition-all duration-500 ${
                                  cult.stageNum >= 7
                                    ? 'bg-gradient-to-r from-[#C59B42] to-[#E5B84B]'
                                    : cult.stageNum >= 5
                                      ? 'bg-gradient-to-r from-[#14533C] to-[#C59B42]'
                                      : 'bg-[#14533C]'
                                }`}
                                style={{ width: `${cult.percent}%` }}
                              />
                            </div>
                            <div className="mt-1 flex flex-wrap items-center justify-between gap-1 text-[10px]">
                              <span className="text-[#4B6156]">{cult.skill.flavor}</span>
                              <span className="shrink-0 font-semibold text-[#8E640C]">
                                {cult.nextMilestoneText}
                              </span>
                            </div>
                          </div>
                        );
                      })()}
                    </button>
                  );
                })}
            </div>
          </div>

          {/* 150-Ball Driving Range Log */}
          <div
            id="squad-sec-range"
            className="scroll-mt-36 overflow-hidden rounded-2xl border border-[#14533C]/15 bg-white p-4 shadow-sm sm:p-5"
          >
            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-2 text-base font-bold text-[#0E3B2B]">
                <Calendar className="h-4 w-4 text-[#14533C]" />
                下班 150 颗球练习场打卡
              </h3>
              <span className="font-mono-num rounded-full bg-[#E8F0EC] px-2.5 py-0.5 text-xs font-bold text-[#0E3B2B]">
                近期累计 {totalRangeBalls} 颗
              </span>
            </div>
            <div className="mt-3 space-y-2">
              {allRangeLogs.slice(0, 6).map((log, i) => (
                <div
                  key={`${log.date}-${i}`}
                  className="flex items-start justify-between gap-2 rounded-xl bg-[#F6F4EC] px-3 py-2.5 text-xs"
                >
                  <div>
                    <div className="font-mono-num font-bold text-[#0E3B2B]">{log.date}</div>
                    <div className="mt-0.5 text-[#36493F]">{log.focus}</div>
                  </div>
                  <div className="shrink-0 text-right">
                    <span className="font-mono-num rounded bg-[#0E3B2B] px-2 py-0.5 text-[11px] font-bold text-[#E5C16C]">
                      {log.balls} 球
                    </span>
                    <div className="mt-1 text-[10px] text-[#5C7065]">{log.feeling}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
      {/* 7-Member Equipment Bag Modal */}
      <EquipmentBagModal
        isOpen={bagModalOpen}
        initialPlayerId={bagModalPlayerId}
        loggedInMemberId={myMemberId}
        memberStats={syncState.memberStats}
        avatarsMap={syncState.avatars as Record<string, Partial<CustomAvatarConfig>> | undefined}
        bagsMap={mergedBags}
        onClose={() => setBagModalOpen(false)}
        onSaved={handleBagSaved}
      />
    </section>
  );
}
