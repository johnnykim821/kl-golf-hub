import { useMemo, useState } from 'react';
import {
  ExternalLink,
  Search,
  Sparkles,
  RefreshCw,
  Trophy,
  Wrench,
  User,
  Globe,
} from 'lucide-react';
import type { NewsCategory, NewsData } from '../types';

interface NewsSectionProps {
  data: NewsData;
}

const CATEGORIES: { id: NewsCategory; label: string }[] = [
  { id: 'ALL', label: '全部速报' },
  { id: 'DP_WORLD', label: 'DP 欧巡赛' },
  { id: 'PGA', label: 'PGA 巡回赛' },
  { id: 'LPGA', label: 'LPGA 女子美巡' },
  { id: 'PLAYERS', label: '球星动态' },
  { id: 'GEAR', label: '球具评测' },
];

const CATEGORY_META: Record<
  Exclude<NewsCategory, 'ALL'>,
  { label: string; bg: string; text: string; icon: typeof Trophy }
> = {
  DP_WORLD: {
    label: 'DP 欧巡赛',
    bg: 'bg-[#0E3B2B]/10 border-[#0E3B2B]/20',
    text: 'text-[#0E3B2B]',
    icon: Globe,
  },
  PGA: {
    label: 'PGA 巡回赛',
    bg: 'bg-sky-900/10 border-sky-900/20',
    text: 'text-sky-900',
    icon: Trophy,
  },
  LPGA: {
    label: 'LPGA',
    bg: 'bg-rose-900/10 border-rose-900/20',
    text: 'text-rose-900',
    icon: Trophy,
  },
  PLAYERS: {
    label: '球星动态',
    bg: 'bg-amber-900/10 border-amber-800/20',
    text: 'text-amber-900',
    icon: User,
  },
  GEAR: {
    label: '球具评测',
    bg: 'bg-emerald-900/10 border-emerald-800/25',
    text: 'text-emerald-900',
    icon: Wrench,
  },
};

