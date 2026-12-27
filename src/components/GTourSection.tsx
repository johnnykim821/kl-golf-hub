import { ChannelTabs } from './ChannelControls';
import { useState, useMemo, useEffect } from 'react';
import { Users } from 'lucide-react';
import { DirectoryList, useSubjectCard } from './TourPages';
import { useFollows } from './FollowProvider';
import { directoryFor, matchesName, localText, playerKey, type Lang } from '../services/tourDirectory';
import { tourLinks } from '../services/watchSchedule';
import chinaOpenData from '../data/golfzonResults.json';
import type { IndoorSectionProps } from './IndoorSection';

import { scheduleExpired } from '../utils/tourSchedule';
import { trackPageView } from '../services/golfBackend';

type GTourSubTab = 'GTOUR' | 'WGTOUR' | 'CHINA_OPEN';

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
    matchKey: 'liu yu',
  },
  {
    nameCn: '隋响',
    nameKr: '슈이 샹',
    nameEn: 'Sui Xiang',
    tour: 'CLPGA 투어',
    matchKey: 'sui xiang',
  },
  {
    nameCn: '纪钰爱',
    nameKr: '지위아이',
    nameEn: 'Ji Yuai',
    tour: 'CLPGA 상금왕',
    matchKey: 'ji yuai',
  },
  {
    nameCn: '任怡嘉',
    nameKr: '임이가',
    nameEn: 'REN Yijia',
    tour: 'CLPGA 신성',
    matchKey: 'ren yijia',
  },
  {
    nameCn: '金子豪',
    nameKr: '진즈하오',
    nameEn: 'Jin Zihao',
    tour: '차이나투어 상금왕',
    matchKey: 'jin zihao',
  },
  {
    nameCn: '赵梓旭',
    nameKr: '자오쯔쉬',
    nameEn: 'ZHAO Zixu',
    tour: '중국 신예',
    matchKey: 'zhao zixu',
  },
  {
    nameCn: '王梓萱',
    nameKr: '왕재훤',
    nameEn: 'WANG Zixuan',
    tour: 'CLPGA 신예',
    matchKey: 'wang zixuan',
  },
] as const;

function scoreColorClass(score: string): string {
  if (score.startsWith('-')) return 'text-emerald-700 font-extrabold';
  if (score === 'E') return 'text-[#0E3B2B] font-bold';
  if (score.startsWith('+')) return 'text-rose-700 font-semibold';
  return 'text-[#5B6E64]';
}

