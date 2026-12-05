import { useCallback, useEffect, useState } from 'react';
import {
  Globe,
  Trophy,
  CalendarClock,
  History,
  Award,
  MapPin,
  Sparkles,
  Crown,
  Radio,
  RefreshCw,
  ChevronDown,
  ChevronUp,
  ExternalLink,
} from 'lucide-react';
import type { LiveTournamentBoard, RankingsData, TourId } from '../types';
import { fetchLiveTourLeaderboards } from '../services/liveGolfLeaderboard';

interface RankingsSectionProps {
  data: RankingsData;
}

const COUNTRY_FLAG: Record<string, string> = {
  USA: '🇺🇸',
  NIR: '🇬🇧',
  ENG: '🏴󠁧󠁢󠁥󠁮󠁧󠁿',
  SCO: '🏴󠁧󠁢󠁳󠁣󠁴󠁿',
  IRL: '🇮🇪',
  ESP: '🇪🇸',
  NOR: '🇳🇴',
  SWE: '🇸🇪',
  KOR: '🇰🇷',
  THA: '🇹🇭',
  JPN: '🇯🇵',
  CHN: '🇨🇳',
  AUS: '🇦🇺',
  CAN: '🇨🇦',
  MEX: '🇲🇽',
  RSA: '🇿🇦',
  CHI: '🇨🇱',
  AUT: '🇦🇹',
  FRA: '🇫🇷',
  GER: '🇩🇪',
  ITA: '🇮🇹',
  DEN: '🇩🇰',
  NZL: '🇳🇿',
  ARG: '🇦🇷',
  COL: '🇨🇴',
  BEL: '🇧🇪',
  NED: '🇳🇱',
  TPE: '🇹🇼',
  MAS: '🇲🇾',
  IND: '🇮🇳',
  VEN: '🇻🇪',
  FIN: '🇫🇮',
  POL: '🇵🇱',
};

function scoreColorClass(score: string): string {
  if (score.startsWith('-')) return 'text-emerald-700 font-extrabold';
  if (score === 'E') return 'text-[#0E3B2B] font-bold';
  if (score.startsWith('+')) return 'text-rose-700 font-semibold';
  return 'text-[#5B6E64]';
}

