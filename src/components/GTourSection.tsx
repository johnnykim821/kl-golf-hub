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
} from 'lucide-react';
import type { RankingsData, TourId } from '../types';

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
  const [selectedTourId, setSelectedTourId] = useState<TourId>('GTOUR');
  const [eventView, setEventView] = useState<'ALL' | 'PAST' | 'UPCOMING'>('ALL');
  const [selectedBoardIdx, setSelectedBoardIdx] = useState(0);
  const [showAllLeaders, setShowAllLeaders] = useState(false);

  const activeTour = koreanTours.find((t) => t.id === selectedTourId) || koreanTours[0];

  if (!activeTour) {
    return null;
  }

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
              신한투자증권 GTOUR · 롯데렌터카 WGTOUR
            </h2>
            <p className="mt-1 text-xs text-[#54685D]">
              대전 골프존조이마루 경기장에서 열리는 대한민국 공식 스크린골프 프로투어 대회 결과, 일정 및 시즌 포인트 순위
            </p>
          </div>
          <div className="rounded-xl border border-[#C59B42]/40 bg-[#FAF7EE] px-3.5 py-2.5 text-left text-xs md:text-right">
            <div className="font-bold text-[#0E3B2B]">데이터 업데이트</div>
            <div className="font-mono-num mt-0.5 text-[11px] text-[#7A5913]">{data.updatedAt}</div>
            <div className="mt-0.5 text-[10px] text-[#64786D]">GOLFZON GTOUR 공식 기록 기반</div>
          </div>
        </div>

        {/* GTOUR / WGTOUR Switcher + Filter */}
        <div className="mt-5 flex flex-col gap-3 border-t border-[#14533C]/10 pt-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap gap-2">
            {koreanTours.map((tour) => {
              const active = tour.id === activeTour.id;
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
        </div>
      </div>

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
    </section>
  );
}