export function GTourSection(props: IndoorSectionProps) {
  const { data, currentUser } = props;
  const [lang, setLang] = useState<Lang>(() => {
    try {
      return window.localStorage.getItem('kl_golfzon_language') === 'ko' ? 'ko' : 'zh';
    } catch {
      return 'zh';
    }
  });
  const t = (s: string) => localText(s, lang);
  const title = (s: string) => {
    const text = t(s);
    return text === s ? (
      s
    ) : (
      <>
        {text}
        <span lang="ko" className="mt-1 block text-xs font-normal opacity-80">
          {s}
        </span>
      </>
    );
  };
  const { open, card } = useSubjectCard(props, lang);
  const { keys } = useFollows();
  const { map, chinaKeys } = directoryFor(data);
  const koreanTours = data.tours.filter((t) => t.id === 'GTOUR' || t.id === 'WGTOUR');

  const [selectedTourId, setSelectedTourId] = useState<GTourSubTab>('GTOUR');
  const [view, setView] = useState<'board' | 'schedule' | 'points' | 'players'>('board');
  const [eventView, setEventView] = useState<'PAST' | 'UPCOMING'>('UPCOMING');
  const [playerQuery, setPlayerQuery] = useState('');
  const [selectedBoardIdx, setSelectedBoardIdx] = useState(0);
  const [showAllLeaders, setShowAllLeaders] = useState(false);
  const [chinaLbFilter, setChinaLbFilter] = useState<'ALL' | 'KR' | 'CN' | 'STARS'>('ALL');
  const [chinaLbSearch, setChinaLbSearch] = useState('');
  const [chinaShowAllRows, setChinaShowAllRows] = useState(false);
  const isChinaOpenTab = selectedTourId === 'CHINA_OPEN';
  const activeTour = koreanTours.find((t) => t.id === selectedTourId) || koreanTours[0];
  useEffect(() => {
    void trackPageView(
      selectedTourId === 'CHINA_OPEN' ? 'sub:china-open' : 'sub:gtour-main',
      currentUser,
    );
  }, [selectedTourId, currentUser]);
  const filteredChinaLeaderboard = useMemo(() => {
    const rows = chinaOpenData?.leaderboard ?? [];
    const q = chinaLbSearch.trim().toLowerCase();
    return rows.filter((r) => {
      if (chinaLbFilter === 'KR' && r.country !== 'KR') return false;
      if (chinaLbFilter === 'CN' && r.country !== 'CN') return false;
      if (chinaLbFilter === 'STARS' && !r.isStar) return false;
      if (!q) return true;
      const subject = map.get(chinaKeys.get(r.playerCode)!)!;
      return (
        matchesName(subject, q) || r.nameEn.toLowerCase().includes(q) || r.country.toLowerCase() === q
      );
    });
  }, [chinaLbFilter, chinaLbSearch, map, chinaKeys]);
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

  const person = (name: string) => map.get(playerKey(name, activeTour.id))!;
  const players = Array.from(map.values()).filter((p) => p.id.startsWith('golfzon '));
  const leader = chinaOpenData.leaderboard[0];
  const events = eventView === 'PAST' ? activeTour.pastEvents : upcoming;
  const past = activeTour.pastEvents[0];
  const rows = activeTour.standings.filter((r) => matchesName(person(r.player), playerQuery));
  return (
    <section lang={lang} className="space-y-3 text-[#0E3B2B]">
      <div className="flex items-center justify-between gap-2 text-sm font-bold">
        <a
          href="https://www.youtube.com/@golfzon"
          target="_blank"
          rel="noopener noreferrer"
          className="text-xs underline"
        >
          GOLFZON YouTube ↗
        </a>
        <div role="group" aria-label="语言" className="flex rounded-xl bg-white p-1">
          {(['zh', 'ko'] as const).map((l) => (
            <button
              key={l}
              lang={l}
              aria-pressed={lang === l}
              className="min-h-9 min-w-14 rounded-lg px-2 text-xs aria-pressed:bg-[#0E3B2B] aria-pressed:text-white"
              type="button"
              onClick={() => {
                setLang(l);
                try {
                  localStorage.setItem('kl_golfzon_language', l);
                } catch {
                  /* in-memory preference */
                }
              }}
            >
              {l === 'zh' ? '中文' : '한국어'}
            </button>
          ))}
        </div>
      </div>
      <ChannelTabs
        label="选择巡回赛"
        items={
          [
            ['GTOUR', 'GTOUR'],
            ['WGTOUR', 'WGTOUR'],
            ['CHINA_OPEN', t('中国公开赛')],
          ] as const
        }
        value={selectedTourId}
        onChange={(id) => {
          setSelectedTourId(id);
          setSelectedBoardIdx(0);
          setShowAllLeaders(false);
          setPlayerQuery('');
        }}
      />
      {isChinaOpenTab ? (
        <>
          <div className="flex items-center gap-3 rounded-xl bg-[#0E3B2B] p-3 text-white">
            <img src={chinaOpenPosterUrl} alt="" className="h-20 w-16 rounded-lg object-cover" />
            <div>
              <h2 className="font-bold text-[#E5C16C]">2026 GOLFZON {t('中国公开赛')}</h2>
              <p className="text-xs">12.17 – 12.20 · {t('赛果回顾')}</p>
              {leader && (
                <p className="mt-2 text-sm">
                  #{leader.pos} · {lang === 'ko' ? leader.nameKr : leader.nameCn || leader.nameEn}{' '}
                  {leader.total}
                </p>
              )}
            </div>
          </div>
          <input
            type="search"
            value={chinaLbSearch}
            onChange={(e) => {
              setChinaLbSearch(e.target.value);
              setChinaShowAllRows(false);
            }}
            placeholder={t('搜索公开赛球员')}
            aria-label="搜索公开赛球员"
            className="min-h-11 w-full rounded-xl border border-emerald-900/20 bg-white px-3"
          />
          <ChannelTabs
            label="公开赛球员"
            items={
              [
                ['ALL', t('全部')],
                ['CN', t('中国')],
                ['KR', t('韩国')],
                ['STARS', t('明星')],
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
              <button
                key={r.playerCode}
                type="button"
                aria-haspopup="dialog"
                onClick={() => open(map.get(chinaKeys.get(r.playerCode)!)!)}
                style={
                  keys.has(chinaKeys.get(r.playerCode)!) ? { backgroundColor: '#fff2cb' } : undefined
                }
                className="flex w-full items-center gap-2 py-2 text-left tabular-nums"
              >
                <b className="w-8">{r.pos}</b>
                <div className="min-w-0 flex-1">
                  <p>
                    {flagForCountry(r.country)} {lang === 'ko' ? r.nameKr : r.nameCn || r.nameEn}
                  </p>
                  <p className="text-xs text-slate-600">
                    {lang === 'ko' ? r.nameCn || r.nameEn : r.nameKr} · {r.rounds.join(' / ')}
                  </p>
                </div>
                <b className={scoreColorClass(r.total)}>{r.total}</b>
              </button>
            ))}
            {!visibleChinaRows.length && <p className="py-4 text-center">{t('没有符合条件的球员')}</p>}
            {filteredChinaLeaderboard.length > 10 && (
              <button
                type="button"
                onClick={() => setChinaShowAllRows((v) => !v)}
                className="min-h-11 w-full font-bold"
              >
                {chinaShowAllRows
                  ? t('收起')
                  : t('查看全部') + ' ' + filteredChinaLeaderboard.length + (lang === 'zh' ? ' 人' : '')}
              </button>
            )}
          </div>
          <p className="text-xs text-slate-600">
            {chinaOpenData.leaderboard.length} · {chinaOpenData.updatedAt}
          </p>
          <details className="space-y-3 rounded-xl bg-white p-3">
            <summary className="cursor-pointer font-bold">{t('赛事资料与球员介绍')}</summary>
            <div className="grid gap-2 rounded-xl bg-[#0E3B2B] p-3 sm:grid-cols-3">
              {' '}
              <div className="rounded-xl border border-white/15 bg-white/10 p-3">
                <div className="text-[11px] font-bold text-[#F5D687]">{t('💰 총상금 / 우승상금')}</div>
                <div className="mt-1 text-sm font-extrabold text-white">
                  {t('총상금 약 40억 원 (2,000만 위안)')}
                </div>
                <div className="mt-0.5 text-[11px] text-blue-100/90">
                  {t('우승상금 약 10억 원 (500만 위안)')}
                </div>
              </div>
              <div className="rounded-xl border border-white/15 bg-white/10 p-3">
                <div className="text-[11px] font-bold text-[#F5D687]">{t('📍 개최 장소')}</div>
                <div className="mt-1 text-sm font-extrabold text-white">
                  {t('골프존 시티골프 3호점 청두점')}
                </div>
                <div className="mt-0.5 text-[11px] text-blue-100/90">
                  {t('중국 쓰촨성 청두 · 도심형 실내 18홀 하이브리드')}
                </div>
              </div>
              <div className="rounded-xl border border-white/15 bg-white/10 p-3">
                <div className="text-[11px] font-bold text-[#F5D687]">
                  {t('⛳ 경기 방식 (하이브리드)')}
                </div>
                <div className="mt-1 text-xs font-bold leading-relaxed text-white">
                  {t('4라운드 72홀 스트로크 · 2R 후 컷오프')}
                </div>
                <div className="mt-0.5 text-[11px] text-blue-100/90">
                  {t('티샷·롱게임은 스크린(투비전NX+), 어프로치·퍼팅은 실제 그린')}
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
                  {t('주요 출전 스타 선수 (한국 대표 · 포스터 메인)')}
                </h3>
                <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-[11px] font-bold text-[#0F3573]">
                  {t('전 세계 13개국 170명 출전')}
                </span>
              </div>

              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {CHINA_OPEN_HEADLINERS.map((p) => (
                  <div key={p.name} className={`rounded-xl border p-3.5 transition ${p.accent}`}>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-extrabold text-[#0E3B2B]">🇰🇷 {title(p.name)}</span>
                      <span className="rounded-md bg-white/90 px-2 py-0.5 text-[10px] font-bold text-[#0F3573] ring-1 ring-slate-200">
                        {t(p.tour)}
                      </span>
                    </div>
                    <p className="mt-1.5 text-xs font-medium text-[#354B40]">{t(p.tag)}</p>
                  </div>
                ))}
              </div>
            </div>
            {/* 7 Headline Chinese Tour Pros */}
            <div>
              <div className="mb-2.5 flex items-center justify-between text-xs font-bold text-[#7A1515]">
                <span>{t('⭐ 주목해야 할 중국 대표 프로 스타 (7인)')}</span>
                <span className="text-[11px] font-medium text-[#5B6E64]">
                  {t('LPGA · CLPGA · 차이나투어 상금왕 총출동')}
                </span>
              </div>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                {CHINA_OPEN_CN_STARS.map((star) => {
                  const liveRow = (chinaOpenData?.leaderboard ?? []).find(
                    (r) =>
                      r.country === 'CN' &&
                      (!r.nameCn || r.nameCn === star.nameCn) &&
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
                            {t(star.tour)}
                          </span>
                        )}
                      </div>
                      <div className="mt-1.5 text-xs text-[#354B40]">
                        {liveRow && (
                          <button
                            type="button"
                            aria-haspopup="dialog"
                            className="flex min-h-10 w-full items-center justify-between gap-1 text-left font-bold underline"
                            onClick={() => open(map.get(chinaKeys.get(liveRow.playerCode)!)!)}
                          >
                            <span>{t(star.tour)}</span>
                            <span>{liveRow.rounds.join(' / ')} ›</span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </details>
          <div className="flex gap-5 text-sm font-bold underline">
            <a target="_blank" rel="noreferrer" href="https://www.golfzon-chinaopen.com/">
              {t('赛事官网')}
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
                ['board', t('战况')],
                ['schedule', t('赛程')],
                ['points', t('排名')],
                ['players', t('球员')],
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
                  <span className="block text-xs text-[#785918]">
                    {t('下一站')} · {t(upcoming[0].dates)} ›
                  </span>
                  <b>{title(upcoming[0].nameZh)}</b>
                </button>
              )}
              {activeBoards.length > 1 && (
                <select
                  aria-label={t('战况')}
                  value={selectedBoardIdx}
                  onChange={(e) => {
                    setSelectedBoardIdx(Number(e.target.value));
                    setShowAllLeaders(false);
                  }}
                  className="min-h-11 w-full rounded-xl bg-white px-2"
                >
                  {activeBoards.map((b, i) => (
                    <option key={b.id} value={i}>
                      {t(b.nameZh)}
                    </option>
                  ))}
                </select>
              )}
              {activeBoard ? (
                <div className="overflow-hidden rounded-xl bg-white text-sm">
                  <div className="space-y-1 bg-[#0E3B2B] p-4 text-white">
                    <p className="text-xs text-[#E5C16C]">
                      {activeBoard.state} · {t(activeBoard.dates)} · {t(activeBoard.statusLabel)}
                    </p>
                    <h3 className="font-bold">{title(activeBoard.nameZh)}</h3>
                    <p className="text-xs">
                      {t(activeBoard.venue)} · {t(activeBoard.purse || '')}
                    </p>
                  </div>
                  <div className="grid grid-cols-[2.4rem_1fr_3rem_3rem] gap-1 bg-emerald-50 px-3 py-2 text-xs">
                    <span>{t('순위')}</span>
                    <span>{t('선수')}</span>
                    <span>Thru</span>
                    <span>{t('합계')}</span>
                  </div>
                  {visibleLeaders.map((r, i) => (
                    <button
                      type="button"
                      aria-haspopup="dialog"
                      key={r.player + i}
                      onClick={() => open(person(r.player))}
                      className={
                        'grid w-full grid-cols-[2.4rem_1fr_3rem_3rem] gap-1 border-b border-emerald-900/10 px-3 py-3 text-left ' +
                        (keys.has(person(r.player).id) ? 'bg-amber-100' : '')
                      }
                    >
                      <b>{r.pos}</b>
                      <span>
                        {title(r.player)}
                        <small className="block">
                          {r.rounds.filter((x) => x != null).join(' / ')} {t(activeBoard.roundColLabel)}{' '}
                          {t(r.roundScore)}
                        </small>
                      </span>
                      <span>{t(r.thru)}</span>
                      <b className={scoreColorClass(r.total)}>{t(r.total)}</b>
                    </button>
                  ))}
                  {activeBoard.leaders.length > 10 && (
                    <button
                      className="min-h-11 w-full"
                      type="button"
                      onClick={() => setShowAllLeaders((v) => !v)}
                    >
                      {showAllLeaders ? t('收起') : t('查看全部') + ' ' + activeBoard.leaders.length}
                    </button>
                  )}
                </div>
              ) : (
                past && (
                  <button
                    type="button"
                    className="block w-full space-y-2 rounded-xl bg-[#0E3B2B] p-4 text-left text-sm text-white"
                    onClick={() => {
                      setEventView('PAST');
                      setView('schedule');
                    }}
                  >
                    <p className="text-xs text-[#E5C16C]">
                      {t('历届赛果')} · {t(past.dates)} ›
                    </p>
                    <b>{title(past.nameZh)}</b>
                    <p>
                      {t(past.winner || '')} {t(past.winningScore || '')}
                    </p>
                  </button>
                )
              )}
              <a
                href={tourLinks(activeTour.id)[0].href}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-10 items-center text-sm underline"
              >
                {t('공식 결과 확인')} ↗
              </a>
            </>
          )}
          {view === 'schedule' && (
            <>
              <ChannelTabs
                label="赛事时间"
                items={
                  [
                    ['UPCOMING', t('即将开赛')],
                    ['PAST', t('历届赛果')],
                  ] as const
                }
                value={eventView}
                onChange={setEventView}
              />

              <div className="grid gap-3 md:grid-cols-2">
                {!events.length && <p>{t('暂无比赛')}</p>}
                {events.map((ev) => (
                  <details key={ev.id} className="space-y-2 rounded-xl bg-white p-4 text-sm">
                    <summary className="cursor-pointer">
                      <span className="text-xs">{t(ev.dates)}</span>
                      <b className="mt-1 block">{title(ev.nameZh)}</b>
                      {ev.winner && (
                        <span className="mt-1 block font-bold text-[#785918]">
                          {t(ev.winner)} · {t(ev.winningScore || '')}
                        </span>
                      )}
                    </summary>
                    <p>
                      {t(ev.venue)} {t(ev.purse || '')}
                    </p>
                    <p>{t(ev.highlight)}</p>
                    {ev.runnerUp && <p>{t(ev.runnerUp)}</p>}
                    {ev.winner && person(ev.winner) && (
                      <button
                        type="button"
                        onClick={() => open(person(ev.winner!))}
                        className="min-h-10 underline"
                      >
                        {t('球员')} · {title(ev.winner)}
                      </button>
                    )}
                  </details>
                ))}
              </div>
            </>
          )}
          {view === 'points' && (
            <>
              <h3 className="text-sm font-bold">{title(activeTour.standingsTitle)}</h3>
              <input
                type="search"
                aria-label={t('搜索球员')}
                placeholder={t('搜索球员')}
                value={playerQuery}
                onChange={(e) => setPlayerQuery(e.target.value)}
                className="min-h-11 w-full rounded-xl border border-emerald-900/20 bg-white px-3"
              />
              {!rows.length && <p>{t('没有符合条件的球员')}</p>}
              {rows.map((r) => (
                <button
                  type="button"
                  key={r.player}
                  aria-haspopup="dialog"
                  onClick={() => open(person(r.player))}
                  className={
                    'flex w-full items-center gap-3 rounded-xl p-3 text-left text-sm ' +
                    (keys.has(person(r.player).id) ? 'bg-amber-100' : 'bg-white')
                  }
                >
                  <b>#{r.rank}</b>
                  <span className="min-w-0 flex-1">
                    <b>{title(r.player)}</b>
                    <span className="mt-1 block text-xs">{t(r.note || '')}</span>
                  </span>
                  <b className="max-w-[38%] text-right">{t(r.points)} ›</b>
                </button>
              ))}
            </>
          )}
          {view === 'players' && (
            <DirectoryList
              key={activeTour.id}
              lang={lang}
              indoor
              initialFilter={activeTour.id === 'WGTOUR' ? 'women' : 'men'}
              people={players}
              onOpen={open}
            />
          )}
        </>
      )}
      {card}
    </section>
  );
}
