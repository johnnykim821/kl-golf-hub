import { useLeaderboard } from './hooks/useLeaderboard';
import { squadRecords } from './utils/leaderboard';
import { Badge, Notices, magazineVisit, useNoticeState } from './hooks/useNotices';
import { clubSignals, tourSignals, version, type Versions } from './utils/notices';
import { MagazineData, useMagazine, weekly, type Edition } from './components/Magazine';
import { GAME_COURSES } from './data/gameCourses';
import { FollowProvider } from './components/FollowProvider';
import { TourPages } from './components/TourPages';
import { Activity, useMemo, useCallback, useEffect, useRef, useState } from 'react';
import {
  createLucideIcon,
  Newspaper,
  Map as MapIcon,
  Flag,
  Trophy,
  Compass,
  Gamepad2,
  Globe,
  LayoutGrid,
  UserCheck,
  RefreshCw,
  ChevronLeft,
  ChevronsRight,
  Wrench,
  Sparkles,
} from 'lucide-react';
import newsJson from './data/news.json';
import coursesJson from './data/courses.json';
import bukitJalilJson from './data/bukitJalil.json';
import squadJson from './data/squad.json';
import rankingsJson from './data/rankings.json';
import type {
  AuthUser,
  BukitJalilData,
  ClubSyncState,
  CoursesData,
  CoreMemberId,
  NewsData,
  RankingsData,
  SquadData,
} from './types';
import type { CustomAvatarConfig } from './data/avatarConfig';
import type { MemberBagConfig } from './data/equipmentCatalog';
import { NewsSection } from './components/NewsSection';
import { CoursesSection } from './components/CoursesSection';
import { BukitJalilSection } from './components/BukitJalilSection';
import { useExtraRounds } from './components/ExtraRounds';
import { useSaturdaySkips } from './components/SaturdaySkips';
import { bookingCycle } from './utils/bookingDates';
import { clubCards } from './utils/club';
import { SquadSection, scheduledBookings } from './components/SquadSection';
import { GolfGameSection } from './components/GolfGameSection';
import { RankingsSection } from './components/RankingsSection';
import { EquipmentBagModal } from './components/EquipmentBagModal';
import { GearEncyclopediaSection, gearSignals } from './components/GearEncyclopediaSection';
import { AdminUsersSection } from './components/AdminUsersSection';
import { AdminAnalyticsSection } from './components/AdminAnalyticsSection';
import { AuthModal } from './components/AuthModal';
import { ScrollToTopButton } from './components/ScrollToTopButton';
import { mobileChannel, useClubNavigation, type TabId } from './utils/clubNavigation';
import {
  STORAGE_MODE,
  fetchClubSyncState,
  logoutUser,
  restoreSession,
  trackPageView,
} from './services/golfBackend';
import { useAutoAppUpdate } from './hooks/useAutoAppUpdate';

const GolfClub = createLucideIcon('GolfClub', [
  ['path', { d: 'M20 2 11 18', key: 'shaft' }],
  ['path', { d: 'M20 2 17.2 7', strokeWidth: '3.4', key: 'grip' }],
  ['path', { d: 'M11 18 5 16a2 2 0 0 0-2.6 2.3l.3 1.5A2 2 0 0 0 4.7 21H9a2 2 0 0 0 2-2Z', key: 'head' }],
  ['circle', { cx: '18', cy: '19', r: '2', key: 'ball' }],
]);

const BASE_NAV_TABS: { id: TabId; label: string; shortLabel: string; icon: typeof Newspaper }[] = [
  { id: 'squad', label: '球友首页 · 周六球局', shortLabel: '球友首页', icon: Trophy },
  { id: 'news', label: '高尔夫杂志', shortLabel: '高球杂志', icon: Newspaper },
  { id: 'rankings', label: '赛事与世界排名', shortLabel: '赛事排名', icon: Globe },
  { id: 'gear', label: '球具装备百科', shortLabel: '球具百科', icon: Wrench },
  { id: 'courses', label: '吉隆坡球场地图', shortLabel: 'KL球场', icon: MapIcon },
  { id: 'bukit-jalil', label: 'Bukit Jalil 主场', shortLabel: '主场18洞', icon: Flag },
  { id: 'game', label: '18洞高球小游戏', shortLabel: '打18洞', icon: Gamepad2 },
];

