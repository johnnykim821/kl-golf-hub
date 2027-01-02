import { useId } from 'react';
import { LayoutGrid } from 'lucide-react';
import type { Shortcut } from './ClubShortcuts';

export function ShortcutPicker({
  home,
  more,
  selected,
  onPick,
}: {
  home: Shortcut[];
  more: Shortcut[];
  selected: string | null;
  onPick: (id: string) => void;
}) {
  const homeHeadingId = useId();
  const moreHeadingId = useId();

  const selectedHome = selected
    ? (home.find((item) => item.id === selected) ?? null)
    : null;
  const selectedMore =
    selected && !selectedHome
      ? (more.find((item) => item.id === selected) ?? null)
      : null;
  const hasSelection = selectedHome !== null || selectedMore !== null;

  const hintText = selectedMore
    ? `已选 ${selectedMore.label}，点首页位置交换`
    : selectedHome
      ? `已选 ${selectedHome.label}，点另一项交换`
      : '点两项交换位置，点同一项取消选择';

  const renderItem = (item: Shortcut, inGrid: boolean) => {
    const Icon = item.icon;
    const isSelected = selected === item.id;

    return (
      <button
        key={item.id}
        type="button"
        aria-pressed={isSelected}
        onClick={() => onPick(item.id)}
        className={`relative flex w-full cursor-pointer items-center rounded-xl border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C59B42] active:scale-[0.98] ${
          inGrid ? 'min-h-14 flex-col justify-center gap-1 px-1 py-1' : 'min-h-12 justify-center gap-2 px-1 py-2'
        } ${
          isSelected
            ? 'border-[#C59B42] bg-[#0E3B2B] text-white shadow-sm ring-2 ring-[#C59B42]/45'
            : (inGrid ? selectedMore : selectedHome)
              ? 'border-[#C59B42]/65 bg-[#C59B42]/[0.05] text-[#0E3B2B] hover:border-[#C59B42] hover:bg-[#C59B42]/12'
              : 'border-[#0E3B2B]/15 bg-white text-[#0E3B2B] shadow-[0_1px_2px_rgba(14,59,43,0.04)] hover:border-[#C59B42]/70'
        }`}
      >
        {isSelected ? (
          <span
            aria-hidden="true"
            className="absolute top-1.5 right-1.5 h-1.5 w-1.5 rounded-full bg-[#C59B42]"
          />
        ) : null}
        <span
          aria-hidden="true"
          className={`flex h-7 w-7 items-center justify-center rounded-lg ${
            isSelected
              ? 'bg-[#C59B42]/20 text-[#C59B42]'
              : 'bg-[#0E3B2B]/[0.06] text-[#0E3B2B]'
          }`}
        >
          <Icon className="h-[18px] w-[18px]" strokeWidth={2} />
        </span>
        <span
          className={`whitespace-nowrap text-xs leading-4 ${
            isSelected ? 'font-semibold text-white' : 'font-medium'
          }`}
        >
          {item.label}
        </span>
      </button>
    );
  };

  return (
    <div className="w-full space-y-2 bg-white text-[#0E3B2B]">
      <p
        role="status"
        aria-live="polite"
        className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs leading-4 transition-colors ${
          hasSelection
            ? 'border-[#C59B42]/60 bg-[#C59B42]/12 font-medium text-[#0E3B2B]'
            : 'border-[#0E3B2B]/12 bg-[#0E3B2B]/[0.04] text-[#0E3B2B]/80'
        }`}
      >
        <span
          aria-hidden="true"
          className={`h-1.5 w-1.5 shrink-0 rounded-full ${
            hasSelection ? 'bg-[#C59B42]' : 'bg-[#0E3B2B]/45'
          }`}
        />
        <span>{hintText}</span>
      </p>

      <section aria-labelledby={homeHeadingId} className="space-y-2">
        <div className="flex items-center justify-between">
          <h3
            id={homeHeadingId}
            className="flex items-center gap-1.5 text-xs font-semibold leading-4 text-[#0E3B2B]"
          >
            <span
              aria-hidden="true"
              className="h-3 w-1 rounded-full bg-[#C59B42]"
            />
            首页常用
          </h3>
          <span className="text-[11px] leading-4 text-[#0E3B2B]/55">
            8 个位置
          </span>
        </div>

        <div className="grid grid-cols-3 gap-2">
          {home.map(item => renderItem(item, true))}

          <div
            className="flex min-h-14 w-full cursor-not-allowed select-none flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-neutral-300 bg-neutral-100 px-1 py-1 text-neutral-400"
          >
            <span
              aria-hidden="true"
              className="flex h-7 w-7 items-center justify-center rounded-lg bg-neutral-200/75 text-neutral-400"
            >
              <LayoutGrid className="h-[18px] w-[18px]" strokeWidth={2} />
            </span>
            <span className="flex items-center justify-center gap-1 whitespace-nowrap">
              <span className="text-xs font-medium leading-4 text-neutral-500">
                更多
              </span>
              <span className="rounded bg-neutral-200/90 px-1 py-0.5 text-[10px] leading-none text-neutral-500">
                固定
              </span>
            </span>
          </div>
        </div>
      </section>

      <section aria-labelledby={moreHeadingId} className="space-y-2">
        <div className="flex items-center justify-between">
          <h3
            id={moreHeadingId}
            className="flex items-center gap-1.5 text-xs font-semibold leading-4 text-[#0E3B2B]"
          >
            <span
              aria-hidden="true"
              className="h-3 w-1 rounded-full bg-[#C59B42]"
            />
            更多球友功能
          </h3>
          <span className="text-[11px] leading-4 text-[#0E3B2B]/55">
            可与首页互换
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2">
          {more.map(item => renderItem(item, false))}
        </div>
      </section>
    </div>
  );
}
