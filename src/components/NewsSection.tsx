import { useFollows } from './FollowProvider';
import type { RankingsData } from '../types';
import { followedPeople, relevance } from '../services/tourDirectory';
import { Magazine } from './Magazine';
import { useMemo, useRef, useState } from 'react';
import { Clock, ExternalLink, Search, Sparkles, X } from 'lucide-react';
import { ChannelDialog, ChannelTabs } from './ChannelControls';
import type { NewsCategory, NewsData, NewsItem } from '../types';

const CATEGORY_ITEMS: readonly (readonly [NewsCategory, string])[] = [
  ['ALL', '全部'],
  ['PGA', 'PGA'],
  ['LPGA', 'LPGA'],
  ['DP_WORLD', '欧巡'],
  ['PLAYERS', '球星'],
  ['GEAR', '球具'],
] as const;

const CATEGORY_LABELS: Record<NewsCategory, string> = {
  ALL: '全部',
  PGA: 'PGA',
  LPGA: 'LPGA',
  DP_WORLD: '欧巡',
  PLAYERS: '球星',
  GEAR: '球具',
};

const BATCH_SIZE = 8;

export function NewsSection({ data, rankings }: { data: NewsData; rankings?: RankingsData }) {
  const [filters, setFilters] = useState(false);
  const headlines = useRef<HTMLElement>(null);
  const jump = () => headlines.current?.scrollIntoView({ block: 'start' });
  const { keys } = useFollows();
  const related = useMemo(() => {
    if (!keys.size || !rankings) return new Map<string, number>();
    const people = followedPeople(rankings, keys);
    return new Map(data.items.map((item) => [item.id, relevance(item, people)]));
  }, [data, keys, rankings]);
  const [category, setCategory] = useState<NewsCategory>('ALL');
  const [query, setQuery] = useState('');
  const [visibleCount, setVisibleCount] = useState(BATCH_SIZE);
  const [selectedItem, setSelectedItem] = useState<NewsItem | null>(null);

  const normalizedQuery = query.trim().toLowerCase();

  const filteredItems = useMemo(() => {
    return data.items
      .filter((item) => {
        if (category !== 'ALL' && item.category !== category) {
          return false;
        }
        if (!normalizedQuery) {
          return true;
        }
        return (
          item.titleZh.toLowerCase().includes(normalizedQuery) ||
          item.titleEn.toLowerCase().includes(normalizedQuery) ||
          item.summaryZh.toLowerCase().includes(normalizedQuery) ||
          item.detailsZh?.some(p => p.toLowerCase().includes(normalizedQuery)) ||
          item.tags.some((tag) => tag.toLowerCase().includes(normalizedQuery))
        );
      })
      .sort((a, b) => (related.get(b.id) ?? 0) - (related.get(a.id) ?? 0));
  }, [data.items, category, normalizedQuery, related]);

  const headlineItem = filteredItems[0] ?? null;
  const listItems = filteredItems.slice(1, visibleCount);
  const hasMore = visibleCount < filteredItems.length;

  const handleCategoryChange = (nextCategory: NewsCategory) => {
    setCategory(nextCategory);
    setVisibleCount(BATCH_SIZE);
    jump();
  };

  const handleQueryChange = (nextQuery: string) => {
    setQuery(nextQuery);
    setVisibleCount(BATCH_SIZE);
  };

  return (
    <section
      aria-label="高尔夫杂志与今日速报"
      className="mx-auto w-full max-w-4xl min-w-0 text-[#0E3B2B] [overflow-wrap:anywhere]"
    >
      <Magazine>
      <header ref={headlines} className="scroll-mt-28 flex flex-wrap items-center justify-between gap-1 sm:mb-2">
        <h2 className="sr-only">今日速报</h2>
        <span className="flex items-center gap-1 text-[11px] text-[#52695D] sm:text-xs">
          <Clock size={13} aria-hidden="true" />
          更新于 {data.updatedAt}
        </span>
        <button type="button" aria-expanded={filters} onClick={()=>setFilters(v=>!v)}
          className="flex min-h-11 items-center gap-1 text-xs font-semibold sm:hidden">
          <Search size={14} aria-hidden="true" />
          {filters ? '收起筛选' : query || category !== 'ALL' ? '已筛选' : '搜索与筛选'}
        </button>
      </header>
      <div className={filters ? 'mb-2' : 'mb-2 max-sm:hidden'}>
        <div className="relative flex items-center">
          <Search className="pointer-events-none absolute left-3 h-4 w-4 text-[#0E3B2B]/50" />
          <input
            type="search"
            value={query}
            onChange={(e) => handleQueryChange(e.target.value)}
            placeholder="搜索标题、摘要或标签..."
            aria-label="搜索新闻"
            className="w-full min-w-0 rounded-xl border border-[#0E3B2B]/15 bg-white/80 py-2 pr-9 pl-9 text-base text-[#0E3B2B] placeholder:text-[#0E3B2B]/45 focus:border-[#0E3B2B] focus:outline-none"
          />
          {query ? (
            <button
              type="button"
              onClick={() => handleQueryChange('')}
              aria-label="清空搜索"
              className="absolute right-2 inline-flex h-7 w-7 items-center justify-center rounded-full text-[#0E3B2B]/55 hover:bg-[#0E3B2B]/10 hover:text-[#0E3B2B]"
            >
              <X className="h-4 w-4" />
            </button>
          ) : null}
        </div>
      </div>

      <div className={'sticky top-[var(--site-header-height,57px)] z-10 -mx-3 bg-[#F6F4EC]/95 px-3 py-2 backdrop-blur-xs sm:-mx-5 sm:px-5' + (filters ? '' : ' max-sm:hidden')}>
        <ChannelTabs
          label="新闻分类"
          items={CATEGORY_ITEMS}
          value={category}
          onChange={handleCategoryChange}
        />
      </div>

      {filteredItems.length === 0 ? (
        <div className="mt-4 rounded-2xl border border-[#0E3B2B]/12 bg-white/60 px-4 py-10 text-center text-sm text-[#0E3B2B]/65">
          暂无匹配的新闻条目
        </div>
      ) : (
        <div className="space-y-3 sm:mt-2">
          {headlineItem ? (
            <article className="min-w-0 overflow-hidden rounded-2xl bg-[#0E3B2B] text-[#F6F4EC] shadow-md">
              <button
                type="button"
                onClick={() => setSelectedItem(headlineItem)}
                className="block w-full min-w-0 p-4 text-left transition-opacity hover:opacity-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E5C16C] sm:p-5"
              >
                <div className="mb-2 flex flex-wrap items-center gap-2 text-xs">
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#E5C16C] px-2 py-0.5 font-semibold text-[#0E3B2B]">
                    <Sparkles className="h-3 w-3" />
                    {related.get(headlineItem.id) ? '♥ 我的关注' : '头条'}
                  </span>
                  <span className="rounded-full border border-[#E5C16C]/40 px-2 py-0.5 text-[#E5C16C]">
                    {CATEGORY_LABELS[headlineItem.category]}
                  </span>
                  <span className="text-[#F6F4EC]/70">
                    {headlineItem.source} · {headlineItem.publishedAt}
                  </span>
                </div>
                <h2 className="break-words text-lg font-bold leading-snug text-[#F6F4EC] sm:text-xl">
                  {headlineItem.titleZh}
                </h2>
                <p className="mt-2 line-clamp-2 break-words text-sm leading-relaxed text-[#F6F4EC]/85">
                  {headlineItem.summaryZh}
                </p>
              </button>
            </article>
          ) : null}

          {listItems.length > 0 ? (
            <ul className="divide-y divide-[#0E3B2B]/10 overflow-hidden rounded-2xl border border-[#0E3B2B]/12 bg-white/75">
              {listItems.map((item) => (
                <li key={item.id} className="min-w-0">
                  <button
                    type="button"
                    onClick={() => setSelectedItem(item)}
                    className="block w-full min-w-0 px-4 py-3 text-left transition-colors hover:bg-[#0E3B2B]/5 focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[#0E3B2B]"
                  >
                    <div className="mb-1 flex flex-wrap items-center gap-1.5 text-xs text-[#0E3B2B]/65">
                      <span className="rounded-md bg-[#0E3B2B]/8 px-1.5 py-0.5 font-medium text-[#0E3B2B]">
                        {CATEGORY_LABELS[item.category]}
                      </span>
                      <span className="truncate">
                        {related.get(item.id) ? '♥ 我的关注 · ' : ''}
                        {item.source}
                      </span>
                      <span>·</span>
                      <span className="shrink-0">{item.publishedAt}</span>
                    </div>
                    <h3 className="break-words text-sm font-semibold leading-snug text-[#0E3B2B] sm:text-base">
                      {item.titleZh}
                    </h3>
                    <p className="mt-1 line-clamp-2 break-words text-xs leading-relaxed text-[#0E3B2B]/75 sm:text-sm">
                      {item.summaryZh}
                    </p>
                  </button>
                </li>
              ))}
            </ul>
          ) : null}

          {hasMore ? (
            <div className="pt-1 text-center">
              <button
                type="button"
                onClick={() => setVisibleCount((prev) => prev + BATCH_SIZE)}
                className="inline-flex items-center justify-center rounded-xl border border-[#0E3B2B]/20 bg-[#F6F4EC] px-4 py-2 text-xs font-semibold text-[#0E3B2B] transition-colors hover:bg-[#0E3B2B] hover:text-[#F6F4EC]"
              >
                加载更多（剩余 {filteredItems.length - visibleCount} 条）
              </button>
            </div>
          ) : null}
        </div>
      )}

      {selectedItem ? (
        <ChannelDialog title="速报详情" onClose={() => setSelectedItem(null)}>
          <div className="space-y-4 text-sm text-[#0E3B2B]">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#0E3B2B]/70">
              <span className="rounded-full bg-[#0E3B2B] px-2.5 py-0.5 font-medium text-[#E5C16C]">
                {CATEGORY_LABELS[selectedItem.category]}
              </span>
              <span>{selectedItem.source}</span>
              <span>·</span>
              <span>{selectedItem.publishedAt}</span>
            </div>

            <h2 className="text-xl font-bold leading-snug">{selectedItem.titleZh}</h2>
            {selectedItem.titleEn ? (
              <p className="break-words text-xs font-medium text-[#0E3B2B]/65 sm:text-sm">
                {selectedItem.titleEn}
              </p>
            ) : null}

            <div className="space-y-1.5">
              <h3 className="text-xs font-semibold tracking-wide text-[#0E3B2B]/60">摘要</h3>
              <p className="break-words leading-relaxed text-[#0E3B2B]/90">{selectedItem.summaryZh}</p>
            </div>

            {selectedItem.detailsZh?.length ? (
              <section className="space-y-3 border-t border-[#0E3B2B]/10 pt-4">
                <h3 className="text-xs font-semibold tracking-wide text-[#0E3B2B]/60">报道详读</h3>
                {selectedItem.detailsZh.map((paragraph, i) => (
                  <p key={i} className="text-base leading-8">{paragraph}</p>
                ))}
              </section>
            ) : null}

            {selectedItem.keyTakeaway ? (
              <div className="rounded-xl border border-[#E5C16C]/50 bg-[#E5C16C]/15 p-3">
                <h3 className="mb-1 text-xs font-semibold text-[#0E3B2B]">核心看点</h3>
                <p className="break-words text-sm leading-relaxed text-[#0E3B2B]/90">
                  {selectedItem.keyTakeaway}
                </p>
              </div>
            ) : null}

            {selectedItem.tags.length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {selectedItem.tags.map((tag) => (
                  <span
                    key={tag}
                    className="rounded-full border border-[#0E3B2B]/15 bg-white/80 px-2.5 py-0.5 text-xs text-[#0E3B2B]/80"
                  >
                    #{tag}
                  </span>
                ))}
              </div>
            ) : null}

            <div className="pt-2">
              <a
                href={selectedItem.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#0E3B2B] px-4 py-2 text-xs font-semibold text-[#F6F4EC] transition-opacity hover:opacity-90"
              >
                <span>查看原文</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>
          </div>
        </ChannelDialog>
      ) : null}
      </Magazine>
    </section>
  );
}
