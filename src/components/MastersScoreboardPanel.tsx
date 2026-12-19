import { useEffect, useMemo, useState } from 'react';
import {
  Award,
  Check,
  Copy,
  Crown,
  Flame,
  Loader2,
  Lock,
  Plus,
  Save,
  Settings2,
  Shield,
  Sparkles,
  Trash2,
  Trophy,
  Unlock,
  Users,
  Wand2,
} from 'lucide-react';
import type {
  CoreMemberId,
  MastersConfig,
  MastersPublicState,
  MastersScoreEntry,
  MastersTeamEntry,
  SquadMember,
} from '../types';
import {
  deleteMastersScore,
  saveMastersConfig,
  upsertMastersScore,
} from '../services/golfBackend';

export interface MastersDateMeta {
  readonly id: string;
  readonly label: string;
  readonly full: string;
  readonly day: string;
  readonly tag: string;
}

export interface MastersFormatMeta {
  readonly id: string;
  readonly name: string;
  readonly en: string;
  readonly category: string;
  readonly needsHandicap: boolean;
  readonly needsPairing: boolean;
  readonly desc: string;
}

export interface HandicapSummaryRow {
  memberId: CoreMemberId;
  fixed?: number;
  options: number[];
  topOption: number | null;
  avg: string | null;
}

interface MastersScoreboardPanelProps {
  members: (SquadMember & { isClaimed: boolean; roundCount: number })[];
  state: MastersPublicState;
  myMemberId: CoreMemberId | null;
  isAdmin: boolean;
  dateOptions: readonly MastersDateMeta[];
  formatOptions: readonly MastersFormatMeta[];
  handicapSummaryRows: HandicapSummaryRow[];
  topVotedDateId: string;
  topVotedFormatId: string;
  topVotedDualRuleId?: 'dual-points' | 'dual-team-shield' | '';
  onOpenAuth: (mode: 'login' | 'register') => void;
  onRefreshState: () => Promise<void>;
  onFlash: (msg: string) => void;
}

const ALL_CORE_IDS: CoreMemberId[] = ['adx', 'jhm', 'jmh', 'csl', 'clt', 'lmz', 'lj'];

const DEFAULT_HANDICAPS: Record<CoreMemberId, number> = {
  adx: 0,
  jhm: 1,
  jmh: 10,
  csl: 10,
  clt: 15,
  lmz: 20,
  lj: 30,
};

const TEAM_FORMATS = new Set(['scramble-2', 'best-ball-2', 'combo-dual', 'vegas-wolf']);
const POINTS_FORMAT_LABELS: Record<string, { label: string; unit: string; placeholder: string }> = {
  skins: { label: '抓皮数 (Skins)', unit: '张皮', placeholder: '例: 4' },
  stableford: { label: 'Stableford 积分', unit: '分', placeholder: '例: 36' },
  'match-play': { label: '比洞赛积分', unit: '分', placeholder: '例: 3' },
  'vegas-wolf': { label: '狼王/维加斯积分', unit: '分', placeholder: '例: 18' },
};

const FORMAT_SCORING_HINTS: Record<string, string> = {
  'net-stroke':
    '个人让杆比杆赛：录入个人前9/后9杆数，系统自动按「总杆 - 官方让杆 = 净杆」排定绿夹克名次（同净杆先比后9，再比低让杆）。',
  'scramble-2':
    '两人最佳球位分组赛：每队共用一球完赛，管理员在上方「敲定规则与分组」中填写每队的团队前9/后9及团队让杆，自动计算团队净杆排名。',
  'best-ball-2':
    '两人最佳成绩分组赛：录入个人 18 洞成绩后，系统同时展示个人净杆与队伍成绩；若现场记录了逐洞最佳杆数，管理员也可在分组配置中直填团队前9/后9。',
  'combo-dual':
    '个人 + 分组双轨赛：球友录入个人 18 洞成绩后，系统同时自动算出「个人净杆榜」与「双人搭档净杆榜」，一轮诞生两位/两项冠军！',
  skins:
    '逐洞抓皮赛：填写个人 18 洞杆数与本场「抓皮数」，主榜按抓皮数由高到低排序（同皮数比净杆）。',
  stableford:
    '史特伯福德积分赛：填写个人 18 洞杆数与「Stableford 积分」，主榜按积分由高到低排序（同分比净杆）。',
  'match-play':
    '净杆比洞擂台赛：填写个人 18 洞杆数与「比洞赛胜场/积分」，主榜按比洞积分由高到低排序（同分比净杆）。',
  'vegas-wolf':
    '拉斯维加斯 / 狼王赛：填写个人杆数与本场「狼王/维加斯积分」，同时支持按个人与分组双视角排名。',
};

function getNormalizedConfig(raw?: MastersConfig): MastersConfig {
  return {
    finalDate: raw?.finalDate ?? '',
    finalFormat: raw?.finalFormat || 'combo-dual',
    finalHandicaps: {
      ...DEFAULT_HANDICAPS,
      ...(raw?.finalHandicaps ?? {}),
      adx: 0,
    },
    teams: Array.isArray(raw?.teams) ? raw.teams : [],
    rulesLocked: Boolean(raw?.rulesLocked),
    updatedAt: raw?.updatedAt ?? null,
  };
}

