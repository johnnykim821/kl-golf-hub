import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  BarChart3,
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Crown,
  EyeOff,
  Flame,
  Handshake,
  Loader2,
  Lock,
  Medal,
  Plus,
  RefreshCw,
  RotateCcw,
  Scale,
  Sparkles,
  Trophy,
  Users,
  Vote,
  X,
} from 'lucide-react';
import type {
  AuthUser,
  BookingRsvpStatus,
  CoreMemberId,
  EventCheerEntry,
  MastersBallot,
  MastersPublicState,
  SquadMember,
} from '../types';
import {
  MASTERS_MAX_PREFERRED_PAIRS,
  REQUIRED_MASTERS_HANDICAP_IDS,
  computeMastersLockInfo,
  countFilledMastersHandicaps,
  fetchMyMastersBallot,
  getMastersBallotMissingSummary,
  isMastersBallotComplete,
  saveMastersRsvp,
  submitMastersBallot,
} from '../services/golfBackend';
import { MastersScoreboardPanel } from './MastersScoreboardPanel';
import { MastersBettingPanel } from './MastersBettingPanel';
import {
  EventCheersPanel,
  type CheerParticipantStatus,
} from './EventCheersPanel';

interface MastersTournamentPanelProps {
  members: (SquadMember & { isClaimed: boolean; roundCount: number })[];
  mastersState?: MastersPublicState;
  eventCheers: EventCheerEntry[];
  currentUser: AuthUser | null;
  onOpenAuth: (mode: 'login' | 'register') => void;
  onRefreshState: () => Promise<void>;
  onFlash: (msg: string) => void;
  onBallotUpdated?: (ballot: MastersBallot | null) => void;
}

type VoteTabId = 'dates' | 'formats' | 'handicaps' | 'pairings' | 'summary' | 'scores';

const MASTERS_DATE_OPTIONS = [
  { id: '2026-12-25', label: '12/25', full: '2026-12-25', day: '周五', tag: '圣诞节' },
  { id: '2026-12-26', label: '12/26', full: '2026-12-26', day: '周六', tag: '圣诞周末' },
  { id: '2027-01-01', label: '01/01', full: '2027-01-01', day: '周五', tag: '元旦' },
  { id: '2027-01-02', label: '01/02', full: '2027-01-02', day: '周六', tag: '元旦周末' },
  { id: '2027-01-09', label: '01/09', full: '2027-01-09', day: '周六', tag: '新年次周' },
] as const;

const MASTERS_FORMAT_OPTIONS = [
  {
    id: 'net-stroke',
    name: '个人让杆比杆赛',
    en: 'Net Stroke Play',
    category: '个人赛',
    needsHandicap: true,
    needsPairing: false,
    desc: '按匿名投票确定的让杆计算 18 洞净杆，净杆最低者披上绿夹克！',
  },
  {
    id: 'scramble-2',
    name: '两人最佳球位分组赛',
    en: '2-Man Scramble',
    category: '分组赛',
    needsHandicap: false,
    needsPairing: true,
    desc: '两两一伙，每杆都选队内最好球位继续打，最容易狂抓小鸟、氛围最嗨！',
  },
  {
    id: 'best-ball-2',
    name: '两人最佳成绩分组赛',
    en: '2-Man Best Ball',
    category: '分组赛',
    needsHandicap: true,
    needsPairing: true,
    desc: '两两一伙各自完赛，每洞取队内更好的一杆（可带让杆）计分，个人团队兼顾！',
  },
  {
    id: 'combo-dual',
    name: '个人 + 分组双轨赛',
    en: 'Individual + Team Combo',
    category: '混合赛',
    needsHandicap: true,
    needsPairing: true,
    desc: '一轮 18 洞同时决出「个人净杆冠军」与「最佳双人搭档」，双倍悬念！',
  },
  {
    id: 'skins',
    name: '逐洞抓皮赛',
    en: 'Skins Game',
    category: '个人赛',
    needsHandicap: true,
    needsPairing: false,
    desc: '每洞设 1 张皮，净杆独赢收皮，打平滚存至下一洞加倍刺激，悬念留到第 18 洞！',
  },
  {
    id: 'stableford',
    name: '史特伯福德积分赛',
    en: 'Modified Stableford',
    category: '个人赛',
    needsHandicap: true,
    needsPairing: false,
    desc: '帕/鸟/柏忌换积分，偶发爆洞不至于满盘皆输，鼓励大胆攻果岭！',
  },
  {
    id: 'match-play',
    name: '净杆比洞擂台赛',
    en: 'Match Play',
    category: '对抗赛',
    needsHandicap: true,
    needsPairing: false,
    desc: '按净杆逐洞 PK 胜负，输一洞只计一洞、下洞重来，对抗感拉满！',
  },
  {
    id: 'vegas-wolf',
    name: '拉斯维加斯 / 狼王赛',
    en: 'Vegas / Wolf',
    category: '趣味分组',
    needsHandicap: false,
    needsPairing: true,
    desc: '每洞动态选队友或单挑翻倍计分，策略与节目效果直接拉满！',
  },
] as const;

const FORMAT_META_BY_ID: Record<string, (typeof MASTERS_FORMAT_OPTIONS)[number]> =
  Object.fromEntries(MASTERS_FORMAT_OPTIONS.map((f) => [f.id, f]));

const HANDICAP_CONFIG: {
  memberId: CoreMemberId;
  fixed?: number;
  options: number[];
  note: string;
}[] = [
  { memberId: 'adx', fixed: 0, options: [0], note: '实力榜头号种子 · 基准 0 杆' },
  { memberId: 'jhm', options: [0, 1, 2], note: '二当家微调档（0 / 1 / 2 杆）' },
  { memberId: 'jmh', options: [5, 10, 15], note: '破九冲刺档（5 / 10 / 15 杆）' },
  { memberId: 'csl', options: [5, 10, 15], note: '中坚战将档（5 / 10 / 15 杆）' },
  { memberId: 'clt', options: [5, 10, 15], note: '短杆奇兵档（5 / 10 / 15 杆）' },
  { memberId: 'lmz', options: [15, 20, 25], note: '暴力黑马档（15 / 20 / 25 杆）' },
  { memberId: 'lj', options: [25, 30, 35], note: '快乐冲冠档（25 / 30 / 35 杆）' },
];

const PAIRING_STRATEGY_OPTIONS = [
  {
    id: 'snake-balanced',
    name: '蛇形强弱均衡配对',
    desc: '按 PB 实力首尾搭档（如头名带后排），每组实力最接近、悬念最大',
  },
  {
    id: 'live-draw',
    name: '发球台现场抽签盲盒',
    desc: '比赛当天第一洞发球台现场抽扑克牌定搭档，全凭手气与缘分',
  },
  {
    id: 'rivalry-fun',
    name: '热门 CP 投票配对',
    desc: '直接按下方匿名投票得票最高的两两搭档组合来分组，节目效果拉满',
  },
  {
    id: 'tier-matched',
    name: '实力相近同档搭伙',
    desc: '前排强强联手拼极致低杆，后排默契搭档冲净杆黑马',
  },
] as const;

const ALL_CORE_IDS: CoreMemberId[] = ['adx', 'jhm', 'jmh', 'csl', 'clt', 'lmz', 'lj'];
const SNAKE_STRONG_IDS: CoreMemberId[] = ['adx', 'jhm', 'jmh'];
const SNAKE_OTHER_IDS: CoreMemberId[] = ['csl', 'clt', 'lmz', 'lj'];

function isValidSnakeBalancedPair(pairKey: string): boolean {
  const [a, b] = pairKey.split('+') as [CoreMemberId | undefined, CoreMemberId | undefined];
  if (!a || !b) return false;
  const aStrong = SNAKE_STRONG_IDS.includes(a);
  const bStrong = SNAKE_STRONG_IDS.includes(b);
  return aStrong !== bStrong;
}

const EMPTY_BALLOT: MastersBallot = {
  dates: [],
  formats: [],
  handicaps: {},
  pairingStrategy: '',
  preferredPairs: [],
};

const EMPTY_MASTERS_STATE: MastersPublicState = {
  eventId: 'masters-2026',
  signups: {},
  tally: {
    totalVoters: 0,
    dateCounts: {},
    formatCounts: {},
    handicapCounts: {},
    pairingStrategyCounts: {},
    pairCounts: {},
  },
};

const RSVP_STYLE: Record<
  BookingRsvpStatus,
  { label: string; short: string; activeClass: string; badgeClass: string }
> = {
  in: {
    label: '🏆 确认参赛',
    short: '参赛',
    activeClass: 'bg-[#0E3B2B] text-[#E5C16C] border-[#0E3B2B]',
    badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  },
  maybe: {
    label: '🤔 待定',
    short: '待定',
    activeClass: 'bg-amber-500 text-white border-amber-500',
    badgeClass: 'bg-amber-100 text-amber-800 border-amber-200',
  },
  out: {
    label: '🙅 遗憾缺席',
    short: '缺席',
    activeClass: 'bg-stone-600 text-white border-stone-600',
    badgeClass: 'bg-stone-100 text-stone-500 border-stone-200',
  },
};

function canonicalPair(a: CoreMemberId, b: CoreMemberId): string {
  return a < b ? `${a}+${b}` : `${b}+${a}`;
}

function formatPairLabel(pairKey: string): string {
  const [a, b] = pairKey.split('+');
  if (!a || !b) return pairKey.toUpperCase();
  return `${a.toUpperCase()} + ${b.toUpperCase()}`;
}

