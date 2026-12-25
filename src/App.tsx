import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Newspaper,
  Map,
  Flag,
  Trophy,
  Compass,
  Gamepad2,
  Globe,
  MonitorPlay,
  LogIn,
  LogOut,
  UserCheck,
  Shield,
  BarChart3,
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
  MastersPublicState,
  NewsData,
  RankingsData,
  SquadData,
} from './types';
import type { CustomAvatarConfig } from './data/avatarConfig';
import type { MemberBagConfig } from './data/equipmentCatalog';
import { NewsSection } from './components/NewsSection';
import { CoursesSection } from './components/CoursesSection';
import { BukitJalilSection } from './components/BukitJalilSection';
import { SquadSection } from './components/SquadSection';
import { GolfGameSection } from './components/GolfGameSection';
import { RankingsSection } from './components/RankingsSection';
import { IndoorSection } from './components/IndoorSection';
import { GearEncyclopediaSection } from './components/GearEncyclopediaSection';
import { AdminUsersSection } from './components/AdminUsersSection';
import { AdminAnalyticsSection } from './components/AdminAnalyticsSection';
import { AuthModal } from './components/AuthModal';
import { ScrollToTopButton } from './components/ScrollToTopButton';
import { getStickyHeaderHeight, scrollToElementBelowHeader } from './utils/scrollToElement';
import {
  STORAGE_MODE,
  fetchClubSyncState,
  logoutUser,
  restoreSession,
  trackPageView,
} from './services/golfBackend';
import { useAutoAppUpdate } from './hooks/useAutoAppUpdate';

type TabId =
  | 'news'
  | 'rankings'
  | 'gtour'
  | 'gear'
  | 'courses'
  | 'bukit-jalil'
  | 'squad'
  | 'game'
  | 'admin-users'
  | 'admin-analytics';

const VALID_TABS: readonly TabId[] = [
  'news',
  'rankings',
  'gtour',
  'gear',
  'courses',
  'bukit-jalil',
  'squad',
  'game',
  'admin-users',
  'admin-analytics',
];

function isMatchLink() {
  return typeof window !== 'undefined' && window.location.hash === '#masters-2026-panel' &&
    new URLSearchParams(window.location.search).has('match');
}

