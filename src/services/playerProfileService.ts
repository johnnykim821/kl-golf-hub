import {
  findCuratedPlayerProfile,
  getLocalPlayerPhotoUrl,
  type CuratedPlayerProfile,
} from '../data/playerProfiles';

export interface ResolvedPlayerProfile {
  nameEn: string;
  nameZh: string;
  country: string;
  countryZh: string;
  tour: string;
  photoUrl: string | null;
  fallbackPhotoUrl?: string | null;
  dob?: string;
  age?: number | null;
  heightCm?: string;
  turnedPro?: string;
  majors?: string;
  careerHighlight?: string;
  playStyle?: string;
  witbHighlight?: string;
  bioZh: string;
  tags: string[];
  rankBadge?: string;
  isCurated: boolean;
}

const COUNTRY_CODE_TO_ZH: Record<string, string> = {
  USA: '美国',
  NIR: '北爱尔兰',
  ENG: '英格兰',
  SCO: '苏格兰',
  WAL: '威尔士',
  IRL: '爱尔兰',
  ESP: '西班牙',
  NOR: '挪威',
  SWE: '瑞典',
  KOR: '韩国',
  THA: '泰国',
  JPN: '日本',
  CHN: '中国',
  AUS: '澳大利亚',
  CAN: '加拿大',
  MEX: '墨西哥',
  RSA: '南非',
  CHI: '智利',
  AUT: '奥地利',
  FRA: '法国',
  GER: '德国',
  ITA: '意大利',
  DEN: '丹麦',
  NZL: '新西兰',
  ARG: '阿根廷',
  COL: '哥伦比亚',
  BEL: '比利时',
  NED: '荷兰',
  TPE: '中国台北',
  MAS: '马来西亚',
  IND: '印度',
  VEN: '委内瑞拉',
  FIN: '芬兰',
  POL: '波兰',
  PHI: '菲律宾',
  SUI: '瑞士',
  PUR: '波多黎各',
  ZIM: '津巴布韦',
  PAR: '巴拉圭',
  CZE: '捷克',
};

function computeAgeFromDob(dob?: string): number | null {
  if (!dob || dob.length < 10) return null;
  const parts = dob.slice(0, 10).split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return null;
  const [y, m, d] = parts;
  const now = new Date();
  let age = now.getFullYear() - y;
  const monthDiff = now.getMonth() + 1 - m;
  if (monthDiff < 0 || (monthDiff === 0 && now.getDate() < d)) {
    age -= 1;
  }
  return age > 10 && age < 90 ? age : null;
}

function feetInchesToCm(raw?: string): string | undefined {
  if (!raw) return undefined;
  const m = raw.match(/(\d+)\s*'\s*(\d+)/);
  if (!m) return raw;
  const totalInches = Number(m[1]) * 12 + Number(m[2]);
  const cm = Math.round(totalInches * 2.54);
  return `${cm} cm`;
}

function cleanDisplayName(raw: string): string {
  return raw.replace(/\([^)]*\)/g, '').replace(/（[^）]*）/g, '').trim();
}

function buildFromCurated(
  curated: CuratedPlayerProfile,
  rankBadge?: string,
): ResolvedPlayerProfile {
  const localPhoto = curated.hasLocalPhoto ? getLocalPlayerPhotoUrl(curated.slug) : null;
  const espnPhoto = curated.espnId
    ? `https://a.espncdn.com/i/headshots/golf/players/full/${curated.espnId}.png`
    : null;

  return {
    nameEn: curated.nameEn,
    nameZh: curated.nameZh,
    country: curated.country,
    countryZh: curated.countryZh,
    tour: curated.tour,
    photoUrl: localPhoto ?? espnPhoto,
    fallbackPhotoUrl: localPhoto ? espnPhoto : null,
    dob: curated.dob,
    age: computeAgeFromDob(curated.dob),
    heightCm: curated.heightCm,
    turnedPro: curated.turnedPro,
    majors: curated.majors,
    careerHighlight: curated.careerHighlight,
    playStyle: curated.playStyle,
    witbHighlight: curated.witbHighlight,
    bioZh: curated.bioZh,
    tags: curated.tags,
    rankBadge,
    isCurated: true,
  };
}

