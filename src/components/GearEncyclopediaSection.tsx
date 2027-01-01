import { version } from '../utils/notices';
import { Badge, useViewed } from '../hooks/useNotices';
import {
  compareGearNewest,
  computeUnreadGearIds,
  gearSeenStorageKey,
  loadSeenGearIds,
  saveSeenGearIds,
  type AutoAddedGearMeta,
} from '../utils/gearCatalogSort';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Briefcase,
  ChevronRight,
  ExternalLink,
  Filter,
  Search,
  Sparkles,
  Star,
} from 'lucide-react';
import type { AuthUser } from '../types';
import { trackPageView } from '../services/golfBackend';
import {
  CLUB_BRAND_LIST,
  CLUB_CATEGORY_META,
  CLUB_PRODUCTS_2020_2026,
  CLUB_MODELS,
  clubSearch,
  type CatalogClub,
  type ClubBrandId,
  type ClubCategoryId,
  type ClubProductEntry,
} from '../data/gearEncyclopediaClubs';
import {
  SHAFT_BRAND_LIST,
  SHAFT_PRODUCTS_2020_2026,
  SHAFT_USE_META,
  type ShaftBrandId,
  type ShaftProductEntry,
  type ShaftUseId,
} from '../data/gearEncyclopediaShafts';
import {
  SHOE_BRAND_LIST,
  SHOE_PRODUCTS_2020_2026,
  SHOE_SOLE_META,
  type ShoeBrandId,
  type ShoeProductEntry,
  type ShoeSoleTypeId,
} from '../data/gearEncyclopediaShoes';
import {
  TECH_BRAND_LIST,
  TECH_CATEGORY_META,
  TECH_PRODUCTS_CATALOG,
  type TechBrandId,
  type TechCategoryId,
  type TechProductEntry,
} from '../data/gearEncyclopediaTech';
import {
  getClubLaunchPriceCny,
  getShaftLaunchPriceCny,
  getShoeLaunchPriceCny,
} from '../data/gearLaunchPricesCny';
import gearReleasesJson from '../data/gearReleasesDynamic.json';
import gearAutoAddedJson from '../data/gearAutoAdded.json';
import {
  ClubProductVisual,
  EiProfileBars,
  ShaftProductVisual,
  ShoeProductVisual,
  TechProductVisual,
} from './GearProductVisual';
import { acquireDesktopScrollLock } from '../utils/scrollLock';
import { GearStory } from './GearStory';
import { ChannelTabs, ChannelDialog } from './ChannelControls';

interface DynamicGearRelease {
  id: string;
  brand: string;
  category: string;
  categoryLabel: string;
  titleZh: string;
  titleEn: string;
  summaryZh: string;
  detailsZh?: string[];
  publishedAt: string;
  source: string;
  url: string;
  image?: string;
  tags?: string[];
}

interface DynamicGearReleasesPayload {
  updatedAt: string;
  sourceCount: number;
  items: DynamicGearRelease[];
}

interface GearAutoAddedPayload {
  updatedAt: string;
  lastCheckedAt?: string;
  clubs: ClubProductEntry[];
  shafts: ShaftProductEntry[];
  shoes: ShoeProductEntry[];
  tech: TechProductEntry[];
}

function mergeById<T extends { id: string }>(base: T[], added: T[]): T[] {
  const seen = new Set(base.map((item) => item.id));
  const merged = [...base];
  for (const item of added) {
    if (item?.id && !seen.has(item.id)) {
      seen.add(item.id);
      merged.push(item);
    }
  }
  return merged;
}

const GEAR_RELEASES = gearReleasesJson as DynamicGearReleasesPayload;
const GEAR_AUTO_ADDED = gearAutoAddedJson as unknown as GearAutoAddedPayload;

const ALL_CLUBS: CatalogClub[] = [
  ...mergeById(CLUB_PRODUCTS_2020_2026, GEAR_AUTO_ADDED.clubs || []),
  ...CLUB_MODELS,
];
const searchClubs = clubSearch(ALL_CLUBS);
const ALL_SHAFTS = mergeById(SHAFT_PRODUCTS_2020_2026, GEAR_AUTO_ADDED.shafts || []);
const ALL_SHOES = mergeById(SHOE_PRODUCTS_2020_2026, GEAR_AUTO_ADDED.shoes || []);
const ALL_TECH = mergeById(TECH_PRODUCTS_CATALOG, GEAR_AUTO_ADDED.tech || []);

const AUTO_ADDED_BY_MODE: Record<'clubs' | 'shafts' | 'shoes' | 'tech', readonly AutoAddedGearMeta[]> = {
  clubs: GEAR_AUTO_ADDED.clubs || [],
  shafts: GEAR_AUTO_ADDED.shafts || [],
  shoes: GEAR_AUTO_ADDED.shoes || [],
  tech: GEAR_AUTO_ADDED.tech || [],
};
const ALL_AUTO_ADDED_META: readonly AutoAddedGearMeta[] = [
  ...AUTO_ADDED_BY_MODE.clubs,
  ...AUTO_ADDED_BY_MODE.shafts,
  ...AUTO_ADDED_BY_MODE.shoes,
  ...AUTO_ADDED_BY_MODE.tech,
];

export const gearSignals = {
  'gear.catalog.clubs': version(ALL_CLUBS.map(c => c.id).sort()),
  'gear.catalog.shafts': version(ALL_SHAFTS.map(c => c.id).sort()),
  'gear.catalog.shoes': version(ALL_SHOES.map(c => c.id).sort()),
  'gear.catalog.tech': version(ALL_TECH.map(c => c.id).sort()),
  'gear.releases': version(GEAR_RELEASES.items.map(r => r.id).sort()),
};

const MAX_CATALOG_YEAR = Math.max(
  2026,
  ...ALL_CLUBS.map((i) => i.year ?? 0),
  ...ALL_SHAFTS.map((i) => i.year),
  ...ALL_SHOES.map((i) => i.year),
  ...ALL_TECH.map((i) => i.year)
);
const YEAR_OPTIONS = Array.from(
  { length: MAX_CATALOG_YEAR - 2020 + 1 },
  (_, idx) => MAX_CATALOG_YEAR - idx
);
const CLUB_CATEGORIES: ClubCategoryId[] = [
  'driver',
  'fairway',
  'hybrid',
  'iron',
  'wedge',
  'putter',
];
const SHAFT_USES: ShaftUseId[] = ['wood', 'hybrid', 'iron', 'putter'];
const SHOE_SOLE_TYPES: ShoeSoleTypeId[] = ['spiked', 'spikeless'];
const TECH_CATEGORIES: TechCategoryId[] = [
  'launch-monitor',
  'simulator',
  'rangefinder',
  'gps-watch',
  'electric-caddy',
  'smart-sensor',
];

function resolveLocalAsset(path?: string): string | null {
  if (!path) return null;
  if (path.startsWith('http://') || path.startsWith('https://')) return path;
  return `${import.meta.env.BASE_URL}${path.replace(/^\/+/, '')}`;
}

function ForgivenessStars({ score }: { score: number }) {
  return (
    <span className="inline-flex items-center gap-0.5" title={`容错度 ${score}/5`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Star
          key={n}
          className={`h-3 w-3 ${
            n <= score ? 'fill-amber-400 text-amber-400' : 'text-slate-300'
          }`}
        />
      ))}
    </span>
  );
}

interface GearEncyclopediaSectionProps {
  currentUser?: AuthUser | null;
  onOpenBag?: () => void;
}

