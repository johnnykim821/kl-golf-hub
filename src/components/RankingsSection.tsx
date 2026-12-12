import { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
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
  ChevronRight,
  Users,
  Search,
  Loader2,
} from 'lucide-react';
import type { LiveTournamentBoard, RankingsData, TourEvent, TourId } from '../types';
import {
  fetchEventFullDetail,
  fetchLiveTourLeaderboards,
  type EventDetailFetchResult,
} from '../services/liveGolfLeaderboard';
import {
  resolvePlayerProfile,
  type PlayerLookupInput,
  type ResolvedPlayerProfile,
} from '../services/playerProfileService';
import { PlayerProfileModal } from './PlayerProfileModal';

interface RankingsSectionProps {
  data: RankingsData;
}

const COUNTRY_FLAG: Record<string, string> = {
  USA: '🇺🇸',
  NIR: '🇬🇧',
  ENG: '🏴󠁧󠁢󠁥󠁮󠁧󠁿',
  SCO: '🏴󠁧󠁢󠁳󠁣󠁴󠁿',
  WAL: '🏴󠁧󠁢󠁷󠁬󠁳󠁿',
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
  PHI: '🇵🇭',
  SUI: '🇨🇭',
  PUR: '🇵🇷',
  ZIM: '🇿🇼',
  PAR: '🇵🇾',
  CZE: '🇨🇿',
};

function scoreColorClass(score: string): string {
  if (score.startsWith('-')) return 'text-emerald-700 font-extrabold';
  if (score === 'E') return 'text-[#0E3B2B] font-bold';
  if (score.startsWith('+')) return 'text-rose-700 font-semibold';
  return 'text-[#5B6E64]';
}