const EMPTY_SYNC_STATE: ClubSyncState = {
  claimedMemberIds: [],
  memberStats: {},
  rounds: [],
};

const channelVersions = {
  ...gearSignals,
  ...tourSignals(rankingsJson as RankingsData),
  'news.headlines': version(newsJson.items.map(i => i.id).sort()),
  'more.courses': version(coursesJson.courses),
  'more.bukit-jalil': version(bukitJalilJson),
  'more.game': version(GAME_COURSES),
};

function contentVersions(edition?: Edition) {
  const items: Versions = {...channelVersions};
  if (edition) {
    items['news.star'] = version([edition.date,edition.stars[0].slug]);
    items['news.quiz'] = version([edition.date,edition.quiz.question]);
    const keys = ['history',...weekly.map(([key])=>key)];
    edition.features.forEach((entry,i) => { items['news.'+keys[i]] = version([entry.date,entry.title]); });
    items['visit.news'] = magazineVisit(items);
  }
  return items;
}

export default function App() {
  const { tab: activeTab, page, week, courseId, visited, go: setActiveTab, back } = useClubNavigation();
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
  const [syncState, setSyncState] = useState<ClubSyncState>(EMPTY_SYNC_STATE);
  const [syncFailed, setSyncFailed] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<'login' | 'register'>('login');
  const [sessionReady, setSessionReady] = useState(false);

  const magazine = useMagazine();
  const feed = useMemo(() => contentVersions(magazine.edition),[magazine.edition]);
  const squadData = squadJson as SquadData;
  const clubReady = syncState !== EMPTY_SYNC_STATE && sessionReady;
  const account = sessionReady ? currentUser?.id ?? 'guest' : undefined;
  const today = bookingCycle().today;
  const records = useMemo(() => squadRecords(squadData, syncState, today), [squadData, syncState, today]);
  const board = useLeaderboard(clubReady ? account : undefined, records, activeTab === 'squad' && page === 'leaderboard');
  const notices = useNoticeState(account, feed, board.unread);
  const {read} = notices;
  useEffect(() => {
    if (['courses','bukit-jalil','game'].includes(activeTab)) read('more.'+activeTab);
    if (activeTab === 'squad' && !['home','more'].includes(page)) read('squad.'+page);
  },[activeTab,page,read]);
  function navBadge(id: string) {
    const count = id === 'squad' || id === 'more'
      ? notices.tasks.filter(task => task.admin === (id === 'more')).length : 0;
    const dot = notices.unread(id === 'news' && magazine.edition ? 'visit.news'
      : ['courses','bukit-jalil','game'].includes(id) ? 'more.' + id : id);
    return <Badge count={count} dot={dot}/>;
  }
  const refreshSequence = useRef(0);
  const [scoreDraftOpen, setScoreDraftOpen] = useState(false);
  const [bagPlayer, setBagPlayer] = useState<CoreMemberId | null>(null);
  const [bagNotice, setBagNotice] = useState('');
  useEffect(() => {
    if (!bagNotice) return;
    const timer = window.setTimeout(() => setBagNotice(''), 3500);
    return () => window.clearTimeout(timer);
  }, [bagNotice]);
  useEffect(() => {
    setBagNotice('');
    setBagPlayer(null);
  }, [activeTab, page, currentUser?.id]);
  const [showScrollTop, setShowScrollTop] = useState(false);
  const headerRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = headerRef.current;
    if (!el) return;
    const measure = () =>
      el.parentElement?.style.setProperty('--site-header-height', el.offsetHeight + 'px');
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  const navRef = useRef<HTMLElement | null>(null);
  const [canScrollNavLeft, setCanScrollNavLeft] = useState(false);
  const [canScrollNavRight, setCanScrollNavRight] = useState(false);

  useEffect(() => {
    const onScroll = () => {
      const y = window.scrollY || document.documentElement.scrollTop || 0;
      const next = y > 240;
      setShowScrollTop((prev) => (prev === next ? prev : next));
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const handleScrollToTop = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const newsData = newsJson as NewsData;
  const rankingsData = rankingsJson as RankingsData;
  const coursesData = coursesJson as CoursesData;
  const bukitJalilData = bukitJalilJson as BukitJalilData;

  const refreshClubState = useCallback(async () => {
    const request = ++refreshSequence.current;
    try {
      const next = await fetchClubSyncState();
      if (request === refreshSequence.current) {
        setSyncState(next);
        setSyncFailed(false);
      }
    } catch {
      // Preserve the last confirmed state on transient errors.
      if (request === refreshSequence.current) setSyncFailed(true);
    }
  }, []);

  // Share the existing schedule and its timers. A member arriving via a deep
  // link needs one initial snapshot, but off-channel timers stay disabled.
  const clubVisible = activeTab === 'squad' || activeTab === 'more';
  const watchSchedule = clubVisible && clubReady && STORAGE_MODE === 'supabase';
  const extra = useExtraRounds(watchSchedule);
  const skips = useSaturdaySkips(watchSchedule);
  const member = currentUser?.squadMemberId;
  const initialSchedule = useRef(false);
  useEffect(() => {
    if (!clubReady || STORAGE_MODE !== 'supabase' || initialSchedule.current) return;
    if (clubVisible) { initialSchedule.current = true; return; }
    if (!member) return;
    initialSchedule.current = true;
    void extra.load();
    void skips.load();
  },[clubVisible,clubReady,member,extra.load,skips.load]);

  const reportSignals = notices.report;
  useEffect(() => {
    if (!clubReady || clubVisible) return;
    if (STORAGE_MODE === 'supabase' && (!extra.data || extra.failed || !skips.loaded || skips.failed)) return;
    const cycle = bookingCycle(Date.now(),extra.data?.rounds);
    const cards = clubCards(records.regularRounds,syncState.weeklyBookings ?? [],syncState.masters2026?.scores ?? [],
      records.memberIds,cycle.today);
    reportSignals(clubSignals(cycle,scheduledBookings(syncState.weeklyBookings,extra.data),skips.days,cards,member));
  },[clubReady,clubVisible,syncState,records,extra.data,extra.failed,skips.loaded,skips.failed,skips.days,member,reportSignals]);
  function openBag(player: CoreMemberId) {
    if (!clubReady) {
      if (syncFailed) void refreshClubState();
      setBagNotice('正在同步球包，请稍后再试。');
      return;
    }
    setBagNotice('');
    setBagPlayer(player);
  }
  function bagSaved(id: CoreMemberId, bag: MemberBagConfig, scope: 'cloud' | 'local') {
    setSyncState((prev) => ({ ...prev, bags: { ...prev.bags, [id]: { ...bag } } }));
    setBagNotice(id.toUpperCase() + (scope === 'cloud' ? ' 的球包已同步到云端' : ' 的球包已保存至本机'));
    if (scope === 'cloud') void refreshClubState();
  }

  const activeTabRef = useRef<TabId>(activeTab);
  activeTabRef.current = activeTab;
  const currentUserRef = useRef<AuthUser | null>(currentUser);
  currentUserRef.current = currentUser;
  const sessionReadyRef = useRef(sessionReady);
  sessionReadyRef.current = sessionReady;
  const lastTabTrackAtRef = useRef(0);

  const {
    updateAvailable,
    reloading: reloadingSite,
    reloadNow,
  } = useAutoAppUpdate({
    isBusy: activeTab === 'game' || authModalOpen || !!bagPlayer || scoreDraftOpen,
    onTabResume: () => {
      void refreshClubState();
      // Count returning mobile/background tab visits after >= 10 min away
      const now = Date.now();
      if (sessionReadyRef.current && now - lastTabTrackAtRef.current >= 10 * 60_000) {
        lastTabTrackAtRef.current = now;
        void trackPageView(activeTabRef.current, currentUserRef.current);
      }
    },
  });

  useEffect(() => {
    void refreshClubState();
    void restoreSession()
      .then((u) => {
        if (u) setCurrentUser(u);
      })
      .finally(() => {
        setSessionReady(true);
      });
  }, [refreshClubState]);

  // Silently record page views once initial session restoration finishes
  useEffect(() => {
    if (!sessionReady) return;
    lastTabTrackAtRef.current = Date.now();
    void trackPageView(activeTab, currentUser);
  }, [sessionReady, activeTab, currentUser]);

  const handleOpenAuth = (mode: 'login' | 'register') => {
    void refreshClubState();
    setAuthModalMode(mode);
    setAuthModalOpen(true);
  };

  const handleAuthSuccess = async (user: AuthUser) => {
    setCurrentUser(user);
    await refreshClubState();
  };

  const handleLogout = async () => {
    await logoutUser();
    setCurrentUser(null);
    setActiveTab('squad');
  };

  const isAdmin = currentUser?.squadMemberId === 'jmh';
  const mobileTabs = [
    ...BASE_NAV_TABS.filter((t) => ['squad', 'news', 'rankings', 'gear'].includes(t.id)),
    { id: 'more', shortLabel: '更多', icon: LayoutGrid },
  ];
  const mobileLabel: Record<string, string> = {
    squad: '球友',
    news: '杂志',
    rankings: '赛事',
    gear: '球具',
  };
  const subpage = activeTab === 'squad' ? page !== 'home' : !mobileTabs.some((t) => t.id === activeTab);

  const updateNavScrollHints = useCallback(() => {
    const el = navRef.current;
    if (!el) return;
    const maxScroll = el.scrollWidth - el.clientWidth;
    setCanScrollNavLeft(el.scrollLeft > 8);
    setCanScrollNavRight(maxScroll - el.scrollLeft > 8);
  }, []);

  useEffect(() => {
    updateNavScrollHints();
    const el = navRef.current;
    if (!el) return;
    const onResize = () => updateNavScrollHints();
    window.addEventListener('resize', onResize);
    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(() => updateNavScrollHints());
      ro.observe(el);
    }
    return () => {
      window.removeEventListener('resize', onResize);
      ro?.disconnect();
    };
  }, [updateNavScrollHints, BASE_NAV_TABS.length]);

  const handleScrollNav = (direction: 'left' | 'right') => {
    const el = navRef.current;
    if (!el) return;
    el.scrollBy({
      left: direction === 'right' ? 210 : -210,
      behavior: 'smooth',
    });
  };

  return (
    <Notices.Provider value={notices}>
    <MagazineData.Provider value={magazine}>
    <div className="site-shell min-h-screen bg-[#F6F4EC] text-[#18241E]">
      {/* Top Augusta Green Header */}
      <header
        ref={headerRef}
        data-site-header="true"
        className="sticky top-0 z-30 border-b border-[#C59B42]/30 bg-[#0E3B2B] text-[#F6F4EC] shadow-md"
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <div className="flex items-center justify-between gap-2 py-2 sm:py-3.5">
            <div className="flex items-center gap-1.5 sm:gap-3">
              {subpage ? (
                <button
                  type="button"
                  onClick={back}
                  aria-label="返回上一页"
                  className="flex h-10 items-center gap-0.5 rounded-xl bg-white/10 pr-2 text-sm font-semibold text-[#F5DC93]"
                >
                  <ChevronLeft size={20} />
                  返回
                </button>
              ) : (
                <Compass className="size-7 text-[#E5C16C]" />
              )}
              <div>
                <div className="flex items-center gap-2">
                  <h1 className="whitespace-nowrap text-sm font-bold tracking-wide text-white sm:text-xl">
                    KL Fairway<span className="hidden md:inline"> · 吉隆坡高球志</span>
                  </h1>
                  <span className="hidden rounded-full bg-[#C59B42]/20 px-2 py-0.5 text-[10px] font-bold text-[#E5C16C] lg:inline-block">
                    The Tropika Bukit Jalil 出发
                  </span>
                </div>
                <p className="hidden text-[11px] text-[#B8D2C3] sm:block">
                  PGA / LPGA / 欧巡赛排名与日更 · 吉隆坡球场按距离排行 · 周六破九小分队
                </p>
              </div>
            </div>

            {/* Global Site Reload (essential for iPhone Home Screen App) + User Auth Controls */}
            <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
              <button
                type="button"
                onClick={reloadNow}
                title="刷新整个网站"
                aria-label="刷新整个网站"
                className="cursor-pointer inline-flex items-center gap-1 rounded-full border border-white/20 bg-white/10 px-2.5 py-1.5 text-xs font-semibold text-[#E5C16C] transition hover:bg-white/20 active:scale-95"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${reloadingSite ? 'animate-spin' : ''}`} />
                <span className="hidden xs:inline sm:inline">刷新</span>
              </button>
              {currentUser ? (
                <button
                  type="button"
                  aria-label="个人中心"
                  onClick={() => setActiveTab('profile')}
                  className="flex h-10 items-center gap-1 rounded-full border border-[#E5C16C]/50 bg-white/10 px-2 text-xs font-bold text-[#F5DC93]"
                >
                  <UserCheck size={18} />
                  <span className="max-w-[14vw] truncate">
                    {currentUser.squadMemberId?.toUpperCase() || currentUser.username}
                  </span>
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => handleOpenAuth('login')}
                    className="h-10 px-1 text-xs font-bold"
                  >
                    登录
                  </button>
                  <button
                    type="button"
                    onClick={() => handleOpenAuth('register')}
                    className="h-9 rounded-full bg-[#E5C16C] px-3 text-xs font-bold text-[#0E3B2B]"
                  >
                    注册
                  </button>
                </>
              )}
            </div>
          </div>

          <div className="hidden lg:block">
            {/* Navigation Tabs (enlarged + dynamic horizontal scroll hints) */}
            <div className="relative -mb-px">
              <nav
                ref={navRef}
                onScroll={updateNavScrollHints}
                className="flex items-end gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
              >
                {isAdmin && notices.tasks.some(t=>t.admin) && (
                  <button type="button" onClick={()=>setActiveTab('more')}
                    className="flex min-h-12 shrink-0 items-center gap-1 px-3 text-sm font-semibold">
                    管理待办 {navBadge('more')}
                  </button>
                )}
                {BASE_NAV_TABS.map((tab) => {
                  const Icon = tab.icon;
                  const active = activeTab === tab.id || (tab.id === 'rankings' && mobileChannel(activeTab) === 'rankings');
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => {
                        setActiveTab(tab.id);
                        if (tab.id === 'squad') handleScrollToTop();
                      }}
                      className={`cursor-pointer inline-flex shrink-0 items-center gap-2 rounded-t-xl border-b-[3px] px-4 py-3 text-sm font-bold transition sm:px-5 sm:py-3.5 sm:text-[15px] ${
                        active
                          ? 'border-[#E5C16C] bg-white/12 text-[#F5D687] shadow-xs'
                          : 'border-transparent text-[#D3E6DB] hover:border-white/30 hover:bg-white/8 hover:text-white'
                      }`}
                    >
                      <Icon className="h-[18px] w-[18px] shrink-0 sm:h-5 sm:w-5" />
                      <span className="hidden sm:inline">{tab.label}</span>
                      <span className="sm:hidden">{tab.shortLabel}</span>
                      {navBadge(tab.id)}
                    </button>
                  );
                })}
              </nav>

              {/* Left scroll hint when user has scrolled right */}
              {canScrollNavLeft && (
                <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center bg-gradient-to-r from-[#0E3B2B] via-[#0E3B2B]/90 to-transparent pr-5">
                  <button
                    type="button"
                    onClick={() => handleScrollNav('left')}
                    aria-label="向左滑动查看前面页面"
                    className="pointer-events-auto cursor-pointer inline-flex h-8 w-8 items-center justify-center rounded-full border border-[#E5C16C]/55 bg-[#14533C] text-[#F5D687] shadow-md transition hover:bg-[#1B6649] active:scale-95"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                </div>
              )}

              {/* Right scroll hint showing there are more tabs to the right */}
              {canScrollNavRight && (
                <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center bg-gradient-to-l from-[#0E3B2B] via-[#0E3B2B]/95 to-transparent pl-9 pr-0.5">
                  <button
                    type="button"
                    onClick={() => handleScrollNav('right')}
                    aria-label="向右滑动查看更多页面"
                    className="pointer-events-auto cursor-pointer inline-flex items-center gap-0.5 rounded-full border border-[#E5C16C]/80 bg-[#14533C] px-2.5 py-1.5 text-xs font-extrabold text-[#F5D687] shadow-md transition hover:bg-[#1B6649] active:scale-95 sm:px-3"
                  >
                    <span>右滑更多</span>
                    <ChevronsRight className="h-4 w-4" />
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
        {updateAvailable && !scoreDraftOpen && !authModalOpen && (
          <div className="flex items-center justify-center gap-3 border-t border-[#C59B42]/40 bg-[#14533C] px-3 py-2 text-xs">
            <Sparkles className="h-4 w-4 text-[#E5C16C]" />
            <span>发现新版本，请先保存正在填写的内容。</span>
            <button
              type="button"
              onClick={reloadNow}
              className="shrink-0 rounded-lg bg-[#E5C16C] px-3 py-1.5 font-bold text-[#0B2D21]"
            >
              更新网站
            </button>
          </div>
        )}
      </header>

      {/* Main Content */}
      <FollowProvider user={currentUser} onLogin={() => handleOpenAuth('login')}>
        <main className="mx-auto max-w-7xl px-3 py-3 sm:px-6 sm:py-6">
          {visited.has('news') && (
            <Activity mode={activeTab === 'news' ? 'visible' : 'hidden'}>
              <NewsSection key={currentUser?.id ?? 'guest'} data={newsData} rankings={rankingsData} />
            </Activity>
          )}
          {(['players', 'watch', 'following'] as const).map(
            (page) =>
              visited.has(page) && (
                <Activity key={page} mode={activeTab === page ? 'visible' : 'hidden'}>
                  <TourPages
                    page={page}
                    data={rankingsData}
                    currentUser={currentUser}
                    news={newsData}
                    go={setActiveTab}
                    onOpenAuth={handleOpenAuth}
                  />
                </Activity>
              ),
          )}
          {(visited.has('rankings') || visited.has('gtour')) && (
            <Activity mode={activeTab === 'rankings' || activeTab === 'gtour' ? 'visible' : 'hidden'}>
              <RankingsSection
                onNavigate={setActiveTab}
                indoor={activeTab === 'gtour'}
                data={rankingsData}
                currentUser={currentUser}
                onOpenAuth={handleOpenAuth}
              />
            </Activity>
          )}
          {visited.has('gear') && (
            <Activity mode={activeTab === 'gear' ? 'visible' : 'hidden'}>
              <GearEncyclopediaSection
                currentUser={currentUser}
                onOpenBag={() => openBag(currentUser?.squadMemberId ?? 'jmh')}
              />
            </Activity>
          )}
          {visited.has('courses') && (
            <Activity mode={activeTab === 'courses' ? 'visible' : 'hidden'}>
              <CoursesSection
                data={coursesData}
                courseId={courseId}
                onDetail={(id) => setActiveTab('course-' + id)}
                onJumpToBukitJalil={() => setActiveTab('bukit-jalil')}
              />
            </Activity>
          )}
          {visited.has('bukit-jalil') && (
            <Activity mode={activeTab === 'bukit-jalil' ? 'visible' : 'hidden'}>
              <BukitJalilSection data={bukitJalilData} />
            </Activity>
          )}
          {activeTab === 'squad' && syncFailed && (
            <button
              className="mb-3 w-full rounded-xl bg-amber-100 p-3 text-sm"
              onClick={refreshClubState}
              type="button"
            >
              球局数据未同步，点此重新加载
            </button>
          )}
          {activeTab === 'squad' && !syncFailed && syncState === EMPTY_SYNC_STATE && (
            <p role="status" className="mb-2 text-center text-xs text-[#52695D]">
              正在同步球局和战绩…
            </p>
          )}
          {(activeTab === 'squad' || activeTab === 'more') && (
            <SquadSection
              key={currentUser?.id ?? 'guest'}
              ready={clubReady}
              schedule={{extra,skips}}
              page={activeTab === 'more' ? 'more' : page}
              linkedWeek={week}
              onNavigate={setActiveTab}
              onLogout={handleLogout}
              data={squadData}
              records={records}
              boardChanges={board.changes}
              currentUser={currentUser}
              syncState={syncState}
              storageMode={STORAGE_MODE}
              onOpenAuth={handleOpenAuth}
              onRefreshState={refreshClubState}
              onScoreDraftChange={setScoreDraftOpen}
            />
          )}
          {activeTab.startsWith('admin-') && sessionReady && !isAdmin && (
            <p className="p-5">请使用管理员账号登录。</p>
          )}
          {activeTab === 'game' && (
            <GolfGameSection
              defaultPlayerId={currentUser?.squadMemberId ?? null}
              loggedInMemberId={currentUser?.squadMemberId ?? null}
              currentUser={currentUser}
              memberStats={syncState.memberStats}
              avatarsMap={syncState.avatars as Record<string, Partial<CustomAvatarConfig>> | undefined}
              bagsMap={syncState.bags as Record<string, Partial<MemberBagConfig>> | undefined}
              gamePbs={syncState.gamePbs}
              onAvatarSaved={refreshClubState}
            />
          )}
          {activeTab === 'admin-users' && isAdmin && (
            <AdminUsersSection
              currentUser={currentUser}
              storageMode={STORAGE_MODE}
              onRefreshState={refreshClubState}
            />
          )}
          {activeTab === 'admin-analytics' && isAdmin && (
            <AdminAnalyticsSection currentUser={currentUser} storageMode={STORAGE_MODE} />
          )}
        </main>
      </FollowProvider>

      <nav
        aria-label="手机主导航"
        className="mobile-bar fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-green-950/10 bg-white shadow-[0_-4px_20px_#0E3B2B09] lg:hidden"
      >
        {mobileTabs.map(({ id, icon, shortLabel }) => {
          const Icon = id === 'gear' ? GolfClub : icon;
          const selected = id === mobileChannel(activeTab);
          return (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              aria-current={selected ? 'page' : undefined}
              className="relative flex h-15 flex-col items-center justify-center gap-1 text-xs font-semibold text-[#64786D] aria-[current]:bg-[#F1F6F2] aria-[current]:text-[#0E3B2B]"
            >
              {selected && <span className="absolute top-0 h-[3px] w-9 rounded-full bg-[#C59B42]" />}
              <span className="relative">
                <Icon size={21} strokeWidth={selected ? 2.4 : 1.8} />
                <span className="absolute -top-1 left-[80%] flex">{navBadge(id)}</span>
              </span>
              {mobileLabel[id] ?? shortLabel}
            </button>
          );
        })}
      </nav>
      {/* Footer */}
      <footer className="mt-10 hidden lg:block border-t border-[#14533C]/12 bg-white/70 py-6 text-center text-xs text-[#5B6E64]">
        <div className="mx-auto max-w-7xl px-4">
          <p className="font-semibold text-[#0E3B2B]">
            KL Fairway · 吉隆坡高球志 — 专为 The Tropika Bukit Jalil 球友打造
          </p>
          <p className="mt-1">
            中国免梯直连 · 零 Google 阻塞 · 支持本地 Ollama (M4 Pro) & GitHub Actions 每日自动更新 ·{' '}
            {STORAGE_MODE === 'supabase' ? 'Supabase 云端同步已启用' : '账号支持随时接入 Supabase 云同步'}
          </p>
        </div>
      </footer>

      {bagPlayer && (
        <EquipmentBagModal
          isOpen
          initialPlayerId={bagPlayer}
          loggedInMemberId={currentUser?.squadMemberId ?? null}
          memberStats={syncState.memberStats}
          avatarsMap={syncState.avatars as Record<string, Partial<CustomAvatarConfig>> | undefined}
          bagsMap={syncState.bags}
          onClose={() => setBagPlayer(null)}
          onSaved={bagSaved}
        />
      )}
      {bagNotice && (
        <p
          role="status"
          className="pointer-events-none fixed inset-x-4 top-20 z-50 mx-auto max-w-md rounded-xl bg-[#0E3B2B] p-3 text-center text-sm text-white shadow-lg"
        >
          {bagNotice}
        </p>
      )}

      {/* Auth Modal */}
      <AuthModal
        isOpen={authModalOpen}
        initialMode={authModalMode}
        claimedMemberIds={syncState.claimedMemberIds}
        storageMode={STORAGE_MODE}
        onClose={() => setAuthModalOpen(false)}
        onSuccess={handleAuthSuccess}
      />

      {/* Global Floating Scroll-To-Top Button (iOS Safari VisualViewport Top-Anchored, Zero Mid-Screen Drift) */}
      <ScrollToTopButton
        visible={showScrollTop && !authModalOpen && !bagPlayer}
        extraBottomOffset={activeTab === 'game'}
        onClick={handleScrollToTop}
      />
    </div>
    </MagazineData.Provider>
    </Notices.Provider>
  );
}
