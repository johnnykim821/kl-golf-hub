import { useCallback, useEffect, useRef, useState } from 'react';

const RELOADED_VERSION_KEY = 'kl_fairway_auto_reloaded_version';
const RESTORE_SCROLL_KEY = 'kl_fairway_restore_scroll_y';
const MIN_CHECK_INTERVAL_MS = 60_000;
const PERIODIC_CHECK_MS = 10 * 60_000;
/** Only silently auto-reload when the user actually left the tab in background for >= 15 minutes */
const STALE_BACKGROUND_MS = 15 * 60_000;

interface UseAutoAppUpdateOptions {
  /** Avoid disruptive auto-reload while playing the interactive golf game */
  isBusy?: boolean;
  /** Optional callback invoked when the user returns to the tab after being away */
  onTabResume?: () => void;
}

function isUserTypingInInput(): boolean {
  if (typeof document === 'undefined') return false;
  const el = document.activeElement as HTMLElement | null;
  if (!el) return false;
  const tag = el.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable;
}

/**
 * Periodically & on-tab-resume checks `version.json` (content-hashed from app code) against
 * the running bundle's `__APP_BUILD_VERSION__`.
 * - Never reloads mid-reading or on quick window focus switches; shows a non-intrusive top banner instead.
 * - Only silently auto-reloads once when returning to a tab that sat in the background for >= 15 min
 *   (e.g. left open overnight) and isn't mid-game or typing — and preserves scroll position across reload.
 */
export function useAutoAppUpdate({ isBusy = false, onTabResume }: UseAutoAppUpdateOptions = {}) {
  const [updateAvailable, setUpdateAvailable] = useState(false);
  const [latestVersion, setLatestVersion] = useState<string | null>(null);
  const lastCheckAtRef = useRef(0);
  const hiddenAtRef = useRef<number | null>(null);
  const isBusyRef = useRef(isBusy);
  isBusyRef.current = isBusy;
  const onTabResumeRef = useRef(onTabResume);
  onTabResumeRef.current = onTabResume;

  // Restore scroll position smoothly if we just reloaded for an app update
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const raw = window.sessionStorage.getItem(RESTORE_SCROLL_KEY);
      if (!raw) return;
      window.sessionStorage.removeItem(RESTORE_SCROLL_KEY);
      const parsed = JSON.parse(raw) as { y?: number; hash?: string; ts?: number };
      const isFresh = typeof parsed.ts === 'number' && Date.now() - parsed.ts < 30_000;
      const sameHash = (parsed.hash || '') === (window.location.hash || '');
      const y = typeof parsed.y === 'number' ? parsed.y : 0;
      if (isFresh && sameHash && y > 40) {
        window.setTimeout(() => {
          window.scrollTo({ top: y, behavior: 'auto' });
        }, 120);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const applyHardReload = useCallback((targetVersion?: string | null) => {
    if (typeof window === 'undefined') return;
    try {
      if (targetVersion) {
        window.sessionStorage.setItem(RELOADED_VERSION_KEY, targetVersion);
      }
      const currentY = window.scrollY || document.documentElement.scrollTop || 0;
      if (currentY > 40) {
        window.sessionStorage.setItem(
          RESTORE_SCROLL_KEY,
          JSON.stringify({ y: Math.round(currentY), hash: window.location.hash || '', ts: Date.now() }),
        );
      }
    } catch {
      // ignore storage restrictions
    }
    window.location.reload();
  }, []);

  const checkForUpdate = useCallback(
    async (allowSilentAutoReload: boolean) => {
      if (!import.meta.env.PROD || typeof window === 'undefined') return;
      const now = Date.now();
      if (now - lastCheckAtRef.current < MIN_CHECK_INTERVAL_MS) return;
      lastCheckAtRef.current = now;

      try {
        const base = import.meta.env.BASE_URL || './';
        const prefix = base.endsWith('/') ? base : `${base}/`;
        const resp = await fetch(`${prefix}version.json?t=${now}`, {
          cache: 'no-store',
        });
        if (!resp.ok) return;
        const data = (await resp.json()) as { version?: string };
        const remoteVersion = typeof data?.version === 'string' ? data.version.trim() : '';
        if (!remoteVersion || remoteVersion === __APP_BUILD_VERSION__) return;

        setLatestVersion(remoteVersion);

        let alreadyAutoReloaded = false;
        try {
          alreadyAutoReloaded =
            window.sessionStorage.getItem(RELOADED_VERSION_KEY) === remoteVersion;
        } catch {
          alreadyAutoReloaded = false;
        }

        const currentY = window.scrollY || document.documentElement.scrollTop || 0;
        const userScrolledDeep = currentY > 260;

        if (
          allowSilentAutoReload &&
          !alreadyAutoReloaded &&
          !isBusyRef.current &&
          !isUserTypingInInput() &&
          !userScrolledDeep
        ) {
          applyHardReload(remoteVersion);
          return;
        }

        // If user is scrolled down reading or recently active, just show the 1-tap banner
        setUpdateAvailable(true);
      } catch {
        // Offline or transient network error; silently ignore
      }
    },
    [applyHardReload],
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;

    // Initial delayed check (only shows banner, never jumps page on fresh visit)
    const initialTimer = window.setTimeout(() => {
      void checkForUpdate(false);
    }, 6000);

    // Periodic check while tab stays open (banner only — never interrupts reading)
    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void checkForUpdate(false);
      }
    }, PERIODIC_CHECK_MS);

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        hiddenAtRef.current = Date.now();
        return;
      }
      if (document.visibilityState !== 'visible') return;
      const awayMs = hiddenAtRef.current ? Date.now() - hiddenAtRef.current : 0;
      hiddenAtRef.current = null;

      if (awayMs >= MIN_CHECK_INTERVAL_MS) {
        onTabResumeRef.current?.();
      }
      // Only allow silent auto-reload if the tab sat in background for >= 15 minutes
      void checkForUpdate(awayMs >= STALE_BACKGROUND_MS);
    };

    const handlePageShow = (e: PageTransitionEvent) => {
      if (e.persisted) {
        onTabResumeRef.current?.();
        void checkForUpdate(true);
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('pageshow', handlePageShow);

    return () => {
      window.clearTimeout(initialTimer);
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('pageshow', handlePageShow);
    };
  }, [checkForUpdate]);

  return {
    updateAvailable,
    reloadNow: () => applyHardReload(latestVersion),
  };
}
