import { useCallback, useEffect, useRef, useState } from 'react';

const RELOADED_VERSION_KEY = 'kl_fairway_auto_reloaded_version';
const RESTORE_SCROLL_KEY = 'kl_fairway_restore_scroll_y';
const PERIODIC_CHECK_MS = 10 * 60_000;

interface UseAutoAppUpdateOptions {
  isBusy?: boolean;
  onTabResume?: () => void;
}

// A normal reload may reuse the cached HTML even though version.json is fresh.
// Keep the same origin, route and session, but request a new document URL.
export function updateUrl(href: string, version: string | null, timestamp: number) {
  const url = new URL(href);
  url.searchParams.set('_kl', (version || 'refresh') + '-' + timestamp);
  return url.href;
}

function editing() {
  return Boolean(document.querySelector('dialog[open], [data-update-draft], #squad-round-form')) ||
    Boolean(document.activeElement?.matches('input, textarea, select, [contenteditable="true"]'));
}

export function useAutoAppUpdate({ isBusy = false, onTabResume }: UseAutoAppUpdateOptions = {}) {
  const [latestVersion, setLatestVersion] = useState<string | null>(null);
  const [reloading, setReloading] = useState(false);
  const navigating = useRef(false);
  const busy = useRef(isBusy);
  busy.current = isBusy;
  const onResume = useRef(onTabResume);
  onResume.current = onTabResume;

  useEffect(() => {
    try {
      const raw = window.sessionStorage.getItem(RESTORE_SCROLL_KEY);
      if (!raw) return;
      window.sessionStorage.removeItem(RESTORE_SCROLL_KEY);
      const { hash, y, ts } = JSON.parse(raw);
      if (Date.now() - ts < 30_000 && hash === window.location.hash && y > 40 &&
          hash !== '#masters-2026-panel' && !hash.startsWith('#report-')) {
        window.setTimeout(() => window.scrollTo({ top: y, behavior: 'auto' }), 150);
      }
    } catch { /* Storage is optional. */ }
  }, []);

  const navigate = useCallback((version: string | null, automatic: boolean) => {
    if (navigating.current || document.hidden || navigator.onLine === false) return;
    if (automatic && (busy.current || editing())) return;
    const now = Date.now();
    try {
      if (version) window.sessionStorage.setItem(RELOADED_VERSION_KEY, version);
      window.sessionStorage.setItem(RESTORE_SCROLL_KEY, JSON.stringify({
        hash: window.location.hash, y: Math.round(window.scrollY), ts: now,
      }));
    } catch { /* The URL also guards against stale HTML reload loops. */ }
    navigating.current = true;
    setReloading(true);
    window.location.replace(updateUrl(window.location.href, version, now));
  }, []);

  useEffect(() => {
    if (!import.meta.env.PROD) return;
    let lastResume = 0;
    let request: AbortController | undefined;
    let interacted = false;
    const markInteraction = () => { interacted = true; };
    async function check(automatic: boolean) {
      if (document.hidden || navigator.onLine === false || navigating.current) return;
      request?.abort();
      const controller = new AbortController();
      request = controller;
      const timeout = window.setTimeout(() => controller.abort(), 10000);
      try {
        const url = new URL('version.json', new URL(import.meta.env.BASE_URL, window.location.href));
        url.searchParams.set('t', String(Date.now()));
        const resp = await fetch(url, { cache: 'no-store', signal: controller.signal });
        if (!resp.ok) return;
        const { version } = await resp.json();
        if (controller.signal.aborted || typeof version !== 'string' || !/^[a-f0-9]{16}$/.test(version)) return;
        if (version === __APP_BUILD_VERSION__) {
          setLatestVersion(null);
          return;
        }
        setLatestVersion(version);
        if (!automatic || interacted || document.hidden || busy.current || editing()) return;
        const marker = new URL(window.location.href).searchParams.get('_kl');
        if (marker?.startsWith(version + '-')) return;
        try {
          if (window.sessionStorage.getItem(RELOADED_VERSION_KEY) === version) return;
        } catch { /* URL guard remains active. */ }
        navigate(version, true);
      } catch { /* Keep the working page on network errors. */ }
      finally { window.clearTimeout(timeout); }
    }

    const resume = () => {
      if (document.hidden || Date.now() - lastResume < 1500) return;
      lastResume = Date.now();
      interacted = false;
      onResume.current?.();
      void check(true);
    };
    const onVisibility = () => {
      if (document.hidden) request?.abort();
      else resume();
    };
    const onPageShow = (e: PageTransitionEvent) => {
      if (!e.persisted) return;
      navigating.current = false;
      setReloading(false);
      resume();
    };
    const onFocus = () => {
      // Some home-screen launches only fire focus. Avoid refreshing while using a picker.
      if (document.visibilityState === 'visible' && !editing() && !busy.current) resume();
    };
    const onOnline = () => { void check(false); };
    const initial = window.setTimeout(() => { void check(true); }, 0);
    const timer = window.setInterval(() => { void check(false); }, PERIODIC_CHECK_MS);
    document.addEventListener('pointerdown', markInteraction, true);
    document.addEventListener('keydown', markInteraction, true);
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pageshow', onPageShow);
    window.addEventListener('focus', onFocus);
    window.addEventListener('online', onOnline);
    return () => {
      request?.abort();
      window.clearTimeout(initial);
      window.clearInterval(timer);
      document.removeEventListener('pointerdown', markInteraction, true);
      document.removeEventListener('keydown', markInteraction, true);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pageshow', onPageShow);
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('online', onOnline);
    };
  }, [navigate]);

  const reloadNow = () => {
    if (navigator.onLine === false) {
      window.alert('当前离线，请联网后再刷新。');
      return;
    }
    if (busy.current || editing()) {
      if (!window.confirm('刷新会中断当前操作，未保存的内容可能丢失。确定刷新吗？')) return;
    }
    navigate(latestVersion, false);
  };
  return { updateAvailable: Boolean(latestVersion), reloading, reloadNow };
}
