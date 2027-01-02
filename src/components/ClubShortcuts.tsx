import { ShortcutPicker } from './ShortcutPicker';
import { Badge, useNotices } from '../hooks/useNotices';
import { useMemo, useRef, useState } from 'react';
import {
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
  const [draftIds, setDraftIds] = useState<string[] | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const itemMap = useMemo(() => new Map(items.map(item => [item.id, item])), [items]);
  const resolve = (ids: string[]) => ids.map(id => itemMap.get(id)).filter((item): item is Shortcut => !!item);
  const visibleShortcuts = resolve(selected);

  const openDialog = () => {
    setPicked(null);
    setDraftIds(selected);
    dialogRef.current?.showModal();
  };

  const closeDialog = () => {
    dialogRef.current?.close();
    setDraftIds(null);
    triggerRef.current?.focus();
  };

  const handlePick = (id: string) => {
    if (!draftIds) return;
    if (picked === id) return setPicked(null);
    // Two overflow items have no home slot between them. Switch the selection.
    if (!picked || (!draftIds.includes(picked) && !draftIds.includes(id))) {
      setPicked(id);
      return;
    }
    setDraftIds(draftIds.map(value => value === picked ? id : value === id ? picked : value));
    setPicked(null);
  };

  const handleResetDefaults = () => {
    setPicked(null);
    setDraftIds(defaults);
  };

  const handleSave = () => {
    if (draftIds) onSave(draftIds);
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
        <div className="flex max-h-[92dvh] flex-col">
          <div className="flex shrink-0 items-center justify-between border-b border-[#0E3B2B]/10 px-4 py-2">
            <h3 id="club-shortcuts-dialog-title" className="text-sm font-semibold text-[#0E3B2B]">
              自定义常用功能
              <span className="ml-2 text-[11px] font-normal text-[#536759]">仅保存在本机</span>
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

          <div className="min-h-0 overflow-y-auto overscroll-contain px-3.5 py-3">
            {draftIds && <ShortcutPicker
              home={resolve(draftIds)}
              more={items.filter(item => !draftIds.includes(item.id))}
              selected={picked}
              onPick={handlePick}
            />}
          </div>

          <div className="flex shrink-0 items-center justify-between gap-1 border-t border-[#0E3B2B]/10 px-3 py-2">
            <button
              type="button"
              onClick={handleResetDefaults}
              className="inline-flex min-h-[44px] items-center gap-1 rounded-lg px-2.5 text-xs font-medium text-[#0E3B2B]/80 transition-colors hover:bg-[#0E3B2B]/5 hover:text-[#0E3B2B] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C59B42]"
            >
              <RotateCcw className="size-3.5" aria-hidden="true" />
              <span>恢复默认</span>
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={closeDialog}
                className="inline-flex min-h-[44px] items-center justify-center rounded-lg border border-[#0E3B2B]/15 px-3.5 text-xs font-medium text-[#0E3B2B] transition-colors hover:bg-[#0E3B2B]/5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C59B42]"
              >
                取消
              </button>
              <button
                type="button"
                onClick={handleSave}
                className="inline-flex min-h-[44px] items-center justify-center rounded-lg bg-[#0E3B2B] px-4 text-xs font-medium text-white transition-colors hover:bg-[#0E3B2B]/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C59B42]"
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
