// Reference-counted desktop-only scroll lock on <html>.
// Never mutates document.body.style.overflow (which breaks iOS Safari position:fixed portals),
// and safely supports nested/overlapping modals or effect re-runs without ever stranding
// document.documentElement.style.overflow = 'hidden'.

let desktopScrollLockCount = 0;
let savedHtmlOverflow: string | null = null;

function isDesktopFinePointer(): boolean {
  if (typeof window === 'undefined') return false;
  if (typeof window.matchMedia === 'function') {
    return window.matchMedia('(pointer: fine)').matches;
  }
  return !('ontouchstart' in window || navigator.maxTouchPoints > 0);
}

export function acquireDesktopScrollLock(): () => void {
  if (typeof document === 'undefined' || !isDesktopFinePointer()) {
    return () => {};
  }

  let released = false;
  if (desktopScrollLockCount === 0) {
    const current = document.documentElement.style.overflow;
    // Never snapshot 'hidden' as the "restored" baseline.
    savedHtmlOverflow = current === 'hidden' ? '' : current;
    document.documentElement.style.overflow = 'hidden';
  }
  desktopScrollLockCount += 1;

  return () => {
    if (released) return;
    released = true;
    desktopScrollLockCount = Math.max(0, desktopScrollLockCount - 1);
    if (desktopScrollLockCount === 0) {
      document.documentElement.style.overflow = savedHtmlOverflow ?? '';
      savedHtmlOverflow = null;
    }
  };
}
