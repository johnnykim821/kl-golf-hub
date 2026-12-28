import index from './expandedModels.json';
import { CLUB_CATEGORY_META, MODEL_BRANDS, type ClubCategoryId, type ClubProductEntry } from '../gearCatalogTypes';

// Source rows contain [club type, model, documented model year, reference].
// A fragment is a Golf Partner catalogue series ID. No specs or prices are inferred.
type Brand = keyof typeof index;
export interface ClubModel {
  id: string;
  brand: Brand;
  category: ClubCategoryId;
  name: string;
  year: number | null;
  reference: string;
  referenceLabel: string;
  visualTheme: ClubProductEntry['visualTheme'];
  parentBrand?: never;
  seriesGroup?: never;
  generationLabel?: never;
  imageUrl?: never;
}

export type CatalogClub = ClubModel | ClubProductEntry;

const aliases: Partial<Record<Brand, string[]>> = {
  'Sub 70': ['Sub70 Golf'],
  'Tour Edge': ['TourEdge'],
  'Wilson Staff': ['W/S', 'Wilson', '威尔胜', '威尔逊'],
  'Vice Golf': ['Vice'],
  Bridgestone: ['Bridge Stone', '普利司通', '布里奇斯通', 'ブリヂストン'],
  Fourteen: ['十四', '十四杆', 'フォーティーン'],
  Miura: ['三浦', '三浦技研', 'Miura Giken'],
  EPON: ['远藤', 'エポン'],
  'Masda Golf': ['增田', '増田'],
  'Ryoma Golf': ['龙马', '龍馬'],
  Yamada: ['山田'],
  RomaRo: ['罗马罗'],
};

const colors: Partial<Record<Brand, string>> = {
  'Sub 70': '#d7b87b', 'Tour Edge': '#6ad2f0', 'Wilson Staff': '#ff6a6d',
  'Vice Golf': '#c3f560', Bridgestone: '#fc7259', Fourteen: '#e5b24f', Miura: '#bdcbd6',
};

function referenceLabel(url: string) {
  if (url.startsWith('#')) return 'Golf Partner 日本型号目录';
  if (url.includes('golfscale.jp')) return 'Golf Scale 型号档案';
  if (url.includes('golfnavi.info')) return 'Golf Navi 型号档案';
  if (url.includes('igolfvalueguide.com')) return 'iGolf Value Guide 型号档案';
  if (url.includes('callawaygolfpreowned.com')) return 'Callaway Pre-Owned 型号档案';
  if (url.includes('golfclubspec.com')) return 'Golf Club Spec 规格档案';
  if (url.includes('seekinggolf.com')) return 'Seeking Golf 铁杆年表';
  if (/\/(products|product|golf-clubs|archive)\/.+/.test(url)) return '品牌产品页';
  return '品牌官网与目录';
}

export const CLUB_MODELS: ClubModel[] = MODEL_BRANDS.flatMap(brand =>
  index[brand].map(row => {
    const [category, name, year, source] = row as [ClubCategoryId, string, number | null, string];
    return {
      id: ['model', brand, category, name, year].join(':'),
      brand, category, name, year,
      reference: source.startsWith('#') ? 'https://www.golfpartner.jp/shop/usedmodel/' + source : source,
      referenceLabel: referenceLabel(source),
      visualTheme: {
        primary: '#142d36', secondary: '#516672', accent: colors[brand] || '#d8bf82',
        badgeText: CLUB_CATEGORY_META[category].short + ' · 示意图',
      },
    };
  })
);

function compact(text: string) {
  return text.normalize('NFKC').toLowerCase()
    .replace(/[\s._·/‐‑–—-]+/gu, '')
    .replaceAll('dynapower', 'dynapwr')
    .replaceAll('α', 'alpha');
}

function indexClub(club: CatalogClub) {
  const fields = [
    club.brand, club.name, String(club.year ?? ''), club.category, CLUB_CATEGORY_META[club.category].label,
    ...('reference' in club
      ? [...(aliases[club.brand] ?? []), club.brand === 'Sub 70' && club.category === 'putter' ? 'Sycamore' : '']
      : [club.parentBrand, club.nameEn, club.tagline, ...club.models, club.crownMaterial,
          club.weighting, club.stockShafts, ...club.techHighlights]),
  ];
  return {
    club,
    words: fields.join(' ').toLowerCase(),
    key: fields.map(field => compact(field || '')).join(' '),
  };
}

// Defer indexing until the first search. Keep model codes separate from years and other fields.
export function clubSearch(clubs: CatalogClub[]) {
  let entries: ReturnType<typeof indexClub>[];
  return (query: string) => {
    const q = query.trim().toLowerCase();
    if (!q) return clubs;
    const term = compact(q);
    const tokens = q.split(/\s+/).map(compact).filter(Boolean);
    entries ??= clubs.map(indexClub);
    return entries.filter(({club, words, key}) => {
      if (q === 'b') return club.brand === 'Bridgestone';
      if (q === 'w/s') return club.brand === 'Wilson Staff';
      return words.includes(q) || (term && key.includes(term)) ||
        (tokens.length > 1 && tokens.every(t => key.includes(t)));
    }).map(item => item.club);
  };
}
