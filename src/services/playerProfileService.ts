import {
  findCuratedPlayerProfile,
  getLocalPlayerPhotoUrl,
  type CuratedPlayerProfile,
  type WitbClubItem,
} from '../data/playerProfiles';
import playerProfilesDynamicJson from '../data/playerProfilesDynamic.json';

interface DynamicPlayerEntry {
  slug: string;
  nameEn: string;
  nameZh?: string;
  country?: string;
  countryZh?: string;
  tour?: string;
  dob?: string;
  heightCm?: string;
  turnedPro?: string;
  recentFormZh?: string;
  bioZh?: string;
  playStyle?: string;
  witbAsOf?: string;
  witb?: WitbClubItem[];
  tags?: string[];
  hasLocalPhoto?: boolean;
  espnId?: string;
  lastSynced?: string;
}

interface DynamicPlayerProfilesDoc {
  updatedAt: string;
  profiles: Record<string, DynamicPlayerEntry>;
}

const dynamicDoc = playerProfilesDynamicJson as DynamicPlayerProfilesDoc;
export const PLAYER_PROFILES_UPDATED_AT = dynamicDoc.updatedAt || '';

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
  recentFormZh?: string;
  playStyle?: string;
  witbAsOf?: string;
  witb?: WitbClubItem[];
  bioZh: string;
  tags: string[];
  rankBadge?: string;
  lastSynced?: string;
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

function normalizeNameKey(raw: string): string {
  return cleanDisplayName(raw)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ø/gi, 'o')
    .replace(/æ/gi, 'ae')
    .replace(/œ/gi, 'oe')
    .replace(/ß/gi, 'ss')
    .replace(/ł/gi, 'l')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function getCompactNameRotations(normalized: string): string[] {
  const parts = normalized.split(' ').filter(Boolean);
  if (parts.length < 2) return [];
  const joined = parts.join('');
  if (joined.length < 6) return [];
  const rotLeft = [...parts.slice(1), parts[0]].join('');
  const rotRight = [parts[parts.length - 1], ...parts.slice(0, -1)].join('');
  return Array.from(new Set([joined, rotLeft, rotRight]));
}

function scoreDynamicEntryRichness(entry: DynamicPlayerEntry, countryHint?: string): number {
  let score = 0;
  if (countryHint && entry.country && entry.country.toUpperCase() === countryHint.toUpperCase()) {
    score += 100;
  }
  if (entry.witb && entry.witb.length > 0) score += 20;
  if (entry.hasLocalPhoto) score += 10;
  if (entry.espnId) score += 8;
  if (entry.dob) score += 5;
  if (entry.nameZh) score += 4;
  if (entry.heightCm) score += 2;
  return score;
}

function pickBestDynamicCandidate(
  candidates: DynamicPlayerEntry[],
  countryHint?: string,
): DynamicPlayerEntry | null {
  if (candidates.length === 0) return null;
  if (candidates.length === 1) return candidates[0];
  return [...candidates].sort(
    (a, b) => scoreDynamicEntryRichness(b, countryHint) - scoreDynamicEntryRichness(a, countryHint),
  )[0];
}

function findDynamicPlayerEntry(
  rawName: string,
  knownSlug?: string,
  countryHint?: string,
): DynamicPlayerEntry | null {
  const map = dynamicDoc.profiles || {};
  if (knownSlug && map[knownSlug]) return map[knownSlug];
  const target = normalizeNameKey(rawName);
  if (!target) return null;

  const entries = Object.values(map);

  // 1) Exact normalized match (also handles diacritics like "López" -> "Lopez")
  const exactMatches = entries.filter((entry) => normalizeNameKey(entry.nameEn) === target);
  if (exactMatches.length > 0) {
    return pickBestDynamicCandidate(exactMatches, countryHint);
  }

  const slugGuess = target.replace(/\s+/g, '-');
  if (map[slugGuess]) return map[slugGuess];

  // 2) Reversed / rotated name tokens & hyphen/space variations
  //    e.g. DP World Tour "Wenyi Ding" <-> OWGR "Ding Wenyi", "Yanhan Zhou" <-> "Zhou Yanhan"
  const targetParts = target.split(' ').filter(Boolean);
  if (targetParts.length >= 2) {
    const targetSorted = [...targetParts].sort().join(' ');
    const targetRotations = new Set(getCompactNameRotations(target));
    const fuzzyMatches = entries.filter((entry) => {
      const eNorm = normalizeNameKey(entry.nameEn);
      const eParts = eNorm.split(' ').filter(Boolean);
      if (eParts.length < 2) return false;
      if ([...eParts].sort().join(' ') === targetSorted) return true;
      const eCompact = eParts.join('');
      return eCompact.length >= 6 && targetRotations.has(eCompact);
    });
    if (fuzzyMatches.length > 0) {
      return pickBestDynamicCandidate(fuzzyMatches, countryHint);
    }
  }

  return null;
}