function getInitialTabFromHash(): TabId {
  if (typeof window === 'undefined') return 'squad';
  const raw = window.location.hash.replace(/^#/, '').trim() as TabId;
  return VALID_TABS.includes(raw) ? raw : 'squad';
}

const BASE_NAV_TABS: { id: TabId; label: string; shortLabel: string; icon: typeof Newspaper }[] = [
  { id: 'squad', label: '球友首页 · 周六球局', shortLabel: '球友首页', icon: Trophy },
  { id: 'news', label: '每日高球速报', shortLabel: '每日速报', icon: Newspaper },
  { id: 'rankings', label: '赛事与世界排名', shortLabel: '赛事排名', icon: Globe },
  { id: 'gtour', label: '室内模拟', shortLabel: '室内模拟', icon: MonitorPlay },
  { id: 'gear', label: '球具装备百科', shortLabel: '球具百科', icon: Wrench },
  { id: 'courses', label: '吉隆坡球场地图', shortLabel: 'KL球场', icon: Map },
  { id: 'bukit-jalil', label: 'Bukit Jalil 主场', shortLabel: '主场18洞', icon: Flag },
  { id: 'game', label: '18洞高球小游戏', shortLabel: '打18洞', icon: Gamepad2 },
];

const EMPTY_SYNC_STATE: ClubSyncState = {
  claimedMemberIds: [],
  memberStats: {},
  rounds: [],
};

export default function App() {
  const [gameChoice, setGameChoice] = useState<import('./utils/clubExtras').GameChoice>();
  const [activeTab, setActiveTabState] = useState<TabId>(getInitialTabFromHash);
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
  const [syncState, setSyncState] = useState<ClubSyncState>(EMPTY_SYNC_STATE);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<'login' | 'register'>('login');
  const [sessionReady, setSessionReady] = useState(false);
  const pendingScoreLink = useRef(isMatchLink());
  const refreshSequence = useRef(0);
  const [scoreDraftOpen, setScoreDraftOpen] = useState(false);
  const [showScrollTop, setShowScrollTop] = useState(false);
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

  const setActiveTab = useCallback((nextTab: TabId) => {
    setActiveTabState(nextTab);
    if (typeof window !== 'undefined') {
      const targetHash = `#${nextTab}`;
      if (window.location.hash !== targetHash) {
        window.history.replaceState(null, '', targetHash);
      }
    }
  }, []);

  useEffect(() => {
    const onHashChange = () => {
      setActiveTabState(getInitialTabFromHash());
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const newsData = newsJson as NewsData;
  const rankingsData = rankingsJson as RankingsData;
  const coursesData = coursesJson as CoursesData;
  const bukitJalilData = bukitJalilJson as BukitJalilData;
  const squadData = squadJson as SquadData;

  const refreshClubState = useCallback(async () => {
    const request = ++refreshSequence.current;
    try {
      const next = await fetchClubSyncState();
      if (request === refreshSequence.current) setSyncState(next);
    } catch {
      // Preserve the last confirmed state on transient errors.
    }
  }, []);

  const acceptMastersScores = (updated: MastersPublicState) => {
    // An earlier refresh must not undo a newly acknowledged score.
    ++refreshSequence.current;
    setSyncState((prev) => ({
      ...prev,
      masters2026: {
        ...(prev.masters2026 ?? updated), scores: updated.scores,
        submittedIds: updated.submittedIds, scorePrivacy: updated.scorePrivacy,
      },
    }));
  };

  useEffect(() => {
    if (activeTab === 'squad' && window.location.hash === '#masters-2026-panel') {
      scrollToElementBelowHeader('masters-2026-panel');
    }
  }, [activeTab]);

  // Resolve the shared link after the roster and session have settled. Later
  // refreshes must never pull a player back while reading or entering a score.
  useEffect(() => {
    if (!pendingScoreLink.current || !sessionReady || authModalOpen || !syncState.masters2026) return;
    const frame = requestAnimationFrame(() => {
      pendingScoreLink.current = false;
      if (!isMatchLink() || activeTab !== 'squad' || document.querySelector('dialog[open]')) return;
      const entry = document.querySelector<HTMLElement>('#masters-2026-panel button[aria-haspopup="dialog"]');
      if (entry) window.scrollTo({
        top: window.scrollY + entry.getBoundingClientRect().top - getStickyHeaderHeight() - 24,
        behavior: 'instant',
      });
    });
    return () => cancelAnimationFrame(frame);
  }, [activeTab, sessionReady, authModalOpen, syncState.masters2026]);

  const activeTabRef = useRef<TabId>(activeTab);
  activeTabRef.current = activeTab;
  const currentUserRef = useRef<AuthUser | null>(currentUser);
  currentUserRef.current = currentUser;
  const sessionReadyRef = useRef(sessionReady);
  sessionReadyRef.current = sessionReady;
  const lastTabTrackAtRef = useRef(0);

  const { updateAvailable, reloading: reloadingSite, reloadNow } = useAutoAppUpdate({
    isBusy: activeTab === 'game' || authModalOpen || scoreDraftOpen,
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
    if (isMatchLink()) {
      pendingScoreLink.current = true;
    } else {
      setActiveTab('squad');
      window.scrollTo({ top: 0, behavior: 'instant' });
    }
    await refreshClubState();
  };

  const handleLogout = async () => {
    await logoutUser();
    setCurrentUser(null);
    if (activeTab === 'admin-users' || activeTab === 'admin-analytics') {
      setActiveTab('squad');
    }
  };

  const isAdmin = currentUser?.squadMemberId === 'jmh';
  const navTabs = isAdmin
    ? [
        ...BASE_NAV_TABS,
        { id: 'admin-users' as TabId, label: '用户管理', shortLabel: '用户管理', icon: Shield },
        { id: 'admin-analytics' as TabId, label: '访问统计', shortLabel: '统计', icon: BarChart3 },
      ]
    : BASE_NAV_TABS;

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
  }, [updateNavScrollHints, navTabs.length]);

  const handleScrollNav = (direction: 'left' | 'right') => {
    const el = navRef.current;
    if (!el) return;
    el.scrollBy({
      left: direction === 'right' ? 210 : -210,
      behavior: 'smooth',
    });
  };

  return (
    <div className="min-h-screen bg-[#F6F4EC] text-[#18241E]">
      {/* Top Augusta Green Header */}
      <header
        data-site-header="true"
        className="sticky top-0 z-30 border-b border-[#C59B42]/30 bg-[#0E3B2B] text-[#F6F4EC] shadow-md"
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <div className="flex items-center justify-between gap-2 py-3.5">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#C59B42]/50 bg-[#14533C] text-[#E5C16C] shadow-inner">
                <Compass className="h-5 w-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h1 className="text-base font-bold tracking-wide text-white sm:text-xl">
                    KL Fairway<span className="hidden min-[480px]:inline"> · 吉隆坡高球志</span>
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
                <div className="flex items-center gap-1.5 rounded-full border border-[#C59B42]/45 bg-[#14533C] px-3 py-1.5 text-xs">
                  <UserCheck className="h-3.5 w-3.5 text-[#E5C16C]" />
                  <span className="font-bold text-white">
                    {currentUser.squadMemberId ? (
                      <>
                        <span className="font-mono-num text-[#E5C16C]">
                          {currentUser.squadMemberId.toUpperCase()}
                        </span>
                        <span className="ml-1 hidden font-normal text-[#CFE2D7] sm:inline">
                          @{currentUser.username}
                        </span>
                      </>
                    ) : (
                      <span className="block max-w-[20vw] truncate">@{currentUser.username}</span>
                    )}
                  </span>
                  <button
                    type="button"
                    onClick={handleLogout}
                    title="退出登录"
                    className="cursor-pointer ml-1 inline-flex items-center gap-1 rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-semibold text-[#D7E8DF] transition hover:bg-white/20 hover:text-white"
                  >
                    <LogOut className="h-3 w-3" />
                    <span className="hidden sm:inline">退出</span>
                  </button>
                </div>
              ) : (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleOpenAuth('login')}
                    className="cursor-pointer inline-flex items-center gap-1 rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-white/20"
                  >
                    <LogIn className="h-3.5 w-3.5 text-[#E5C16C]" />
                    登录
                  </button>
                  <button
                    type="button"
                    onClick={() => handleOpenAuth('register')}
                    className="cursor-pointer rounded-full bg-[#C59B42] px-3 py-1.5 text-xs font-bold text-[#0E3B2B] transition hover:bg-[#D8B25C]"
                  >
                    注册
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Navigation Tabs (enlarged + dynamic horizontal scroll hints) */}
          <div className="relative -mb-px">
            <nav
              ref={navRef}
              onScroll={updateNavScrollHints}
              className="flex items-end gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            >
              {navTabs.map((tab) => {
                const Icon = tab.icon;
                const active = activeTab === tab.id;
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
        {updateAvailable && !scoreDraftOpen && !authModalOpen && (
          <div className="flex items-center justify-center gap-3 border-t border-[#C59B42]/40 bg-[#14533C] px-3 py-2 text-xs">
            <Sparkles className="h-4 w-4 text-[#E5C16C]" />
            <span>发现新版本，请先保存正在填写的内容。</span>
            <button type="button" onClick={reloadNow}
              className="shrink-0 rounded-lg bg-[#E5C16C] px-3 py-1.5 font-bold text-[#0B2D21]">
              更新网站
            </button>
          </div>
        )}
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8">
        {activeTab === 'news' && <NewsSection data={newsData} />}
        {activeTab === 'rankings' && (
          <RankingsSection
            data={rankingsData}
            currentUser={currentUser}
            onOpenAuth={handleOpenAuth}
          />
        )}
        {activeTab === 'gtour' && (
          <IndoorSection data={rankingsData} currentUser={currentUser} onOpenAuth={handleOpenAuth} />
        )}
        {activeTab === 'gear' && <GearEncyclopediaSection currentUser={currentUser} />}
        {activeTab === 'courses' && (
          <CoursesSection
            data={coursesData}
            onJumpToBukitJalil={() => setActiveTab('bukit-jalil')}
          />
        )}
        {activeTab === 'bukit-jalil' && <BukitJalilSection data={bukitJalilData} />}
        {activeTab === 'squad' && (
          <SquadSection
            data={squadData}
            currentUser={currentUser}
            syncState={syncState}
            storageMode={STORAGE_MODE}
            onOpenAuth={handleOpenAuth}
            onRefreshState={refreshClubState}
            onPlay={choice => {
              setGameChoice(choice);
              setActiveTab('game');
              handleScrollToTop();
            }}
            onScoresUpdated={acceptMastersScores}
            onScoreDraftChange={setScoreDraftOpen}
          />
        )}
        {activeTab === 'game' && (
          <GolfGameSection
            initialChoice={gameChoice}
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
          <AdminAnalyticsSection
            currentUser={currentUser}
            storageMode={STORAGE_MODE}
          />
        )}
      </main>

      {/* Footer */}
      <footer className="mt-10 border-t border-[#14533C]/12 bg-white/70 py-6 text-center text-xs text-[#5B6E64]">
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
        visible={showScrollTop && !authModalOpen}
        extraBottomOffset={activeTab === 'game'}
        onClick={handleScrollToTop}
      />
    </div>
  );
}
