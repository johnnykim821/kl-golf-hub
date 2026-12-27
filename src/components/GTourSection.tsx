import { ChannelTabs, ChannelDialog } from './ChannelControls';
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
  Users,
} from 'lucide-react';
import type { AuthUser, RankingsData, TourId } from '../types';
import { scheduleExpired } from '../utils/tourSchedule';
import { trackPageView } from '../services/golfBackend';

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

  const [selectedTourId, setSelectedTourId] = useState<GTourSubTab>('GTOUR');
  const [view, setView] = useState<'board' | 'schedule' | 'points' | 'players'>('board');
  const [eventView, setEventView] = useState<'PAST' | 'UPCOMING'>('UPCOMING');
  const [playerQuery, setPlayerQuery] = useState('');
  const [profile, setProfile] = useState('');
  const [selectedBoardIdx, setSelectedBoardIdx] = useState(0);
  const [showAllLeaders, setShowAllLeaders] = useState(false);

  // Archived GOLFZON China Open data (loaded from public/data/golfzon-china-open.json)
  const [chinaOpenData, setChinaOpenData] = useState<ChinaOpenLivePayload | null>(null);
  const [chinaOpenLoading, setChinaOpenLoading] = useState(false);
  const [chinaLbFilter, setChinaLbFilter] = useState<'ALL' | 'KR' | 'CN' | 'STARS'>('ALL');
  const [chinaLbSearch, setChinaLbSearch] = useState('');
  const [chinaShowAllRows, setChinaShowAllRows] = useState(false);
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
    if (!isChinaOpenTab || chinaOpenData) return;
    void loadChinaOpenData();
  }, [isChinaOpenTab, chinaOpenData, loadChinaOpenData]);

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
  const visibleChinaRows = chinaShowAllRows
    ? filteredChinaLeaderboard
    : filteredChinaLeaderboard.slice(0, 10);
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

  const players = Array.from(
    new Set([
      ...activeTour.standings.map((r) => r.player),
      ...activeBoards.flatMap((b) => b.leaders.map((r) => r.player)),
    ]),
  ).filter((name) => name.toLowerCase().includes(playerQuery.toLowerCase().trim()));
  const standing = activeTour.standings.find((r) => r.player === profile);
  const leader = chinaOpenData?.leaderboard[0];
  return (
    <section className="space-y-3 text-[#0E3B2B]">
      <ChannelTabs
        label="选择巡回赛"
        items={
          [
            ['GTOUR', 'GTOUR'],
            ['WGTOUR', 'WGTOUR'],
            ['CHINA_OPEN', '中国公开赛'],
          ] as const
        }
        value={selectedTourId}
        onChange={(id) => {
          setSelectedTourId(id);
          setSelectedBoardIdx(0);
          setShowAllLeaders(false);
          setPlayerQuery('');
          setProfile('');
        }}
      />
      {isChinaOpenTab ? (
        <>
          <div className="flex items-center gap-3 rounded-xl bg-[#0E3B2B] p-3 text-white">
            <img src={chinaOpenPosterUrl} alt="" className="h-20 w-16 rounded-lg object-cover" />
            <div>
              <h2 className="font-bold text-[#E5C16C]">2026 GOLFZON 中国公开赛</h2>
              <p className="text-xs">12 月 17 – 20 日 · 赛果回顾</p>
              {leader && (
                <p className="mt-2 text-sm">
                  榜首 · {leader.nameCn || leader.nameEn || leader.nameKr} {leader.total}
                </p>
              )}
            </div>
          </div>
          {chinaOpenData ? (
            <>
              <input
                type="search"
                value={chinaLbSearch}
                onChange={(e) => {
                  setChinaLbSearch(e.target.value);
                  setChinaShowAllRows(false);
                }}
                placeholder="搜索中、英、韩文姓名"
                aria-label="搜索公开赛球员"
                className="min-h-11 w-full rounded-xl border border-emerald-900/20 bg-white px-3"
              />
              <ChannelTabs
                label="公开赛球员"
                items={
                  [
                    ['ALL', '全部'],
                    ['CN', '中国'],
                    ['KR', '韩国'],
                    ['STARS', '明星'],
                  ] as const
                }
                value={chinaLbFilter}
                onChange={(v) => {
                  setChinaLbFilter(v);
                  setChinaShowAllRows(false);
                }}
              />
              <div className="divide-y divide-emerald-900/10 rounded-xl bg-white px-3 text-sm">
                {visibleChinaRows.map((r) => (
                  <div key={r.playerCode} className="flex items-center gap-2 py-2 tabular-nums">
                    <b className="w-8">{r.pos}</b>
                    <div className="min-w-0 flex-1">
                      <p>
                        {flagForCountry(r.country)} {r.nameCn || r.nameEn || r.nameKr}
                      </p>
                      <p className="text-xs text-slate-600">
                        {r.nameKr} · {r.rounds.join(' / ')}
                      </p>
                    </div>
                    <b className={scoreColorClass(r.total)}>{r.total}</b>
                  </div>
                ))}
                {!visibleChinaRows.length && <p className="py-4 text-center">没有符合条件的球员</p>}
                {filteredChinaLeaderboard.length > 10 && (
                  <button
                    type="button"
                    onClick={() => setChinaShowAllRows((v) => !v)}
                    className="min-h-11 w-full font-bold"
                  >
                    {chinaShowAllRows ? '收起' : '查看全部 ' + filteredChinaLeaderboard.length + ' 人'}
                  </button>
                )}
              </div>
              <p className="text-xs text-slate-600">
                收录 {chinaOpenData.leaderboard.length} 人 · {chinaOpenData.updatedAt}
              </p>
            </>
          ) : chinaOpenLoading ? (
            <p role="status">读取赛果中…</p>
          ) : (
            <button type="button" className="min-h-11" onClick={() => void loadChinaOpenData()}>
              重新加载赛果
            </button>
          )}
          <details className="space-y-3 rounded-xl bg-white p-3">
            <summary className="cursor-pointer font-bold">赛事资料与球员介绍</summary>
            <div className="grid gap-2 rounded-xl bg-[#0E3B2B] p-3 sm:grid-cols-3">
              {' '}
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
                <div className="mt-1 text-sm font-extrabold text-white">골프존 시티골프 3호점 청두점</div>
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
            </div>
            <img
              loading="lazy"
              className="mx-auto max-w-full rounded-xl"
              alt="2026 GOLFZON 中国公开赛"
              src={chinaOpenPosterUrl}
            />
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
                  <div key={p.name} className={`rounded-xl border p-3.5 transition ${p.accent}`}>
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
                  정찬민, 배용준(KPGA), 이미향, 최운정(LPGA) 등 한국·중국·아시아·미주·유럽 5개 권역 예선
                  통과 프로 및 아마추어 최정상급 선수 총 170명 격돌
                </span>
              </div>
            </div>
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
                          <span className="text-sm font-extrabold text-[#0E3B2B]">🇨🇳 {star.nameCn}</span>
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
                      <p className="mt-1.5 text-[11px] leading-relaxed text-[#354B40]">{star.tag}</p>
                    </div>
                  );
                })}
              </div>
            </div>
          </details>
          <div className="flex gap-5 text-sm font-bold underline">
            <a target="_blank" rel="noreferrer" href="https://www.golfzon-chinaopen.com/">
              赛事官网
            </a>
            <a target="_blank" rel="noreferrer" href="https://www.youtube.com/@golfzon">
              GOLFZON YouTube
            </a>
          </div>
        </>
      ) : (
        <>
          <ChannelTabs
            label="模拟巡回赛栏目"
            items={
              [
                ['board', '战况'],
                ['schedule', '赛程'],
                ['points', '排名'],
                ['players', '球员'],
              ] as const
            }
            value={view}
            onChange={setView}
          />
          {view === 'board' && (
            <>
              {upcoming[0] && (
                <button
                  type="button"
                  className="block w-full rounded-xl border border-[#C59B42]/40 bg-[#FAF7EE] p-3 text-left text-sm"
                  onClick={() => {
                    setView('schedule');
                    setEventView('UPCOMING');
                  }}
                >
                  <span className="block text-xs text-[#785918]">下一站 · {upcoming[0].dates} ›</span>
                  <b>{upcoming[0].nameZh}</b>
                </button>
              )}
              {!activeBoard && activeTour.pastEvents[0] && (
                <button
                  type="button"
                  className="block w-full space-y-1 rounded-xl bg-[#0E3B2B] p-4 text-left text-sm text-white"
                  onClick={() => {
                    setView('schedule');
                    setEventView('PAST');
                  }}
                >
                  <span className="block text-xs text-[#E5C16C]">
                    已收录赛果 · {activeTour.pastEvents[0].dates} ›
                  </span>
                  <b>{activeTour.pastEvents[0].nameZh}</b>
                  <span className="block">
                    {activeTour.pastEvents[0].winner} {activeTour.pastEvents[0].winningScore}
                  </span>
                </button>
              )}
              {!activeBoard && (
                <div
                  id="gtour-sec-live"
                  className="scroll-mt-36 rounded-2xl border border-[#14533C]/15 bg-white p-5 text-sm text-[#14533C]"
                >
                  최근 대회가 종료되었습니다.{' '}
                  <a
                    className="font-bold underline"
                    target="_blank"
                    rel="noreferrer"
                    href="https://www.gtour.com/"
                  >
                    공식 결과 확인
                  </a>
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
                            {activeBoard.state === 'FINAL'
                              ? '대회 종료 · FINAL'
                              : activeBoard.state === 'UPCOMING'
                                ? '개최 예정 · UPCOMING'
                                : activeBoard.state}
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
                                <button
                                  type="button"
                                  aria-haspopup="dialog"
                                  onClick={() => setProfile(row.player)}
                                  className="truncate font-bold text-[#14251D] underline"
                                >
                                  {row.player}
                                </button>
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
            </>
          )}
          {view === 'schedule' && (
            <>
              <ChannelTabs
                label="赛事时间"
                items={
                  [
                    ['UPCOMING', '即将开赛'],
                    ['PAST', '历届赛果'],
                  ] as const
                }
                value={eventView}
                onChange={setEventView}
              />
              {eventView === 'PAST' && (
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

              {eventView === 'UPCOMING' && (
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
                    {upcoming.length === 0 && (
                      <p className="text-sm text-[#64786D]">다음 대회 일정 발표 대기 중</p>
                    )}
                    {upcoming.map((ev) => (
                      <div key={ev.id} className="rounded-xl border border-[#C59B42]/30 bg-[#FAF9F3] p-4">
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
            </>
          )}
          {view === 'points' && (
            <div id="gtour-sec-standings" className="min-w-0 scroll-mt-36 lg:col-span-4">
              <div className="sticky top-28 rounded-2xl border border-[#14533C]/15 bg-white p-5 shadow-sm">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="flex items-center gap-2 text-base font-bold text-[#0E3B2B]">
                    <Award className="h-4 w-4 text-[#C59B42]" />
                    {activeTour.standingsTitle}
                  </h3>
                </div>
                <p className="mt-1 text-[11px] text-[#64786D]">
                  {activeTour.seasonLabel.replace(/\s+D-\d+$/, '')}
                </p>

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
                            row.rank === 1 ? 'bg-[#C59B42] text-[#0E3B2B]' : 'bg-[#0E3B2B] text-[#E5C16C]'
                          }`}
                        >
                          {row.rank}
                        </span>
                        <div className="min-w-0">
                          <div className="truncate text-xs font-bold text-[#14251D]">
                            <button
                              type="button"
                              aria-haspopup="dialog"
                              onClick={() => setProfile(row.player)}
                              className="underline"
                            >
                              🇰🇷 {row.player}
                            </button>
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
          )}
          {view === 'players' && (
            <>
              <input
                type="search"
                value={playerQuery}
                onChange={(e) => setPlayerQuery(e.target.value)}
                aria-label="搜索球员"
                placeholder="搜索榜单球员"
                className="min-h-11 w-full rounded-xl border border-emerald-900/20 bg-white px-3"
              />
              <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
                {players.map((name) => (
                  <button
                    key={name}
                    type="button"
                    aria-haspopup="dialog"
                    onClick={() => setProfile(name)}
                    className="min-h-12 rounded-xl bg-white p-2 text-sm font-bold"
                  >
                    {name}
                  </button>
                ))}
              </div>
              {!players.length && <p>没有符合条件的球员</p>}
            </>
          )}
          {profile && (
            <ChannelDialog title={profile} onClose={() => setProfile('')}>
              {standing && (
                <div className="mb-3 rounded-xl bg-white p-3 text-sm">
                  <b>
                    {activeTour.standingsTitle} · #{standing.rank}
                  </b>
                  <p>
                    {standing.points} {standing.note}
                  </p>
                </div>
              )}
              {activeBoards.map((b) => {
                const r = b.leaders.find((r) => r.player === profile);
                return (
                  r && (
                    <div key={b.id} className="mb-3 rounded-xl bg-white p-3 text-sm">
                      <b>{b.nameZh}</b>
                      <p>
                        {b.dates} · {r.pos} · {r.total}
                      </p>
                    </div>
                  )
                );
              })}
            </ChannelDialog>
          )}
        </>
      )}
    </section>
  );
}
