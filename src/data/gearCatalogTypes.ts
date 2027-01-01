import modelIndex from './clubs/expandedModels.json';

export const MODEL_BRANDS = Object.keys(modelIndex) as (keyof typeof modelIndex)[];

export type ClubBrandId =
  | keyof typeof modelIndex
  | 'TaylorMade'
  | 'Titleist'
  | 'Callaway'
  | 'PING'
  | 'Mizuno'
  | 'Srixon / Cleveland'
  | 'Cobra'
  | 'Scotty Cameron'
  | 'Odyssey'
  | 'L.A.B. Golf';

export type ClubCategoryId = 'driver' | 'fairway' | 'hybrid' | 'iron' | 'wedge' | 'putter';

export interface ClubVisualTheme {
  primary: string;
  secondary: string;
  accent: string;
  badgeText: string;
  faceAccent?: string;
}

export interface ClubProductEntry {
  id: string;
  brand: ClubBrandId;
  /** Optional parent brand so filtering by Titleist also shows Scotty Cameron, and Callaway also shows Odyssey */
  parentBrand?: ClubBrandId;
  category: ClubCategoryId;
  year: number;
  /** Exact release/announcement date (YYYY-MM-DD) when known (used for newest-first sorting) */
  releasedAt?: string;
  /** Date (YYYY-MM-DD) the item was added to the catalog */
  addedAt?: string;
  /** Optional lineage group for exact generation-to-generation timeline (e.g. 'TaylorMade P·790') */
  seriesGroup?: string;
  /** Optional generation badge e.g. '第 5 代 (2025)' */
  generationLabel?: string;
  name: string;
  nameEn: string;
  models: string[];
  tagline: string;
  headWeight: string;
  loftOptions: string;
  crownMaterial: string;
  weighting: string;
  stockShafts: string;
  launchSpin: string;
  forgiveness: 1 | 2 | 3 | 4 | 5;
  techHighlights: string[];
  targetPlayer: string;
  visualTheme: ClubVisualTheme;
  /** Exact query used by scripts/fetch_gear_catalog_images.py to download real product photos */
  imageQuery: string;
  imageUrl?: string;
  /** Optional explicit RMB launch MSRP override */
  launchPriceCny?: string;
}

export const CLUB_BRAND_LIST: ClubBrandId[] = [
  'TaylorMade',
  'Titleist',
  'Callaway',
  'PING',
  'Mizuno',
  'Srixon / Cleveland',
  'Cobra',
  'L.A.B. Golf',
  ...MODEL_BRANDS,
];

export const CLUB_CATEGORY_META: Record<
  ClubCategoryId,
  { label: string; short: string; icon: string }
> = {
  driver: { label: '一号木 (Driver)', short: '一号木', icon: '🪵' },
  fairway: { label: '球道木 (Fairway)', short: '球道木', icon: '🌿' },
  hybrid: { label: '小鸡腿 / 铁木杆 (Hybrid)', short: '小鸡腿', icon: '🎯' },
  iron: { label: '铁杆组 (Irons)', short: '铁杆', icon: '⚔️' },
  wedge: { label: '挖起杆 (Wedges)', short: '挖起杆', icon: '🏖️' },
  putter: { label: '推杆 (Putters)', short: '推杆', icon: '⛳' },
};