function normalizeEventKey(name: string): string {
  return name
    .toLowerCase()
    .replace(/^the\s+/, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function eventNamesOverlap(a: string, b: string): boolean {
  const na = normalizeEventKey(a);
  const nb = normalizeEventKey(b);
  if (!na || !nb) return false;
  return na === nb || na.includes(nb) || nb.includes(na);
}

type RankingsSubTab = TourId | 'MEN_WORLD' | 'WOMEN_WORLD';

export function RankingsSection({ data }: RankingsSectionProps) {
  // Only global tours (PGA / DP World Tour / LPGA); GTOUR & WGTOUR live in their own dedicated tab!
  const globalTours = useMemo(
    () => data.tours.filter((t) => t.id !== 'GTOUR' && t.id !== 'WGTOUR'),
    [data.tours],
  );

  const [activeSubTab, setActiveSubTab] = useState<RankingsSubTab>('PGA');
  const isWorldTab = activeSubTab === 'MEN_WORLD' || activeSubTab === 'WOMEN_WORLD';
  const [eventView, setEventView] = useState<'ALL' | 'PAST' | 'UPCOMING'>('ALL');

  // Real-time tournament leaderboard state (auto-polls every 60s, backed by synced snapshot)
  const [liveBoardsByTour, setLiveBoardsByTour] = useState<
    Partial<Record<TourId, LiveTournamentBoard[]>>
  >(() => {
    const init: Partial<Record<TourId, LiveTournamentBoard[]>> = {};
    for (const t of data.tours) {
      if (t.id === 'GTOUR' || t.id === 'WGTOUR') continue;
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

  // Interactive Event Detail Modal (Click any Past or Upcoming card -> Full Leaderboard or Player Field!)
  const [selectedEventModal, setSelectedEventModal] = useState<{
    tourId: TourId;
    tourNameZh: string;
    event: TourEvent;
  } | null>(null);
  const [eventDetailLoading, setEventDetailLoading] = useState(false);
  const [eventDetailResult, setEventDetailResult] = useState<EventDetailFetchResult | null>(null);
  const [modalSearch, setModalSearch] = useState('');

  // Interactive Player Profile Modal (click ANY player across World Rankings, Tour Standings, Live & Full Leaderboards!)
  const [playerModalOpen, setPlayerModalOpen] = useState(false);
  const [playerModalLoading, setPlayerModalLoading] = useState(false);
  const [activePlayerProfile, setActivePlayerProfile] = useState<ResolvedPlayerProfile | null>(null);
  const [activePlayerFlag, setActivePlayerFlag] = useState('⛳');

  const handleOpenPlayerProfile = useCallback(async (input: PlayerLookupInput) => {
    setPlayerModalOpen(true);
    setPlayerModalLoading(true);
    setActivePlayerFlag(COUNTRY_FLAG[(input.country || '').toUpperCase()] || '⛳');
    setActivePlayerProfile(null);
    try {
      const resolved = await resolvePlayerProfile(input);
      setActivePlayerProfile(resolved);
      if (resolved.country) {
        setActivePlayerFlag(COUNTRY_FLAG[resolved.country] || '⛳');
      }
    } finally {
      setPlayerModalLoading(false);
    }
  }, []);

  const activeTour = globalTours.find((t) => t.id === activeSubTab) || globalTours[0];

  const refreshLiveBoard = useCallback(async (tour: typeof activeTour) => {
    if (!tour) return;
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
    if (isWorldTab || !activeTour) return;
    setSelectedBoardIdx(0);
    setShowAllLeaders(false);
    void refreshLiveBoard(activeTour);
    const intervalId = window.setInterval(() => {
      void refreshLiveBoard(activeTour);
    }, 60000);
    return () => window.clearInterval(intervalId);
  }, [isWorldTab, activeTour, refreshLiveBoard]);

  const activeBoards = liveBoardsByTour[activeTour.id] ?? activeTour.liveTournaments ?? [];
  const activeBoard = activeBoards[selectedBoardIdx] ?? activeBoards[0] ?? null;

  // Exclude tournaments that are currently underway (LIVE / BREAK) or already finished (FINAL / pastEvents)
  const filteredUpcomingEvents = useMemo(() => {
    const todayIso = new Date().toISOString().slice(0, 10);
    return activeTour.upcomingEvents.filter((ev) => {
      const isLiveOrDoneInBoard = activeBoards.some(
        (b) =>
          (b.state === 'LIVE' || b.state === 'BREAK' || b.state === 'FINAL') &&
          eventNamesOverlap(b.nameEn, ev.nameEn),
      );
      if (isLiveOrDoneInBoard) return false;

      const isAlreadyPast = activeTour.pastEvents.some((p) => eventNamesOverlap(p.nameEn, ev.nameEn));
      if (isAlreadyPast) return false;

      // Also drop events whose end date already passed
      const datesMatch = ev.dates.match(/(\d{4})-(\d{2})-(\d{2})(?:\s*~\s*(?:(\d{4})-)?(\d{2})-(\d{2}))?/);
      if (datesMatch) {
        const endYear = datesMatch[4] || datesMatch[1];
        const endDateIso = datesMatch[5]
          ? `${endYear}-${datesMatch[5]}-${datesMatch[6]}`
          : `${datesMatch[1]}-${datesMatch[2]}-${datesMatch[3]}`;
        if (endDateIso < todayIso) return false;
      }

      return true;
    });
  }, [activeTour.upcomingEvents, activeTour.pastEvents, activeBoards]);

  const visibleLeaders = activeBoard
    ? showAllLeaders
      ? activeBoard.leaders
      : activeBoard.leaders.slice(0, 10)
    : [];

  const handleOpenEventDetail = useCallback(
    async (event: TourEvent) => {
      setSelectedEventModal({
        tourId: activeTour.id,
        tourNameZh: activeTour.nameZh,
        event,
      });
      setModalSearch('');
      setEventDetailResult(null);
      setEventDetailLoading(true);
      try {
        const res = await fetchEventFullDetail(activeTour.id, event, activeBoards);
        setEventDetailResult(res);
      } finally {
        setEventDetailLoading(false);
      }
    },
    [activeTour.id, activeTour.nameZh, activeBoards],
  );

  // Close modal on Escape key & iOS-safe background scroll lock
  useEffect(() => {
    if (!selectedEventModal) return;
    const isDesktop =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(pointer: fine)').matches;
    const prevHtmlOverflow = document.documentElement.style.overflow;
    if (isDesktop) {
      document.documentElement.style.overflow = 'hidden';
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !playerModalOpen) setSelectedEventModal(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      if (isDesktop) {
        document.documentElement.style.overflow = prevHtmlOverflow;
      }
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [selectedEventModal, playerModalOpen]);

  const filteredModalLeaders = useMemo(() => {
    const list = eventDetailResult?.board?.leaders ?? [];
    const q = modalSearch.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (row) =>
        row.player.toLowerCase().includes(q) ||
        row.shortName.toLowerCase().includes(q) ||
        row.country.toLowerCase().includes(q),
    );
  }, [eventDetailResult, modalSearch]);

  return (
    <section className="space-y-6">
      {/* Header Hero */}
      <div className="rounded-2xl border border-[#14533C]/15 bg-white p-4 shadow-sm sm:p-5">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-[#E8F0EC] px-3 py-1 text-xs font-bold text-[#0E3B2B]">
              <Globe className="h-3.5 w-3.5 text-[#14533C]" />
              <span>全球三大巡回赛 · 世界排名中心</span>
            </div>
            <h2 className="mt-2 text-xl font-bold text-[#0E3B2B] sm:text-2xl">
              PGA / 欧巡 / LPGA 赛事与世界排名
            </h2>
            <p className="mt-1 text-xs text-[#54685D]">
              实时赛事领先榜每 60 秒自动刷新；点击任意已完赛或即将开赛卡片可查看完整排名与参赛选手名单
            </p>
          </div>
          <div className="rounded-xl border border-[#C59B42]/40 bg-[#FAF7EE] px-3.5 py-2.5 text-left text-xs md:text-right">
            <div className="font-bold text-[#0E3B2B]">数据同步时间</div>
            <div className="font-mono-num mt-0.5 text-[11px] text-[#7A5913]">{data.updatedAt}</div>
            <div className="mt-0.5 text-[10px] text-[#64786D]">{data.updatedBy}</div>
          </div>
        </div>

        {/* Tour & World Ranking Switcher + Past/Upcoming Filter */}
        <div className="mt-5 flex flex-col gap-3 border-t border-[#14533C]/10 pt-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap gap-2">
            {globalTours.map((tour) => {
              const active = activeSubTab === tour.id;
              return (
                <button
                  key={tour.id}
                  type="button"
                  onClick={() => setActiveSubTab(tour.id)}
                  className={`cursor-pointer rounded-xl px-3.5 py-2 text-xs font-bold transition sm:px-4 ${
                    active
                      ? 'bg-[#0E3B2B] text-[#E5C16C] shadow-sm'
                      : 'border border-[#14533C]/15 bg-[#FAF8F2] text-[#354B40] hover:border-[#C59B42]'
                  }`}
                >
                  {tour.nameZh}
                  <span
                    className={`ml-1.5 hidden text-[10px] font-medium sm:inline ${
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

            {/* Dedicated Men's & Women's World Ranking Tabs */}
            <button
              type="button"
              onClick={() => setActiveSubTab('MEN_WORLD')}
              className={`cursor-pointer rounded-xl px-3.5 py-2 text-xs font-bold transition sm:px-4 ${
                activeSubTab === 'MEN_WORLD'
                  ? 'bg-[#0E3B2B] text-[#E5C16C] shadow-sm'
                  : 'border border-[#14533C]/15 bg-[#FAF8F2] text-[#354B40] hover:border-[#C59B42]'
              }`}
            >
              男子世界排名
              <span
                className={`ml-1.5 hidden text-[10px] font-medium sm:inline ${
                  activeSubTab === 'MEN_WORLD' ? 'text-[#BFD8CA]' : 'text-[#6A7D72]'
                }`}
              >
                OWGR Top 30
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveSubTab('WOMEN_WORLD')}
              className={`cursor-pointer rounded-xl px-3.5 py-2 text-xs font-bold transition sm:px-4 ${
                activeSubTab === 'WOMEN_WORLD'
                  ? 'bg-[#0E3B2B] text-[#E5C16C] shadow-sm'
                  : 'border border-[#14533C]/15 bg-[#FAF8F2] text-[#354B40] hover:border-[#C59B42]'
              }`}
            >
              女子世界排名
              <span
                className={`ml-1.5 hidden text-[10px] font-medium sm:inline ${
                  activeSubTab === 'WOMEN_WORLD' ? 'text-[#BFD8CA]' : 'text-[#6A7D72]'
                }`}
              >
                Rolex Top 15
              </span>
            </button>
          </div>

          {!isWorldTab && (
            <div className="inline-flex self-start rounded-xl border border-[#14533C]/15 bg-[#FAF8F2] p-1 text-xs sm:self-auto">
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
          )}
        </div>
      </div>

      {/* Tour Live Leaderboard + Events + Tour Standings (only when a Tour tab is active) */}
      {!isWorldTab && (
        <>
          {/* Live / Active Tournament Broadcast Leaderboard Card */}
      {activeBoard && (
        <div className="overflow-hidden rounded-2xl border border-[#C59B42]/45 bg-white shadow-md">
          {/* Top Broadcast Dark-Green Banner */}
          <div className="bg-gradient-to-r from-[#0E3B2B] via-[#14533C] to-[#0B2D21] px-4 py-4 text-white sm:px-5">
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
                      {activeBoard.state === 'FINAL' ? '已完赛 Final' : '即将开杆'}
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

                <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#CBE0D4]">
                  <span className="font-mono-num">📅 {activeBoard.dates}</span>
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5 text-[#E5C16C]" />
                    {activeBoard.venue}
                  </span>
                  {activeBoard.purse && (
                    <span className="font-mono-num font-bold text-[#E5C16C]">
                      💰 总奖金 {activeBoard.purse}
                    </span>
                  )}
                  <span className="text-[#B8D2C3]">共 {activeBoard.totalPlayers} 位选手参赛</span>
                </div>
              </div>

              <div className="flex flex-col items-start gap-1.5 sm:items-end">
                <button
                  type="button"
                  disabled={isRefreshingLive}
                  onClick={() => void refreshLiveBoard(activeTour)}
                  className="cursor-pointer inline-flex items-center gap-1.5 rounded-xl bg-[#C59B42] px-3.5 py-2 text-xs font-extrabold text-[#0E3B2B] shadow-sm transition hover:bg-[#D8B25C] disabled:opacity-65"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${isRefreshingLive ? 'animate-spin' : ''}`} />
                  {isRefreshingLive ? '拉取实时比分...' : '刷新实时榜单'}
                </button>
                <span className="font-mono-num text-[10px] text-[#BFD8CA]">
                  {liveFetchedAt[activeTour.id]
                    ? `🟢 已直连实时比分 · ${liveFetchedAt[activeTour.id]}（每60秒自动更新）`
                    : `📦 最新同步快照 · ${data.updatedAt}`}
                </span>
              </div>
            </div>

            {/* Multiple Active Tournaments Switcher */}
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

          {/* Mobile-First Zero-Horizontal-Scroll Live Leaderboard Table (fits iPhone 16 Pro in 1 screen!) */}
          <div>
            <table className="w-full table-fixed border-collapse text-left text-xs sm:table-auto">
              <thead>
                <tr className="border-b border-[#14533C]/12 bg-[#FAF8F2] text-[10.5px] font-bold text-[#4A5E53] sm:text-[11px]">
                  <th className="w-10 px-2 py-2.5 sm:w-14 sm:px-4">Pos</th>
                  <th className="px-1.5 py-2.5 sm:px-3">Player</th>
                  <th className="hidden px-2.5 py-2.5 text-center sm:table-cell">R1</th>
                  <th className="hidden px-2.5 py-2.5 text-center sm:table-cell">R2</th>
                  {activeBoard.activeRound >= 3 && (
                    <th className="hidden px-2.5 py-2.5 text-center sm:table-cell">R3</th>
                  )}
                  {activeBoard.activeRound >= 4 && (
                    <th className="hidden px-2.5 py-2.5 text-center sm:table-cell">R4</th>
                  )}
                  <th className="w-10 px-1 py-2.5 text-center sm:w-auto sm:px-3">
                    {activeBoard.roundColLabel}
                  </th>
                  <th className="w-10 px-1 py-2.5 text-center sm:w-auto sm:px-3">Thru</th>
                  <th className="w-12 px-2 py-2.5 text-right sm:w-auto sm:px-4">Total</th>
                </tr>
              </thead>
              <tbody>
                {visibleLeaders.map((row, idx) => (
                  <tr
                    key={`${activeBoard.id}-${row.player}-${idx}`}
                    onClick={() =>
                      void handleOpenPlayerProfile({
                        name: row.player,
                        country: row.country,
                        tourLabel: activeTour.nameEn,
                        rankBadge: `${activeBoard.nameZh} · ${row.pos} (${row.total})`,
                      })
                    }
                    className={`cursor-pointer border-b border-[#14533C]/8 transition hover:bg-[#FAF7EE] ${
                      idx === 0 ? 'bg-[#FAF7EE]/75' : ''
                    }`}
                  >
                    <td className="font-mono-num px-2 py-2.5 text-[11px] font-extrabold text-[#0E3B2B] sm:px-4 sm:text-xs">
                      <span className="hidden sm:inline">{idx === 0 ? '🥇 ' : ''}</span>
                      {row.pos}
                    </td>
                    <td className="min-w-0 px-1.5 py-2.5 sm:px-3">
                      <div className="flex min-w-0 items-center gap-1.5 sm:gap-2">
                        <span className="shrink-0 text-sm leading-none sm:text-base">
                          {COUNTRY_FLAG[row.country] || '⛳'}
                        </span>
                        <span className="truncate font-bold text-[#14251D] sm:hidden">
                          {row.shortName}
                        </span>
                        <span className="hidden truncate font-bold text-[#14251D] sm:inline">
                          {row.player}
                        </span>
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
                      className={`font-mono-num px-1 py-2.5 text-center text-[11px] sm:px-3 sm:text-xs ${scoreColorClass(
                        row.roundScore,
                      )}`}
                    >
                      {row.roundScore}
                    </td>
                    <td className="font-mono-num px-1 py-2.5 text-center text-[11px] font-semibold text-[#4A5E53] sm:px-3 sm:text-xs">
                      {row.thru}
                    </td>
                    <td
                      className={`font-mono-num px-2 py-2.5 text-right text-xs sm:px-4 sm:text-sm ${scoreColorClass(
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
                    展开查看全部 {activeBoard.leaders.length} 位选手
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
        <div className="min-w-0 space-y-5 lg:col-span-8">
          {/* Past Events (Clickable -> Full Final Leaderboard!) */}
          {(eventView === 'ALL' || eventView === 'PAST') && (
            <div className="rounded-2xl border border-[#14533C]/15 bg-white p-4 shadow-sm sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="flex items-center gap-2 text-base font-bold text-[#0E3B2B]">
                  <History className="h-4 w-4 text-[#14533C]" />
                  {activeTour.nameZh} · 过去近期完赛战果
                </h3>
                <span className="rounded-full bg-[#E8F0EC] px-2.5 py-0.5 text-[11px] font-bold text-[#0E3B2B]">
                  {activeTour.pastEvents.length} 场已完赛 · 点击查完整排名
                </span>
              </div>

              <div className="mt-4 space-y-3">
                {activeTour.pastEvents.map((ev) => (
                  <button
                    key={ev.id}
                    type="button"
                    onClick={() => void handleOpenEventDetail(ev)}
                    className="cursor-pointer group block w-full rounded-xl border border-[#14533C]/12 bg-[#FCFBF8] p-4 text-left transition hover:border-[#C59B42] hover:bg-[#FAF7EE]/60 hover:shadow-xs"
                  >
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded bg-[#0E3B2B] px-2 py-0.5 text-[10px] font-bold text-[#E5C16C]">
                            已完赛
                          </span>
                          <h4 className="text-sm font-bold text-[#0E3B2B] group-hover:text-[#14533C]">
                            {ev.nameZh}
                          </h4>
                          <span className="text-[11px] text-[#64786D]">{ev.nameEn}</span>
                        </div>
                        <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[#5B6E64]">
                          <span className="font-mono-num">{ev.dates}</span>
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="h-3 w-3 text-[#C59B42]" />
                            {ev.venue}
                          </span>
                          {ev.purse && (
                            <span className="font-mono-num font-semibold text-[#14533C]">
                              总奖金 {ev.purse}
                            </span>
                          )}
                        </div>
                      </div>

                      {ev.winner && (
                        <div className="shrink-0 rounded-xl border border-[#C59B42]/45 bg-[#FAF7EE] px-3 py-2 text-left sm:text-right">
                          <div className="flex items-center gap-1 text-[10px] font-bold text-[#7A5913] sm:justify-end">
                            <Trophy className="h-3 w-3 text-[#C59B42]" />
                            冠军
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
                    <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-[#14533C]/8 pt-2 text-[11px]">
                      <div className="text-[#64786D]">
                        {ev.runnerUp ? (
                          <>
                            焦点亚军/追兵：
                            <span className="font-semibold text-[#1E3328]">{ev.runnerUp}</span>
                          </>
                        ) : (
                          <span>点击卡片直连查看本场全部选手成绩</span>
                        )}
                      </div>
                      <span className="inline-flex items-center gap-0.5 font-bold text-[#0E3B2B] group-hover:text-[#9B7218]">
                        查看完整排名
                        <ChevronRight className="h-3.5 w-3.5" />
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Upcoming Events (Clickable -> Confirmed Player Field / Entry List!) */}
          {(eventView === 'ALL' || eventView === 'UPCOMING') && (
            <div className="rounded-2xl border border-[#14533C]/15 bg-white p-4 shadow-sm sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="flex items-center gap-2 text-base font-bold text-[#0E3B2B]">
                  <CalendarClock className="h-4 w-4 text-[#C59B42]" />
                  {activeTour.nameZh} · 即将开打赛程前瞻
                </h3>
                <span className="rounded-full bg-[#FAF2DC] px-2.5 py-0.5 text-[11px] font-bold text-[#7A5913]">
                  {filteredUpcomingEvents.length} 场待开球 · 点击查参赛选手
                </span>
              </div>

              <div className="mt-4 space-y-3">
                {filteredUpcomingEvents.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-[#C59B42]/35 bg-[#FAF9F3] p-5 text-center text-xs text-[#64786D]">
                    当前赛程均为进行中赛事（见上方实时榜单），新一轮待开球赛程将于巡回赛公布后自动同步。
                  </div>
                ) : (
                  filteredUpcomingEvents.map((ev) => (
                  <button
                    key={ev.id}
                    type="button"
                    onClick={() => void handleOpenEventDetail(ev)}
                    className="cursor-pointer group block w-full rounded-xl border border-[#C59B42]/30 bg-[#FAF9F3] p-4 text-left transition hover:border-[#C59B42] hover:bg-[#FAF5E4]/80 hover:shadow-xs"
                  >
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded bg-[#C59B42] px-2 py-0.5 text-[10px] font-bold text-[#0E3B2B]">
                            即将开赛
                          </span>
                          <h4 className="text-sm font-bold text-[#0E3B2B]">{ev.nameZh}</h4>
                          <span className="text-[11px] text-[#64786D]">{ev.nameEn}</span>
                        </div>
                        <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[#5B6E64]">
                          <span className="font-mono-num font-bold text-[#0E3B2B]">{ev.dates}</span>
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="h-3 w-3 text-[#14533C]" />
                            {ev.venue}
                          </span>
                        </div>
                      </div>
                      {ev.purse && (
                        <span className="font-mono-num shrink-0 self-start rounded-lg border border-[#14533C]/15 bg-white px-2.5 py-1 text-xs font-bold text-[#0E3B2B]">
                          {ev.purse}
                        </span>
                      )}
                    </div>
                    <p className="mt-2 text-xs leading-relaxed text-[#354B40]">{ev.highlight}</p>
                    <div className="mt-2.5 flex items-center justify-end border-t border-[#C59B42]/20 pt-2 text-[11px] font-bold text-[#7A5913] group-hover:text-[#0E3B2B]">
                      <Users className="mr-1 h-3.5 w-3.5" />
                      <span>查看参赛选手名单</span>
                      <ChevronRight className="ml-0.5 h-3.5 w-3.5" />
                    </div>
                  </button>
                  ))
                )}
              </div>
            </div>
          )}
        </div>

        {/* Right 4 cols: Active Tour Season Standings */}
        <div className="min-w-0 lg:col-span-4">
          <div className="sticky top-28 rounded-2xl border border-[#14533C]/15 bg-white p-4 shadow-sm sm:p-5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="flex items-center gap-2 text-base font-bold text-[#0E3B2B]">
                <Award className="h-4 w-4 text-[#C59B42]" />
                {activeTour.standingsTitle}
              </h3>
            </div>
            <p className="mt-1 text-[11px] text-[#64786D]">
              {activeTour.seasonLabel} · 点击球员查看照片与介绍
            </p>

            <div className="mt-4 space-y-2.5">
              {activeTour.standings.map((row) => (
                <button
                  key={`${activeTour.id}-${row.rank}`}
                  type="button"
                  onClick={() =>
                    void handleOpenPlayerProfile({
                      name: row.player,
                      country: row.country,
                      tourLabel: activeTour.nameEn,
                      rankBadge: `${activeTour.nameZh} 赛季榜 #${row.rank}`,
                      extraNote: row.note,
                    })
                  }
                  className={`cursor-pointer flex w-full items-center justify-between gap-2 rounded-xl border p-3 text-left transition hover:border-[#C59B42] hover:bg-[#FAF7EE] ${
                    row.rank === 1
                      ? 'border-[#C59B42] bg-[#FAF7EE]'
                      : 'border-[#14533C]/10 bg-[#FCFBF8]'
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span
                      className={`font-mono-num flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                        row.rank === 1
                          ? 'bg-[#C59B42] text-[#0E3B2B]'
                          : 'bg-[#0E3B2B] text-[#E5C16C]'
                      }`}
                    >
                      {row.rank}
                    </span>
                    <div className="min-w-0">
                      <div className="truncate text-xs font-bold text-[#14251D]">
                        {COUNTRY_FLAG[row.country] || '⛳'} {row.player}
                      </div>
                      {row.note && (
                        <div className="mt-0.5 truncate text-[10px] text-[#5B6E64]">{row.note}</div>
                      )}
                    </div>
                  </div>
                  <div className="font-mono-num shrink-0 text-right text-[11px] font-bold text-[#0E3B2B]">
                    {row.points}
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
        </>
      )}

      {/* Dedicated Men's OWGR Top 30 Tab */}
      {activeSubTab === 'MEN_WORLD' && (
        <div className="min-w-0 rounded-2xl border border-[#14533C]/15 bg-white p-4 shadow-sm sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#14533C]/10 pb-3">
            <div>
              <h3 className="flex items-center gap-2 text-lg font-bold text-[#0E3B2B]">
                <Crown className="h-5 w-5 text-[#C59B42]" />
                男子世界排名 Top 30（OWGR）
              </h3>
              <p className="mt-0.5 text-[11px] text-[#64786D]">
                Official World Golf Ranking · {data.menRankingAsOf} · 点击球员查看照片与介绍
              </p>
            </div>
            <span className="rounded-full bg-[#0E3B2B] px-2.5 py-1 text-[10px] font-bold text-[#E5C16C]">
              MEN&apos;S OWGR
            </span>
          </div>

          <div className="mt-3 grid grid-cols-1 gap-x-6 divide-y divide-[#14533C]/8 lg:grid-cols-2 lg:divide-y-0">
            {data.menWorldRanking.map((item) => {
              const isTop3 = item.rank <= 3;
              return (
                <button
                  key={`men-${item.rank}`}
                  type="button"
                  onClick={() =>
                    void handleOpenPlayerProfile({
                      name: item.player,
                      nameZh: item.playerZh,
                      country: item.country,
                      tourLabel: 'PGA Tour',
                      rankBadge: `男子世界排名 OWGR #${item.rank}`,
                    })
                  }
                  className={`cursor-pointer flex w-full items-center justify-between gap-2 px-2 py-2.5 text-left text-xs transition hover:rounded-xl hover:bg-[#FAF7EE] lg:border-b lg:border-[#14533C]/8 ${
                    item.rank === 1 ? 'rounded-xl bg-[#FAF7EE]' : ''
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2.5">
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
                    <div className="min-w-0 truncate">
                      <span className="font-bold text-[#14251D]">
                        {COUNTRY_FLAG[item.country] || '⛳'} {item.player}
                      </span>
                      {item.playerZh && (
                        <span className="ml-1.5 text-[11px] text-[#5B6E64]">{item.playerZh}</span>
                      )}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <span className="font-mono-num rounded bg-[#F5F7F5] px-2 py-0.5 text-[11px] font-semibold text-[#475E52]">
                      {item.country}
                    </span>
                    <ChevronRight className="h-3.5 w-3.5 text-[#9BB0A5]" />
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Dedicated Women's Rolex World Rankings Top 15 Tab */}
      {activeSubTab === 'WOMEN_WORLD' && (
        <div className="min-w-0 rounded-2xl border border-[#14533C]/15 bg-white p-4 shadow-sm sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#14533C]/10 pb-3">
            <div>
              <h3 className="flex items-center gap-2 text-lg font-bold text-[#0E3B2B]">
                <Sparkles className="h-5 w-5 text-[#C59B42]" />
                女子世界排名 Top 15（Rolex Rankings）
              </h3>
              <p className="mt-0.5 text-[11px] text-[#64786D]">
                Rolex Women&apos;s World Golf Rankings · {data.womenRankingAsOf} · 点击球员查看照片与介绍
              </p>
            </div>
            <span className="rounded-full bg-[#C59B42] px-2.5 py-1 text-[10px] font-bold text-[#0E3B2B]">
              WOMEN&apos;S ROLEX
            </span>
          </div>

          <div className="mt-3 grid grid-cols-1 gap-x-6 divide-y divide-[#14533C]/8 lg:grid-cols-2 lg:divide-y-0">
            {data.womenWorldRanking.map((item) => {
              const isTop3 = item.rank <= 3;
              const isChina = item.country === 'CHN';
              return (
                <button
                  key={`women-${item.rank}`}
                  type="button"
                  onClick={() =>
                    void handleOpenPlayerProfile({
                      name: item.player,
                      nameZh: item.playerZh,
                      country: item.country,
                      tourLabel: 'LPGA Tour',
                      rankBadge: `女子世界排名 Rolex #${item.rank}`,
                    })
                  }
                  className={`cursor-pointer flex w-full items-center justify-between gap-2 px-2 py-2.5 text-left text-xs transition hover:rounded-xl hover:bg-[#FAF7EE] lg:border-b lg:border-[#14533C]/8 ${
                    item.rank === 1
                      ? 'rounded-xl bg-[#FAF7EE]'
                      : isChina
                        ? 'rounded-xl bg-rose-50/70'
                        : ''
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2.5">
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
                    <div className="min-w-0 truncate">
                      <span className="font-bold text-[#14251D]">
                        {COUNTRY_FLAG[item.country] || '⛳'} {item.player}
                      </span>
                      {item.playerZh && (
                        <span className="ml-1.5 text-[11px] text-[#5B6E64]">{item.playerZh}</span>
                      )}
                      {isChina && (
                        <span className="ml-1.5 rounded bg-rose-600 px-1.5 py-0.5 text-[9px] font-bold text-white">
                          中国一姐
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    {item.points && (
                      <span className="font-mono-num text-[11px] font-bold text-[#0E3B2B]">
                        {item.points} 分
                      </span>
                    )}
                    <span className="font-mono-num rounded bg-[#F5F7F5] px-2 py-0.5 text-[11px] font-semibold text-[#475E52]">
                      {item.country}
                    </span>
                    <ChevronRight className="h-3.5 w-3.5 text-[#9BB0A5]" />
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Clickable Event Detail Modal (Portaled to document.body so iPhone edges align 100% cleanly!) */}
      {selectedEventModal &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed top-0 left-0 z-50 box-border flex h-[100dvh] w-full items-center justify-center overscroll-contain bg-black/60 p-3 sm:p-4 sm:backdrop-blur-[2px]"
            onClick={() => setSelectedEventModal(null)}
          >
            <div
              className="flex max-h-[85dvh] w-full max-w-3xl min-w-0 flex-col overflow-hidden rounded-2xl border border-[#C59B42]/55 bg-white shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Modal Top Dark-Green Header with top-right "关闭" button (no X icon) */}
              <div className="bg-gradient-to-r from-[#0E3B2B] via-[#14533C] to-[#0B2D21] px-4 py-3.5 text-white sm:px-5 sm:py-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded-full bg-[#C59B42] px-2.5 py-0.5 text-[10px] font-extrabold text-[#0E3B2B]">
                        {selectedEventModal.tourNameZh} ·{' '}
                        {selectedEventModal.event.status === 'PAST' ? '完整完赛排名' : '参赛选手名单'}
                      </span>
                      {eventDetailResult?.board && (
                        <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-[10px] font-bold text-[#FDE68A]">
                          共 {eventDetailResult.board.totalPlayers} 位选手
                        </span>
                      )}
                    </div>
                    <h3 className="mt-2 text-base font-extrabold text-white sm:text-lg">
                      {selectedEventModal.event.nameZh}
                    </h3>
                    <div className="mt-0.5 text-xs text-[#CBE0D4]">
                      {selectedEventModal.event.nameEn} · {selectedEventModal.event.dates}
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-[#BFD8CA]">
                      <span>📍 {selectedEventModal.event.venue}</span>
                      {selectedEventModal.event.purse && (
                        <span className="font-mono-num font-bold text-[#E5C16C]">
                          💰 {selectedEventModal.event.purse}
                        </span>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedEventModal(null)}
                    className="cursor-pointer shrink-0 rounded-lg bg-[#C59B42] px-3.5 py-1.5 text-xs font-extrabold text-[#0E3B2B] shadow-xs transition hover:bg-[#D8B25C]"
                  >
                    关闭
                  </button>
                </div>
              </div>

              {/* Search Filter Bar (16px font on mobile to prevent iOS Safari auto-zoom!) */}
              {!eventDetailLoading && eventDetailResult?.board && eventDetailResult.board.leaders.length > 0 && (
                <div className="border-b border-[#14533C]/10 bg-[#FAF8F2] px-3.5 py-2.5 sm:px-4">
                  <div className="relative">
                    <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#64786D]" />
                    <input
                      type="text"
                      value={modalSearch}
                      onChange={(e) => setModalSearch(e.target.value)}
                      placeholder="搜索球员姓名或国家代码（如 Scheffler、CHN、KOR）..."
                      className="w-full rounded-xl border border-[#14533C]/20 bg-white py-1.5 pr-3 pl-8 text-base text-[#14251D] focus:border-[#C59B42] focus:outline-none sm:text-xs"
                    />
                  </div>
                </div>
              )}

              {/* Modal Scrollable Body */}
              <div className="min-w-0 flex-1 overflow-y-auto overflow-x-hidden overscroll-contain">
                {eventDetailLoading ? (
                  <div className="flex flex-col items-center justify-center gap-2.5 py-14 text-xs text-[#5B6E64]">
                    <Loader2 className="h-6 w-6 animate-spin text-[#14533C]" />
                    <span>
                      正在直连巡回赛官方接口拉取
                      {selectedEventModal.event.status === 'PAST' ? '完整排名...' : '参赛选手名单...'}
                    </span>
                  </div>
                ) : eventDetailResult?.board && eventDetailResult.board.leaders.length > 0 ? (
                  selectedEventModal.event.status === 'UPCOMING' &&
                  eventDetailResult.board.state === 'UPCOMING' ? (
                    /* Upcoming Tournament Confirmed Player Roster Grid */
                    <div className="p-3.5 sm:p-4">
                      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#5B6E64]">
                        <span>
                          官方已确认参赛阵容（共 {filteredModalLeaders.length} 位选手）
                        </span>
                        <span className="font-semibold text-[#14533C]">
                          {eventDetailResult.board.statusLabel}
                        </span>
                      </div>
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        {filteredModalLeaders.map((row, idx) => (
                          <button
                            key={`field-${row.player}-${idx}`}
                            type="button"
                            onClick={() =>
                              void handleOpenPlayerProfile({
                                name: row.player,
                                country: row.country,
                                tourLabel: selectedEventModal.tourNameZh,
                                rankBadge: `${selectedEventModal.event.nameZh} · 参赛选手`,
                              })
                            }
                            className="cursor-pointer flex min-w-0 items-center justify-between gap-2 rounded-xl border border-[#14533C]/12 bg-[#FCFBF8] px-3 py-2 text-left text-xs transition hover:border-[#C59B42] hover:bg-[#FAF7EE]"
                          >
                            <div className="flex min-w-0 items-center gap-2">
                              <span className="font-mono-num w-6 shrink-0 text-[10px] font-bold text-[#7A5913]">
                                #{idx + 1}
                              </span>
                              <span className="shrink-0 text-base leading-none">
                                {COUNTRY_FLAG[row.country] || '⛳'}
                              </span>
                              <span className="truncate font-bold text-[#14251D]">{row.player}</span>
                            </div>
                            {row.country && (
                              <span className="font-mono-num shrink-0 rounded bg-[#F3F1E8] px-1.5 py-0.5 text-[10px] font-semibold text-[#5B6E64]">
                                {row.country}
                              </span>
                            )}
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : (
                    /* Completed / Active Tournament Full Mobile-Fit Leaderboard Table */
                    <table className="w-full table-fixed border-collapse text-left text-xs sm:table-auto">
                      <thead className="sticky top-0 z-10">
                        <tr className="border-b border-[#14533C]/15 bg-[#FAF8F2] text-[10.5px] font-bold text-[#4A5E53]">
                          <th className="w-10 px-2 py-2.5 sm:w-14 sm:px-4">Pos</th>
                          <th className="px-1.5 py-2.5 sm:px-3">Player</th>
                          <th className="hidden px-2 py-2.5 text-center sm:table-cell">R1</th>
                          <th className="hidden px-2 py-2.5 text-center sm:table-cell">R2</th>
                          {eventDetailResult.board.activeRound >= 3 && (
                            <th className="hidden px-2 py-2.5 text-center sm:table-cell">R3</th>
                          )}
                          {eventDetailResult.board.activeRound >= 4 && (
                            <th className="hidden px-2 py-2.5 text-center sm:table-cell">R4</th>
                          )}
                          <th className="w-10 px-1 py-2.5 text-center sm:w-auto sm:px-3">
                            {eventDetailResult.board.roundColLabel}
                          </th>
                          <th className="w-10 px-1 py-2.5 text-center sm:w-auto sm:px-3">Thru</th>
                          <th className="w-12 px-2 py-2.5 text-right sm:w-auto sm:px-4">Total</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredModalLeaders.map((row, idx) => (
                          <tr
                            key={`modal-${row.player}-${idx}`}
                            onClick={() =>
                              void handleOpenPlayerProfile({
                                name: row.player,
                                country: row.country,
                                tourLabel: selectedEventModal.tourNameZh,
                                rankBadge: `${selectedEventModal.event.nameZh} · ${row.pos} (${row.total})`,
                              })
                            }
                            className={`cursor-pointer border-b border-[#14533C]/8 ${
                              idx === 0 ? 'bg-[#FAF7EE]/80' : 'hover:bg-[#FAF7EE]/60'
                            }`}
                          >
                            <td className="font-mono-num px-2 py-2 text-[11px] font-extrabold text-[#0E3B2B] sm:px-4 sm:text-xs">
                              {row.pos}
                            </td>
                            <td className="min-w-0 px-1.5 py-2 sm:px-3">
                              <div className="flex min-w-0 items-center gap-1.5">
                                <span className="shrink-0 text-sm leading-none sm:text-base">
                                  {COUNTRY_FLAG[row.country] || '⛳'}
                                </span>
                                <span className="truncate font-bold text-[#14251D] sm:hidden">
                                  {row.shortName}
                                </span>
                                <span className="hidden truncate font-bold text-[#14251D] sm:inline">
                                  {row.player}
                                </span>
                              </div>
                            </td>
                            <td className="font-mono-num hidden px-2 py-2 text-center text-[#5B6E64] sm:table-cell">
                              {row.rounds[0] ?? '-'}
                            </td>
                            <td className="font-mono-num hidden px-2 py-2 text-center text-[#5B6E64] sm:table-cell">
                              {row.rounds[1] ?? '-'}
                            </td>
                            {(eventDetailResult?.board?.activeRound ?? 0) >= 3 && (
                              <td className="font-mono-num hidden px-2 py-2 text-center text-[#5B6E64] sm:table-cell">
                                {row.rounds[2] ?? '-'}
                              </td>
                            )}
                            {(eventDetailResult?.board?.activeRound ?? 0) >= 4 && (
                              <td className="font-mono-num hidden px-2 py-2 text-center text-[#5B6E64] sm:table-cell">
                                {row.rounds[3] ?? '-'}
                              </td>
                            )}
                            <td
                              className={`font-mono-num px-1 py-2 text-center text-[11px] sm:px-3 sm:text-xs ${scoreColorClass(
                                row.roundScore,
                              )}`}
                            >
                              {row.roundScore}
                            </td>
                            <td className="font-mono-num px-1 py-2 text-center text-[11px] font-semibold text-[#4A5E53] sm:px-3 sm:text-xs">
                              {row.thru}
                            </td>
                            <td
                              className={`font-mono-num px-2 py-2 text-right text-xs sm:px-4 sm:text-sm ${scoreColorClass(
                                row.total,
                              )}`}
                            >
                              {row.total}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )
                ) : (
                  <div className="p-5 text-center">
                    <div className="mx-auto max-w-md rounded-xl border border-[#C59B42]/35 bg-[#FAF8F2] p-4 sm:p-5">
                      <div className="text-sm font-bold text-[#0E3B2B]">
                        {selectedEventModal.event.status === 'UPCOMING'
                          ? '📋 参赛名单待官方正式公布'
                          : '📊 暂未匹配到完整榜单'}
                      </div>
                      <p className="mt-2 text-xs leading-relaxed text-[#54685D]">
                        {eventDetailResult?.message || '请稍后再试。'}
                      </p>
                      <p className="mt-3 rounded-lg bg-white p-3 text-left text-xs leading-relaxed text-[#354B40]">
                        {selectedEventModal.event.highlight}
                      </p>
                    </div>
                  </div>
                )}
              </div>

              {/* Modal Footer (clean data source note only; close button is at top-right) */}
              <div className="border-t border-[#14533C]/12 bg-[#FCFBF8] px-4 py-2 text-center text-[11px] text-[#64786D]">
                数据来源：ESPN 巡回赛官方实时接口 · 点击任意球员可查看照片与档案
              </div>
            </div>
          </div>,
          document.body,
        )}

      {/* Player Photo & Bio Modal */}
      <PlayerProfileModal
        isOpen={playerModalOpen}
        loading={playerModalLoading}
        profile={activePlayerProfile}
        countryFlag={activePlayerFlag}
        onClose={() => setPlayerModalOpen(false)}
      />
    </section>
  );
}
