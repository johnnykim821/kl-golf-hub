import { ChevronRight, History } from 'lucide-react';

export function MagazineTop({
  cover,
  weekly,
  onOpen,
  onArchive,
  archiveCount,
}: {
  cover: {
    name: string;
    title: string;
    date: string;
    photo: string;
    issue: number;
    unread: boolean;
  };
  weekly: {
    title: string;
    label: string;
    day: string;
    photo: string;
    unread: boolean;
  }[];
  onOpen: (id: number) => void;
  onArchive: () => void;
  archiveCount: number;
}) {
  return (
    <section
      aria-label="KL FAIRWAY 高尔夫杂志顶部封面与本周精选"
      className="w-full min-w-0"
    >
      {/* Masthead */}
      <header className="mb-2 flex min-w-0 items-center justify-between gap-2 sm:mb-2.5">
        <div className="flex min-w-0 items-center gap-1.5">
          <span
            aria-hidden="true"
            className="h-2.5 w-0.5 shrink-0 rounded-full bg-[#B89235]"
          />
          <span className="truncate text-[11px] font-semibold tracking-[0.18em] text-[#0E3B2B] uppercase sm:text-xs">
            KL FAIRWAY
          </span>
        </div>
        <span
          aria-hidden="true"
          className="h-px min-w-2 flex-1 bg-[#0E3B2B]/15"
        />
        <span className="shrink-0 whitespace-nowrap text-[11px] font-medium tracking-[0.12em] text-[#0E3B2B]/90 sm:text-xs">
          高尔夫杂志
        </span>
        {archiveCount > 0 && (
          <button type="button" onClick={onArchive} aria-label={'查看往期（共'+archiveCount+'期）'}
            className="-my-2 flex min-h-10 shrink-0 items-center gap-1 pl-2 text-xs font-semibold text-[#765722]">
            <History size={14} aria-hidden="true" /> 往期 ({archiveCount})
          </button>
        )}
      </header>

      {/* Cover Banner */}
      <div className="relative overflow-hidden rounded-2xl border border-[#E5C16C]/40 bg-[#0E3B2B] shadow-sm">
        {/* Subtle depth & gold trim */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-linear-to-br from-[#144D39]/90 via-[#0E3B2B] to-[#08261B]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_84%_82%,rgba(229,193,108,0.18),transparent_58%)]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-px bg-linear-to-r from-[#E5C16C]/70 via-[#E5C16C]/25 to-transparent"
        />

        {/* Primary interactive cover area */}
        <button
          type="button"
          onClick={() => onOpen(0)}
          className="group relative block min-h-[152px] w-full cursor-pointer touch-manipulation text-left focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#E5C16C] sm:min-h-[176px] md:min-h-[196px]"
        >
          {/* A consistent frame for both cutouts and square portraits */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 right-[4%] block aspect-square w-[33%] max-w-[124px] -translate-y-1/2 overflow-hidden rounded-full bg-[#F6F4EC] ring-2 ring-[#E5C16C]/80 sm:max-w-[144px] md:max-w-[164px]"
          >
            <img
              src={cover.photo}
              alt=""
              className="h-full w-full object-cover object-top transition-transform duration-300 group-hover:scale-[1.03]"
            />
          </span>

          {/* Bottom legibility scrim for bottom-right region */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 block h-12 bg-linear-to-t from-[#072117]/80 via-[#072117]/25 to-transparent"
          />

          {/* Unread indicator on cover */}
          {cover.unread && (
            <span className="pointer-events-none absolute top-2.5 right-2.5 z-10 flex items-center">
              <span
                aria-hidden="true"
                className="block h-3 w-3 rounded-full border-2 border-white bg-[#DC2626] shadow-xs"
              />
              <span className="sr-only">未读</span>
            </span>
          )}

          {/* Left: editorial metadata & copy */}
          <span className="relative z-10 flex min-h-[152px] flex-col justify-between p-3 pr-[39%] sm:min-h-[176px] sm:p-4 sm:pr-[196px] md:min-h-[196px] md:p-5 md:pr-[228px]">
            <span className="block min-w-0">
              {/* Eyebrow tags & issue number */}
              <span className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
                <span className="text-[10px] font-semibold tracking-wider text-[#E5C16C] sm:text-xs">
                  每天一球星
                </span>
                <span
                  aria-hidden="true"
                  className="text-[10px] text-[#E5C16C]/50"
                >
                  ·
                </span>
                <span className="text-[10px] font-medium text-[#E5C16C]/95 sm:text-[11px]">
                  每日更新
                </span>
                <span className="rounded-sm border border-[#E5C16C]/35 bg-[#E5C16C]/15 px-1.5 py-0.5 text-[10px] leading-none font-medium text-[#F5DFA4] tabular-nums sm:text-[11px]">
                  第{cover.issue}期
                </span>
              </span>

              {/* Player English name */}
              <span className="mt-1.5 line-clamp-2 text-[21px] leading-tight font-bold tracking-tight text-white sm:mt-2 sm:text-xl md:text-2xl">
                {cover.name}
              </span>

              {/* Short Chinese title */}
              <span className="mt-1 line-clamp-2 text-[13px] leading-snug font-medium text-[#EAF2EE] sm:text-sm">
                {cover.title}
              </span>
            </span>

            {/* Date & read entry */}
            <span className="mt-2.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 sm:mt-3">
              <time className="text-[11px] text-[#C8DDD4] tabular-nums sm:text-xs">
                {cover.date}
              </time>
              <span className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-[#E5C16C] transition-transform duration-200 group-hover:translate-x-0.5 sm:text-xs">
                <span>阅读全文</span>
                <ChevronRight
                  aria-hidden="true"
                  className="h-3.5 w-3.5 shrink-0"
                />
              </span>
            </span>
          </span>
        </button>

      </div>

      {/* Weekly Picks Section */}
      <div className="mt-3 mb-1.5 flex items-center gap-1.5 sm:mt-4 sm:mb-2">
        <span
          aria-hidden="true"
          className="h-3 w-0.5 shrink-0 rounded-full bg-[#B89235]"
        />
        <h2 className="text-xs font-semibold tracking-wider text-[#0E3B2B] sm:text-sm">
          本周精选
        </h2>
      </div>

      <div className="grid grid-cols-3 gap-1.5 sm:gap-2.5 md:gap-3">
        {weekly.slice(0, 3).map((item, index) => (
          <button
            key={`${item.day}-${item.title}-${index}`}
            type="button"
            onClick={() => onOpen(index + 1)}
            aria-label={[item.label,item.day,item.title,item.unread && '未读'].filter(Boolean).join('，')}
            className="group relative block h-[82px] w-full min-w-0 cursor-pointer touch-manipulation overflow-hidden rounded-xl bg-[#0E3B2B] text-left shadow-xs focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0E3B2B] sm:h-[98px] md:h-[116px]"
          >
            <img
              src={item.photo}
              alt=""
              aria-hidden="true"
              className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 block bg-linear-to-t from-[#061A13]/90 via-black/45 to-black/15 transition-opacity duration-200 group-hover:from-[#061A13]/85"
            />
            {item.unread && (
              <span
                aria-hidden="true"
                className="pointer-events-none absolute top-1.5 right-1.5 z-10 block h-2.5 w-2.5 rounded-full border-2 border-white bg-[#DC2626] shadow-xs"
              />
            )}
            <span className="absolute inset-x-0 bottom-0 z-10 flex flex-col justify-end gap-0.5 p-1.5 sm:p-2.5 md:p-3">
              <span className="line-clamp-2 text-sm leading-[1.25] font-semibold text-white sm:text-xs md:text-sm">
                {item.label}
              </span>
              <span className="block truncate text-[11px] leading-tight font-medium text-[#F3D98E] sm:text-[11px] md:text-xs">
                {item.day}
              </span>
            </span>
          </button>
        ))}
      </div>
    </section>
  );
}