export function RankingsSection({ data }: RankingsSectionProps) {
  const [selectedTourId, setSelectedTourId] = useState<TourId>('PGA');
  const [eventView, setEventView] = useState<'ALL' | 'PAST' | 'UPCOMING'>('ALL');

  // Real-time tournament leaderboard state (auto-polls every 60s, backed by synced snapshot)
  const [liveBoardsByTour, setLiveBoardsByTour] = useState<
    Partial<Record<TourId, LiveTournamentBoard[]>>
  >(() => {
    const init: Partial<Record<TourId, LiveTournamentBoard[]>> = {};
    for (const t of data.tours) {
      if (t.liveTournaments && t.liveTournaments.length > 0) {
        init[t.id] = t.liveTournaments;
      }
    }
    return init;
  });
  const [selectedBoardIdx, setSelectedBoardIdx] = useState(0);
  const [liveFetchedAt, setLiveFetchedAt] = useState<Partial<Record<TourId, string>>>({});
  const [isRefreshingLive, setIsRefreshingLive] = useState(false);
  const [showAllLeaders, setShowAllLeaders] = useState(false);

  const activeTour = data.tours.find((t) => t.id === selectedTourId) || data.tours[0];
  const isKoreanTour = activeTour.id === 'GTOUR' || activeTour.id === 'WGTOUR';

  const refreshLiveBoard = useCallback(async (tour: typeof activeTour) => {
    setIsRefreshingLive(true);
    try {
      const res = await fetchLiveTourLeaderboards(tour);
      if (res && res.boards.length > 0) {
        setLiveBoardsByTour((prev) => ({ ...prev, [tour.id]: res.boards }));
        setLiveFetchedAt((prev) => ({ ...prev, [tour.id]: res.fetchedAt }));
      }
    } finally {
      setIsRefreshingLive(false);
    }
  }, []);

  useEffect(() => {
    setSelectedBoardIdx(0);
    setShowAllLeaders(false);
    if (activeTour.id === 'GTOUR' || activeTour.id === 'WGTOUR') return;
    void refreshLiveBoard(activeTour);
    const intervalId = window.setInterval(() => {
      void refreshLiveBoard(activeTour);
    }, 60000);
    return () => window.clearInterval(intervalId);
  }, [activeTour, refreshLiveBoard]);

  const activeBoards = liveBoardsByTour[activeTour.id] ?? activeTour.liveTournaments ?? [];
  const activeBoard = activeBoards[selectedBoardIdx] ?? activeBoards[0] ?? null;
  const visibleLeaders = activeBoard
    ? showAllLeaders
      ? activeBoard.leaders
      : activeBoard.leaders.slice(0, 10)
    : [];

  return (
    <section className="space-y-6">
      {/* Header Hero */}
      <div className="rounded-2xl border border-[#14533C]/15 bg-white p-5 shadow-sm">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-[#E8F0EC] px-3 py-1 text-xs font-bold text-[#0E3B2B]">
              <Globe className="h-3.5 w-3.5 text-[#14533C]" />
              <span>全球三大巡回赛 · 世界排名中心</span>
            </div>
            <h2 className="mt-2 text-2xl font-bold text-[#0E3B2B]">
              PGA / 欧巡 / LPGA / 한국 GTOUR 赛事与世界排名
            </h2>
            <p className="mt-1 text-xs text-[#54685D]">
              覆盖实时赛事领先榜、过去完赛战果、未来赛程、韩国 Golfzon GTOUR / WGTOUR（한국어 원문）以及男女世界排名 Top 15
            </p>
          </div>
          <div className="rounded-xl border border-[#C59B42]/40 bg-[#FAF7EE] px-3.5 py-2.5 text-right text-xs">
            <div className="font-bold text-[#0E3B2B]">数据同步时间</div>
            <div className="font-mono-num mt-0.5 text-[11px] text-[#7A5913]">{data.updatedAt}</div>
            <div className="mt-0.5 text-[10px] text-[#64786D]">{data.updatedBy}</div>
          </div>
        </div>

        {/* Tour Switcher + Past/Upcoming Filter */}
        <div className="mt-5 flex flex-col gap-3 border-t border-[#14533C]/10 pt-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap gap-2">
            {data.tours.map((tour) => {
              const active = tour.id === activeTour.id;
              return (
                <button
                  key={tour.id}
                  type="button"
                  onClick={() => setSelectedTourId(tour.id)}
                  className={`cursor-pointer rounded-xl px-4 py-2 text-xs font-bold transition ${
                    active
                      ? 'bg-[#0E3B2B] text-[#E5C16C] shadow-sm'
                      : 'border border-[#14533C]/15 bg-[#FAF8F2] text-[#354B40] hover:border-[#C59B42]'
                  }`}
                >
                  {tour.nameZh}
                  <span
                    className={`ml-1.5 text-[10px] font-medium ${
                      active ? 'text-[#BFD8CA]' : 'text-[#6A7D72]'
                    }`}
                  >
                    {tour.nameEn}
                  </span>
                  {(liveBoardsByTour[tour.id] ?? tour.liveTournaments ?? []).some(
                    (b) => b.state === 'LIVE' || b.state === 'BREAK',
                  ) && (
                    <span className="ml-1.5 inline-flex items-center rounded-full bg-emerald-500/20 px-1.5 py-0.5 text-[9px] font-extrabold text-emerald-300">
                      LIVE
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="inline-flex rounded-xl border border-[#14533C]/15 bg-[#FAF8F2] p-1 text-xs">
            {(
              [
                { id: 'ALL', label: '全部赛事' },
                { id: 'PAST', label: '近期完赛' },
                { id: 'UPCOMING', label: '未来赛程' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setEventView(opt.id)}
                className={`cursor-pointer rounded-lg px-3 py-1 font-semibold transition ${
                  eventView === opt.id
                    ? 'bg-white text-[#0E3B2B] shadow-sm'
                    : 'text-[#5B6E64] hover:text-[#0E3B2B]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Live / Active Tournament Broadcast Leaderboard Card */}
      {activeBoard && (
        <div className="overflow-hidden rounded-2xl border border-[#C59B42]/45 bg-white shadow-md">
          {/* Top Broadcast Dark-Green Banner */}
          <div className="bg-gradient-to-r from-[#0E3B2B] via-[#14533C] to-[#0B2D21] px-5 py-4 text-white">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  {activeBoard.state === 'LIVE' ? (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-500 px-2.5 py-0.5 text-[11px] font-extrabold text-white shadow-xs">
                      <span className="h-2 w-2 animate-pulse rounded-full bg-white" />
                      LIVE 实时激战
                    </span>
                  ) : activeBoard.state === 'BREAK' ? (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-600 px-2.5 py-0.5 text-[11px] font-extrabold text-white">
                      <Radio className="h-3 w-3" />
                      Break · 轮次休整中
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#C59B42] px-2.5 py-0.5 text-[11px] font-extrabold text-[#0E3B2B]">
                      {isKoreanTour
                        ? activeBoard.state === 'FINAL'
                          ? '대회 종료 · FINAL'
                          : '개최 예정 · UPCOMING'
                        : activeBoard.state === 'FINAL'
                          ? '已完赛 Final'
                          : '即将开杆'}
                    </span>
                  )}
                  <span className="rounded-full bg-white/12 px-2.5 py-0.5 text-[11px] font-semibold text-[#E5C16C]">
                    {activeBoard.statusLabel}
                  </span>
                </div>

                <h3 className="mt-2 flex flex-wrap items-baseline gap-2 text-lg font-extrabold text-white sm:text-xl">
                  <span>{activeBoard.nameZh}</span>
                  {activeBoard.nameZh !== activeBoard.nameEn && (
                    <span className="text-xs font-semibold text-[#B8D2C3]">
                      {activeBoard.nameEn}
                    </span>
                  )}
                </h3>

                <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#CBE0D4]">
                  <span className="font-mono-num">📅 {activeBoard.dates}</span>
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5 text-[#E5C16C]" />
                    {activeBoard.venue}
                  </span>
                  {activeBoard.purse && (
                    <span className="font-mono-num font-bold text-[#E5C16C]">
                      💰 {isKoreanTour ? activeBoard.purse : `总奖金 ${activeBoard.purse}`}
                    </span>
                  )}
                  <span className="text-[#B8D2C3]">
                    {isKoreanTour ? `출전 ${activeBoard.totalPlayers}명` : `共 ${activeBoard.totalPlayers} 位选手参赛`}
                  </span>
                </div>
              </div>

              <div className="flex flex-col items-start gap-1.5 sm:items-end">
                {isKoreanTour ? (
                  <a
                    href="https://www.gtour.com/"
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#C59B42] px-3.5 py-2 text-xs font-extrabold text-[#0E3B2B] shadow-sm transition hover:bg-[#D8B25C]"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    gtour.com 공식 기록실
                  </a>
                ) : (
                  <button
                    type="button"
                    disabled={isRefreshingLive}
                    onClick={() => void refreshLiveBoard(activeTour)}
                    className="cursor-pointer inline-flex items-center gap-1.5 rounded-xl bg-[#C59B42] px-3.5 py-2 text-xs font-extrabold text-[#0E3B2B] shadow-sm transition hover:bg-[#D8B25C] disabled:opacity-65"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${isRefreshingLive ? 'animate-spin' : ''}`} />
                    {isRefreshingLive ? '拉取实时比分...' : '刷新实时榜单'}
                  </button>
                )}
                <span className="font-mono-num text-[10px] text-[#BFD8CA]">
                  {isKoreanTour
                    ? `🇰🇷 골프존 투비전NX+ 공식 투어 · ${data.updatedAt}`
                    : liveFetchedAt[activeTour.id]
                      ? `🟢 已直连实时比分 · ${liveFetchedAt[activeTour.id]}（每60秒自动更新）`
                      : `📦 最新同步快照 · ${data.updatedAt}`}
                </span>
              </div>
            </div>

            {/* Multiple Active Tournaments Switcher (e.g. DP World Tour Australian Open / Nedbank) */}
            {activeBoards.length > 1 && (
              <div className="mt-3.5 flex flex-wrap gap-1.5 border-t border-white/15 pt-3">
                {activeBoards.map((b, idx) => {
                  const active = idx === selectedBoardIdx;
                  return (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => {
                        setSelectedBoardIdx(idx);
                        setShowAllLeaders(false);
                      }}
                      className={`cursor-pointer rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                        active
                          ? 'bg-[#C59B42] text-[#0E3B2B] shadow-xs'
                          : 'bg-white/10 text-[#DCEAE2] hover:bg-white/20'
                      }`}
                    >
                      {b.nameEn}
                      {b.state === 'LIVE' || b.state === 'BREAK' ? ' · 进行中' : ''}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Live Leaderboard Table (Pos | Player | R1-R4 | Active Round | Thru | Total) */}
          <div className="overflow-x-auto">
            <table className="w-full min-w-[540px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#14533C]/12 bg-[#FAF8F2] text-[11px] font-bold text-[#4A5E53]">
                  <th className="px-4 py-2.5 w-14">Pos</th>
                  <th className="px-3 py-2.5">Player</th>
                  <th className="hidden px-2.5 py-2.5 text-center sm:table-cell">R1</th>
                  <th className="hidden px-2.5 py-2.5 text-center sm:table-cell">R2</th>
                  {activeBoard.activeRound >= 3 && (
                    <th className="hidden px-2.5 py-2.5 text-center sm:table-cell">R3</th>
                  )}
                  {activeBoard.activeRound >= 4 && (
                    <th className="hidden px-2.5 py-2.5 text-center sm:table-cell">R4</th>
                  )}
                  <th className="px-3 py-2.5 text-center">{activeBoard.roundColLabel}</th>
                  <th className="px-3 py-2.5 text-center">Thru</th>
                  <th className="px-4 py-2.5 text-right">Total</th>
                </tr>
              </thead>
              <tbody>
                {visibleLeaders.map((row, idx) => (
                  <tr
                    key={`${activeBoard.id}-${row.player}-${idx}`}
                    className={`border-b border-[#14533C]/8 transition hover:bg-[#FAF7EE] ${
                      idx === 0 ? 'bg-[#FAF7EE]/75' : ''
                    }`}
                  >
                    <td className="font-mono-num px-4 py-2.5 font-extrabold text-[#0E3B2B]">
                      {idx === 0 ? '🥇 ' : ''}
                      {row.pos}
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="flex items-center gap-2">
                        <span className="text-base leading-none">
                          {COUNTRY_FLAG[row.country] || '⛳'}
                        </span>
                        <span className="font-bold text-[#14251D]">{row.player}</span>
                        {row.country && (
                          <span className="hidden rounded bg-[#F3F1E8] px-1.5 py-0.5 text-[9px] font-semibold text-[#64786D] md:inline">
                            {row.country}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="font-mono-num hidden px-2.5 py-2.5 text-center text-[#5B6E64] sm:table-cell">
                      {row.rounds[0] ?? '-'}
                    </td>
                    <td className="font-mono-num hidden px-2.5 py-2.5 text-center text-[#5B6E64] sm:table-cell">
                      {row.rounds[1] ?? '-'}
                    </td>
                    {activeBoard.activeRound >= 3 && (
                      <td className="font-mono-num hidden px-2.5 py-2.5 text-center text-[#5B6E64] sm:table-cell">
                        {row.rounds[2] ?? '-'}
                      </td>
                    )}
                    {activeBoard.activeRound >= 4 && (
                      <td className="font-mono-num hidden px-2.5 py-2.5 text-center text-[#5B6E64] sm:table-cell">
                        {row.rounds[3] ?? '-'}
                      </td>
                    )}
                    <td
                      className={`font-mono-num px-3 py-2.5 text-center ${scoreColorClass(
                        row.roundScore,
                      )}`}
                    >
                      {row.roundScore}
                    </td>
                    <td className="font-mono-num px-3 py-2.5 text-center font-semibold text-[#4A5E53]">
                      {row.thru}
                    </td>
                    <td
                      className={`font-mono-num px-4 py-2.5 text-right text-sm ${scoreColorClass(
                        row.total,
                      )}`}
                    >
                      {row.total}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {activeBoard.leaders.length > 10 && (
            <div className="border-t border-[#14533C]/10 bg-[#FCFBF8] px-4 py-2.5 text-center">
              <button
                type="button"
                onClick={() => setShowAllLeaders((v) => !v)}
                className="cursor-pointer inline-flex items-center gap-1 text-xs font-bold text-[#0E3B2B] hover:text-[#9B7218]"
              >
                {showAllLeaders ? (
                  <>
                    <ChevronUp className="h-3.5 w-3.5" />
                    收起至前 10 名
                  </>
                ) : (
                  <>
                    <ChevronDown className="h-3.5 w-3.5" />
                    展开查看更多领先榜选手（共展示 {activeBoard.leaders.length} 人）
                  </>
                )}
              </button>
            </div>
          )}
        </div>
      )}

      {/* Tour Events (Past + Upcoming) + Tour Standings */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left 8 cols: Past & Upcoming Events */}
        <div className="space-y-5 lg:col-span-8">
          {/* Past Events */}
          {(eventView === 'ALL' || eventView === 'PAST') && (
            <div className="rounded-2xl border border-[#14533C]/15 bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <h3 className="flex items-center gap-2 text-base font-bold text-[#0E3B2B]">
                  <History className="h-4 w-4 text-[#14533C]" />
                  {activeTour.nameZh} · {isKoreanTour ? '최근 대회 결과' : '过去近期完赛战果'}
                </h3>
                <span className="rounded-full bg-[#E8F0EC] px-2.5 py-0.5 text-[11px] font-bold text-[#0E3B2B]">
                  {isKoreanTour
                    ? `최근 ${activeTour.pastEvents.length}개 대회`
                    : `${activeTour.pastEvents.length} 场已完赛`}
                </span>
              </div>

              <div className="mt-4 space-y-3">
                {activeTour.pastEvents.map((ev) => (
                  <div
                    key={ev.id}
                    className="rounded-xl border border-[#14533C]/12 bg-[#FCFBF8] p-4 transition hover:border-[#C59B42]/60"
                  >
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded bg-[#0E3B2B] px-2 py-0.5 text-[10px] font-bold text-[#E5C16C]">
                            {isKoreanTour ? '대회 종료' : '已完赛'}
                          </span>
                          <h4 className="text-sm font-bold text-[#0E3B2B]">{ev.nameZh}</h4>
                          <span className="text-[11px] text-[#64786D]">{ev.nameEn}</span>
                        </div>
                        <div className="mt-1.5 flex flex-wrap items-center gap-3 text-[11px] text-[#5B6E64]">
                          <span className="font-mono-num">{ev.dates}</span>
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="h-3 w-3 text-[#C59B42]" />
                            {ev.venue}
                          </span>
                          {ev.purse && (
                            <span className="font-mono-num font-semibold text-[#14533C]">
                              {isKoreanTour ? `총상금 ${ev.purse}` : `总奖金 ${ev.purse}`}
                            </span>
                          )}
                        </div>
                      </div>

                      {ev.winner && (
                        <div className="shrink-0 rounded-xl border border-[#C59B42]/45 bg-[#FAF7EE] px-3 py-2 text-left sm:text-right">
                          <div className="flex items-center gap-1 text-[10px] font-bold text-[#7A5913] sm:justify-end">
                            <Trophy className="h-3 w-3 text-[#C59B42]" />
                            {isKoreanTour ? '우승' : '冠军'}
                          </div>
                          <div className="text-xs font-extrabold text-[#0E3B2B]">{ev.winner}</div>
                          {ev.winningScore && (
                            <div className="font-mono-num text-[11px] font-semibold text-[#14533C]">
                              {ev.winningScore}
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    <p className="mt-2.5 text-xs leading-relaxed text-[#354B40]">{ev.highlight}</p>
                    {ev.runnerUp && (
                      <div className="mt-1.5 text-[11px] text-[#64786D]">
                        {isKoreanTour ? '주요 순위：' : '焦点亚军/追兵：'}
                        <span className="font-semibold text-[#1E3328]">{ev.runnerUp}</span>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Upcoming Events */}
          {(eventView === 'ALL' || eventView === 'UPCOMING') && (
            <div className="rounded-2xl border border-[#14533C]/15 bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <h3 className="flex items-center gap-2 text-base font-bold text-[#0E3B2B]">
                  <CalendarClock className="h-4 w-4 text-[#C59B42]" />
                  {activeTour.nameZh} · {isKoreanTour ? '예정 대회 일정' : '即将开打赛程前瞻'}
                </h3>
                <span className="rounded-full bg-[#FAF2DC] px-2.5 py-0.5 text-[11px] font-bold text-[#7A5913]">
                  {isKoreanTour
                    ? `${activeTour.upcomingEvents.length}개 대회 예정`
                    : `${activeTour.upcomingEvents.length} 场待开球`}
                </span>
              </div>

              <div className="mt-4 space-y-3">
                {activeTour.upcomingEvents.map((ev) => (
                  <div
                    key={ev.id}
                    className="rounded-xl border border-[#C59B42]/30 bg-[#FAF9F3] p-4"
                  >
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded bg-[#C59B42] px-2 py-0.5 text-[10px] font-bold text-[#0E3B2B]">
                            {isKoreanTour ? '개최 예정' : '即将开赛'}
                          </span>
                          <h4 className="text-sm font-bold text-[#0E3B2B]">{ev.nameZh}</h4>
                          <span className="text-[11px] text-[#64786D]">{ev.nameEn}</span>
                        </div>
                        <div className="mt-1.5 flex flex-wrap items-center gap-3 text-[11px] text-[#5B6E64]">
                          <span className="font-mono-num font-bold text-[#0E3B2B]">{ev.dates}</span>
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="h-3 w-3 text-[#14533C]" />
                            {ev.venue}
                          </span>
                        </div>
                      </div>
                      {ev.purse && (
                        <span className="font-mono-num shrink-0 rounded-lg border border-[#14533C]/15 bg-white px-2.5 py-1 text-xs font-bold text-[#0E3B2B]">
                          {ev.purse}
                        </span>
                      )}
                    </div>
                    <p className="mt-2 text-xs leading-relaxed text-[#354B40]">{ev.highlight}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Right 4 cols: Active Tour Season Standings */}
        <div className="lg:col-span-4">
          <div className="sticky top-28 rounded-2xl border border-[#14533C]/15 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between gap-2">
              <h3 className="flex items-center gap-2 text-base font-bold text-[#0E3B2B]">
                <Award className="h-4 w-4 text-[#C59B42]" />
                {activeTour.standingsTitle}
              </h3>
            </div>
            <p className="mt-1 text-[11px] text-[#64786D]">{activeTour.seasonLabel}</p>

            <div className="mt-4 space-y-2.5">
              {activeTour.standings.map((row) => (
                <div
                  key={`${activeTour.id}-${row.rank}`}
                  className={`flex items-center justify-between gap-2 rounded-xl border p-3 ${
                    row.rank === 1
                      ? 'border-[#C59B42] bg-[#FAF7EE]'
                      : 'border-[#14533C]/10 bg-[#FCFBF8]'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <span
                      className={`font-mono-num flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                        row.rank === 1
                          ? 'bg-[#C59B42] text-[#0E3B2B]'
                          : 'bg-[#0E3B2B] text-[#E5C16C]'
                      }`}
                    >
                      {row.rank}
                    </span>
                    <div>
                      <div className="text-xs font-bold text-[#14251D]">
                        {COUNTRY_FLAG[row.country] || '⛳'} {row.player}
                      </div>
                      {row.note && (
                        <div className="mt-0.5 text-[10px] text-[#5B6E64]">{row.note}</div>
                      )}
                    </div>
                  </div>
                  <div className="font-mono-num shrink-0 text-right text-[11px] font-bold text-[#0E3B2B]">
                    {row.points}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* World Rankings: Men (OWGR) + Women (Rolex) */}
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Men's OWGR Top 15 */}
        <div className="rounded-2xl border border-[#14533C]/15 bg-white p-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#14533C]/10 pb-3">
            <div>
              <h3 className="flex items-center gap-2 text-lg font-bold text-[#0E3B2B]">
                <Crown className="h-5 w-5 text-[#C59B42]" />
                男子世界排名 Top 15（OWGR）
              </h3>
              <p className="mt-0.5 text-[11px] text-[#64786D]">
                Official World Golf Ranking · {data.menRankingAsOf}
              </p>
            </div>
            <span className="rounded-full bg-[#0E3B2B] px-2.5 py-1 text-[10px] font-bold text-[#E5C16C]">
              MEN&apos;S OWGR
            </span>
          </div>

          <div className="mt-3 divide-y divide-[#14533C]/8">
            {data.menWorldRanking.map((item) => {
              const isTop3 = item.rank <= 3;
              return (
                <div
                  key={`men-${item.rank}`}
                  className={`flex items-center justify-between px-2 py-2.5 text-xs ${
                    item.rank === 1 ? 'rounded-xl bg-[#FAF7EE]' : ''
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <span
                      className={`font-mono-num flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-extrabold ${
                        item.rank === 1
                          ? 'bg-[#C59B42] text-[#0E3B2B]'
                          : isTop3
                            ? 'bg-[#0E3B2B] text-[#E5C16C]'
                            : 'bg-[#EEF3F0] text-[#3A5145]'
                      }`}
                    >
                      {item.rank}
                    </span>
                    <div>
                      <span className="font-bold text-[#14251D]">
                        {COUNTRY_FLAG[item.country] || '⛳'} {item.player}
                      </span>
                      {item.playerZh && (
                        <span className="ml-2 text-[11px] text-[#5B6E64]">{item.playerZh}</span>
                      )}
                    </div>
                  </div>
                  <span className="font-mono-num rounded bg-[#F5F7F5] px-2 py-0.5 text-[11px] font-semibold text-[#475E52]">
                    {item.country}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Women's Rolex World Rankings Top 15 */}
        <div className="rounded-2xl border border-[#14533C]/15 bg-white p-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#14533C]/10 pb-3">
            <div>
              <h3 className="flex items-center gap-2 text-lg font-bold text-[#0E3B2B]">
                <Sparkles className="h-5 w-5 text-[#C59B42]" />
                女子世界排名 Top 15（Rolex Rankings）
              </h3>
              <p className="mt-0.5 text-[11px] text-[#64786D]">
                Rolex Women&apos;s World Golf Rankings · {data.womenRankingAsOf}
              </p>
            </div>
            <span className="rounded-full bg-[#C59B42] px-2.5 py-1 text-[10px] font-bold text-[#0E3B2B]">
              WOMEN&apos;S ROLEX
            </span>
          </div>

          <div className="mt-3 divide-y divide-[#14533C]/8">
            {data.womenWorldRanking.map((item) => {
              const isTop3 = item.rank <= 3;
              const isChina = item.country === 'CHN';
              return (
                <div
                  key={`women-${item.rank}`}
                  className={`flex items-center justify-between px-2 py-2.5 text-xs ${
                    item.rank === 1
                      ? 'rounded-xl bg-[#FAF7EE]'
                      : isChina
                        ? 'rounded-xl bg-rose-50/70'
                        : ''
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <span
                      className={`font-mono-num flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-extrabold ${
                        item.rank === 1
                          ? 'bg-[#C59B42] text-[#0E3B2B]'
                          : isTop3
                            ? 'bg-[#0E3B2B] text-[#E5C16C]'
                            : 'bg-[#EEF3F0] text-[#3A5145]'
                      }`}
                    >
                      {item.rank}
                    </span>
                    <div>
                      <span className="font-bold text-[#14251D]">
                        {COUNTRY_FLAG[item.country] || '⛳'} {item.player}
                      </span>
                      {item.playerZh && (
                        <span className="ml-2 text-[11px] text-[#5B6E64]">{item.playerZh}</span>
                      )}
                      {isChina && (
                        <span className="ml-1.5 rounded bg-rose-600 px-1.5 py-0.5 text-[9px] font-bold text-white">
                          中国一姐
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {item.points && (
                      <span className="font-mono-num text-[11px] font-bold text-[#0E3B2B]">
                        {item.points} 分
                      </span>
                    )}
                    <span className="font-mono-num rounded bg-[#F5F7F5] px-2 py-0.5 text-[11px] font-semibold text-[#475E52]">
                      {item.country}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
