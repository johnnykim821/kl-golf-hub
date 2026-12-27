import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowUp } from 'lucide-react';

interface ScrollToTopButtonProps {
  visible: boolean;
  extraBottomOffset?: boolean;
  onClick: () => void;
}

interface MobileCoords {
  top: number;
  left: number;
}

const BTN_SIZE = 44;

function isTouchMobileViewport(): boolean {
  if (typeof window === 'undefined') return false;
  if (typeof window.matchMedia === 'function') {
    return window.matchMedia('(pointer: coarse)').matches;
  }
  return 'ontouchstart' in window || navigator.maxTouchPoints > 0;
}

function readMobileCoords(extraBottomOffset: boolean): MobileCoords | null {
  if (typeof window === 'undefined') return null;
  const vv = window.visualViewport;
  const bottomGap = extraBottomOffset ? 84 : 24;
  const rightGap = 16;
  const topBase = vv ? vv.offsetTop : 0;
  const leftBase = vv ? vv.offsetLeft : 0;
  const viewH = vv ? vv.height : window.innerHeight;
  const viewW = vv ? vv.width : window.innerWidth;
  return {
    top: Math.max(16, Math.round(topBase + viewH - BTN_SIZE - bottomGap)),
    left: Math.max(16, Math.round(leftBase + viewW - BTN_SIZE - rightGap)),
  };
}

/**
 * Lightweight, flicker-free Scroll-To-Top button for both Desktop Chrome and iOS Safari.
 *
 * - NEVER renders a full-viewport `position: fixed` overlay (which triggers Chrome GPU
 *   compositor tile flashing during wheel/trackpad scrolling).
 * - NEVER applies `transform: translateZ(0)` on the fixed button (which triggers iOS
 *   Safari WebKit fixed-layer detachment).
 * - Desktop (`pointer: fine`): pure CSS `position: fixed; right: 20px; bottom: ...`
 *   with zero JS scroll/viewport listeners.
 * - Mobile touch (`pointer: coarse`): positions the 44x44px button itself via explicit
 *   `top`/`left` derived from `window.visualViewport` so iOS Safari's collapsing URL bar
 *   never leaves the button floating in the middle of the screen.
 */
export function ScrollToTopButton({
  visible,
  extraBottomOffset = false,
  onClick,
}: ScrollToTopButtonProps) {
  const [isMobile, setIsMobile] = useState<boolean>(isTouchMobileViewport);
  const [coords, setCoords] = useState<MobileCoords | null>(() =>
    isTouchMobileViewport() ? readMobileCoords(extraBottomOffset) : null,
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mobile = isTouchMobileViewport();
    setIsMobile(mobile);
    if (!mobile) {
      setCoords(null);
      return;
    }

    let rafId = 0;
    const sync = () => {
      rafId = 0;
      const next = readMobileCoords(extraBottomOffset);
      if (!next) return;
      setCoords((prev) =>
        prev && prev.top === next.top && prev.left === next.left ? prev : next,
      );
    };
    const schedule = () => {
      if (!rafId) rafId = window.requestAnimationFrame(sync);
    };

    sync();
    window.addEventListener('resize', schedule, { passive: true });
    window.addEventListener('orientationchange', schedule, { passive: true });
    const vv = window.visualViewport;
    if (vv) {
      vv.addEventListener('resize', schedule, { passive: true });
      vv.addEventListener('scroll', schedule, { passive: true });
    }
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', schedule);
      window.removeEventListener('orientationchange', schedule);
      if (vv) {
        vv.removeEventListener('resize', schedule);
        vv.removeEventListener('scroll', schedule);
      }
    };
  }, [extraBottomOffset]);

  if (typeof document === 'undefined' || !visible) return null;

  const positionStyle: React.CSSProperties =
    isMobile && coords
      ? {
          position: 'fixed',
          top: `calc(${coords.top}px - var(--mobile-bar))`,
          left: `${coords.left}px`,
          zIndex: 45,
        }
      : {
          position: 'fixed',
          right: '20px',
          bottom: extraBottomOffset ? 'calc(84px + var(--mobile-bar))' : 'calc(24px + var(--mobile-bar))',
          zIndex: 45,
        };

  return createPortal(
    <button
      type="button"
      onClick={onClick}
      aria-label="返回顶部"
      title="返回顶部"
      style={positionStyle}
      className="cursor-pointer flex h-11 w-11 items-center justify-center rounded-full border-2 border-[#C59B42]/90 bg-[#0E3B2B]/95 text-[#E5C16C] shadow-lg hover:bg-[#14533C] active:scale-95"
    >
      <ArrowUp className="h-5 w-5 stroke-[2.5]" />
    </button>,
    document.body,
  );
}