export function GearEncyclopediaSection({
  currentUser = null,
  onOpenBag,
}: GearEncyclopediaSectionProps = {}) {
  const [sectionMode, setSectionMode] = useState<'clubs' | 'shafts' | 'shoes' | 'tech'>('clubs');

  useEffect(() => {
    if (sectionMode === 'tech') {
      void trackPageView('sub:gear-tech', currentUser);
    }
  }, [sectionMode, currentUser]);
  const [clubBrand, setClubBrand] = useState<ClubBrandId | 'ALL'>('ALL');
  const [clubCategory, setClubCategory] = useState<ClubCategoryId | 'ALL'>('ALL');
  const [clubYear, setClubYear] = useState<number | 'ALL' | 'CLASSIC'>('ALL');

  const [shaftBrand, setShaftBrand] = useState<ShaftBrandId | 'ALL'>('ALL');
  const [shaftUse, setShaftUse] = useState<ShaftUseId | 'ALL'>('ALL');
  const [shaftYear, setShaftYear] = useState<number | 'ALL' | 'CLASSIC'>('ALL');

  const [shoeBrand, setShoeBrand] = useState<ShoeBrandId | 'ALL'>('ALL');
  const [shoeSole, setShoeSole] = useState<ShoeSoleTypeId | 'ALL'>('ALL');
  const [shoeYear, setShoeYear] = useState<number | 'ALL' | 'CLASSIC'>('ALL');

  const [techBrand, setTechBrand] = useState<TechBrandId | 'ALL'>('ALL');
  const [techCategory, setTechCategory] = useState<TechCategoryId | 'ALL'>('ALL');
  const [techYear, setTechYear] = useState<number | 'ALL' | 'CLASSIC'>('ALL');

  const [searchQuery, setSearchQuery] = useState('');
  const [story, setStory] = useState<DynamicGearRelease | null>(null);
  const [showAllReleases, setShowAllReleases] = useState(false);

  const [activeClub, setActiveClub] = useState<CatalogClub | null>(null);
  const [activeShaft, setActiveShaft] = useState<ShaftProductEntry | null>(null);
  const [activeShoe, setActiveShoe] = useState<ShoeProductEntry | null>(null);
  const [activeTech, setActiveTech] = useState<TechProductEntry | null>(null);
  const [failedReleaseImgs, setFailedReleaseImgs] = useState<Record<string, boolean>>({});

  const accountId = currentUser?.id ?? 'guest';
  const [seenState, setSeenState] = useState<{ accountId: string; ids: Set<string> }>(() => ({
    accountId,
    ids: loadSeenGearIds(accountId),
  }));
  const seenGearIds = useMemo(
    () => (seenState.accountId === accountId ? seenState.ids : loadSeenGearIds(accountId)),
    [seenState, accountId]
  );

  useEffect(() => {
    const key = gearSeenStorageKey(accountId);
    const onStorage = (e: StorageEvent) => {
      if (e.key === key) {
        setSeenState({ accountId, ids: loadSeenGearIds(accountId) });
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [accountId]);

  const markGearRead = useCallback(
    (...ids: string[]) => {
      const valid = ids.filter(Boolean);
      if (valid.length === 0) return;
      setSeenState((prev) => {
        const base = prev.accountId === accountId ? prev.ids : loadSeenGearIds(accountId);
        if (valid.every((id) => base.has(id))) return prev;
        const next = new Set(base);
        for (const id of valid) next.add(id);
        saveSeenGearIds(accountId, next);
        return { accountId, ids: next };
      });
    },
    [accountId]
  );

  const unreadGearIds = useMemo(
    () => computeUnreadGearIds(ALL_AUTO_ADDED_META, seenGearIds, GEAR_AUTO_ADDED.updatedAt),
    [seenGearIds]
  );
  const unreadByMode = useMemo(
    () => ({
      clubs: AUTO_ADDED_BY_MODE.clubs.map((i) => i.id).filter((id) => unreadGearIds.has(id)),
      shafts: AUTO_ADDED_BY_MODE.shafts.map((i) => i.id).filter((id) => unreadGearIds.has(id)),
      shoes: AUTO_ADDED_BY_MODE.shoes.map((i) => i.id).filter((id) => unreadGearIds.has(id)),
      tech: AUTO_ADDED_BY_MODE.tech.map((i) => i.id).filter((id) => unreadGearIds.has(id)),
    }),
    [unreadGearIds]
  );
  const totalUnreadGearCount =
    unreadByMode.clubs.length +
    unreadByMode.shafts.length +
    unreadByMode.shoes.length +
    unreadByMode.tech.length;

  const hasDetailModal = Boolean(activeClub || activeShaft || activeShoe || activeTech);

  // Reference-counted desktop scroll lock when detail modal is open
  useEffect(() => {
    if (!hasDetailModal) return;
    const releaseScrollLock = acquireDesktopScrollLock();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setActiveClub(null);
        setActiveShaft(null);
        setActiveShoe(null);
        setActiveTech(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      releaseScrollLock();
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [hasDetailModal]);

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const filteredClubs = useMemo(() => {
    return searchClubs(normalizedQuery).filter(item => {
      if (clubBrand !== 'ALL' && item.brand !== clubBrand && item.parentBrand !== clubBrand) return false;
      if (clubCategory !== 'ALL' && item.category !== clubCategory) return false;
      if (clubYear === 'CLASSIC') return item.year !== null && item.year <= 2019;
      return clubYear === 'ALL' || item.year === clubYear;
    }).sort(compareGearNewest);
  }, [clubBrand, clubCategory, clubYear, normalizedQuery]);

  const filteredShafts = useMemo(() => {
    return ALL_SHAFTS.filter((item) => {
      if (shaftBrand !== 'ALL' && item.brand !== shaftBrand) return false;
      if (shaftUse !== 'ALL' && item.clubUse !== shaftUse) return false;
      if (shaftYear === 'CLASSIC' && item.year > 2019) return false;
      if (typeof shaftYear === 'number' && item.year !== shaftYear) return false;
      if (!normalizedQuery) return true;
      const haystack = [
        item.brand,
        item.name,
        item.series,
        item.tagline,
        item.weightFlex,
        item.launchSpin,
        item.bendProfile,
        item.proUsers,
        item.techHighlights.join(' '),
        String(item.year),
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(normalizedQuery);
    }).sort(compareGearNewest);
  }, [shaftBrand, shaftUse, shaftYear, normalizedQuery]);

  // Exact same-model generation lineage (e.g. P·790 2021 Gen 3 -> 2023 Gen 4 -> 2025 Gen 5)
  const activeClubLineage = useMemo(() => {
    if (!activeClub?.seriesGroup) return [];
    return ALL_CLUBS.filter(
      (c) => c.seriesGroup === activeClub.seriesGroup
    ).sort((a, b) => (a.year ?? 0) - (b.year ?? 0));
  }, [activeClub]);

  // Other models in the same brand & category (e.g. P·770 / P·7CB / P·7MC / Qi alongside P·790)
  const activeClubSiblings = useMemo(() => {
    if (!activeClub) return [];
    const lineageIds = new Set(activeClubLineage.map((c) => c.id));
    return ALL_CLUBS.filter(
      (c) =>
        c.brand === activeClub.brand &&
        c.category === activeClub.category &&
        c.id !== activeClub.id && !lineageIds.has(c.id)
    ).sort((a, b) => (b.year ?? 0) - (a.year ?? 0));
  }, [activeClub, activeClubLineage]);

  const filteredShoes = useMemo(() => {
    return ALL_SHOES.filter((item) => {
      if (shoeBrand !== 'ALL' && item.brand !== shoeBrand) return false;
      if (shoeSole !== 'ALL' && item.soleType !== shoeSole) return false;
      if (shoeYear === 'CLASSIC') {
        if (item.year > 2019) return false;
      } else if (shoeYear !== 'ALL' && item.year !== shoeYear) {
        return false;
      }
      if (!normalizedQuery) return true;
      const haystack = [
        item.brand,
        item.name,
        item.nameEn,
        item.models.join(' '),
        item.tagline,
        item.waterproof,
        item.lacing,
        item.midsoleTech,
        item.outsoleTraction,
        item.fitWidth,
        item.proUsers,
        item.techHighlights.join(' '),
        SHOE_SOLE_META[item.soleType].label,
        String(item.year),
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(normalizedQuery);
    }).sort(compareGearNewest);
  }, [shoeBrand, shoeSole, shoeYear, normalizedQuery]);

  const activeShaftSiblings = useMemo(() => {
    if (!activeShaft) return [];
    return ALL_SHAFTS.filter((s) => s.brand === activeShaft.brand).sort(
      (a, b) => b.year - a.year
    );
  }, [activeShaft]);

  const activeShoeSiblings = useMemo(() => {
    if (!activeShoe) return [];
    return ALL_SHOES.filter(
      (s) => s.brand === activeShoe.brand && s.id !== activeShoe.id
    ).sort((a, b) => b.year - a.year);
  }, [activeShoe]);

  const filteredTech = useMemo(() => {
    return ALL_TECH.filter((item) => {
      if (techBrand !== 'ALL' && item.brand !== techBrand) return false;
      if (techCategory !== 'ALL' && item.category !== techCategory) return false;
      if (techYear === 'CLASSIC') {
        if (item.year > 2019) return false;
      } else if (techYear !== 'ALL' && item.year !== techYear) {
        return false;
      }
      if (!normalizedQuery) return true;
      const haystack = [
        item.brand,
        item.name,
        item.nameEn,
        item.launchPriceCny,
        item.models.join(' '),
        item.tagline,
        item.coreSensorTech,
        item.keyMetrics,
        item.connectivity,
        item.subscriptionInfo,
        item.techHighlights.join(' '),
        TECH_CATEGORY_META[item.category].label,
        String(item.year),
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(normalizedQuery);
    }).sort(compareGearNewest);
  }, [techBrand, techCategory, techYear, normalizedQuery]);

  const activeTechSiblings = useMemo(() => {
    if (!activeTech) return [];
    return ALL_TECH.filter(
      (t) =>
        (t.category === activeTech.category || t.brand === activeTech.brand) &&
        t.id !== activeTech.id
    )
      .sort((a, b) => Number(b.brand === activeTech.brand) - Number(a.brand === activeTech.brand) || b.year - a.year)
      .slice(0, 10);
  }, [activeTech]);

  const visibleReleases = showAllReleases
    ? GEAR_RELEASES.items
    : GEAR_RELEASES.items.slice(0, 6);

  const [page, setPage] = useState<'catalog' | 'releases'>('catalog');
  useViewed(page === 'catalog' ? 'gear.catalog.' + sectionMode : 'gear.releases');
  const [filters, setFilters] = useState(false);
  const filterCount = {
    clubs: [clubBrand, clubCategory, clubYear],
    shafts: [shaftBrand, shaftUse, shaftYear],
    shoes: [shoeBrand, shoeSole, shoeYear],
    tech: [techBrand, techCategory, techYear],
  }[sectionMode].filter((v) => v !== 'ALL').length;
  const products = {
    clubs: filteredClubs,
    shafts: filteredShafts,
    shoes: filteredShoes,
    tech: filteredTech,
  }[sectionMode];
  const count = products.length;
  const [expanded, setExpanded] = useState<{ items: typeof products; limit: number } | null>(null);
  const limit = expanded?.items === products ? expanded.limit : 12;
  function showFirstResult() {
    window.scrollTo({ top: 0, behavior: 'instant' });
  }
  function clearFilters() {
    if (sectionMode === 'clubs') {
      setClubBrand('ALL');
      setClubCategory('ALL');
      setClubYear('ALL');
    }
    if (sectionMode === 'shafts') {
      setShaftBrand('ALL');
      setShaftUse('ALL');
      setShaftYear('ALL');
    }
    if (sectionMode === 'shoes') {
      setShoeBrand('ALL');
      setShoeSole('ALL');
      setShoeYear('ALL');
    }
    if (sectionMode === 'tech') {
      setTechBrand('ALL');
      setTechCategory('ALL');
      setTechYear('ALL');
    }
  }
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-xl font-bold text-[#0E3B2B]">球具装备百科</h2>
        {onOpenBag && (
          <button
            type="button"
            onClick={onOpenBag}
            aria-haspopup="dialog"
            className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl border border-[#C59B42]/45 bg-[#FAF7EE] px-3 text-sm font-bold text-[#785918]"
          >
            <Briefcase size={16} aria-hidden />
            {currentUser?.squadMemberId ? '我的球包' : '球友球包'}
          </button>
        )}
      </div>
      <ChannelTabs
        label="装备频道" notices="gear"
        extraUnread={(tab) => tab === 'catalog' && totalUnreadGearCount > 0}
        items={
          [
            ['catalog', '装备查询'],
            ['releases', '新品速递'],
          ] as const
        }
        value={page}
        onChange={setPage}
      />
      {page === 'releases' && (
        <p className="text-xs text-[#52695D]">
          {GEAR_RELEASES.items.length ? '更新于 ' + GEAR_RELEASES.updatedAt : '暂无新品速递'}
        </p>
      )}
      {page === 'releases' && GEAR_RELEASES.items.length > 0 && (
        <section
          id="gear-releases-section"
          className="scroll-mt-36 rounded-2xl border border-amber-200/80 bg-gradient-to-b from-amber-50/60 to-white p-4 shadow-sm sm:p-5"
        >
          <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-500 text-white shadow-sm">
                <Sparkles className="h-4 w-4" />
              </span>
              <div>
                <h3 className="text-base font-extrabold text-slate-900 sm:text-lg">
                  球具新品、评测与球员球包
                </h3>
                <p className="text-[11px] text-slate-500 sm:text-xs">
                  每日追踪球具媒体，按装备种类和球员球包分类整理
                </p>
              </div>
            </div>
            {GEAR_RELEASES.items.length > 6 && (
              <button
                type="button"
                onClick={() => setShowAllReleases((v) => !v)}
                className="rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-bold text-amber-800 transition hover:bg-amber-50"
              >
                {showAllReleases ? '收起部分速递' : `展开全部 ${GEAR_RELEASES.items.length} 条资讯`}
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {visibleReleases.map((item) => {
              const imgSrc = !failedReleaseImgs[item.id] ? resolveLocalAsset(item.image) : null;
              return (
                <article
                  key={item.id}
                  className="group relative flex flex-col overflow-hidden rounded-2xl border border-slate-200/90 focus-within:ring-2 focus-within:ring-emerald-700 bg-white shadow-xs transition hover:-translate-y-0.5 hover:border-emerald-300 hover:shadow-md"
                >
                  <div className="relative h-36 w-full overflow-hidden bg-gradient-to-br from-slate-800 to-emerald-950">
                    {imgSrc ? (
                      <img
                        src={imgSrc}
                        alt={item.titleZh}
                        loading="lazy"
                        onError={() => setFailedReleaseImgs((prev) => ({ ...prev, [item.id]: true }))}
                        className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                      />
                    ) : (
                      <div className="flex h-full w-full flex-col items-center justify-center p-4 text-center">
                        <span className="text-xs font-black tracking-widest text-amber-300">
                          {item.brand.toUpperCase()}
                        </span>
                        <span className="mt-1 text-[11px] font-semibold text-white/80">
                          {item.categoryLabel}
                        </span>
                      </div>
                    )}
                    <div className="pointer-events-none absolute inset-x-0 bottom-0 h-12 bg-gradient-to-t from-black/65 to-transparent" />
                    <div className="absolute left-2.5 top-2.5 flex items-center gap-1.5">
                      <span className="rounded-md bg-emerald-700/95 px-2 py-0.5 text-[10px] font-bold text-white">
                        {item.brand}
                      </span>
                      <span className="rounded-md bg-black/75 px-2 py-0.5 text-[10px] font-semibold text-amber-200">
                        {item.categoryLabel}
                      </span>
                    </div>
                    <span className="absolute bottom-2 right-2.5 text-[10px] font-semibold text-white/90">
                      {item.publishedAt}
                    </span>
                  </div>

                  <div className="flex flex-1 flex-col p-3.5">
                    <h4 className="line-clamp-2 text-sm font-bold leading-snug text-slate-900">
                      {item.titleZh}
                    </h4>
                    <p className="mt-1.5 line-clamp-3 flex-1 text-xs leading-relaxed text-slate-600">
                      {item.summaryZh}
                    </p>
                    <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2.5 text-[11px]">
                      <span className="font-medium text-slate-400">{item.source}</span>
                      <button
                        type="button"
                        aria-haspopup="dialog"
                        aria-label={'阅读全文 · ' + item.titleZh}
                        onClick={() => setStory(item)}
                        className="inline-flex cursor-pointer items-center gap-1 text-xs font-bold text-emerald-700 after:absolute after:inset-0 hover:text-emerald-900"
                      >
                        阅读全文
                        <ChevronRight className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
          {story && (
            <GearStory
              item={story}
              photo={failedReleaseImgs[story.id] ? null : resolveLocalAsset(story.image)}
              onClose={() => setStory(null)}
            />
          )}
        </section>
      )}

      {page === 'catalog' && (
        <>
          <div className="sticky top-[var(--site-header-height,57px)] z-10 space-y-2 bg-[#F6F4EC] py-1">
            <div className="flex gap-2">
              <div className="relative min-w-0 flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="search"
                  aria-label="搜索装备"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    showFirstResult();
                  }}
                  placeholder={
                    sectionMode === 'clubs'
                      ? '搜品牌、型号或技术，如三浦、P790、699 Pro'
                      : sectionMode === 'shafts'
                        ? '搜杆身/球星：Ventus、Tour AD VF、Modus...'
                        : sectionMode === 'shoes'
                          ? '搜球鞋/特点：ECCO、防水、BOA、宽脚、无钉...'
                          : '搜电子装备：TrackMan、Foresight、GOLFZON、佳明、测距仪、电子球童...'
                  }
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-base text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:bg-white focus:outline-none sm:text-xs"
                />
              </div>

              <button
                type="button"
                onClick={() => setFilters(true)}
                aria-haspopup="dialog"
                className="flex min-h-11 shrink-0 items-center gap-1 rounded-xl bg-[#0E3B2B] px-3 text-sm font-semibold text-white"
              >
                <Filter size={15} />
                筛选{filterCount > 0 ? ' · ' + filterCount : ''}
              </button>
            </div>
            <ChannelTabs
              label="装备种类" notices="gear.catalog"
              extraUnread={(mode) => unreadByMode[mode].length > 0}
              items={
                [
                  ['clubs', '球杆'],
                  ['shafts', '杆身'],
                  ['shoes', '球鞋'],
                  ['tech', '电子装备'],
                ] as const
              }
              value={sectionMode}
              onChange={(v) => {
                setSectionMode(v);
                showFirstResult();
              }}
            />
          </div>
          {filters && (
            <ChannelDialog title="筛选装备" onClose={() => setFilters(false)}>
              <div className="gear-choices">
                {sectionMode === 'clubs' ? (
                  <div className="mt-4 space-y-3 border-t border-slate-100 pt-3.5">
                    {/* Brand Filter */}
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="mr-1 inline-flex items-center gap-1 text-[11px] font-bold text-slate-500">
                        <Filter className="h-3 w-3" /> 品牌:
                      </span>
                      <button
                        type="button"
                        onClick={() => setClubBrand('ALL')}
                        className={`rounded-full px-2.5 py-1 text-xs font-bold transition ${
                          clubBrand === 'ALL'
                            ? 'bg-emerald-800 text-white'
                            : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                        }`}
                      >
                        全部品牌
                      </button>
                      {CLUB_BRAND_LIST.map((b) => (
                        <button
                          key={b}
                          type="button"
                          onClick={() => setClubBrand(b)}
                          className={`rounded-full px-2.5 py-1 text-xs font-semibold transition ${
                            clubBrand === b
                              ? 'bg-emerald-800 text-white'
                              : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                          }`}
                        >
                          {b === 'Wilson Staff' ? 'Wilson Staff (W/S)' : b === 'Bridgestone' ? 'Bridgestone (B)' : b}
                        </button>
                      ))}
                    </div>

                    {/* Category Filter */}
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="mr-1 text-[11px] font-bold text-slate-500">品类:</span>
                      <button
                        type="button"
                        onClick={() => setClubCategory('ALL')}
                        className={`rounded-full px-2.5 py-1 text-xs font-bold transition ${
                          clubCategory === 'ALL'
                            ? 'bg-amber-600 text-white'
                            : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                        }`}
                      >
                        全品类
                      </button>
                      {CLUB_CATEGORIES.map((cat) => (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => setClubCategory(cat)}
                          className={`rounded-full px-2.5 py-1 text-xs font-semibold transition ${
                            clubCategory === cat
                              ? 'bg-amber-600 text-white'
                              : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                          }`}
                        >
                          {CLUB_CATEGORY_META[cat].icon} {CLUB_CATEGORY_META[cat].short}
                        </button>
                      ))}
                    </div>

                    {/* Year Filter */}
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="mr-1 text-[11px] font-bold text-slate-500">年份:</span>
                      <button
                        type="button"
                        onClick={() => setClubYear('ALL')}
                        className={`rounded-full px-2.5 py-1 text-xs font-bold transition ${
                          clubYear === 'ALL'
                            ? 'bg-slate-800 text-white'
                            : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                        }`}
                      >
                        全部年份
                      </button>
                      {YEAR_OPTIONS.map((yr) => (
                        <button
                          key={yr}
                          type="button"
                          onClick={() => setClubYear(yr)}
                          className={`rounded-full px-2.5 py-1 text-xs font-semibold transition ${
                            clubYear === yr
                              ? 'bg-slate-800 text-white'
                              : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                          }`}
                        >
                          {yr}
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() => setClubYear('CLASSIC')}
                        className={`rounded-full px-2.5 py-1 text-xs font-semibold transition ${
                          clubYear === 'CLASSIC'
                            ? 'bg-slate-800 text-white'
                            : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                        }`}
                      >
                        2019 及以前经典
                      </button>
                    </div>
                  </div>
                ) : sectionMode === 'shafts' ? (
                  <div className="mt-4 space-y-3 border-t border-slate-100 pt-3.5">
                    {/* Shaft Brand Filter */}
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="mr-1 inline-flex items-center gap-1 text-[11px] font-bold text-slate-500">
                        <Filter className="h-3 w-3" /> 杆身品牌:
                      </span>
                      <button
                        type="button"
                        onClick={() => setShaftBrand('ALL')}
                        className={`rounded-full px-2.5 py-1 text-xs font-bold transition ${
                          shaftBrand === 'ALL'
                            ? 'bg-emerald-800 text-white'
                            : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                        }`}
                      >
                        全部杆身品牌
                      </button>
                      {SHAFT_BRAND_LIST.map((b) => (
                        <button
                          key={b}
                          type="button"
                          onClick={() => setShaftBrand(b)}
                          className={`rounded-full px-2.5 py-1 text-xs font-semibold transition ${
                            shaftBrand === b
                              ? 'bg-emerald-800 text-white'
                              : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                          }`}
                        >
                          {b}
                        </button>
                      ))}
                    </div>

                    {/* Shaft Use Filter */}
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="mr-1 text-[11px] font-bold text-slate-500">适用球杆:</span>
                      <button
                        type="button"
                        onClick={() => setShaftUse('ALL')}
                        className={`rounded-full px-2.5 py-1 text-xs font-bold transition ${
                          shaftUse === 'ALL'
                            ? 'bg-amber-600 text-white'
                            : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                        }`}
                      >
                        全部用途
                      </button>
                      {SHAFT_USES.map((use) => (
                        <button
                          key={use}
                          type="button"
                          onClick={() => setShaftUse(use)}
                          className={`rounded-full px-2.5 py-1 text-xs font-semibold transition ${
                            shaftUse === use
                              ? 'bg-amber-600 text-white'
                              : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                          }`}
                        >
                          {SHAFT_USE_META[use].short}
                        </button>
                      ))}
                    </div>

                    {/* Shaft Year Filter */}
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="mr-1 text-[11px] font-bold text-slate-500">发布年份:</span>
                      <button
                        type="button"
                        onClick={() => setShaftYear('ALL')}
                        className={`rounded-full px-2.5 py-1 text-xs font-bold transition ${
                          shaftYear === 'ALL'
                            ? 'bg-slate-800 text-white'
                            : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                        }`}
                      >
                        全部年代（不限年限）
                      </button>
                      {YEAR_OPTIONS.map((yr) => (
                        <button
                          key={yr}
                          type="button"
                          onClick={() => setShaftYear(yr)}
                          className={`rounded-full px-2.5 py-1 text-xs font-semibold transition ${
                            shaftYear === yr
                              ? 'bg-slate-800 text-white'
                              : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                          }`}
                        >
                          {yr}
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() => setShaftYear('CLASSIC')}
                        className={`rounded-full px-2.5 py-1 text-xs font-semibold transition ${
                          shaftYear === 'CLASSIC'
                            ? 'bg-slate-800 text-white'
                            : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                        }`}
                      >
                        2019 及以前经典
                      </button>
                    </div>
                  </div>
                ) : sectionMode === 'shoes' ? (
                  <div className="mt-4 space-y-3 border-t border-slate-100 pt-3.5">
                    {/* Shoe Brand Filter */}
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="mr-1 inline-flex items-center gap-1 text-[11px] font-bold text-slate-500">
                        <Filter className="h-3 w-3" /> 球鞋品牌:
                      </span>
                      <button
                        type="button"
                        onClick={() => setShoeBrand('ALL')}
                        className={`rounded-full px-2.5 py-1 text-xs font-bold transition ${
                          shoeBrand === 'ALL'
                            ? 'bg-emerald-800 text-white'
                            : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                        }`}
                      >
                        全部品牌
                      </button>
                      {SHOE_BRAND_LIST.map((b) => (
                        <button
                          key={b}
                          type="button"
                          onClick={() => setShoeBrand(b)}
                          className={`rounded-full px-2.5 py-1 text-xs font-semibold transition ${
                            shoeBrand === b
                              ? 'bg-emerald-800 text-white'
                              : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                          }`}
                        >
                          {b}
                        </button>
                      ))}
                    </div>

                    {/* Shoe Sole Type Filter */}
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="mr-1 text-[11px] font-bold text-slate-500">鞋底类型:</span>
                      <button
                        type="button"
                        onClick={() => setShoeSole('ALL')}
                        className={`rounded-full px-2.5 py-1 text-xs font-bold transition ${
                          shoeSole === 'ALL'
                            ? 'bg-amber-600 text-white'
                            : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                        }`}
                      >
                        全部 (有钉 + 无钉)
                      </button>
                      {SHOE_SOLE_TYPES.map((st) => (
                        <button
                          key={st}
                          type="button"
                          onClick={() => setShoeSole(st)}
                          className={`rounded-full px-2.5 py-1 text-xs font-semibold transition ${
                            shoeSole === st
                              ? 'bg-amber-600 text-white'
                              : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                          }`}
                        >
                          {SHOE_SOLE_META[st].label}
                        </button>
                      ))}
                    </div>

                    {/* Shoe Year Filter */}
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="mr-1 text-[11px] font-bold text-slate-500">主推年份:</span>
                      <button
                        type="button"
                        onClick={() => setShoeYear('ALL')}
                        className={`rounded-full px-2.5 py-1 text-xs font-bold transition ${
                          shoeYear === 'ALL'
                            ? 'bg-slate-800 text-white'
                            : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                        }`}
                      >
                        全部年份
                      </button>
                      {YEAR_OPTIONS.map((yr) => (
                        <button
                          key={yr}
                          type="button"
                          onClick={() => setShoeYear(yr)}
                          className={`rounded-full px-2.5 py-1 text-xs font-semibold transition ${
                            shoeYear === yr
                              ? 'bg-slate-800 text-white'
                              : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                          }`}
                        >
                          {yr}
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() => setShoeYear('CLASSIC')}
                        className={`rounded-full px-2.5 py-1 text-xs font-semibold transition ${
                          shoeYear === 'CLASSIC'
                            ? 'bg-slate-800 text-white'
                            : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                        }`}
                      >
                        2019 及以前经典
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="mt-4 space-y-3 border-t border-slate-100 pt-3.5">
                    {/* Tech Brand Filter */}
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="mr-1 inline-flex items-center gap-1 text-[11px] font-bold text-slate-500">
                        <Filter className="h-3 w-3" /> 电子品牌:
                      </span>
                      <button
                        type="button"
                        onClick={() => setTechBrand('ALL')}
                        className={`rounded-full px-2.5 py-1 text-xs font-bold transition ${
                          techBrand === 'ALL'
                            ? 'bg-emerald-800 text-white'
                            : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                        }`}
                      >
                        全部品牌
                      </button>
                      {TECH_BRAND_LIST.map((b) => (
                        <button
                          key={b}
                          type="button"
                          onClick={() => setTechBrand(b)}
                          className={`rounded-full px-2.5 py-1 text-xs font-semibold transition ${
                            techBrand === b
                              ? 'bg-emerald-800 text-white'
                              : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                          }`}
                        >
                          {b}
                        </button>
                      ))}
                    </div>

                    {/* Tech Category Filter */}
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="mr-1 text-[11px] font-bold text-slate-500">品类:</span>
                      <button
                        type="button"
                        onClick={() => setTechCategory('ALL')}
                        className={`rounded-full px-2.5 py-1 text-xs font-bold transition ${
                          techCategory === 'ALL'
                            ? 'bg-amber-600 text-white'
                            : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                        }`}
                      >
                        全品类
                      </button>
                      {TECH_CATEGORIES.map((cat) => (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => setTechCategory(cat)}
                          className={`rounded-full px-2.5 py-1 text-xs font-semibold transition ${
                            techCategory === cat
                              ? 'bg-amber-600 text-white'
                              : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                          }`}
                        >
                          {TECH_CATEGORY_META[cat].icon} {TECH_CATEGORY_META[cat].short}
                        </button>
                      ))}
                    </div>

                    {/* Tech Year Filter */}
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="mr-1 text-[11px] font-bold text-slate-500">发布年份:</span>
                      <button
                        type="button"
                        onClick={() => setTechYear('ALL')}
                        className={`rounded-full px-2.5 py-1 text-xs font-bold transition ${
                          techYear === 'ALL'
                            ? 'bg-slate-800 text-white'
                            : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                        }`}
                      >
                        全部年份
                      </button>
                      {YEAR_OPTIONS.map((yr) => (
                        <button
                          key={yr}
                          type="button"
                          onClick={() => setTechYear(yr)}
                          className={`rounded-full px-2.5 py-1 text-xs font-semibold transition ${
                            techYear === yr
                              ? 'bg-slate-800 text-white'
                              : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                          }`}
                        >
                          {yr}
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() => setTechYear('CLASSIC')}
                        className={`rounded-full px-2.5 py-1 text-xs font-semibold transition ${
                          techYear === 'CLASSIC'
                            ? 'bg-slate-800 text-white'
                            : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                        }`}
                      >
                        2019 及以前经典
                      </button>
                    </div>
                  </div>
                )}
              </div>
              <div className="sticky bottom-0 mt-3 flex gap-2 bg-[#F6F4EC] py-2">
                <button
                  type="button"
                  onClick={clearFilters}
                  className="min-h-11 rounded-xl border border-green-950/20 px-4 text-sm font-bold"
                >
                  清除条件
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setFilters(false);
                    showFirstResult();
                  }}
                  className="flex-1 rounded-xl bg-[#0E3B2B] text-sm font-bold text-white"
                >
                  查看 {count} 项结果
                </button>
              </div>
            </ChannelDialog>
          )}
          {/* Results Grid */}
          {sectionMode === 'clubs' ? (
            <section className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-xs text-slate-500">
                <span>
                  当前筛选显示 <strong className="text-slate-900">{filteredClubs.length}</strong>{' '}
                  条球杆档案（按最新发布排序）
                </span>
                <div className="flex items-center gap-3">
                  {unreadByMode.clubs.length > 0 && (
                    <button
                      type="button"
                      onClick={() => markGearRead(...unreadByMode.clubs)}
                      className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full bg-red-50 px-2.5 py-0.5 text-[11px] font-bold text-red-700 ring-1 ring-red-200 hover:bg-red-100"
                    >
                      <Badge dot />
                      {unreadByMode.clubs.length} 款新品 · 标为已读
                    </button>
                  )}
                  {(clubBrand !== 'ALL' || clubCategory !== 'ALL' || clubYear !== 'ALL' || searchQuery) && (
                    <button
                      type="button"
                      onClick={() => {
                        setClubBrand('ALL');
                        setClubCategory('ALL');
                        setClubYear('ALL');
                        setSearchQuery('');
                      }}
                      className="shrink-0 font-bold text-emerald-700 hover:underline"
                    >
                      重置筛选
                    </button>
                  )}
                </div>
              </div>

              {filteredClubs.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
                  未找到匹配的球杆型号，试试切换年份或清空搜索关键词。
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {filteredClubs.slice(0, limit).map((club) => {
                    const isNew = unreadGearIds.has(club.id);
                    const releasedAt = 'releasedAt' in club ? club.releasedAt : undefined;
                    return (
                    <button
                      key={club.id}
                      type="button"
                      onClick={() => {
                        if (isNew) markGearRead(club.id);
                        setActiveClub(club);
                      }}
                      className={`group flex flex-col rounded-2xl border bg-white p-3.5 text-left shadow-xs transition hover:-translate-y-0.5 hover:border-emerald-400 hover:shadow-md ${
                        isNew ? 'border-red-300/90 ring-1 ring-red-100' : 'border-slate-200/90'
                      }`}
                    >
                      <ClubProductVisual club={club} compact />

                      <div className="mt-3 flex items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {isNew && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-red-50 px-2 py-0.5 text-[10px] font-extrabold text-red-700 ring-1 ring-red-200">
                              <Badge dot />
                              新品
                            </span>
                          )}
                          <span className="rounded-md bg-emerald-50 px-2 py-0.5 text-[11px] font-extrabold text-emerald-800">
                            {club.parentBrand ? `${club.parentBrand} · ${club.brand}` : club.brand}
                          </span>
                          <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
                            {CLUB_CATEGORY_META[club.category].icon}{' '}
                            {CLUB_CATEGORY_META[club.category].short}
                          </span>
                        </div>
                        {!('reference' in club) && <ForgivenessStars score={club.forgiveness} />}
                      </div>

                      <h3 className="mt-2 text-base font-extrabold text-slate-900 group-hover:text-emerald-800">
                        {club.name}
                      </h3>
                      {'reference' in club ? (
                        <div className="mt-auto flex w-full items-center justify-between gap-2 pt-3 text-xs">
                          <span className="text-slate-500">{club.referenceLabel}</span>
                          <span className="shrink-0 font-bold text-emerald-700">查看型号 →</span>
                        </div>
                      ) : (
                        <>
                          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                            <div className="inline-flex w-fit items-center gap-1 rounded-lg bg-rose-50 px-2 py-0.5 text-[11px] font-extrabold text-rose-700 ring-1 ring-rose-200/80">
                              <span>首发参考价</span>
                              <span>{getClubLaunchPriceCny(club)}</span>
                            </div>
                            {releasedAt && (
                              <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-slate-600">
                                {releasedAt}
                              </span>
                            )}
                          </div>
                          <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-slate-600">
                            {club.tagline}
                          </p>

                          {/* Quick Hardware Specs */}
                          <div className="mt-3 space-y-1.5 rounded-xl bg-slate-50 p-2.5 text-[11px] text-slate-700">
                            <div className="flex items-start gap-1.5">
                              <span className="shrink-0 font-bold text-slate-500">杆头重量:</span>
                              <span className="line-clamp-1">{club.headWeight}</span>
                            </div>
                            <div className="flex items-start gap-1.5">
                              <span className="shrink-0 font-bold text-slate-500">材质工艺:</span>
                              <span className="line-clamp-1">{club.crownMaterial}</span>
                            </div>
                            <div className="flex items-start gap-1.5">
                              <span className="shrink-0 font-bold text-slate-500">Stock杆身:</span>
                              <span className="line-clamp-1">{club.stockShafts}</span>
                            </div>
                          </div>

                          <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2.5 text-xs">
                            <span className="truncate text-[11px] font-medium text-slate-500">
                              {club.models.length} 款衍生型号 · {club.launchSpin}
                            </span>
                            <span className="shrink-0 font-bold text-emerald-700 group-hover:translate-x-0.5 transition">
                              技术详情 →
                            </span>
                          </div>
                        </>
                      )}
                    </button>
                    );
                  })}
                </div>
              )}
            </section>
          ) : sectionMode === 'shafts' ? (
            <section className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-xs text-slate-500">
                <span>
                  当前筛选显示 <strong className="text-slate-900">{filteredShafts.length}</strong>{' '}
                  个顶级杆身系列（按最新发布排序）
                </span>
                <div className="flex items-center gap-3">
                  {unreadByMode.shafts.length > 0 && (
                    <button
                      type="button"
                      onClick={() => markGearRead(...unreadByMode.shafts)}
                      className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full bg-red-50 px-2.5 py-0.5 text-[11px] font-bold text-red-700 ring-1 ring-red-200 hover:bg-red-100"
                    >
                      <Badge dot />
                      {unreadByMode.shafts.length} 款新品 · 标为已读
                    </button>
                  )}
                  {(shaftBrand !== 'ALL' || shaftUse !== 'ALL' || shaftYear !== 'ALL' || searchQuery) && (
                    <button
                      type="button"
                      onClick={() => {
                        setShaftBrand('ALL');
                        setShaftUse('ALL');
                        setShaftYear('ALL');
                        setSearchQuery('');
                      }}
                      className="shrink-0 font-bold text-emerald-700 hover:underline"
                    >
                      重置筛选
                    </button>
                  )}
                </div>
              </div>

              {filteredShafts.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
                  未找到匹配的杆身产品，试试切换筛选条件或搜索关键词。
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {filteredShafts.slice(0, limit).map((shaft) => {
                    const isNew = unreadGearIds.has(shaft.id);
                    return (
                    <button
                      key={shaft.id}
                      type="button"
                      onClick={() => {
                        if (isNew) markGearRead(shaft.id);
                        setActiveShaft(shaft);
                      }}
                      className={`group flex flex-col rounded-2xl border bg-white p-3.5 text-left shadow-xs transition hover:-translate-y-0.5 hover:border-emerald-400 hover:shadow-md ${
                        isNew ? 'border-red-300/90 ring-1 ring-red-100' : 'border-slate-200/90'
                      }`}
                    >
                      <ShaftProductVisual shaft={shaft} compact />

                      <div className="mt-3 flex items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {isNew && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-red-50 px-2 py-0.5 text-[10px] font-extrabold text-red-700 ring-1 ring-red-200">
                              <Badge dot />
                              新品
                            </span>
                          )}
                          <span className="rounded-md bg-sky-50 px-2 py-0.5 text-[11px] font-extrabold text-sky-900">
                            {shaft.brand}
                          </span>
                        </div>
                        <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
                          {SHAFT_USE_META[shaft.clubUse].short}
                        </span>
                      </div>

                      <h3 className="mt-2 text-base font-extrabold text-slate-900 group-hover:text-emerald-800">
                        {shaft.name}
                      </h3>
                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                        <div className="inline-flex w-fit items-center gap-1 rounded-lg bg-rose-50 px-2 py-0.5 text-[11px] font-extrabold text-rose-700 ring-1 ring-rose-200/80">
                          <span>首发参考价</span>
                          <span>{getShaftLaunchPriceCny(shaft)}</span>
                        </div>
                        {shaft.releasedAt && (
                          <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-slate-600">
                            {shaft.releasedAt}
                          </span>
                        )}
                      </div>
                      <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-slate-600">
                        {shaft.tagline}
                      </p>

                      {/* Compact EI Stiffness Bars */}
                      <div className="mt-3 rounded-xl bg-slate-50 p-2.5">
                        <div className="mb-1.5 flex items-center justify-between text-[10px] font-bold text-slate-500">
                          <span>EI 刚度分布</span>
                          <span className="text-slate-700">{shaft.launchSpin}</span>
                        </div>
                        <EiProfileBars ei={shaft.eiProfile} compact />
                      </div>

                      <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2.5 text-xs">
                        <span className="truncate text-[11px] font-medium text-slate-500">
                          扭矩 {shaft.torque}
                        </span>
                        <span className="shrink-0 font-bold text-emerald-700 group-hover:translate-x-0.5 transition">
                          完整参数 →
                        </span>
                      </div>
                    </button>
                    );
                  })}
                </div>
              )}
            </section>
          ) : sectionMode === 'shoes' ? (
            <section className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-xs text-slate-500">
                <span>
                  当前筛选显示 <strong className="text-slate-900">{filteredShoes.length}</strong>{' '}
                  款热门高尔夫球鞋（按最新发布排序）
                </span>
                <div className="flex items-center gap-3">
                  {unreadByMode.shoes.length > 0 && (
                    <button
                      type="button"
                      onClick={() => markGearRead(...unreadByMode.shoes)}
                      className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full bg-red-50 px-2.5 py-0.5 text-[11px] font-bold text-red-700 ring-1 ring-red-200 hover:bg-red-100"
                    >
                      <Badge dot />
                      {unreadByMode.shoes.length} 款新品 · 标为已读
                    </button>
                  )}
                  {(shoeBrand !== 'ALL' || shoeSole !== 'ALL' || shoeYear !== 'ALL' || searchQuery) && (
                    <button
                      type="button"
                      onClick={() => {
                        setShoeBrand('ALL');
                        setShoeSole('ALL');
                        setShoeYear('ALL');
                        setSearchQuery('');
                      }}
                      className="shrink-0 font-bold text-emerald-700 hover:underline"
                    >
                      重置筛选
                    </button>
                  )}
                </div>
              </div>

              {filteredShoes.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
                  未找到匹配的高尔夫球鞋，试试切换筛选条件或清空关键词。
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {filteredShoes.slice(0, limit).map((shoe) => {
                    const isNew = unreadGearIds.has(shoe.id);
                    return (
                    <button
                      key={shoe.id}
                      type="button"
                      onClick={() => {
                        if (isNew) markGearRead(shoe.id);
                        setActiveShoe(shoe);
                      }}
                      className={`group flex flex-col rounded-2xl border bg-white p-3.5 text-left shadow-xs transition hover:-translate-y-0.5 hover:border-emerald-400 hover:shadow-md ${
                        isNew ? 'border-red-300/90 ring-1 ring-red-100' : 'border-slate-200/90'
                      }`}
                    >
                      <ShoeProductVisual shoe={shoe} compact />

                      <div className="mt-3 flex items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {isNew && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-red-50 px-2 py-0.5 text-[10px] font-extrabold text-red-700 ring-1 ring-red-200">
                              <Badge dot />
                              新品
                            </span>
                          )}
                          <span className="rounded-md bg-emerald-50 px-2 py-0.5 text-[11px] font-extrabold text-emerald-800">
                            {shoe.brand}
                          </span>
                          <span
                            className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                              shoe.soleType === 'spiked'
                                ? 'bg-slate-900 text-white'
                                : 'bg-amber-100 text-amber-900'
                            }`}
                          >
                            {SHOE_SOLE_META[shoe.soleType].short}
                          </span>
                        </div>
                        <ForgivenessStars score={shoe.comfortRating} />
                      </div>

                      <h3 className="mt-2 text-base font-extrabold text-slate-900 group-hover:text-emerald-800">
                        {shoe.name}
                      </h3>
                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                        <div className="inline-flex w-fit items-center gap-1 rounded-lg bg-rose-50 px-2 py-0.5 text-[11px] font-extrabold text-rose-700 ring-1 ring-rose-200/80">
                          <span>首发参考价</span>
                          <span>{getShoeLaunchPriceCny(shoe)}</span>
                        </div>
                        {shoe.releasedAt && (
                          <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-slate-600">
                            {shoe.releasedAt}
                          </span>
                        )}
                      </div>
                      <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-slate-600">
                        {shoe.tagline}
                      </p>

                      <div className="mt-3 space-y-1.5 rounded-xl bg-slate-50 p-2.5 text-[11px] text-slate-700">
                        <div className="flex items-start gap-1.5">
                          <span className="shrink-0 font-bold text-slate-500">防水保护:</span>
                          <span className="line-clamp-1">{shoe.waterproof}</span>
                        </div>
                        <div className="flex items-start gap-1.5">
                          <span className="shrink-0 font-bold text-slate-500">中底科技:</span>
                          <span className="line-clamp-1">{shoe.midsoleTech}</span>
                        </div>
                        <div className="flex items-start gap-1.5">
                          <span className="shrink-0 font-bold text-slate-500">鞋楦宽窄:</span>
                          <span className="line-clamp-1">{shoe.fitWidth}</span>
                        </div>
                      </div>

                      <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2.5 text-xs">
                        <span className="truncate text-[11px] font-medium text-slate-500">
                          抓地 {shoe.tractionRating}/5 · 舒适 {shoe.comfortRating}/5
                        </span>
                        <span className="shrink-0 font-bold text-emerald-700 group-hover:translate-x-0.5 transition">
                          球鞋详情 →
                        </span>
                      </div>
                    </button>
                    );
                  })}
                </div>
              )}
            </section>
          ) : (
            <section className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-xs text-slate-500">
                <span>
                  当前筛选显示 <strong className="text-slate-900">{filteredTech.length}</strong>{' '}
                  款高球电子装备（按最新发布排序）
                </span>
                <div className="flex items-center gap-3">
                  {unreadByMode.tech.length > 0 && (
                    <button
                      type="button"
                      onClick={() => markGearRead(...unreadByMode.tech)}
                      className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full bg-red-50 px-2.5 py-0.5 text-[11px] font-bold text-red-700 ring-1 ring-red-200 hover:bg-red-100"
                    >
                      <Badge dot />
                      {unreadByMode.tech.length} 款新品 · 标为已读
                    </button>
                  )}
                  {(techBrand !== 'ALL' || techCategory !== 'ALL' || techYear !== 'ALL' || searchQuery) && (
                    <button
                      type="button"
                      onClick={() => {
                        setTechBrand('ALL');
                        setTechCategory('ALL');
                        setTechYear('ALL');
                        setSearchQuery('');
                      }}
                      className="shrink-0 font-bold text-emerald-700 hover:underline"
                    >
                      重置筛选
                    </button>
                  )}
                </div>
              </div>

              {filteredTech.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
                  未找到匹配的高球电子设备，试试切换筛选条件或清空关键词。
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {filteredTech.slice(0, limit).map((tech) => {
                    const isNew = unreadGearIds.has(tech.id);
                    return (
                    <button
                      key={tech.id}
                      type="button"
                      onClick={() => {
                        if (isNew) markGearRead(tech.id);
                        setActiveTech(tech);
                      }}
                      className={`group flex flex-col rounded-2xl border bg-white p-3.5 text-left shadow-xs transition hover:-translate-y-0.5 hover:border-indigo-400 hover:shadow-md ${
                        isNew ? 'border-red-300/90 ring-1 ring-red-100' : 'border-slate-200/90'
                      }`}
                    >
                      <TechProductVisual tech={tech} compact />

                      <div className="mt-3 flex items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {isNew && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-red-50 px-2 py-0.5 text-[10px] font-extrabold text-red-700 ring-1 ring-red-200">
                              <Badge dot />
                              新品
                            </span>
                          )}
                          <span className="rounded-md bg-indigo-50 px-2 py-0.5 text-[11px] font-extrabold text-indigo-900">
                            {tech.brand}
                          </span>
                          <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
                            {TECH_CATEGORY_META[tech.category].icon}{' '}
                            {TECH_CATEGORY_META[tech.category].short}
                          </span>
                        </div>
                      </div>

                      <h3 className="mt-2 text-base font-extrabold text-slate-900 group-hover:text-indigo-800">
                        {tech.name}
                      </h3>
                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                        <div className="inline-flex w-fit max-w-full items-center gap-1 rounded-lg bg-rose-50 px-2 py-0.5 text-[11px] font-extrabold text-rose-700 ring-1 ring-rose-200/80">
                          <span className="shrink-0">首发参考价</span>
                          <span className="truncate">{tech.launchPriceCny}</span>
                        </div>
                        {tech.releasedAt && (
                          <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-slate-600">
                            {tech.releasedAt}
                          </span>
                        )}
                      </div>
                      <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-slate-600">
                        {tech.tagline}
                      </p>

                      <div className="mt-3 space-y-1.5 rounded-xl bg-slate-50 p-2.5 text-[11px] text-slate-700">
                        <div className="flex items-start gap-1.5">
                          <span className="shrink-0 font-bold text-slate-500">核心技术:</span>
                          <span className="line-clamp-1">{tech.coreSensorTech}</span>
                        </div>
                        <div className="flex items-start gap-1.5">
                          <span className="shrink-0 font-bold text-slate-500">供电续航:</span>
                          <span className="line-clamp-1">{tech.batteryOrPower}</span>
                        </div>
                        <div className="flex items-start gap-1.5">
                          <span className="shrink-0 font-bold text-slate-500">软件订阅:</span>
                          <span className="line-clamp-1">{tech.subscriptionInfo}</span>
                        </div>
                      </div>

                      <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2.5 text-xs">
                        <span className="truncate text-[11px] font-medium text-slate-500">
                          {tech.models.length} 个配置版本 · {tech.year}
                        </span>
                        <span className="shrink-0 font-bold text-indigo-700 group-hover:translate-x-0.5 transition">
                          完整参数 →
                        </span>
                      </div>
                    </button>
                    );
                  })}
                </div>
              )}
            </section>
          )}
          {count > limit && (
            <button
              type="button"
              className="min-h-12 w-full rounded-xl border border-emerald-950/15 bg-white text-sm font-bold text-[#0E3B2B]"
              onClick={() => setExpanded({ items: products, limit: limit + 12 })}
            >
              加载更多装备（剩余 {count - limit} 项）
            </button>
          )}
        </>
      )}
      {/* Club Detail Modal (Portaled to document.body, iOS Safari safe, top-right 关闭 button without X) */}
      {activeClub &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed left-0 top-0 z-[60] flex h-[100dvh] w-full items-center justify-center bg-slate-950/65 p-2 backdrop-blur-xs sm:p-4"
            onClick={() => setActiveClub(null)}
          >
            <div
              className="flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Modal Header */}
              <div className="flex items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-4 py-3 sm:px-5">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="rounded-md bg-emerald-800 px-2 py-0.5 text-[11px] font-bold text-white">
                      {activeClub.brand}
                    </span>
                    <span className="rounded-md bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-900">
                      {CLUB_CATEGORY_META[activeClub.category].label}
                    </span>
                    <span className="text-xs font-bold text-slate-500">
                      {'reference' in activeClub
                        ? activeClub.year ? `${activeClub.year} 年款` : '型号档案'
                        : `${activeClub.year} 年发布`}
                    </span>
                  </div>
                  <h3 className="mt-1 break-words text-base font-black text-slate-900 sm:text-lg">
                    {activeClub.name}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveClub(null)}
                  className="shrink-0 rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white transition hover:bg-slate-700"
                >
                  关闭
                </button>
              </div>

              {/* Scrollable Body */}
              <div className="flex-1 space-y-4 overflow-y-auto overscroll-contain p-4 sm:p-5">
                <ClubProductVisual club={activeClub} />
                {'reference' in activeClub && (
                  <div className="space-y-3 rounded-xl border border-emerald-900/10 bg-emerald-50/50 p-4">
                    <div className="text-xs font-semibold text-emerald-800">产品型号</div>
                    <p className="break-words font-bold text-slate-900">{activeClub.brand} {activeClub.name}</p>
                    <a className="inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-800 underline underline-offset-4"
                      target="_blank" rel="noopener noreferrer" href={activeClub.reference}>
                      {activeClub.referenceLabel}<ExternalLink size={14} />
                    </a>
                  </div>
                )}

                {/* Exact Same-Model Generation Lineage Switcher (e.g. P·790 Gen 3 -> Gen 4 -> Gen 5) */}
                {activeClubLineage.length > 1 && (
                  <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/70 p-3">
                    <div className="mb-2 text-xs font-extrabold text-emerald-900">
                      🔄 {activeClub.seriesGroup} 历代迭代对比（点按直接切换各代实拍与参数）：
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {activeClubLineage.map((gen) => {
                        const isCurrent = gen.id === activeClub.id;
                        return (
                          <button
                            key={gen.id}
                            type="button"
                            onClick={() => setActiveClub(gen)}
                            className={`rounded-lg px-2.5 py-1.5 text-xs font-bold transition ${
                              isCurrent
                                ? 'bg-[#0E3B2B] text-white shadow-xs'
                                : 'bg-white text-slate-700 ring-1 ring-emerald-200 hover:bg-emerald-100'
                            }`}
                          >
                            {gen.generationLabel || `${gen.year} 款`}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Other Models in Same Brand & Category (e.g. P·770 / P·7CB / P·7MC / Qi) */}
                {activeClubSiblings.length > 0 && (
                  <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3">
                    <div className="mb-2 text-xs font-bold text-slate-700">
                      🧩 同品牌{CLUB_CATEGORY_META[activeClub.category].short} · {activeClubSiblings.length} 款
                    </div>
                    <div className="flex max-h-48 flex-wrap gap-1.5 overflow-y-auto p-1">
                      {activeClubSiblings.map((sib) => (
                        <button
                          key={sib.id}
                          type="button"
                          onClick={() => setActiveClub(sib)}
                          className="rounded-lg bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 ring-1 ring-slate-200 transition hover:bg-emerald-50 hover:text-emerald-800 hover:ring-emerald-300"
                        >
                          {sib.year && `${sib.year} · `}{'reference' in sib ? sib.name : sib.name.replace(sib.brand, '').trim()}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {!('reference' in activeClub) && (
                  <>
                    <div>
                      <p className="text-xs font-semibold text-slate-400">{activeClub.nameEn}</p>
                      <p className="mt-1 text-sm font-bold text-emerald-900">{activeClub.tagline}</p>
                    </div>

                    {/* Launch MSRP in CNY */}
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50/80 px-3.5 py-2.5">
                      <div>
                        <div className="text-[11px] font-bold text-rose-700">
                          💰 {'reference' in activeClub
                            ? activeClub.year ? `${activeClub.year} 年款` : '型号档案'
                            : `${activeClub.year} 年发布`}时官方参考价（人民币）
                        </div>
                        <div className="mt-0.5 text-sm font-black text-rose-900">
                          {getClubLaunchPriceCny(activeClub)}
                        </div>
                      </div>
                      <span className="rounded-full bg-white px-2.5 py-1 text-[10px] font-semibold text-rose-700 ring-1 ring-rose-200">
                        首发 MSRP 换算参考
                      </span>
                    </div>

                    {/* Model Variants */}
                    <div>
                      <div className="mb-1.5 text-xs font-bold text-slate-500">系列包含型号矩阵</div>
                      <div className="flex flex-wrap gap-1.5">
                        {activeClub.models.map((m) => (
                          <span
                            key={m}
                            className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-800"
                          >
                            {m}
                          </span>
                        ))}
                      </div>
                    </div>

                    {/* Spec Grid */}
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3">
                        <div className="text-[11px] font-bold text-slate-500">⚖️ 杆头重量与规格</div>
                        <div className="mt-1 text-xs font-semibold leading-relaxed text-slate-900">
                          {activeClub.headWeight}
                        </div>
                      </div>
                      <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3">
                        <div className="text-[11px] font-bold text-slate-500">📐 倾角与调节范围</div>
                        <div className="mt-1 text-xs font-semibold leading-relaxed text-slate-900">
                          {activeClub.loftOptions}
                        </div>
                      </div>
                      <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3 sm:col-span-2">
                        <div className="text-[11px] font-bold text-slate-500">
                          🧬 顶盖、杆面与机身材质
                        </div>
                        <div className="mt-1 text-xs font-semibold leading-relaxed text-slate-900">
                          {activeClub.crownMaterial}
                        </div>
                      </div>
                      <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3 sm:col-span-2">
                        <div className="text-[11px] font-bold text-slate-500">
                          🎯 配重与重心调节系统
                        </div>
                        <div className="mt-1 text-xs font-semibold leading-relaxed text-slate-900">
                          {activeClub.weighting}
                        </div>
                      </div>
                      <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3 sm:col-span-2">
                        <div className="text-[11px] font-bold text-amber-900">
                          ⚡ 原厂 Stock 标配杆身与特点
                        </div>
                        <div className="mt-1 text-xs font-semibold leading-relaxed text-amber-950">
                          {activeClub.stockShafts}
                        </div>
                      </div>
                      <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3">
                        <div className="text-[11px] font-bold text-slate-500">🚀 弹道与倒旋特征</div>
                        <div className="mt-1 text-xs font-semibold text-slate-900">
                          {activeClub.launchSpin}
                        </div>
                      </div>
                      <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3">
                        <div className="text-[11px] font-bold text-slate-500">🛡️ 容错评级</div>
                        <div className="mt-1.5 flex items-center gap-2">
                          <ForgivenessStars score={activeClub.forgiveness} />
                          <span className="text-xs font-bold text-slate-700">
                            {activeClub.forgiveness} / 5 星
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Core Tech Highlights */}
                    <div className="rounded-2xl border border-slate-200 bg-white p-3.5">
                      <div className="mb-2 text-xs font-extrabold text-slate-900">
                        🔬 核心技术深度拆解
                      </div>
                      <ul className="space-y-2">
                        {activeClub.techHighlights.map((point, idx) => (
                          <li
                            key={idx}
                            className="flex items-start gap-2 text-xs leading-relaxed text-slate-700"
                          >
                            <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-[10px] font-black text-emerald-800">
                              {idx + 1}
                            </span>
                            <span>{point}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    {/* Target Player */}
                    <div className="rounded-xl bg-[#0E3B2B] p-3.5 text-white">
                      <div className="text-[11px] font-bold text-amber-300">👤 适配球友画像建议</div>
                      <p className="mt-1 text-xs leading-relaxed text-emerald-50">
                        {activeClub.targetPlayer}
                      </p>
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* Shaft Detail Modal (Portaled to document.body, iOS Safari safe, top-right 关闭 button without X) */}
      {activeShaft &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed left-0 top-0 z-[60] flex h-[100dvh] w-full items-center justify-center bg-slate-950/65 p-2 backdrop-blur-xs sm:p-4"
            onClick={() => setActiveShaft(null)}
          >
            <div
              className="flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Header */}
              <div className="flex items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-4 py-3 sm:px-5">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="rounded-md bg-sky-900 px-2 py-0.5 text-[11px] font-bold text-white">
                      {activeShaft.brand}
                    </span>
                    <span className="rounded-md bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-900">
                      {SHAFT_USE_META[activeShaft.clubUse].label}
                    </span>
                    <span className="text-xs font-bold text-slate-500">
                      {activeShaft.year}
                    </span>
                  </div>
                  <h3 className="mt-1 truncate text-base font-black text-slate-900 sm:text-lg">
                    {activeShaft.name}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveShaft(null)}
                  className="shrink-0 rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white transition hover:bg-slate-700"
                >
                  关闭
                </button>
              </div>

              {/* Body */}
              <div className="flex-1 space-y-4 overflow-y-auto overscroll-contain p-4 sm:p-5">
                <ShaftProductVisual shaft={activeShaft} />

                {/* Same-brand sibling shaft switcher */}
                {activeShaftSiblings.length > 1 && (
                  <div className="rounded-xl border border-sky-200/80 bg-sky-50/70 p-3">
                    <div className="mb-2 text-xs font-extrabold text-sky-950">
                      ⚡ {activeShaft.brand} 同门全系快切对比：
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {activeShaftSiblings.map((sib) => {
                        const isCurrent = sib.id === activeShaft.id;
                        return (
                          <button
                            key={sib.id}
                            type="button"
                            onClick={() => setActiveShaft(sib)}
                            className={`rounded-lg px-2.5 py-1 text-xs font-bold transition ${
                              isCurrent
                                ? 'bg-sky-900 text-white shadow-xs'
                                : 'bg-white text-slate-700 ring-1 ring-sky-200 hover:bg-sky-100'
                            }`}
                          >
                            {sib.year} · {sib.visualTheme.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div>
                  <div className="text-xs font-bold text-slate-400">{activeShaft.series}</div>
                  <p className="mt-1 text-sm font-bold text-slate-900">{activeShaft.tagline}</p>
                </div>

                {/* Launch MSRP in CNY */}
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50/80 px-3.5 py-2.5">
                  <div>
                    <div className="text-[11px] font-bold text-rose-700">
                      💰 {activeShaft.year} 年发布时官方参考价（人民币）
                    </div>
                    <div className="mt-0.5 text-sm font-black text-rose-900">
                      {getShaftLaunchPriceCny(activeShaft)}
                    </div>
                  </div>
                  <span className="rounded-full bg-white px-2.5 py-1 text-[10px] font-semibold text-rose-700 ring-1 ring-rose-200">
                    首发 MSRP 换算参考
                  </span>
                </div>

                {/* EI Profile Card */}
                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                  <div className="mb-2.5 flex items-center justify-between">
                    <span className="text-xs font-extrabold text-slate-900">
                      📊 EI 刚度剖面（握把端 / 中段 / 杆头端）
                    </span>
                    <span className="rounded-md bg-white px-2 py-0.5 text-[11px] font-bold text-emerald-800 ring-1 ring-slate-200">
                      {activeShaft.launchSpin}
                    </span>
                  </div>
                  <EiProfileBars ei={activeShaft.eiProfile} />
                  <p className="mt-2.5 text-xs leading-relaxed text-slate-600">
                    <strong>弯曲曲线特征：</strong>
                    {activeShaft.bendProfile}
                  </p>
                </div>

                {/* Spec Grid */}
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3">
                    <div className="text-[11px] font-bold text-slate-500">⚖️ 重量与硬度矩阵</div>
                    <div className="mt-1 text-xs font-semibold leading-relaxed text-slate-900">
                      {activeShaft.weightFlex}
                    </div>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3">
                    <div className="text-[11px] font-bold text-slate-500">🌀 扭矩 (Torque)</div>
                    <div className="mt-1 text-xs font-semibold leading-relaxed text-slate-900">
                      {activeShaft.torque}
                    </div>
                  </div>
                  <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3 sm:col-span-2">
                    <div className="text-[11px] font-bold text-amber-900">🏆 职业巡回赛代表球星</div>
                    <div className="mt-1 text-xs font-semibold leading-relaxed text-amber-950">
                      {activeShaft.proUsers}
                    </div>
                  </div>
                </div>

                {/* Core Tech */}
                <div className="rounded-2xl border border-slate-200 bg-white p-3.5">
                  <div className="mb-2 text-xs font-extrabold text-slate-900">
                    🔬 核心材料与碳布技术
                  </div>
                  <ul className="space-y-2">
                    {activeShaft.techHighlights.map((point, idx) => (
                      <li
                        key={idx}
                        className="flex items-start gap-2 text-xs leading-relaxed text-slate-700"
                      >
                        <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-sky-100 text-[10px] font-black text-sky-900">
                          {idx + 1}
                        </span>
                        <span>{point}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                {/* Target Player */}
                <div className="rounded-xl bg-[#0E3B2B] p-3.5 text-white">
                  <div className="text-[11px] font-bold text-amber-300">🎯 选配与下场建议</div>
                  <p className="mt-1 text-xs leading-relaxed text-emerald-50">
                    {activeShaft.targetPlayer}
                  </p>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* Shoe Detail Modal (Portaled to document.body, iOS Safari safe, top-right 关闭 button without X) */}
      {activeShoe &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed left-0 top-0 z-[60] flex h-[100dvh] w-full items-center justify-center bg-slate-950/65 p-2 backdrop-blur-xs sm:p-4"
            onClick={() => setActiveShoe(null)}
          >
            <div
              className="flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Header */}
              <div className="flex items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-4 py-3 sm:px-5">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="rounded-md bg-emerald-800 px-2 py-0.5 text-[11px] font-bold text-white">
                      {activeShoe.brand}
                    </span>
                    <span className="rounded-md bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-900">
                      {SHOE_SOLE_META[activeShoe.soleType].label}
                    </span>
                    <span className="text-xs font-bold text-slate-500">
                      {activeShoe.year} 主推款
                    </span>
                  </div>
                  <h3 className="mt-1 truncate text-base font-black text-slate-900 sm:text-lg">
                    {activeShoe.name}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveShoe(null)}
                  className="shrink-0 rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white transition hover:bg-slate-700"
                >
                  关闭
                </button>
              </div>

              {/* Body */}
              <div className="flex-1 space-y-4 overflow-y-auto overscroll-contain p-4 sm:p-5">
                <ShoeProductVisual shoe={activeShoe} />

                {activeShoeSiblings.length > 0 && (
                  <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3">
                    <div className="mb-2 text-xs font-bold text-slate-700">
                      👟 {activeShoe.brand} 同品牌其他球鞋快切：
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {activeShoeSiblings.map((sib) => (
                        <button
                          key={sib.id}
                          type="button"
                          onClick={() => setActiveShoe(sib)}
                          className="rounded-lg bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 ring-1 ring-slate-200 transition hover:bg-emerald-50 hover:text-emerald-800 hover:ring-emerald-300"
                        >
                          {sib.year} · {sib.name.replace(sib.brand.split(' ')[0], '').trim()}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div>
                  <p className="text-xs font-semibold text-slate-400">{activeShoe.nameEn}</p>
                  <p className="mt-1 text-sm font-bold text-emerald-900">{activeShoe.tagline}</p>
                </div>

                {/* Launch MSRP in CNY */}
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50/80 px-3.5 py-2.5">
                  <div>
                    <div className="text-[11px] font-bold text-rose-700">
                      💰 {activeShoe.year} 年发布时官方参考价（人民币）
                    </div>
                    <div className="mt-0.5 text-sm font-black text-rose-900">
                      {getShoeLaunchPriceCny(activeShoe)}
                    </div>
                  </div>
                  <span className="rounded-full bg-white px-2.5 py-1 text-[10px] font-semibold text-rose-700 ring-1 ring-rose-200">
                    首发 MSRP 换算参考
                  </span>
                </div>

                {/* Models */}
                <div>
                  <div className="mb-1.5 text-xs font-bold text-slate-500">同系可选版本</div>
                  <div className="flex flex-wrap gap-1.5">
                    {activeShoe.models.map((m) => (
                      <span
                        key={m}
                        className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-800"
                      >
                        {m}
                      </span>
                    ))}
                  </div>
                </div>

                {/* Spec Grid */}
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <div className="rounded-xl border border-sky-200 bg-sky-50/70 p-3 sm:col-span-2">
                    <div className="text-[11px] font-bold text-sky-900">💧 防水膜与质保标准</div>
                    <div className="mt-1 text-xs font-semibold leading-relaxed text-sky-950">
                      {activeShoe.waterproof}
                    </div>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3">
                    <div className="text-[11px] font-bold text-slate-500">🪢 系带 / BOA 系统</div>
                    <div className="mt-1 text-xs font-semibold leading-relaxed text-slate-900">
                      {activeShoe.lacing}
                    </div>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3">
                    <div className="text-[11px] font-bold text-slate-500">👣 鞋楦宽窄与尺码建议</div>
                    <div className="mt-1 text-xs font-semibold leading-relaxed text-slate-900">
                      {activeShoe.fitWidth}
                    </div>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3 sm:col-span-2">
                    <div className="text-[11px] font-bold text-slate-500">⚡ 中底缓震与抗扭碳板</div>
                    <div className="mt-1 text-xs font-semibold leading-relaxed text-slate-900">
                      {activeShoe.midsoleTech}
                    </div>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3 sm:col-span-2">
                    <div className="text-[11px] font-bold text-slate-500">🧲 鞋底抓地系统</div>
                    <div className="mt-1 text-xs font-semibold leading-relaxed text-slate-900">
                      {activeShoe.outsoleTraction}
                    </div>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3">
                    <div className="text-[11px] font-bold text-slate-500">☁️ 走场舒适评级</div>
                    <div className="mt-1.5 flex items-center gap-2">
                      <ForgivenessStars score={activeShoe.comfortRating} />
                      <span className="text-xs font-bold text-slate-700">
                        {activeShoe.comfortRating} / 5 星
                      </span>
                    </div>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3">
                    <div className="text-[11px] font-bold text-slate-500">⛰️ 湿草抓地评级</div>
                    <div className="mt-1.5 flex items-center gap-2">
                      <ForgivenessStars score={activeShoe.tractionRating} />
                      <span className="text-xs font-bold text-slate-700">
                        {activeShoe.tractionRating} / 5 星
                      </span>
                    </div>
                  </div>
                  <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3 sm:col-span-2">
                    <div className="text-[11px] font-bold text-amber-900">🏆 职业巡回赛同款球星</div>
                    <div className="mt-1 text-xs font-semibold leading-relaxed text-amber-950">
                      {activeShoe.proUsers}
                    </div>
                  </div>
                </div>

                {/* Core Tech */}
                <div className="rounded-2xl border border-slate-200 bg-white p-3.5">
                  <div className="mb-2 text-xs font-extrabold text-slate-900">
                    🔬 核心鞋面与鞋底工艺拆解
                  </div>
                  <ul className="space-y-2">
                    {activeShoe.techHighlights.map((point, idx) => (
                      <li
                        key={idx}
                        className="flex items-start gap-2 text-xs leading-relaxed text-slate-700"
                      >
                        <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-[10px] font-black text-emerald-800">
                          {idx + 1}
                        </span>
                        <span>{point}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                {/* Target Player */}
                <div className="rounded-xl bg-[#0E3B2B] p-3.5 text-white">
                  <div className="text-[11px] font-bold text-amber-300">🎯 选购与下场实穿建议</div>
                  <p className="mt-1 text-xs leading-relaxed text-emerald-50">
                    {activeShoe.targetPlayer}
                  </p>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* Tech Detail Modal (Portaled to document.body, iOS Safari safe, top-right 关闭 button without X) */}
      {activeTech &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed left-0 top-0 z-[60] flex h-[100dvh] w-full items-center justify-center bg-slate-950/65 p-2 backdrop-blur-xs sm:p-4"
            onClick={() => setActiveTech(null)}
          >
            <div
              className="flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Header */}
              <div className="flex items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-4 py-3 sm:px-5">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="rounded-md bg-indigo-900 px-2 py-0.5 text-[11px] font-bold text-white">
                      {activeTech.brand}
                    </span>
                    <span className="rounded-md bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-900">
                      {TECH_CATEGORY_META[activeTech.category].icon}{' '}
                      {TECH_CATEGORY_META[activeTech.category].label}
                    </span>
                    <span className="text-xs font-bold text-slate-500">
                      {activeTech.year} 年发布
                    </span>
                  </div>
                  <h3 className="mt-1 truncate text-base font-black text-slate-900 sm:text-lg">
                    {activeTech.name}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTech(null)}
                  className="shrink-0 rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white transition hover:bg-slate-700"
                >
                  关闭
                </button>
              </div>

              {/* Body */}
              <div className="flex-1 space-y-4 overflow-y-auto overscroll-contain p-4 sm:p-5">
                <TechProductVisual tech={activeTech} />

                {activeTechSiblings.length > 0 && (
                  <div className="rounded-xl border border-indigo-200/80 bg-indigo-50/60 p-3">
                    <div className="mb-2 text-xs font-bold text-indigo-950">
                      📡 同品类 / 同品牌高球电子快切对比：
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {activeTechSiblings.map((sib) => (
                        <button
                          key={sib.id}
                          type="button"
                          onClick={() => setActiveTech(sib)}
                          className="rounded-lg bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 ring-1 ring-indigo-200 transition hover:bg-indigo-100 hover:text-indigo-900"
                        >
                          {sib.year} · {sib.name.split('（')[0]}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div>
                  <p className="text-xs font-semibold text-slate-400">{activeTech.nameEn}</p>
                  <p className="mt-1 text-sm font-bold text-indigo-950">{activeTech.tagline}</p>
                </div>

                {/* Launch MSRP in CNY */}
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50/80 px-3.5 py-2.5">
                  <div>
                    <div className="text-[11px] font-bold text-rose-700">
                      💰 {activeTech.year} 年发布时官方参考价（人民币）
                    </div>
                    <div className="mt-0.5 text-sm font-black text-rose-900">
                      {activeTech.launchPriceCny}
                    </div>
                  </div>
                  <span className="rounded-full bg-white px-2.5 py-1 text-[10px] font-semibold text-rose-700 ring-1 ring-rose-200">
                    首发 MSRP 换算参考
                  </span>
                </div>

                {/* Models */}
                <div>
                  <div className="mb-1.5 text-xs font-bold text-slate-500">可选配置与版本</div>
                  <div className="flex flex-wrap gap-1.5">
                    {activeTech.models.map((m) => (
                      <span
                        key={m}
                        className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-800"
                      >
                        {m}
                      </span>
                    ))}
                  </div>
                </div>

                {/* Spec Grid */}
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <div className="rounded-xl border border-indigo-200 bg-indigo-50/60 p-3 sm:col-span-2">
                    <div className="text-[11px] font-bold text-indigo-900">🛰️ 核心传感 / 测距 / 驱动原理</div>
                    <div className="mt-1 text-xs font-semibold leading-relaxed text-indigo-950">
                      {activeTech.coreSensorTech}
                    </div>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3 sm:col-span-2">
                    <div className="text-[11px] font-bold text-slate-500">📊 核心监测指标与功能</div>
                    <div className="mt-1 text-xs font-semibold leading-relaxed text-slate-900">
                      {activeTech.keyMetrics}
                    </div>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3">
                    <div className="text-[11px] font-bold text-slate-500">🔗 连接生态与软件兼容</div>
                    <div className="mt-1 text-xs font-semibold leading-relaxed text-slate-900">
                      {activeTech.connectivity}
                    </div>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3">
                    <div className="text-[11px] font-bold text-slate-500">🔋 供电方式与续航</div>
                    <div className="mt-1 text-xs font-semibold leading-relaxed text-slate-900">
                      {activeTech.batteryOrPower}
                    </div>
                  </div>
                  <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3 sm:col-span-2">
                    <div className="text-[11px] font-bold text-amber-900">🧾 软件订阅与年费说明</div>
                    <div className="mt-1 text-xs font-semibold leading-relaxed text-amber-950">
                      {activeTech.subscriptionInfo}
                    </div>
                  </div>
                </div>

                {/* Core Tech Highlights */}
                <div className="rounded-2xl border border-slate-200 bg-white p-3.5">
                  <div className="mb-2 text-xs font-extrabold text-slate-900">
                    🔬 核心黑科技与亮点拆解
                  </div>
                  <ul className="space-y-2">
                    {activeTech.techHighlights.map((point, idx) => (
                      <li
                        key={idx}
                        className="flex items-start gap-2 text-xs leading-relaxed text-slate-700"
                      >
                        <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-[10px] font-black text-indigo-800">
                          {idx + 1}
                        </span>
                        <span>{point}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                {/* Target Player */}
                <div className="rounded-xl bg-[#0E3B2B] p-3.5 text-white">
                  <div className="text-[11px] font-bold text-amber-300">🎯 选购建议与适用人群</div>
                  <p className="mt-1 text-xs leading-relaxed text-emerald-50">
                    {activeTech.targetPlayer}
                  </p>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
