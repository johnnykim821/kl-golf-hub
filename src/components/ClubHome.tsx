import {
  Award, BookOpen, ChartNoAxesCombined, Goal, Medal,
  CalendarDays,
  ChevronDown,
  ChevronUp,
  FileText,
  Swords,
  Trophy,
  type LucideIcon,
} from 'lucide-react';

export type ClubTab = 'challenge' | 'duel' | 'report' | 'honors' | 'career' | 'growth' | 'prediction' | 'year';

export interface ClubHomeProps {
  greeting: string;
  seasonTag?: string;
  summary: string;
  booking: string;
  action: string;
  onBooking: () => void;
  teasers: Record<ClubTab, string>;
  active: ClubTab | null;
  onTab: (tab: ClubTab) => void;
}

const TABS: { key: ClubTab; label: string; Icon: LucideIcon }[] = [
  { key: 'growth', label: '成长档案', Icon: ChartNoAxesCombined },
  { key: 'prediction', label: '赛前趣味预测', Icon: Goal },
  { key: 'year', label: '赛季回忆录', Icon: BookOpen },
  { key: 'challenge', label: '每周挑战', Icon: Trophy },
  { key: 'duel', label: '历史交锋', Icon: Swords },
  { key: 'report', label: '每周战报', Icon: FileText },
  { key: 'honors', label: '本月荣誉殿堂', Icon: Award },
  { key: 'career', label: '生涯荣誉殿堂', Icon: Medal },
];

export function ClubHome({
  greeting,
  seasonTag,
  summary,
  booking,
  action,
  onBooking,
  teasers,
  active,
  onTab,
}: ClubHomeProps) {
  return (
    <section className="w-full space-y-3" aria-label="高尔夫俱乐部首页">
      <div className="rounded-2xl bg-[#0E3B2B] p-4 text-white shadow-sm sm:flex sm:items-center sm:justify-between sm:gap-4 sm:p-5">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base font-semibold tracking-tight text-white sm:text-lg">
              {greeting}
            </h2>
            {seasonTag && (
              <span className="inline-flex items-center rounded-full border border-[#E5C16C]/45 bg-[#E5C16C]/15 px-2.5 py-0.5 text-[11px] font-bold text-[#F5DC93]">
                {seasonTag}
              </span>
            )}
          </div>
          <p className="text-xs leading-relaxed text-white/80 sm:text-sm">
            {summary}
          </p>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3 sm:mt-0 sm:shrink-0 sm:justify-end sm:border-t-0 sm:pt-0">
          <div className="flex min-w-0 items-center gap-1.5 text-xs text-[#E5C16C]">
            <CalendarDays className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="break-words">{booking}</span>
          </div>
          <button
            type="button"
            onClick={onBooking}
            className="shrink-0 rounded-xl bg-[#E5C16C] px-3.5 py-2 text-xs font-semibold text-[#0E3B2B] shadow-sm transition hover:brightness-105 active:scale-[0.99] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E5C16C]"
          >
            {action}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4 lg:gap-3">
        {TABS.map(({ key, label, Icon }) => {
          const isActive = active === key;
          const Arrow = isActive ? ChevronUp : ChevronDown;

          return (
            <button
              key={key}
              type="button"
              onClick={() => onTab(key)}
              aria-expanded={isActive}
              className={`group flex min-w-0 flex-col rounded-2xl border p-2.5 text-left sm:p-3.5 shadow-sm transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0E3B2B] ${
                isActive
                  ? 'border-[#0E3B2B] bg-[#0E3B2B]/[0.04] ring-1 ring-[#0E3B2B]/20'
                  : 'border-slate-200/80 bg-white hover:border-[#0E3B2B]/40 hover:bg-slate-50/70'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <span
                  className={`inline-flex h-6 w-6 sm:h-8 sm:w-8 shrink-0 items-center justify-center rounded-xl transition ${
                    isActive
                      ? 'bg-[#0E3B2B] text-[#E5C16C]'
                      : 'bg-[#0E3B2B]/8 text-[#0E3B2B]'
                  }`}
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </span>
                <Arrow
                  className={`h-4 w-4 shrink-0 transition ${
                    isActive ? 'text-[#0E3B2B]' : 'text-slate-400'
                  }`}
                  aria-hidden="true"
                />
              </div>

              <div className="mt-1.5 min-w-0 space-y-1">
                <div
                  className={`text-sm font-semibold leading-snug ${
                    isActive ? 'text-[#0E3B2B]' : 'text-slate-900'
                  }`}
                >
                  {label}
                </div>
                <p className="break-words text-pretty text-xs leading-relaxed text-slate-600">
                  {teasers[key]}
                </p>
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}
