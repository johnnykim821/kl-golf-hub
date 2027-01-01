import { Badge, useReport, useViewed } from '../hooks/useNotices';
import { clubSignals, version } from '../utils/notices';
import { publicCards } from '../utils/mastersFinals';
import { useEffect, useMemo, useState } from 'react';
import { clubNews, recentMedals } from '../utils/clubNews';
import { ClubDirectory, ClubHome, readShortcuts, shortcutKey } from './ClubHome';
import { RangePanel } from './RangePanel';
import { ScoreDialog } from './ScoreDialog';
import type { ClubPage } from '../utils/clubNavigation';
import {
  ChevronDown,
  Trophy,
  TrendingDown,
  Users,
  Pencil,
  Trash2,
  Save,
} from 'lucide-react';
import {
  NONE_EQUIPMENT_ID,
  findEquipmentItem,
  resolveMemberBag,
} from '../data/equipmentCatalog';
import { WeeklyScoreDialog, type WeeklyDraft, type WeeklyScoreDialogProps } from './WeeklyScoreDialog';
import { archive, clubCards, matchesBooking, mergeUnifiedRounds, monday } from '../utils/club';
import { careerMedals, type MedalBook } from '../utils/careerMedals';
import {
  encodeScoreExtrasInNote,
  parseScoreExtrasFromNote,
  stripScoreExtrasTags,
} from '../utils/scoreExtras';
import { ClubPanels } from './ClubPanels';
import { ExtraControls, ExtraStatus, useExtraRounds } from './ExtraRounds';
import { SaturdaySkipControl, useSaturdaySkips } from './SaturdaySkips';
import { bookingCycle, roundTiming } from '../utils/bookingDates';
import { coursePars, useHoleScores } from '../utils/useHoleScores';
import { HoleScoreGrid } from './LiveScores';
import { SquadBookingPanel, weeklyPrefill } from './SquadBookingPanel';
import { FinalsArchive } from './FinalsArchive';
import { getMemberCultivation } from '../data/martialArts';
import type {
  AuthUser,
  ClubSyncState,
  CoreMemberId,
  RoundRecord,
  SquadData,
  SquadMember,
  StorageMode,
} from '../types';
import {
  getMedalBook,
  getRoundHoleHistory,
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
  ready?:boolean;
  page:ClubPage|'more';
  linkedWeek:string;
  onNavigate:(id:string)=>void;
  onLogout:()=>void;
  onScoreDraftChange: (dirty: boolean) => void;
  skippedSaturdays?: string[];
  schedule?: {
    extra: ReturnType<typeof useExtraRounds>;
    skips: ReturnType<typeof useSaturdaySkips>;
  };
  initialRoundHoles?: Record<string, number[]>;
  initialExpandedHoleRoundId?: string | null;
}

export function scheduledBookings(records: ClubSyncState['weeklyBookings'], extras: ReturnType<typeof useExtraRounds>['data']) {
    const rows = [...(records ?? [])];
    for (const game of extras?.rounds ?? []) {
      if (!game.teeTime) continue;
      const index = rows.findIndex(b=>b.playDate===game.date);
      const base = rows[index] ?? {playDate:game.date,courseName:'Bukit Jalil',bookingId:'',
        signups:{},sessionName:'Morning',selectedPartners:[],editStatus:'idle' as const,pax:3,requireBuggy:false};
      const updated = {
        ...base,
        teeTime: base.teeTime || game.teeTime,
        teeBox: base.teeBox || game.teeBox || '',
      };
      if (index<0) rows.push(updated);
      else rows[index]=updated;
    }
    return rows;
}