function buildFromCurated(
  curated: CuratedPlayerProfile,
  dynamicEntry: DynamicPlayerEntry | null,
  rankBadge?: string,
): ResolvedPlayerProfile {
  const hasLocal = Boolean(curated.hasLocalPhoto || dynamicEntry?.hasLocalPhoto);
  const localPhoto = hasLocal ? getLocalPlayerPhotoUrl(curated.slug) : null;
  const espnId = dynamicEntry?.espnId || curated.espnId;
  const espnPhoto = espnId
    ? `https://a.espncdn.com/i/headshots/golf/players/full/${espnId}.png`
    : null;
  const dob = dynamicEntry?.dob || curated.dob;

  const useDynamicWitb = Boolean(
    dynamicEntry?.witb &&
      dynamicEntry.witb.length >= 3 &&
      dynamicEntry.witbAsOf &&
      dynamicEntry.witbAsOf > curated.witbAsOf,
  );

  return {
    nameEn: curated.nameEn,
    nameZh: curated.nameZh,
    country: curated.country,
    countryZh: curated.countryZh,
    tour: curated.tour,
    photoUrl: localPhoto ?? espnPhoto,
    fallbackPhotoUrl: localPhoto ? espnPhoto : null,
    dob,
    age: computeAgeFromDob(dob),
    heightCm: dynamicEntry?.heightCm || curated.heightCm,
    turnedPro: dynamicEntry?.turnedPro || curated.turnedPro,
    majors: curated.majors,
    careerHighlight: curated.careerHighlight,
    recentFormZh: dynamicEntry?.recentFormZh || undefined,
    playStyle: curated.playStyle,
    witbAsOf: useDynamicWitb ? dynamicEntry?.witbAsOf : curated.witbAsOf,
    witb: useDynamicWitb ? dynamicEntry?.witb : curated.witb,
    bioZh: curated.bioZh,
    tags: curated.tags,
    rankBadge,
    lastSynced: dynamicEntry?.lastSynced || undefined,
    isCurated: true,
  };
}

function buildFromDynamic(
  entry: DynamicPlayerEntry,
  rankBadge?: string,
): ResolvedPlayerProfile {
  const localPhoto = entry.hasLocalPhoto ? getLocalPlayerPhotoUrl(entry.slug) : null;
  const espnPhoto = entry.espnId
    ? `https://a.espncdn.com/i/headshots/golf/players/full/${entry.espnId}.png`
    : null;
  const countryCode = (entry.country || '').toUpperCase();
  const countryZh = entry.countryZh || COUNTRY_CODE_TO_ZH[countryCode] || countryCode || '国际球手';

  return {
    nameEn: entry.nameEn,
    nameZh: entry.nameZh || '',
    country: countryCode,
    countryZh,
    tour: entry.tour || '国际职业巡回赛',
    photoUrl: localPhoto ?? espnPhoto,
    fallbackPhotoUrl: localPhoto ? espnPhoto : null,
    dob: entry.dob || undefined,
    age: computeAgeFromDob(entry.dob),
    heightCm: entry.heightCm || undefined,
    turnedPro: entry.turnedPro || undefined,
    recentFormZh: entry.recentFormZh || undefined,
    playStyle: entry.playStyle || undefined,
    witbAsOf: entry.witb && entry.witb.length > 0 ? entry.witbAsOf : undefined,
    witb: entry.witb && entry.witb.length > 0 ? entry.witb : undefined,
    bioZh:
      entry.bioZh ||
      `${entry.nameEn} 是来自${countryZh}的职业高尔夫球手，现征战 ${entry.tour || '国际职业巡回赛'}。`,
    tags: entry.tags && entry.tags.length > 0 ? entry.tags : [countryZh, '榜单球星'],
    rankBadge,
    lastSynced: entry.lastSynced || undefined,
    isCurated: false,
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
export function resolveLocalPlayerProfile(input: PlayerLookupInput): ResolvedPlayerProfile | null {
  const curated = findCuratedPlayerProfile(input.name);
  if (curated) {
    const dyn = findDynamicPlayerEntry(curated.nameEn, curated.slug, input.country || curated.country);
    return buildFromCurated(curated, dyn, input.rankBadge);
  }

  const dynOnly = findDynamicPlayerEntry(input.name, undefined, input.country);
  return dynOnly ? buildFromDynamic(dynOnly, input.rankBadge) : null;
}

export async function resolvePlayerProfile(input: PlayerLookupInput): Promise<ResolvedPlayerProfile> {
  const local = resolveLocalPlayerProfile(input);
  if (local) return local;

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
