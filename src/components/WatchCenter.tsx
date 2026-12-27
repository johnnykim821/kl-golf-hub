import { useId, useMemo, useState } from 'react';
import { Calendar, Clock, ExternalLink, Heart, Info, Tv } from 'lucide-react';
import { ChannelTabs } from './ChannelControls';

export interface WatchEntry {
  id: string;
  category: 'today' | 'upcoming' | 'replay';
  tour: string;
  title: string;
  when: string;
  detail?: string;
  favorite?: boolean;
  links: { label: string; href: string }[];
}

type WatchCategory = WatchEntry['category'];

const PAGE_SIZE = 8;
const ALL_TOURS = '';

const CATEGORY_TABS = [
  ['today', '今日比赛'],
  ['upcoming', '即将开赛'],
  ['replay', '精彩回放'],
] as const;

const CATEGORY_LABELS: Record<WatchCategory, string> = {
  today: '今日比赛',
  upcoming: '即将开赛',
  replay: '精彩回放',
};

function isSafeHttpsUrl(href: string): boolean {
  try {
    const parsed = new URL(href.trim());
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function WatchCenter({ entries, updatedAt }: { entries: WatchEntry[]; updatedAt: string }) {
  const tourSelectId = useId();
  const [selectedCategory, setSelectedCategory] = useState<WatchCategory | null>(null);
  const [selectedTour, setSelectedTour] = useState<string>(ALL_TOURS);
  const [visibleCount, setVisibleCount] = useState<number>(PAGE_SIZE);

  const defaultCategory: WatchCategory = useMemo(
    () => (entries.some((entry) => entry.category === 'today') ? 'today' : 'upcoming'),
    [entries],
  );

  const activeCategory: WatchCategory = selectedCategory ?? defaultCategory;

  const tours = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    for (const entry of entries) {
      const tour = entry.tour.trim();
      if (tour && !seen.has(tour)) {
        seen.add(tour);
        list.push(tour);
      }
    }
    return list;
  }, [entries]);

  const activeTour =
    selectedTour === ALL_TOURS || tours.includes(selectedTour) ? selectedTour : ALL_TOURS;

  const filteredEntries = useMemo(
    () =>
      entries.filter(
        (entry) =>
          entry.category === activeCategory &&
          (activeTour === ALL_TOURS || entry.tour.trim() === activeTour),
      ),
    [entries, activeCategory, activeTour],
  );

  const visibleEntries = filteredEntries.slice(0, visibleCount);
  const remainingCount = Math.max(0, filteredEntries.length - visibleEntries.length);

  const fallbackTargets = useMemo(() => {
    if (filteredEntries.length > 0) {
      return {
        otherCategories: [] as { category: WatchCategory; count: number; clearTour: boolean }[],
        canClearTourForCurrent: false,
      };
    }

    const otherCategoriesSameTour = CATEGORY_TABS.map(([category]) => category)
      .filter((category) => category !== activeCategory)
      .map((category) => ({
        category,
        count: entries.filter(
          (entry) =>
            entry.category === category && (activeTour === ALL_TOURS || entry.tour.trim() === activeTour),
        ).length,
        clearTour: false,
      }))
      .filter((item) => item.count > 0);

    if (otherCategoriesSameTour.length > 0) {
      return {
        otherCategories: otherCategoriesSameTour,
        canClearTourForCurrent:
          activeTour !== ALL_TOURS && entries.some((entry) => entry.category === activeCategory),
      };
    }

    const otherCategoriesAllTours = CATEGORY_TABS.map(([category]) => category)
      .filter((category) => category !== activeCategory)
      .map((category) => ({
        category,
        count: entries.filter((entry) => entry.category === category).length,
        clearTour: activeTour !== ALL_TOURS,
      }))
      .filter((item) => item.count > 0);

    return {
      otherCategories: otherCategoriesAllTours,
      canClearTourForCurrent:
        activeTour !== ALL_TOURS && entries.some((entry) => entry.category === activeCategory),
    };
  }, [entries, activeCategory, activeTour, filteredEntries.length]);

  const handleCategoryChange = (next: WatchCategory) => {
    setSelectedCategory(next);
    setVisibleCount(PAGE_SIZE);
  };

  const handleTourChange = (next: string) => {
    setSelectedTour(next);
    setVisibleCount(PAGE_SIZE);
  };

  const handleJumpCategory = (category: WatchCategory, clearTour: boolean) => {
    setSelectedCategory(category);
    if (clearTour) {
      setSelectedTour(ALL_TOURS);
    }
    setVisibleCount(PAGE_SIZE);
  };

  const trimmedUpdatedAt = updatedAt.trim();

  return (
    <section
      aria-label="观赛中心"
      className="w-full max-w-full overflow-x-clip rounded-3xl border border-[#0E3B2B]/10 bg-[#F7F4EC] p-3.5 text-[#0E3B2B] sm:p-5"
    >
      <header className="space-y-2.5">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <span
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#0E3B2B] text-[#E5C16C]"
                aria-hidden="true"
              >
                <Tv className="h-4 w-4" />
              </span>
              <h2 className="min-w-0 break-words text-lg font-bold tracking-tight text-[#0E3B2B] sm:text-xl">
                观赛中心
              </h2>
            </div>
            <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 break-words text-xs text-[#0E3B2B]/75">
              <span>吉隆坡时间 MYT</span>
              {trimmedUpdatedAt ? (
                <>
                  <span aria-hidden="true">·</span>
                  <span>更新时间：{trimmedUpdatedAt}</span>
                </>
              ) : null}
            </p>
          </div>
        </div>

        <p className="flex items-start gap-2 rounded-2xl border border-[#E5C16C]/55 bg-white/85 px-3 py-2 text-xs leading-relaxed text-[#0E3B2B]/85">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#0E3B2B]" aria-hidden="true" />
          <span className="min-w-0 flex-1 break-words">
            播放受地区和订阅限制，具体直播以平台排期为准。
          </span>
        </p>
      </header>

      <div className="mt-3.5 flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0 max-w-full">
          <ChannelTabs
            label="观赛栏目"
            items={CATEGORY_TABS}
            value={activeCategory}
            onChange={handleCategoryChange}
          />
        </div>

        <div className="flex w-full min-w-0 items-center gap-2 sm:w-auto">
          <label htmlFor={tourSelectId} className="shrink-0 text-xs font-medium text-[#0E3B2B]/80">
            赛事筛选
          </label>
          <select
            id={tourSelectId}
            value={activeTour}
            onChange={(event) => handleTourChange(event.target.value)}
            className="min-w-0 flex-1 rounded-xl border border-[#0E3B2B]/20 bg-white px-3 py-2 text-xs font-medium text-[#0E3B2B] shadow-xs outline-none transition-colors focus:border-[#0E3B2B] focus-visible:ring-2 focus-visible:ring-[#E5C16C] sm:w-44 sm:flex-initial"
          >
            <option value={ALL_TOURS}>全部赛事</option>
            {tours.map((tour) => (
              <option key={tour} value={tour}>
                {tour}
              </option>
            ))}
          </select>
        </div>
      </div>

      {filteredEntries.length === 0 ? (
        <div className="mt-4 rounded-2xl border border-[#0E3B2B]/12 bg-white p-5 text-center shadow-xs">
          <div
            className="mx-auto mb-2.5 inline-flex h-10 w-10 items-center justify-center rounded-full bg-[#F7F4EC] text-[#0E3B2B]"
            aria-hidden="true"
          >
            <Calendar className="h-5 w-5" />
          </div>
          <p className="break-words text-sm font-semibold text-[#0E3B2B]">
            {activeTour !== ALL_TOURS
              ? `“${activeTour}”在${CATEGORY_LABELS[activeCategory]}暂无内容`
              : `${CATEGORY_LABELS[activeCategory]}暂无内容`}
          </p>
          <p className="mt-1 break-words text-xs text-neutral-600">
            {fallbackTargets.otherCategories.length > 0 || fallbackTargets.canClearTourForCurrent
              ? '可切换至以下有排期的栏目，或调整赛事筛选条件。'
              : '当前暂未收录相关观赛排期，请稍后再查看更新。'}
          </p>

          {fallbackTargets.otherCategories.length > 0 || fallbackTargets.canClearTourForCurrent ? (
            <div className="mt-3.5 flex flex-wrap items-center justify-center gap-2">
              {fallbackTargets.canClearTourForCurrent ? (
                <button
                  type="button"
                  onClick={() => handleTourChange(ALL_TOURS)}
                  className="max-w-full rounded-xl border border-[#0E3B2B]/20 bg-[#F7F4EC] px-3 py-2 text-xs font-semibold text-[#0E3B2B] transition-colors hover:border-[#0E3B2B]/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5C16C]"
                >
                  查看全部赛事
                </button>
              ) : null}

              {fallbackTargets.otherCategories.map((target) => (
                <button
                  key={target.category}
                  type="button"
                  onClick={() => handleJumpCategory(target.category, target.clearTour)}
                  className="max-w-full break-words rounded-xl bg-[#0E3B2B] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#0E3B2B]/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5C16C] focus-visible:ring-offset-1"
                >
                  前往{CATEGORY_LABELS[target.category]}（{target.count}）
                </button>
              ))}
            </div>
          ) : null}
        </div>
      ) : (
        <>
          <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
            {visibleEntries.map((entry) => {
              const trimmedTour = entry.tour.trim();
              const trimmedDetail = entry.detail?.trim();
              const safeLinks = entry.links.filter(
                (link) => link.label.trim().length > 0 && isSafeHttpsUrl(link.href),
              );

              return (
                <article
                  key={entry.id}
                  className="flex min-w-0 flex-col justify-between gap-3 rounded-2xl border border-[#0E3B2B]/12 bg-white p-3.5 shadow-xs transition-colors hover:border-[#0E3B2B]/25 sm:p-4"
                >
                  <div className="min-w-0 space-y-2">
                    {trimmedTour || entry.favorite ? (
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        {trimmedTour ? (
                          <span className="max-w-full break-words rounded-full bg-[#0E3B2B]/8 px-2.5 py-0.5 text-[11px] font-semibold text-[#0E3B2B]">
                            {trimmedTour}
                          </span>
                        ) : (
                          <span />
                        )}
                        {entry.favorite ? (
                          <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[#E5C16C] bg-[#E5C16C]/20 px-2 py-0.5 text-[11px] font-semibold text-[#0E3B2B]">
                            <Heart className="h-3 w-3 fill-[#0E3B2B]" aria-hidden="true" />
                            已关注
                          </span>
                        ) : null}
                      </div>
                    ) : null}

                    <h3 className="break-words text-sm font-bold leading-snug text-[#0E3B2B] sm:text-base">
                      {entry.title}
                    </h3>

                    <p className="flex items-start gap-1.5 text-xs text-[#0E3B2B]/75">
                      <Clock
                        className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#0E3B2B]/70"
                        aria-hidden="true"
                      />
                      <span className="min-w-0 flex-1 break-words">{entry.when}</span>
                    </p>

                    {trimmedDetail ? (
                      <p className="line-clamp-2 break-words text-xs leading-relaxed text-neutral-600">
                        {trimmedDetail}
                      </p>
                    ) : null}
                  </div>

                  <div className="border-t border-[#0E3B2B]/8 pt-2.5">
                    {safeLinks.length > 0 ? (
                      <div className="flex flex-wrap gap-2">
                        {safeLinks.map((link, index) => (
                          <a
                            key={`${link.href}-${index}`}
                            href={link.href.trim()}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex max-w-full items-center gap-1.5 rounded-xl bg-[#0E3B2B] px-3 py-1.5 text-left text-xs font-semibold text-white transition-colors hover:bg-[#0E3B2B]/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5C16C] focus-visible:ring-offset-1"
                          >
                            <span className="min-w-0 break-words whitespace-normal">{link.label}</span>
                            <ExternalLink
                              className="h-3.5 w-3.5 shrink-0 text-[#E5C16C]"
                              aria-hidden="true"
                            />
                          </a>
                        ))}
                      </div>
                    ) : (
                      <p className="text-xs text-neutral-500">暂无观赛链接</p>
                    )}
                  </div>
                </article>
              );
            })}
          </div>

          {remainingCount > 0 ? (
            <div className="mt-4 flex justify-center">
              <button
                type="button"
                onClick={() => setVisibleCount((count) => count + PAGE_SIZE)}
                className="w-full max-w-xs rounded-xl border border-[#0E3B2B]/20 bg-white px-4 py-2.5 text-xs font-semibold text-[#0E3B2B] shadow-xs transition-colors hover:border-[#0E3B2B] hover:bg-[#0E3B2B] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5C16C]"
              >
                加载更多（剩余 {remainingCount} 条）
              </button>
            </div>
          ) : null}
        </>
      )}
    </section>
  );
}
