import {
  ArrowUpRight,
  Clapperboard,
  PlayCircle,
  RotateCcw,
  Youtube,
  type LucideIcon,
} from 'lucide-react';

type WatchLinkKind = 'watch' | 'youtube' | 'replay' | 'highlights';

export interface WatchLinkItem {
  label: string;
  href: string;
  kind: WatchLinkKind;
}

export interface WatchLinksProps {
  links: WatchLinkItem[];
  note: string;
  children?: React.ReactNode;
}

const KIND_ICON: Record<WatchLinkKind, LucideIcon> = {
  watch: PlayCircle,
  youtube: Youtube,
  replay: RotateCcw,
  highlights: Clapperboard,
};

export function WatchLinks({ links, note, children }: WatchLinksProps) {
  return (
    <section
      aria-label="观赛入口"
      className="rounded-2xl border border-[#0E3B2B]/15 bg-white p-3.5 shadow-xs sm:px-4 sm:py-3"
    >
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
        <div className="flex items-center gap-2 shrink-0">
          <span
            aria-hidden="true"
            className="h-2 w-2 rounded-full bg-[#E5C16C]"
          />
          <h2 className="text-sm font-semibold tracking-tight text-[#0E3B2B]">
            观赛入口
          </h2>
        </div>

        <nav aria-label="观赛平台链接" className="min-w-0 flex-1">
          <ul className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center sm:justify-end">
            {links.map((link) => {
              const Icon = KIND_ICON[link.kind];

              return (
                <li key={`${link.kind}-${link.href}-${link.label}`} className="min-w-0">
                  <a
                    href={link.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="group flex min-h-10 w-full items-center justify-between gap-1 rounded-xl border border-[#0E3B2B]/15 bg-[#0E3B2B]/[0.03] px-2 py-2 text-xs sm:px-3 font-medium text-[#0E3B2B] transition-colors hover:border-[#0E3B2B]/35 hover:bg-[#0E3B2B] hover:text-[#E5C16C] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5C16C] focus-visible:ring-offset-2 focus-visible:ring-offset-white sm:w-auto sm:justify-center"
                  >
                    <span className="flex min-w-0 items-center gap-1">
                      <Icon
                        aria-hidden="true"
                        className="h-4 w-4 shrink-0 text-[#0E3B2B] transition-colors group-hover:text-[#E5C16C]"
                      />
                      <span className="break-words leading-snug">{link.label}</span>
                    </span>
                    <ArrowUpRight
                      aria-hidden="true"
                      className="h-3.5 w-3.5 shrink-0 text-[#0E3B2B]/65 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[#E5C16C]"
                    />
                  </a>
                </li>
              );
            })}
          </ul>
        </nav>
      </div>

      {children}
      {note ? (
        <p className="mt-2.5 border-t border-[#0E3B2B]/10 pt-2 text-xs leading-relaxed text-[#0E3B2B]/75">
          {note}
        </p>
      ) : null}
    </section>
  );
}