const livePlayerCache = new Map<string, ResolvedPlayerProfile>();

async function fetchJsonWithTimeout<T>(url: string, timeoutMs = 6500): Promise<T | null> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const resp = await fetch(url, { signal: controller.signal });
    if (!resp.ok) return null;
    return (await resp.json()) as T;
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
  }
}

export interface PlayerLookupInput {
  name: string;
  nameZh?: string;
  country?: string;
  tourLabel?: string;
  rankBadge?: string;
  extraNote?: string;
}

/**
 * Resolves a player's full profile with photo:
 * 1) Instant match for all 35 curated Top Men/Women/Tour stars using locally bundled PNGs (China no-VPN!)
 * 2) Automatic live ESPN athlete headshot + bio lookup for any other player in 150-player tournament fields
 */
export async function resolvePlayerProfile(
  input: PlayerLookupInput,
): Promise<ResolvedPlayerProfile> {
  const curated = findCuratedPlayerProfile(input.name);
  if (curated) {
    return buildFromCurated(curated, input.rankBadge);
  }

  const cleanName = cleanDisplayName(input.name);
  const cacheKey = `${cleanName.toLowerCase()}|${input.country || ''}`;
  const cached = livePlayerCache.get(cacheKey);
  if (cached) {
    return { ...cached, rankBadge: input.rankBadge || cached.rankBadge };
  }

  const countryCode = (input.country || '').toUpperCase();
  const countryZh = COUNTRY_CODE_TO_ZH[countryCode] || countryCode || '国际球手';

  // Live lookup via ESPN CORS-enabled athlete search API
  let espnId = '';
  let photoUrl: string | null = null;
  let dob = '';
  let heightCm: string | undefined;

  const searchJson = await fetchJsonWithTimeout<{
    items?: {
      id?: string;
      sport?: string;
      displayName?: string;
      image?: { default?: string };
    }[];
  }>(
    `https://site.web.api.espn.com/apis/common/v3/search?query=${encodeURIComponent(
      cleanName,
    )}&limit=5&type=player&sport=golf`,
  );

  const hit = searchJson?.items?.find((it) => it.sport === 'golf');
  if (hit?.id) {
    espnId = String(hit.id);
    photoUrl =
      hit.image?.default ||
      `https://a.espncdn.com/i/headshots/golf/players/full/${espnId}.png`;

    const bioJson = await fetchJsonWithTimeout<{
      dateOfBirth?: string;
      displayHeight?: string;
    }>(`https://sports.core.api.espn.com/v2/sports/golf/athletes/${espnId}`);

    if (bioJson) {
      dob = (bioJson.dateOfBirth || '').slice(0, 10);
      heightCm = feetInchesToCm(bioJson.displayHeight);
    }
  }

  const resolved: ResolvedPlayerProfile = {
    nameEn: cleanName,
    nameZh: input.nameZh || '',
    country: countryCode,
    countryZh,
    tour: input.tourLabel || '国际职业巡回赛',
    photoUrl,
    dob: dob || undefined,
    age: computeAgeFromDob(dob),
    heightCm,
    bioZh: input.extraNote
      ? `${cleanName}（${countryZh}）活跃于 ${input.tourLabel || '国际职业高尔夫巡回赛'}。${input.extraNote}`
      : `${cleanName} 是来自${countryZh}的职业高尔夫球手，现征战 ${input.tourLabel || '国际职业巡回赛'} 赛场。可通过赛事实时领先榜与完整排名持续追踪其最新竞技状态与逐轮成绩。`,
    tags: [countryZh, input.tourLabel || '职业球手'].filter(Boolean),
    rankBadge: input.rankBadge,
    isCurated: false,
  };

  livePlayerCache.set(cacheKey, resolved);
  return resolved;
}
