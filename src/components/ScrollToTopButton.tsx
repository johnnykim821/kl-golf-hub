import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowUp } from 'lucide-react';

interface ScrollToTopButtonProps {
  visible: boolean;
  extraBottomOffset?: boolean;
  onClick: () => void;
}

interface ViewportBox {
  top: number;
  left: number;
  width: number;
  height: number;
}

function readVisualViewportBox(): ViewportBox | null {
  if (typeof window === 'undefined') return null;
  const vv = window.visualViewport;
  if (vv) {
    return {
      top: Math.round(vv.offsetTop),
      left: Math.round(vv.offsetLeft),
      width: Math.round(vv.width),
      height: Math.round(vv.height),
    };
  }
  return {
    top: 0,
    left: 0,
    width: window.innerWidth,
    height: window.innerHeight,
  };
}

/**
 * Rock-solid iOS Safari / Mobile PWA / Desktop floating Scroll-To-Top button.
 *
 * Why this never floats in the middle of the screen on iOS Safari:
 * 1. Portaled directly to `document.body` (outside `#root`'s `overflow-x: clip`).
 * 2. Anchors an always-mounted outer overlay strictly to `top: 0; left: 0` with
 *    ZERO `transform: translateZ(0)` and ZERO `bottom:` coordinate on the fixed node
 *    (avoids the well-known WebKit ScrollingTreeFixedNode GPU-layer detach bug when
 *    Safari's bottom address bar collapses/expands or when opacity toggles mid-scroll).
 * 3. Tracks `window.visualViewport` exact visible height/offset so the flex bottom-right
 *    corner always hugs the real visible bottom-right edge of the iPhone screen.
 */
export function ScrollToTopButton({
  visible,
  extraBottomOffset = false,
  onClick,
}: ScrollToTopButtonProps) {
  const [box, setBox] = useState<ViewportBox | null>(readVisualViewportBox);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    let rafId = 0;

    const sync = () => {
      rafId = 0;
      const next = readVisualViewportBox();
      if (!next) return;
      setBox((prev) => {
        if (
          prev &&
          prev.top === next.top &&
          prev.left === next.left &&
          prev.width === next.width &&
          prev.height === next.height
        ) {
          return prev;
        }
        return next;
      });
    };

    const scheduleSync = () => {
      if (!rafId) {
        rafId = window.requestAnimationFrame(sync);
      }
    };

    sync();
    window.addEventListener('resize', scheduleSync, { passive: true });
    window.addEventListener('orientationchange', scheduleSync, { passive: true });
    const vv = window.visualViewport;
    if (vv) {
      vv.addEventListener('resize', scheduleSync, { passive: true });
      vv.addEventListener('scroll', scheduleSync, { passive: true });
    }

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', scheduleSync);
      window.removeEventListener('orientationchange', scheduleSync);
      if (vv) {
        vv.removeEventListener('resize', scheduleSync);
        vv.removeEventListener('scroll', scheduleSync);
      }
    };
  }, []);

  if (typeof document === 'undefined') return null;

  return createPortal(
    <div
      aria-hidden={!visible}
      style={{
        position: 'fixed',
        top: box ? `${box.top}px` : '0px',
        left: box ? `${box.left}px` : '0px',
        width: box ? `${box.width}px` : '100%',
        height: box ? `${box.height}px` : '100dvh',
        zIndex: 45,
        pointerEvents: 'none',
        display: 'flex',
        alignItems: 'flex-end',
        justifyContent: 'flex-end',
        boxSizing: 'border-box',
        paddingRight: 'max(16px, env(safe-area-inset-right, 0px))',
        paddingBottom: extraBottomOffset
          ? 'calc(5rem + env(safe-area-inset-bottom, 0px))'
          : 'calc(1.25rem + env(safe-area-inset-bottom, 0px))',
      }}
    >
      {visible && (
        <button
          type="button"
          onClick={onClick}
          aria-label="返回顶部"
          title="返回顶部"
          className="pointer-events-auto cursor-pointer flex h-11 w-11 items-center justify-center rounded-full border-2 border-[#C59B42]/90 bg-[#0E3B2B]/95 text-[#E5C16C] shadow-lg hover:bg-[#14533C] active:scale-95"
        >
          <ArrowUp className="h-5 w-5 stroke-[2.5]" />
        </button>
      )}
    </div>,
    document.body,
  );
}
