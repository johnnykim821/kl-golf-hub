import { useId, useState } from 'react';
import { Award, Calendar, Flag, MessageCircle, Trophy } from 'lucide-react';

import type { NewsItem } from '../utils/clubNews';

const INITIAL_VISIBLE_COUNT = 5;
const icons = { weekly: Calendar, extra: Flag, result: Trophy, medal: Award, banter: MessageCircle };

function KindIcon({ kind }: { kind: NewsItem['kind'] }) {
  const Icon = icons[kind];
  const tint = kind === 'result' || kind === 'medal'
    ? 'bg-[#85601C]/10 text-[#85601C]' : 'bg-[#0E3B2B]/5 text-[#0E3B2B]';
  return (
    <span aria-hidden="true" className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${tint}`}>
      <Icon size={14} strokeWidth={1.75} />
    </span>
  );
}

export function ClubNews({ items, ready }: { items: NewsItem[]; ready: boolean }) {
  const headingId = useId();
  const [expanded, setExpanded] = useState(false);

  const hasMore = items.length > INITIAL_VISIBLE_COUNT;
  const hiddenCount = hasMore ? items.length - INITIAL_VISIBLE_COUNT : 0;
  const visibleItems =
    expanded || !hasMore ? items : items.slice(0, INITIAL_VISIBLE_COUNT);

  return (
    <section
      aria-labelledby={headingId}
      className="lg:col-span-2 w-full min-w-0 rounded-2xl border border-[#0E3B2B]/10 bg-white px-4 py-4 shadow-sm sm:px-6 sm:py-5"
    >
      <div className="flex items-center gap-2 border-b border-[#0E3B2B]/10 pb-3">
        <span
          aria-hidden="true"
          className="h-4 w-1 shrink-0 rounded-full bg-[#85601C]"
        />
        <h2
          id={headingId}
          className="text-base font-semibold tracking-tight text-[#0E3B2B]"
        >
          俱乐部新闻
        </h2>
      </div>

      {!ready ? (
        <p
          role="status"
          className="py-6 text-center text-sm text-[#0E3B2B]/60"
        >
          正在加载俱乐部新闻…
        </p>
      ) : items.length === 0 ? (
        <p className="py-6 text-center text-sm text-[#0E3B2B]/60">
          暂无俱乐部新闻，最新动态将在此更新。
        </p>
      ) : (
        <>
          <ul className="divide-y divide-[#0E3B2B]/10">
            {visibleItems.map((item) => {
              const trimmedDate = item.date.trim();
              const formattedDate = `${Number(trimmedDate.slice(5, 7))}月${Number(trimmedDate.slice(8))}日`;
              const detailText = item.detail.trim();

              return (
                <li
                  key={item.id}
                  className={
                    hasMore
                      ? 'flex items-start gap-3 py-3 first:pt-3.5'
                      : 'flex items-start gap-3 py-3 first:pt-3.5 last:pb-0.5'
                  }
                >
                  <KindIcon kind={item.kind} />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                      <p className="min-w-0 flex-1 text-[15px] font-semibold leading-snug text-[#0E3B2B] [overflow-wrap:anywhere]">
                        {item.title}
                      </p>
                      {formattedDate ? (
                        <time
                          dateTime={trimmedDate}
                          className="shrink-0 whitespace-nowrap text-xs font-medium tabular-nums text-[#85601C]"
                        >
                          {formattedDate}
                        </time>
                      ) : null}
                    </div>
                    {detailText ? (
                      <p className="mt-1 text-[13px] leading-relaxed text-[#0E3B2B]/70 [overflow-wrap:anywhere]">
                        {detailText}
                      </p>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>

          {hasMore ? (
            <div className="border-t border-[#0E3B2B]/10 pt-3 text-center">
              <button
                type="button"
                aria-expanded={expanded}
                onClick={() => setExpanded((prev) => !prev)}
                className="inline-flex min-h-11 cursor-pointer items-center justify-center rounded-lg px-3 py-1 text-xs font-medium text-[#85601C] transition-colors hover:bg-[#85601C]/10 hover:text-[#0E3B2B] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#85601C]"
              >
                {expanded ? '收起' : `展开其余 ${hiddenCount} 条`}
              </button>
            </div>
          ) : null}
        </>
      )}
    </section>
  );
}
