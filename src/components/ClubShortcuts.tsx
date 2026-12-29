import { Badge, useNotices } from '../hooks/useNotices';
import { useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  LayoutGrid,
  RotateCcw,
  SlidersHorizontal,
  X,
  type LucideIcon,
} from 'lucide-react';

export type Shortcut = { id: string; label: string; icon: LucideIcon };

export function ClubShortcuts({
  items,
  selected,
  defaults,
  onSave,
  onOpen,
}: {
  items: Shortcut[];
  selected: string[];
  defaults: string[];
  onSave: (ids: string[]) => void;
  onOpen: (id: string) => void;
}) {
  const {unread} = useNotices();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [draftIds, setDraftIds] = useState<string[]>(selected);

  const itemMap = useMemo(() => {
    const map = new Map<string, Shortcut>();
    for (const item of items) {
      map.set(item.id, item);
    }
    return map;
  }, [items]);

  const visibleShortcuts = useMemo(() => {
    const resolved: Shortcut[] = [];
    for (const id of selected) {
      const found = itemMap.get(id);
      if (found) {
        resolved.push(found);
      }
      if (resolved.length === 8) break;
    }
    return resolved;
  }, [selected, itemMap]);

  const openDialog = () => {
    setDraftIds(selected.slice(0, 8));
    dialogRef.current?.showModal();
  };

  const closeDialog = () => {
    dialogRef.current?.close();
    triggerRef.current?.focus();
  };

  const handleMove = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= draftIds.length) return;
    setDraftIds((prev) => {
      const next = [...prev];
      const currentId = next[index];
      const targetId = next[target];
      if (currentId === undefined || targetId === undefined) return prev;
      next[index] = targetId;
      next[target] = currentId;
      return next;
    });
  };

  const handleSelectChange = (index: number, newId: string) => {
    setDraftIds((prev) => {
      if (prev.some((id, idx) => idx !== index && id === newId)) {
        return prev;
      }
      const next = [...prev];
      next[index] = newId;
      return next;
    });
  };

  const handleResetDefaults = () => {
    setDraftIds(defaults.slice(0, 8));
  };

  const handleSave = () => {
    onSave(draftIds.slice(0, 8));
    closeDialog();
  };

  return (
    <section
      aria-label="常用功能"
      className="w-full rounded-2xl border border-[#0E3B2B]/10 bg-white shadow-xs"
    >
      <div className="flex items-center justify-between border-b border-[#0E3B2B]/10 px-3.5 py-1.5">
        <h2 className="text-sm font-semibold tracking-wide text-[#0E3B2B]">常用功能</h2>
        <button
          ref={triggerRef}
          type="button"
          onClick={openDialog}
          className="inline-flex min-h-[36px] items-center gap-1 rounded-full border border-[#C59B42]/40 bg-[#C59B42]/10 px-2.5 py-1 text-xs font-medium text-[#0E3B2B] transition-colors hover:bg-[#C59B42]/20 active:bg-[#C59B42]/25 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C59B42]"
        >
          <SlidersHorizontal className="size-3.5 text-[#C59B42]" aria-hidden="true" />
          <span>自定义</span>
        </button>
      </div>

      <div className="grid grid-cols-3 lg:grid-cols-9 max-lg:[&>button:nth-child(n+4)]:border-t max-lg:[&>button:not(:nth-child(3n))]:border-r lg:[&>button:not(:last-child)]:border-r [&>button]:border-green-950/10">
        {visibleShortcuts.map((shortcut) => {
          const Icon = shortcut.icon;
          return (
            <button
              key={shortcut.id}
              type="button"
              aria-haspopup={shortcut.id === 'score' ? 'dialog' : undefined}
              onClick={() => onOpen(shortcut.id)}
              className="flex h-[66px] lg:h-[84px] flex-col items-center justify-center gap-1 px-1.5 text-center transition-colors hover:bg-[#0E3B2B]/[0.03] active:bg-[#0E3B2B]/[0.06] focus-visible:z-10 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#C59B42]"
            >
              <Icon className="size-[22px] shrink-0 text-[#0E3B2B]" strokeWidth={1.8} aria-hidden="true" />
              <span className="max-w-full text-[13px] font-semibold leading-tight text-[#0E3B2B]">
                {shortcut.label}<Badge dot={unread('squad.'+shortcut.id)} />
              </span>
            </button>
          );
        })}

        <button
          type="button"
          onClick={() => onOpen('all')}
          className="flex h-[66px] lg:h-[84px] flex-col items-center justify-center gap-1 px-1.5 text-center transition-colors hover:bg-[#C59B42]/10 active:bg-[#C59B42]/15 focus-visible:z-10 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#C59B42]"
        >
          <LayoutGrid className="size-[22px] shrink-0 text-[#C59B42]" strokeWidth={1.8} aria-hidden="true" />
          <span className="max-w-full text-[13px] font-semibold leading-tight text-[#0E3B2B]">
            更多球友功能<Badge dot={items.some(item=>!selected.includes(item.id) && unread('squad.'+item.id))}/>
          </span>
        </button>
      </div>

      <dialog
        ref={dialogRef}
        onCancel={(e) => {
          e.preventDefault();
          closeDialog();
        }}
        aria-labelledby="club-shortcuts-dialog-title"
        className="m-auto w-[calc(100%-24px)] max-w-md rounded-2xl border border-[#0E3B2B]/15 bg-white p-0 text-[#0E3B2B] shadow-xl backdrop:bg-black/50 backdrop:backdrop-blur-[1px]"
      >
        <div className="flex max-h-[85dvh] flex-col">
          <div className="flex items-center justify-between border-b border-[#0E3B2B]/10 px-4 py-3">
            <h3 id="club-shortcuts-dialog-title" className="text-sm font-semibold text-[#0E3B2B]">
              自定义常用功能
            </h3>
            <button
              type="button"
              onClick={closeDialog}
              aria-label="关闭"
              className="inline-flex size-10 items-center justify-center rounded-full text-[#0E3B2B]/70 transition-colors hover:bg-[#0E3B2B]/5 hover:text-[#0E3B2B] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C59B42]"
            >
              <X className="size-4" aria-hidden="true" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto overscroll-contain px-3.5 py-3">
            <p className="mb-2.5 rounded-lg bg-[#0E3B2B]/[0.04] px-3 py-2 text-xs leading-relaxed text-[#0E3B2B]/80">
              选 8 项放在首页，其余自动移到「更多球友功能」。设置仅保存在本机。
            </p>

            <ul className="space-y-2">
              {draftIds.map((currentId, index) => {
                const usedElsewhere = new Set(draftIds.filter((_, idx) => idx !== index));

                return (
                  <li
                    key={index}
                    className="flex items-center gap-1.5 rounded-xl border border-[#0E3B2B]/10 bg-white p-1.5"
                  >
                    <span className="inline-flex size-6 shrink-0 items-center justify-center rounded-md bg-[#0E3B2B]/8 text-xs font-semibold text-[#0E3B2B]">
                      {index + 1}
                    </span>

                    <select
                      aria-label={`第 ${index + 1} 项功能`}
                      value={currentId}
                      onChange={(e) => handleSelectChange(index, e.target.value)}
                      className="min-h-[42px] min-w-0 flex-1 rounded-lg border border-[#0E3B2B]/15 bg-white px-2 text-xs font-medium text-[#0E3B2B] focus:border-[#C59B42] focus:outline-none"
                    >
                      {items.map((item) => {
                        const disabled = usedElsewhere.has(item.id);
                        return (
                          <option key={item.id} value={item.id} disabled={disabled}>
                            {item.label}
                            {disabled ? '（已选）' : ''}
                          </option>
                        );
                      })}
                    </select>

                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleMove(index, -1)}
                        disabled={index === 0}
                        aria-label={`上移第 ${index + 1} 项`}
                        className="inline-flex size-10 items-center justify-center rounded-lg border border-[#0E3B2B]/12 text-[#0E3B2B] transition-colors hover:bg-[#0E3B2B]/5 disabled:opacity-30 disabled:hover:bg-transparent focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#C59B42]"
                      >
                        <ArrowUp className="size-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleMove(index, 1)}
                        disabled={index === draftIds.length - 1}
                        aria-label={`下移第 ${index + 1} 项`}
                        className="inline-flex size-10 items-center justify-center rounded-lg border border-[#0E3B2B]/12 text-[#0E3B2B] transition-colors hover:bg-[#0E3B2B]/5 disabled:opacity-30 disabled:hover:bg-transparent focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#C59B42]"
                      >
                        <ArrowDown className="size-4" aria-hidden="true" />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#0E3B2B]/10 px-3.5 py-3">
            <button
              type="button"
              onClick={handleResetDefaults}
              className="inline-flex min-h-[42px] items-center gap-1 rounded-lg px-2.5 text-xs font-medium text-[#0E3B2B]/80 transition-colors hover:bg-[#0E3B2B]/5 hover:text-[#0E3B2B] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C59B42]"
            >
              <RotateCcw className="size-3.5" aria-hidden="true" />
              <span>恢复默认</span>
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={closeDialog}
                className="inline-flex min-h-[42px] items-center justify-center rounded-lg border border-[#0E3B2B]/15 px-3.5 text-xs font-medium text-[#0E3B2B] transition-colors hover:bg-[#0E3B2B]/5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C59B42]"
              >
                取消
              </button>
              <button
                type="button"
                onClick={handleSave}
                className="inline-flex min-h-[42px] items-center justify-center rounded-lg bg-[#0E3B2B] px-4 text-xs font-medium text-white transition-colors hover:bg-[#0E3B2B]/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C59B42]"
              >
                保存
              </button>
            </div>
          </div>
        </div>
      </dialog>
    </section>
  );
}
