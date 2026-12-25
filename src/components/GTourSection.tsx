import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Trophy,
  CalendarClock,
  History,
  Award,
  MapPin,
  ExternalLink,
  ChevronDown,
  ChevronUp,
  MonitorPlay,
  Globe,
  Tv,
  Users,
  Sparkles,
  RefreshCw,
  Search,
} from 'lucide-react';
import type { AuthUser, RankingsData, TourId } from '../types';
import { scheduleExpired } from '../utils/tourSchedule';
import { trackPageView } from '../services/golfBackend';
import { scrollToElementBelowHeader } from '../utils/scrollToElement';

type GTourSubTab = TourId | 'CHINA_OPEN';

interface ChinaOpenLeaderRow {
  playerCode: string;
  pos: string;
  rankNum: number;
  nameKr: string;
  nameEn: string;
  nameCn: string;
  country: string;
  total: string;
  thru: string;
  rounds: string[];
  startHole: number;
  isCut: boolean;
  isStar: boolean;
}

interface ChinaOpenPairingPlayer {
  nameKr: string;
  nameEn: string;
  nameCn?: string;
  country: string;
  isStar: string;
}

interface ChinaOpenPairingGroup {
  groupNo: number;
  roomNumber: string;
  startTime: string;
  startHole: number;
  hasStar: boolean;
  players: ChinaOpenPairingPlayer[];
}

interface ChinaOpenLivePayload {
  updatedAt: string;
  sourceUpdatedAt: string;
  gameName: string;
  status: string;
  currentRound: number;
  activeScoreRound: number;
  scoreRounds: number[];
  groupRounds: number[];
  roundDates: string[];
  cutScore: number;
  totalPlayers: number;
  leaderboard: ChinaOpenLeaderRow[];
  pairingsByRound: Record<string, ChinaOpenPairingGroup[]>;
}

const ISO2_FLAG: Record<string, string> = {
  KR: '🇰🇷',
  CN: '🇨🇳',
  JP: '🇯🇵',
  TH: '🇹🇭',
  US: '🇺🇸',
  VN: '🇻🇳',
  SG: '🇸🇬',
  MY: '🇲🇾',
  ID: '🇮🇩',
  IN: '🇮🇳',
  PH: '🇵🇭',
  ZA: '🇿🇦',
  RU: '🇷🇺',
  AU: '🇦🇺',
  CA: '🇨🇦',
  TW: '🇹🇼',
  HK: '🇭🇰',
  'GB-ENG': '🏴󠁧󠁢󠁥󠁮󠁧󠁿',
  GB: '🇬🇧',
  UK: '🇬🇧',
};

function flagForCountry(code: string): string {
  const up = (code || '').toUpperCase();
  return ISO2_FLAG[up] || '⛳';
}

const CHINA_OPEN_HEADLINERS = [
  {
    name: '임성재',
    tour: 'PGA 투어',
    tag: 'PGA 통산 2승 · 한국 남자 간판',
    accent: 'border-[#C59B42]/60 bg-[#FAF7EE]',
  },
  {
    name: '황유민',
    tour: 'KLPGA 투어',
    tag: '돌격대장 · 인기상 & 장타 스타',
    accent: 'border-rose-200 bg-rose-50/50',
  },
  {
    name: '장유빈',
    tour: 'KPGA 투어',
    tag: '제네시스 대상 출신 · 장타 에이스',
    accent: 'border-sky-200 bg-sky-50/50',
  },
  {
    name: '김홍택',
    tour: 'KPGA · GTOUR',
    tag: 'GTOUR 통산 최다승 · 스크린 황제',
    accent: 'border-emerald-200 bg-emerald-50/50',
  },
  {
    name: '이동은',
    tour: 'KLPGA 투어',
    tag: '장타 신예 · 차세대 파워 히터',
    accent: 'border-indigo-200 bg-indigo-50/50',
  },
  {
    name: '최나연',
    tour: 'LPGA 레전드',
    tag: 'LPGA 통산 9승 · US여자오픈 챔피언',
    accent: 'border-amber-200 bg-amber-50/50',
  },
] as const;

const CHINA_OPEN_CN_STARS = [
  {
    nameCn: '刘钰',
    nameKr: '리우 유',
    nameEn: 'LIU Yu',
    tour: 'LPGA 투어',
    tag: '중국 여자 간판 · LPGA 주력 스타 (1R 12:15 최나연·정찬민 동조)',
    matchKey: 'liu yu',
  },
  {
    nameCn: '隋响',
    nameKr: '슈이 샹',
    nameEn: 'Sui Xiang',
    tour: 'CLPGA 투어',
    tag: '중국 여자 인기 스타 · CLPGA 우승자 (1R 12:15 장유빈 동조)',
    matchKey: 'sui xiang',
  },
  {
    nameCn: '纪钰爱',
    nameKr: '지위아이',
    nameEn: 'Ji Yuai',
    tour: 'CLPGA 상금왕',
    tag: 'CLPGA 투어 상금왕 · 멀티 우승 (1R 11:45 최운정 동조)',
    matchKey: 'ji yuai',
  },
  {
    nameCn: '任怡嘉',
    nameKr: '임이가',
    nameEn: 'REN Yijia',
    tour: 'CLPGA 신성',
    tag: 'CLPGA 최연소 우승 기록 천재 소녀 (1R 11:45 17조)',
    matchKey: 'ren yijia',
  },
  {
    nameCn: '金子豪',
    nameKr: '진즈하오',
    nameEn: 'Jin Zihao',
    tour: '차이나투어 상금왕',
    tag: '중국 남자 프로 투어 상금왕 · 에이스 (1R 12:00 배용준 동조)',
    matchKey: 'jin zihao',
  },
  {
    nameCn: '赵梓旭',
    nameKr: '자오쯔쉬',
    nameEn: 'ZHAO Zixu',
    tour: '중국 신예',
    tag: '화제의 20조 출전 (1R 12:30 임성재·황유민·요코미네 사쿠라 동조)',
    matchKey: 'zhao zixu',
  },
  {
    nameCn: '王梓萱',
    nameKr: '왕재훤',
    nameEn: 'WANG Zixuan',
    tour: 'CLPGA 신예',
    tag: '중국 여자 차세대 주자 (1R 12:30 김홍택·이미향 동조)',
    matchKey: 'wang zixuan',
  },
] as const;

const CHINA_OPEN_ROUNDS = [
  { round: '1R', date: '2026.12.17 (목)', desc: '1라운드 18홀 스트로크 (전원 출전)', kst: '12:00 ~ 18:00 KST', myt: '11:00 ~ 17:00 MYT' },
  { round: '2R', date: '2026.12.18 (금)', desc: '2라운드 종료 후 컷오프 적용', kst: '12:00 ~ 18:00 KST', myt: '11:00 ~ 17:00 MYT' },
  { round: '3R', date: '2026.12.19 (토)', desc: '무빙데이 3라운드 (본선 진출자)', kst: '12:00 ~ 18:00 KST', myt: '11:00 ~ 17:00 MYT' },
  { round: 'FR', date: '2026.12.20 (일)', desc: '최종 결선 4라운드 · 우승상금 약 10억 원', kst: '12:00 ~ 18:00 KST', myt: '11:00 ~ 17:00 MYT' },
] as const;

function getChinaOpenStatus(): { badge: string; isLive: boolean; isFeaturedWeek: boolean } {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const today = `${y}-${m}-${d}`;
  if (today < '2026-12-17') {
    const diff = Math.max(
      1,
      Math.round((Date.UTC(2026, 11, 17) - Date.UTC(y, now.getMonth(), now.getDate())) / 86_400_000),
    );
    return { badge: `D-${diff}`, isLive: false, isFeaturedWeek: today >= '2026-12-10' };
  }
  if (today <= '2026-12-20') {
    return { badge: 'LIVE 진행중', isLive: true, isFeaturedWeek: true };
  }
  return { badge: '대회 종료 · FINAL', isLive: false, isFeaturedWeek: false };
}

interface GTourSectionProps {
  data: RankingsData;
  currentUser?: AuthUser | null;
}

