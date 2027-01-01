import { Badge, useNotices } from '../hooks/useNotices';
import { useEffect, useRef, useId, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { acquireDesktopScrollLock } from '../utils/scrollLock';

export function ChannelTabs<T extends string>({
  label,
  columns,
  notices,
  extraUnread,
  items,
  value,
  onChange,
}: {
  label: string;
  notices?: string;
  extraUnread?: (id: T) => boolean;
  columns?: string;
  items: readonly (readonly [T, string])[];
  value: T;
  onChange: (id: T) => void;
}) {
  const { unread } = useNotices();
  const gridColsClass =
    items.length === 6
      ? 'grid-cols-6'
      : items.length === 5
        ? 'grid-cols-5'
        : items.length === 4
          ? 'grid-cols-4'
          : items.length === 3
            ? 'grid-cols-3'
            : items.length === 2
              ? 'grid-cols-2'
              : 'grid-cols-1';

  return (
    <div
      role="group"
      aria-label={label}
      className={`grid ${columns ?? gridColsClass} gap-1 rounded-xl border border-[#0E3B2B]/15 bg-[#F6F4EC] p-1`}
    >
      {items.map(([id, text]) => {
        const isActive = id === value;
        const hasDot = Boolean((notices && unread(notices + '.' + id)) || extraUnread?.(id));
        return (
          <button
            key={id}
            type="button"
            aria-pressed={isActive}
            onClick={() => onChange(id)}
            className={`relative min-h-10 min-w-0 cursor-pointer rounded-lg px-0.5 py-1 text-center text-xs font-semibold sm:text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#0E3B2B] ${
              isActive
                ? 'bg-[#0E3B2B] text-[#F6F4EC] shadow-xs'
                : 'text-[#0E3B2B]/80 hover:bg-[#0E3B2B]/8 hover:text-[#0E3B2B]'
            }`}
          >
            {text}
            {hasDot && <span className="absolute right-1 top-1 flex"><Badge dot /></span>}
          </button>
        );
      })}
    </div>
  );
}

export function ChannelDialog({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const titleId = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const releaseScrollLock = acquireDesktopScrollLock();

    if (!dialog.open) {
      dialog.showModal();
    }

    return () => {
      if (dialog.open) {
        dialog.close();
      }
      releaseScrollLock();
      previousFocus?.focus({ preventScroll: true });
    };
  }, []);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === dialogRef.current) {
          onClose();
        }
      }}
      className="m-auto open:flex max-h-[85dvh] w-[calc(100%-1.5rem)] max-w-[46rem] flex-col overflow-hidden rounded-2xl border border-[#0E3B2B]/15 bg-[#F6F4EC] p-0 text-[#0E3B2B] shadow-2xl backdrop:bg-black/50 backdrop:backdrop-blur-[1px]"
    >
      <div className="flex shrink-0 items-center justify-between gap-3 border-b border-[#0E3B2B]/12 bg-[#F6F4EC] px-4 py-3 sm:px-5">
        <h2 id={titleId} className="min-w-0 truncate text-base font-semibold text-[#0E3B2B]">
          {title}
        </h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="关闭"
          className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[#0E3B2B]/70 transition-colors hover:bg-[#0E3B2B]/10 hover:text-[#0E3B2B] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#0E3B2B]"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4 sm:px-5">
        {children}
      </div>
    </dialog>
  );
}