export function NewsSection({ data }: NewsSectionProps) {
  const [selectedCategory, setSelectedCategory] = useState<NewsCategory>('ALL');
  const [query, setQuery] = useState('');

  const filteredItems = useMemo(() => {
    return data.items.filter((item) => {
      const matchCat = selectedCategory === 'ALL' || item.category === selectedCategory;
      const q = query.trim().toLowerCase();
      if (!q) return matchCat;
      const haystack = `${item.titleZh} ${item.titleEn} ${item.summaryZh} ${item.tags.join(' ')}`.toLowerCase();
      return matchCat && haystack.includes(q);
    });
  }, [data.items, selectedCategory, query]);

  const featured = filteredItems[0];
  const rest = filteredItems.slice(1);

  return (
    <section className="space-y-6">
      {/* Status & Filter Header */}
      <div className="rounded-2xl border border-[#14533C]/15 bg-white p-5 shadow-sm">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full bg-[#E8F0EC] px-3 py-1 text-xs font-medium text-[#0E3B2B]">
              <RefreshCw className="h-3.5 w-3.5" />
              <span>每日自动更新 · 最近同步：{data.updatedAt}</span>
            </div>
            <h2 className="mt-2 text-2xl font-bold tracking-tight text-[#0E3B2B]">
              全球高球每日速报
            </h2>
            <p className="mt-1 text-sm text-[#4B5E54]">
              覆盖欧巡赛（DP World Tour）、PGA、LPGA、球星与最新球具科技 · 由 {data.updatedBy} 整理
            </p>
          </div>

          <div className="relative w-full md:w-72">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64786D]" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="搜索球员、赛事、球具品牌..."
              className="w-full rounded-xl border border-[#14533C]/20 bg-[#F9F8F3] py-2 pl-9 pr-3 text-sm text-[#18241E] placeholder-[#7C8E84] focus:border-[#14533C] focus:bg-white focus:outline-none"
            />
          </div>
        </div>

        {/* Category Pills */}
        <div className="mt-4 flex flex-wrap gap-2 border-t border-[#14533C]/10 pt-4">
          {CATEGORIES.map((cat) => {
            const active = selectedCategory === cat.id;
            return (
              <button
                key={cat.id}
                onClick={() => setSelectedCategory(cat.id)}
                className={`cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all ${
                  active
                    ? 'bg-[#0E3B2B] text-[#F6F4EC] shadow-sm'
                    : 'bg-[#F4F2EA] text-[#35493E] hover:bg-[#E8F0EC] hover:text-[#0E3B2B]'
                }`}
              >
                {cat.label}
              </button>
            );
          })}
        </div>
      </div>

      {filteredItems.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#14533C]/25 bg-white/80 p-10 text-center text-sm text-[#586C61]">
          没有找到匹配的高尔夫资讯，换个关键词试试吧。
        </div>
      ) : (
        <>
          {/* Featured Top Story */}
          {featured && (
            <article className="relative overflow-hidden rounded-2xl border border-[#C59B42]/40 bg-gradient-to-br from-[#0E3B2B] via-[#134A36] to-[#0B2D21] p-6 text-[#F6F4EC] shadow-md md:p-8">
              <div className="pointer-events-none absolute -right-12 -top-12 h-48 w-48 rounded-full bg-[#C59B42]/15 blur-2xl" />
              <div className="relative z-10 flex flex-wrap items-center gap-2 text-xs">
                <span className="rounded-full bg-[#C59B42] px-2.5 py-0.5 font-bold text-[#0E3B2B]">
                  今日头条
                </span>
                <span className="rounded-full bg-white/15 px-2.5 py-0.5 font-medium text-[#F6F4EC]">
                  {CATEGORY_META[featured.category].label}
                </span>
                <span className="font-mono-num text-[#CBE0D4]">{featured.publishedAt}</span>
                <span className="text-[#A8C6B6]">· {featured.source}</span>
              </div>

              <h3 className="relative z-10 mt-3 text-2xl font-bold leading-snug text-white md:text-3xl">
                {featured.titleZh}
              </h3>
              <p className="relative z-10 mt-1 text-xs font-medium tracking-wide text-[#B4D0C0]">
                {featured.titleEn}
              </p>

              <p className="relative z-10 mt-4 max-w-4xl text-sm leading-relaxed text-[#E6EFEA] md:text-base">
                {featured.summaryZh}
              </p>

              <div className="relative z-10 mt-5 rounded-xl border border-[#C59B42]/35 bg-black/20 p-4 backdrop-blur-xs">
                <div className="flex items-start gap-2.5">
                  <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-[#E5C16C]" />
                  <p className="text-sm leading-relaxed text-[#F7EDD4]">
                    {featured.keyTakeaway}
                  </p>
                </div>
              </div>

              <div className="relative z-10 mt-5 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap gap-2">
                  {featured.tags.map((tag) => (
                    <span
                      key={tag}
                      className="rounded-md bg-white/10 px-2.5 py-1 text-xs text-[#D5E6DC]"
                    >
                      #{tag}
                    </span>
                  ))}
                </div>
                <a
                  href={featured.url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#C59B42] px-3.5 py-2 text-xs font-bold text-[#0E3B2B] transition hover:bg-[#D7AE57]"
                >
                  阅读英文原报道
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </div>
            </article>
          )}

          {/* Grid for Remaining News */}
          <div className="grid gap-5 md:grid-cols-2">
            {rest.map((item) => {
              const meta = CATEGORY_META[item.category];
              const Icon = meta.icon;
              return (
                <article
                  key={item.id}
                  className="flex flex-col justify-between rounded-2xl border border-[#14533C]/12 bg-white p-5 shadow-xs transition hover:-translate-y-0.5 hover:border-[#14533C]/30 hover:shadow-md"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${meta.bg} ${meta.text}`}
                      >
                        <Icon className="h-3 w-3" />
                        {meta.label}
                      </span>
                      <span className="font-mono-num text-xs text-[#6B7E73]">
                        {item.publishedAt} · {item.source}
                      </span>
                    </div>

                    <h3 className="mt-3 text-lg font-bold leading-snug text-[#14251D]">
                      {item.titleZh}
                    </h3>
                    <p className="mt-1 text-xs text-[#6F8278]">{item.titleEn}</p>

                    <p className="mt-3 text-sm leading-relaxed text-[#35483E]">
                      {item.summaryZh}
                    </p>

                    <div className="mt-4 rounded-xl border-l-3 border-[#C59B42] bg-[#FAF7EE] px-3.5 py-2.5">
                      <p className="text-xs leading-relaxed text-[#5C491D]">
                        {item.keyTakeaway}
                      </p>
                    </div>
                  </div>

                  <div className="mt-4 flex items-center justify-between border-t border-[#14533C]/10 pt-3">
                    <div className="flex flex-wrap gap-1.5">
                      {item.tags.map((tag) => (
                        <span
                          key={tag}
                          className="rounded bg-[#F2F4F1] px-2 py-0.5 text-[11px] text-[#4C6156]"
                        >
                          #{tag}
                        </span>
                      ))}
                    </div>
                    <a
                      href={item.url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-[#14533C] hover:underline"
                    >
                      原文
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                </article>
              );
            })}
          </div>
        </>
      )}
    </section>
  );
}
