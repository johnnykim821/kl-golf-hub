import React, { useMemo, useState } from 'react';
import {
  Award,
  Calendar,
  Check,
  Copy,
  Flag,
  MapPin,
  Sparkles,
  Target,
  TrendingDown,
  Trophy,
  Users,
} from 'lucide-react';

import { martialProfile, type Profile as Player } from '../utils/clubExtras';
import type { Card } from '../utils/club';
import { seasonOfDate } from '../utils/season';
type AwardItem = { title: string; ids: string[]; value: string; date: string };

export function GrowthArchive({
  mode,
  players,
  cards,
  awards,
  me,
  year, finalsSummary,
}: {
  mode: 'growth' | 'year';
  players: Player[];
  cards: Card[];
  awards: AwardItem[];
  me?: string | null;
  year: number;
  finalsSummary?: React.ReactNode;
}) {
  const playerIds = useMemo(() => {
    const set = new Set<string>();
    players.forEach((p) => p.id && set.add(p.id));
    cards.forEach((c) => c.playerId && set.add(c.playerId));
    return Array.from(set);
  }, [players, cards]);

  const defaultPlayer = useMemo(() => {
    if (me && playerIds.includes(me)) return me;
    const withCards = playerIds.find((id) => cards.some((c) => c.playerId === id));
    return withCards ?? playerIds[0] ?? '';
  }, [me, playerIds, cards]);

  const saved = typeof window==='undefined' ? null : window.history.state?.archiveSelection;
  const [selectedPlayer, setSelectedPlayer] = useState<string>(saved?.player ?? defaultPlayer);
  const activePlayer = playerIds.includes(selectedPlayer) ? selectedPlayer : defaultPlayer;

  const playerCards = useMemo(
    () => cards.filter((c) => c.playerId === activePlayer),
    [cards, activePlayer]
  );

  const playerMeta = useMemo(
    () => players.find((p) => p.id === activePlayer) ?? null,
    [players, activePlayer]
  );

  const art = useMemo(() => playerMeta && martialProfile(playerMeta, playerCards), [playerMeta, playerCards]);
  const availableYears = useMemo(() => {
    const set = new Set<number>([year]);
    if (year >= 2026) set.add(2026);
    playerCards.forEach((c) => {
      const s = seasonOfDate(c.date);
      if (!Number.isNaN(s) && s <= year) set.add(s);
    });
    return Array.from(set).sort((a, b) => b - a);
  }, [playerCards, year]);

  const defaultSeason = useMemo(() => {
    if (playerCards.some((c) => seasonOfDate(c.date) === year)) return year;
    const withCards = availableYears.find((s) => playerCards.some((c) => seasonOfDate(c.date) === s));
    return withCards ?? year;
  }, [playerCards, availableYears, year]);

  const [selectedYear, setSelectedYear] = useState<number | null>(saved?.year ?? null);
  const activeYear = selectedYear && availableYears.includes(selectedYear) ? selectedYear : defaultSeason;

  React.useEffect(() => {
    if (mode==='year') window.history.replaceState({...window.history.state,
      archiveSelection:{year:selectedYear,player:selectedPlayer}},'');
  },[mode,selectedYear,selectedPlayer]);

  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'fallback'>('idle');

  // Growth stats
  const growth = useMemo(() => {
    const n = playerCards.length;
    if (!n) return null;
    const latest = playerCards[n - 1];
    const k = Math.min(5, n);
    const recent5 = playerCards.slice(-k);
    const recent5Avg = recent5.reduce((s, c) => s + c.score, 0) / k;
    const hasPrev = n >= k * 2;
    const prevSlice = hasPrev ? playerCards.slice(-k * 2, -k) : [];
    const prevAvg = hasPrev ? prevSlice.reduce((s, c) => s + c.score, 0) / k : null;
    const delta = prevAvg !== null ? recent5Avg - prevAvg : null;
    const frontAvg = playerCards.reduce((s, c) => s + c.front9, 0) / n;
    const backAvg = playerCards.reduce((s, c) => s + c.back9, 0) / n;
    const parsAvg = playerCards.reduce((s, c) => s + c.pars, 0) / n;
    const birdiesTotal = playerCards.reduce((s, c) => s + c.birdies, 0);
    const birdiesAvg = birdiesTotal / n;
    const pb = playerMeta?.pb ?? '待补充';
    const target = playerMeta?.target ?? null;

    let goalTip = '';
    if (target !== null) {
      const gap = recent5Avg - target;
      if (gap <= 0) {
        goalTip = `近${k}场均杆 ${recent5Avg.toFixed(1)} 已达标，可尝试向 ${(target - 2).toFixed(0)} 杆进阶。`;
      } else if (Math.abs(frontAvg - backAvg) >= 1.5) {
        const weak = frontAvg > backAvg ? '前九' : '后九';
        const diff = Math.abs(frontAvg - backAvg).toFixed(1);
        goalTip = `${weak}均杆偏高 ${diff} 杆，下场优先稳住${weak}开局与保帕。`;
      } else {
        goalTip = `近${k}场距目标 ${target} 杆差 ${gap.toFixed(1)} 杆，争取每场多抓 1 个帕。`;
      }
    }

    return {
      n,
      latest,
      k,
      recent5Avg,
      delta,
      frontAvg,
      backAvg,
      parsAvg,
      birdiesTotal,
      birdiesAvg,
      pb,
      target,
      goalTip,
      trend: playerCards.slice(-10),
    };
  }, [playerCards, playerMeta]);

  // Season stats (each season ends on its annual Masters Finals; next Saturday starts the new season)
  const yearData = useMemo(() => {
    const yCards = playerCards.filter((c) => seasonOfDate(c.date) === activeYear);
    if (!yCards.length) return null;

    const rounds = yCards.length;
    const holes = rounds * 18;
    const avgScore = yCards.reduce((s, c) => s + c.score, 0) / rounds;
    const birdies = yCards.reduce((s, c) => s + c.birdies, 0);

    let best = yCards[0];
    yCards.forEach((c) => {
      if (c.score < best.score) best = c;
    });

    const courseCount = new Map<string, number>();
    yCards.forEach((c) => {
      courseCount.set(c.course, (courseCount.get(c.course) ?? 0) + 1);
    });
    let topCourse = '';
    let topCourseCount = 0;
    courseCount.forEach((cnt, name) => {
      if (cnt > topCourseCount) {
        topCourse = name;
        topCourseCount = cnt;
      }
    });

    // Monthly progress: consecutive months with data
    const monthMap = new Map<number, number[]>();
    yCards.forEach((c) => {
      const m = Number(c.date.slice(5, 7));
      if (!Number.isNaN(m)) {
        const list = monthMap.get(m) ?? [];
        list.push(c.score);
        monthMap.set(m, list);
      }
    });
    const months = Array.from(monthMap.entries())
      .sort((a, b) => a[0] - b[0])
      .map(([m, scores]) => ({
        month: m,
        avg: scores.reduce((s, v) => s + v, 0) / scores.length,
        count: scores.length,
        best: Math.min(...scores),
      }));

    let bestProgress: { from: number; to: number; diff: number } | null = null;
    for (let i = 1; i < months.length; i++) {
      if (months[i].month === months[i - 1].month + 1) {
        const diff = months[i - 1].avg - months[i].avg;
        if (bestProgress === null || diff > bestProgress.diff) {
          bestProgress = { from: months[i - 1].month, to: months[i].month, diff };
        }
      }
    }

    const yAwards = awards.filter(
      (a) => seasonOfDate(a.date) === activeYear && a.ids.includes(activePlayer)
    );

    // Only count pairs with a single valid card each, as in the duel view.
    const groups = new Map<string, string[]>();
    for (const c of cards) {
      if (seasonOfDate(c.date) !== activeYear || !c.group) continue;
      const group = groups.get(c.group) ?? [];
      group.push(c.playerId);
      groups.set(c.group, group);
    }
    const counts = new Map<string, number>();
    for (const group of groups.values()) {
      const unique = group.filter(id => group.indexOf(id) === group.lastIndexOf(id));
      if (!unique.includes(activePlayer)) continue;
      for (const id of unique) {
        if (id !== activePlayer) counts.set(id, (counts.get(id) ?? 0) + 1);
      }
    }
    const maxCount = Math.max(0, ...counts.values());
    const topPartner = maxCount ? {
      id: [...counts.keys()].filter(id => counts.get(id) === maxCount).join('、'), count: maxCount,
    } : null;
    topCourse = [...courseCount.keys()].filter(c => courseCount.get(c) === topCourseCount).join('、');

    const code = activePlayer.toUpperCase();
    const narrative = `${activeYear} 赛季，${code} 在绿茵场上打了 ${rounds} 场（共 ${holes} 洞），交出均杆 ${avgScore.toFixed(1)} 的答卷。${best.date} 在${best.course}打出的 ${best.score} 杆，是本季最佳。赛季累计抓下 ${birdies} 只小鸟，最常踏足的球场是${topCourse}（${topCourseCount} 场）。${
      bestProgress && bestProgress.diff > 0
        ? `从 ${bestProgress.from} 月到 ${bestProgress.to} 月均杆下降 ${bestProgress.diff.toFixed(1)} 杆，稳步向前。`
        : ''
    }${topPartner ? `这一赛季最常并肩同场的是 ${topPartner.id.toUpperCase()}（${topPartner.count} 次）。` : ''}`;

    const comparison = !art ? '' : best.score === art.pb ? '赛季最佳与当前档案 PB 持平'
      : best.score < art.pb ? '赛季最佳低于当前档案 PB，待核实' : '赛季最佳距当前档案 PB 还差 '+(best.score-art.pb)+' 杆';
    const summaryText = `【${activeYear} 赛季高尔夫回忆】球友 ${code}｜出场 ${rounds} 场（${holes} 洞）｜均杆 ${avgScore.toFixed(1)}｜赛季最佳 ${best.score} 杆（${best.date} ${best.course}）｜总小鸟 ${birdies} 只｜最常去 ${topCourse}` +
      (art ? `｜当前档案 PB ${art.pb} 杆 · ${art.title} · ${art.stageLabel} · 功力 ${art.percent}%｜${comparison}` : '');

    return {
      rounds,
      holes,
      avgScore,
      birdies,
      best,
      topCourse,
      topCourseCount,
      months,
      bestProgress,
      yAwards,
      topPartner,
      narrative,
      summaryText, comparison,
    };
  }, [activeYear, playerCards, awards, activePlayer, cards, art]);

  const handleCopy = async (text: string) => {
    try {
      if (navigator?.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        setCopyState('copied');
        setTimeout(() => setCopyState('idle'), 2000);
        return;
      }
    } catch {
      // fallback below
    }
    setCopyState('fallback');
  };

  const renderTrendSvg = (trend: Card[]) => {
    const w = 320;
    const h = 112;
    const padX = 24;
    const padY = 22;
    const scores = trend.map((c) => c.score);
    const minS = Math.min(...scores);
    const maxS = Math.max(...scores);
    const span = maxS - minS;

    const pts = trend.map((c, i) => {
      const x =
        trend.length === 1 ? w / 2 : padX + (i / (trend.length - 1)) * (w - padX * 2);
      const y = span === 0 ? h / 2 : padY + ((c.score - minS) / span) * (h - padY * 2);
      return { x, y, c };
    });

    const poly = pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');

    return (
      <svg
        viewBox={`0 0 ${w} ${h}`}
        className="w-full h-28 overflow-visible"
        role="img"
        aria-label={`近${trend.length}场杆数趋势图，低杆在上`}
      >
        {pts.length > 1 && (
          <polyline
            fill="none"
            stroke="#E5C16C"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            points={poly}
          />
        )}
        {pts.map(({ x, y, c }) => (
          <g key={c.id}>
            <circle cx={x} cy={y} r="3.8" fill="#0E3B2B" stroke="#E5C16C" strokeWidth="2" />
            <text
              x={x}
              y={y - 8}
              textAnchor="middle"
              fontSize="13"
              fontWeight="700"
              fill="#0E3B2B"
            >
              {c.score}
            </text>
            {(trend.length<=7 || c===trend[0] || c===trend[trend.length-1] || c===trend[Math.floor(trend.length/2)]) && <text x={x} y={h - 2} textAnchor="middle" fontSize="12" fill="#5A6B63">
              {c.date.slice(5)}
            </text>}
          </g>
        ))}
      </svg>
    );
  };

  return (
    <section
      className="w-full max-w-4xl mx-auto rounded-2xl bg-[#FBF9F5] text-[#0E3B2B] border border-[#0E3B2B]/15 shadow-sm p-3 sm:p-5 overflow-x-hidden"
      aria-label={mode === 'growth' ? '个人成长档案' : '赛季高尔夫回忆录'}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-3 border-b border-[#0E3B2B]/10">
        <h3 className="text-base sm:text-lg font-bold tracking-tight flex items-center gap-2 min-w-0">
          {mode === 'growth' ? (
            <TrendingDown className="w-4 h-4 text-[#0E3B2B] shrink-0" />
          ) : (
            <Sparkles className="w-4 h-4 text-[#C49A3D] shrink-0" />
          )}
          <span className="truncate">{mode === 'growth' ? '成长档案' : '赛季回忆录'}</span>
        </h3>

        <div className="flex flex-wrap items-center gap-1.5">
          {playerIds.length > 0 && (
            <label className="sr-only" htmlFor="ga-player-select">
              选择球友
            </label>
          )}
          <select
            id="ga-player-select"
            aria-label="切换球友"
            value={activePlayer}
            onChange={(e) => {
              setSelectedPlayer(e.target.value);
              setCopyState('idle');
            }}
            className="text-xs font-semibold bg-[#0E3B2B] text-[#E5C16C] rounded-lg px-2.5 py-1.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E5C16C]"
          >
            {playerIds.map((id) => (
              <option key={id} value={id}>
                {id.toUpperCase()}
              </option>
            ))}
          </select>

          {mode === 'year' && (
            <select
              aria-label="选择赛季"
              value={activeYear}
              onChange={(e) => {
                setSelectedYear(Number(e.target.value));
                setCopyState('idle');
              }}
              className="text-xs font-semibold bg-white border border-[#0E3B2B]/20 text-[#0E3B2B] rounded-lg px-2.5 py-1.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E5C16C]"
            >
              {availableYears.map((y) => (
                <option key={y} value={y}>
                  {y} 赛季
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      {mode==='year' && activeYear===2026 && <div className="mb-3">{finalsSummary}</div>}
      {art && <div className="rounded-xl mb-3 bg-[#F4EBD2] px-3 py-3 text-xs leading-relaxed text-[#0E3B2B]">
        <div className="flex flex-wrap justify-between gap-1 font-bold">
          <span>{art.title} · {art.stageLabel}</span><span>功力 {art.percent}%</span>
        </div>
        <div className="my-2 h-1.5 overflow-hidden rounded-full bg-white/80">
          <div className="h-full rounded-full bg-[#0E3B2B]" style={{width:art.percent+'%'}}/>
        </div>
        当前档案 PB {art.pb} 杆 · {art.nextMilestoneText}
        {mode==='year' && yearData && <p>{yearData.comparison}</p>}
      </div>}
      {mode === 'growth' ? (
        !growth ? (
          <div className="rounded-xl bg-white border border-[#0E3B2B]/10 p-6 text-center text-sm text-[#0E3B2B]/70">
            {playerMeta && <p className="mb-2 font-bold">PB {playerMeta.pb} 杆 · 目标 {playerMeta.target} 杆</p>}
            {activePlayer ? `${activePlayer.toUpperCase()} 暂无 18 洞成绩记录。` : '暂无球友记录。'}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {/* Key metrics */}
            <div className="grid grid-cols-1 min-[380px]:grid-cols-2 gap-2">
              <div className="rounded-xl bg-[#0E3B2B] text-[#FBF9F5] p-3">
                <div className="text-[11px] text-[#E5C16C]/90">个人总场次 / PB</div>
                <div className="mt-1 flex flex-wrap items-baseline gap-1.5">
                  <span className="text-2xl font-bold tabular-nums">{growth.n}</span>
                  <span className="text-xs text-[#FBF9F5]/75">场</span>
                  <span className="ml-auto text-lg font-bold text-[#E5C16C] tabular-nums">
                    PB {growth.pb}
                  </span>
                </div>
                {growth.target !== null && (
                  <div className="mt-1 text-[11px] text-[#FBF9F5]/80">目标 {growth.target} 杆</div>
                )}
              </div>

              <div className="rounded-xl bg-white border border-[#0E3B2B]/12 p-3">
                <div className="text-[11px] text-[#0E3B2B]/65">近 {growth.k} 场均杆</div>
                <div className="mt-1 flex flex-wrap items-baseline gap-1.5">
                  <span className="text-2xl font-bold tabular-nums">
                    {growth.recent5Avg.toFixed(1)}
                  </span>
                  {growth.delta !== null && (
                    <span
                      className={`text-[11px] font-semibold ${
                        growth.delta <= 0 ? 'text-emerald-700' : 'text-amber-700'
                      }`}
                    >
                      {growth.delta <= 0 ? '↓' : '↑'}
                      {Math.abs(growth.delta).toFixed(1)}
                    </span>
                  )}
                </div>
                <div className="mt-1 text-[11px] text-[#0E3B2B]/65 truncate">
                  最近：{growth.latest.score} 杆（{growth.latest.date.slice(5)}）
                </div>
              </div>

              <div className="rounded-xl bg-white border border-[#0E3B2B]/12 p-3">
                <div className="text-[11px] text-[#0E3B2B]/65">前九 / 后九均杆</div>
                <div className="mt-1 text-lg font-bold tabular-nums">
                  {growth.frontAvg.toFixed(1)}{' '}
                  <span className="text-xs font-normal text-[#0E3B2B]/50">/</span>{' '}
                  {growth.backAvg.toFixed(1)}
                </div>
              </div>

              <div className="rounded-xl bg-white border border-[#0E3B2B]/12 p-3">
                <div className="text-[11px] text-[#0E3B2B]/65">场均保帕 / 抓鸟</div>
                <div className="mt-1 text-lg font-bold tabular-nums">
                  {growth.parsAvg.toFixed(1)}{' '}
                  <span className="text-xs font-normal text-[#0E3B2B]/50">/</span>{' '}
                  {growth.birdiesAvg.toFixed(1)}
                </div>
                <div className="text-[11px] text-[#0E3B2B]/60">累计小鸟 {growth.birdiesTotal}</div>
              </div>
            </div>

            {/* Trend & Goal */}
            <div className="flex flex-col gap-2">
              <div className="rounded-xl bg-white border border-[#0E3B2B]/12 p-3">
                <div className="flex items-center justify-between text-xs font-semibold mb-1">
                  <span>近 {growth.trend.length} 场杆数趋势</span>
                  <span className="text-[11px] font-normal text-[#0E3B2B]/60">低杆在上</span>
                </div>
                {renderTrendSvg(growth.trend)}
              </div>

              {growth.goalTip && (
                <div className="rounded-xl bg-[#E5C16C]/20 border border-[#E5C16C]/50 p-3 text-xs flex items-start gap-2">
                  <Target className="w-4 h-4 text-[#0E3B2B] shrink-0 mt-0.5" />
                  <p className="leading-relaxed">{growth.goalTip}</p>
                </div>
              )}
            </div>
          </div>
        )
      ) : !yearData ? (
        <div className="rounded-xl bg-white border border-[#0E3B2B]/10 p-6 text-center text-sm text-[#0E3B2B]/70">
          {activePlayer.toUpperCase()} 在 {activeYear} 赛季暂无比赛记录。
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          {/* Magazine Cover */}
          <div className="md:col-span-5 rounded-xl bg-[#0E3B2B] text-[#FBF9F5] p-4 flex flex-col justify-between">
            <div>
              <div className="text-[11px] uppercase tracking-widest text-[#E5C16C]">
                {activeYear} SEASON ARCHIVE
              </div>
              <div className="mt-1 text-2xl font-bold tracking-tight">
                {activePlayer.toUpperCase()} 的赛季球志
              </div>
              <div className="mt-3 grid grid-cols-3 gap-2 text-center bg-white/5 rounded-lg p-2.5">
                <div>
                  <div className="text-lg font-bold text-[#E5C16C] tabular-nums">
                    {yearData.rounds}
                  </div>
                  <div className="text-[10px] text-[#FBF9F5]/75">总场次</div>
                </div>
                <div>
                  <div className="text-lg font-bold tabular-nums">{yearData.holes}</div>
                  <div className="text-[10px] text-[#FBF9F5]/75">总洞数</div>
                </div>
                <div>
                  <div className="text-lg font-bold text-[#E5C16C] tabular-nums">
                    {yearData.avgScore.toFixed(1)}
                  </div>
                  <div className="text-[10px] text-[#FBF9F5]/75">赛季均杆</div>
                </div>
              </div>
            </div>

            <p className="mt-3 text-xs leading-relaxed text-[#FBF9F5]/90">{yearData.narrative}</p>

            <div className="mt-3 pt-3 border-t border-white/10">
              <button
                type="button"
                onClick={() => handleCopy(yearData.summaryText)}
                aria-label="复制赛季摘要"
                className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#E5C16C] text-[#0E3B2B] text-xs font-bold py-2 px-3 hover:bg-[#ebd088] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E5C16C]"
              >
                {copyState === 'copied' ? (
                  <>
                    <Check className="w-3.5 h-3.5" /> 已复制赛季摘要
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" /> 复制赛季摘要
                  </>
                )}
              </button>
              {copyState === 'fallback' && (
                <textarea
                  readOnly
                  aria-label="手动复制赛季摘要"
                  value={yearData.summaryText}
                  onFocus={(e) => e.target.select()}
                  rows={3}
                  className="mt-2 w-full rounded-lg bg-white/10 text-[11px] p-2 text-[#FBF9F5] border border-[#E5C16C]/50"
                />
              )}
            </div>
          </div>

          {/* Timeline & Highlights */}
          <div className="md:col-span-7 flex flex-col gap-2.5">
            <div className="grid grid-cols-1 min-[380px]:grid-cols-2 gap-2">
              <div className="rounded-xl bg-white border border-[#0E3B2B]/12 p-3">
                <div className="flex items-center gap-1 text-[11px] text-[#0E3B2B]/65">
                  <Flag className="w-3.5 h-3.5 text-[#C49A3D]" /> 赛季最低杆
                </div>
                <div className="mt-1 text-xl font-bold tabular-nums">{yearData.best.score} 杆</div>
                <div className="text-[11px] text-[#0E3B2B]/70 truncate">
                  {yearData.best.date} · {yearData.best.course}
                </div>
              </div>

              <div className="rounded-xl bg-white border border-[#0E3B2B]/12 p-3">
                <div className="flex items-center gap-1 text-[11px] text-[#0E3B2B]/65">
                  <MapPin className="w-3.5 h-3.5 text-[#0E3B2B]" /> 最常去球场
                </div>
                <div className="mt-1 text-sm font-bold truncate">{yearData.topCourse}</div>
                <div className="text-[11px] text-[#0E3B2B]/70">
                  共 {yearData.topCourseCount} 场 · 小鸟 {yearData.birdies} 只
                </div>
              </div>
            </div>

            <div className="rounded-xl bg-white border border-[#0E3B2B]/12 p-3 space-y-2 text-xs">
              <div className="flex items-center gap-1.5 font-semibold">
                <Calendar className="w-3.5 h-3.5 text-[#0E3B2B]" /> 月度时间线与进步
              </div>
              <div className="flex flex-wrap gap-1.5">
                {yearData.months.map((m) => (
                  <span
                    key={m.month}
                    className="rounded-md bg-[#FBF9F5] border border-[#0E3B2B]/15 px-2 py-1 text-[11px] tabular-nums"
                  >
                    {m.month}月 · {m.count} 场 · 均杆 {m.avg.toFixed(1)} · 最佳 {m.best}
                    {art && m.best===art.pb && ' · 与当前 PB 持平'}
                  </span>
                ))}
              </div>
              {yearData.bestProgress && (
                <div className="text-[11px] text-[#0E3B2B]/80">
                  相邻月份均杆变化最好的时段 · {yearData.bestProgress.from}月→{yearData.bestProgress.to}月{' '}
                  {yearData.bestProgress.diff >= 0
                    ? `进步 ${yearData.bestProgress.diff.toFixed(1)} 杆`
                    : `浮动 +${Math.abs(yearData.bestProgress.diff).toFixed(1)} 杆`}
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
              <div className="rounded-xl bg-white border border-[#0E3B2B]/12 p-3">
                <div className="flex items-center gap-1.5 font-semibold mb-1">
                  <Users className="w-3.5 h-3.5 text-[#0E3B2B]" /> 最常同场伙伴
                </div>
                {yearData.topPartner ? (
                  <div className="text-sm font-bold">
                    {yearData.topPartner.id.toUpperCase()}{' '}
                    <span className="text-xs font-normal text-[#0E3B2B]/70">
                      （同场 {yearData.topPartner.count} 次）
                    </span>
                  </div>
                ) : (
                  <div className="text-[#0E3B2B]/60">暂无同场伙伴记录</div>
                )}
              </div>

              <div className="rounded-xl bg-white border border-[#0E3B2B]/12 p-3">
                <div className="flex items-center gap-1.5 font-semibold mb-1">
                  <Trophy className="w-3.5 h-3.5 text-[#C49A3D]" /> 赛季奖项
                </div>
                {yearData.yAwards.length ? (
                  <ul className="space-y-0.5">
                    {yearData.yAwards.map((a, idx) => (
                      <li key={`${a.title}-${idx}`} className="flex items-center gap-1">
                        <Award className="w-3 h-3 text-[#C49A3D] shrink-0" />
                        <span>
                          {a.date.slice(5)} · {a.title}（{a.value}）
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <div className="text-[#0E3B2B]/60">本赛季暂无奖项</div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
