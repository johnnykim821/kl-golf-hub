import { type MouseEvent, type ReactNode, type SyntheticEvent, useEffect, useId, useRef } from 'react';
import { ClipboardEdit, X } from 'lucide-react';
import { acquireDesktopScrollLock } from '../utils/scrollLock';

export function ScoreLaunchButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-haspopup="dialog"
      onClick={onClick}
      className="flex min-h-[56px] w-full cursor-pointer items-center justify-center gap-3 rounded-2xl bg-[#0E3B2B] px-5 py-3.5 text-base font-bold text-white shadow-md transition hover:bg-[#134D38] active:scale-[0.99] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E5C16C]"
    >
      <ClipboardEdit className="size-5 shrink-0 text-[#E5C16C]" aria-hidden="true" />
      <span>{label}</span>
    </button>
  );
}

export function ScoreDialog({
  title,
  busy,
  onDismiss,
  children,
  footer,
}: {
  title: string;
  busy: boolean;
  onDismiss: () => void;
  children: ReactNode;
  footer?: ReactNode;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) {
      return;
    }

    const previousFocus =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const releaseScrollLock = acquireDesktopScrollLock();

    if (!dialog.open) {
      dialog.showModal();
    }

    return () => {
      if (dialog.open) {
        dialog.close();
      }
      releaseScrollLock();
      if (previousFocus && previousFocus.isConnected) {
        previousFocus.focus();
      }
    };
  }, []);

  const handleCancel = (event: SyntheticEvent<HTMLDialogElement>) => {
    event.preventDefault();
    if (!busy) {
      onDismiss();
    }
  };

  const handleBackdropClick = (event: MouseEvent<HTMLDialogElement>) => {
    if (event.target === event.currentTarget && !busy) {
      onDismiss();
    }
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onCancel={handleCancel}
      onClick={handleBackdropClick}
      className="m-auto max-h-[90dvh] w-[calc(100vw-1.5rem)] max-w-[32rem] overflow-hidden rounded-2xl bg-white p-0 text-slate-900 shadow-2xl backdrop:bg-black/60 open:flex open:flex-col"
    >
      <div className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
        <h2 id={titleId} className="text-lg font-semibold text-slate-900">
          {title}
        </h2>
        <button
          type="button"
          aria-label="关闭"
          disabled={busy}
          onClick={() => {
            if (!busy) {
              onDismiss();
            }
          }}
          className="inline-flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-full text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0E3B2B] disabled:cursor-not-allowed disabled:opacity-40"
        >
          <X className="size-5" aria-hidden="true" />
        </button>
      </div>
      <div className="min-h-0 overflow-y-auto overscroll-contain px-4 py-4 sm:px-5">{children}</div>
      {footer && <div className="shrink-0 border-t border-slate-200 bg-white px-4 pt-3 pb-[max(.75rem,env(safe-area-inset-bottom))] sm:px-5">
        {footer}
      </div>}
    </dialog>
  );
}
