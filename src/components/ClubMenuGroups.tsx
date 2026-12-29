import { Badge, useNotices } from '../hooks/useNotices';
import { ChevronRight, type LucideIcon } from 'lucide-react';

export type Group = [string, string[]];

// Every club tool lives in either the grid or its overflow menu.
export const defaults = ['score', 'trends', 'leaderboard', 'range', 'duel', 'prediction', 'trophies', 'report'];
export const clubTools = [...defaults, 'growth', 'challenge'];

export function clubMenu(selected: string[]): Group[] {
  return [['', clubTools.filter(id => !selected.includes(id))]];
}

export const moreMenu: Group[] = [
  ['球场与攻略', ['courses', 'bukit-jalil']],
  ['休闲娱乐', ['game']],
];

export function ClubMenuGroups({
  groups,
  tools,
  compact,
  open,
}: {
  groups: Group[];
  tools: Record<string, [string, LucideIcon]>;
  compact: boolean;
  open: (id: string) => void;
}) {
  const {unread} = useNotices();
  return (
    <div
      className={
        compact
          ? 'grid w-full items-start grid-cols-1 gap-2'
          : 'grid w-full items-start grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4'
      }
    >
      {groups.map(([title, ids]) => (
        <section
          key={title}
          className={
            compact
              ? 'min-w-0 rounded-xl border border-[#0E3B2B]/15 bg-white px-1.5 pt-2 pb-1.5'
              : 'min-w-0 rounded-xl border border-[#0E3B2B]/15 bg-white'
          }
        >
          {title && <h3
            className={
              compact
                ? 'px-2 pb-1 text-xs font-semibold tracking-wide text-[#85601C]'
                : 'px-3.5 pt-3 pb-1.5 text-xs font-semibold tracking-wide text-[#85601C]'
            }
          >
            {title}
          </h3>}

          <ul className={compact ? 'grid grid-flow-col auto-cols-fr' : 'divide-y divide-[#0E3B2B]/10'}>
            {ids.map((id) => {
              const entry = tools[id];
              if (!entry) return null;
              const [label, Icon] = entry;

              return (
                <li key={id} className={compact ? 'min-w-0' : 'group/row min-w-0'}>
                  <button
                    type="button"
                    onClick={() => open(id)}
                    className={
                      compact
                        ? 'flex min-h-14 w-full min-w-0 cursor-pointer flex-col items-center justify-center gap-1 rounded-lg py-2 text-center text-[13px] leading-snug font-semibold text-[#0E3B2B] transition-colors hover:bg-[#0E3B2B]/5 active:bg-[#0E3B2B]/10 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#0E3B2B]'
                        : 'group/btn flex min-h-[44px] w-full min-w-0 cursor-pointer items-center gap-2.5 px-3.5 py-2.5 text-left text-sm leading-snug font-medium text-[#0E3B2B] transition-colors hover:bg-[#0E3B2B]/5 active:bg-[#0E3B2B]/10 group-last/row:rounded-b-[11px] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#0E3B2B]'
                    }
                  >
                    <Icon
                      className={
                        compact ? 'size-5 shrink-0 text-[#0E3B2B]' : 'size-4 shrink-0 text-[#0E3B2B]/80'
                      }
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                    <span className={compact ? 'break-words' : 'min-w-0 flex-1 [overflow-wrap:anywhere]'}>
                      {label}<Badge dot={unread((compact ? 'squad.' : 'more.')+id)} />
                    </span>
                    {!compact && (
                      <ChevronRight
                        className="size-4 shrink-0 text-[#0E3B2B]/40 transition-transform group-hover/btn:translate-x-0.5 group-hover/btn:text-[#0E3B2B]/70"
                        strokeWidth={1.5}
                        aria-hidden="true"
                      />
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
