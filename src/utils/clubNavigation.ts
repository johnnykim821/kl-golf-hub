import { useLayoutEffect, useRef, useState } from 'react';
import { reportWeek } from './club';

export const siteTabs = [
  'squad',
  'news',
  'rankings',
  'gtour',
  'watch',
  'following',
  'players',
  'gear',
  'courses',
  'bukit-jalil',
  'game',
  'more',
  'admin-users',
  'admin-analytics',
] as const;
export type TabId = (typeof siteTabs)[number];
export const clubPages = {
  home: '球友',
  all: '球友功能',
  records: '战绩中心',
  profile: '个人中心',
  booking: '周六球局',
  trends: '战绩趋势',
  leaderboard: '排行榜',
  range: '练习打卡',
  trophies: '荣誉殿堂',
  growth: '成长档案',
  prediction: '趣味预测',
  year: '赛季回忆录',
  challenge: '每周挑战',
  duel: '历史交锋',
  report: '每周战报',
  honors: '本月荣誉殿堂',
  career: '生涯荣誉殿堂',
  finals: '2026 年终总决赛',
};
// Mobile child pages belong to their primary channel even when launched from shortcuts.
export function mobileChannel(tab: TabId) {
  if (tab === 'gtour' || tab === 'watch' || tab === 'players' || tab === 'following') return 'rankings';
  if (tab === 'squad' || tab === 'news' || tab === 'rankings' || tab === 'gear') return tab;
  return 'more';
}
export type ClubPage = keyof typeof clubPages;
export function route(hash: string): { tab: TabId; page: ClubPage; week: string; courseId?: string } {
  const key = hash.replace(/^#/, '');
  const course = /^course-([a-z0-9-]+)$/.exec(key);
  if (course) return { tab: 'courses', page: 'home', week: '', courseId: course[1] };
  const week = reportWeek(hash);
  const tab = siteTabs.find((t) => t === key) ?? 'squad';
  const page = week
    ? 'report'
    : key === 'masters-2026-panel'
      ? 'finals'
      : ((Object.keys(clubPages) as ClubPage[]).find((p) => key === 'club-' + p) ?? 'home');
  return { tab, page, week };
}

// Keep the scroll offset on the history entry, so repeated visits have independent positions.
export function useClubNavigation() {
  const positions = useRef(new Map<string, number>());
  const [hash, setHash] = useState(() => location.hash);
  const [visited, setVisited] = useState(() => new Set([route(hash).tab]));
  const { tab, page, week } = route(hash);
  useLayoutEffect(() => {
    const previous = history.scrollRestoration;
    history.scrollRestoration = 'manual';
    function sync() {
      setHash(location.hash);
      setVisited((prev) => new Set(prev).add(route(location.hash).tab));
    }
    window.addEventListener('popstate', sync);
    window.addEventListener('hashchange', sync);
    return () => {
      history.scrollRestoration = previous;
      window.removeEventListener('popstate', sync);
      window.removeEventListener('hashchange', sync);
    };
  }, []);
  useLayoutEffect(() => {
    const y = history.state?.clubY ?? 0;
    window.scrollTo({ top: y, behavior: 'instant' });
    // Allow asynchronous club data and reactivated lists to restore their height.
    if (y <= window.scrollY + 1) return;
    const observer = new ResizeObserver(() => {
      window.scrollTo({ top: y, behavior: 'instant' });
      if (window.scrollY >= y - 1) stop();
    });
    const timer = setTimeout(stop, 2500);
    function stop() {
      observer.disconnect();
      clearTimeout(timer);
      window.removeEventListener('touchstart', stop);
      window.removeEventListener('wheel', stop);
    }
    window.addEventListener('touchstart', stop);
    window.addEventListener('wheel', stop);
    observer.observe(document.body);
    return stop;
  }, [hash]);
  function go(destination: string) {
    const next =
      destination === 'home'
        ? '#squad'
        : Object.hasOwn(clubPages, destination)
          ? '#club-' + destination
          : '#' + destination;
    const target = route(next);
    if (
      !target.courseId &&
      !siteTabs.some((t) => t === destination) &&
      target.page === 'home' &&
      next !== '#squad'
    )
      return;
    if (hash === next) {
      window.scrollTo({ top: 0, behavior: 'instant' });
      return;
    }
    history.replaceState({ ...history.state, clubY: window.scrollY }, '');
    positions.current.set(hash, window.scrollY);
    const clubY =
      !target.courseId && target.tab !== 'squad' && target.tab !== 'game'
        ? (positions.current.get(next) ?? 0)
        : 0;
    history.pushState({ clubParent: true, clubY }, '', next);
    setVisited((prev) => new Set(prev).add(target.tab));
    setHash(next);
  }
  function back() {
    if (history.state?.clubParent) history.back();
    else go(route(hash).courseId ? 'courses' : 'home');
  }
  return { tab, page, week, courseId: route(hash).courseId, visited, go, back };
}
