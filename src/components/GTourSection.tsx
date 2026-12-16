import { useState } from 'react';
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
} from 'lucide-react';
import type { RankingsData, TourId } from '../types';

type GTourSubTab = TourId | 'CHINA_OPEN';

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
}

function scoreColorClass(score: string): string {
  if (score.startsWith('-')) return 'text-emerald-700 font-extrabold';
  if (score === 'E') return 'text-[#0E3B2B] font-bold';
  if (score.startsWith('+')) return 'text-rose-700 font-semibold';
  return 'text-[#5B6E64]';
}

export function GTourSection({ data }: GTourSectionProps) {
  const koreanTours = data.tours.filter((t) => t.id === 'GTOUR' || t.id === 'WGTOUR');
  const chinaOpenStatus = getChinaOpenStatus();
  const [selectedTourId, setSelectedTourId] = useState<GTourSubTab>(() =>
    chinaOpenStatus.isFeaturedWeek ? 'CHINA_OPEN' : 'GTOUR',
  );
  const [eventView, setEventView] = useState<'ALL' | 'PAST' | 'UPCOMING'>('ALL');
  const [selectedBoardIdx, setSelectedBoardIdx] = useState(0);
  const [showAllLeaders, setShowAllLeaders] = useState(false);

  const isChinaOpenTab = selectedTourId === 'CHINA_OPEN';
  const activeTour = koreanTours.find((t) => t.id === selectedTourId) || koreanTours[0];

  if (!activeTour) {
    return null;
  }

  const chinaOpenPosterUrl = `${import.meta.env.BASE_URL}gtour/golfzon-china-open-2026.jpg`;

  const activeBoards = activeTour.liveTournaments ?? [];
  const activeBoard = activeBoards[selectedBoardIdx] ?? activeBoards[0] ?? null;
  const visibleLeaders = activeBoard
    ? showAllLeaders
      ? activeBoard.leaders
      : activeBoard.leaders.slice(0, 10)
    : [];

  return (
    <section className="space-y-6">
      {/* Header Hero (Native Korean) */}
      <div className="rounded-2xl border border-[#14533C]/15 bg-white p-5 shadow-sm">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-[#E8F0EC] px-3 py-1 text-xs font-bold text-[#0E3B2B]">
              <MonitorPlay className="h-3.5 w-3.5 text-[#14533C]" />
              <span>🇰🇷 골프존 스크린 프로 투어 · GOLFZON TWOVISION NX+</span>
            </div>
            <h2 className="mt-2 text-2xl font-bold text-[#0E3B2B]">
              신한투자증권 GTOUR · 롯데렌터카 WGTOUR · GOLFZON CHINA OPEN
            </h2>
            <p className="mt-1 text-xs text-[#54685D]">
              대한민국 공식 스크린골프 프로투어(GTOUR / WGTOUR) 및 13개국 170명이 출전하는 글로벌 하이브리드 투어 GOLFZON CHINA OPEN
            </p>
          </div>
          <div className="rounded-xl border border-[#C59B42]/40 bg-[#FAF7EE] px-3.5 py-2.5 text-left text-xs md:text-right">
            <div className="font-bold text-[#0E3B2B]">데이터 업데이트</div>
            <div className="font-mono-num mt-0.5 text-[11px] text-[#7A5913]">{data.updatedAt}</div>
            <div className="mt-0.5 text-[10px] text-[#64786D]">GOLFZON GTOUR 공식 기록 기반</div>
          </div>
        </div>

        {/* GTOUR / WGTOUR / GOLFZON CHINA OPEN Switcher + Filter */}
        <div className="mt-5 flex flex-col gap-3 border-t border-[#14533C]/10 pt-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setSelectedTourId('CHINA_OPEN')}
              className={`cursor-pointer inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition ${
                isChinaOpenTab
                  ? 'bg-gradient-to-r from-[#0B2A5B] to-[#14438A] text-white shadow-sm ring-1 ring-[#F5C542]/70'
                  : 'border border-blue-200 bg-blue-50/70 text-[#0B2A5B] hover:border-[#F5C542]'
              }`}
            >
              <Globe className="h-3.5 w-3.5 text-[#F5C542]" />
              <span>GOLFZON CHINA OPEN</span>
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

            {koreanTours.map((tour) => {
              const active = !isChinaOpenTab && tour.id === activeTour.id;
              return (
                <button
                  key={tour.id}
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
                  {tour.nameZh}
                  <span
                    className={`ml-1.5 text-[10px] font-medium ${
                      active ? 'text-[#BFD8CA]' : 'text-[#6A7D72]'
                    }`}
                  >
                    {tour.nameEn}
                  </span>
                </button>
              );
            })}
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
      </div>

      {/* Dedicated GOLFZON CHINA OPEN 2026 Global Hybrid Tournament Showcase */}
      {isChinaOpenTab ? (
        <div className="space-y-6">
          {/* Official Poster + Core Info Hero Card */}
          <div className="overflow-hidden rounded-2xl border border-blue-900/20 bg-white shadow-md">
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

                  <div className="flex flex-wrap gap-2 pt-1">
                    <a
                      href="https://www.youtube.com/@GOLFZON_OFFICIAL"
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-3.5 py-2 text-xs font-extrabold text-white shadow-sm transition hover:bg-rose-500"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      YouTube 골프존채널 생중계
                    </a>
                    <a
                      href="https://www.golfzon-chinaopen.com/"
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#F5C542] px-3.5 py-2 text-xs font-extrabold text-[#0A224E] shadow-sm transition hover:bg-[#f7d265]"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      대회 공식 홈페이지
                    </a>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Featured Korean & Global Headliners + 4-Round Broadcast Schedule */}
          <div className="grid gap-6 lg:grid-cols-12">
            {/* Left 7 cols: Featured Players */}
            <div className="rounded-2xl border border-[#14533C]/15 bg-white p-4 shadow-sm sm:p-5 lg:col-span-7">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="flex items-center gap-2 text-base font-bold text-[#0E3B2B]">
                  <Users className="h-4 w-4 text-[#0F3573]" />
                  주요 출전 스타 선수 (한국 대표 · 포스터 메인)
                </h3>
                <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-[11px] font-bold text-[#0F3573]">
                  전 세계 13개국 170명 출전
                </span>
              </div>

              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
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

            {/* Right 5 cols: 4-Round Schedule */}
            <div className="rounded-2xl border border-[#14533C]/15 bg-white p-4 shadow-sm sm:p-5 lg:col-span-5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="flex items-center gap-2 text-base font-bold text-[#0E3B2B]">
                  <CalendarClock className="h-4 w-4 text-[#C59B42]" />
                  라운드별 경기 및 중계 일정
                </h3>
                <span className="rounded-full bg-[#FAF2DC] px-2.5 py-0.5 text-[11px] font-bold text-[#7A5913]">
                  4R 72홀
                </span>
              </div>

              <div className="mt-4 space-y-2.5">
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
          </div>
        </div>
      ) : (
        <>
          {/* Latest / Featured GTOUR Leaderboard Card */}
      {activeBoard && (
        <div className="overflow-hidden rounded-2xl border border-[#C59B42]/45 bg-white shadow-md">
          <div className="bg-gradient-to-r from-[#0E3B2B] via-[#14533C] to-[#0B2D21] px-4 py-4 text-white sm:px-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#C59B42] px-2.5 py-0.5 text-[11px] font-extrabold text-[#0E3B2B]">
                    {activeBoard.state === 'FINAL' ? '대회 종료 · FINAL' : '개최 예정 · UPCOMING'}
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
            <div className="rounded-2xl border border-[#14533C]/15 bg-white p-5 shadow-sm">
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
            <div className="rounded-2xl border border-[#14533C]/15 bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <h3 className="flex items-center gap-2 text-base font-bold text-[#0E3B2B]">
                  <CalendarClock className="h-4 w-4 text-[#C59B42]" />
                  {activeTour.nameZh} · 예정 대회 일정
                </h3>
                <span className="rounded-full bg-[#FAF2DC] px-2.5 py-0.5 text-[11px] font-bold text-[#7A5913]">
                  {activeTour.upcomingEvents.length}개 대회 예정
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
        <div className="min-w-0 lg:col-span-4">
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