export function MastersTournamentPanel({
  members,
  mastersState,
  eventCheers,
  currentUser,
  onOpenAuth,
  onRefreshState,
  onFlash,
  onBallotUpdated,
}: MastersTournamentPanelProps) {
  const state = mastersState ?? EMPTY_MASTERS_STATE;
  const myMemberId = currentUser?.squadMemberId ?? null;
  const isAdmin = myMemberId === 'jmh';
  const mySignupStatus = myMemberId ? state.signups[myMemberId]?.status ?? null : null;
  const isParticipant = mySignupStatus === 'in';
  const isCoreAbsent = Boolean(myMemberId && mySignupStatus === 'out');
  const lockInfo = useMemo(
    () => state.lockInfo ?? computeMastersLockInfo(state),
    [state],
  );
  const isVotingLocked = lockInfo.isLocked;

  const [activeTab, setActiveTab] = useState<VoteTabId>('summary');
  const [savingRsvpKey, setSavingRsvpKey] = useState<string | null>(null);
  const [refreshingMasters, setRefreshingMasters] = useState(false);
  const [copiedSummary, setCopiedSummary] = useState(false);

  // My anonymous ballot draft (only loaded for self; nobody else can read it)
  const [draft, setDraft] = useState<MastersBallot>(EMPTY_BALLOT);
  const [loadedBallot, setLoadedBallot] = useState<MastersBallot | null>(null);
  const [isEditingVote, setIsEditingVote] = useState(false);
  const [hasUnsavedVote, setHasUnsavedVote] = useState(false);
  const [submittingVote, setSubmittingVote] = useState(false);

  // Pair builder state for 2-player team recommendations
  const [pairPickA, setPairPickA] = useState<CoreMemberId | ''>('');
  const [pairPickB, setPairPickB] = useState<CoreMemberId | ''>('');

  useEffect(() => {
    let active = true;
    if (!myMemberId) {
      setDraft(EMPTY_BALLOT);
      setLoadedBallot(null);
      setIsEditingVote(false);
      setHasUnsavedVote(false);
      setActiveTab((prev) => (prev === 'scores' ? 'scores' : 'summary'));
      onBallotUpdated?.(null);
      return;
    }
    void fetchMyMastersBallot().then((ballot) => {
      if (!active) return;
      onBallotUpdated?.(ballot);
      if (ballot) {
        const normalized: MastersBallot = {
          dates: (ballot.dates ?? []).slice(0, 1),
          formats: (ballot.formats ?? []).slice(0, 1),
          handicaps: ballot.handicaps ?? {},
          pairingStrategy: ballot.pairingStrategy ?? '',
          preferredPairs: (ballot.preferredPairs ?? []).slice(0, MASTERS_MAX_PREFERRED_PAIRS),
          updatedAt: ballot.updatedAt,
        };
        setDraft(normalized);
        setLoadedBallot(ballot);
        if (isMastersBallotComplete(normalized)) {
          setIsEditingVote(false);
          setActiveTab((prev) => (prev === 'scores' ? 'scores' : 'summary'));
        } else {
          // Previously submitted without completing mandatory handicaps or pairing strategy — force reopen & jump straight to first missing step!
          const missing = getMastersBallotMissingSummary(normalized);
          setIsEditingVote(true);
          const nextTab: VoteTabId = missing.missingDate
            ? 'dates'
            : missing.missingFormat
              ? 'formats'
              : missing.missingHandicapsCount > 0
                ? 'handicaps'
                : 'pairings';
          setActiveTab((prev) => (prev === 'scores' ? 'scores' : nextTab));
          const missingLabels: string[] = [];
          if (missing.missingHandicapsCount > 0) missingLabels.push('「③ 个人赛 7 人让杆」');
          if (missing.missingPairingStrategy) missingLabels.push('「④ 分组赛分队方式」');
          onFlash(
            `⚠️ 你的总决赛投票尚未完成：还差 ${missingLabels.join(' 与 ') || '必投项'} 未完成，请补投后重新提交才算完成！`,
          );
        }
      } else {
        setDraft(EMPTY_BALLOT);
        setLoadedBallot(null);
        setIsEditingVote(false);
        setActiveTab((prev) => (prev === 'scores' ? 'scores' : 'dates'));
      }
      setHasUnsavedVote(false);
    });
    return () => {
      active = false;
    };
  }, [myMemberId]);

  const handleRefreshMasters = async () => {
    setRefreshingMasters(true);
    try {
      await onRefreshState();
      if (myMemberId && !hasUnsavedVote) {
        const ballot = await fetchMyMastersBallot();
        onBallotUpdated?.(ballot);
        if (ballot) {
          const normalized: MastersBallot = {
            dates: (ballot.dates ?? []).slice(0, 1),
            formats: (ballot.formats ?? []).slice(0, 1),
            handicaps: ballot.handicaps ?? {},
            pairingStrategy: ballot.pairingStrategy ?? '',
            preferredPairs: (ballot.preferredPairs ?? []).slice(0, MASTERS_MAX_PREFERRED_PAIRS),
            updatedAt: ballot.updatedAt,
          };
          setDraft(normalized);
          setLoadedBallot(ballot);
          if (!isMastersBallotComplete(normalized)) {
            const missing = getMastersBallotMissingSummary(normalized);
            setIsEditingVote(true);
            const nextTab: VoteTabId = missing.missingDate
              ? 'dates'
              : missing.missingFormat
                ? 'formats'
                : missing.missingHandicapsCount > 0
                  ? 'handicaps'
                  : 'pairings';
            setActiveTab(nextTab);
            const missingLabels: string[] = [];
            if (missing.missingHandicapsCount > 0) missingLabels.push('「③ 个人赛 7 人让杆」');
            if (missing.missingPairingStrategy) missingLabels.push('「④ 分组赛分队方式」');
            onFlash(
              `⚠️ 检测到你还未完成 ${missingLabels.join(' 与 ') || '必投项'}，请补投并提交才算完成投票！`,
            );
            return;
          }
        }
      }
      onFlash('✅ 已刷新年终总决赛最新报名、投票与成绩数据');
    } catch {
      onFlash('刷新失败，请稍后重试');
    } finally {
      setRefreshingMasters(false);
    }
  };

  const memberById = useMemo(() => {
    const map = new Map<string, (typeof members)[number]>();
    members.forEach((m) => map.set(m.id, m));
    return map;
  }, [members]);

  const confirmedCount = useMemo(
    () =>
      ALL_CORE_IDS.filter((id) => state.signups[id]?.status === 'in').length,
    [state.signups],
  );

  // Top leading date & format for quick hero summary
  const topDate = useMemo(() => {
    let bestId = '';
    let bestCnt = 0;
    for (const opt of MASTERS_DATE_OPTIONS) {
      const cnt = state.tally.dateCounts[opt.id] ?? 0;
      if (cnt > bestCnt) {
        bestCnt = cnt;
        bestId = opt.id;
      }
    }
    const found = MASTERS_DATE_OPTIONS.find((o) => o.id === bestId);
    return found ? `${found.label} (${bestCnt}票)` : '等待投票';
  }, [state.tally.dateCounts]);

  const topFormat = useMemo(() => {
    let bestId = '';
    let bestCnt = 0;
    for (const opt of MASTERS_FORMAT_OPTIONS) {
      const cnt = state.tally.formatCounts[opt.id] ?? 0;
      if (cnt > bestCnt) {
        bestCnt = cnt;
        bestId = opt.id;
      }
    }
    const found = MASTERS_FORMAT_OPTIONS.find((o) => o.id === bestId);
    return found ? `${found.name} (${bestCnt}票)` : '等待投票';
  }, [state.tally.formatCounts]);

  const maxDateVotes = useMemo(
    () => Math.max(1, ...MASTERS_DATE_OPTIONS.map((o) => state.tally.dateCounts[o.id] ?? 0)),
    [state.tally.dateCounts],
  );

  const maxFormatVotes = useMemo(
    () => Math.max(1, ...MASTERS_FORMAT_OPTIONS.map((o) => state.tally.formatCounts[o.id] ?? 0)),
    [state.tally.formatCounts],
  );

  const rankedPairs = useMemo(
    () =>
      Object.entries(state.tally.pairCounts)
        .filter(([, cnt]) => cnt > 0)
        .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])),
    [state.tally.pairCounts],
  );

  const rankedDates = useMemo(
    () =>
      [...MASTERS_DATE_OPTIONS]
        .map((opt) => ({ ...opt, votes: state.tally.dateCounts[opt.id] ?? 0 }))
        .sort((a, b) => b.votes - a.votes || a.id.localeCompare(b.id)),
    [state.tally.dateCounts],
  );

  const rankedFormats = useMemo(
    () =>
      [...MASTERS_FORMAT_OPTIONS]
        .map((opt) => ({ ...opt, votes: state.tally.formatCounts[opt.id] ?? 0 }))
        .sort((a, b) => b.votes - a.votes),
    [state.tally.formatCounts],
  );

  const rankedStrategies = useMemo(
    () =>
      [...PAIRING_STRATEGY_OPTIONS]
        .map((opt) => ({ ...opt, votes: state.tally.pairingStrategyCounts[opt.id] ?? 0 }))
        .sort((a, b) => b.votes - a.votes),
    [state.tally.pairingStrategyCounts],
  );

  const handicapSummaryRows = useMemo(
    () =>
      HANDICAP_CONFIG.map((cfg) => {
        const counts = state.tally.handicapCounts[cfg.memberId] ?? {};
        const total = Object.values(counts).reduce((a, b) => a + b, 0);
        let sum = 0;
        let topOption: number | null = cfg.fixed === 0 ? 0 : null;
        let topVotes = 0;
        for (const s of cfg.options) {
          const c = counts[String(s)] ?? 0;
          sum += s * c;
          if (c > topVotes) {
            topVotes = c;
            topOption = s;
          }
        }
        return {
          ...cfg,
          pb: memberById.get(cfg.memberId)?.pb,
          totalVotes: total,
          topOption,
          topVotes,
          avg: total > 0 ? (sum / total).toFixed(1) : null,
          breakdown: cfg.options.map((s) => ({ stroke: s, votes: counts[String(s)] ?? 0 })),
        };
      }),
    [state.tally.handicapCounts, memberById],
  );

  const handleCopySummary = async () => {
    const dateLine =
      rankedDates
        .filter((d) => d.votes > 0)
        .slice(0, 3)
        .map((d) => `${d.full}(${d.votes}票)`)
        .join(' / ') || '暂无投票';
    const formatLine =
      rankedFormats
        .filter((f) => f.votes > 0)
        .slice(0, 3)
        .map((f) => `${f.name}(${f.votes}票)`)
        .join(' / ') || '暂无投票';
    const hcpLines = handicapSummaryRows.map((row) => {
      if (row.fixed === 0) return `  · ${row.memberId.toUpperCase()}: 固定 0 杆`;
      if (row.topOption === null) return `  · ${row.memberId.toUpperCase()}: 待投票`;
      const topLabel = row.topOption === 0 ? '0杆' : `+${row.topOption}杆`;
      return `  · ${row.memberId.toUpperCase()}: 票王 ${topLabel}（均值 ${row.avg}）`;
    });
    const strategyTop = rankedStrategies[0]?.votes
      ? `${rankedStrategies[0].name}(${rankedStrategies[0].votes}票)`
      : '暂无投票';
    const pairsLine =
      rankedPairs
        .slice(0, 4)
        .map(([k, cnt]) => `${formatPairLabel(k)}(${cnt}票)`)
        .join(' / ') || '暂无推荐';

    const text = [
      '🏆 Bukit Jalil Masters 2026 · 匿名投票实时战报',
      `👥 参赛报名：${confirmedCount}/7 人 | 已投票：${state.tally.totalVoters}/7 人`,
      `📅 领先日期：${dateLine}`,
      `⛳ 领先赛制：${formatLine}`,
      '⚖️ 个人赛让杆参考：',
      ...hcpLines,
      `🤝 分组方式领先：${strategyTop}`,
      `🔥 热门搭伙组合：${pairsLine}`,
      '👉 还没投票的球友快上网站投出你的匿名一票！',
    ].join('\n');

    try {
      await navigator.clipboard.writeText(text);
      setCopiedSummary(true);
      setTimeout(() => setCopiedSummary(false), 2000);
      onFlash('📋 已复制 Bukit Jalil Masters 投票战报，可直接粘贴到球友群！');
    } catch {
      onFlash('复制失败，请手动复制');
    }
  };

  const topVotedDateId = useMemo(
    () => (rankedDates[0]?.votes ? rankedDates[0].id : ''),
    [rankedDates],
  );

  const topVotedFormatId = useMemo(
    () => (rankedFormats[0]?.votes ? rankedFormats[0].id : ''),
    [rankedFormats],
  );

  const handleRsvp = async (
    status: BookingRsvpStatus,
    targetId?: CoreMemberId,
    startVotingAfter = false,
  ) => {
    if (!myMemberId) {
      onOpenAuth('login');
      return;
    }
    const effectiveTarget = targetId ?? myMemberId;
    setSavingRsvpKey(`${effectiveTarget}:${status}`);
    try {
      await saveMastersRsvp(status, '', effectiveTarget);
      await onRefreshState();
      if (startVotingAfter && effectiveTarget === myMemberId && status === 'in') {
        setIsEditingVote(true);
        const missing = getMastersBallotMissingSummary(draft);
        const resumeTab: VoteTabId = missing.missingDate
          ? 'dates'
          : missing.missingFormat
            ? 'formats'
            : missing.missingHandicapsCount > 0
              ? 'handicaps'
              : missing.missingPairingStrategy
                ? 'pairings'
                : 'dates';
        setActiveTab(resumeTab);
        onFlash(
          resumeTab === 'handicaps'
            ? '🏆 报名成功！请直接补投「③ 个人赛 7 人让杆」并提交即可完成投票'
            : resumeTab === 'pairings'
              ? '🏆 报名成功！请直接补投「④ 分组赛分队方式」并提交即可完成投票'
              : '🏆 报名成功！现在可以按 ①→④ 顺序开始匿名投票了',
        );
      } else {
        onFlash(
          `🏆 已更新 ${effectiveTarget.toUpperCase()} 的 Bukit Jalil Masters 参赛状态：${RSVP_STYLE[status].short}`,
        );
      }
    } catch (err) {
      onFlash(err instanceof Error ? err.message : '报名失败');
    } finally {
      setSavingRsvpKey(null);
    }
  };

  const requireVoterEligible = (): boolean => {
    if (isVotingLocked) {
      onFlash(
        `🔒 年终大赛各项选项投票已于开赛前 2 天（${lockInfo.lockDate?.slice(5).replace('-', '/') ?? ''} 00:00 MYT）自动锁定停止！`,
      );
      return false;
    }
    if (!myMemberId) {
      onOpenAuth('login');
      return false;
    }
    if (!isParticipant) {
      onFlash('请先点击上方「🏆 确认参赛」报名，再开始匿名投票');
      return false;
    }
    return true;
  };

  const toggleDate = (dateId: string) => {
    if (!requireVoterEligible()) return;
    setDraft((prev) => ({
      ...prev,
      dates: prev.dates[0] === dateId ? [] : [dateId],
    }));
    setHasUnsavedVote(true);
  };

  const toggleFormat = (formatId: string) => {
    if (!requireVoterEligible()) return;
    setDraft((prev) => ({
      ...prev,
      formats: prev.formats[0] === formatId ? [] : [formatId],
    }));
    setHasUnsavedVote(true);
  };

  const pickHandicap = (memberId: CoreMemberId, strokes: number) => {
    if (!requireVoterEligible()) return;
    setDraft((prev) => ({
      ...prev,
      handicaps: {
        ...prev.handicaps,
        [memberId]: prev.handicaps[memberId] === strokes ? undefined : strokes,
      },
    }));
    setHasUnsavedVote(true);
  };

  const isSnakeBalancedStrategy = draft.pairingStrategy === 'snake-balanced';

  const pickStrategy = (strategyId: string) => {
    if (!requireVoterEligible()) return;
    const nextStrategy = draft.pairingStrategy === strategyId ? '' : strategyId;
    let removedInvalid = 0;
    setDraft((prev) => {
      const nextPairs =
        nextStrategy === 'snake-balanced'
          ? prev.preferredPairs.filter((pk) => {
              const ok = isValidSnakeBalancedPair(pk);
              if (!ok) removedInvalid += 1;
              return ok;
            })
          : prev.preferredPairs;
      return {
        ...prev,
        pairingStrategy: nextStrategy,
        preferredPairs: nextPairs,
      };
    });
    if (nextStrategy === 'snake-balanced') {
      if (pairPickA && !SNAKE_STRONG_IDS.includes(pairPickA)) setPairPickA('');
      if (pairPickB && !SNAKE_OTHER_IDS.includes(pairPickB)) setPairPickB('');
      if (removedInvalid > 0) {
        onFlash(`⚖️ 已切换为蛇形强弱均衡配对，自动移除了 ${removedInvalid} 组非「强档+非强档」搭档`);
      }
    }
    setHasUnsavedVote(true);
  };

  const addPreferredPair = () => {
    if (!requireVoterEligible()) return;
    if (!pairPickA || !pairPickB || pairPickA === pairPickB) {
      onFlash('请选择两位不同的球友组成搭档');
      return;
    }
    if (isSnakeBalancedStrategy) {
      const valid =
        SNAKE_STRONG_IDS.includes(pairPickA) && SNAKE_OTHER_IDS.includes(pairPickB);
      if (!valid) {
        onFlash('⚖️ 蛇形强弱均衡配对需从强档（ADX/JHM/JMH）选 1 位，再从其余 4 位中选 1 位');
        return;
      }
    }
    const key = canonicalPair(pairPickA, pairPickB);
    if (draft.preferredPairs.includes(key)) {
      onFlash(`搭档 ${formatPairLabel(key)} 已在你的已选列表里`);
      return;
    }
    if (draft.preferredPairs.length >= MASTERS_MAX_PREFERRED_PAIRS) {
      onFlash(`热门两两搭档最多可投 ${MASTERS_MAX_PREFERRED_PAIRS} 组，可先点 × 删除其中一组再添加`);
      return;
    }
    setDraft((prev) => ({
      ...prev,
      preferredPairs: [...prev.preferredPairs, key],
    }));
    setPairPickA('');
    setPairPickB('');
    setHasUnsavedVote(true);
  };

  const removePreferredPair = (pairKey: string) => {
    if (!requireVoterEligible()) return;
    setDraft((prev) => ({
      ...prev,
      preferredPairs: prev.preferredPairs.filter((p) => p !== pairKey),
    }));
    setHasUnsavedVote(true);
  };

  const isLoadedBallotComplete = isMastersBallotComplete(loadedBallot);
  const isIncompleteLegacyVote = Boolean(loadedBallot && !isLoadedBallotComplete);
  const showVotingWizard = !isVotingLocked && (!isLoadedBallotComplete || isEditingVote);
  const isWizardTab =
    activeTab === 'dates' ||
    activeTab === 'formats' ||
    activeTab === 'handicaps' ||
    activeTab === 'pairings';

  useEffect(() => {
    if (isVotingLocked && isWizardTab) {
      setIsEditingVote(false);
      setActiveTab('summary');
    }
  }, [isVotingLocked, isWizardTab]);

  const handleStartRevote = () => {
    if (isVotingLocked) {
      onFlash(
        `🔒 年终大赛各项投票已于开赛前 2 天（${lockInfo.lockDate?.slice(5).replace('-', '/') ?? ''} 00:00 MYT）锁定停止！`,
      );
      return;
    }
    if (!myMemberId) {
      onOpenAuth('login');
      return;
    }
    if (!isParticipant) {
      onFlash('请先点击「🏆 确认参赛」后才能重新投票');
      return;
    }
    setIsEditingVote(true);
    setActiveTab('dates');
  };

  const handleCancelRevote = () => {
    if (!isLoadedBallotComplete) return;
    if (loadedBallot) {
      setDraft({
        dates: (loadedBallot.dates ?? []).slice(0, 1),
        formats: (loadedBallot.formats ?? []).slice(0, 1),
        handicaps: loadedBallot.handicaps ?? {},
        pairingStrategy: loadedBallot.pairingStrategy ?? '',
        preferredPairs: (loadedBallot.preferredPairs ?? []).slice(0, MASTERS_MAX_PREFERRED_PAIRS),
        updatedAt: loadedBallot.updatedAt,
      });
    }
    setHasUnsavedVote(false);
    setIsEditingVote(false);
    setActiveTab('summary');
  };

  const hasDateSelected = draft.dates.length > 0;
  const hasFormatSelected = draft.formats.length > 0;
  const filledHandicapCount = countFilledMastersHandicaps(draft);
  const missingHandicapIds = useMemo(
    () =>
      REQUIRED_MASTERS_HANDICAP_IDS.filter(
        (id) => typeof draft.handicaps[id] !== 'number' || !Number.isFinite(draft.handicaps[id]),
      ),
    [draft.handicaps],
  );
  const hasAllHandicaps = missingHandicapIds.length === 0;
  // Every voter MUST vote on all 7 members' handicaps (ADX fixed 0 + 6 votable) regardless of chosen format
  const needsHandicapStep = true;
  const needsPairingStep = draft.formats.some((id) => FORMAT_META_BY_ID[id]?.needsPairing);
  const hasPairingStrategy = Boolean(draft.pairingStrategy.trim());
  const missingPairingStrategy = needsPairingStep && !hasPairingStrategy;
  const loadedMissingSummary = useMemo(
    () => getMastersBallotMissingSummary(loadedBallot),
    [loadedBallot],
  );

  const canOpenFormats = hasDateSelected;
  const canOpenHandicaps = hasDateSelected && hasFormatSelected;
  const canOpenPairings = hasDateSelected && hasFormatSelected && hasAllHandicaps && needsPairingStep;

  // Ordered sequence of active wizard steps: ①日期 → ②赛制 → ③个人让杆(必投) → ④分组搭伙(仅分组赛)
  const activeWizardSteps: VoteTabId[] = useMemo(() => {
    const steps: VoteTabId[] = ['dates', 'formats', 'handicaps'];
    if (needsPairingStep) steps.push('pairings');
    return steps;
  }, [needsPairingStep]);

  // If user unchecks formats/dates while viewing a now-disabled step, step back cleanly
  useEffect(() => {
    if (activeTab === 'pairings' && !canOpenPairings) {
      setActiveTab(canOpenHandicaps ? 'handicaps' : canOpenFormats ? 'formats' : 'dates');
    } else if (activeTab === 'handicaps' && !canOpenHandicaps) {
      setActiveTab(canOpenFormats ? 'formats' : 'dates');
    } else if (activeTab === 'formats' && !canOpenFormats) {
      setActiveTab('dates');
    }
  }, [activeTab, canOpenFormats, canOpenHandicaps, canOpenPairings]);

  const handleSelectTab = (tabId: VoteTabId) => {
    if (tabId === 'summary' || tabId === 'scores') {
      setActiveTab(tabId);
      return;
    }
    if (isVotingLocked) {
      setActiveTab('summary');
      onFlash(
        `🔒 年终大赛各项选项投票已于开赛前 2 天（${lockInfo.lockDate?.slice(5).replace('-', '/') ?? ''} 00:00 MYT）锁定停止！`,
      );
      return;
    }
    if (!isParticipant) {
      setActiveTab('dates');
      if (!myMemberId) {
        onFlash('请先登录并点击「🏆 确认参赛」，再开始匿名投票');
      } else {
        onFlash('请先点击「🏆 确认参赛」报名后，即可开启匿名投票');
      }
      return;
    }
    if (tabId === 'dates') {
      setActiveTab('dates');
      return;
    }
    if (tabId === 'formats') {
      if (!canOpenFormats) {
        onFlash('请先在第 1 步选择 1 个比赛日期，再进入下一步');
        return;
      }
      setActiveTab('formats');
      return;
    }
    if (tabId === 'handicaps') {
      if (!hasDateSelected) {
        onFlash('请先在第 1 步选择比赛日期');
        return;
      }
      if (!hasFormatSelected) {
        onFlash('请先在第 2 步选择比赛方式');
        return;
      }
      setActiveTab('handicaps');
      return;
    }
    if (tabId === 'pairings') {
      if (!hasDateSelected) {
        onFlash('请先在第 1 步选择比赛日期');
        return;
      }
      if (!hasFormatSelected) {
        onFlash('请先在第 2 步选择比赛方式');
        return;
      }
      if (!needsPairingStep) {
        onFlash('当前只选了个人赛制，无需分组搭伙（如需分组请在「② 比赛方式」勾选分组赛）');
        return;
      }
      if (!hasAllHandicaps) {
        onFlash(
          `请先在「③ 个人让杆」投满全部 6 位待投球友（还差：${missingHandicapIds.map((id) => id.toUpperCase()).join('、')}）`,
        );
        setActiveTab('handicaps');
        return;
      }
      setActiveTab('pairings');
    }
  };

  const currentStepIdx = activeWizardSteps.indexOf(activeTab);
  const nextWizardStep: VoteTabId | null =
    currentStepIdx >= 0 && currentStepIdx < activeWizardSteps.length - 1
      ? activeWizardSteps[currentStepIdx + 1]
      : null;
  const prevWizardStep: VoteTabId | null =
    currentStepIdx > 0 ? activeWizardSteps[currentStepIdx - 1] : null;

  const canGoNext =
    (activeTab === 'dates' && hasDateSelected) ||
    (activeTab === 'formats' && hasFormatSelected && nextWizardStep !== null) ||
    (activeTab === 'handicaps' && hasAllHandicaps && nextWizardStep !== null);

  const isOnFinalVoteStep =
    isWizardTab &&
    hasDateSelected &&
    hasFormatSelected &&
    nextWizardStep === null;

  const handleSubmitBallot = async () => {
    if (!requireVoterEligible()) return;
    if (!hasDateSelected) {
      onFlash('请先在第 1 步选择 1 个比赛日期');
      setActiveTab('dates');
      return;
    }
    if (!hasFormatSelected) {
      onFlash('请先在第 2 步选择 1 种比赛方式');
      setActiveTab('formats');
      return;
    }
    if (!hasAllHandicaps) {
      onFlash(
        `「③ 个人让杆」为必投项，请先投满全部 6 位待投球友（还差：${missingHandicapIds.map((id) => id.toUpperCase()).join('、')}）`,
      );
      setActiveTab('handicaps');
      return;
    }
    if (missingPairingStrategy) {
      onFlash('「④ 分组赛分队方式」为必投项，请先选择分队方式（不能只投热门两两搭档）');
      setActiveTab('pairings');
      return;
    }
    setSubmittingVote(true);
    try {
      const cleanedHandicaps: Partial<Record<CoreMemberId, number>> = {};
      for (const id of REQUIRED_MASTERS_HANDICAP_IDS) {
        const v = draft.handicaps[id];
        if (typeof v === 'number') {
          cleanedHandicaps[id] = v;
        }
      }
      const saved = await submitMastersBallot({
        dates: draft.dates,
        formats: draft.formats,
        handicaps: cleanedHandicaps,
        pairingStrategy: needsPairingStep ? draft.pairingStrategy : '',
        preferredPairs: needsPairingStep
          ? draft.preferredPairs.slice(0, MASTERS_MAX_PREFERRED_PAIRS)
          : [],
      });
      setDraft({
        dates: (saved.dates ?? []).slice(0, 1),
        formats: (saved.formats ?? []).slice(0, 1),
        handicaps: saved.handicaps ?? {},
        pairingStrategy: saved.pairingStrategy ?? '',
        preferredPairs: (saved.preferredPairs ?? []).slice(0, MASTERS_MAX_PREFERRED_PAIRS),
        updatedAt: saved.updatedAt,
      });
      setLoadedBallot(saved);
      onBallotUpdated?.(saved);
      setIsEditingVote(false);
      setHasUnsavedVote(false);
      await onRefreshState();
      setActiveTab('summary');
      onFlash('🔒 你的 Bukit Jalil Masters 匿名选票已完成提交，已为你展示最新投票结果总览！');
    } catch (err) {
      onFlash(err instanceof Error ? err.message : '提交投票失败');
    } finally {
      setSubmittingVote(false);
    }
  };

  return (
    <div
      id="masters-2026-panel"
      className="scroll-mt-24 overflow-hidden rounded-2xl border-2 border-[#C59B42]/60 bg-white shadow-md"
    >
      {/* Augusta Masters Championship Hero Banner */}
      <div className="relative overflow-hidden bg-gradient-to-r from-[#0A2E21] via-[#0E3B2B] to-[#14533C] px-4 py-5 text-white sm:px-6">
        <div className="pointer-events-none absolute -right-10 -top-10 h-40 w-40 rounded-full bg-[#E5C16C]/10 blur-2xl" />
        <div className="pointer-events-none absolute -bottom-12 left-1/3 h-32 w-32 rounded-full bg-[#C59B42]/10 blur-2xl" />

        <div className="relative flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-2xl">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#C59B42] px-3 py-1 text-[11px] font-extrabold tracking-wide text-[#0E3B2B] shadow-sm">
                <Crown className="h-3.5 w-3.5" />
                2026 年终总决赛 · MAJOR
              </span>
              <span className="inline-flex items-center gap-1 rounded-full border border-[#E5C16C]/40 bg-white/10 px-2.5 py-0.5 text-[11px] font-semibold text-[#F4E3B2]">
                <EyeOff className="h-3 w-3" />
                全项匿名投票
              </span>
            </div>

            <h2 className="mt-2 flex flex-wrap items-center gap-2 text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
              <span>🏆 Bukit Jalil Masters</span>
              <span className="font-mono-num text-lg font-bold text-[#E5C16C] sm:text-xl">2026</span>
            </h2>

            <p className="mt-1.5 flex items-start gap-1.5 text-xs leading-relaxed text-[#D7E8DF] sm:text-sm">
              <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-[#E5C16C]" />
              <span>
                一年挥汗，决战年终绿夹克！无论平时谁是头号大神、谁在暗中憋大招，站上 Bukit Jalil Masters 的第一洞发球台，一切重新洗牌——用 18 洞加冕 2026 年度总冠军！
              </span>
            </p>

            {/* 2-Day Pre-Match Auto-Lock Status Pill */}
            <div className="mt-2.5 flex flex-wrap items-center gap-2 text-[11px]">
              {isVotingLocked ? (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-300/60 bg-rose-500/20 px-3 py-1 font-bold text-rose-100">
                  <Lock className="h-3.5 w-3.5 text-rose-200" />
                  各项投票与押注已于开赛前 2 天（{lockInfo.lockDate?.slice(5).replace('-', '/')} 00:00 MYT）锁定停止
                </span>
              ) : lockInfo.lockDate ? (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E5C16C]/45 bg-white/10 px-3 py-1 font-semibold text-[#F4E3B2]">
                  <Lock className="h-3.5 w-3.5 text-[#E5C16C]" />
                  投票与押注将于开赛前 2 天（{lockInfo.lockDate.slice(5).replace('-', '/')} 00:00 MYT）自动锁定
                  {typeof lockInfo.daysUntilLock === 'number' && lockInfo.daysUntilLock >= 0
                    ? ` · 剩 ${lockInfo.daysUntilLock} 天`
                    : ''}
                  {lockInfo.dateSource === 'leading_vote' ? '（暂按领先投票日）' : ''}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3 py-1 font-medium text-[#CFE2D7]">
                  <Lock className="h-3.5 w-3.5 text-[#E5C16C]" />
                  大赛各项选项投票与押注均在开赛前 2 天自动锁定停止
                </span>
              )}
            </div>
          </div>

          {/* Live Tournament Summary Stats */}
          <div className="grid shrink-0 grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-2">
            <div className="rounded-xl border border-white/15 bg-white/10 px-3 py-2 backdrop-blur-sm">
              <div className="text-[10px] text-[#BFD8CA]">已确认参赛</div>
              <div className="font-mono-num mt-0.5 text-base font-extrabold text-[#E5C16C]">
                {confirmedCount} / 7 人
              </div>
            </div>
            <div className="rounded-xl border border-white/15 bg-white/10 px-3 py-2 backdrop-blur-sm">
              <div className="text-[10px] text-[#BFD8CA]">已完成有效投票</div>
              <div className="font-mono-num mt-0.5 text-base font-extrabold text-white">
                {state.tally.totalVoters} / 7 人
              </div>
              {(state.tally.incompleteVoters ?? 0) > 0 && (
                <div className="mt-0.5 text-[10px] font-semibold text-amber-300">
                  另有 {state.tally.incompleteVoters} 人待补投必选项
                </div>
              )}
            </div>
            <div className="rounded-xl border border-white/15 bg-white/10 px-3 py-2 backdrop-blur-sm">
              <div className="text-[10px] text-[#BFD8CA]">当前领先日期</div>
              <div className="font-mono-num mt-0.5 truncate text-xs font-bold text-[#F4E3B2]">
                {topDate}
              </div>
            </div>
            <div className="rounded-xl border border-white/15 bg-white/10 px-3 py-2 backdrop-blur-sm">
              <div className="text-[10px] text-[#BFD8CA]">当前领先赛制</div>
              <div className="mt-0.5 truncate text-xs font-bold text-[#F4E3B2]">
                {topFormat}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Body */}
      <div className="space-y-5 p-4 sm:p-5">
        {/* Section 1: Championship Registration Bar */}
        <div className="rounded-xl border border-[#C59B42]/35 bg-[#FAF8F1] p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Award className="h-4 w-4 text-[#C59B42]" />
              <h3 className="text-sm font-bold text-[#0E3B2B]">
                总决赛参赛报名（已确认 {confirmedCount} 人）
              </h3>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {myMemberId ? (
                (['in', 'maybe', 'out'] as BookingRsvpStatus[]).map((st) => {
                  const active = state.signups[myMemberId]?.status === st;
                  const busy = savingRsvpKey === `${myMemberId}:${st}`;
                  return (
                    <button
                      key={st}
                      type="button"
                      disabled={Boolean(savingRsvpKey)}
                      onClick={() => void handleRsvp(st)}
                      className={`cursor-pointer rounded-lg border px-2.5 py-1 text-[11px] font-bold transition ${
                        active
                          ? RSVP_STYLE[st].activeClass
                          : 'border-[#14533C]/20 bg-white text-[#354B40] hover:border-[#C59B42]'
                      }`}
                    >
                      {busy ? '...' : RSVP_STYLE[st].label}
                    </button>
                  );
                })
              ) : (
                <button
                  type="button"
                  onClick={() => onOpenAuth('login')}
                  className="cursor-pointer rounded-lg bg-[#0E3B2B] px-3 py-1 text-[11px] font-bold text-[#E5C16C]"
                >
                  登录报名 & 参与匿名投票
                </button>
              )}
              <button
                type="button"
                disabled={refreshingMasters}
                onClick={() => void handleRefreshMasters()}
                title="刷新年终总决赛最新报名、投票与成绩"
                className="cursor-pointer inline-flex items-center gap-1 rounded-lg border border-[#14533C]/15 bg-white px-2 py-1 text-[11px] font-semibold text-[#4B6156] hover:text-[#0E3B2B] disabled:opacity-60"
              >
                <RefreshCw className={`h-3 w-3 ${refreshingMasters ? 'animate-spin' : ''}`} />
                {refreshingMasters ? '刷新中' : '刷新'}
              </button>
            </div>
          </div>

          <div className="mt-3 grid grid-cols-2 gap-1.5 sm:grid-cols-4 lg:grid-cols-7">
            {members.map((m) => {
              const id = m.id as CoreMemberId;
              const signup = state.signups[id];
              return (
                <div
                  key={id}
                  className={`flex items-center justify-between gap-1 rounded-xl border px-2.5 py-2 text-xs ${
                    signup?.status === 'in'
                      ? 'border-emerald-300 bg-emerald-50/70'
                      : 'border-[#14533C]/12 bg-white'
                  }`}
                >
                  <div>
                    <div className="font-mono-num font-extrabold text-[#0E3B2B]">
                      {id.toUpperCase()}
                    </div>
                    <div className="font-mono-num text-[10px] text-[#64786D]">PB {m.pb}</div>
                  </div>
                  {isAdmin ? (
                    <div className="flex items-center gap-0.5">
                      {(['in', 'maybe', 'out'] as BookingRsvpStatus[]).map((st) => (
                        <button
                          key={st}
                          type="button"
                          disabled={Boolean(savingRsvpKey)}
                          onClick={() => void handleRsvp(st, id)}
                          className={`cursor-pointer rounded px-1 py-0.5 text-[9px] font-bold ${
                            signup?.status === st
                              ? RSVP_STYLE[st].activeClass
                              : 'bg-[#F5F3EC] text-[#7A8D82] hover:text-[#0E3B2B]'
                          }`}
                        >
                          {st === 'in' ? '参' : st === 'maybe' ? '待' : '缺'}
                        </button>
                      ))}
                    </div>
                  ) : signup ? (
                    <span
                      className={`rounded border px-1.5 py-0.5 text-[10px] font-bold ${RSVP_STYLE[signup.status].badgeClass}`}
                    >
                      {RSVP_STYLE[signup.status].short}
                    </span>
                  ) : (
                    <span className="rounded bg-stone-100 px-1.5 py-0.5 text-[10px] text-stone-400">
                      未报
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Section 2: Masters Voting, Summary & Official Scoreboard Workbench */}
        <div>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-1.5">
              {/* Show sequential ①-④ voting tabs ONLY when user is participating and has not submitted (or clicked 重新投票) */}
              {showVotingWizard && isParticipant && (
                <>
                  {[
                    {
                      id: 'dates' as VoteTabId,
                      icon: Calendar,
                      label: '① 日期投票',
                      locked: false,
                      skippedLabel: undefined as string | undefined,
                      badge: draft.dates.length > 0 ? '✓ 已选' : undefined,
                    },
                    {
                      id: 'formats' as VoteTabId,
                      icon: Trophy,
                      label: '② 比赛方式',
                      locked: !canOpenFormats,
                      skippedLabel: undefined as string | undefined,
                      badge: draft.formats.length > 0 ? '✓ 已选' : undefined,
                    },
                    {
                      id: 'handicaps' as VoteTabId,
                      icon: Scale,
                      label: '③ 个人让杆',
                      locked: !canOpenHandicaps,
                      skippedLabel: undefined as string | undefined,
                      badge: canOpenHandicaps
                        ? hasAllHandicaps
                          ? '✓ 6/6'
                          : `${filledHandicapCount}/6 必投`
                        : undefined,
                    },
                    {
                      id: 'pairings' as VoteTabId,
                      icon: Handshake,
                      label: '④ 分组搭伙',
                      locked: !canOpenPairings,
                      skippedLabel:
                        hasDateSelected && hasFormatSelected && !needsPairingStep
                          ? '个人赛免选'
                          : undefined,
                      badge: canOpenPairings
                        ? hasPairingStrategy
                          ? `✓${draft.preferredPairs.length > 0 ? ` +${draft.preferredPairs.length}组` : ''}`
                          : '必投'
                        : undefined,
                    },
                  ].map((tab) => {
                    const Icon = tab.icon;
                    const active = activeTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => handleSelectTab(tab.id)}
                        className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold transition ${
                          active
                            ? 'cursor-pointer bg-[#0E3B2B] text-[#E5C16C] shadow-sm'
                            : tab.locked
                              ? 'cursor-not-allowed border border-dashed border-[#14533C]/15 bg-[#F5F4EE] text-[#9AA8A0] opacity-75'
                              : 'cursor-pointer border border-[#14533C]/15 bg-[#FAF8F2] text-[#354B40] hover:border-[#C59B42]'
                        }`}
                      >
                        {tab.locked ? <Lock className="h-3 w-3" /> : <Icon className="h-3.5 w-3.5" />}
                        <span>{tab.label}</span>
                        {tab.skippedLabel && (
                          <span className="rounded bg-stone-200/80 px-1.5 py-0.5 text-[9px] font-semibold text-stone-500">
                            {tab.skippedLabel}
                          </span>
                        )}
                        {!tab.skippedLabel && tab.badge && (
                          <span
                            className={`font-mono-num rounded px-1.5 py-0.5 text-[10px] ${
                              active ? 'bg-white/15 text-white' : 'bg-[#E8F0EC] text-[#0E3B2B]'
                            }`}
                          >
                            {tab.badge}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </>
              )}

              {/* When not yet a participant (and hasn't completed vote, and not locked), show single locked entry tab */}
              {!isVotingLocked && !isParticipant && !isLoadedBallotComplete && (
                <button
                  type="button"
                  onClick={() => setActiveTab('dates')}
                  className={`cursor-pointer inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold transition ${
                    isWizardTab
                      ? 'bg-[#0E3B2B] text-[#E5C16C] shadow-sm'
                      : 'border border-[#C59B42]/45 bg-[#FAF7EE] text-[#6E4F0E] hover:border-[#C59B42]'
                  }`}
                >
                  <Vote className="h-3.5 w-3.5" />
                  <span>参与匿名投票</span>
                  <span
                    className={`rounded px-1.5 py-0.5 text-[9px] font-bold ${
                      isWizardTab ? 'bg-white/15 text-white' : 'bg-[#FAF2DC] text-[#8E640C]'
                    }`}
                  >
                    需先参赛
                  </span>
                </button>
              )}

              {/* Summary & Official Scoreboard Tabs (always visible) */}
              <button
                type="button"
                onClick={() => handleSelectTab('summary')}
                className={`cursor-pointer inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold transition ${
                  activeTab === 'summary'
                    ? 'bg-[#0E3B2B] text-[#E5C16C] shadow-sm'
                    : 'border border-[#14533C]/15 bg-[#FAF8F2] text-[#354B40] hover:border-[#C59B42]'
                }`}
              >
                <BarChart3 className="h-3.5 w-3.5" />
                <span>投票结果总览</span>
                <span
                  className={`font-mono-num rounded px-1.5 py-0.5 text-[10px] ${
                    activeTab === 'summary' ? 'bg-white/15 text-white' : 'bg-[#E8F0EC] text-[#0E3B2B]'
                  }`}
                >
                  {state.tally.totalVoters}/7
                </span>
              </button>

              <button
                type="button"
                onClick={() => handleSelectTab('scores')}
                className={`cursor-pointer inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold transition ${
                  activeTab === 'scores'
                    ? 'bg-[#0E3B2B] text-[#E5C16C] shadow-sm'
                    : 'border border-[#C59B42]/45 bg-[#FAF7EE] text-[#6E4F0E] hover:border-[#C59B42]'
                }`}
              >
                <Medal className="h-3.5 w-3.5" />
                <span>决赛成绩榜</span>
                <span
                  className={`font-mono-num rounded px-1.5 py-0.5 text-[10px] ${
                    activeTab === 'scores' ? 'bg-white/15 text-white' : 'bg-[#FAF2DC] text-[#8E640C]'
                  }`}
                >
                  {(state.scores ?? []).length}/7
                </span>
              </button>
            </div>

            {/* Right status & Re-vote action */}
            <div className="flex flex-wrap items-center gap-2">
              {isVotingLocked ? (
                <span className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-2.5 py-1 text-[11px] font-extrabold text-rose-700">
                  <Lock className="h-3.5 w-3.5" />
                  投票已于开赛前 2 天锁定停止
                </span>
              ) : isLoadedBallotComplete && !isEditingVote ? (
                <>
                  <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-800">
                    <Check className="h-3.5 w-3.5" />
                    你已完成匿名投票
                  </span>
                  <button
                    type="button"
                    onClick={handleStartRevote}
                    className="cursor-pointer inline-flex items-center gap-1 rounded-xl border border-[#0E3B2B]/25 bg-white px-3 py-1.5 text-xs font-bold text-[#0E3B2B] hover:border-[#C59B42] hover:bg-[#FAF7EE]"
                  >
                    <RotateCcw className="h-3.5 w-3.5 text-[#8E640C]" />
                    重新投票
                  </button>
                </>
              ) : isLoadedBallotComplete && isEditingVote ? (
                <button
                  type="button"
                  onClick={handleCancelRevote}
                  className="cursor-pointer inline-flex items-center gap-1 rounded-xl border border-stone-300 bg-white px-3 py-1.5 text-xs font-bold text-stone-600 hover:bg-stone-50"
                >
                  <X className="h-3.5 w-3.5" />
                  取消重投
                </button>
              ) : isIncompleteLegacyVote ? (
                <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2.5 py-1 text-[11px] font-extrabold text-amber-900">
                  <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
                  投票未完成（缺必投项）
                </span>
              ) : (
                <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#5B6E64]">
                  <Lock className="h-3.5 w-3.5 text-[#C59B42]" />
                  <span>先确认参赛，再完成必投项（让杆 / 分队方式）</span>
                </div>
              )}
            </div>
          </div>

          {/* Urgent Reminder Banner for Voters Who Previously Submitted Without All Mandatory Parts */}
          {!isVotingLocked && isIncompleteLegacyVote && (
            <div className="mt-3 flex flex-col gap-2.5 rounded-xl border-2 border-amber-400 bg-gradient-to-r from-amber-50 via-orange-50/70 to-amber-50 p-3.5 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
                <div>
                  <div className="text-xs font-extrabold text-amber-950 sm:text-sm">
                    ⚠️ 你的总决赛匿名投票尚未完成（暂不计入有效票数）
                  </div>
                  <p className="mt-0.5 text-[11px] leading-relaxed text-amber-900">
                    {loadedMissingSummary.missingHandicapsCount > 0 && (
                      <>
                        还差「<strong>③ 个人赛 7 人让杆</strong>」未投满（目前{' '}
                        <strong className="font-mono-num">{filledHandicapCount}/6</strong> 人
                        {missingHandicapIds.length > 0 &&
                          `，缺 ${missingHandicapIds.map((id) => id.toUpperCase()).join('、')}`}
                        ）；
                      </>
                    )}
                    {loadedMissingSummary.missingPairingStrategy && (
                      <>
                        还差「<strong>④ 分组赛分队方式</strong>」未选择（不能只投热门两两搭档）；
                      </>
                    )}
                    请补投下方高亮必选项并点击「提交我的匿名选票」，完成后才算正式计入投票！
                  </p>
                </div>
              </div>
              {isParticipant &&
                ((!hasAllHandicaps && activeTab !== 'handicaps') ||
                  (hasAllHandicaps && missingPairingStrategy && activeTab !== 'pairings')) && (
                  <button
                    type="button"
                    onClick={() =>
                      setActiveTab(
                        !hasDateSelected
                          ? 'dates'
                          : !hasFormatSelected
                            ? 'formats'
                            : !hasAllHandicaps
                              ? 'handicaps'
                              : 'pairings',
                      )
                    }
                    className="cursor-pointer shrink-0 rounded-xl bg-amber-600 px-3.5 py-2 text-xs font-extrabold text-white shadow-sm hover:bg-amber-700"
                  >
                    {!hasAllHandicaps ? '立即补投 7 人让杆' : '立即补投分队方式'}
                  </button>
                )}
            </div>
          )}

          {/* Participation Gate Card: Must RSVP "确认参赛" before starting to vote */}
          {isWizardTab && !isParticipant && (
            <div className="mt-3 rounded-xl border-2 border-dashed border-[#C59B42]/60 bg-gradient-to-r from-[#FAF7EE] via-[#FCFBF8] to-[#F4F8F5] px-4 py-6 text-center">
              <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-[#0E3B2B] text-[#E5C16C] shadow-sm">
                <Trophy className="h-5 w-5" />
              </div>
              <h4 className="mt-2.5 text-sm font-extrabold text-[#0E3B2B]">
                {myMemberId
                  ? '请先确认参赛，再开始匿名投票'
                  : '请先登录核心球友账号并确认参赛'}
              </h4>
              <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-[#5B6E64]">
                {myMemberId
                  ? '为了保证决赛日期、赛制与让杆投票代表真实参赛球友意愿，点击「确认参赛」后即可立即开启 ①→④ 匿名投票流程。'
                  : '仅 7 位核心球友（ADX / JHM / JMH / CSL / CLT / LMZ / LJ）登录并确认参赛后可参与匿名投票；未登录可先查看「投票结果总览」与「决赛成绩榜」。'}
              </p>
              <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                {myMemberId ? (
                  <button
                    type="button"
                    disabled={Boolean(savingRsvpKey)}
                    onClick={() => void handleRsvp('in', myMemberId, true)}
                    className="cursor-pointer inline-flex items-center gap-1.5 rounded-xl bg-[#0E3B2B] px-5 py-2.5 text-xs font-extrabold text-[#E5C16C] shadow-sm transition hover:bg-[#14533C] disabled:opacity-60"
                  >
                    {savingRsvpKey ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Award className="h-4 w-4" />
                    )}
                    🏆 确认参赛并开始投票
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => onOpenAuth('login')}
                    className="cursor-pointer inline-flex items-center gap-1.5 rounded-xl bg-[#0E3B2B] px-5 py-2.5 text-xs font-extrabold text-[#E5C16C] shadow-sm transition hover:bg-[#14533C]"
                  >
                    <Users className="h-4 w-4" />
                    立即登录球友账号
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setActiveTab('summary')}
                  className="cursor-pointer inline-flex items-center gap-1 rounded-xl border border-[#14533C]/20 bg-white px-4 py-2.5 text-xs font-bold text-[#0E3B2B] hover:bg-[#E8F0EC]"
                >
                  <BarChart3 className="h-3.5 w-3.5" />
                  先看投票结果总览
                </button>
              </div>
            </div>
          )}

          {/* TAB 1: Date Voting */}
          {showVotingWizard && isParticipant && activeTab === 'dates' && (
            <div className="mt-3 space-y-2.5">
              <p className="text-xs text-[#5B6E64]">
                选择你最想参赛的 <strong>1 个日期（单选）</strong>，得票最多的日期将作为 Bukit Jalil Masters 2026 决赛日：
              </p>
              <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
                {MASTERS_DATE_OPTIONS.map((opt) => {
                  const selected = draft.dates.includes(opt.id);
                  const votes = state.tally.dateCounts[opt.id] ?? 0;
                  const pct = votes > 0 ? Math.max(12, Math.round((votes / maxDateVotes) * 100)) : 0;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => toggleDate(opt.id)}
                      className={`cursor-pointer rounded-xl border p-3 text-left transition ${
                        selected
                          ? 'border-[#0E3B2B] bg-[#F4F8F5] ring-2 ring-[#C59B42]/50'
                          : 'border-[#14533C]/15 bg-[#FCFBF8] hover:border-[#C59B42]'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="rounded bg-[#FAF2DC] px-1.5 py-0.5 text-[10px] font-bold text-[#8E640C]">
                          {opt.tag}
                        </span>
                        <span
                          className={`flex h-5 w-5 items-center justify-center rounded-full border text-[11px] font-bold ${
                            selected
                              ? 'border-[#0E3B2B] bg-[#0E3B2B] text-[#E5C16C]'
                              : 'border-[#14533C]/25 bg-white text-transparent'
                          }`}
                        >
                          <Check className="h-3 w-3" />
                        </span>
                      </div>
                      <div className="font-mono-num mt-2 text-base font-extrabold text-[#0E3B2B]">
                        {opt.full}
                      </div>
                      <div className="text-[11px] font-semibold text-[#5B6E64]">{opt.day}</div>

                      <div className="mt-3">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="text-[#64786D]">匿名票数</span>
                          <span className="font-mono-num font-extrabold text-[#0E3B2B]">
                            {votes} 票
                          </span>
                        </div>
                        <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-[#E5ECE7]">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-[#14533C] to-[#C59B42] transition-all duration-300"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB 2: Tournament Format Voting */}
          {showVotingWizard && isParticipant && activeTab === 'formats' && (
            <div className="mt-3 space-y-2.5">
              <p className="text-xs text-[#5B6E64]">
                选择你最想玩的 <strong>1 种赛制（单选）</strong>，包含个人赛、分组赛及各大巡回赛经典玩法：
              </p>
              <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                {MASTERS_FORMAT_OPTIONS.map((opt) => {
                  const selected = draft.formats.includes(opt.id);
                  const votes = state.tally.formatCounts[opt.id] ?? 0;
                  const pct = votes > 0 ? Math.max(10, Math.round((votes / maxFormatVotes) * 100)) : 0;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => toggleFormat(opt.id)}
                      className={`cursor-pointer flex flex-col justify-between rounded-xl border p-3 text-left transition ${
                        selected
                          ? 'border-[#0E3B2B] bg-[#F4F8F5] ring-2 ring-[#C59B42]/50'
                          : 'border-[#14533C]/15 bg-[#FCFBF8] hover:border-[#C59B42]'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-1">
                          <span className="rounded bg-[#E8F0EC] px-1.5 py-0.5 text-[10px] font-bold text-[#0E3B2B]">
                            {opt.category}
                          </span>
                          <span
                            className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                              selected
                                ? 'border-[#0E3B2B] bg-[#0E3B2B] text-[#E5C16C]'
                                : 'border-[#14533C]/25 bg-white text-transparent'
                            }`}
                          >
                            <Check className="h-3 w-3" />
                          </span>
                        </div>
                        <div className="mt-1.5 text-sm font-extrabold text-[#0E3B2B]">
                          {opt.name}
                        </div>
                        <div className="font-mono-num text-[10px] font-semibold text-[#8E640C]">
                          {opt.en}
                        </div>
                        <p className="mt-1.5 text-[11px] leading-relaxed text-[#5B6E64]">
                          {opt.desc}
                        </p>
                      </div>

                      <div className="mt-3 pt-2 border-t border-[#14533C]/10">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="text-[#64786D]">匿名得票</span>
                          <span className="font-mono-num font-extrabold text-[#0E3B2B]">
                            {votes} 票
                          </span>
                        </div>
                        <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-[#E5ECE7]">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-[#14533C] to-[#C59B42] transition-all duration-300"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB 3: Individual Handicap Voting (MANDATORY for all voters) */}
          {showVotingWizard && isParticipant && activeTab === 'handicaps' && (
            <div className="mt-3 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#C59B42]/40 bg-[#FAF7EE] px-3 py-2 text-xs text-[#3C5045]">
                <span>
                  <strong className="text-[#0E3B2B]">必投项：</strong>
                  无论你偏好哪种赛制，<strong>每位球友都必须匿名给全部 6 位待投球友选定让杆</strong>（ADX 固定 0 杆基准），投满 6/6 人并提交后才算完成投票！
                </span>
                <span
                  className={`font-mono-num shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-extrabold ${
                    hasAllHandicaps
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-amber-100 text-amber-900'
                  }`}
                >
                  {hasAllHandicaps ? '✓ 已投满 6/6' : `进度 ${filledHandicapCount}/6（还差 ${6 - filledHandicapCount} 人）`}
                </span>
              </div>
              <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                {HANDICAP_CONFIG.map((cfg) => {
                  const m = memberById.get(cfg.memberId);
                  const countsForMember = state.tally.handicapCounts[cfg.memberId] ?? {};
                  const totalForMember = Object.values(countsForMember).reduce((a, b) => a + b, 0);
                  let weightedSum = 0;
                  let topOption: number | null = null;
                  let topVotes = 0;
                  for (const stroke of cfg.options) {
                    const c = countsForMember[String(stroke)] ?? 0;
                    weightedSum += stroke * c;
                    if (c > topVotes) {
                      topVotes = c;
                      topOption = stroke;
                    }
                  }
                  const avgStroke =
                    totalForMember > 0 ? (weightedSum / totalForMember).toFixed(1) : null;
                  const isMissingThis =
                    cfg.fixed !== 0 && typeof draft.handicaps[cfg.memberId] !== 'number';

                  return (
                    <div
                      key={cfg.memberId}
                      className={`rounded-xl border p-3 transition ${
                        cfg.fixed === 0
                          ? 'border-[#C59B42]/60 bg-[#FAF7EE]'
                          : isMissingThis
                            ? 'border-amber-400 bg-amber-50/40 ring-1 ring-amber-300/60'
                            : 'border-emerald-300/80 bg-[#F4F8F5]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono-num text-sm font-extrabold text-[#0E3B2B]">
                              {cfg.memberId.toUpperCase()}
                            </span>
                            {m && (
                              <span className="font-mono-num rounded bg-[#E8F0EC] px-1.5 py-0.5 text-[10px] font-bold text-[#0E3B2B]">
                                PB {m.pb}
                              </span>
                            )}
                            {isMissingThis && (
                              <span className="rounded bg-amber-200/90 px-1.5 py-0.5 text-[9px] font-extrabold text-amber-950">
                                必投
                              </span>
                            )}
                          </div>
                          <div className="mt-0.5 text-[10px] text-[#64786D]">{cfg.note}</div>
                        </div>
                        {cfg.fixed === 0 ? (
                          <span className="font-mono-num rounded-lg bg-[#0E3B2B] px-2.5 py-1 text-xs font-extrabold text-[#E5C16C]">
                            固定 0 杆
                          </span>
                        ) : topOption !== null ? (
                          <div className="text-right">
                            <div className="font-mono-num text-xs font-extrabold text-[#8E640C]">
                              票王 {topOption === 0 ? '0杆' : `+${topOption}杆`}
                            </div>
                            {avgStroke && (
                              <div className="font-mono-num text-[10px] text-[#64786D]">
                                均值 {avgStroke}
                              </div>
                            )}
                          </div>
                        ) : (
                          <span className="text-[10px] text-[#94A39A]">待投票</span>
                        )}
                      </div>

                      {cfg.fixed === 0 ? (
                        <div className="mt-3 rounded-lg border border-[#C59B42]/30 bg-white/80 px-2.5 py-2 text-[11px] font-semibold text-[#6E4F0E]">
                          头号种子基准线：全场固定让 0 杆，不参与投票。
                        </div>
                      ) : (
                        <div className="mt-3 grid grid-cols-3 gap-1.5">
                          {cfg.options.map((stroke) => {
                            const selected = draft.handicaps[cfg.memberId] === stroke;
                            const votes = countsForMember[String(stroke)] ?? 0;
                            return (
                              <button
                                key={stroke}
                                type="button"
                                onClick={() => pickHandicap(cfg.memberId, stroke)}
                                className={`cursor-pointer rounded-lg border px-2 py-2 text-center transition ${
                                  selected
                                    ? 'border-[#0E3B2B] bg-[#0E3B2B] text-[#E5C16C] shadow-sm'
                                    : 'border-[#14533C]/15 bg-white text-[#0E3B2B] hover:border-[#C59B42]'
                                }`}
                              >
                                <div className="font-mono-num text-sm font-extrabold">
                                  {stroke === 0 ? '0' : `+${stroke}`}
                                </div>
                                <div
                                  className={`font-mono-num mt-0.5 text-[10px] font-semibold ${
                                    selected ? 'text-[#CFE2D7]' : 'text-[#64786D]'
                                  }`}
                                >
                                  {votes} 票
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB 4: Team Pairing Voting */}
          {showVotingWizard && isParticipant && activeTab === 'pairings' && (
            <div className="mt-3 grid gap-4 lg:grid-cols-12">
              {/* Left: Overall Pairing Strategy (MANDATORY for team formats) */}
              <div
                className={`space-y-2 rounded-xl border p-3.5 lg:col-span-6 ${
                  !hasPairingStrategy
                    ? 'border-amber-400 bg-amber-50/35 ring-1 ring-amber-300/60'
                    : 'border-emerald-300/70 bg-[#F7FBF8]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#0E3B2B]">
                    <span>① 分组赛怎么两两分队？（单选）</span>
                    {!hasPairingStrategy ? (
                      <span className="rounded bg-amber-200 px-1.5 py-0.5 text-[10px] font-extrabold text-amber-950">
                        必投
                      </span>
                    ) : (
                      <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-extrabold text-emerald-800">
                        ✓ 已选
                      </span>
                    )}
                  </div>
                </div>
                <p className="text-[11px] text-[#5B6E64]">
                  必投项：选择分组赛制时<strong>必须选定 1 种分队方式</strong>（只投右侧热门搭档不算完成投票）。
                </p>
                <div className="space-y-2">
                  {PAIRING_STRATEGY_OPTIONS.map((opt) => {
                    const selected = draft.pairingStrategy === opt.id;
                    const votes = state.tally.pairingStrategyCounts[opt.id] ?? 0;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => pickStrategy(opt.id)}
                        className={`cursor-pointer flex w-full items-start justify-between gap-3 rounded-xl border p-3 text-left transition ${
                          selected
                            ? 'border-[#0E3B2B] bg-[#F4F8F5] ring-2 ring-[#C59B42]/50'
                            : 'border-[#14533C]/15 bg-white hover:border-[#C59B42]'
                        }`}
                      >
                        <div>
                          <div className="text-xs font-extrabold text-[#0E3B2B]">{opt.name}</div>
                          <div className="mt-0.5 text-[11px] text-[#5B6E64]">{opt.desc}</div>
                        </div>
                        <span
                          className={`font-mono-num shrink-0 rounded-lg px-2 py-1 text-xs font-extrabold ${
                            selected
                              ? 'bg-[#0E3B2B] text-[#E5C16C]'
                              : 'bg-[#E8F0EC] text-[#0E3B2B]'
                          }`}
                        >
                          {votes} 票
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Right: Custom 2-Player CP Pair Voting (up to 3 pairs) */}
              <div className="rounded-xl border border-[#14533C]/15 bg-[#FAF9F4] p-3.5 lg:col-span-6">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-xs font-bold text-[#0E3B2B]">
                    ② 热门两两搭档推荐（最多可投 3 组，选填）
                  </div>
                  <span className="font-mono-num rounded-full bg-[#E8F0EC] px-2 py-0.5 text-[10px] font-bold text-[#0E3B2B]">
                    已选 {draft.preferredPairs.length} / {MASTERS_MAX_PREFERRED_PAIRS} 组
                  </span>
                </div>

                {/* Snake Balanced Tier Hint */}
                {isSnakeBalancedStrategy && (
                  <div className="mt-2 rounded-lg border border-[#C59B42]/45 bg-[#FAF7EE] px-2.5 py-1.5 text-[11px] font-medium text-[#6E4F0E]">
                    ⚖️ <strong>蛇形强弱配对规则</strong>：强档（<span className="font-mono-num font-bold">ADX / JHM / JMH</span>）选 1 位 + 其余 4 位（<span className="font-mono-num font-bold">CSL / CLT / LMZ / LJ</span>）选 1 位。
                  </div>
                )}

                {/* Pair Picker */}
                <div className="mt-2.5 flex flex-wrap items-center gap-2">
                  <select
                    value={pairPickA}
                    onChange={(e) => {
                      const nextA = e.target.value as CoreMemberId | '';
                      setPairPickA(nextA);
                      if (nextA && pairPickB === nextA) setPairPickB('');
                    }}
                    className="font-mono-num flex-1 rounded-lg border border-[#14533C]/20 bg-white px-2.5 py-1.5 text-xs font-bold text-[#0E3B2B]"
                  >
                    <option value="">
                      {isSnakeBalancedStrategy ? '选择强档 (ADX/JHM/JMH)' : '选择球友 A'}
                    </option>
                    {(isSnakeBalancedStrategy ? SNAKE_STRONG_IDS : ALL_CORE_IDS).map((id) => (
                      <option key={id} value={id}>
                        {id.toUpperCase()} (PB {memberById.get(id)?.pb ?? '-'})
                      </option>
                    ))}
                  </select>
                  <span className="text-xs font-extrabold text-[#8E640C]">+</span>
                  <select
                    value={pairPickB}
                    onChange={(e) => setPairPickB(e.target.value as CoreMemberId | '')}
                    className="font-mono-num flex-1 rounded-lg border border-[#14533C]/20 bg-white px-2.5 py-1.5 text-xs font-bold text-[#0E3B2B]"
                  >
                    <option value="">
                      {isSnakeBalancedStrategy ? '选择搭档 (CSL/CLT/LMZ/LJ)' : '选择球友 B'}
                    </option>
                    {(isSnakeBalancedStrategy
                      ? SNAKE_OTHER_IDS
                      : ALL_CORE_IDS.filter((id) => id !== pairPickA)
                    ).map((id) => (
                      <option key={id} value={id}>
                        {id.toUpperCase()} (PB {memberById.get(id)?.pb ?? '-'})
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={draft.preferredPairs.length >= MASTERS_MAX_PREFERRED_PAIRS}
                    onClick={addPreferredPair}
                    className="cursor-pointer inline-flex items-center gap-1 rounded-lg bg-[#0E3B2B] px-3 py-1.5 text-xs font-bold text-[#E5C16C] hover:bg-[#14533C] disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    {draft.preferredPairs.length >= MASTERS_MAX_PREFERRED_PAIRS
                      ? '已满 3 组'
                      : `添加这组 (${draft.preferredPairs.length}/${MASTERS_MAX_PREFERRED_PAIRS})`}
                  </button>
                </div>

                {/* My Chosen Pairs */}
                {draft.preferredPairs.length > 0 && (
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {draft.preferredPairs.map((pairKey) => (
                      <span
                        key={pairKey}
                        className="inline-flex items-center gap-1 rounded-lg bg-[#0E3B2B] px-2.5 py-1 text-[11px] font-bold text-[#E5C16C]"
                      >
                        <span className="font-mono-num">{formatPairLabel(pairKey)}</span>
                        <button
                          type="button"
                          onClick={() => removePreferredPair(pairKey)}
                          className="cursor-pointer rounded-full p-0.5 hover:bg-white/20"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}

                {/* Anonymous Popular Pair Leaderboard */}
                <div className="mt-3 border-t border-[#14533C]/10 pt-3">
                  <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#3C5045]">
                    <Flame className="h-3.5 w-3.5 text-orange-500" />
                    <span>当前匿名热门两两搭伙榜</span>
                  </div>
                  {rankedPairs.length > 0 ? (
                    <div className="mt-2 grid gap-1.5 sm:grid-cols-2">
                      {rankedPairs.slice(0, 8).map(([pairKey, cnt], idx) => (
                        <div
                          key={pairKey}
                          className="flex items-center justify-between rounded-lg border border-[#14533C]/12 bg-white px-2.5 py-1.5 text-xs"
                        >
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono-num text-[10px] font-bold text-[#8E640C]">
                              #{idx + 1}
                            </span>
                            <span className="font-mono-num font-extrabold text-[#0E3B2B]">
                              {formatPairLabel(pairKey)}
                            </span>
                          </div>
                          <span className="font-mono-num rounded bg-[#FAF2DC] px-1.5 py-0.5 text-[10px] font-extrabold text-[#7A5913]">
                            {cnt} 票
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="mt-1.5 text-[11px] text-[#7A8D82]">
                      还没有人推荐两两组合，快选一对你最想看的梦幻搭档投出第一票！
                    </p>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB 5: Anonymous Voting Summary Dashboard */}
          {activeTab === 'summary' && (
            <div className="mt-3 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#C59B42]/35 bg-[#FAF8F1] px-3.5 py-2.5">
                <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-[#0E3B2B]">
                  <BarChart3 className="h-4 w-4 text-[#C59B42]" />
                  <span>实时匿名汇总看板</span>
                  <span className="font-mono-num rounded-full bg-[#0E3B2B] px-2 py-0.5 text-[10px] text-[#E5C16C]">
                    已完投 {state.tally.totalVoters} / 7 人
                  </span>
                  {(state.tally.incompleteVoters ?? 0) > 0 && (
                    <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900">
                      另有 {state.tally.incompleteVoters} 人待补投必选项（未计入）
                    </span>
                  )}
                  <span className="text-[11px] font-normal text-[#5B6E64]">
                    （仅展示汇总票数，不公开任何个人选择）
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={refreshingMasters}
                    onClick={() => void handleRefreshMasters()}
                    className="cursor-pointer inline-flex items-center gap-1 rounded-lg border border-[#14533C]/20 bg-white px-2.5 py-1 text-[11px] font-bold text-[#0E3B2B] hover:bg-[#E8F0EC] disabled:opacity-60"
                  >
                    <RefreshCw className={`h-3 w-3 ${refreshingMasters ? 'animate-spin' : ''}`} />
                    {refreshingMasters ? '刷新中' : '刷新结果'}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleCopySummary()}
                    className="cursor-pointer inline-flex items-center gap-1 rounded-lg bg-[#0E3B2B] px-3 py-1 text-[11px] font-bold text-[#E5C16C] hover:bg-[#14533C]"
                  >
                    {copiedSummary ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                    {copiedSummary ? '已复制战报' : '复制战报发群'}
                  </button>
                </div>
              </div>

              <div className="grid gap-3 lg:grid-cols-2">
                {/* 1. Date Leaderboard */}
                <div className="rounded-xl border border-[#14533C]/15 bg-[#FCFBF8] p-3.5">
                  <h4 className="flex items-center gap-1.5 text-xs font-extrabold text-[#0E3B2B]">
                    <Calendar className="h-3.5 w-3.5 text-[#C59B42]" />
                    ① 决赛日期得票排行
                  </h4>
                  <div className="mt-2.5 space-y-2">
                    {rankedDates.map((d, idx) => {
                      const pct = d.votes > 0 ? Math.max(10, Math.round((d.votes / maxDateVotes) * 100)) : 0;
                      const isLeader = idx === 0 && d.votes > 0;
                      return (
                        <div key={d.id} className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <div className="flex items-center gap-1.5">
                              <span className="font-mono-num text-[10px] font-bold text-[#8E640C]">
                                #{idx + 1}
                              </span>
                              <span className="font-mono-num font-bold text-[#0E3B2B]">
                                {d.full}
                              </span>
                              <span className="text-[11px] text-[#5B6E64]">
                                {d.day} · {d.tag}
                              </span>
                              {isLeader && (
                                <span className="rounded bg-[#FAF2DC] px-1.5 py-0.5 text-[9px] font-extrabold text-[#8E640C]">
                                  领先
                                </span>
                              )}
                            </div>
                            <span className="font-mono-num font-extrabold text-[#0E3B2B]">
                              {d.votes} 票
                            </span>
                          </div>
                          <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#E5ECE7]">
                            <div
                              className={`h-full rounded-full ${
                                isLeader
                                  ? 'bg-gradient-to-r from-[#C59B42] to-[#E5B84B]'
                                  : 'bg-[#14533C]'
                              }`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* 2. Format Leaderboard */}
                <div className="rounded-xl border border-[#14533C]/15 bg-[#FCFBF8] p-3.5">
                  <h4 className="flex items-center gap-1.5 text-xs font-extrabold text-[#0E3B2B]">
                    <Trophy className="h-3.5 w-3.5 text-[#C59B42]" />
                    ② 比赛方式得票排行
                  </h4>
                  <div className="mt-2.5 space-y-2">
                    {rankedFormats.slice(0, 6).map((f, idx) => {
                      const pct = f.votes > 0 ? Math.max(10, Math.round((f.votes / maxFormatVotes) * 100)) : 0;
                      const isLeader = idx === 0 && f.votes > 0;
                      return (
                        <div key={f.id} className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <div className="flex items-center gap-1.5">
                              <span className="font-mono-num text-[10px] font-bold text-[#8E640C]">
                                #{idx + 1}
                              </span>
                              <span className="font-bold text-[#0E3B2B]">{f.name}</span>
                              <span className="rounded bg-[#E8F0EC] px-1.5 py-0.5 text-[9px] font-semibold text-[#3C5045]">
                                {f.category}
                              </span>
                              {isLeader && (
                                <span className="rounded bg-[#FAF2DC] px-1.5 py-0.5 text-[9px] font-extrabold text-[#8E640C]">
                                  领先
                                </span>
                              )}
                            </div>
                            <span className="font-mono-num font-extrabold text-[#0E3B2B]">
                              {f.votes} 票
                            </span>
                          </div>
                          <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#E5ECE7]">
                            <div
                              className={`h-full rounded-full ${
                                isLeader
                                  ? 'bg-gradient-to-r from-[#C59B42] to-[#E5B84B]'
                                  : 'bg-[#14533C]'
                              }`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* 3. Handicap Consensus Table */}
                <div className="rounded-xl border border-[#14533C]/15 bg-[#FCFBF8] p-3.5">
                  <h4 className="flex items-center gap-1.5 text-xs font-extrabold text-[#0E3B2B]">
                    <Scale className="h-3.5 w-3.5 text-[#C59B42]" />
                    ③ 个人赛 7 人让杆参考表（票王 & 均值）
                  </h4>
                  <div className="mt-2.5 space-y-1.5">
                    {handicapSummaryRows.map((row) => (
                      <div
                        key={row.memberId}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#14533C]/10 bg-white px-2.5 py-1.5 text-xs"
                      >
                        <div className="flex items-center gap-2">
                          <span className="font-mono-num w-9 font-extrabold text-[#0E3B2B]">
                            {row.memberId.toUpperCase()}
                          </span>
                          <span className="font-mono-num text-[10px] text-[#64786D]">
                            PB {row.pb ?? '-'}
                          </span>
                          {row.fixed !== 0 && (
                            <div className="hidden items-center gap-1 sm:flex">
                              {row.breakdown.map((b) => (
                                <span
                                  key={b.stroke}
                                  className="font-mono-num rounded bg-[#F5F3EC] px-1.5 py-0.5 text-[10px] text-[#4B6156]"
                                >
                                  {b.stroke === 0 ? '0' : `+${b.stroke}`}:{b.votes}票
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                        <div className="font-mono-num text-right">
                          {row.fixed === 0 ? (
                            <span className="rounded bg-[#0E3B2B] px-2 py-0.5 text-[10px] font-bold text-[#E5C16C]">
                              固定 0 杆
                            </span>
                          ) : row.topOption !== null ? (
                            <span className="text-[11px] font-extrabold text-[#8E640C]">
                              票王 {row.topOption === 0 ? '0杆' : `+${row.topOption}杆`}
                              <span className="ml-1.5 font-normal text-[#5B6E64]">
                                (均值 {row.avg})
                              </span>
                            </span>
                          ) : (
                            <span className="text-[10px] text-[#94A39A]">暂无票数</span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* 4. Pairing Strategy + Top Pairs */}
                <div className="rounded-xl border border-[#14533C]/15 bg-[#FCFBF8] p-3.5">
                  <h4 className="flex items-center gap-1.5 text-xs font-extrabold text-[#0E3B2B]">
                    <Handshake className="h-3.5 w-3.5 text-[#C59B42]" />
                    ④ 分组赛分队方式 & 热门两两搭档
                  </h4>

                  <div className="mt-2.5 space-y-1.5">
                    {rankedStrategies.map((st, idx) => (
                      <div
                        key={st.id}
                        className="flex items-center justify-between rounded-lg border border-[#14533C]/10 bg-white px-2.5 py-1.5 text-xs"
                      >
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono-num text-[10px] font-bold text-[#8E640C]">
                            #{idx + 1}
                          </span>
                          <span className="font-bold text-[#0E3B2B]">{st.name}</span>
                        </div>
                        <span className="font-mono-num font-extrabold text-[#0E3B2B]">
                          {st.votes} 票
                        </span>
                      </div>
                    ))}
                  </div>

                  <div className="mt-3 border-t border-[#14533C]/10 pt-2.5">
                    <div className="text-[11px] font-bold text-[#3C5045]">🔥 匿名热门搭伙 CP Top 6</div>
                    {rankedPairs.length > 0 ? (
                      <div className="mt-1.5 grid grid-cols-2 gap-1.5">
                        {rankedPairs.slice(0, 6).map(([pairKey, cnt], idx) => (
                          <div
                            key={pairKey}
                            className="flex items-center justify-between rounded-lg border border-[#C59B42]/30 bg-[#FAF7EE] px-2.5 py-1 text-xs"
                          >
                            <span className="font-mono-num font-extrabold text-[#0E3B2B]">
                              #{idx + 1} {formatPairLabel(pairKey)}
                            </span>
                            <span className="font-mono-num text-[10px] font-bold text-[#8E640C]">
                              {cnt} 票
                            </span>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="mt-1 text-[11px] text-[#7A8D82]">暂无搭伙组合投票。</p>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 6: Official Multi-Format Scoreboard & Auto-Handicap Ranking */}
          {activeTab === 'scores' && (
            <MastersScoreboardPanel
              members={members}
              state={state}
              myMemberId={myMemberId}
              isAdmin={isAdmin}
              dateOptions={MASTERS_DATE_OPTIONS}
              formatOptions={MASTERS_FORMAT_OPTIONS}
              handicapSummaryRows={handicapSummaryRows}
              topVotedDateId={topVotedDateId}
              topVotedFormatId={topVotedFormatId}
              onOpenAuth={onOpenAuth}
              onRefreshState={onRefreshState}
              onFlash={onFlash}
            />
          )}

          {/* Persistent Sequential Navigation & Anonymous Submit Bar (only while actively voting) */}
          {showVotingWizard && isParticipant && activeTab !== 'scores' && (
          <div className="mt-4 flex flex-col gap-2.5 rounded-xl border border-[#C59B42]/45 bg-gradient-to-r from-[#FAF7EE] via-[#FCFBF7] to-[#F4F8F5] px-3.5 py-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#3C5045]">
              <Vote className="h-4 w-4 shrink-0 text-[#0E3B2B]" />
              <span>
                我的匿名选票：日期 <strong>{draft.dates.length}</strong> 项 · 赛制{' '}
                <strong>{draft.formats.length}</strong> 项
                {needsHandicapStep && (
                  <>
                    {' '}· 让杆{' '}
                    <strong className={hasAllHandicaps ? 'text-emerald-700' : 'text-amber-700'}>
                      {filledHandicapCount}/6
                    </strong>{' '}
                    人{!hasAllHandicaps && <span className="text-[11px] text-amber-700">（必投）</span>}
                  </>
                )}
                {needsPairingStep ? (
                  <>
                    {' '}· 分队{' '}
                    <strong className={hasPairingStrategy ? 'text-emerald-700' : 'text-amber-700'}>
                      {hasPairingStrategy ? '已选' : '必投'}
                    </strong>
                    {' '}· 搭档 <strong>{draft.preferredPairs.length}/{MASTERS_MAX_PREFERRED_PAIRS}</strong> 组
                  </>
                ) : hasFormatSelected ? (
                  <span className="ml-1 text-[11px] text-[#64786D]">（纯个人赛 · 无需搭伙）</span>
                ) : null}
                {hasUnsavedVote && (
                  <span className="ml-2 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-900">
                    有未提交更改
                  </span>
                )}
              </span>
            </div>

            <div className="flex shrink-0 flex-wrap items-center gap-2">
              {isWizardTab && prevWizardStep && (
                <button
                  type="button"
                  onClick={() => setActiveTab(prevWizardStep)}
                  className="cursor-pointer inline-flex items-center gap-1 rounded-xl border border-[#14533C]/20 bg-white px-3 py-2 text-xs font-bold text-[#0E3B2B] hover:bg-[#E8F0EC]"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                  上一步
                </button>
              )}

              {isWizardTab && nextWizardStep && (
                <button
                  type="button"
                  disabled={!canGoNext}
                  onClick={() => handleSelectTab(nextWizardStep)}
                  className="cursor-pointer inline-flex items-center gap-1 rounded-xl bg-[#0E3B2B] px-4 py-2 text-xs font-extrabold text-[#E5C16C] shadow-sm transition hover:bg-[#14533C] disabled:cursor-not-allowed disabled:opacity-45"
                >
                  <span>
                    下一步：
                    {nextWizardStep === 'formats'
                      ? '选比赛方式'
                      : nextWizardStep === 'handicaps'
                        ? '个人赛让杆'
                        : '分组赛搭伙'}
                  </span>
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              )}

              {(isOnFinalVoteStep || (activeTab === 'summary' && (hasUnsavedVote || isIncompleteLegacyVote))) && (
                <button
                  type="button"
                  disabled={
                    submittingVote ||
                    !hasDateSelected ||
                    !hasFormatSelected ||
                    !hasAllHandicaps ||
                    missingPairingStrategy
                  }
                  onClick={() => void handleSubmitBallot()}
                  className="cursor-pointer inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#0E3B2B] px-4 py-2 text-xs font-extrabold text-[#E5C16C] shadow-sm transition hover:bg-[#14533C] disabled:cursor-not-allowed disabled:opacity-55"
                >
                  {submittingVote ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Lock className="h-3.5 w-3.5" />
                  )}
                  {submittingVote
                    ? '提交中...'
                    : !hasAllHandicaps
                      ? `还差 ${6 - filledHandicapCount} 人让杆待选`
                      : missingPairingStrategy
                        ? '请先选分组赛分队方式'
                        : isLoadedBallotComplete
                          ? '更新我的匿名选票'
                          : '提交我的匿名选票'}
                </button>
              )}

              {activeTab === 'summary' && !hasUnsavedVote && !isIncompleteLegacyVote && (
                <button
                  type="button"
                  onClick={() => setActiveTab('dates')}
                  className="cursor-pointer inline-flex items-center gap-1 rounded-xl border border-[#0E3B2B]/25 bg-white px-3.5 py-2 text-xs font-bold text-[#0E3B2B] hover:bg-[#E8F0EC]"
                >
                  {isLoadedBallotComplete ? '继续修改投票' : '开始匿名投票'}
                </button>
              )}
            </div>
          </div>
          )}
          {/* 1-on-1 Exclusive Betting & Dinner Party Section */}
          <MastersBettingPanel
            members={members}
            mastersState={state}
            lockInfo={lockInfo}
            currentUser={currentUser}
            onOpenAuth={onOpenAuth}
            onRefreshState={onRefreshState}
            onFlash={onFlash}
          />

          {/* Fan & Absent Core Member Cheering Section for Year-End Masters */}
          <EventCheersPanel
            eventKey={state.eventId || 'masters-2026'}
            eventLabel="2026 年终总决赛 · Bukit Jalil Masters"
            members={members}
            participantStatusMap={
              Object.fromEntries(
                members.map((m) => [
                  m.id,
                  (state.signups[m.id as CoreMemberId]?.status ?? 'none') as CheerParticipantStatus,
                ]),
              ) as Partial<Record<CoreMemberId, CheerParticipantStatus>>
            }
            eventCheers={eventCheers}
            currentUser={currentUser}
            isCoreNonParticipant={isCoreAbsent}
            coreNeedRsvpOutHint="如你本次年终大赛不参加，先在上方点击「🙅 遗憾缺席」，即可解锁点赞助威与晚饭局独家押注！"
            onOpenAuth={onOpenAuth}
            onRefreshState={onRefreshState}
            onFlash={onFlash}
            variant="masters"
          />
        </div>
      </div>
    </div>
  );
}