export function MastersScoreboardPanel({
  members,
  state,
  myMemberId,
  isAdmin,
  dateOptions,
  formatOptions,
  handicapSummaryRows,
  topVotedDateId,
  topVotedFormatId,
  topVotedDualRuleId = '',
  onOpenAuth,
  onRefreshState,
  onFlash,
}: MastersScoreboardPanelProps) {
  const config = useMemo(() => getNormalizedConfig(state.config), [state.config]);
  const [activeDualRule, setActiveDualRule] = useState<'dual-points' | 'dual-team-shield'>(() =>
    topVotedDualRuleId === 'dual-team-shield' ? 'dual-team-shield' : 'dual-points',
  );
  useEffect(() => {
    if (topVotedDualRuleId === 'dual-points' || topVotedDualRuleId === 'dual-team-shield') {
      setActiveDualRule(topVotedDualRuleId);
    }
  }, [topVotedDualRuleId]);
  const scores = useMemo(() => state.scores ?? [], [state.scores]);

  const memberById = useMemo(() => {
    const map = new Map<string, (typeof members)[number]>();
    members.forEach((m) => map.set(m.id, m));
    return map;
  }, [members]);

  const scoreByMember = useMemo(() => {
    const map = new Map<CoreMemberId, MastersScoreEntry>();
    scores.forEach((s) => map.set(s.memberId, s));
    return map;
  }, [scores]);

  const formatMeta = useMemo(
    () => formatOptions.find((f) => f.id === config.finalFormat) ?? formatOptions[0],
    [formatOptions, config.finalFormat],
  );

  const dateMeta = useMemo(
    () => dateOptions.find((d) => d.id === config.finalDate),
    [dateOptions, config.finalDate],
  );

  const isTeamFormat = TEAM_FORMATS.has(config.finalFormat);
  const isPureTeamScramble = config.finalFormat === 'scramble-2';
  const pointsMeta = POINTS_FORMAT_LABELS[config.finalFormat] ?? null;

  // JMH Admin Config Editor State
  const [showConfigEditor, setShowConfigEditor] = useState(false);
  const [cfgDraft, setCfgDraft] = useState<MastersConfig>(config);
  const [savingConfig, setSavingConfig] = useState(false);

  useEffect(() => {
    setCfgDraft(config);
  }, [config]);

  // Score Entry Form State
  const [targetMember, setTargetMember] = useState<CoreMemberId>(myMemberId ?? 'jmh');
  const [front9Str, setFront9Str] = useState('45');
  const [back9Str, setBack9Str] = useState('45');
  const [parsStr, setParsStr] = useState('4');
  const [birdiesStr, setBirdiesStr] = useState('0');
  const [bonusStr, setBonusStr] = useState('0');
  const [noteStr, setNoteStr] = useState('');
  const [savingScore, setSavingScore] = useState(false);
  const [deletingScore, setDeletingScore] = useState(false);
  const [copiedReport, setCopiedReport] = useState(false);

  useEffect(() => {
    if (myMemberId && !isAdmin) {
      setTargetMember(myMemberId);
    } else if (myMemberId && !targetMember) {
      setTargetMember(myMemberId);
    }
  }, [myMemberId, isAdmin, targetMember]);

  // Sync score form whenever targetMember or cloud scores update
  useEffect(() => {
    const existing = scoreByMember.get(targetMember);
    if (existing) {
      setFront9Str(String(existing.front9));
      setBack9Str(String(existing.back9));
      setParsStr(String(existing.pars ?? 0));
      setBirdiesStr(String(existing.birdies ?? 0));
      setBonusStr(String(existing.bonusPoints ?? 0));
      setNoteStr(existing.note ?? '');
    } else {
      const m = memberById.get(targetMember);
      const estHalf = m ? Math.round((m.avgScore || m.pb + 4) / 2) : 45;
      setFront9Str(String(estHalf));
      setBack9Str(String(estHalf));
      setParsStr('4');
      setBirdiesStr('0');
      setBonusStr('0');
      setNoteStr('');
    }
  }, [targetMember, scoreByMember, memberById]);

  const previewFront9 = Number(front9Str) || 0;
  const previewBack9 = Number(back9Str) || 0;
  const previewGross = previewFront9 + previewBack9;
  const targetHcp = config.finalHandicaps[targetMember] ?? DEFAULT_HANDICAPS[targetMember] ?? 0;
  const previewNet = previewGross - targetHcp;

  // Individual Ranked Standings
  const individualStandings = useMemo(() => {
    return scores
      .map((s) => {
        const hcp = config.finalHandicaps[s.memberId] ?? DEFAULT_HANDICAPS[s.memberId] ?? 0;
        const net = s.gross - hcp;
        return {
          ...s,
          hcp,
          net,
          toParNet: net - 72,
          pb: memberById.get(s.memberId)?.pb,
        };
      })
      .sort((a, b) => {
        if (pointsMeta) {
          if (b.bonusPoints !== a.bonusPoints) return b.bonusPoints - a.bonusPoints;
        }
        if (a.net !== b.net) return a.net - b.net;
        if (a.back9 !== b.back9) return a.back9 - b.back9;
        if (a.hcp !== b.hcp) return a.hcp - b.hcp;
        return a.gross - b.gross;
      });
  }, [scores, config.finalHandicaps, memberById, pointsMeta]);

  const missingCardMembers = useMemo(() => {
    const scoredIds = new Set(scores.map((s) => s.memberId));
    return ALL_CORE_IDS.filter(
      (id) => state.signups[id]?.status === 'in' && !scoredIds.has(id),
    );
  }, [scores, state.signups]);

  // Team Ranked Standings (Scramble / Best Ball / Combo Dual / Vegas-Wolf)
  const teamStandings = useMemo(() => {
    if (!config.teams.length) return [];
    return config.teams
      .map((team) => {
        const hasManualTeamScore =
          typeof team.front9 === 'number' &&
          team.front9 > 0 &&
          typeof team.back9 === 'number' &&
          team.back9 > 0;

        const memberRows = team.members.map((mId) => {
          const s = scoreByMember.get(mId);
          const hcp = config.finalHandicaps[mId] ?? DEFAULT_HANDICAPS[mId] ?? 0;
          return {
            memberId: mId,
            score: s,
            hcp,
            net: s ? s.gross - hcp : null,
          };
        });
        const completedMembers = memberRows.filter((r) => r.score !== undefined);
        const allComplete =
          team.members.length > 0 && completedMembers.length === team.members.length;

        let gross: number | null = null;
        let net: number | null = null;
        let pointsSum: number | null = null;
        let modeNote = '';

        if (hasManualTeamScore) {
          gross = (team.front9 ?? 0) + (team.back9 ?? 0);
          net = gross - (team.teamHandicap ?? 0);
          modeNote = `团队直录 ${team.front9}+${team.back9}`;
        } else if (completedMembers.length > 0) {
          if (config.finalFormat === 'vegas-wolf') {
            pointsSum = completedMembers.reduce((sum, r) => sum + (r.score?.bonusPoints ?? 0), 0);
          }
          const avgGross =
            completedMembers.reduce((sum, r) => sum + (r.score?.gross ?? 0), 0) /
            completedMembers.length;
          const avgNet =
            completedMembers.reduce((sum, r) => sum + (r.net ?? 0), 0) / completedMembers.length;
          // Normalize to 2-player total so a 3-player group can compare fairly with 2-player teams
          gross = Math.round(avgGross * 2 * 10) / 10;
          net = Math.round(avgNet * 2 * 10) / 10;
          modeNote = allComplete
            ? team.members.length === 2
              ? '双人个人净杆合计'
              : `${team.members.length}人组按双人均值折算`
            : `已交卡 ${completedMembers.length}/${team.members.length} 人`;
        }

        return {
          team,
          memberRows,
          completedCount: completedMembers.length,
          allComplete,
          hasManualTeamScore,
          gross,
          net,
          pointsSum,
          modeNote,
        };
      })
      .sort((a, b) => {
        const aReady = a.net !== null || a.pointsSum !== null;
        const bReady = b.net !== null || b.pointsSum !== null;
        if (aReady !== bReady) return aReady ? -1 : 1;
        if (config.finalFormat === 'vegas-wolf' && a.pointsSum !== null && b.pointsSum !== null) {
          if (b.pointsSum !== a.pointsSum) return b.pointsSum - a.pointsSum;
        }
        if (a.net !== null && b.net !== null && a.net !== b.net) return a.net - b.net;
        return a.team.name.localeCompare(b.team.name);
      });
  }, [config.teams, config.finalHandicaps, config.finalFormat, scoreByMember]);

  // Admin helper: import vote consensus into config draft
  const handleImportFromVote = (mode: 'top' | 'avg') => {
    const nextHcps: Partial<Record<CoreMemberId, number>> = { adx: 0 };
    for (const row of handicapSummaryRows) {
      if (row.fixed === 0) {
        nextHcps[row.memberId] = 0;
      } else if (mode === 'top' && row.topOption !== null) {
        nextHcps[row.memberId] = row.topOption;
      } else if (mode === 'avg' && row.avg !== null) {
        nextHcps[row.memberId] = Math.round(Number(row.avg));
      } else {
        nextHcps[row.memberId] =
          cfgDraft.finalHandicaps[row.memberId] ?? DEFAULT_HANDICAPS[row.memberId];
      }
    }
    setCfgDraft((prev) => ({
      ...prev,
      finalDate: topVotedDateId || prev.finalDate,
      finalFormat: topVotedFormatId || prev.finalFormat,
      finalHandicaps: nextHcps,
    }));
    onFlash(
      mode === 'top'
        ? '📥 已一键导入匿名投票领先日期、赛制与票王让杆（点「保存规则」即可生效）'
        : '📊 已按投票均值（四舍五入）填充 7 人让杆（点「保存规则」即可生效）',
    );
  };

  // Admin helper: auto snake-pair confirmed (or all) members
  const handleAutoSnakeTeams = () => {
    const activeIds = ALL_CORE_IDS.filter((id) => state.signups[id]?.status === 'in');
    const pool = activeIds.length >= 4 ? activeIds : [...ALL_CORE_IDS];
    const sortedByStrength = [...pool].sort((a, b) => {
      const pbA = memberById.get(a)?.pb ?? 99;
      const pbB = memberById.get(b)?.pb ?? 99;
      return pbA - pbB;
    });

    const teams: MastersTeamEntry[] = [];
    const labels = ['A 组', 'B 组', 'C 组', 'D 组'];
    let left = 0;
    let right = sortedByStrength.length - 1;
    let idx = 0;
    while (left < right) {
      const m1 = sortedByStrength[left++];
      const m2 = sortedByStrength[right--];
      const h1 = cfgDraft.finalHandicaps[m1] ?? DEFAULT_HANDICAPS[m1] ?? 0;
      const h2 = cfgDraft.finalHandicaps[m2] ?? DEFAULT_HANDICAPS[m2] ?? 0;
      // USGA 2-man Scramble recommended handicap: 35% low + 15% high
      const suggestedTeamHcp = Math.round(Math.min(h1, h2) * 0.35 + Math.max(h1, h2) * 0.15);
      teams.push({
        id: `team-${idx + 1}`,
        name: labels[idx] ?? `第 ${idx + 1} 组`,
        members: [m1, m2],
        teamHandicap: suggestedTeamHcp,
        front9: null,
        back9: null,
        note: '',
      });
      idx += 1;
    }
    // If odd number of players, place the middle seed into the last team as a 3-player group
    if (left === right && teams.length > 0) {
      teams[teams.length - 1].members.push(sortedByStrength[left]);
    }
    setCfgDraft((prev) => ({ ...prev, teams }));
    onFlash('✨ 已按 PB 实力蛇形均衡生成分组方案（可继续微调成员与团队让杆）');
  };

  const handleAddEmptyTeam = () => {
    const nextIdx = cfgDraft.teams.length + 1;
    const labels = ['A 组', 'B 组', 'C 组', 'D 组'];
    setCfgDraft((prev) => ({
      ...prev,
      teams: [
        ...prev.teams,
        {
          id: `team-${Date.now().toString(36)}`,
          name: labels[nextIdx - 1] ?? `第 ${nextIdx} 组`,
          members: [],
          teamHandicap: 0,
          front9: null,
          back9: null,
          note: '',
        },
      ],
    }));
  };

  const handleUpdateTeam = (teamId: string, updater: (t: MastersTeamEntry) => MastersTeamEntry) => {
    setCfgDraft((prev) => ({
      ...prev,
      teams: prev.teams.map((t) => (t.id === teamId ? updater(t) : t)),
    }));
  };

  const handleToggleTeamMember = (teamId: string, memberId: CoreMemberId) => {
    setCfgDraft((prev) => ({
      ...prev,
      teams: prev.teams.map((t) => {
        if (t.id !== teamId) {
          // Remove from other teams so each member belongs to at most 1 team
          return { ...t, members: t.members.filter((m) => m !== memberId) };
        }
        const exists = t.members.includes(memberId);
        const nextMembers = exists
          ? t.members.filter((m) => m !== memberId)
          : [...t.members, memberId].slice(0, 3);
        return { ...t, members: nextMembers };
      }),
    }));
  };

  const handleSaveConfig = async () => {
    setSavingConfig(true);
    try {
      await saveMastersConfig({
        finalDate: cfgDraft.finalDate,
        finalFormat: cfgDraft.finalFormat,
        finalHandicaps: { ...cfgDraft.finalHandicaps, adx: 0 },
        teams: cfgDraft.teams,
        rulesLocked: cfgDraft.rulesLocked,
      });
      await onRefreshState();
      setShowConfigEditor(false);
      onFlash('🏆 已保存 Bukit Jalil Masters 2026 官方赛制与让杆规则！');
    } catch (err) {
      onFlash(err instanceof Error ? err.message : '保存规则失败');
    } finally {
      setSavingConfig(false);
    }
  };

  const handleSaveScore = async () => {
    if (!myMemberId) {
      onOpenAuth('login');
      return;
    }
    const f9 = Number(front9Str);
    const b9 = Number(back9Str);
    if (!Number.isFinite(f9) || f9 < 25 || f9 > 95 || !Number.isFinite(b9) || b9 < 25 || b9 > 95) {
      onFlash('前 9 与后 9 杆数须在 25 ~ 95 之间');
      return;
    }
    setSavingScore(true);
    try {
      await upsertMastersScore({
        front9: f9,
        back9: b9,
        pars: Number(parsStr) || 0,
        birdies: Number(birdiesStr) || 0,
        bonusPoints: pointsMeta ? Number(bonusStr) || 0 : 0,
        note: noteStr,
        targetMemberId: isAdmin ? targetMember : myMemberId,
      });
      await onRefreshState();
      onFlash(
        `⛳ 已保存 ${(isAdmin ? targetMember : myMemberId).toUpperCase()} 总决赛成绩：总杆 ${f9 + b9} / 净杆 ${f9 + b9 - targetHcp}！`,
      );
    } catch (err) {
      onFlash(err instanceof Error ? err.message : '保存成绩失败');
    } finally {
      setSavingScore(false);
    }
  };

  const handleDeleteScore = async (memberId: CoreMemberId) => {
    setDeletingScore(true);
    try {
      await deleteMastersScore(memberId);
      await onRefreshState();
      onFlash(`已清空 ${memberId.toUpperCase()} 的总决赛成绩`);
    } catch (err) {
      onFlash(err instanceof Error ? err.message : '删除成绩失败');
    } finally {
      setDeletingScore(false);
    }
  };

  // Map each core member to their 1-on-1 off-course bettor (if any)
  const betByTarget = useMemo(() => {
    const map = new Map<CoreMemberId, { bettorName: string; joinDinner: boolean }>();
    for (const b of state.bets ?? []) {
      const label = b.bettorMemberId ? b.bettorMemberId.toUpperCase() : `@${b.bettorUsername}`;
      map.set(b.targetMemberId, { bettorName: label, joinDinner: b.joinDinner });
    }
    return map;
  }, [state.bets]);

  // Dual-Track 3-Person Automatic Punishment Settlement (方案一 vs 方案三)
  const dualTrackSettlement = useMemo(() => {
    if (config.finalFormat !== 'combo-dual' || individualStandings.length < 3) {
      return null;
    }
    const readyTeams = teamStandings.filter((t) => t.net !== null);
    const teamRankByMember = new Map<CoreMemberId, { teamName: string; teamRank: number }>();
    readyTeams.forEach((t, idx) => {
      const rank = idx + 1;
      for (const mId of t.team.members) {
        teamRankByMember.set(mId, { teamName: t.team.name, teamRank: rank });
      }
    });
    const championTeamMembers = new Set<CoreMemberId>(
      readyTeams[0]?.team.members ?? [],
    );

    const rows = individualStandings.map((row, idx) => {
      const indRank = idx + 1;
      const tInfo = teamRankByMember.get(row.memberId) ?? null;
      const teamRank = tInfo?.teamRank ?? null;
      const teamPoints = teamRank !== null ? teamRank * 2 : null;
      const compositeScore = teamPoints !== null ? indRank + teamPoints : null;
      const isTeamShielded = championTeamMembers.has(row.memberId);
      const bettor = betByTarget.get(row.memberId) ?? null;
      return {
        memberId: row.memberId,
        indRank,
        net: row.net,
        gross: row.gross,
        back9: row.back9,
        hcp: row.hcp,
        teamName: tInfo?.teamName ?? '未分组',
        teamRank,
        compositeScore,
        isTeamShielded,
        bettor,
      };
    });

    const hasTeamsScored = readyTeams.length > 0 && rows.every((r) => r.teamRank !== null);

    let punishedIds = new Set<CoreMemberId>();
    let orderedForDisplay = rows;

    if (activeDualRule === 'dual-points') {
      // 方案一：综合分 = 个人净杆名次 + 团队名次 × 2（分数越大越差，取最高 3 人受罚；同分比个人净杆更高者）
      const byWorst = [...rows].sort((a, b) => {
        const ca = a.compositeScore ?? a.indRank;
        const cb = b.compositeScore ?? b.indRank;
        if (cb !== ca) return cb - ca;
        if (b.net !== a.net) return b.net - a.net;
        if (b.back9 !== a.back9) return b.back9 - a.back9;
        return b.gross - a.gross;
      });
      punishedIds = new Set(byWorst.slice(0, 3).map((r) => r.memberId));
      orderedForDisplay = [...byWorst].reverse(); // best -> worst for clean reading
    } else {
      // 方案三：团队第 1 名全员免死，其余按个人净杆从高到低取最差 3 人受罚
      const eligible = rows.filter((r) => !r.isTeamShielded);
      const byWorst = [...eligible].sort((a, b) => {
        if (b.net !== a.net) return b.net - a.net;
        if (b.back9 !== a.back9) return b.back9 - a.back9;
        return b.gross - a.gross;
      });
      punishedIds = new Set(byWorst.slice(0, 3).map((r) => r.memberId));
      orderedForDisplay = rows;
    }

    const punishedList = orderedForDisplay
      .filter((r) => punishedIds.has(r.memberId))
      .reverse();

    return {
      hasTeamsScored,
      orderedForDisplay,
      punishedIds,
      punishedList,
      championTeamName: readyTeams[0]?.team.name ?? null,
    };
  }, [config.finalFormat, individualStandings, teamStandings, activeDualRule, betByTarget]);

  const handleCopyAwardReport = async () => {
    const lines: string[] = [
      '🏆 Bukit Jalil Masters 2026 · 官方决赛成绩战报',
      `📅 决赛日：${dateMeta ? `${dateMeta.full} (${dateMeta.day})` : config.finalDate || '待定'}`,
      `⛳ 赛制：${formatMeta.name} (${formatMeta.en})`,
    ];

    if (teamStandings.length > 0 && isTeamFormat) {
      lines.push('', '🤝 分组赛排名：');
      teamStandings.forEach((row, idx) => {
        const medal = idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : `#${idx + 1}`;
        const names = row.team.members.map((m) => m.toUpperCase()).join('+');
        if (config.finalFormat === 'vegas-wolf' && row.pointsSum !== null) {
          lines.push(`  ${medal} ${row.team.name} (${names})：${row.pointsSum} 分`);
        } else if (row.net !== null) {
          lines.push(
            `  ${medal} ${row.team.name} (${names})：净杆 ${row.net}（总杆 ${row.gross}）`,
          );
        } else {
          lines.push(`  · ${row.team.name} (${names})：待完赛`);
        }
      });
    }

    if (!isPureTeamScramble && individualStandings.length > 0) {
      lines.push('', '🏅 个人成绩排名（含官方让杆）：');
      individualStandings.forEach((row, idx) => {
        const medal = idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : `#${idx + 1}`;
        const ptsText = pointsMeta ? ` · ${row.bonusPoints}${pointsMeta.unit}` : '';
        const birdieText = row.birdies > 0 ? ` · 🐦×${row.birdies}` : '';
        lines.push(
          `  ${medal} ${row.memberId.toUpperCase()}：净杆 ${row.net}（总杆 ${row.gross} [${row.front9}+${row.back9}]，让 ${row.hcp} 杆${ptsText}${birdieText}）`,
        );
      });
    }

    if (dualTrackSettlement && dualTrackSettlement.punishedList.length > 0) {
      const ruleName =
        activeDualRule === 'dual-points'
          ? '方案一 · 双榜综合排名积分'
          : '方案三 · 团队冠军免死 + 个人榜定生死';
      lines.push('', `🔥 双轨赛最终受罚 3 人（${ruleName}）：`);
      dualTrackSettlement.punishedList.forEach((p, idx) => {
        const detail =
          activeDualRule === 'dual-points' && p.compositeScore !== null
            ? `综合分 ${p.compositeScore}（个人#${p.indRank} + 团队#${p.teamRank}×2）`
            : `个人净杆 ${p.net}（#${p.indRank}）`;
        const betText = p.bettor ? ` · 押注同享惩罚 ${p.bettor.bettorName}` : '';
        lines.push(`  ${idx + 1}. ${p.memberId.toUpperCase()}（${detail}${betText}）`);
      });
    }

    if (individualStandings.length === 0 && teamStandings.every((t) => t.net === null)) {
      lines.push('', '⏳ 尚未录入完赛成绩，打完 18 洞快来交卡！');
    } else {
      lines.push('', '🧥 恭喜 2026 Bukit Jalil Masters 绿夹克得主！');
    }

    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopiedReport(true);
      setTimeout(() => setCopiedReport(false), 2000);
      onFlash('📋 已复制总决赛颁奖战报，可直接发球友群！');
    } catch {
      onFlash('复制失败，请手动复制');
    }
  };

  const individualChampion = !isPureTeamScramble ? individualStandings[0] ?? null : null;
  const teamChampion =
    isTeamFormat && teamStandings[0] && (teamStandings[0].net !== null || teamStandings[0].pointsSum !== null)
      ? teamStandings[0]
      : null;

  return (
    <div className="mt-3 space-y-4">
      {/* Official Rules Summary Strip */}
      <div className="rounded-xl border border-[#C59B42]/45 bg-gradient-to-r from-[#FAF7EE] via-[#FCFBF7] to-[#F4F8F5] p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-full bg-[#0E3B2B] px-2.5 py-0.5 text-[11px] font-extrabold text-[#E5C16C]">
              {config.rulesLocked ? <Lock className="h-3 w-3" /> : <Unlock className="h-3 w-3" />}
              {config.rulesLocked ? '官方规则已敲定' : '规则筹备中'}
            </span>
            <span className="text-xs font-extrabold text-[#0E3B2B]">
              {formatMeta.name}
              <span className="font-mono-num ml-1 text-[11px] font-semibold text-[#8E640C]">
                ({formatMeta.en})
              </span>
            </span>
            {config.finalDate && (
              <span className="font-mono-num rounded bg-[#FAF2DC] px-2 py-0.5 text-[11px] font-bold text-[#7A5913]">
                📅 {dateMeta ? `${dateMeta.full} ${dateMeta.day}` : config.finalDate}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {isAdmin && (
              <button
                type="button"
                onClick={() => setShowConfigEditor((v) => !v)}
                className="cursor-pointer inline-flex items-center gap-1 rounded-lg border border-[#C59B42] bg-[#FAF2DC] px-2.5 py-1 text-[11px] font-extrabold text-[#6E4F0E] hover:bg-[#F3E5BA]"
              >
                <Settings2 className="h-3.5 w-3.5" />
                {showConfigEditor ? '收起规则设置' : '敲定规则 / 让杆 / 分组'}
              </button>
            )}
            <button
              type="button"
              onClick={() => void handleCopyAwardReport()}
              className="cursor-pointer inline-flex items-center gap-1 rounded-lg bg-[#0E3B2B] px-2.5 py-1 text-[11px] font-bold text-[#E5C16C] hover:bg-[#14533C]"
            >
              {copiedReport ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
              {copiedReport ? '已复制战报' : '复制颁奖战报'}
            </button>
          </div>
        </div>

        <p className="mt-2 text-[11px] leading-relaxed text-[#4B6156]">
          {FORMAT_SCORING_HINTS[config.finalFormat] ?? formatMeta.desc}
        </p>

        {/* Official 7-member Handicap Strip */}
        <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
          <span className="text-[10px] font-bold text-[#64786D]">当前采用让杆：</span>
          {ALL_CORE_IDS.map((id) => {
            const h = config.finalHandicaps[id] ?? DEFAULT_HANDICAPS[id] ?? 0;
            return (
              <span
                key={id}
                className="font-mono-num rounded-md border border-[#14533C]/15 bg-white px-2 py-0.5 text-[10px] font-bold text-[#0E3B2B]"
              >
                {id.toUpperCase()} {h === 0 ? '0' : `+${h}`}
              </span>
            );
          })}
        </div>
      </div>

      {/* JMH Admin: Official Rules, Handicaps & Team Configurator */}
      {isAdmin && showConfigEditor && (
        <div className="space-y-4 rounded-xl border-2 border-[#C59B42]/60 bg-[#FFFDFA] p-4 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#14533C]/10 pb-3">
            <div>
              <h4 className="flex items-center gap-1.5 text-sm font-extrabold text-[#0E3B2B]">
                <Crown className="h-4 w-4 text-[#C59B42]" />
                JMH 管理员控制台 · 敲定最终日期、赛制、让杆与分组
              </h4>
              <p className="mt-0.5 text-[11px] text-[#5B6E64]">
                匿名投票结束后可一键采用投票结果，并自由微调最终让杆或配置双人搭档队伍。
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => handleImportFromVote('top')}
                className="cursor-pointer inline-flex items-center gap-1 rounded-lg border border-[#0E3B2B]/25 bg-[#F4F8F5] px-2.5 py-1.5 text-[11px] font-bold text-[#0E3B2B] hover:bg-[#E4EFE8]"
              >
                <Wand2 className="h-3.5 w-3.5 text-[#C59B42]" />
                一键采用投票票王
              </button>
              <button
                type="button"
                onClick={() => handleImportFromVote('avg')}
                className="cursor-pointer inline-flex items-center gap-1 rounded-lg border border-[#14533C]/20 bg-white px-2.5 py-1.5 text-[11px] font-bold text-[#3C5045] hover:bg-[#F5F3EC]"
              >
                采用投票均值让杆
              </button>
            </div>
          </div>

          {/* Date & Format Select */}
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-[11px] font-bold text-[#0E3B2B]">最终决赛日期</label>
              <select
                value={cfgDraft.finalDate}
                onChange={(e) => setCfgDraft((p) => ({ ...p, finalDate: e.target.value }))}
                className="mt-1 w-full rounded-lg border border-[#14533C]/20 bg-white px-3 py-2 text-xs font-bold text-[#0E3B2B]"
              >
                <option value="">待敲定</option>
                {dateOptions.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.full} ({d.day} · {d.tag})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-bold text-[#0E3B2B]">最终比赛方式</label>
              <select
                value={cfgDraft.finalFormat}
                onChange={(e) => setCfgDraft((p) => ({ ...p, finalFormat: e.target.value }))}
                className="mt-1 w-full rounded-lg border border-[#14533C]/20 bg-white px-3 py-2 text-xs font-bold text-[#0E3B2B]"
              >
                {formatOptions.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name} ({f.category})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* 7-Member Final Handicap Editor */}
          <div>
            <div className="text-[11px] font-bold text-[#0E3B2B]">
              7 人最终官方让杆（ADX 固定 0 杆基准，其余成员可输入任意整数）
            </div>
            <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
              {ALL_CORE_IDS.map((id) => {
                const val = cfgDraft.finalHandicaps[id] ?? DEFAULT_HANDICAPS[id] ?? 0;
                return (
                  <div
                    key={id}
                    className="rounded-lg border border-[#14533C]/15 bg-[#FAF8F2] p-2"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono-num text-xs font-extrabold text-[#0E3B2B]">
                        {id.toUpperCase()}
                      </span>
                      <span className="font-mono-num text-[10px] text-[#64786D]">
                        PB {memberById.get(id)?.pb ?? '-'}
                      </span>
                    </div>
                    <input
                      type="number"
                      min={0}
                      max={45}
                      disabled={id === 'adx'}
                      value={id === 'adx' ? 0 : val}
                      onChange={(e) => {
                        const num = Math.max(0, Math.min(45, Math.round(Number(e.target.value) || 0)));
                        setCfgDraft((p) => ({
                          ...p,
                          finalHandicaps: { ...p.finalHandicaps, [id]: num },
                        }));
                      }}
                      className="font-mono-num mt-1.5 w-full rounded border border-[#14533C]/20 bg-white px-2 py-1 text-center text-xs font-extrabold text-[#0E3B2B] disabled:bg-stone-100 disabled:text-stone-500"
                    />
                  </div>
                );
              })}
            </div>
          </div>

          {/* Team Builder (shown for Team / Dual formats, or expandable anytime) */}
          {TEAM_FORMATS.has(cfgDraft.finalFormat) && (
            <div className="space-y-2.5 rounded-xl border border-[#14533C]/15 bg-[#F7FAF8] p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-extrabold text-[#0E3B2B]">
                    🤝 分组搭档配置（{formatOptions.find((f) => f.id === cfgDraft.finalFormat)?.name}）
                  </div>
                  <div className="text-[11px] text-[#5B6E64]">
                    {cfgDraft.finalFormat === 'scramble-2'
                      ? 'Scramble 赛每队共用一球：在此配置搭档、团队让杆，并可直接在赛后填入每队前9/后9总杆。'
                      : '配置双人搭档后，系统会自动合并队员的个人净杆算出团队排名；也可手动直填团队前9/后9覆盖计算。'}
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleAutoSnakeTeams}
                    className="cursor-pointer inline-flex items-center gap-1 rounded-lg bg-[#0E3B2B] px-2.5 py-1 text-[11px] font-bold text-[#E5C16C] hover:bg-[#14533C]"
                  >
                    <Sparkles className="h-3 w-3" />
                    按 PB 蛇形自动配对
                  </button>
                  <button
                    type="button"
                    onClick={handleAddEmptyTeam}
                    className="cursor-pointer inline-flex items-center gap-1 rounded-lg border border-[#14533C]/25 bg-white px-2.5 py-1 text-[11px] font-bold text-[#0E3B2B] hover:bg-[#E8F0EC]"
                  >
                    <Plus className="h-3 w-3" />
                    新增分组
                  </button>
                </div>
              </div>

              {cfgDraft.teams.length === 0 ? (
                <p className="text-[11px] text-[#64786D]">
                  暂未配置分组，点击上方「按 PB 蛇形自动配对」或「新增分组」即可快速组建队伍。
                </p>
              ) : (
                <div className="grid gap-2.5 md:grid-cols-2">
                  {cfgDraft.teams.map((team) => (
                    <div
                      key={team.id}
                      className="space-y-2 rounded-lg border border-[#14533C]/15 bg-white p-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <input
                          type="text"
                          value={team.name}
                          onChange={(e) =>
                            handleUpdateTeam(team.id, (t) => ({ ...t, name: e.target.value }))
                          }
                          className="w-28 rounded border border-[#14533C]/20 px-2 py-1 text-xs font-extrabold text-[#0E3B2B]"
                          placeholder="队名"
                        />
                        <div className="flex items-center gap-1.5">
                          <label className="text-[10px] font-semibold text-[#5B6E64]">团队让杆</label>
                          <input
                            type="number"
                            min={0}
                            max={40}
                            value={team.teamHandicap ?? 0}
                            onChange={(e) =>
                              handleUpdateTeam(team.id, (t) => ({
                                ...t,
                                teamHandicap: Math.max(0, Math.round(Number(e.target.value) || 0)),
                              }))
                            }
                            className="font-mono-num w-14 rounded border border-[#14533C]/20 px-1.5 py-1 text-center text-xs font-bold text-[#0E3B2B]"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setCfgDraft((p) => ({
                                ...p,
                                teams: p.teams.filter((x) => x.id !== team.id),
                              }))
                            }
                            className="cursor-pointer rounded p-1 text-stone-400 hover:bg-red-50 hover:text-red-600"
                            title="删除该组"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Member chips */}
                      <div className="flex flex-wrap gap-1">
                        {ALL_CORE_IDS.map((mId) => {
                          const picked = team.members.includes(mId);
                          return (
                            <button
                              key={mId}
                              type="button"
                              onClick={() => handleToggleTeamMember(team.id, mId)}
                              className={`font-mono-num cursor-pointer rounded px-2 py-0.5 text-[10px] font-bold transition ${
                                picked
                                  ? 'bg-[#0E3B2B] text-[#E5C16C]'
                                  : 'bg-[#F3F2EC] text-[#5B6E64] hover:bg-[#E4ECE8]'
                              }`}
                            >
                              {mId.toUpperCase()}
                            </button>
                          );
                        })}
                      </div>

                      {/* Direct Team Score inputs (primarily for Scramble, optional override for Best Ball) */}
                      <div className="grid grid-cols-3 gap-1.5 pt-1">
                        <div>
                          <label className="block text-[9px] text-[#64786D]">
                            团队前9{cfgDraft.finalFormat !== 'scramble-2' ? '(选填)' : ''}
                          </label>
                          <input
                            type="number"
                            min={25}
                            max={75}
                            placeholder="前9"
                            value={team.front9 ?? ''}
                            onChange={(e) =>
                              handleUpdateTeam(team.id, (t) => ({
                                ...t,
                                front9: e.target.value ? Number(e.target.value) : null,
                              }))
                            }
                            className="font-mono-num mt-0.5 w-full rounded border border-[#14533C]/20 px-2 py-1 text-xs font-bold text-[#0E3B2B]"
                          />
                        </div>
                        <div>
                          <label className="block text-[9px] text-[#64786D]">
                            团队后9{cfgDraft.finalFormat !== 'scramble-2' ? '(选填)' : ''}
                          </label>
                          <input
                            type="number"
                            min={25}
                            max={75}
                            placeholder="后9"
                            value={team.back9 ?? ''}
                            onChange={(e) =>
                              handleUpdateTeam(team.id, (t) => ({
                                ...t,
                                back9: e.target.value ? Number(e.target.value) : null,
                              }))
                            }
                            className="font-mono-num mt-0.5 w-full rounded border border-[#14533C]/20 px-2 py-1 text-xs font-bold text-[#0E3B2B]"
                          />
                        </div>
                        <div>
                          <label className="block text-[9px] text-[#64786D]">队伍备注</label>
                          <input
                            type="text"
                            placeholder="如: 3鸟"
                            value={team.note ?? ''}
                            onChange={(e) =>
                              handleUpdateTeam(team.id, (t) => ({
                                ...t,
                                note: e.target.value.slice(0, 40),
                              }))
                            }
                            className="mt-0.5 w-full rounded border border-[#14533C]/20 px-2 py-1 text-xs text-[#0E3B2B]"
                          />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Lock & Save */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#14533C]/10 pt-3">
            <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-[#3C5045]">
              <input
                type="checkbox"
                checked={cfgDraft.rulesLocked}
                onChange={(e) => setCfgDraft((p) => ({ ...p, rulesLocked: e.target.checked }))}
                className="h-4 w-4 rounded border-[#14533C]/30 accent-[#0E3B2B]"
              />
              标记为「官方规则已最终敲定」
            </label>
            <button
              type="button"
              disabled={savingConfig}
              onClick={() => void handleSaveConfig()}
              className="cursor-pointer inline-flex items-center gap-1.5 rounded-xl bg-[#0E3B2B] px-4 py-2 text-xs font-extrabold text-[#E5C16C] shadow-sm hover:bg-[#14533C] disabled:opacity-55"
            >
              {savingConfig ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Save className="h-3.5 w-3.5" />
              )}
              {savingConfig ? '保存中...' : '保存官方规则与分组'}
            </button>
          </div>
        </div>
      )}

      {/* Green Jacket Champion Hero Banner (when at least 1 valid score exists) */}
      {(individualChampion || teamChampion) && (
        <div className="grid gap-3 md:grid-cols-2">
          {individualChampion && (
            <div className="relative overflow-hidden rounded-xl border-2 border-[#C59B42] bg-gradient-to-r from-[#0A2E21] via-[#0E3B2B] to-[#14533C] p-4 text-white shadow-sm">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <div className="inline-flex items-center gap-1 rounded-full bg-[#C59B42] px-2.5 py-0.5 text-[10px] font-extrabold text-[#0E3B2B]">
                    <Crown className="h-3 w-3" />
                    {pointsMeta ? `${formatMeta.name} 领跑者` : '2026 个人绿夹克领跑'}
                  </div>
                  <div className="font-mono-num mt-1.5 flex items-baseline gap-2">
                    <span className="text-2xl font-extrabold text-[#E5C16C]">
                      {individualChampion.memberId.toUpperCase()}
                    </span>
                    <span className="text-xs text-[#CFE2D7]">
                      总杆 {individualChampion.gross} ({individualChampion.front9}+
                      {individualChampion.back9}) · 让 {individualChampion.hcp} 杆
                    </span>
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-[10px] text-[#BFD8CA]">
                    {pointsMeta ? pointsMeta.label : '官方净杆'}
                  </div>
                  <div className="font-mono-num text-3xl font-extrabold text-[#E5C16C]">
                    {pointsMeta
                      ? `${individualChampion.bonusPoints}`
                      : individualChampion.net}
                  </div>
                  {!pointsMeta && (
                    <div className="font-mono-num text-[10px] text-[#CFE2D7]">
                      {individualChampion.toParNet === 0
                        ? 'Even Par (E)'
                        : individualChampion.toParNet > 0
                          ? `+${individualChampion.toParNet} vs Par 72`
                          : `${individualChampion.toParNet} vs Par 72`}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {teamChampion && (
            <div className="relative overflow-hidden rounded-xl border-2 border-[#C59B42] bg-gradient-to-r from-[#1A3A2C] via-[#124532] to-[#1E5A42] p-4 text-white shadow-sm">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <div className="inline-flex items-center gap-1 rounded-full bg-[#E5C16C] px-2.5 py-0.5 text-[10px] font-extrabold text-[#0E3B2B]">
                    <Users className="h-3 w-3" />
                    最佳分组搭档领跑
                  </div>
                  <div className="mt-1.5 flex items-baseline gap-2">
                    <span className="text-xl font-extrabold text-[#E5C16C]">
                      {teamChampion.team.name}
                    </span>
                    <span className="font-mono-num text-xs font-bold text-white">
                      {teamChampion.team.members.map((m) => m.toUpperCase()).join(' + ')}
                    </span>
                  </div>
                  <div className="mt-0.5 text-[11px] text-[#CFE2D7]">{teamChampion.modeNote}</div>
                </div>
                <div className="text-right">
                  <div className="text-[10px] text-[#BFD8CA]">
                    {config.finalFormat === 'vegas-wolf' ? '团队总积分' : '团队净杆'}
                  </div>
                  <div className="font-mono-num text-3xl font-extrabold text-[#E5C16C]">
                    {config.finalFormat === 'vegas-wolf' && teamChampion.pointsSum !== null
                      ? teamChampion.pointsSum
                      : teamChampion.net}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Team Leaderboard (for Scramble / Best Ball / Combo Dual / Vegas-Wolf) */}
      {isTeamFormat && (
        <div className="rounded-xl border border-[#14533C]/15 bg-[#FCFBF8] p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="flex items-center gap-1.5 text-xs font-extrabold text-[#0E3B2B]">
              <Users className="h-4 w-4 text-[#C59B42]" />
              分组赛实时成绩榜（{formatMeta.name}）
            </h4>
            {isAdmin && teamStandings.length === 0 && (
              <button
                type="button"
                onClick={() => setShowConfigEditor(true)}
                className="cursor-pointer rounded-lg bg-[#0E3B2B] px-2.5 py-1 text-[11px] font-bold text-[#E5C16C]"
              >
                去配置双人分组
              </button>
            )}
          </div>

          {teamStandings.length === 0 ? (
            <p className="mt-2 text-xs text-[#64786D]">
              当前赛制为分组赛，待 JMH 管理员在「敲定规则 / 分组」中配置搭档队伍后，这里将自动呈现各组实时排名。
            </p>
          ) : (
            <div className="mt-2.5 overflow-x-auto">
              <table className="w-full min-w-[520px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[#14533C]/15 text-[11px] text-[#5B6E64]">
                    <th className="py-2 pr-2 font-bold">排名</th>
                    <th className="py-2 pr-2 font-bold">队伍 & 搭档</th>
                    <th className="py-2 pr-2 font-bold">计分方式</th>
                    <th className="py-2 pr-2 text-right font-bold">团队总杆</th>
                    <th className="py-2 pr-2 text-right font-bold">团队让杆</th>
                    <th className="py-2 text-right font-bold">
                      {config.finalFormat === 'vegas-wolf' ? '团队积分' : '团队净杆'}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#14533C]/10">
                  {teamStandings.map((row, idx) => (
                    <tr key={row.team.id} className={idx === 0 && row.net !== null ? 'bg-[#FAF7EE]' : ''}>
                      <td className="font-mono-num py-2.5 pr-2 font-extrabold text-[#0E3B2B]">
                        {row.net === null && row.pointsSum === null
                          ? '—'
                          : idx === 0
                            ? '🥇 #1'
                            : idx === 1
                              ? '🥈 #2'
                              : idx === 2
                                ? '🥉 #3'
                                : `#${idx + 1}`}
                      </td>
                      <td className="py-2.5 pr-2">
                        <div className="font-extrabold text-[#0E3B2B]">{row.team.name}</div>
                        <div className="font-mono-num text-[11px] font-semibold text-[#5B6E64]">
                          {row.team.members.map((m) => m.toUpperCase()).join(' + ') || '未分配成员'}
                        </div>
                      </td>
                      <td className="py-2.5 pr-2 text-[11px] text-[#5B6E64]">
                        {row.modeNote || '等待成绩'}
                        {row.team.note && (
                          <span className="ml-1.5 rounded bg-[#E8F0EC] px-1.5 py-0.5 text-[10px] text-[#0E3B2B]">
                            {row.team.note}
                          </span>
                        )}
                      </td>
                      <td className="font-mono-num py-2.5 pr-2 text-right font-bold text-[#3C5045]">
                        {row.gross ?? '—'}
                      </td>
                      <td className="font-mono-num py-2.5 pr-2 text-right text-[#64786D]">
                        {row.hasManualTeamScore ? `-${row.team.teamHandicap}` : '按个人让杆'}
                      </td>
                      <td className="font-mono-num py-2.5 text-right text-sm font-extrabold text-[#0E3B2B]">
                        {config.finalFormat === 'vegas-wolf' && row.pointsSum !== null
                          ? `${row.pointsSum} 分`
                          : row.net !== null
                            ? row.net
                            : '待交卡'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Individual Championship Leaderboard (all formats except pure 2-man scramble) */}
      {!isPureTeamScramble && (
        <div className="rounded-xl border border-[#14533C]/15 bg-[#FCFBF8] p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="flex items-center gap-1.5 text-xs font-extrabold text-[#0E3B2B]">
              <Trophy className="h-4 w-4 text-[#C59B42]" />
              个人赛官方成绩榜（自动按最终让杆核算净杆）
            </h4>
            <span className="font-mono-num rounded-full bg-[#E8F0EC] px-2.5 py-0.5 text-[10px] font-bold text-[#0E3B2B]">
              已交卡 {individualStandings.length} / 7 人
            </span>
          </div>

          {individualStandings.length === 0 ? (
            <div className="mt-3 rounded-lg border border-dashed border-[#14533C]/20 bg-white px-4 py-6 text-center">
              <Award className="mx-auto h-7 w-7 text-[#C59B42]" />
              <p className="mt-1.5 text-xs font-bold text-[#0E3B2B]">
                比赛打完后，每位球友在下方填好前 9 / 后 9 杆数，系统立即自动算让杆排座次！
              </p>
              <p className="mt-0.5 text-[11px] text-[#64786D]">
                净杆 = 总杆 - 官方让杆；同净杆按后 9 洞低杆优先决胜。
              </p>
            </div>
          ) : (
            <div className="mt-2.5 overflow-x-auto">
              <table className="w-full min-w-[600px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[#14533C]/15 text-[11px] text-[#5B6E64]">
                    <th className="py-2 pr-2 font-bold">排名</th>
                    <th className="py-2 pr-2 font-bold">球友</th>
                    <th className="py-2 pr-2 text-right font-bold">前9 / 后9</th>
                    <th className="py-2 pr-2 text-right font-bold">总杆</th>
                    <th className="py-2 pr-2 text-right font-bold">官方让杆</th>
                    <th className="py-2 pr-2 text-right font-bold">净杆 (NET)</th>
                    {pointsMeta && (
                      <th className="py-2 pr-2 text-right font-bold">{pointsMeta.label}</th>
                    )}
                    <th className="py-2 pr-2 text-right font-bold">Par / 鸟</th>
                    <th className="py-2 font-bold">赛后感言</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#14533C]/10">
                  {individualStandings.map((row, idx) => {
                    const isLeader = idx === 0;
                    const isMe = row.memberId === myMemberId;
                    return (
                      <tr
                        key={row.memberId}
                        className={
                          isLeader
                            ? 'bg-[#FAF7EE]'
                            : isMe
                              ? 'bg-emerald-50/40'
                              : ''
                        }
                      >
                        <td className="font-mono-num py-2.5 pr-2 font-extrabold text-[#0E3B2B]">
                          {idx === 0
                            ? '🥇 #1'
                            : idx === 1
                              ? '🥈 #2'
                              : idx === 2
                                ? '🥉 #3'
                                : `#${idx + 1}`}
                        </td>
                        <td className="py-2.5 pr-2">
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono-num font-extrabold text-[#0E3B2B]">
                              {row.memberId.toUpperCase()}
                            </span>
                            {isMe && (
                              <span className="rounded bg-[#0E3B2B] px-1 py-0.5 text-[9px] font-bold text-[#E5C16C]">
                                我
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="font-mono-num py-2.5 pr-2 text-right text-[#5B6E64]">
                          {row.front9} / {row.back9}
                        </td>
                        <td className="font-mono-num py-2.5 pr-2 text-right font-bold text-[#0E3B2B]">
                          {row.gross}
                        </td>
                        <td className="font-mono-num py-2.5 pr-2 text-right font-semibold text-[#8E640C]">
                          -{row.hcp}
                        </td>
                        <td className="font-mono-num py-2.5 pr-2 text-right">
                          <span
                            className={`inline-flex items-center rounded-md px-2 py-0.5 text-sm font-extrabold ${
                              isLeader
                                ? 'bg-[#0E3B2B] text-[#E5C16C]'
                                : 'bg-[#E8F0EC] text-[#0E3B2B]'
                            }`}
                          >
                            {row.net}
                          </span>
                        </td>
                        {pointsMeta && (
                          <td className="font-mono-num py-2.5 pr-2 text-right text-sm font-extrabold text-[#8E640C]">
                            {row.bonusPoints} {pointsMeta.unit}
                          </td>
                        )}
                        <td className="font-mono-num py-2.5 pr-2 text-right text-[#4B6156]">
                          {row.pars}P / {row.birdies}🐦
                        </td>
                        <td className="max-w-[180px] truncate py-2.5 text-[11px] text-[#5B6E64]">
                          {row.note || '—'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {missingCardMembers.length > 0 && (
            <div className="mt-2.5 flex flex-wrap items-center gap-1.5 border-t border-[#14533C]/10 pt-2.5 text-[11px] text-[#64786D]">
              <span>已确认参赛、待交卡球友：</span>
              {missingCardMembers.map((id) => (
                <span
                  key={id}
                  className="font-mono-num rounded bg-stone-100 px-1.5 py-0.5 text-[10px] font-bold text-stone-600"
                >
                  {id.toUpperCase()}
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Dual-Track 3-Person Automatic Punishment Settlement Panel */}
      {config.finalFormat === 'combo-dual' && (
        <div className="rounded-xl border-2 border-rose-200/90 bg-gradient-to-br from-rose-50/55 via-white to-[#FAF7EE] p-4 shadow-xs">
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h4 className="flex items-center gap-1.5 text-xs font-extrabold text-rose-900 sm:text-sm">
                <Flame className="h-4 w-4 text-rose-600" />
                双轨赛 · 最终受罚 3 人自动结算
              </h4>
              <p className="mt-0.5 text-[11px] text-[#5B6E64]">
                {activeDualRule === 'dual-points'
                  ? '当前按「方案一 · 双榜综合排名积分」自动结算：综合分 = 个人净杆名次 + 团队名次 × 2（分数最高 3 人受罚）'
                  : '当前按「方案三 · 团队冠军免死 + 个人榜定生死」自动结算：团队第 1 名全员免罚，其余个人净杆最差 3 人受罚'}
              </p>
            </div>
            <div className="inline-flex self-start rounded-xl border border-rose-200 bg-white p-0.5 text-[11px] sm:self-auto">
              <button
                type="button"
                onClick={() => setActiveDualRule('dual-points')}
                className={`cursor-pointer rounded-lg px-2.5 py-1 font-bold transition ${
                  activeDualRule === 'dual-points'
                    ? 'bg-rose-700 text-white shadow-2xs'
                    : 'text-[#4B6156] hover:text-rose-800'
                }`}
              >
                方案一 · 综合积分
                {topVotedDualRuleId === 'dual-points' && ' ★'}
              </button>
              <button
                type="button"
                onClick={() => setActiveDualRule('dual-team-shield')}
                className={`cursor-pointer rounded-lg px-2.5 py-1 font-bold transition ${
                  activeDualRule === 'dual-team-shield'
                    ? 'bg-rose-700 text-white shadow-2xs'
                    : 'text-[#4B6156] hover:text-rose-800'
                }`}
              >
                方案三 · 团队免死
                {topVotedDualRuleId === 'dual-team-shield' && ' ★'}
              </button>
            </div>
          </div>

          {!dualTrackSettlement ? (
            <p className="mt-2.5 rounded-lg border border-dashed border-rose-200 bg-white/80 px-3 py-2.5 text-xs text-[#5B6E64]">
              ⏳ 待大家打完 18 洞在下方录入个人成绩（并完成管理员分组配置）后，系统将自动算出个人+团队双榜与最终受罚 3 人名单及对应场外押注搭档！
            </p>
          ) : (
            <div className="mt-3 space-y-3">
              {!dualTrackSettlement.hasTeamsScored && (
                <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] font-semibold text-amber-900">
                  ⚠️ 尚未在上方「敲定规则与分组」中配置完整分组，当前暂按个人净杆预览；配好双人分组后立即自动加入团队名次核算！
                </div>
              )}

              {/* Highlighted 3 Punished Players Cards */}
              <div className="grid gap-2 sm:grid-cols-3">
                {dualTrackSettlement.punishedList.map((p, idx) => (
                  <div
                    key={p.memberId}
                    className="rounded-xl border border-rose-300 bg-rose-50/80 p-3 shadow-2xs"
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="font-mono-num text-sm font-extrabold text-rose-900">
                        🔥 {p.memberId.toUpperCase()}
                      </span>
                      <span className="rounded-full bg-rose-700 px-2 py-0.5 text-[10px] font-extrabold text-white">
                        受罚 #{idx + 1}
                      </span>
                    </div>
                    <div className="font-mono-num mt-1.5 text-[11px] font-bold text-[#3C5045]">
                      {activeDualRule === 'dual-points' && p.compositeScore !== null ? (
                        <>
                          综合分 <span className="text-rose-700">{p.compositeScore}</span>（个人 #
                          {p.indRank} + 团队 #{p.teamRank}×2）
                        </>
                      ) : (
                        <>
                          个人净杆 <span className="text-rose-700">{p.net}</span>（个人 #{p.indRank}
                          {p.teamRank ? ` · ${p.teamName} #${p.teamRank}` : ''}）
                        </>
                      )}
                    </div>
                    {p.bettor && (
                      <div className="mt-1.5 inline-flex items-center gap-1 rounded bg-white px-2 py-0.5 text-[10px] font-bold text-rose-800 ring-1 ring-rose-200">
                        🍽️ 押注同享惩罚：{p.bettor.bettorName}
                      </div>
                    )}
                  </div>
                ))}
              </div>

              {/* Full Breakdown Chips (Safe / Team Champion Shield / Punished) */}
              <div className="flex flex-wrap gap-1.5 border-t border-rose-200/60 pt-2.5">
                {dualTrackSettlement.orderedForDisplay.map((r) => {
                  const isPunished = dualTrackSettlement.punishedIds.has(r.memberId);
                  const showShield = activeDualRule === 'dual-team-shield' && r.isTeamShielded;
                  return (
                    <span
                      key={r.memberId}
                      className={`font-mono-num inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-bold ${
                        isPunished
                          ? 'bg-rose-100 text-rose-900 ring-1 ring-rose-300'
                          : showShield
                            ? 'bg-amber-100 text-amber-900 ring-1 ring-amber-300'
                            : 'bg-emerald-50 text-emerald-900 ring-1 ring-emerald-200'
                      }`}
                    >
                      {showShield && <Shield className="h-3 w-3 text-amber-700" />}
                      <span>{r.memberId.toUpperCase()}</span>
                      <span className="text-[10px] font-semibold opacity-80">
                        {activeDualRule === 'dual-points' && r.compositeScore !== null
                          ? `${r.compositeScore}分`
                          : `净${r.net}`}
                      </span>
                      <span className="text-[10px]">
                        {isPunished ? '🔥罚' : showShield ? '🛡️免死' : '✅安全'}
                      </span>
                    </span>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Score Entry Form (Individual & Points formats) */}
      {!isPureTeamScramble && (
        <div className="rounded-xl border border-[#C59B42]/40 bg-white p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="flex items-center gap-1.5 text-xs font-extrabold text-[#0E3B2B]">
                <Award className="h-4 w-4 text-[#C59B42]" />
                录入 / 更新个人决赛记分卡
              </h4>
              <p className="mt-0.5 text-[11px] text-[#5B6E64]">
                {myMemberId
                  ? isAdmin
                    ? 'JMH 管理员可为自己或任意 7 位核心球友录入/修正决赛成绩。'
                    : `当前登录：${myMemberId.toUpperCase()}，填写你的 18 洞成绩后立即自动按让杆计入排行榜。`
                  : '请使用 7 位核心球友账号登录后填写自己的总决赛成绩。'}
              </p>
            </div>

            {myMemberId && isAdmin && (
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] font-bold text-[#5B6E64]">选择球友：</span>
                <select
                  value={targetMember}
                  onChange={(e) => setTargetMember(e.target.value as CoreMemberId)}
                  className="font-mono-num rounded-lg border border-[#14533C]/25 bg-[#FAF8F2] px-2.5 py-1 text-xs font-extrabold text-[#0E3B2B]"
                >
                  {ALL_CORE_IDS.map((id) => (
                    <option key={id} value={id}>
                      {id.toUpperCase()} {scoreByMember.has(id) ? '(已交卡)' : '(待交卡)'}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {myMemberId ? (
            <div className="mt-3 space-y-3">
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
                <div>
                  <label className="block text-[10px] font-bold text-[#5B6E64]">前 9 洞 (OUT)</label>
                  <input
                    type="number"
                    min={25}
                    max={95}
                    value={front9Str}
                    onChange={(e) => setFront9Str(e.target.value)}
                    className="font-mono-num mt-1 w-full rounded-lg border border-[#14533C]/20 bg-[#FCFBF8] px-2.5 py-2 text-sm font-extrabold text-[#0E3B2B]"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-[#5B6E64]">后 9 洞 (IN)</label>
                  <input
                    type="number"
                    min={25}
                    max={95}
                    value={back9Str}
                    onChange={(e) => setBack9Str(e.target.value)}
                    className="font-mono-num mt-1 w-full rounded-lg border border-[#14533C]/20 bg-[#FCFBF8] px-2.5 py-2 text-sm font-extrabold text-[#0E3B2B]"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-[#5B6E64]">Par 数量</label>
                  <input
                    type="number"
                    min={0}
                    max={18}
                    value={parsStr}
                    onChange={(e) => setParsStr(e.target.value)}
                    className="font-mono-num mt-1 w-full rounded-lg border border-[#14533C]/20 bg-[#FCFBF8] px-2.5 py-2 text-sm font-bold text-[#0E3B2B]"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-[#5B6E64]">小鸟 🐦 数量</label>
                  <input
                    type="number"
                    min={0}
                    max={18}
                    value={birdiesStr}
                    onChange={(e) => setBirdiesStr(e.target.value)}
                    className="font-mono-num mt-1 w-full rounded-lg border border-[#14533C]/20 bg-[#FCFBF8] px-2.5 py-2 text-sm font-bold text-[#0E3B2B]"
                  />
                </div>
                {pointsMeta && (
                  <div>
                    <label className="block text-[10px] font-bold text-[#8E640C]">
                      {pointsMeta.label}
                    </label>
                    <input
                      type="number"
                      step="0.5"
                      value={bonusStr}
                      onChange={(e) => setBonusStr(e.target.value)}
                      placeholder={pointsMeta.placeholder}
                      className="font-mono-num mt-1 w-full rounded-lg border border-[#C59B42] bg-[#FAF7EE] px-2.5 py-2 text-sm font-extrabold text-[#0E3B2B]"
                    />
                  </div>
                )}
                <div className={pointsMeta ? '' : 'sm:col-span-2'}>
                  <label className="block text-[10px] font-bold text-[#5B6E64]">
                    赛后一句话感言（选填）
                  </label>
                  <input
                    type="text"
                    maxLength={80}
                    value={noteStr}
                    onChange={(e) => setNoteStr(e.target.value)}
                    placeholder="如：第18洞推进长推保帕！"
                    className="mt-1 w-full rounded-lg border border-[#14533C]/20 bg-[#FCFBF8] px-2.5 py-2 text-xs text-[#0E3B2B]"
                  />
                </div>
              </div>

              {/* Live Net Calculation Preview & Submit */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#14533C]/12 bg-[#FAF8F2] px-3 py-2.5">
                <div className="font-mono-num flex flex-wrap items-center gap-2 text-xs text-[#3C5045]">
                  <span>
                    <strong className="text-[#0E3B2B]">{targetMember.toUpperCase()}</strong> 实时预估：
                  </span>
                  <span>
                    总杆 <strong>{previewGross}</strong>
                  </span>
                  <span>−</span>
                  <span className="text-[#8E640C]">
                    让杆 <strong>{targetHcp}</strong>
                  </span>
                  <span>=</span>
                  <span className="rounded bg-[#0E3B2B] px-2 py-0.5 text-sm font-extrabold text-[#E5C16C]">
                    净杆 {previewNet}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  {scoreByMember.has(targetMember) && (
                    <button
                      type="button"
                      disabled={deletingScore || savingScore}
                      onClick={() => void handleDeleteScore(targetMember)}
                      className="cursor-pointer inline-flex items-center gap-1 rounded-lg border border-red-200 bg-white px-2.5 py-1.5 text-[11px] font-bold text-red-600 hover:bg-red-50 disabled:opacity-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      清空
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={savingScore}
                    onClick={() => void handleSaveScore()}
                    className="cursor-pointer inline-flex items-center gap-1.5 rounded-xl bg-[#0E3B2B] px-4 py-2 text-xs font-extrabold text-[#E5C16C] shadow-sm hover:bg-[#14533C] disabled:opacity-55"
                  >
                    {savingScore ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Save className="h-3.5 w-3.5" />
                    )}
                    {savingScore
                      ? '提交中...'
                      : scoreByMember.has(targetMember)
                        ? `更新 ${targetMember.toUpperCase()} 成绩`
                        : `提交 ${targetMember.toUpperCase()} 成绩`}
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="mt-3">
              <button
                type="button"
                onClick={() => onOpenAuth('login')}
                className="cursor-pointer rounded-xl bg-[#0E3B2B] px-4 py-2 text-xs font-extrabold text-[#E5C16C] hover:bg-[#14533C]"
              >
                登录球友账号并交卡
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