export function SquadSection({
  data,
  currentUser,
  syncState,
  storageMode,
  onOpenAuth,
  onRefreshState,
  ready=true, page='home', linkedWeek='', onNavigate, onLogout,
  onScoreDraftChange,
  skippedSaturdays, schedule,
  initialRoundHoles,
  initialExpandedHoleRoundId = null,
}: SquadSectionProps) {
  // Standalone previews can still supply their own local schedule.
  const localExtras = useExtraRounds(!schedule && ready && storageMode==='supabase');
  const localSkips = useSaturdaySkips(!schedule && ready && storageMode==='supabase', skippedSaturdays ?? []);
  const manager = schedule?.extra ?? localExtras;
  const skipManager = schedule?.skips ?? localSkips;
  const activeSkippedDays = skippedSaturdays ?? skipManager.days;
  const [clock, setClock] = useState(Date.now);
  const cycle = bookingCycle(clock,manager.data?.rounds);
  const bookings = useMemo(() => scheduledBookings(syncState.weeklyBookings, manager.data),
    [syncState.weeklyBookings,manager.data]);
  // The extra-round feed includes times only. Wait for the authoritative course
  // and roster before showing a newly registered external scorecard.
  const waitingForBooking = (day:string) => cycle.extras.some(g =>
    g.date===day && g.status==='manual' && g.teeTime &&
    !syncState.weeklyBookings?.some(b=>b.playDate===day && b.teeTime===g.teeTime));
  const missingBookings = cycle.scheduledDates.filter(waitingForBooking).join(',');
  useEffect(()=>{
    if (storageMode==='supabase' && missingBookings) void onRefreshState();
  },[missingBookings,storageMode,onRefreshState,manager.data]);
  useEffect(() => {
    // 除整分钟刷新外，精确到秒的开球时间也要及时开放交卡。
    const starts = bookings.map(b => roundTiming(b.playDate, b.teeTime).scoresOpenAt);
    let timer: number;
    function tick() {
      window.clearTimeout(timer);
      const now = Date.now();
      setClock(now);
      let delay = 60_000 - now % 60_000;
      for (const start of starts) {
        if (start > now) delay = Math.min(delay, start - now);
      }
      timer = window.setTimeout(tick, delay);
    }
    tick();
    window.addEventListener('focus', tick);
    document.addEventListener('visibilitychange', tick);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('focus', tick);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [bookings]);
  const [shortcuts, setShortcuts] = useState(() => readShortcuts(shortcutKey(currentUser)));
  const [chosenDate, setSelectedDate] = useState('');
  const myMemberId = currentUser?.squadMemberId ?? null;
  const isAdmin = myMemberId === 'jmh';
  const [selectedMemberId, setSelectedMemberId] = useState<string>(myMemberId ?? 'ALL');
  // Round add/edit form states
  const [showRoundForm, setShowRoundForm] = useState(false);
  const [editingRoundId, setEditingRoundId] = useState<string | null>(null);
  const [roundTargetMemberId, setRoundTargetMemberId] = useState<CoreMemberId>('jmh');
  const [roundDate, setRoundDate] = useState(() => cycle.today);
  const [course, setCourse] = useState('Bukit Jalil');
  const [front9, setFront9] = useState('46');
  const [back9, setBack9] = useState('46');
  const [pars, setPars] = useState('5');
  const [birdies, setBirdies] = useState('0');
  const [eagles, setEagles] = useState('0');
  const [holeInOnes, setHoleInOnes] = useState('0');
  const [note, setNote] = useState('');
  const [roundDirty, setRoundDirty] = useState(false);
  const [savingRound, setSavingRound] = useState(false);

  const [weeklyCard, setWeeklyCard] = useState<WeeklyScoreDialogProps['initial'] | null>(null);
  // PB / Target / Motto edit states (supports multi-member batch editing for JMH admin)
  const [showPbEditor, setShowPbEditor] = useState(false);
  const [pbTargetMemberId, setPbTargetMemberId] = useState<CoreMemberId>('jmh');
  const [pbDraftsByMember, setPbDraftsByMember] = useState<
    Partial<Record<CoreMemberId, { pb: string; target: string; motto: string }>>
  >({});
  const [savingPb, setSavingPb] = useState(false);

  const [feedback, setFeedback] = useState<string | null>(null);

  const flash = (msg: string, ms = 3500) => {
    setFeedback(msg);
    setTimeout(() => setFeedback(null), ms);
  };

  // Merge static seed rounds with synced cloud/local rounds (synced overrides by ID)
  const regularRounds = useMemo(() => {
    const byId = new Map<string, RoundRecord>();
    data.rounds.forEach((r) => byId.set(r.id, r));
    syncState.rounds.forEach((r) => byId.set(r.id, r));
    return Array.from(byId.values()).sort((a, b) => a.date.localeCompare(b.date));
  }, [data.rounds, syncState.rounds]);

  const memberIds = useMemo(() => data.members.map((m) => m.id), [data.members]);

  // Unified 18-hole rounds for Trends & PB: regular rounds (Saturday, extra rounds, arbitrary) + published Masters rounds
  const { rounds: allRounds, mastersIds: mastersRoundIds } = useMemo(
    () => mergeUnifiedRounds(regularRounds, syncState.masters2026?.scores ?? [], memberIds, cycle.today),
    [regularRounds, syncState.masters2026?.scores, memberIds, cycle.today],
  );

  const club = useMemo(() => archive(clubCards(
    regularRounds, syncState.weeklyBookings ?? [], syncState.masters2026?.scores ?? [],
    memberIds, cycle.today,
  ), monday(cycle.today)), [regularRounds, syncState.weeklyBookings, syncState.masters2026?.scores, memberIds, cycle.today]);

  const syncedRoundIds = useMemo(
    () => new Set(syncState.rounds.map((r) => r.id)),
    [syncState.rounds],
  );

  // Merge member baseline data with PB/Target/Motto overrides + best recorded official 18-hole round
  const mergedMembers: (SquadMember & { isClaimed: boolean; roundCount: number })[] = useMemo(() => {
    return data.members.map((m) => {
      const override = syncState.memberStats[m.id];
      const memberRounds = allRounds.filter((r) => r.playerId === m.id);
      const profilePb = override?.pb ?? m.pb;
      const bestRecorded = memberRounds.reduce(
        (best, r) => (r.score > 0 ? Math.min(best, r.score) : best),
        Infinity,
      );
      const effectivePb = Math.min(profilePb, bestRecorded);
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

  const [newsBook, setNewsBook] = useState<MedalBook>();
  const [roundHoles, setRoundHoles] = useState<Record<string, number[]>>(() => initialRoundHoles ?? {});
  const [expandedHoleRoundId, setExpandedHoleRoundId] = useState<string | null>(initialExpandedHoleRoundId);
  const trackableRoundIdsKey = useMemo(
    () =>
      regularRounds
        .filter((r) => Boolean(coursePars(r.course)))
        .map((r) => r.id)
        .sort()
        .join(','),
    [regularRounds],
  );
  useEffect(() => {
    if (!currentUser) {
      setRoundHoles({});
      setExpandedHoleRoundId(null);
      return;
    }
    if (page !== 'trends' || !ready || storageMode !== 'supabase' || !trackableRoundIdsKey) return;
    let active = true;
    const ids = trackableRoundIdsKey.split(',').filter(Boolean);
    getRoundHoleHistory(ids)
      .then((map) => {
        if (active) setRoundHoles(map);
      })
      .catch(() => {
        if (active) setRoundHoles({});
      });
    return () => {
      active = false;
    };
  }, [page, ready, storageMode, currentUser, trackableRoundIdsKey]);

  const holeDetailForRound = (r: RoundRecord): { strokes: number[]; pars: number[] } | null => {
    if (!currentUser || mastersRoundIds.has(r.id)) return null;
    const strokes = roundHoles[r.id];
    const pars = coursePars(r.course);
    if (!strokes || !pars || strokes.length !== 18) return null;
    const front = strokes.slice(0, 9).reduce((a, b) => a + b, 0);
    const back = strokes.slice(9, 18).reduce((a, b) => a + b, 0);
    if (front !== r.front9 || back !== r.back9) return null;
    return { strokes, pars };
  };
  const showNews = ready && page === 'home';
  useEffect(() => {
    if (!showNews || storageMode !== 'supabase') return;
    let active = true;
    getMedalBook(currentUser).then(result => {
      if (active) setNewsBook(result);
    }).catch(() => {
      if (active) setNewsBook(undefined);
    });
    return () => { active = false; };
  }, [showNews, storageMode, currentUser, syncState.rounds]);
  const medalStories = useMemo(() =>
    !showNews || (storageMode === 'supabase' && !newsBook) ? [] :
      recentMedals(mergedMembers, club.cards, cycle.today, syncState.masters2026?.scores ?? [], newsBook),
    [showNews, storageMode, newsBook, mergedMembers, club.cards, cycle.today, syncState.masters2026?.scores]);
  const knownSchedule = skippedSaturdays !== undefined || storageMode !== 'supabase' ||
    (skipManager.loaded && !skipManager.failed);
  const watching = ready && storageMode==='supabase' && !!currentUser && (page==='home'||page==='booking');
  const liveFor = useHoleScores(currentUser, bookings, cycle, activeSkippedDays, watching);
  const scoringBooking = weeklyCard?.fromBooking && bookings.find(b=>b.playDate===weeklyCard.date);
  const holeEditor = scoringBooking && myMemberId &&
    (scoringBooking.selectedPartners.includes(myMemberId) || (!scoringBooking.manualOnly && isAdmin) ||
      scoringBooking.signups[myMemberId]?.status==='in') && !activeSkippedDays.includes(scoringBooking.playDate)
    ? liveFor(scoringBooking.playDate) : undefined;
  const hasStarted = watching && bookings.some(b=>cycle.scheduledDates.includes(b.playDate) &&
    cycle.now >= roundTiming(b.playDate,b.teeTime).scoresOpenAt);
  useEffect(()=>{
    if (!hasStarted) return;
    // Official cards, including quick entries, still come from the regular club feed.
    const timer = window.setInterval(()=>{ if (!document.hidden) void onRefreshState(); },20000);
    return ()=>window.clearInterval(timer);
  },[hasStarted,onRefreshState]);
  useEffect(() => {
    if (page !== 'prediction' || !ready || storageMode !== 'supabase') return;
    const refresh = () => { if (!document.hidden) void onRefreshState(); };
    refresh();
    const timer = window.setInterval(refresh, 60000);
    return () => window.clearInterval(timer);
  }, [page,ready,storageMode,onRefreshState]);
  const news = showNews ? clubNews({
    cycle, bookings, skipped: activeSkippedDays, cards: club.cards, members: mergedMembers,
    finals: syncState.masters2026?.scores, medals: medalStories,
  }).filter(item => (knownSchedule || (item.kind !== 'weekly' && item.kind !== 'banter')) &&
    (!manager.failed || item.kind !== 'extra')) : [];

  const memberById = useMemo(() => {
    const map = new Map<string, (typeof mergedMembers)[number]>();
    mergedMembers.forEach((m) => map.set(m.id, m));
    return map;
  }, [mergedMembers]);

  const myProfile = useMemo(
    () => (myMemberId ? memberById.get(myMemberId) ?? null : null),
    [memberById, myMemberId],
  );

  const signals = ready && knownSchedule && (storageMode !== 'supabase' || (manager.data && !manager.failed))
    ? clubSignals(cycle, bookings, activeSkippedDays, club.cards, myMemberId) : undefined;
  const medalToken = useMemo(() => {
    if (!myProfile || (storageMode === 'supabase' && !newsBook)) return;
    const unlocked = careerMedals(myProfile, club.cards, newsBook?.members[myProfile.id], {
      members: mergedMembers, today:cycle.today, finals: publicCards(syncState.masters2026?.scores ?? []).scores,
      historyMap: newsBook?.members,
    }).filter(m => m.unlocked).map(m => m.id).sort();
    return version(unlocked);
  }, [myProfile, storageMode, newsBook, club.cards, mergedMembers, cycle.today, syncState.masters2026]);
  if (signals && medalToken) signals.versions['squad.trophies'] = medalToken;
  useReport(signals);
  useViewed(page === 'home' ? 'squad.booking' : '');
  const pending = (signals?.tasks ?? []).filter(task => task.admin === (page === 'more'));

  const isAllView = selectedMemberId === 'ALL';

  const selectedMember = useMemo(
    () => (isAllView ? mergedMembers[0] : memberById.get(selectedMemberId) || mergedMembers[0]),
    [isAllView, mergedMembers, memberById, selectedMemberId],
  );

  const selectedRounds = useMemo(
    () => (isAllView ? allRounds : allRounds.filter((r) => r.playerId === selectedMember.id)),
    [isAllView, allRounds, selectedMember.id],
  );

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
    setFeedback(null);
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
    setFeedback(null);
    setRoundDirty(false);
    setShowRoundForm(true);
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
        const beforeCtx = {
          members: mergedMembers,
          today: cycle.today,
          finals: syncState.masters2026?.scores,
          historyMap: book?.members,
        };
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
        const mergedRegularRounds = [...regularRounds.filter((r) => r.id !== nextRound.id), nextRound];
        const nextMembers = mergedMembers.map((m) => (m.id === target ? { ...m, pb: Math.min(m.pb, nextPb) } : m));
        const nextCards = clubCards(
          mergedRegularRounds,
          syncState.weeklyBookings ?? [],
          syncState.masters2026?.scores ?? [],
          nextMembers.map((m) => m.id),
          cycle.today,
        );
        const nextProfile = { ...profile, pb: Math.min(profile.pb, nextPb) };
        const afterCtx = {
          members: nextMembers,
          today: cycle.today,
          finals: syncState.masters2026?.scores,
          historyMap: book?.members,
        };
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
    const saved = weeklyCard?.saved;
    const live = draft.byHole ? liveFor(draft.date) : undefined;
    if (draft.byHole && (!live || live.pending || !weeklyCard?.fromBooking)) {
      throw new Error('请等待逐洞成绩同步后再提交。');
    }
    if (weeklyCard?.fromBooking) {
      const booking = bookings.find(b => b.playDate === draft.date);
      const extra = cycle.extras.find(g => g.date === draft.date);
      const current = weeklyPrefill(draft.date, booking);
      if (target !== myMemberId || draft.date !== weeklyCard.date || draft.course !== current.course.trim() ||
          current.note !== weeklyCard.note || !cycle.scheduledDates.includes(draft.date) ||
          (extra ? manager.failed || !['booked', 'manual'].includes(extra.status)
            : !knownSchedule || activeSkippedDays.includes(draft.date))) {
        throw new Error('球局或阵容已变更，请重新打开详情核对。');
      }
      const existing = club.cards.filter(c => c.playerId === target && matchesBooking(c, booking ?? {
        playDate: draft.date, courseName: current.course,
      }));
      if (existing.length > 1 || existing[0]?.id !== saved?.id) {
        throw new Error('本场成绩已变更，请重新打开详情核对。');
      }
    }
    const eaglesCount = Number(draft.eagles) || 0;
    const hioCount = Number(draft.holeInOnes) || 0;
    const message = await persistRound(target, {
      id: saved?.id, date: draft.date, course: draft.course,
      note: live ? draft.note : encodeScoreExtrasInNote(draft.note, { eagles: eaglesCount, holeInOnes: hioCount }),
      live: live && {slot:live.slot, strokes:live.strokes, token:live.token},
      front9: Number(draft.front), back9: Number(draft.back),
      pars: Number(draft.pars), birdies: Number(draft.birdies), putts: saved?.putts ?? 34,
    });
    void live?.refresh();
    flash(`${draft.date} · ${message}`, 7000);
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
        date: roundDate || cycle.today,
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

  function closeRound() {
    if (savingRound || (roundDirty && !window.confirm('放弃未保存的成绩修改？'))) return;
    setShowRoundForm(false);
    setEditingRoundId(null);
  }

  function closePb() {
    if (savingPb || (dirtyPbIds.length && !window.confirm('放弃未保存的档案修改？'))) return;
    setPbDraftsByMember({});
    setShowPbEditor(false);
  }

  function scorePrefill(date: string) {
    const booking = activeSkippedDays.includes(date) ? undefined : bookings.find(b => b.playDate === date);
    return weeklyPrefill(date, booking);
  }

  function open(id:string, bookingDate = cycle.defaultSat) {
    if (!ready && ['score','pb'].includes(id)) return flash('请等球局数据同步后再试。');
    if (id==='score') {
      if (!currentUser) return onOpenAuth('login');
      if (!myMemberId) return flash('仅核心球友可以录成绩。');
      return setWeeklyCard(scorePrefill(cycle.today));
    }
    if (id==='pb') return openPbEditor(myMemberId ?? undefined);
    if (id==='booking') setSelectedDate(bookingDate);

    onNavigate(id);
  }

  const bookingPanel = (date:string) => {
    if (waitingForBooking(date)) return <div key={date} role="status" className="p-3 text-sm text-[#536759]">
      {date} · 正在同步球场与阵容
      <button type="button" className="ml-3 underline" onClick={()=>void onRefreshState()}>刷新</button>
    </div>;
    const isSkippedSat = activeSkippedDays.includes(cycle.defaultSat);
    const scheduleReady = cycle.extras.some(g => g.date === date) ? !manager.failed : knownSchedule;
    return (
        <SquadBookingPanel
          key={date} cycle={cycle} chosenDate={date}
          live={liveFor(date)}
          compact={page==='home'} open={id => open(id, date)}
          isSkippedSaturday={isSkippedSat}
          onResumeSaturday={isAdmin && storageMode==='supabase' ? async () => {
            try {
              await skipManager.load({ action: 'resume', date });
              flash(`✅ 已恢复 ${date.slice(5)} 周六球局`);
            } catch (err) {
              flash(err instanceof Error ? err.message : '恢复失败，请刷新核对');
            }
          } : undefined}
          cards={club.cards}
          onScore={page === 'booking' && scheduleReady ? (booking, saved) => {
            setWeeklyCard({ ...weeklyPrefill(booking.playDate, booking), fromBooking: true, saved });
          } : undefined}
          setSelectedDate={setSelectedDate}
          members={mergedMembers}
          weeklyBookings={bookings}
          eventCheers={syncState.eventCheers ?? []}
          currentUser={currentUser}
          storageMode={storageMode}
          onOpenAuth={onOpenAuth}
          onRefreshState={async () => {
            await Promise.all([
              onRefreshState(),
              storageMode === 'supabase' ? manager.load() : Promise.resolve(),
            ]);
          }}
          onFlash={flash}
        />
    );
  };
  const homeBookings = page==='home' && ready && cycle.scheduledDates.map(date=>{
    const game=cycle.extras.find(g=>g.date===date);
    return game ? <div key={game.id} className={isAdmin ? 'pb-3' : undefined}>
      {bookingPanel(date)}
      <ExtraStatus game={game} manager={manager} admin={isAdmin} flash={flash}
        onCancelled={onRefreshState}
        external={game.status==='manual' && !!game.teeTime && bookings.some(b=>b.playDate===date && b.manualOnly)}/>
    </div> : bookingPanel(date);
  });
  return (
    <section id="club-start" className="space-y-3">
      {(page === 'home' || page === 'more') && pending.length > 0 && (
        <section aria-label={page === 'more' ? '管理员待办' : '我的待办'} className="mx-auto max-w-4xl rounded-xl border border-amber-200 bg-amber-50 px-3">
          {pending.map(task =>
            <button type="button" key={task.date + task.label} onClick={()=>open('booking',task.date)}
              className="flex min-h-11 w-full items-center gap-2 text-left text-sm font-semibold text-[#0E3B2B]">
              <Badge count={1}/>{page === 'more' && '管理 · '}{task.date.slice(5)}　{task.label}
              <span className="ml-auto text-xs text-[#765722]">查看球局 ›</span>
            </button>)}
        </section>
      )}
      {page==='home' && <ClubHome user={currentUser} profile={myProfile} open={open} club={club} cycle={cycle}
        selected={shortcuts} onSelect={setShortcuts} news={news} ready={ready}>
        {ready && isAdmin ? (
          <section aria-label="球局安排" className="rounded-2xl border border-[#0E3B2B]/10 bg-white shadow-xs">
            <ExtraControls
              manager={manager}
              cycle={cycle}
              flash={flash}
              extraAction={
                <SaturdaySkipControl
                  manager={skipManager}
                  cycle={cycle}
                  weeklyBookings={bookings}
                  flash={flash}
                />
              }
            />
            <div className="divide-y divide-[#0E3B2B]/10">{homeBookings}</div>
          </section>
        ) : homeBookings}
      </ClubHome>}
      {page==='booking' && ready && <div id="squad-sec-booking">{bookingPanel(chosenDate || cycle.defaultSat)}</div>}
      <ClubDirectory selected={shortcuts} page={page} user={currentUser} profile={myProfile} open={open}
        onLogin={()=>onOpenAuth('login')} onLogout={onLogout}/>
      <ClubPanels user={currentUser} members={mergedMembers} state={syncState} club={club} cycle={cycle}
        predictionSource={{
          bookings, schedule: {extras:cycle.extras, skipped:activeSkippedDays},
          ready: ready && knownSchedule && (storageMode !== 'supabase' || !!manager.data),
          failed: manager.failed || (skippedSaturdays === undefined && skipManager.failed),
          refresh: () => {
            if (storageMode !== 'supabase') return;
            void onRefreshState();
            void manager.load();
            if (skippedSaturdays === undefined) void skipManager.load();
          },
        }}
        active={page} linkedWeek={linkedWeek} onLogin={() => onOpenAuth('login')} open={open}/>
      {page==='finals' && ready && <FinalsArchive state={syncState.masters2026} retry={onRefreshState}/>}
      {feedback && !showPbEditor && !showRoundForm && <p role="status" className="pointer-events-none fixed inset-x-4 top-20 z-50 mx-auto max-w-md rounded-xl bg-[#0E3B2B] p-3 text-center text-sm text-white shadow-lg">{feedback}</p>}
        {/* Personal / Admin PB / Target / Motto Editor */}
        {showPbEditor && myProfile && (
          <ScoreDialog title="编辑档案与 PB" busy={savingPb} onDismiss={closePb}>
          <form data-update-draft="" onSubmit={handleSavePb} className="space-y-3 py-3">
            {feedback && <p role="status">{feedback}</p>}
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

            <div className="grid grid-cols-2 gap-3">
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
              <div className="col-span-2">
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
                onClick={closePb}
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
          </ScoreDialog>
        )}

        {showRoundForm && myMemberId && (
          <ScoreDialog title={editingRoundId?'修改下场记录':'录入下场成绩'} busy={savingRound} onDismiss={closeRound}>
          <form id="squad-round-form" data-update-draft="" onChange={()=>setRoundDirty(true)} onSubmit={handleSaveRound} className="space-y-3 py-3">
            {feedback && <p role="status">{feedback}</p>}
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

            <div className="grid grid-cols-2 gap-3">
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
              <div className="min-w-0">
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
                  onClick={closeRound}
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
          </ScoreDialog>
        )}
        {weeklyCard && myMemberId && (
          <WeeklyScoreDialog
            initial={weeklyCard}
            holes={holeEditor}
            prefill={scorePrefill}
            initialTarget={myMemberId}
            targets={isAdmin && !weeklyCard.fromBooking ? mergedMembers.map((m) => m.id as CoreMemberId) : [myMemberId]}
            onSave={saveWeeklyScore}
            onClose={() => setWeeklyCard(null)}
            onScoreDraftChange={onScoreDraftChange}
          />
        )}
      {page==='trends' && (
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
                </div>

                {allRounds.length > 0 ? (
                  <div className="space-y-2">
                    {[...allRounds].reverse().map((r) => {
                      const player = memberById.get(r.playerId);
                      const isMastersRound = mastersRoundIds.has(r.id);
                      const isMine = Boolean(myMemberId && r.playerId === myMemberId);
                      const canManageRound = !isMastersRound && Boolean(myMemberId && (isAdmin || isMine));
                      const canDeleteRound = canManageRound && syncedRoundIds.has(r.id);
                      const isPbRound = player ? r.score <= player.pb : false;
                      const holeDetail = holeDetailForRound(r);
                      const showHoleDetail = Boolean(holeDetail && expandedHoleRoundId === r.id);
                      return (
                        <div
                          key={r.id}
                          className="rounded-xl bg-[#F9F8F3] px-3.5 py-2.5 text-xs"
                        >
                          <div className="flex flex-col gap-1.5 sm:flex-row sm:items-center sm:justify-between">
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
                                {isMastersRound && (
                                  <span className="rounded bg-[#0E3B2B] px-1.5 py-0.5 text-[10px] font-bold text-[#E5C16C]">
                                    年终总决赛
                                  </span>
                                )}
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
                              {holeDetail && (
                                <button
                                  type="button"
                                  aria-expanded={showHoleDetail}
                                  onClick={() => setExpandedHoleRoundId(showHoleDetail ? null : r.id)}
                                  className={`cursor-pointer inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-semibold transition ${
                                    showHoleDetail
                                      ? 'border-[#C59B42] bg-[#FCF8EB] text-[#0E3B2B]'
                                      : 'border-[#14533C]/20 bg-white text-[#0E3B2B] hover:bg-[#E8F0EC]'
                                  }`}
                                >
                                  18洞明细
                                  <ChevronDown className={`h-3 w-3 transition-transform ${showHoleDetail ? 'rotate-180' : ''}`} />
                                </button>
                              )}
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
                          {showHoleDetail && holeDetail && (
                            <div className="mt-2.5 rounded-xl border border-green-950/10 bg-white p-2.5 text-[#0E3B2B]">
                              <div className="flex flex-wrap items-center justify-between gap-1 text-[11px] font-semibold">
                                <span>{r.playerId.toUpperCase()} · {r.course}</span>
                                <span className="tabular-nums">前九 {r.front9}　后九 {r.back9}　总杆 {r.score}</span>
                              </div>
                              <HoleScoreGrid strokes={holeDetail.strokes} pars={holeDetail.pars} />
                            </div>
                          )}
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
                </div>
              )}

              {/* Recent Round Table */}
              <div className="mt-4 space-y-2 border-t border-[#14533C]/10 pt-4">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold text-[#0E3B2B]">
                    {selectedMember.name} 的近期 18 洞实战流水（共 {selectedRounds.length} 场）
                  </h4>
                </div>

                {selectedRounds.length > 0 ? (
                  <div className="space-y-2">
                    {[...selectedRounds].reverse().map((r) => {
                      const isMastersRound = mastersRoundIds.has(r.id);
                      const isOwnSynced = canEditSelected && !isMastersRound && syncedRoundIds.has(r.id);
                      const holeDetail = holeDetailForRound(r);
                      const showHoleDetail = Boolean(holeDetail && expandedHoleRoundId === r.id);
                      return (
                        <div
                          key={r.id}
                          className="rounded-xl bg-[#F9F8F3] px-3.5 py-2.5 text-xs"
                        >
                          <div className="flex flex-col gap-1.5 sm:flex-row sm:items-center sm:justify-between">
                            <div>
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-mono-num font-bold text-[#0E3B2B]">{r.date}</span>
                                <span className="font-semibold text-[#1E3328]">{r.course}</span>
                                {isMastersRound && (
                                  <span className="rounded bg-[#0E3B2B] px-1.5 py-0.5 text-[10px] font-bold text-[#E5C16C]">
                                    年终总决赛
                                  </span>
                                )}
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
                              {holeDetail && (
                                <button
                                  type="button"
                                  aria-expanded={showHoleDetail}
                                  onClick={() => setExpandedHoleRoundId(showHoleDetail ? null : r.id)}
                                  className={`cursor-pointer inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-semibold transition ${
                                    showHoleDetail
                                      ? 'border-[#C59B42] bg-[#FCF8EB] text-[#0E3B2B]'
                                      : 'border-[#14533C]/20 bg-white text-[#0E3B2B] hover:bg-[#E8F0EC]'
                                  }`}
                                >
                                  18洞明细
                                  <ChevronDown className={`h-3 w-3 transition-transform ${showHoleDetail ? 'rotate-180' : ''}`} />
                                </button>
                              )}
                              {canEditSelected && !isMastersRound && (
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
                          {showHoleDetail && holeDetail && (
                            <div className="mt-2.5 rounded-xl border border-green-950/10 bg-white p-2.5 text-[#0E3B2B]">
                              <div className="flex flex-wrap items-center justify-between gap-1 text-[11px] font-semibold">
                                <span>{r.playerId.toUpperCase()} · {r.course}</span>
                                <span className="tabular-nums">前九 {r.front9}　后九 {r.back9}　总杆 {r.score}</span>
                              </div>
                              <HoleScoreGrid strokes={holeDetail.strokes} pars={holeDetail.pars} />
                            </div>
                          )}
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

      )}
      {page==='leaderboard' && (
          <div
            id="squad-sec-leaderboard"
            className="scroll-mt-36 overflow-hidden rounded-2xl border border-[#14533C]/15 bg-white p-4 shadow-sm sm:p-5"
          >
            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-2 text-base font-bold text-[#0E3B2B]">
                <Trophy className="h-4 w-4 text-[#C59B42]" />
                7 位球友 PB 排行榜
              </h3>
            </div>
            <div className="mt-3 space-y-2.5">
              {[...mergedMembers]
                .sort((a, b) => a.pb - b.pb)
                .map((m, i) => {
                  const cult = getMemberCultivation(m.id, m.pb);
                  const medals = club.awards.filter(h=>h.ids.includes(m.id));
                  const bag = resolveMemberBag(m.id, syncState.bags);
                  const driver = findEquipmentItem('driver',bag.driver);
                  return <div key={m.id} className="rounded-xl border border-green-950/10 bg-[#FCFBF8]">
                    <div className="flex min-h-16 w-full items-center gap-2 rounded-xl px-3 text-sm">
                      <b className="grid size-7 shrink-0 place-items-center rounded-full bg-[#0E3B2B] text-[#E5C16C]">{i+1}</b>
                      <span className="min-w-0 flex-1">
                        <b>{m.name}{m.id===myMemberId?' · 我':''}</b>
                        <span className="block text-xs text-[#52695D]">目标 {m.target} · {m.roundCount} 场</span>
                      </span>
                      <b className="shrink-0 text-[#0E3B2B]">PB {m.pb}</b>
                    </div>
                    <details className="border-t border-green-950/10 px-3 text-xs text-[#52695D]">
                      <summary className="cursor-pointer py-2.5">{cult?.stageLabel} · 球友资料与装备</summary>
                      <p>{m.role} · {m.motto}</p>
                      {medals.length>0 && <p className="mt-1">{medals.length} 项荣誉 · {medals[0].title}</p>}
                      {cult && <div className="mt-2 rounded-lg bg-[#FAF7EE] p-2">
                        <b>{cult.skill.icon} {cult.skill.skillName} · 功力 {cult.percent}%</b>
                        <p>{cult.skill.flavor} · {cult.nextMilestoneText}</p>
                      </div>}
                      {driver.id !== NONE_EQUIPMENT_ID && (
                        <p className="py-3 font-bold text-[#0E3B2B]">一号木 · {driver.brand} {driver.model}</p>
                      )}
                    </details>
                  </div>;
                })}
            </div>
          </div>

      )}
      {page === 'range' && (
        <RangePanel
          key={currentUser?.id ?? 'guest'}
          user={currentUser}
          today={cycle.today}
          onLogin={() => onOpenAuth('login')}
        />
      )}
    </section>
  );
}
