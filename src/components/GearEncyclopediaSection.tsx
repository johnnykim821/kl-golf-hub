import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Clock,
  ExternalLink,
  Filter,
  Footprints,
  Layers,
  Search,
  Sparkles,
  Star,
  Wrench,
  Zap,
} from 'lucide-react';
import {
  CLUB_BRAND_LIST,
  CLUB_CATEGORY_META,
  CLUB_PRODUCTS_2020_2026,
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
import gearReleasesJson from '../data/gearReleasesDynamic.json';
import {
  ClubProductVisual,
  EiProfileBars,
  ShaftProductVisual,
  ShoeProductVisual,
} from './GearProductVisual';

interface DynamicGearRelease {
  id: string;
  brand: string;
  category: string;
  categoryLabel: string;
  titleZh: string;
  titleEn: string;
  summaryZh: string;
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

const GEAR_RELEASES = gearReleasesJson as DynamicGearReleasesPayload;
const YEAR_OPTIONS = [2026, 2025, 2024, 2023, 2022, 2021, 2020];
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

export function GearEncyclopediaSection() {
  const [sectionMode, setSectionMode] = useState<'clubs' | 'shafts' | 'shoes'>('clubs');
  const [clubBrand, setClubBrand] = useState<ClubBrandId | 'ALL'>('ALL');
  const [clubCategory, setClubCategory] = useState<ClubCategoryId | 'ALL'>('ALL');
  const [clubYear, setClubYear] = useState<number | 'ALL'>('ALL');

  const [shaftBrand, setShaftBrand] = useState<ShaftBrandId | 'ALL'>('ALL');
  const [shaftUse, setShaftUse] = useState<ShaftUseId | 'ALL'>('ALL');
  const [shaftYear, setShaftYear] = useState<number | 'ALL'>('ALL');

  const [shoeBrand, setShoeBrand] = useState<ShoeBrandId | 'ALL'>('ALL');
  const [shoeSole, setShoeSole] = useState<ShoeSoleTypeId | 'ALL'>('ALL');
  const [shoeYear, setShoeYear] = useState<number | 'ALL'>('ALL');

  const [searchQuery, setSearchQuery] = useState('');
  const [showAllReleases, setShowAllReleases] = useState(false);

  const [activeClub, setActiveClub] = useState<ClubProductEntry | null>(null);
  const [activeShaft, setActiveShaft] = useState<ShaftProductEntry | null>(null);
  const [activeShoe, setActiveShoe] = useState<ShoeProductEntry | null>(null);
  const [failedReleaseImgs, setFailedReleaseImgs] = useState<Record<string, boolean>>({});

  // Desktop-only scroll lock when detail modal is open (never touch body.style.overflow for iOS Safari safety)
  useEffect(() => {
    const hasModal = Boolean(activeClub || activeShaft || activeShoe);
    if (!hasModal) return;
    const isTouch =
      typeof window !== 'undefined' &&
      ('ontouchstart' in window || navigator.maxTouchPoints > 0);
    const prev = document.documentElement.style.overflow;
    if (!isTouch) {
      document.documentElement.style.overflow = 'hidden';
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setActiveClub(null);
        setActiveShaft(null);
        setActiveShoe(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      if (!isTouch) {
        document.documentElement.style.overflow = prev;
      }
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [activeClub, activeShaft, activeShoe]);

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const filteredClubs = useMemo(() => {
    return CLUB_PRODUCTS_2020_2026.filter((item) => {
      if (clubBrand !== 'ALL' && item.brand !== clubBrand) return false;
      if (clubCategory !== 'ALL' && item.category !== clubCategory) return false;
      if (clubYear !== 'ALL' && item.year !== clubYear) return false;
      if (!normalizedQuery) return true;
      const haystack = [
        item.brand,
        item.name,
        item.nameEn,
        item.tagline,
        item.models.join(' '),
        item.crownMaterial,
        item.weighting,
        item.stockShafts,
        item.techHighlights.join(' '),
        String(item.year),
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(normalizedQuery);
    }).sort((a, b) => b.year - a.year || a.brand.localeCompare(b.brand));
  }, [clubBrand, clubCategory, clubYear, normalizedQuery]);

  const filteredShafts = useMemo(() => {
    return SHAFT_PRODUCTS_2020_2026.filter((item) => {
      if (shaftBrand !== 'ALL' && item.brand !== shaftBrand) return false;
      if (shaftUse !== 'ALL' && item.clubUse !== shaftUse) return false;
      if (shaftYear !== 'ALL' && item.year !== shaftYear) return false;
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
    }).sort((a, b) => b.year - a.year || a.brand.localeCompare(b.brand));
  }, [shaftBrand, shaftUse, shaftYear, normalizedQuery]);

  // Exact same-model generation lineage (e.g. P·790 2021 Gen 3 -> 2023 Gen 4 -> 2025 Gen 5)
  const activeClubLineage = useMemo(() => {
    if (!activeClub?.seriesGroup) return [];
    return CLUB_PRODUCTS_2020_2026.filter(
      (c) => c.seriesGroup === activeClub.seriesGroup
    ).sort((a, b) => a.year - b.year);
  }, [activeClub]);

  // Other models in the same brand & category (e.g. P·770 / P·7CB / P·7MC / Qi alongside P·790)
  const activeClubSiblings = useMemo(() => {
    if (!activeClub) return [];
    const lineageIds = new Set(activeClubLineage.map((c) => c.id));
    return CLUB_PRODUCTS_2020_2026.filter(
      (c) =>
        c.brand === activeClub.brand &&
        c.category === activeClub.category &&
        !lineageIds.has(c.id)
    ).sort((a, b) => b.year - a.year);
  }, [activeClub, activeClubLineage]);

  const filteredShoes = useMemo(() => {
    return SHOE_PRODUCTS_2020_2026.filter((item) => {
      if (shoeBrand !== 'ALL' && item.brand !== shoeBrand) return false;
      if (shoeSole !== 'ALL' && item.soleType !== shoeSole) return false;
      if (shoeYear !== 'ALL' && item.year !== shoeYear) return false;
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
    }).sort((a, b) => b.year - a.year || a.brand.localeCompare(b.brand));
  }, [shoeBrand, shoeSole, shoeYear, normalizedQuery]);

  const activeShaftSiblings = useMemo(() => {
    if (!activeShaft) return [];
    return SHAFT_PRODUCTS_2020_2026.filter((s) => s.brand === activeShaft.brand).sort(
      (a, b) => b.year - a.year
    );
  }, [activeShaft]);

  const activeShoeSiblings = useMemo(() => {
    if (!activeShoe) return [];
    return SHOE_PRODUCTS_2020_2026.filter(
      (s) => s.brand === activeShoe.brand && s.id !== activeShoe.id
    ).sort((a, b) => b.year - a.year);
  }, [activeShoe]);

  const visibleReleases = showAllReleases
    ? GEAR_RELEASES.items
    : GEAR_RELEASES.items.slice(0, 6);

  const jumpToElement = (elementId: string) => {
    window.requestAnimationFrame(() => {
      const el = document.getElementById(elementId);
      if (!el) return;
      const top = el.getBoundingClientRect().top + window.scrollY - 84;
      window.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
    });
  };

  const handleQuickJump = (
    target:
      | 'releases'
      | 'clubs-all'
      | 'shafts'
      | 'shoes'
      | ClubCategoryId
  ) => {
    if (target === 'releases') {
      jumpToElement('gear-releases-section');
      return;
    }
    if (target === 'clubs-all') {
      setSectionMode('clubs');
      setClubCategory('ALL');
      jumpToElement('gear-catalog-section');
      return;
    }
    if (target === 'shafts') {
      setSectionMode('shafts');
      jumpToElement('gear-catalog-section');
      return;
    }
    if (target === 'shoes') {
      setSectionMode('shoes');
      jumpToElement('gear-catalog-section');
      return;
    }
    setSectionMode('clubs');
    setClubCategory(target);
    jumpToElement('gear-catalog-section');
  };

  return (
    <div className="min-w-0 space-y-5">
      {/* Top Quick-Jump Bar to All Gear Encyclopedia Sections */}
      <nav
        aria-label="球具百科板块快速直达"
        className="rounded-2xl border border-[#14533C]/15 bg-white/95 p-3 shadow-xs backdrop-blur-xs"
      >
        <div className="mb-2 flex items-center justify-between gap-2">
          <span className="text-xs font-extrabold text-[#0E3B2B]">
            🧭 快速直达各板块
          </span>
          <span className="text-[11px] text-slate-400">
            点按一键切换并跳转
          </span>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {GEAR_RELEASES.items.length > 0 && (
            <button
              type="button"
              onClick={() => handleQuickJump('releases')}
              className="rounded-full bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-900 ring-1 ring-amber-200 transition hover:bg-amber-100"
            >
              ✨ 最新新品速递
            </button>
          )}
          <button
            type="button"
            onClick={() => handleQuickJump('clubs-all')}
            className="rounded-full bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-900 ring-1 ring-emerald-200 transition hover:bg-emerald-100"
          >
            🪵 球杆全系 ({CLUB_PRODUCTS_2020_2026.length})
          </button>
          <button
            type="button"
            onClick={() => handleQuickJump('driver')}
            className="rounded-full bg-slate-100 px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-emerald-50 hover:text-emerald-900"
          >
            一号木
          </button>
          <button
            type="button"
            onClick={() => handleQuickJump('fairway')}
            className="rounded-full bg-slate-100 px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-emerald-50 hover:text-emerald-900"
          >
            球道木
          </button>
          <button
            type="button"
            onClick={() => handleQuickJump('hybrid')}
            className="rounded-full bg-slate-100 px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-emerald-50 hover:text-emerald-900"
          >
            小鸡腿
          </button>
          <button
            type="button"
            onClick={() => handleQuickJump('iron')}
            className="rounded-full bg-slate-100 px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-emerald-50 hover:text-emerald-900"
          >
            铁杆
          </button>
          <button
            type="button"
            onClick={() => handleQuickJump('wedge')}
            className="rounded-full bg-slate-100 px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-emerald-50 hover:text-emerald-900"
          >
            挖起杆
          </button>
          <button
            type="button"
            onClick={() => handleQuickJump('putter')}
            className="rounded-full bg-slate-100 px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-emerald-50 hover:text-emerald-900"
          >
            推杆
          </button>
          <button
            type="button"
            onClick={() => handleQuickJump('shafts')}
            className="rounded-full bg-sky-50 px-3 py-1.5 text-xs font-bold text-sky-900 ring-1 ring-sky-200 transition hover:bg-sky-100"
          >
            ⚡ 杆身全系 ({SHAFT_PRODUCTS_2020_2026.length})
          </button>
          <button
            type="button"
            onClick={() => handleQuickJump('shoes')}
            className="rounded-full bg-indigo-50 px-3 py-1.5 text-xs font-bold text-indigo-900 ring-1 ring-indigo-200 transition hover:bg-indigo-100"
          >
            👟 高球鞋 ({SHOE_PRODUCTS_2020_2026.length})
          </button>
        </div>
      </nav>

      {/* Hero Banner */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#0B2D20] via-[#12422F] to-[#1A365D] p-5 text-white shadow-lg sm:p-7">
        <div className="pointer-events-none absolute -right-12 -top-12 h-56 w-56 rounded-full bg-amber-300/10 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-16 left-12 h-48 w-48 rounded-full bg-emerald-400/10 blur-3xl" />
        <div className="relative flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div className="space-y-2">
            <div className="inline-flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-300/20 px-3 py-1 text-xs font-bold text-amber-200 ring-1 ring-amber-300/35">
                <Wrench className="h-3.5 w-3.5" />
                2020–2026 球具与杆身百科全书
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-medium text-emerald-100">
                <Clock className="h-3 w-3" />
                新品速递更新：{GEAR_RELEASES.updatedAt}
              </span>
            </div>
            <h2 className="text-2xl font-black tracking-tight sm:text-3xl">
              高尔夫球杆 · 杆身 · 球鞋全系档案库
            </h2>
            <p className="max-w-2xl text-xs leading-relaxed text-emerald-100/90 sm:text-sm">
              完整收录 2020 年至今各大主流品牌的独立型号与历代迭代——涵盖一号木、球道木、小鸡腿、铁杆、挖起杆、推杆、顶级杆身（Ventus / Tour AD / Diamana / Modus³ 等）与旗舰高尔夫球鞋（FJ / ECCO / adidas / Nike / G/FORE / PAYNTR 等），配备官方实拍产品图与每日全球新品自动追踪。
            </p>
          </div>

          <div className="grid shrink-0 grid-cols-3 gap-2 sm:gap-3">
            <div className="rounded-2xl bg-white/10 px-3 py-2.5 text-center backdrop-blur-sm">
              <div className="text-lg font-black text-amber-300 sm:text-xl">
                {CLUB_PRODUCTS_2020_2026.length}
              </div>
              <div className="text-[11px] text-emerald-100/85">独立球杆型号</div>
            </div>
            <div className="rounded-2xl bg-white/10 px-3 py-2.5 text-center backdrop-blur-sm">
              <div className="text-lg font-black text-sky-300 sm:text-xl">
                {SHAFT_PRODUCTS_2020_2026.length}
              </div>
              <div className="text-[11px] text-emerald-100/85">杆身王牌系列</div>
            </div>
            <div className="rounded-2xl bg-white/10 px-3 py-2.5 text-center backdrop-blur-sm">
              <div className="text-lg font-black text-emerald-300 sm:text-xl">
                {SHOE_PRODUCTS_2020_2026.length}
              </div>
              <div className="text-[11px] text-emerald-100/85">高球战靴档案</div>
            </div>
          </div>
        </div>
      </section>

      {/* Auto-tracked Latest Gear Releases Section */}
      {GEAR_RELEASES.items.length > 0 && (
        <section
          id="gear-releases-section"
          className="scroll-mt-20 rounded-2xl border border-amber-200/80 bg-gradient-to-b from-amber-50/60 to-white p-4 shadow-sm sm:p-5"
        >
          <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-500 text-white shadow-sm">
                <Sparkles className="h-4 w-4" />
              </span>
              <div>
                <h3 className="text-base font-extrabold text-slate-900 sm:text-lg">
                  最新球具 & 杆身发布速递
                </h3>
                <p className="text-[11px] text-slate-500 sm:text-xs">
                  每日 06:00 / 06:30 自动追踪全球主流球具媒体新品发布，官图本地化托管（国内直连可见）
                </p>
              </div>
            </div>
            {GEAR_RELEASES.items.length > 6 && (
              <button
                type="button"
                onClick={() => setShowAllReleases((v) => !v)}
                className="rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-bold text-amber-800 transition hover:bg-amber-50"
              >
                {showAllReleases
                  ? '收起部分速递'
                  : `展开全部 ${GEAR_RELEASES.items.length} 条新品`}
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {visibleReleases.map((item) => {
              const imgSrc = !failedReleaseImgs[item.id]
                ? resolveLocalAsset(item.image)
                : null;
              return (
                <article
                  key={item.id}
                  className="group flex flex-col overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-xs transition hover:-translate-y-0.5 hover:border-emerald-300 hover:shadow-md"
                >
                  <div className="relative h-36 w-full overflow-hidden bg-gradient-to-br from-slate-800 to-emerald-950">
                    {imgSrc ? (
                      <img
                        src={imgSrc}
                        alt={item.titleZh}
                        loading="lazy"
                        onError={() =>
                          setFailedReleaseImgs((prev) => ({ ...prev, [item.id]: true }))
                        }
                        className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                      />
                    ) : (
                      <div className="flex h-full w-full flex-col items-center justify-center p-4 text-center">
                        <span className="text-xs font-black tracking-widest text-amber-300">
                          {item.brand.toUpperCase()}
                        </span>
                        <span className="mt-1 text-[11px] font-semibold text-white/80">
                          {item.categoryLabel} 新品速递
                        </span>
                      </div>
                    )}
                    <div className="pointer-events-none absolute inset-x-0 bottom-0 h-12 bg-gradient-to-t from-black/65 to-transparent" />
                    <div className="absolute left-2.5 top-2.5 flex items-center gap-1.5">
                      <span className="rounded-md bg-emerald-700/90 px-2 py-0.5 text-[10px] font-bold text-white backdrop-blur-xs">
                        {item.brand}
                      </span>
                      <span className="rounded-md bg-black/60 px-2 py-0.5 text-[10px] font-semibold text-amber-200 backdrop-blur-xs">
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
                      <a
                        href={item.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-bold text-emerald-700 hover:text-emerald-900"
                      >
                        查看原文
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}

      {/* Primary Switcher: Clubs vs Shafts vs Shoes + Search */}
      <section
        id="gear-catalog-section"
        className="scroll-mt-20 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5"
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="inline-flex flex-wrap rounded-xl bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setSectionMode('clubs')}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-extrabold transition sm:px-4 sm:text-sm ${
                sectionMode === 'clubs'
                  ? 'bg-[#0E3B2B] text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Layers className="h-4 w-4" />
              球杆全系
              <span className="rounded-full bg-white/20 px-1.5 py-0.5 text-[10px]">
                {CLUB_PRODUCTS_2020_2026.length}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setSectionMode('shafts')}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-extrabold transition sm:px-4 sm:text-sm ${
                sectionMode === 'shafts'
                  ? 'bg-[#0E3B2B] text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Zap className="h-4 w-4" />
              杆身全系
              <span className="rounded-full bg-white/20 px-1.5 py-0.5 text-[10px]">
                {SHAFT_PRODUCTS_2020_2026.length}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setSectionMode('shoes')}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-extrabold transition sm:px-4 sm:text-sm ${
                sectionMode === 'shoes'
                  ? 'bg-[#0E3B2B] text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Footprints className="h-4 w-4" />
              高球鞋
              <span className="rounded-full bg-white/20 px-1.5 py-0.5 text-[10px]">
                {SHOE_PRODUCTS_2020_2026.length}
              </span>
            </button>
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                sectionMode === 'clubs'
                  ? '搜型号/技术：P790、Qi35、GT3、碳纤维...'
                  : sectionMode === 'shafts'
                  ? '搜杆身/球星：Ventus、Tour AD VF、Modus...'
                  : '搜球鞋/特点：ECCO、防水、BOA、宽脚、无钉...'
              }
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-base text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:bg-white focus:outline-none sm:text-xs"
            />
          </div>
        </div>

        {/* Multi-dimension Filter Pills */}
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
                  {b}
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
                2020–2026 全部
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
                2020–2026 全部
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
            </div>
          </div>
        ) : (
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
                2020–2026 全部
              </button>
              {[2025, 2024, 2023, 2022].map((yr) => (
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
            </div>
          </div>
        )}
      </section>

      {/* Results Grid */}
      {sectionMode === 'clubs' ? (
        <section className="space-y-3">
          <div className="flex items-center justify-between px-1 text-xs text-slate-500">
            <span>
              当前筛选显示 <strong className="text-slate-900">{filteredClubs.length}</strong> 个球杆产品系列（点击任意卡片查看完整杆头重量、材质、配重与 Stock 杆身参数）
            </span>
            {(clubBrand !== 'ALL' ||
              clubCategory !== 'ALL' ||
              clubYear !== 'ALL' ||
              searchQuery) && (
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

          {filteredClubs.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
              未找到匹配的球杆型号，试试切换年份或清空搜索关键词。
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {filteredClubs.map((club) => (
                <button
                  key={club.id}
                  type="button"
                  onClick={() => setActiveClub(club)}
                  className="group flex flex-col rounded-2xl border border-slate-200/90 bg-white p-3.5 text-left shadow-xs transition hover:-translate-y-0.5 hover:border-emerald-400 hover:shadow-md"
                >
                  <ClubProductVisual club={club} compact />

                  <div className="mt-3 flex items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded-md bg-emerald-50 px-2 py-0.5 text-[11px] font-extrabold text-emerald-800">
                        {club.brand}
                      </span>
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
                        {CLUB_CATEGORY_META[club.category].icon}{' '}
                        {CLUB_CATEGORY_META[club.category].short}
                      </span>
                    </div>
                    <ForgivenessStars score={club.forgiveness} />
                  </div>

                  <h3 className="mt-2 text-base font-extrabold text-slate-900 group-hover:text-emerald-800">
                    {club.name}
                  </h3>
                  <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-slate-600">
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
                </button>
              ))}
            </div>
          )}
        </section>
      ) : sectionMode === 'shafts' ? (
        <section className="space-y-3">
          <div className="flex items-center justify-between px-1 text-xs text-slate-500">
            <span>
              当前筛选显示 <strong className="text-slate-900">{filteredShafts.length}</strong> 个顶级杆身系列（点击查看完整 EI 刚度曲线、扭矩与球星配置）
            </span>
            {(shaftBrand !== 'ALL' ||
              shaftUse !== 'ALL' ||
              shaftYear !== 'ALL' ||
              searchQuery) && (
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

          {filteredShafts.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
              未找到匹配的杆身产品，试试切换筛选条件或搜索关键词。
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {filteredShafts.map((shaft) => (
                <button
                  key={shaft.id}
                  type="button"
                  onClick={() => setActiveShaft(shaft)}
                  className="group flex flex-col rounded-2xl border border-slate-200/90 bg-white p-3.5 text-left shadow-xs transition hover:-translate-y-0.5 hover:border-emerald-400 hover:shadow-md"
                >
                  <ShaftProductVisual shaft={shaft} compact />

                  <div className="mt-3 flex items-center justify-between gap-2">
                    <span className="rounded-md bg-sky-50 px-2 py-0.5 text-[11px] font-extrabold text-sky-900">
                      {shaft.brand}
                    </span>
                    <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
                      {SHAFT_USE_META[shaft.clubUse].short}
                    </span>
                  </div>

                  <h3 className="mt-2 text-base font-extrabold text-slate-900 group-hover:text-emerald-800">
                    {shaft.name}
                  </h3>
                  <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-slate-600">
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
              ))}
            </div>
          )}
        </section>
      ) : (
        <section className="space-y-3">
          <div className="flex items-center justify-between px-1 text-xs text-slate-500">
            <span>
              当前筛选显示 <strong className="text-slate-900">{filteredShoes.length}</strong> 款热门高尔夫球鞋（点击查看完整防水质保、缓震碳板、鞋楦宽窄与湿草抓地表现）
            </span>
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

          {filteredShoes.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
              未找到匹配的高尔夫球鞋，试试切换筛选条件或清空关键词。
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {filteredShoes.map((shoe) => (
                <button
                  key={shoe.id}
                  type="button"
                  onClick={() => setActiveShoe(shoe)}
                  className="group flex flex-col rounded-2xl border border-slate-200/90 bg-white p-3.5 text-left shadow-xs transition hover:-translate-y-0.5 hover:border-emerald-400 hover:shadow-md"
                >
                  <ShoeProductVisual shoe={shoe} compact />

                  <div className="mt-3 flex items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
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
                  <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-slate-600">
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
              ))}
            </div>
          )}
        </section>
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
                      {activeClub.year} 年发布
                    </span>
                  </div>
                  <h3 className="mt-1 truncate text-base font-black text-slate-900 sm:text-lg">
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
                      🧩 同品牌其他 {CLUB_CATEGORY_META[activeClub.category].short} 型号快切：
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {activeClubSiblings.map((sib) => (
                        <button
                          key={sib.id}
                          type="button"
                          onClick={() => setActiveClub(sib)}
                          className="rounded-lg bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 ring-1 ring-slate-200 transition hover:bg-emerald-50 hover:text-emerald-800 hover:ring-emerald-300"
                        >
                          {sib.year} · {sib.name.replace(sib.brand, '').trim()}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div>
                  <p className="text-xs font-semibold text-slate-400">{activeClub.nameEn}</p>
                  <p className="mt-1 text-sm font-bold text-emerald-900">{activeClub.tagline}</p>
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
    </div>
  );
}