function scoreColorClass(score: string): string {
  if (score.startsWith('-')) return 'text-emerald-700 font-extrabold';
  if (score === 'E') return 'text-[#0E3B2B] font-bold';
  if (score.startsWith('+')) return 'text-rose-700 font-semibold';
  return 'text-[#5B6E64]';
}

export function GTourSection({ data, currentUser = null }: GTourSectionProps) {
  const koreanTours = data.tours.filter((t) => t.id === 'GTOUR' || t.id === 'WGTOUR');
  const chinaOpenStatus = getChinaOpenStatus();
  const [selectedTourId, setSelectedTourId] = useState<GTourSubTab>(() =>
    chinaOpenStatus.isFeaturedWeek ? 'CHINA_OPEN' : 'GTOUR',
  );
  const [eventView, setEventView] = useState<'ALL' | 'PAST' | 'UPCOMING'>('ALL');
  const [selectedBoardIdx, setSelectedBoardIdx] = useState(0);
  const [showAllLeaders, setShowAllLeaders] = useState(false);

  // Live / Daily GOLFZON China Open data (loaded from public/data/golfzon-china-open.json)
  const [chinaOpenData, setChinaOpenData] = useState<ChinaOpenLivePayload | null>(null);
  const [chinaOpenLoading, setChinaOpenLoading] = useState(false);
  const [chinaLbFilter, setChinaLbFilter] = useState<'ALL' | 'KR' | 'CN' | 'STARS'>('ALL');
  const [chinaLbSearch, setChinaLbSearch] = useState('');
  const [chinaShowAllRows, setChinaShowAllRows] = useState(false);
  const [chinaPairingRound, setChinaPairingRound] = useState<string>('1');
  const [chinaPairingStarsOnly, setChinaPairingStarsOnly] = useState(true);
  const [cnPlayerSearch, setCnPlayerSearch] = useState('');
  const [cnShowAllPlayers, setCnShowAllPlayers] = useState(false);

  const isChinaOpenTab = selectedTourId === 'CHINA_OPEN';
  const activeTour = koreanTours.find((t) => t.id === selectedTourId) || koreanTours[0];

  const loadChinaOpenData = useCallback(async () => {
    setChinaOpenLoading(true);
    try {
      const url = `${import.meta.env.BASE_URL}data/golfzon-china-open.json?t=${Date.now()}`;
      const resp = await fetch(url, { cache: 'no-store' });
      if (!resp.ok) return;
      const json = (await resp.json()) as ChinaOpenLivePayload;
      setChinaOpenData(json);
    } catch {
      // keep previous snapshot on transient failure
    } finally {
      setChinaOpenLoading(false);
    }
  }, []);

  useEffect(() => {
    void trackPageView(
      selectedTourId === 'CHINA_OPEN' ? 'sub:china-open' : 'sub:gtour-main',
      currentUser,
    );
  }, [selectedTourId, currentUser]);

  useEffect(() => {
    if (!isChinaOpenTab) return;
    void loadChinaOpenData();
    const timer = window.setInterval(() => {
      void loadChinaOpenData();
    }, 60_000);
    return () => window.clearInterval(timer);
  }, [isChinaOpenTab, loadChinaOpenData]);

  const filteredChinaLeaderboard = useMemo(() => {
    const rows = chinaOpenData?.leaderboard ?? [];
    const q = chinaLbSearch.trim().toLowerCase();
    return rows.filter((r) => {
      if (chinaLbFilter === 'KR' && r.country !== 'KR') return false;
      if (chinaLbFilter === 'CN' && r.country !== 'CN') return false;
      if (chinaLbFilter === 'STARS' && !r.isStar) return false;
      if (!q) return true;
      return `${r.nameKr} ${r.nameEn} ${r.nameCn} ${r.country}`.toLowerCase().includes(q);
    });
  }, [chinaOpenData?.leaderboard, chinaLbFilter, chinaLbSearch]);

  const cnLeaderboardRows = useMemo(() => {
    const rows = (chinaOpenData?.leaderboard ?? []).filter((r) => r.country === 'CN');
    const q = cnPlayerSearch.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((r) => `${r.nameCn} ${r.nameKr} ${r.nameEn}`.toLowerCase().includes(q));
  }, [chinaOpenData?.leaderboard, cnPlayerSearch]);

  const cnR1Players = useMemo(() => {
    const groups = chinaOpenData?.pairingsByRound?.['1'] ?? [];
    const list: Array<{
      nameCn: string;
      nameKr: string;
      nameEn: string;
      groupNo: number;
      startTime: string;
      roomNumber: string;
    }> = [];
    for (const g of groups) {
      for (const p of g.players) {
        if (p.country === 'CN') {
          list.push({
            nameCn: p.nameCn || p.nameKr,
            nameKr: p.nameKr,
            nameEn: p.nameEn,
            groupNo: g.groupNo,
            startTime: g.startTime,
            roomNumber: g.roomNumber,
          });
        }
      }
    }
    const q = cnPlayerSearch.trim().toLowerCase();
    if (!q) return list;
    return list.filter((p) => `${p.nameCn} ${p.nameKr} ${p.nameEn}`.toLowerCase().includes(q));
  }, [chinaOpenData?.pairingsByRound, cnPlayerSearch]);

  const handleJump = (sectionId: string) => {
    scrollToElementBelowHeader(sectionId, 14);
  };

  const visibleChinaRows = chinaShowAllRows
    ? filteredChinaLeaderboard
    : filteredChinaLeaderboard.slice(0, 20);

  const visibleChinaPairings = useMemo(() => {
    const list = chinaOpenData?.pairingsByRound?.[chinaPairingRound] ?? [];
    return chinaPairingStarsOnly ? list.filter((g) => g.hasStar) : list;
  }, [chinaOpenData?.pairingsByRound, chinaPairingRound, chinaPairingStarsOnly]);

  if (!activeTour) {
    return null;
  }

  const chinaOpenPosterUrl = `${import.meta.env.BASE_URL}gtour/golfzon-china-open-2026.jpg`;

  const upcoming = activeTour.upcomingEvents.filter((event) => !scheduleExpired(event.dates));
  const activeBoards = (activeTour.liveTournaments ?? []).filter(
    (board) => board.state === 'FINAL' || !scheduleExpired(board.dates),
  );
  const activeBoard = activeBoards[selectedBoardIdx] ?? activeBoards[0] ?? null;
  const visibleLeaders = activeBoard
    ? showAllLeaders
      ? activeBoard.leaders
      : activeBoard.leaders.slice(0, 10)
    : [];

  return (
    <section className="space-y-6">
      {/* Header Hero (Native Korean) */}
      <div className="rounded-2xl border border-[#14533C]/15 bg-white p-3.5 shadow-sm sm:p-5">
        {/* GTOUR / WGTOUR / GOLFZON CHINA OPEN Switcher + Filter */}
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap gap-2">
            {koreanTours.map((tour) => {
              const active = !isChinaOpenTab && tour.id === activeTour.id;
              return (
                <button
                  key={tour.id}
                  aria-pressed={active}
                  type="button"
                  onClick={() => {
                    setSelectedTourId(tour.id);
                    setSelectedBoardIdx(0);
                    setShowAllLeaders(false);
                  }}
                  className={`cursor-pointer rounded-xl px-4 py-2 text-xs font-bold transition ${
                    active
                      ? 'bg-[#0E3B2B] text-[#E5C16C] shadow-sm'
                      : 'border border-[#14533C]/15 bg-[#FAF8F2] text-[#354B40] hover:border-[#C59B42]'
                  }`}
                >
                  {tour.id}{' '}
                  <span
                    className={`ml-1.5 hidden text-[10px] sm:inline font-medium ${
                      active ? 'text-[#BFD8CA]' : 'text-[#6A7D72]'
                    }`}
                  >
                    {tour.nameEn}
                  </span>
                </button>
              );
            })}
            <button
              type="button"
              aria-pressed={isChinaOpenTab}
              onClick={() => setSelectedTourId('CHINA_OPEN')}
              className={`cursor-pointer inline-flex items-center flex-wrap gap-1.5 rounded-xl px-2.5 py-2 text-xs font-bold transition ${
                isChinaOpenTab
                  ? 'bg-gradient-to-r from-[#0B2A5B] to-[#14438A] text-white shadow-sm ring-1 ring-[#F5C542]/70'
                  : 'border border-blue-200 bg-blue-50/70 text-[#0B2A5B] hover:border-[#F5C542]'
              }`}
            >
              <Globe className="h-3.5 w-3.5 text-[#F5C542]" />
              <span>CHINA OPEN · 年度赛</span>
              <span
                className={`rounded-full px-1.5 py-0.5 text-[10px] font-extrabold ${
                  chinaOpenStatus.isLive
                    ? 'bg-rose-500 text-white'
                    : isChinaOpenTab
                      ? 'bg-[#F5C542] text-[#0B2A5B]'
                      : 'bg-[#0B2A5B] text-[#F5C542]'
                }`}
              >
                {chinaOpenStatus.badge}
              </span>
            </button>
          </div>

          {!isChinaOpenTab && (
            <div className="inline-flex self-start rounded-xl border border-[#14533C]/15 bg-[#FAF8F2] p-1 text-xs sm:self-auto">
              {(
                [
                  { id: 'ALL', label: '전체 일정' },
                  { id: 'PAST', label: '최근 결과' },
                  { id: 'UPCOMING', label: '예정 대회' },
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
        <div className="mt-4 flex flex-col gap-2 border-t border-[#14533C]/10 pt-4 md:flex-row md:items-center md:justify-between">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-[#E8F0EC] px-3 py-1 text-xs font-bold text-[#0E3B2B]">
              <MonitorPlay className="h-3.5 w-3.5 text-[#14533C]" />
              <span>🇰🇷 골프존 스크린 프로 투어 · GOLFZON TWOVISION NX+</span>
            </div>
            <h2 className="mt-2 text-base sm:text-xl font-bold text-[#0E3B2B]">
              신한투자증권 GTOUR · 롯데렌터카 WGTOUR · GOLFZON CHINA OPEN
            </h2>
            <p className="mt-1 hidden text-xs text-[#54685D] sm:block">
              대한민국 공식 스크린골프 프로투어(GTOUR / WGTOUR) 및 13개국 170명이 출전하는 글로벌 하이브리드 투어 GOLFZON CHINA OPEN
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs md:block md:shrink-0 md:rounded-xl md:border md:border-[#C59B42]/40 md:bg-[#FAF7EE] md:px-3.5 md:py-2.5 md:text-right">
            <div className="font-bold text-[#0E3B2B]">데이터 업데이트</div>
            <div className="font-mono-num mt-0.5 text-[11px] text-[#7A5913]">{data.updatedAt}</div>
            <div className="mt-0.5 hidden text-[10px] text-[#64786D] md:block">GOLFZON GTOUR 공식 기록 기반</div>
          </div>
        </div>
      </div>

      {/* Quick-Jump Bar between 1st Block (Header/Tabs) and 2nd Block */}
      <div className="rounded-2xl border border-[#C59B42]/45 bg-gradient-to-r from-[#FAF7EE] via-white to-[#F4F8F5] px-3.5 py-2.5 shadow-xs sm:px-4">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <span className="shrink-0 text-[11px] font-extrabold text-[#0E3B2B]">
            ⚡ 빠른 이동
          </span>
          <div className="flex flex-wrap gap-1.5">
            {isChinaOpenTab ? (
              <>
                <button
                  type="button"
                  onClick={() => handleJump('gtour-co-hero')}
                  className="cursor-pointer rounded-xl border border-[#14533C]/18 bg-white px-2.5 py-1.5 text-[11px] font-bold text-[#0E3B2B] shadow-2xs transition hover:border-[#C59B42] hover:bg-[#0E3B2B] hover:text-[#E5C16C] active:scale-95"
                >
                  🏆 대회 개요
                </button>
                <button
                  type="button"
                  onClick={() => handleJump('gtour-co-links')}
                  className="cursor-pointer rounded-xl border border-[#14533C]/18 bg-white px-2.5 py-1.5 text-[11px] font-bold text-[#0E3B2B] shadow-2xs transition hover:border-[#C59B42] hover:bg-[#0E3B2B] hover:text-[#E5C16C] active:scale-95"
                >
                  📺 생중계 · 공식 링크
                </button>
                <button
                  type="button"
                  onClick={() => handleJump('gtour-co-leaderboard')}
                  className="cursor-pointer rounded-xl border border-[#14533C]/18 bg-white px-2.5 py-1.5 text-[11px] font-bold text-[#0E3B2B] shadow-2xs transition hover:border-[#C59B42] hover:bg-[#0E3B2B] hover:text-[#E5C16C] active:scale-95"
                >
                  📊 실시간 리더보드
                </button>
                <button
                  type="button"
                  onClick={() => handleJump('gtour-co-schedule')}
                  className="cursor-pointer rounded-xl border border-[#14533C]/18 bg-white px-2.5 py-1.5 text-[11px] font-bold text-[#0E3B2B] shadow-2xs transition hover:border-[#C59B42] hover:bg-[#0E3B2B] hover:text-[#E5C16C] active:scale-95"
                >
                  📅 라운드별 중계 일정
                </button>
                <button
                  type="button"
                  onClick={() => handleJump('gtour-co-pairings')}
                  className="cursor-pointer rounded-xl border border-[#14533C]/18 bg-white px-2.5 py-1.5 text-[11px] font-bold text-[#0E3B2B] shadow-2xs transition hover:border-[#C59B42] hover:bg-[#0E3B2B] hover:text-[#E5C16C] active:scale-95"
                >
                  ⏰ 공식 조편성
                </button>
                <button
                  type="button"
                  onClick={() => handleJump('gtour-co-stars')}
                  className="cursor-pointer rounded-xl border border-[#14533C]/18 bg-white px-2.5 py-1.5 text-[11px] font-bold text-[#0E3B2B] shadow-2xs transition hover:border-[#C59B42] hover:bg-[#0E3B2B] hover:text-[#E5C16C] active:scale-95"
                >
                  ⭐ 한국 주요 스타
                </button>
                <button
                  type="button"
                  onClick={() => handleJump('gtour-co-china')}
                  className="cursor-pointer rounded-xl border border-rose-200 bg-rose-50/70 px-2.5 py-1.5 text-[11px] font-bold text-rose-900 shadow-2xs transition hover:border-rose-400 hover:bg-rose-700 hover:text-white active:scale-95"
                >
                  🇨🇳 중국 선수 전용
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => handleJump('gtour-sec-live')}
                  className="cursor-pointer rounded-xl border border-[#14533C]/18 bg-white px-2.5 py-1.5 text-[11px] font-bold text-[#0E3B2B] shadow-2xs transition hover:border-[#C59B42] hover:bg-[#0E3B2B] hover:text-[#E5C16C] active:scale-95"
                >
                  🏆 최신 리더보드
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (eventView === 'UPCOMING') setEventView('ALL');
                    window.setTimeout(() => handleJump('gtour-sec-past'), 30);
                  }}
                  className="cursor-pointer rounded-xl border border-[#14533C]/18 bg-white px-2.5 py-1.5 text-[11px] font-bold text-[#0E3B2B] shadow-2xs transition hover:border-[#C59B42] hover:bg-[#0E3B2B] hover:text-[#E5C16C] active:scale-95"
                >
                  📜 최근 대회 결과
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (eventView === 'PAST') setEventView('ALL');
                    window.setTimeout(() => handleJump('gtour-sec-upcoming'), 30);
                  }}
                  className="cursor-pointer rounded-xl border border-[#14533C]/18 bg-white px-2.5 py-1.5 text-[11px] font-bold text-[#0E3B2B] shadow-2xs transition hover:border-[#C59B42] hover:bg-[#0E3B2B] hover:text-[#E5C16C] active:scale-95"
                >
                  📅 예정 대회 일정
                </button>
                <button
                  type="button"
                  onClick={() => handleJump('gtour-sec-standings')}
                  className="cursor-pointer rounded-xl border border-[#14533C]/18 bg-white px-2.5 py-1.5 text-[11px] font-bold text-[#0E3B2B] shadow-2xs transition hover:border-[#C59B42] hover:bg-[#0E3B2B] hover:text-[#E5C16C] active:scale-95"
                >
                  📊 시즌 포인트 순위
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Dedicated GOLFZON CHINA OPEN 2026 Global Hybrid Tournament Showcase */}
      {isChinaOpenTab ? (
        <div className="space-y-6">
          {/* Official Poster + Core Info Hero Card */}
          <div
            id="gtour-co-hero"
            className="scroll-mt-36 overflow-hidden rounded-2xl border border-blue-900/20 bg-white shadow-md"
          >
            <div className="bg-gradient-to-br from-[#0A224E] via-[#0F3573] to-[#0A1E44] p-4 text-white sm:p-6">
              <div className="grid items-center gap-6 lg:grid-cols-12">
                {/* Official Event Poster */}
                <div className="mx-auto w-full max-w-[300px] lg:col-span-4 lg:max-w-none">
                  <div className="overflow-hidden rounded-2xl border-2 border-[#F5C542]/60 bg-[#0A224E] shadow-xl">
                    <img
                      src={chinaOpenPosterUrl}
                      alt="2026 GOLFZON CHINA OPEN 공식 포스터"
                      className="block h-auto w-full object-cover"
                    />
                  </div>
                </div>

                {/* Official Tournament Details (Native Korean) */}
                <div className="min-w-0 space-y-4 lg:col-span-8">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#F5C542] px-3 py-1 text-[11px] font-extrabold text-[#0A224E]">
                      <Sparkles className="h-3.5 w-3.5" />
                      GLOBAL HYBRID GOLF TOUR
                    </span>
                    <span
                      className={`rounded-full px-3 py-1 text-[11px] font-extrabold ${
                        chinaOpenStatus.isLive
                          ? 'bg-rose-500 text-white'
                          : 'bg-white/15 text-[#F5D687]'
                      }`}
                    >
                      {chinaOpenStatus.badge} · 2026.12.17(목) ~ 12.20(일)
                    </span>
                  </div>

                  <div>
                    <h3 className="text-2xl font-black tracking-tight text-white sm:text-3xl">
                      2026 GOLFZON CHINA OPEN
                    </h3>
                    <p className="mt-1.5 text-sm font-semibold text-blue-100">
                      13개국 170명의 최정상급 프로·아마추어 선수가 격돌하는 초대형 도심형 하이브리드 골프 대회
                    </p>
                  </div>

                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    <div className="rounded-xl border border-white/15 bg-white/10 p-3">
                      <div className="text-[11px] font-bold text-[#F5D687]">💰 총상금 / 우승상금</div>
                      <div className="mt-1 text-sm font-extrabold text-white">
                        총상금 약 40억 원 (2,000만 위안)
                      </div>
                      <div className="mt-0.5 text-[11px] text-blue-100/90">
                        우승상금 약 10억 원 (500만 위안)
                      </div>
                    </div>

                    <div className="rounded-xl border border-white/15 bg-white/10 p-3">
                      <div className="text-[11px] font-bold text-[#F5D687]">📍 개최 장소</div>
                      <div className="mt-1 text-sm font-extrabold text-white">
                        골프존 시티골프 3호점 청두점
                      </div>
                      <div className="mt-0.5 text-[11px] text-blue-100/90">
                        중국 쓰촨성 청두 · 도심형 실내 18홀 하이브리드
                      </div>
                    </div>

                    <div className="rounded-xl border border-white/15 bg-white/10 p-3">
                      <div className="text-[11px] font-bold text-[#F5D687]">⛳ 경기 방식 (하이브리드)</div>
                      <div className="mt-1 text-xs font-bold leading-relaxed text-white">
                        4라운드 72홀 스트로크 · 2R 후 컷오프
                      </div>
                      <div className="mt-0.5 text-[11px] text-blue-100/90">
                        티샷·롱게임은 스크린(투비전NX+), 어프로치·퍼팅은 실제 그린
                      </div>
                    </div>

                    <div className="rounded-xl border border-white/15 bg-white/10 p-3">
                      <div className="flex items-center gap-1 text-[11px] font-bold text-[#F5D687]">
                        <Tv className="h-3.5 w-3.5" />
                        <span>생중계 안내 (매일 LIVE)</span>
                      </div>
                      <div className="font-mono-num mt-1 text-xs font-extrabold text-white">
                        🇰🇷 12:00 ~ 18:00 KST · 🇲🇾 11:00 ~ 17:00 MYT
                      </div>
                      <div className="mt-0.5 text-[11px] text-blue-100/90">
                        Screen GOLFZON · SBS Golf · YouTube 골프존채널 · NAVER SPORTS
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Dedicated Live Broadcast & Official Website Links Section (Directly Below 대회 개요) */}
          <div
            id="gtour-co-links"
            className="scroll-mt-36 rounded-2xl border border-[#14533C]/15 bg-white p-4 shadow-sm sm:p-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="flex items-center gap-2 text-base font-bold text-[#0E3B2B]">
                <Tv className="h-4 w-4 text-rose-600" />
                생중계 바로가기 · 대회 공식 채널
              </h3>
              <span className="font-mono-num rounded-full bg-rose-50 px-2.5 py-0.5 text-[11px] font-bold text-rose-700 ring-1 ring-rose-200/80">
                매일 12:00~18:00 KST · 11:00~17:00 MYT LIVE
              </span>
            </div>

            <div className="mt-3.5 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <a
                href="https://www.youtube.com/@golfzon"
                target="_blank"
                rel="noreferrer"
                className="group flex items-center justify-between gap-3 rounded-xl border border-rose-200 bg-gradient-to-r from-rose-600 to-rose-700 px-4 py-3.5 text-white shadow-sm transition hover:from-rose-500 hover:to-rose-600"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-sm font-extrabold">
                    <span>📺 YouTube 골프존 채널 생중계</span>
                  </div>
                  <p className="mt-0.5 truncate text-[11px] text-rose-100">
                    youtube.com/@golfzon · 공식 라이브 중계 및 하이라이트
                  </p>
                </div>
                <ExternalLink className="h-4 w-4 shrink-0 text-white/90 transition group-hover:translate-x-0.5" />
              </a>

              <a
                href="https://www.golfzon-chinaopen.com/"
                target="_blank"
                rel="noreferrer"
                className="group flex items-center justify-between gap-3 rounded-xl border border-[#C59B42]/60 bg-gradient-to-r from-[#0B2A5B] to-[#14438A] px-4 py-3.5 text-white shadow-sm transition hover:from-[#103670] hover:to-[#1B53A8]"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-sm font-extrabold text-[#F5C542]">
                    <span>🌐 대회 공식 홈페이지</span>
                  </div>
                  <p className="mt-0.5 truncate text-[11px] text-blue-100">
                    golfzon-chinaopen.com · 공식 스코어보드 · 조편성 · 규정 안내
                  </p>
                </div>
                <ExternalLink className="h-4 w-4 shrink-0 text-[#F5C542] transition group-hover:translate-x-0.5" />
              </a>
            </div>
          </div>

          {/* Live / Daily Official Leaderboard Card (Auto-updated every 20 min on Dec 17-20) */}
          <div
            id="gtour-co-leaderboard"
            className="scroll-mt-36 overflow-hidden rounded-2xl border border-[#C59B42]/45 bg-white shadow-md"
          >
            <div className="bg-gradient-to-r from-[#0E3B2B] via-[#14533C] to-[#0B2D21] px-4 py-4 text-white sm:px-5">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#F5C542] px-2.5 py-0.5 text-[11px] font-extrabold text-[#0A224E]">
                      <Trophy className="h-3 w-3" />
                      {chinaOpenData && chinaOpenData.leaderboard.length > 0
                        ? `실시간 · 일일 리더보드 (${chinaOpenData.activeScoreRound}R)`
                        : '실시간 · 일일 리더보드 (개막 대기)'}
                    </span>
                    {chinaOpenData && (
                      <span className="font-mono-num rounded-full bg-white/12 px-2.5 py-0.5 text-[10px] font-semibold text-[#E5C16C]">
                        출전 {chinaOpenData.totalPlayers}명 · 업데이트 {chinaOpenData.updatedAt}
                      </span>
                    )}
                  </div>
                  <h3 className="mt-1.5 text-base font-extrabold text-white sm:text-lg">
                    2026 GOLFZON CHINA OPEN 공식 순위표
                  </h3>
                </div>

                <button
                  type="button"
                  disabled={chinaOpenLoading}
                  onClick={() => void loadChinaOpenData()}
                  className="cursor-pointer inline-flex shrink-0 items-center gap-1.5 self-start rounded-xl bg-[#F5C542] px-3.5 py-2 text-xs font-extrabold text-[#0A224E] shadow-sm transition hover:bg-[#f7d265] disabled:opacity-60 sm:self-auto"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${chinaOpenLoading ? 'animate-spin' : ''}`} />
                  {chinaOpenLoading ? '불러오는 중...' : '리더보드 새로고침'}
                </button>
              </div>
            </div>

            {chinaOpenData && chinaOpenData.leaderboard.length > 0 ? (
              <div>
                {/* Filter & Search Bar */}
                <div className="flex flex-col gap-2.5 border-b border-[#14533C]/12 bg-[#FAF8F2] px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex flex-wrap gap-1.5">
                    {(
                      [
                        { id: 'ALL', label: `전체 (${chinaOpenData.leaderboard.length})` },
                        {
                          id: 'KR',
                          label: `🇰🇷 한국 선수 (${chinaOpenData.leaderboard.filter((r) => r.country === 'KR').length})`,
                        },
                        {
                          id: 'CN',
                          label: `🇨🇳 중국 선수 (${chinaOpenData.leaderboard.filter((r) => r.country === 'CN').length})`,
                        },
                        {
                          id: 'STARS',
                          label: `⭐ 주요 스타 (${chinaOpenData.leaderboard.filter((r) => r.isStar).length})`,
                        },
                      ] as const
                    ).map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => {
                          setChinaLbFilter(f.id);
                          setChinaShowAllRows(false);
                        }}
                        className={`cursor-pointer rounded-lg px-2.5 py-1 text-xs font-bold transition ${
                          chinaLbFilter === f.id
                            ? 'bg-[#0E3B2B] text-[#E5C16C] shadow-xs'
                            : 'border border-[#14533C]/15 bg-white text-[#354B40] hover:border-[#C59B42]'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>

                  <div className="relative w-full sm:w-56">
                    <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#64786D]" />
                    <input
                      type="search"
                      value={chinaLbSearch}
                      onChange={(e) => setChinaLbSearch(e.target.value)}
                      placeholder="선수 이름 검색 (예: 임성재, 황유민)"
                      className="w-full rounded-lg border border-[#14533C]/20 bg-white py-1.5 pl-8 pr-3 text-base text-[#14251D] placeholder:text-[#8A9A91] focus:border-[#0E3B2B] focus:outline-none sm:text-xs"
                    />
                  </div>
                </div>

                {/* Mobile-friendly Zero-Horizontal-Scroll Table */}
                <table className="w-full table-fixed border-collapse text-left text-xs sm:table-auto">
                  <thead>
                    <tr className="border-b border-[#14533C]/12 bg-[#FCFBF8] text-[10.5px] font-bold text-[#4A5E53] sm:text-[11px]">
                      <th className="w-11 px-2 py-2.5 sm:w-14 sm:px-4">순위</th>
                      <th className="px-1.5 py-2.5 sm:px-3">선수</th>
                      <th className="hidden px-2 py-2.5 text-center sm:table-cell">1R</th>
                      <th className="hidden px-2 py-2.5 text-center sm:table-cell">2R</th>
                      <th className="hidden px-2 py-2.5 text-center md:table-cell">3R</th>
                      <th className="hidden px-2 py-2.5 text-center md:table-cell">4R</th>
                      <th className="w-11 px-1 py-2.5 text-center sm:w-auto sm:px-3">Thru</th>
                      <th className="w-12 px-2 py-2.5 text-right sm:w-auto sm:px-4">합계</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visibleChinaRows.map((row, idx) => (
                      <tr
                        key={`${row.playerCode}-${idx}`}
                        className={`border-b border-[#14533C]/8 transition hover:bg-[#FAF7EE] ${
                          row.isStar
                            ? 'bg-blue-50/45'
                            : idx === 0 && chinaLbFilter === 'ALL' && !chinaLbSearch
                              ? 'bg-[#FAF7EE]/75'
                              : ''
                        }`}
                      >
                        <td className="font-mono-num px-2 py-2.5 text-[11px] font-extrabold text-[#0E3B2B] sm:px-4 sm:text-xs">
                          {row.pos}
                        </td>
                        <td className="min-w-0 px-1.5 py-2.5 sm:px-3">
                          <div className="flex min-w-0 items-center gap-1.5">
                            <span className="shrink-0 text-sm leading-none">
                              {flagForCountry(row.country)}
                            </span>
                            <span className="truncate font-bold text-[#14251D]">
                              {row.nameKr}
                              {row.startHole >= 10 ? '*' : ''}
                              {row.country === 'CN' && row.nameCn && row.nameCn !== row.nameKr && (
                                <span className="ml-1 font-semibold text-[#8B1A1A]">
                                  {row.nameCn}
                                </span>
                              )}
                            </span>
                            {row.isStar && (
                              <span className="hidden shrink-0 rounded bg-[#0B2A5B] px-1.5 py-0.5 text-[9px] font-bold text-[#F5C542] sm:inline">
                                STAR
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="font-mono-num hidden px-2 py-2.5 text-center text-[#5B6E64] sm:table-cell">
                          {row.rounds[0] ?? '-'}
                        </td>
                        <td className="font-mono-num hidden px-2 py-2.5 text-center text-[#5B6E64] sm:table-cell">
                          {row.rounds[1] ?? '-'}
                        </td>
                        <td className="font-mono-num hidden px-2 py-2.5 text-center text-[#5B6E64] md:table-cell">
                          {row.rounds[2] ?? '-'}
                        </td>
                        <td className="font-mono-num hidden px-2 py-2.5 text-center text-[#5B6E64] md:table-cell">
                          {row.rounds[3] ?? '-'}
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

                {filteredChinaLeaderboard.length > 20 && (
                  <div className="border-t border-[#14533C]/10 bg-[#FCFBF8] px-4 py-2.5 text-center">
                    <button
                      type="button"
                      onClick={() => setChinaShowAllRows((v) => !v)}
                      className="cursor-pointer inline-flex items-center gap-1 text-xs font-bold text-[#0E3B2B] hover:text-[#9B7218]"
                    >
                      {chinaShowAllRows ? (
                        <>
                          <ChevronUp className="h-3.5 w-3.5" />
                          상위 20명만 보기
                        </>
                      ) : (
                        <>
                          <ChevronDown className="h-3.5 w-3.5" />
                          전체 {filteredChinaLeaderboard.length}명 보기
                        </>
                      )}
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div className="p-5 text-center">
                <div className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1 text-xs font-extrabold text-amber-800 ring-1 ring-amber-200">
                  <CalendarClock className="h-3.5 w-3.5" />
                  12월 17일(목) 1R 티오프 후 실시간 리더보드 자동 개시
                </div>
                <p className="mt-2 text-xs text-[#5B6E64]">
                  대회 기간(12.17~20) 중 매일 12:00~20:00 KST(말레이시아 11:00~19:00) 20분 간격으로 golfzon-chinaopen.com 공식 스코어를 자동 동기화합니다. 아래에서 확정된 1R·2R 공식 조편성 및 티타임을 미리 확인하세요!
                </p>
              </div>
            )}
          </div>

          {/* 4-Round Match & Broadcast Schedule (Swapped with 중국 선수 전용 섹션) */}
          <div
            id="gtour-co-schedule"
            className="scroll-mt-36 rounded-2xl border border-[#14533C]/15 bg-white p-4 shadow-sm sm:p-5"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="flex items-center gap-2 text-base font-bold text-[#0E3B2B]">
                <CalendarClock className="h-4 w-4 text-[#C59B42]" />
                라운드별 경기 및 중계 일정
              </h3>
              <span className="rounded-full bg-[#FAF2DC] px-2.5 py-0.5 text-[11px] font-bold text-[#7A5913]">
                4R 72홀
              </span>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
              {CHINA_OPEN_ROUNDS.map((r) => (
                <div
                  key={r.round}
                  className="rounded-xl border border-[#14533C]/12 bg-[#FCFBF8] p-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-mono-num rounded-md bg-[#0B2A5B] px-2 py-0.5 text-[11px] font-extrabold text-[#F5C542]">
                        {r.round}
                      </span>
                      <span className="font-mono-num text-xs font-extrabold text-[#0E3B2B]">
                        {r.date}
                      </span>
                    </div>
                    <span className="font-mono-num text-[10px] font-bold text-rose-600">
                      LIVE
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs font-semibold text-[#354B40]">{r.desc}</p>
                  <div className="font-mono-num mt-1 text-[10px] text-[#5B6E64]">
                    🇰🇷 {r.kst} · 🇲🇾 {r.myt}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Official Round 1 & Round 2 Pairings / Tee Times (LIVE from golfzon-chinaopen.com) */}
          {chinaOpenData && Object.keys(chinaOpenData.pairingsByRound || {}).length > 0 && (
            <div
              id="gtour-co-pairings"
              className="scroll-mt-36 rounded-2xl border border-[#14533C]/15 bg-white p-4 shadow-sm sm:p-5"
            >
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h3 className="flex items-center gap-2 text-base font-bold text-[#0E3B2B]">
                    <Users className="h-4 w-4 text-[#0F3573]" />
                    공식 조편성 및 티타임 (golfzon-chinaopen.com)
                  </h3>
                  <p className="mt-0.5 text-[11px] text-[#5B6E64]">
                    표기 시간은 대회 현지(중국/말레이시아 MYT 동일) 기준 티오프 시간 · 한국시간은 +1시간
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="inline-flex rounded-xl border border-[#14533C]/15 bg-[#FAF8F2] p-0.5 text-xs">
                    {Object.keys(chinaOpenData.pairingsByRound).map((rnd) => (
                      <button
                        key={rnd}
                        type="button"
                        onClick={() => setChinaPairingRound(rnd)}
                        className={`cursor-pointer rounded-lg px-3 py-1 font-bold transition ${
                          chinaPairingRound === rnd
                            ? 'bg-[#0B2A5B] text-[#F5C542] shadow-xs'
                            : 'text-[#5B6E64] hover:text-[#0E3B2B]'
                        }`}
                      >
                        {rnd}R 조편성
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => setChinaPairingStarsOnly((v) => !v)}
                    className={`cursor-pointer rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                      chinaPairingStarsOnly
                        ? 'bg-[#FAF2DC] text-[#7A5913] ring-1 ring-[#C59B42]/50'
                        : 'border border-[#14533C]/15 bg-white text-[#354B40]'
                    }`}
                  >
                    {chinaPairingStarsOnly ? '⭐ 주요 스타 조만 보기 (켜짐)' : '전체 조 보기 중'}
                  </button>
                </div>
              </div>

              <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                {visibleChinaPairings.map((grp) => (
                  <div
                    key={`${chinaPairingRound}-${grp.groupNo}`}
                    className={`rounded-xl border p-3 ${
                      grp.hasStar
                        ? 'border-[#C59B42]/55 bg-[#FAF7EE]/75'
                        : 'border-[#14533C]/12 bg-[#FCFBF8]'
                    }`}
                  >
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-mono-num font-extrabold text-[#0B2A5B]">
                        {grp.groupNo}조 · ⏰ {grp.startTime}
                      </span>
                      <span className="font-mono-num rounded bg-white px-1.5 py-0.5 text-[10px] font-bold text-[#5B6E64] ring-1 ring-slate-200">
                        Room {grp.roomNumber || grp.groupNo}
                      </span>
                    </div>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {grp.players.map((p, idx) => (
                        <span
                          key={`${grp.groupNo}-${idx}`}
                          className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-bold ${
                            p.isStar
                              ? 'bg-[#0B2A5B] text-[#F5C542] shadow-2xs'
                              : 'bg-white text-[#1E3328] ring-1 ring-[#14533C]/12'
                          }`}
                        >
                          <span>{flagForCountry(p.country)}</span>
                          <span>{p.nameKr}</span>
                          {p.country === 'CN' && p.nameCn && p.nameCn !== p.nameKr && (
                            <span className="font-semibold text-[#8B1A1A]">{p.nameCn}</span>
                          )}
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Featured Korean Headliners */}
          <div
            id="gtour-co-stars"
            className="scroll-mt-36 rounded-2xl border border-[#14533C]/15 bg-white p-4 shadow-sm sm:p-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="flex items-center gap-2 text-base font-bold text-[#0E3B2B]">
                <Users className="h-4 w-4 text-[#0F3573]" />
                주요 출전 스타 선수 (한국 대표 · 포스터 메인)
              </h3>
              <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-[11px] font-bold text-[#0F3573]">
                전 세계 13개국 170명 출전
              </span>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {CHINA_OPEN_HEADLINERS.map((p) => (
                <div
                  key={p.name}
                  className={`rounded-xl border p-3.5 transition ${p.accent}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-extrabold text-[#0E3B2B]">🇰🇷 {p.name}</span>
                    <span className="rounded-md bg-white/90 px-2 py-0.5 text-[10px] font-bold text-[#0F3573] ring-1 ring-slate-200">
                      {p.tour}
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs font-medium text-[#354B40]">{p.tag}</p>
                </div>
              ))}
            </div>

            <div className="mt-4 rounded-xl border border-[#14533C]/12 bg-[#FAF8F2] p-3.5 text-xs text-[#354B40]">
              <span className="font-bold text-[#0E3B2B]">그 외 주요 한국 출전 선수：</span>
              <span>
                정찬민, 배용준(KPGA), 이미향, 최운정(LPGA) 등 한국·중국·아시아·미주·유럽 5개 권역 예선 통과 프로 및 아마추어 최정상급 선수 총 170명 격돌
              </span>
            </div>
          </div>

          {/* Dedicated Chinese Players Showcase & Live Tracker (🇨🇳 중국 출전 선수 전용 섹션) */}
          <div
            id="gtour-co-china"
            className="scroll-mt-36 overflow-hidden rounded-2xl border border-rose-200/90 bg-white shadow-sm"
          >
            <div className="border-b border-rose-200/80 bg-gradient-to-r from-[#8B1A1A] via-[#A92222] to-[#7A1515] px-4 py-4 text-white sm:px-5">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#F5C542] px-2.5 py-0.5 text-[11px] font-extrabold text-[#7A1515]">
                      🇨🇳 중국 선수 전용 섹션
                    </span>
                    <span className="font-mono-num rounded-full bg-white/15 px-2.5 py-0.5 text-[10px] font-bold text-amber-100">
                      총 {cnLeaderboardRows.length || cnR1Players.length || 109}명 출전 (홈 그라운드 청두)
                    </span>
                  </div>
                  <h3 className="mt-1.5 text-base font-extrabold text-white sm:text-lg">
                    중국 대표 프로 스타 & 전체 중국 선수 성적 · 티타임
                  </h3>
                </div>
                <div className="relative w-full sm:w-56">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-rose-200" />
                  <input
                    type="search"
                    value={cnPlayerSearch}
                    onChange={(e) => setCnPlayerSearch(e.target.value)}
                    placeholder="중국 선수 검색 (예: 刘钰, 隋响, 金子豪)"
                    className="w-full rounded-lg border border-white/25 bg-white/12 py-1.5 pl-8 pr-3 text-base text-white placeholder:text-rose-100/75 focus:border-[#F5C542] focus:bg-white/20 focus:outline-none sm:text-xs"
                  />
                </div>
              </div>
            </div>

            <div className="space-y-4 p-4 sm:p-5">
              {/* 7 Headline Chinese Tour Pros */}
              <div>
                <div className="mb-2.5 flex items-center justify-between text-xs font-bold text-[#7A1515]">
                  <span>⭐ 주목해야 할 중국 대표 프로 스타 (7인)</span>
                  <span className="text-[11px] font-medium text-[#5B6E64]">
                    LPGA · CLPGA · 차이나투어 상금왕 총출동
                  </span>
                </div>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                  {CHINA_OPEN_CN_STARS.map((star) => {
                    const liveRow = (chinaOpenData?.leaderboard ?? []).find(
                      (r) =>
                        r.country === 'CN' &&
                        (`${r.nameEn} ${r.nameCn} ${r.nameKr}`.toLowerCase().includes(star.matchKey) ||
                          r.nameCn === star.nameCn),
                    );
                    return (
                      <div
                        key={star.nameCn}
                        className="rounded-xl border border-rose-200/80 bg-rose-50/40 p-3"
                      >
                        <div className="flex items-center justify-between gap-1.5">
                          <div className="min-w-0">
                            <span className="text-sm font-extrabold text-[#0E3B2B]">
                              🇨🇳 {star.nameCn}
                            </span>
                            <span className="ml-1.5 text-[11px] font-semibold text-[#5B6E64]">
                              {star.nameKr}
                            </span>
                          </div>
                          {liveRow ? (
                            <span className="font-mono-num shrink-0 rounded-md bg-[#7A1515] px-1.5 py-0.5 text-[10px] font-extrabold text-[#F5C542]">
                              {liveRow.pos} · {liveRow.total}
                            </span>
                          ) : (
                            <span className="shrink-0 rounded-md bg-white px-1.5 py-0.5 text-[10px] font-bold text-[#8B1A1A] ring-1 ring-rose-200">
                              {star.tour}
                            </span>
                          )}
                        </div>
                        <p className="mt-1.5 text-[11px] leading-relaxed text-[#354B40]">
                          {star.tag}
                        </p>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Live CN Leaderboard (when tournament starts) OR Full CN R1 Tee-Time Roster */}
              {cnLeaderboardRows.length > 0 ? (
                <div className="overflow-hidden rounded-xl border border-rose-200/70">
                  <table className="w-full table-fixed border-collapse text-left text-xs sm:table-auto">
                    <thead>
                      <tr className="border-b border-rose-200/70 bg-rose-50/60 text-[10.5px] font-bold text-[#7A1515] sm:text-[11px]">
                        <th className="w-11 px-2 py-2 sm:w-14 sm:px-3">순위</th>
                        <th className="px-1.5 py-2 sm:px-3">중국 선수</th>
                        <th className="hidden px-2 py-2 text-center sm:table-cell">1R</th>
                        <th className="hidden px-2 py-2 text-center sm:table-cell">2R</th>
                        <th className="hidden px-2 py-2 text-center md:table-cell">3R</th>
                        <th className="hidden px-2 py-2 text-center md:table-cell">4R</th>
                        <th className="w-11 px-1 py-2 text-center sm:w-auto sm:px-3">Thru</th>
                        <th className="w-12 px-2 py-2 text-right sm:w-auto sm:px-3">합계</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(cnShowAllPlayers ? cnLeaderboardRows : cnLeaderboardRows.slice(0, 15)).map(
                        (row, idx) => (
                          <tr
                            key={`cn-lb-${row.playerCode}-${idx}`}
                            className="border-b border-rose-100 transition hover:bg-rose-50/40"
                          >
                            <td className="font-mono-num px-2 py-2 text-[11px] font-extrabold text-[#7A1515] sm:px-3 sm:text-xs">
                              {row.pos}
                            </td>
                            <td className="min-w-0 px-1.5 py-2 sm:px-3">
                              <div className="truncate font-bold text-[#14251D]">
                                🇨🇳 {row.nameCn || row.nameKr}
                                {row.nameCn && row.nameKr && row.nameCn !== row.nameKr && (
                                  <span className="ml-1.5 hidden text-[11px] font-normal text-[#64786D] sm:inline">
                                    ({row.nameKr})
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="font-mono-num hidden px-2 py-2 text-center text-[#5B6E64] sm:table-cell">
                              {row.rounds[0] ?? '-'}
                            </td>
                            <td className="font-mono-num hidden px-2 py-2 text-center text-[#5B6E64] sm:table-cell">
                              {row.rounds[1] ?? '-'}
                            </td>
                            <td className="font-mono-num hidden px-2 py-2 text-center text-[#5B6E64] md:table-cell">
                              {row.rounds[2] ?? '-'}
                            </td>
                            <td className="font-mono-num hidden px-2 py-2 text-center text-[#5B6E64] md:table-cell">
                              {row.rounds[3] ?? '-'}
                            </td>
                            <td className="font-mono-num px-1 py-2 text-center text-[11px] font-semibold text-[#4A5E53] sm:px-3">
                              {row.thru}
                            </td>
                            <td
                              className={`font-mono-num px-2 py-2 text-right text-xs sm:px-3 sm:text-sm ${scoreColorClass(
                                row.total,
                              )}`}
                            >
                              {row.total}
                            </td>
                          </tr>
                        ),
                      )}
                    </tbody>
                  </table>
                  {cnLeaderboardRows.length > 15 && (
                    <div className="bg-rose-50/40 px-4 py-2 text-center">
                      <button
                        type="button"
                        onClick={() => setCnShowAllPlayers((v) => !v)}
                        className="cursor-pointer inline-flex items-center gap-1 text-xs font-bold text-[#8B1A1A] hover:underline"
                      >
                        {cnShowAllPlayers ? (
                          <>
                            <ChevronUp className="h-3.5 w-3.5" />
                            상위 15명만 보기
                          </>
                        ) : (
                          <>
                            <ChevronDown className="h-3.5 w-3.5" />
                            전체 중국 선수 {cnLeaderboardRows.length}명 성적 보기
                          </>
                        )}
                      </button>
                    </div>
                  )}
                </div>
              ) : cnR1Players.length > 0 ? (
                <div className="rounded-xl border border-rose-200/70 bg-[#FFFDFD] p-3.5">
                  <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-[#7A1515]">
                    <span>📋 중국 출전 선수 1R 티타임 명단 ({cnR1Players.length}명)</span>
                    <span className="text-[11px] font-medium text-[#64786D]">
                      개막 후 실시간 중국 선수 순위표로 자동 전환
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
                    {(cnShowAllPlayers ? cnR1Players : cnR1Players.slice(0, 12)).map((p, idx) => (
                      <div
                        key={`cn-r1-${p.groupNo}-${idx}`}
                        className="flex items-center justify-between gap-1.5 rounded-lg border border-rose-100 bg-white px-2.5 py-1.5 text-[11px]"
                      >
                        <div className="min-w-0">
                          <div className="truncate font-bold text-[#14251D]">🇨🇳 {p.nameCn}</div>
                          <div className="truncate text-[10px] text-[#64786D]">{p.nameEn}</div>
                        </div>
                        <span className="font-mono-num shrink-0 rounded bg-rose-50 px-1.5 py-0.5 text-[10px] font-bold text-[#8B1A1A]">
                          {p.startTime}
                        </span>
                      </div>
                    ))}
                  </div>
                  {cnR1Players.length > 12 && (
                    <div className="mt-3 text-center">
                      <button
                        type="button"
                        onClick={() => setCnShowAllPlayers((v) => !v)}
                        className="cursor-pointer inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50/70 px-3 py-1 text-xs font-bold text-[#8B1A1A] transition hover:bg-rose-100"
                      >
                        {cnShowAllPlayers ? (
                          <>
                            <ChevronUp className="h-3.5 w-3.5" />
                            접기 (12명만 보기)
                          </>
                        ) : (
                          <>
                            <ChevronDown className="h-3.5 w-3.5" />
                            전체 중국 선수 {cnR1Players.length}명 보기
                          </>
                        )}
                      </button>
                    </div>
                  )}
                </div>
              ) : null}
            </div>
          </div>
        </div>
      ) : (
        <>
          {/* Latest / Featured GTOUR Leaderboard Card */}
      {!activeBoard && (
        <div id="gtour-sec-live" className="scroll-mt-36 rounded-2xl border border-[#14533C]/15 bg-white p-5 text-sm text-[#14533C]">
          최근 대회가 종료되었습니다. <a className="font-bold underline" target="_blank" rel="noreferrer" href="https://www.gtour.com/">공식 결과 확인</a>
        </div>
      )}
      {activeBoard && (
        <div
          id="gtour-sec-live"
          className="scroll-mt-36 overflow-hidden rounded-2xl border border-[#C59B42]/45 bg-white shadow-md"
        >
          <div className="bg-gradient-to-r from-[#0E3B2B] via-[#14533C] to-[#0B2D21] px-4 py-4 text-white sm:px-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#C59B42] px-2.5 py-0.5 text-[11px] font-extrabold text-[#0E3B2B]">
                    {activeBoard.state === 'FINAL' ? '대회 종료 · FINAL' : activeBoard.state === 'UPCOMING' ? '개최 예정 · UPCOMING' : activeBoard.state}
                  </span>
                  <span className="rounded-full bg-white/12 px-2.5 py-0.5 text-[11px] font-semibold text-[#E5C16C]">
                    {activeBoard.statusLabel}
                  </span>
                </div>

                <h3 className="mt-2 text-lg font-extrabold text-white sm:text-xl">
                  {activeBoard.nameZh}
                </h3>

                <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#CBE0D4]">
                  <span className="font-mono-num">📅 {activeBoard.dates}</span>
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5 text-[#E5C16C]" />
                    {activeBoard.venue}
                  </span>
                  {activeBoard.purse && (
                    <span className="font-mono-num font-bold text-[#E5C16C]">
                      💰 {activeBoard.purse}
                    </span>
                  )}
                  <span className="text-[#B8D2C3]">출전 {activeBoard.totalPlayers}명</span>
                </div>
              </div>

              <div className="flex flex-col items-start gap-1.5 sm:items-end">
                <a
                  href="https://www.gtour.com/"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#C59B42] px-3.5 py-2 text-xs font-extrabold text-[#0E3B2B] shadow-sm transition hover:bg-[#D8B25C]"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  gtour.com 공식 기록실
                </a>
                <span className="font-mono-num text-[10px] text-[#BFD8CA]">
                  🇰🇷 골프존 투비전NX+ 공식 투어 · {data.updatedAt}
                </span>
              </div>
            </div>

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
                      {b.nameZh}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Mobile-Friendly Zero-Horizontal-Scroll Leaderboard Table */}
          <div>
            <table className="w-full table-fixed border-collapse text-left text-xs sm:table-auto">
              <thead>
                <tr className="border-b border-[#14533C]/12 bg-[#FAF8F2] text-[11px] font-bold text-[#4A5E53]">
                  <th className="w-11 px-2 py-2.5 sm:w-14 sm:px-4">순위</th>
                  <th className="px-2 py-2.5 sm:px-3">선수</th>
                  <th className="hidden px-2.5 py-2.5 text-center sm:table-cell">1R</th>
                  <th className="hidden px-2.5 py-2.5 text-center sm:table-cell">2R</th>
                  <th className="w-11 px-1.5 py-2.5 text-center sm:w-auto sm:px-3">
                    {activeBoard.roundColLabel}
                  </th>
                  <th className="w-10 px-1.5 py-2.5 text-center sm:w-auto sm:px-3">Thru</th>
                  <th className="w-14 px-2 py-2.5 text-right sm:w-auto sm:px-4">합계</th>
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
                    <td className="font-mono-num px-2 py-2.5 font-extrabold text-[#0E3B2B] sm:px-4">
                      {idx === 0 ? '🥇' : ''}
                      {row.pos}
                    </td>
                    <td className="min-w-0 px-2 py-2.5 sm:px-3">
                      <div className="flex items-center gap-1.5 truncate">
                        <span className="shrink-0 text-sm leading-none sm:text-base">🇰🇷</span>
                        <span className="truncate font-bold text-[#14251D]">{row.player}</span>
                      </div>
                    </td>
                    <td className="font-mono-num hidden px-2.5 py-2.5 text-center text-[#5B6E64] sm:table-cell">
                      {row.rounds[0] ?? '-'}
                    </td>
                    <td className="font-mono-num hidden px-2.5 py-2.5 text-center text-[#5B6E64] sm:table-cell">
                      {row.rounds[1] ?? '-'}
                    </td>
                    <td
                      className={`font-mono-num px-1.5 py-2.5 text-center sm:px-3 ${scoreColorClass(
                        row.roundScore,
                      )}`}
                    >
                      {row.roundScore}
                    </td>
                    <td className="font-mono-num px-1.5 py-2.5 text-center font-semibold text-[#4A5E53] sm:px-3">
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
                    상위 10명만 보기
                  </>
                ) : (
                  <>
                    <ChevronDown className="h-3.5 w-3.5" />
                    전체 리더보드 보기 ({activeBoard.leaders.length}명)
                  </>
                )}
              </button>
            </div>
          )}
        </div>
      )}

      {/* Past + Upcoming Events & Season Points Standings */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="min-w-0 space-y-5 lg:col-span-8">
          {(eventView === 'ALL' || eventView === 'PAST') && (
            <div
              id="gtour-sec-past"
              className="scroll-mt-36 rounded-2xl border border-[#14533C]/15 bg-white p-5 shadow-sm"
            >
              <div className="flex items-center justify-between">
                <h3 className="flex items-center gap-2 text-base font-bold text-[#0E3B2B]">
                  <History className="h-4 w-4 text-[#14533C]" />
                  {activeTour.nameZh} · 최근 대회 결과
                </h3>
                <span className="rounded-full bg-[#E8F0EC] px-2.5 py-0.5 text-[11px] font-bold text-[#0E3B2B]">
                  최근 {activeTour.pastEvents.length}개 대회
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
                            대회 종료
                          </span>
                          <h4 className="text-sm font-bold text-[#0E3B2B]">{ev.nameZh}</h4>
                        </div>
                        <div className="mt-1.5 flex flex-wrap items-center gap-3 text-[11px] text-[#5B6E64]">
                          <span className="font-mono-num">{ev.dates}</span>
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="h-3 w-3 text-[#C59B42]" />
                            {ev.venue}
                          </span>
                          {ev.purse && (
                            <span className="font-mono-num font-semibold text-[#14533C]">
                              총상금 {ev.purse}
                            </span>
                          )}
                        </div>
                      </div>

                      {ev.winner && (
                        <div className="shrink-0 rounded-xl border border-[#C59B42]/45 bg-[#FAF7EE] px-3 py-2 text-left sm:text-right">
                          <div className="flex items-center gap-1 text-[10px] font-bold text-[#7A5913] sm:justify-end">
                            <Trophy className="h-3 w-3 text-[#C59B42]" />
                            우승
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
                        주요 순위：<span className="font-semibold text-[#1E3328]">{ev.runnerUp}</span>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {(eventView === 'ALL' || eventView === 'UPCOMING') && (
            <div
              id="gtour-sec-upcoming"
              className="scroll-mt-36 rounded-2xl border border-[#14533C]/15 bg-white p-5 shadow-sm"
            >
              <div className="flex items-center justify-between">
                <h3 className="flex items-center gap-2 text-base font-bold text-[#0E3B2B]">
                  <CalendarClock className="h-4 w-4 text-[#C59B42]" />
                  {activeTour.nameZh} · 예정 대회 일정
                </h3>
                <span className="rounded-full bg-[#FAF2DC] px-2.5 py-0.5 text-[11px] font-bold text-[#7A5913]">
                  {upcoming.length}개 대회 예정
                </span>
              </div>

              <div className="mt-4 space-y-3">
                {upcoming.length === 0 && <p className="text-sm text-[#64786D]">다음 대회 일정 발표 대기 중</p>}
                {upcoming.map((ev) => (
                  <div
                    key={ev.id}
                    className="rounded-xl border border-[#C59B42]/30 bg-[#FAF9F3] p-4"
                  >
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded bg-[#C59B42] px-2 py-0.5 text-[10px] font-bold text-[#0E3B2B]">
                            개최 예정
                          </span>
                          <h4 className="text-sm font-bold text-[#0E3B2B]">{ev.nameZh}</h4>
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

        {/* Right 4 cols: Season Standings */}
        <div id="gtour-sec-standings" className="min-w-0 scroll-mt-36 lg:col-span-4">
          <div className="sticky top-28 rounded-2xl border border-[#14533C]/15 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between gap-2">
              <h3 className="flex items-center gap-2 text-base font-bold text-[#0E3B2B]">
                <Award className="h-4 w-4 text-[#C59B42]" />
                {activeTour.standingsTitle}
              </h3>
            </div>
            <p className="mt-1 text-[11px] text-[#64786D]">{activeTour.seasonLabel.replace(/\s+D-\d+$/, '')}</p>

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
                        🇰🇷 {row.player}
                      </div>
                      {row.note && (
                        <div className="mt-0.5 truncate text-[10px] text-[#5B6E64]">{row.note}</div>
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
        </>
      )}
    </section>
  );
}
