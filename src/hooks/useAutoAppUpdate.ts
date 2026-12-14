import { useCallback, useEffect, useRef, useState } from 'react';

const RELOADED_VERSION_KEY = 'kl_fairway_auto_reloaded_version';
const MIN_CHECK_INTERVAL_MS = 30_000;
const PERIODIC_CHECK_MS = 5 * 60_000;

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
 * Periodically & on-tab-resume checks `version.json` (cache-busted) against the
 * running bundle's `__APP_BUILD_VERSION__`.
 * - If the user returns to a stale background tab and isn't mid-game or typing,
 *   auto-reloads once (guarded by sessionStorage to prevent reload loops).
 * - Otherwise surfaces a clean top banner so the user can refresh with 1 tap.
 */
export function useAutoAppUpdate({ isBusy = false, onTabResume }: UseAutoAppUpdateOptions = {}) {
  const [updateAvailable, setUpdateAvailable] = useState(false);
  const [latestVersion, setLatestVersion] = useState<string | null>(null);
  const lastCheckAtRef = useRef(0);
  const isBusyRef = useRef(isBusy);
  isBusyRef.current = isBusy;
  const onTabResumeRef = useRef(onTabResume);
  onTabResumeRef.current = onTabResume;

  const applyHardReload = useCallback((targetVersion?: string | null) => {
    if (typeof window === 'undefined') return;
    try {
      if (targetVersion) {
        window.sessionStorage.setItem(RELOADED_VERSION_KEY, targetVersion);
      }
    } catch {
      // ignore storage restrictions
    }
    // Standard reload sends Cache-Control: max-age=0 which revalidates index.html ETag on GitHub Pages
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

        if (
          allowSilentAutoReload &&
          !alreadyAutoReloaded &&
          !isBusyRef.current &&
          !isUserTypingInInput()
        ) {
          applyHardReload(remoteVersion);
          return;
        }

        setUpdateAvailable(true);
      } catch {
        // Offline or transient network error; silently ignore
      }
    },
    [applyHardReload],
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;

    // Initial delayed check (catches cases where user hit a cached index.html right after a deploy)
    const initialTimer = window.setTimeout(() => {
      void checkForUpdate(false);
    }, 5000);

    // Periodic check while tab stays open
    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void checkForUpdate(false);
      }
    }, PERIODIC_CHECK_MS);

    const handleResume = () => {
      if (document.visibilityState !== 'visible') return;
      const elapsed = Date.now() - lastCheckAtRef.current;
      if (elapsed >= MIN_CHECK_INTERVAL_MS) {
        onTabResumeRef.current?.();
      }
      void checkForUpdate(true);
    };

    const handlePageShow = (e: PageTransitionEvent) => {
      if (e.persisted) {
        onTabResumeRef.current?.();
        void checkForUpdate(true);
      }
    };

    document.addEventListener('visibilitychange', handleResume);
    window.addEventListener('focus', handleResume);
    window.addEventListener('pageshow', handlePageShow);

    return () => {
      window.clearTimeout(initialTimer);
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleResume);
      window.removeEventListener('focus', handleResume);
      window.removeEventListener('pageshow', handlePageShow);
    };
  }, [checkForUpdate]);

  return {
    updateAvailable,
    reloadNow: () => applyHardReload(latestVersion),
  };
}
