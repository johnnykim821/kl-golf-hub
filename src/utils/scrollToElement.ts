/**
 * Dynamically measure the live sticky site header height and scroll any target
 * element cleanly underneath it with comfortable breathing room.
 * Prevents enlarged mobile/desktop header tabs from ever clipping section headers.
 */
export function getStickyHeaderHeight(): number {
  if (typeof document === 'undefined') return 132;
  const header = document.querySelector<HTMLElement>('header[data-site-header="true"], header');
  if (!header) return 132;
  const h = Math.ceil(header.getBoundingClientRect().height);
  return h > 0 ? h : 132;
}

export function scrollToElementBelowHeader(
  elOrId: string | HTMLElement | null,
  extraGap = 14,
): void {
  if (typeof window === 'undefined' || !elOrId) return;
  const el = typeof elOrId === 'string' ? document.getElementById(elOrId) : elOrId;
  if (!el) return;

  const performScroll = () => {
    const offset = getStickyHeaderHeight() + extraGap;
    const targetTop = el.getBoundingClientRect().top + window.scrollY - offset;
    window.scrollTo({
      top: Math.max(0, Math.round(targetTop)),
      behavior: 'smooth',
    });
  };

  window.requestAnimationFrame(performScroll);
}
