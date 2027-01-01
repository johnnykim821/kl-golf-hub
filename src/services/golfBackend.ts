import type { Claim, MedalBook } from '../utils/careerMedals';
import type { RangeEntry, RangeRow } from '../utils/range';
import { practiceHub, type Hub, type Change, type PredictionSchedule } from '../utils/clubExtras';
import { publicCards } from '../utils/mastersFinals';
import type {
  AuthUser,
  BookingRsvpStatus,
  ClubSyncState,
  CoreMemberId,
  EventCheerEntry,
  GamePbEntry,
  GamePbPlayerType,
  MastersAnonymousTally,
  MastersBallot,
  MastersBetEntry,
  MastersConfig,
  MastersLockInfo,
  MastersPublicState,
  MastersScoreEntry,
  MemberStatOverride,
  RoundRecord,
  SiteAnalyticsSummary,
  StorageMode,
  WeeklyBookingRecord,
} from '../types';

export const CORE_SQUAD_OPTIONS: { id: CoreMemberId; label: string; subtitle: string }[] = [
  { id: 'adx', label: 'ADX', subtitle: '队长 · 头号大神 · 实力榜 #1' },
  { id: 'jhm', label: 'JHM', subtitle: '稳健二当家 · 实力榜 #2' },
  { id: 'jmh', label: 'JMH', subtitle: '破 90 冲刺中 · 实力榜 #3' },
  { id: 'csl', label: 'CSL', subtitle: '中坚战将 · 实力榜 #4' },
  { id: 'clt', label: 'CLT', subtitle: '短杆好手 · 实力榜 #5' },
  { id: 'lmz', label: 'LMZ', subtitle: '暴力挥杆 · 实力榜 #6' },
  { id: 'lj', label: 'LJ', subtitle: '快乐高球担当 · 实力榜 #7' },
];

const RAW_SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() || '';
const SUPABASE_URL = RAW_SUPABASE_URL.replace(/\/+$/, '').replace(/\/rest\/v1$/i, '');
const SUPABASE_ANON_KEY = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() || '';

export const STORAGE_MODE: StorageMode =
  SUPABASE_URL && SUPABASE_ANON_KEY ? 'supabase' : 'local';

const TOKEN_KEY = 'kl_golf_session_token_v2';
const LOCAL_USERS_KEY = 'kl_golf_local_users_v2';
const LOCAL_STATS_KEY = 'kl_golf_local_member_stats_v2';
const LOCAL_ROUNDS_KEY = 'kl_golf_local_rounds_v2';
const LOCAL_AVATARS_KEY = 'kl_golf_local_avatars_v1';
const LOCAL_BAGS_KEY = 'kl_golf_local_bags_v1';
const LOCAL_GAME_PBS_KEY = 'kl_golf_local_game_pbs_v1';
const LOCAL_BOOKINGS_KEY = 'kl_golf_local_bookings_v1';
const LOCAL_MASTERS_SIGNUPS_KEY = 'kl_golf_local_masters_signups_v1';
const LOCAL_MASTERS_BALLOTS_KEY = 'kl_golf_local_masters_ballots_v1';
const LOCAL_MASTERS_CONFIG_KEY = 'kl_golf_local_masters_config_v1';
const LOCAL_MASTERS_SCORES_KEY = 'kl_golf_local_masters_scores_v1';
const LOCAL_MASTERS_BETS_KEY = 'kl_golf_local_masters_bets_v1';
const LOCAL_PAGE_VIEWS_KEY = 'kl_golf_local_page_views_v1';
const LOCAL_EVENT_CHEERS_KEY = 'kl_golf_local_event_cheers_v1';
const LOCAL_FAVORITE_PLAYERS_KEY = 'kl_golf_local_favorite_players_v1';
const LOCAL_GUEST_ID_KEY = 'kl_golf_guest_browser_id_v1';
const LOCAL_GUEST_MAP_KEY = 'kl_golf_local_guest_nums_v1';

// Keeps latest merged cloud JSONB per member so saving avatar never overwrites _bag and vice versa
let cachedMemberBlobs: Record<string, Record<string, unknown>> = {};

interface LocalUserRecord {
  id: string;
  username: string;
  usernameLower: string;
  passwordHash: string;
  squadMemberId: CoreMemberId | null;
  createdAt: string;
}

async function hashPasswordLocal(password: string): Promise<string> {
  const data = new TextEncoder().encode(`kl-fairway-salt:${password}`);
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const buf = await crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(buf))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  // Simple fallback if subtle crypto unavailable on insecure context
  let h = 2166136261;
  for (let i = 0; i < data.length; i++) {
    h ^= data[i];
    h = Math.imul(h, 16777619);
  }
  return `fnv-${(h >>> 0).toString(16)}`;
}

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore storage quota errors
  }
}

export function getStoredToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

function setStoredToken(token: string | null): void {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    // ignore
  }
}

async function supabaseRpc<T>(fnName: string, params: Record<string, unknown> = {}, signal?: AbortSignal): Promise<T> {
  const resp = await fetch(`${SUPABASE_URL.replace(/\/$/, '')}/rest/v1/rpc/${fnName}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: SUPABASE_ANON_KEY,
      Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
    },
    body: JSON.stringify(params),
    signal,
  });

  if (!resp.ok) {
    let msg = `云端请求失败 (${resp.status})`;
    try {
      const errBody = await resp.json();
      if (errBody?.message) msg = errBody.message;
      if (fnName === 'kl_club_hub' && errBody?.code === 'PGRST202') msg = 'CLUB_NOT_INSTALLED';
      if (fnName === 'kl_my_range' && errBody?.code === 'PGRST202') msg = 'RANGE_NOT_INSTALLED';
      if (fnName === 'kl_delete_my_range' && errBody?.code === 'PGRST202') msg = 'RANGE_UPGRADE_REQUIRED';
    } catch {
      // keep default msg
    }
    throw new Error(msg);
  }

  const text = await resp.text();
  if (!text) return undefined as T;
  return JSON.parse(text) as T;
}

export async function syncMyRange(account: string, entries: RangeEntry[] = []): Promise<RangeRow[]> {
  const token = getStoredToken();
  if (!token) throw new Error('请重新登录后再打卡');
  if (STORAGE_MODE !== 'supabase') throw new Error('RANGE_NOT_INSTALLED');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const logs = await supabaseRpc<RangeRow[]>('kl_my_range', {
      p_token: token, p_account: account, p_entries: entries,
    }, controller.signal);
    if (token !== getStoredToken()) throw new Error('请重新登录后再打卡');
    if (!Array.isArray(logs)) throw new Error('无法确认打卡结果');
    const received = new Set(logs.map(log => log.id));
    if (!entries.every(entry => received.has(entry.id))) throw new Error('无法确认打卡结果');
    return logs;
  } catch (err) {
    if (
      entries.some(entry => entry.balls > 150) &&
      err instanceof Error &&
      err.message.includes('练习日期或球数有误')
    ) {
      throw new Error('RANGE_UPGRADE_REQUIRED');
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

export async function deleteMyRange(account: string, id: string): Promise<RangeRow[]> {
  const token = getStoredToken();
  if (!token) throw new Error('请重新登录后再打卡');
  if (STORAGE_MODE !== 'supabase') throw new Error('RANGE_NOT_INSTALLED');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const logs = await supabaseRpc<RangeRow[]>('kl_delete_my_range', {
      p_token: token, p_account: account, p_id: id,
    }, controller.signal);
    if (token !== getStoredToken()) throw new Error('请重新登录后再打卡');
    if (!Array.isArray(logs)) throw new Error('无法确认删除结果');
    if (logs.some(log => log.id === id)) throw new Error('无法确认删除结果');
    return logs;
  } finally {
    clearTimeout(timer);
  }
}

function splitMemberBlobs(
  rawMap: Record<string, Record<string, unknown>>,
): {
  avatars: Record<string, Record<string, string>>;
  bags: Record<string, Record<string, unknown>>;
} {
  const avatars: Record<string, Record<string, string>> = {};
  const bags: Record<string, Record<string, unknown>> = {};

  for (const [memberId, blob] of Object.entries(rawMap)) {
    if (!blob || typeof blob !== 'object') continue;
    const avatarOnly: Record<string, string> = {};
    for (const [k, v] of Object.entries(blob)) {
      if (k === '_bag' && v && typeof v === 'object') {
        bags[memberId] = v as Record<string, unknown>;
      } else if (typeof v === 'string') {
        avatarOnly[k] = v;
      }
    }
    if (Object.keys(avatarOnly).length > 0) {
      avatars[memberId] = avatarOnly;
    }
  }
  return { avatars, bags };
}

function getOrCreateGuestBrowserId(): string {
  try {
    const existing = localStorage.getItem(LOCAL_GUEST_ID_KEY);
    if (existing) return existing;
    const created = `g-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
    localStorage.setItem(LOCAL_GUEST_ID_KEY, created);
    return created;
  } catch {
    return `g-mem-${Math.random().toString(36).slice(2, 8)}`;
  }
}

function getLocalGuestNumber(guestId: string): number {
  const map = readJson<Record<string, number>>(LOCAL_GUEST_MAP_KEY, {});
  if (map[guestId]) return map[guestId];
  const nextNum = Object.values(map).reduce((m, v) => Math.max(m, v), 0) + 1;
  map[guestId] = nextNum;
  writeJson(LOCAL_GUEST_MAP_KEY, map);
  return nextNum;
}

function mergeGamePbLists(localList: GamePbEntry[], cloudList: GamePbEntry[]): GamePbEntry[] {
  const byId = new Map<string, GamePbEntry>();
  for (const item of localList) byId.set(item.id, item);
  for (const item of cloudList) byId.set(item.id, item);
  return Array.from(byId.values()).sort(
    (a, b) => a.bestScore - b.bestScore || a.updatedAt.localeCompare(b.updatedAt),
  );
}

const DEFAULT_MASTERS_CONFIG: MastersConfig = {
  finalDate: '',
  finalFormat: 'net-stroke',
  finalHandicaps: {
    adx: 0,
    jhm: 1,
    jmh: 10,
    csl: 10,
    clt: 15,
    lmz: 20,
    lj: 30,
  },
  teams: [],
  rulesLocked: false,
  updatedAt: null,
};

export const REQUIRED_MASTERS_HANDICAP_IDS: CoreMemberId[] = [
  'jhm',
  'jmh',
  'csl',
  'clt',
  'lmz',
  'lj',
];

export const MASTERS_ACTIVE_DATE_IDS = new Set(['2026-12-25', '2026-12-26']);

export const MASTERS_DUAL_RULE_IDS = new Set(['dual-points', 'dual-team-shield']);

export const MASTERS_TEAM_FORMAT_IDS = new Set([
  'scramble-2',
  'best-ball-2',
  'combo-dual',
  'vegas-wolf',
]);

export const MASTERS_MAX_PREFERRED_PAIRS = 3;

export function countFilledMastersHandicaps(ballot: MastersBallot | null | undefined): number {
  if (!ballot?.handicaps) return 0;
  return REQUIRED_MASTERS_HANDICAP_IDS.filter(
    (id) => typeof ballot.handicaps[id] === 'number' && Number.isFinite(ballot.handicaps[id]),
  ).length;
}

export function ballotNeedsPairingStrategy(_ballot: MastersBallot | null | undefined): boolean {
  // Format is locked to 个人+分组双轨赛 (combo-dual); pairingStrategy now stores the required dual-track punishment rule
  return true;
}

export function getMastersBallotMissingSummary(ballot: MastersBallot | null | undefined): {
  missingDate: boolean;
  missingFormat: boolean;
  missingHandicapsCount: number;
  missingPairingStrategy: boolean;
} {
  if (!ballot) {
    return {
      missingDate: true,
      missingFormat: false,
      missingHandicapsCount: REQUIRED_MASTERS_HANDICAP_IDS.length,
      missingPairingStrategy: true,
    };
  }
  const missingDate = !(ballot.dates ?? []).some((d) => MASTERS_ACTIVE_DATE_IDS.has(d));
  const missingFormat = false;
  const missingHandicapsCount =
    REQUIRED_MASTERS_HANDICAP_IDS.length - countFilledMastersHandicaps(ballot);
  const missingPairingStrategy = !MASTERS_DUAL_RULE_IDS.has((ballot.pairingStrategy ?? '').trim());
  return {
    missingDate,
    missingFormat,
    missingHandicapsCount,
    missingPairingStrategy,
  };
}

export function isMastersBallotComplete(ballot: MastersBallot | null | undefined): boolean {
  if (!ballot) return false;
  const m = getMastersBallotMissingSummary(ballot);
  return (
    !m.missingDate &&
    !m.missingFormat &&
    m.missingHandicapsCount === 0 &&
    !m.missingPairingStrategy
  );
}

function getTodayMytIso(): string {
  const mytNow = new Date(Date.now() + 8 * 60 * 60 * 1000);
  return mytNow.toISOString().slice(0, 10);
}

function addDaysToIso(isoDate: string, deltaDays: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  return dt.toISOString().slice(0, 10);
}

function diffDaysIso(fromIso: string, toIso: string): number {
  const [y1, m1, d1] = fromIso.split('-').map(Number);
  const [y2, m2, d2] = toIso.split('-').map(Number);
  const t1 = Date.UTC(y1, m1 - 1, d1);
  const t2 = Date.UTC(y2, m2 - 1, d2);
  return Math.round((t2 - t1) / (24 * 60 * 60 * 1000));
}

export function computeMastersLockInfo(
  mastersState?: Pick<MastersPublicState, 'config' | 'tally'> | null,
): MastersLockInfo {
  const isoPattern = /^\d{4}-\d{2}-\d{2}$/;
  const finalDate = (mastersState?.config?.finalDate ?? '').trim();
  let effectiveDate: string | null = null;
  let dateSource: MastersLockInfo['dateSource'] = 'none';

  if (isoPattern.test(finalDate)) {
    effectiveDate = finalDate;
    dateSource = 'official';
  } else {
    const entries = Object.entries(mastersState?.tally?.dateCounts ?? {})
      .filter(([d, cnt]) => isoPattern.test(d) && cnt > 0)
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
    if (entries.length > 0) {
      effectiveDate = entries[0][0];
      dateSource = 'leading_vote';
    }
  }

  if (!effectiveDate) {
    return {
      effectiveDate: null,
      dateSource: 'none',
      lockDate: null,
      isLocked: false,
      daysUntilLock: null,
    };
  }

  const lockDate = addDaysToIso(effectiveDate, -2);
  const todayMyt = getTodayMytIso();
  const daysUntilLock = diffDaysIso(todayMyt, lockDate);
  return {
    effectiveDate,
    dateSource,
    lockDate,
    isLocked: todayMyt >= lockDate,
    daysUntilLock,
  };
}

function buildLocalMastersState(): MastersPublicState {
  const signups = readJson<MastersPublicState['signups']>(LOCAL_MASTERS_SIGNUPS_KEY, {});
  const ballots = readJson<Record<string, MastersBallot>>(LOCAL_MASTERS_BALLOTS_KEY, {});
  const config = readJson<MastersConfig>(LOCAL_MASTERS_CONFIG_KEY, DEFAULT_MASTERS_CONFIG);
  const scores = readJson<MastersScoreEntry[]>(LOCAL_MASTERS_SCORES_KEY, []);
  const bets = readJson<MastersBetEntry[]>(LOCAL_MASTERS_BETS_KEY, []);
  const allBallots = Object.values(ballots);
  const completeBallots = allBallots.filter((b) => isMastersBallotComplete(b));
  const tally: MastersAnonymousTally = {
    totalVoters: completeBallots.length,
    incompleteVoters: allBallots.length - completeBallots.length,
    dateCounts: {},
    formatCounts: {},
    handicapCounts: {},
    pairingStrategyCounts: {},
    pairCounts: {},
  };

  for (const b of completeBallots) {
    for (const d of b.dates ?? []) {
      tally.dateCounts[d] = (tally.dateCounts[d] ?? 0) + 1;
    }
    for (const f of b.formats ?? []) {
      tally.formatCounts[f] = (tally.formatCounts[f] ?? 0) + 1;
    }
    for (const [mId, strokes] of Object.entries(b.handicaps ?? {})) {
      if (strokes === undefined || strokes === null) continue;
      if (!tally.handicapCounts[mId]) tally.handicapCounts[mId] = {};
      const key = String(strokes);
      tally.handicapCounts[mId][key] = (tally.handicapCounts[mId][key] ?? 0) + 1;
    }
    if (b.pairingStrategy) {
      tally.pairingStrategyCounts[b.pairingStrategy] =
        (tally.pairingStrategyCounts[b.pairingStrategy] ?? 0) + 1;
    }
    for (const pair of b.preferredPairs ?? []) {
      tally.pairCounts[pair] = (tally.pairCounts[pair] ?? 0) + 1;
    }
  }

  const partial: MastersPublicState = {
    eventId: 'masters-2026',
    signups,
    tally,
    config,
    scorePrivacy: 'sealed-v1',
    ...publicCards(scores),
    bets,
  };
  return {
    ...partial,
    lockInfo: computeMastersLockInfo(partial),
  };
}

export async function fetchClubSyncState(): Promise<ClubSyncState> {
  const localAvatars = readJson<Record<string, Record<string, string>>>(LOCAL_AVATARS_KEY, {});
  const localBags = readJson<Record<string, Record<string, unknown>>>(LOCAL_BAGS_KEY, {});
  const localGamePbs = readJson<GamePbEntry[]>(LOCAL_GAME_PBS_KEY, []);
  const localBookings = readJson<WeeklyBookingRecord[]>(LOCAL_BOOKINGS_KEY, []);
  const localMasters = buildLocalMastersState();
  const localCheers = readJson<EventCheerEntry[]>(LOCAL_EVENT_CHEERS_KEY, []);

  if (STORAGE_MODE === 'supabase') {
    const cloud = await supabaseRpc<ClubSyncState>('kl_get_state');
    const rawCloudBlobs = (cloud.avatars ?? {}) as unknown as Record<string, Record<string, unknown>>;
    cachedMemberBlobs = { ...rawCloudBlobs };
    const { avatars: cloudAvatars, bags: cloudBags } = splitMemberBlobs(rawCloudBlobs);
    const mergedMasters = cloud.masters2026
      ? {
          ...cloud.masters2026,
          ...publicCards(cloud.masters2026.scores ?? [], cloud.masters2026.submittedIds),
          bets: Array.isArray(cloud.masters2026.bets)
            ? cloud.masters2026.bets
            : localMasters.bets ?? [],
          lockInfo: cloud.masters2026.lockInfo ?? computeMastersLockInfo(cloud.masters2026),
        }
      : undefined; // Never present an offline trial as a shared championship score.
    return {
      ...cloud,
      avatars: { ...localAvatars, ...cloudAvatars },
      bags: { ...localBags, ...cloudBags },
      gamePbs: mergeGamePbLists(localGamePbs, cloud.gamePbs ?? []),
      weeklyBookings: cloud.weeklyBookings ?? localBookings,
      masters2026: mergedMasters,
      eventCheers: Array.isArray(cloud.eventCheers) ? cloud.eventCheers : localCheers,
    };
  }

  const users = readJson<LocalUserRecord[]>(LOCAL_USERS_KEY, []);
  const claimedMemberIds = users
    .map((u) => u.squadMemberId)
    .filter((id): id is CoreMemberId => id !== null);
  const memberStats = readJson<Record<string, MemberStatOverride>>(LOCAL_STATS_KEY, {});
  const rounds = readJson<RoundRecord[]>(LOCAL_ROUNDS_KEY, []);
  return {
    claimedMemberIds,
    memberStats,
    rounds,
    avatars: localAvatars,
    bags: localBags,
    gamePbs: localGamePbs,
    weeklyBookings: localBookings,
    masters2026: localMasters,
    eventCheers: localCheers,
  };
}

export async function submitGameScore(params: {
  currentUser: AuthUser | null;
  courseId: string;
  holeCount: 9 | 18;
  score: number;
  toPar: number;
  birdies: number;
  pars: number;
}): Promise<{ entry: GamePbEntry; isNewPb: boolean; scope: 'cloud' | 'local' }> {
  const token = getStoredToken();
  const guestId = getOrCreateGuestBrowserId();

  // Try cloud RPC first when Supabase is configured
  if (STORAGE_MODE === 'supabase') {
    try {
      const res = await supabaseRpc<{ isNewPb: boolean; entry: GamePbEntry }>(
        'kl_submit_game_score',
        {
          // Older RPCs leave the user record uninitialized for a null token.
          // A non-session marker selects the guest branch on both versions.
          p_token: token || 'guest:no-session',
          p_guest_id: guestId,
          p_course_id: params.courseId,
          p_hole_count: params.holeCount,
          p_score: params.score,
          p_to_par: params.toPar,
          p_birdies: params.birdies,
          p_pars: params.pars,
        },
      );
      // Also mirror into local storage so UI updates instantly
      const localList = readJson<GamePbEntry[]>(LOCAL_GAME_PBS_KEY, []);
      const filtered = localList.filter((item) => item.id !== res.entry.id);
      writeJson(LOCAL_GAME_PBS_KEY, [...filtered, res.entry]);
      return { entry: res.entry, isNewPb: res.isNewPb, scope: 'cloud' };
    } catch {
      // Gracefully fall back to local persistence if upgrade_game_pb.sql hasn't been executed yet
    }
  }

  // Local fallback with exact same naming rules:
  // 7 squad members -> ADX/JHM/JMH/CSL/CLT/LMZ/LJ
  // registered non-squad -> username
  // guest -> 访客1, 访客2, 访客3...
  let playerKey: string;
  let playerType: GamePbPlayerType;
  let displayName: string;

  if (params.currentUser) {
    if (params.currentUser.squadMemberId) {
      playerKey = `squad:${params.currentUser.squadMemberId}`;
      playerType = 'squad';
      displayName = params.currentUser.squadMemberId.toUpperCase();
    } else {
      playerKey = `user:${params.currentUser.id}`;
      playerType = 'registered';
      displayName = params.currentUser.username;
    }
  } else {
    const guestNum = getLocalGuestNumber(guestId);
    playerKey = `guest:${guestId}`;
    playerType = 'guest';
    displayName = `访客${guestNum}`;
  }

  const rowId = `${params.courseId}:${params.holeCount}:${playerKey}`;
  const existingList = readJson<GamePbEntry[]>(LOCAL_GAME_PBS_KEY, []);
  const prev = existingList.find((item) => item.id === rowId);
  const nowIso = new Date().toISOString();

  let isNewPb = false;
  let entry: GamePbEntry;

  if (!prev) {
    isNewPb = true;
    entry = {
      id: rowId,
      courseId: params.courseId,
      holeCount: params.holeCount,
      playerKey,
      playerType,
      displayName,
      bestScore: params.score,
      toPar: params.toPar,
      birdies: params.birdies,
      pars: params.pars,
      roundsPlayed: 1,
      updatedAt: nowIso,
    };
  } else if (params.score < prev.bestScore) {
    isNewPb = true;
    entry = {
      ...prev,
      displayName,
      bestScore: params.score,
      toPar: params.toPar,
      birdies: params.birdies,
      pars: params.pars,
      roundsPlayed: prev.roundsPlayed + 1,
      updatedAt: nowIso,
    };
  } else {
    entry = {
      ...prev,
      displayName,
      roundsPlayed: prev.roundsPlayed + 1,
    };
  }

  const nextList = [...existingList.filter((item) => item.id !== rowId), entry];
  writeJson(LOCAL_GAME_PBS_KEY, nextList);
  return { entry, isNewPb, scope: 'local' };
}

export async function saveMemberAvatar(
  targetMemberId: CoreMemberId,
  avatar: Record<string, string>,
): Promise<'cloud' | 'local'> {
  // Always persist locally for instant UI responsiveness
  const localMap = readJson<Record<string, Record<string, string>>>(LOCAL_AVATARS_KEY, {});
  localMap[targetMemberId] = avatar;
  writeJson(LOCAL_AVATARS_KEY, localMap);

  const localBags = readJson<Record<string, Record<string, unknown>>>(LOCAL_BAGS_KEY, {});
  const existingBag =
    (cachedMemberBlobs[targetMemberId]?._bag as Record<string, unknown> | undefined) ??
    localBags[targetMemberId];
  const mergedBlob: Record<string, unknown> = existingBag
    ? { ...avatar, _bag: existingBag }
    : { ...avatar };
  cachedMemberBlobs[targetMemberId] = mergedBlob;

  const token = getStoredToken();
  if (STORAGE_MODE === 'supabase' && token) {
    try {
      await supabaseRpc('kl_save_avatar', {
        p_token: token,
        p_avatar: mergedBlob,
        p_target_member_id: targetMemberId,
      });
      return 'cloud';
    } catch {
      return 'local';
    }
  }
  return 'local';
}

export async function saveMemberBag(
  targetMemberId: CoreMemberId,
  bag: Record<string, unknown>,
): Promise<'cloud' | 'local'> {
  // Always persist locally first for instant responsiveness
  const localBags = readJson<Record<string, Record<string, unknown>>>(LOCAL_BAGS_KEY, {});
  localBags[targetMemberId] = bag;
  writeJson(LOCAL_BAGS_KEY, localBags);

  const localAvatars = readJson<Record<string, Record<string, string>>>(LOCAL_AVATARS_KEY, {});
  const prevBlob = cachedMemberBlobs[targetMemberId] ?? localAvatars[targetMemberId] ?? {};
  const mergedBlob: Record<string, unknown> = {
    ...prevBlob,
    _bag: bag,
  };
  cachedMemberBlobs[targetMemberId] = mergedBlob;

  const token = getStoredToken();
  if (STORAGE_MODE === 'supabase' && token) {
    try {
      await supabaseRpc('kl_save_avatar', {
        p_token: token,
        p_avatar: mergedBlob,
        p_target_member_id: targetMemberId,
      });
      return 'cloud';
    } catch {
      return 'local';
    }
  }
  return 'local';
}

export async function restoreSession(): Promise<AuthUser | null> {
  const token = getStoredToken();
  if (!token) return null;

  if (STORAGE_MODE === 'supabase') {
    try {
      const user = await supabaseRpc<AuthUser | null>('kl_whoami', { p_token: token });
      if (!user) setStoredToken(null);
      return user;
    } catch {
      return null;
    }
  }

  const users = readJson<LocalUserRecord[]>(LOCAL_USERS_KEY, []);
  const matched = users.find((u) => u.id === token);
  if (!matched) {
    setStoredToken(null);
    return null;
  }
  return {
    id: matched.id,
    username: matched.username,
    squadMemberId: matched.squadMemberId,
    createdAt: matched.createdAt,
  };
}

export async function registerUser(
  username: string,
  password: string,
  squadMemberId: CoreMemberId | null,
): Promise<AuthUser> {
  const cleanName = username.trim();
  if (cleanName.length < 2 || cleanName.length > 24) {
    throw new Error('用户名长度需在 2 到 24 个字符之间');
  }
  if (password.length < 4) {
    throw new Error('密码至少需要 4 位字符');
  }

  if (STORAGE_MODE === 'supabase') {
    const res = await supabaseRpc<{ token: string; user: AuthUser }>('kl_register', {
      p_username: cleanName,
      p_password: password,
      p_squad_member_id: squadMemberId,
    });
    setStoredToken(res.token);
    return res.user;
  }

  const users = readJson<LocalUserRecord[]>(LOCAL_USERS_KEY, []);
  const lower = cleanName.toLowerCase();
  if (users.some((u) => u.usernameLower === lower)) {
    throw new Error('该用户名已被注册，请换一个或直接登录');
  }
  if (squadMemberId && users.some((u) => u.squadMemberId === squadMemberId)) {
    throw new Error('该球友身份已被其他账号认领，请刷新列表重新选择');
  }

  const passwordHash = await hashPasswordLocal(password);
  const newUser: LocalUserRecord = {
    id: `local-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    username: cleanName,
    usernameLower: lower,
    passwordHash,
    squadMemberId,
    createdAt: new Date().toISOString(),
  };

  writeJson(LOCAL_USERS_KEY, [...users, newUser]);
  setStoredToken(newUser.id);
  return {
    id: newUser.id,
    username: newUser.username,
    squadMemberId: newUser.squadMemberId,
    createdAt: newUser.createdAt,
  };
}

export async function loginUser(username: string, password: string): Promise<AuthUser> {
  const cleanName = username.trim();
  if (!cleanName || !password) {
    throw new Error('请输入用户名和密码');
  }

  if (STORAGE_MODE === 'supabase') {
    const res = await supabaseRpc<{ token: string; user: AuthUser }>('kl_login', {
      p_username: cleanName,
      p_password: password,
    });
    setStoredToken(res.token);
    return res.user;
  }

  const users = readJson<LocalUserRecord[]>(LOCAL_USERS_KEY, []);
  const hash = await hashPasswordLocal(password);
  const matched = users.find(
    (u) => u.usernameLower === cleanName.toLowerCase() && u.passwordHash === hash,
  );
  if (!matched) {
    throw new Error('用户名或密码错误');
  }

  setStoredToken(matched.id);
  return {
    id: matched.id,
    username: matched.username,
    squadMemberId: matched.squadMemberId,
    createdAt: matched.createdAt,
  };
}

export async function logoutUser(): Promise<void> {
  const token = getStoredToken();
  setStoredToken(null);
  if (STORAGE_MODE === 'supabase' && token) {
    try {
      await supabaseRpc<void>('kl_logout', { p_token: token });
    } catch {
      // ignore network errors on logout
    }
  }
}

export async function saveMemberProfile(
  targetMemberId: CoreMemberId,
  pb: number,
  target: number,
  motto: string,
): Promise<MemberStatOverride> {
  const token = getStoredToken();
  if (!token) throw new Error('请先登录');

  const safePb = Math.max(55, Math.min(180, Math.round(pb)));
  const safeTarget = Math.max(55, Math.min(180, Math.round(target)));

  if (STORAGE_MODE === 'supabase') {
    return supabaseRpc<MemberStatOverride>('kl_update_member_profile', {
      p_token: token,
      p_pb: safePb,
      p_target: safeTarget,
      p_motto: motto.trim(),
      p_target_member_id: targetMemberId,
    });
  }

  const stats = readJson<Record<string, MemberStatOverride>>(LOCAL_STATS_KEY, {});
  const updated: MemberStatOverride = {
    memberId: targetMemberId,
    pb: safePb,
    target: safeTarget,
    motto: motto.trim(),
  };
  stats[targetMemberId] = updated;
  writeJson(LOCAL_STATS_KEY, stats);
  return updated;
}

export type HoleSlot = [string, string, string];
export type HoleRow = {
  player: string;
  strokes: (number|null)[];
  revision: number;
  submitted: (number|null)[] | null;
  roundId: string | null;
};
export type HoleChange = {index:number; before:number|null; value:number|null};

export async function liveHoles(token:string, day:string, slot:HoleSlot, changes:HoleChange[], signal:AbortSignal) {
  if (!token || token !== getStoredToken()) throw new Error('请重新登录');
  const rows = await supabaseRpc<HoleRow[]>('kl_hole_scores_rpc', {
    p_token:token, p_day:day, p_slot:slot, p_action:changes.length ? 'patch' : 'list', p_data:changes,
  },signal);
  if (token !== getStoredToken() || !Array.isArray(rows)) throw new Error('请重新登录');
  return rows;
}

export type RoundHoleHistoryEntry = {
  roundId: string;
  player: string;
  course: string;
  strokes: number[];
};

export async function getRoundHoleHistory(roundIds?: string[]): Promise<Record<string, number[]>> {
  if (STORAGE_MODE !== 'supabase') return {};
  const token = getStoredToken();
  if (!token) return {};
  try {
    const rows = await supabaseRpc<RoundHoleHistoryEntry[]>('kl_round_hole_scores', {
      p_token: token,
      p_round_ids: roundIds && roundIds.length > 0 ? roundIds : null,
    });
    if (!Array.isArray(rows)) return {};
    const map: Record<string, number[]> = {};
    for (const row of rows) {
      if (
        row &&
        typeof row.roundId === 'string' &&
        row.roundId &&
        Array.isArray(row.strokes) &&
        row.strokes.length === 18 &&
        row.strokes.every((v) => typeof v === 'number' && Number.isInteger(v) && v >= 1)
      ) {
        map[row.roundId] = row.strokes;
      }
    }
    return map;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (/PGRST202|Could not find the function|kl_round_hole_scores/i.test(msg)) {
      return {};
    }
    throw err;
  }
}

export async function saveMemberRound(
  targetMemberId: CoreMemberId,
  input: {
    id?: string;
    date: string;
    course: string;
    front9: number;
    back9: number;
    pars: number;
    birdies: number;
    putts: number;
    note: string;
    live?: {slot:HoleSlot; strokes:(number|null)[]; token:string};
  },
): Promise<RoundRecord> {
  const token = getStoredToken();
  if (!token) throw new Error('请先登录');

  const f9 = Math.max(25, Math.min(95, Math.round(input.front9)));
  const b9 = Math.max(25, Math.min(95, Math.round(input.back9)));

  if (STORAGE_MODE === 'supabase') {
    if (input.live) {
      if (token !== input.live.token) throw new Error('请重新登录');
      return supabaseRpc<RoundRecord>('kl_hole_scores_rpc', {
        p_token:token, p_day:input.date, p_slot:input.live.slot, p_action:'submit',
        p_data:{id:input.id, strokes:input.live.strokes, front9:f9, back9:b9, putts:input.putts, note:input.note.trim()},
      });
    }
    return supabaseRpc<RoundRecord>('kl_upsert_round', {
      p_token: token,
      p_id: input.id || '',
      p_date: input.date,
      p_course: input.course.trim() || 'Bukit Jalil',
      p_front9: f9,
      p_back9: b9,
      p_pars: Math.max(0, Math.min(18, Math.round(input.pars))),
      p_birdies: Math.max(0, Math.min(18, Math.round(input.birdies))),
      p_putts: Math.max(12, Math.min(72, Math.round(input.putts))),
      p_note: input.note.trim(),
      p_target_member_id: targetMemberId,
    });
  }

  const rounds = readJson<RoundRecord[]>(LOCAL_ROUNDS_KEY, []);
  const record: RoundRecord = {
    id: input.id || `r-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    playerId: targetMemberId,
    date: input.date,
    course: input.course.trim() || 'Bukit Jalil',
    score: f9 + b9,
    front9: f9,
    back9: b9,
    pars: Math.max(0, Math.min(18, Math.round(input.pars))),
    birdies: Math.max(0, Math.min(18, Math.round(input.birdies))),
    putts: Math.max(12, Math.min(72, Math.round(input.putts))),
    note: input.note.trim() || '18 洞实战记录',
  };

  const idx = rounds.findIndex((r) => r.id === record.id);
  const next = idx >= 0 ? rounds.map((r, i) => (i === idx ? record : r)) : [...rounds, record];
  writeJson(LOCAL_ROUNDS_KEY, next);
  return record;
}

export async function removeMemberRound(callerMemberId: CoreMemberId, roundId: string): Promise<void> {
  const token = getStoredToken();
  if (!token) throw new Error('请先登录');

  if (STORAGE_MODE === 'supabase') {
    await supabaseRpc<void>('kl_delete_round', {
      p_token: token,
      p_id: roundId,
    });
    return;
  }

  const rounds = readJson<RoundRecord[]>(LOCAL_ROUNDS_KEY, []);
  writeJson(
    LOCAL_ROUNDS_KEY,
    callerMemberId === 'jmh'
      ? rounds.filter((r) => r.id !== roundId)
      : rounds.filter((r) => !(r.id === roundId && r.playerId === callerMemberId)),
  );
}

// ============================================================================
// Admin-Only User Management (exclusively for JMH)
// ============================================================================

export async function adminListUsers(): Promise<AuthUser[]> {
  const token = getStoredToken();
  if (!token) throw new Error('请先登录');

  if (STORAGE_MODE === 'supabase') {
    return supabaseRpc<AuthUser[]>('kl_admin_list_users', { p_token: token });
  }

  const users = readJson<LocalUserRecord[]>(LOCAL_USERS_KEY, []);
  const caller = users.find((u) => u.id === token);
  if (caller?.squadMemberId !== 'jmh') {
    throw new Error('无权访问用户管理（仅 JMH 管理员可查看）');
  }
  return [...users]
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map((u) => ({
      id: u.id,
      username: u.username,
      squadMemberId: u.squadMemberId,
      createdAt: u.createdAt,
    }));
}

export async function adminSetUserMember(
  userId: string,
  squadMemberId: CoreMemberId | null,
): Promise<AuthUser> {
  const token = getStoredToken();
  if (!token) throw new Error('请先登录');

  if (STORAGE_MODE === 'supabase') {
    return supabaseRpc<AuthUser>('kl_admin_set_user_member', {
      p_token: token,
      p_user_id: userId,
      p_squad_member_id: squadMemberId,
    });
  }

  const users = readJson<LocalUserRecord[]>(LOCAL_USERS_KEY, []);
  const caller = users.find((u) => u.id === token);
  if (caller?.squadMemberId !== 'jmh') {
    throw new Error('无权修改用户认领状态');
  }
  const target = users.find((u) => u.id === userId);
  if (!target) throw new Error('目标用户不存在');
  if (target.squadMemberId === 'jmh') {
    throw new Error('不能取消或更改 JMH 本人的身份绑定');
  }
  if (squadMemberId && users.some((u) => u.squadMemberId === squadMemberId && u.id !== userId)) {
    throw new Error('该球友身份已被其他账号占用，请先取消原账号认领');
  }
  const next = users.map((u) => (u.id === userId ? { ...u, squadMemberId } : u));
  writeJson(LOCAL_USERS_KEY, next);
  return {
    id: target.id,
    username: target.username,
    squadMemberId,
    createdAt: target.createdAt,
  };
}

export async function adminDeleteUser(userId: string): Promise<void> {
  const token = getStoredToken();
  if (!token) throw new Error('请先登录');

  if (STORAGE_MODE === 'supabase') {
    await supabaseRpc<void>('kl_admin_delete_user', {
      p_token: token,
      p_user_id: userId,
    });
    return;
  }

  const users = readJson<LocalUserRecord[]>(LOCAL_USERS_KEY, []);
  const caller = users.find((u) => u.id === token);
  if (caller?.squadMemberId !== 'jmh') {
    throw new Error('无权删除用户');
  }
  const target = users.find((u) => u.id === userId);
  if (!target) throw new Error('目标用户不存在');
  if (target.squadMemberId === 'jmh') {
    throw new Error('不能删除 JMH 管理员本人账号');
  }
  writeJson(
    LOCAL_USERS_KEY,
    users.filter((u) => u.id !== userId),
  );
}

export async function adminResetUserPassword(userId: string, newPassword: string): Promise<void> {
  const token = getStoredToken();
  if (!token) throw new Error('请先登录');
  if (newPassword.length < 4) {
    throw new Error('新密码至少需要 4 位字符');
  }

  if (STORAGE_MODE === 'supabase') {
    await supabaseRpc<void>('kl_admin_reset_password', {
      p_token: token,
      p_user_id: userId,
      p_new_password: newPassword,
    });
    return;
  }

  const users = readJson<LocalUserRecord[]>(LOCAL_USERS_KEY, []);
  const caller = users.find((u) => u.id === token);
  if (caller?.squadMemberId !== 'jmh') {
    throw new Error('无权重置用户密码');
  }
  const hash = await hashPasswordLocal(newPassword);
  writeJson(
    LOCAL_USERS_KEY,
    users.map((u) => (u.id === userId ? { ...u, passwordHash: hash } : u)),
  );
}

// ============================================================================
// Weekly Saturday Booking RSVP & JMH Auto-Edit Queue
// ============================================================================

function upsertLocalBooking(
  playDate: string,
  updater: (prev: WeeklyBookingRecord) => WeeklyBookingRecord,
): WeeklyBookingRecord {
  const list = readJson<WeeklyBookingRecord[]>(LOCAL_BOOKINGS_KEY, []);
  const existing = list.find((item) => item.playDate === playDate);
  const baseline: WeeklyBookingRecord = existing ?? {
    playDate,
    courseName: 'Bukit Jalil',
    bookingId: '',
    teeTime: '',
    teeBox: '',
    sessionName: 'Morning',
    pax: 3,
    requireBuggy: false,
    signups: {},
    selectedPartners: [],
    editStatus: 'idle',
    editMessage: '',
    syncedPlayers: [],
  };
  const nextItem = updater(baseline);
  const nextList = [nextItem, ...list.filter((item) => item.playDate !== playDate)].sort((a, b) =>
    b.playDate.localeCompare(a.playDate),
  );
  writeJson(LOCAL_BOOKINGS_KEY, nextList);
  return nextItem;
}

export async function saveBookingRsvp(
  playDate: string,
  status: BookingRsvpStatus,
  note = '',
  targetMemberId?: CoreMemberId,
): Promise<void> {
  const token = getStoredToken();
  if (!token) throw new Error('请先使用 7 位核心球友账号登录');

  if (STORAGE_MODE === 'supabase') {
    await supabaseRpc('kl_booking_rsvp', {
      p_token: token,
      p_play_date: playDate,
      p_status: status,
      p_note: note.trim(),
      p_target_member_id: targetMemberId ?? null,
    });
    return;
  }

  const users = readJson<LocalUserRecord[]>(LOCAL_USERS_KEY, []);
  const caller = users.find((u) => u.id === token)?.squadMemberId ?? null;
  if (!caller) throw new Error('仅 7 位核心球友登录后可报名');
  const target = targetMemberId ?? caller;
  if (target !== caller && caller !== 'jmh') {
    throw new Error('只能修改自己的报名状态');
  }
  upsertLocalBooking(playDate, (prev) => ({
    ...prev,
    signups: {
      ...prev.signups,
      [target]: {
        status,
        note: note.trim().slice(0, 60),
        updatedAt: new Date().toISOString(),
      },
    },
    updatedAt: new Date().toISOString(),
  }));
}

export async function adminSubmitBookingEdit(params: {
  playDate: string;
  selectedPartners: CoreMemberId[];
  bookingId?: string;
  requireBuggy?: boolean;
  manualOnly?: boolean;
}): Promise<void> {
  const token = getStoredToken();
  if (!token) throw new Error('请先登录');

  const isManualOnly = Boolean(params.manualOnly);
  const uniquePartners = isManualOnly
    ? Array.from(new Set(params.selectedPartners))
    : Array.from(new Set(params.selectedPartners)).filter((id) => id !== 'jmh');

  if (isManualOnly) {
    if (uniquePartners.length < 1 || uniquePartners.length > 4) {
      throw new Error('外部订场模式请从 7 位核心球友中勾选 1 到 4 位上场球友');
    }
  } else if (uniquePartners.length < 1 || uniquePartners.length > 3) {
    throw new Error('请勾选 1 到 3 位同组球友（不含主订人 JMH）');
  }

  if (STORAGE_MODE === 'supabase') {
    const payload: Record<string, unknown> = {
      p_token: token,
      p_play_date: params.playDate,
      p_selected_partners: uniquePartners,
      p_booking_id: params.bookingId?.trim() || null,
      p_require_buggy: Boolean(params.requireBuggy),
    };
    if (params.manualOnly !== undefined) {
      payload.p_manual_only = isManualOnly;
    }
    try {
      await supabaseRpc('kl_admin_submit_booking_edit', payload);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (isManualOnly && /PGRST202|Could not find the function|kl_admin_submit_booking_edit/i.test(msg)) {
        throw new Error('云端数据库尚未升级外部订场功能，请先在 Supabase SQL Editor 执行 supabase/upgrade_manual_booking.sql。');
      }
      if (!isManualOnly && params.manualOnly !== undefined && /PGRST202|Could not find the function/i.test(msg)) {
        delete payload.p_manual_only;
        await supabaseRpc('kl_admin_submit_booking_edit', payload);
        return;
      }
      throw err;
    }
    return;
  }

  upsertLocalBooking(params.playDate, (prev) => ({
    ...prev,
    bookingId: params.bookingId?.trim() || prev.bookingId,
    requireBuggy: Boolean(params.requireBuggy),
    manualOnly: isManualOnly,
    selectedPartners: uniquePartners,
    pax: isManualOnly ? uniquePartners.length : 1 + uniquePartners.length,
    syncedPlayers: isManualOnly
      ? uniquePartners.map((id, idx) => ({
          counter: idx + 1,
          guestType: 'Member',
          name: id.toUpperCase(),
          squadMemberId: id,
        }))
      : prev.syncedPlayers,
    editStatus: isManualOnly ? 'synced' : 'pending',
    editRequestedAt: new Date().toISOString(),
    editCompletedAt: isManualOnly ? new Date().toISOString() : null,
    editMessage: isManualOnly
      ? `✅ 已登记本场名单（外部订场 · 仅网站展示）：${uniquePartners.map((id) => id.toUpperCase()).join(' / ')}`
      : '已保存本场阵容（本机演示模式）',
    updatedAt: new Date().toISOString(),
  }));
}

export async function adminUpdateBookingMeta(params: {
  playDate: string;
  bookingId: string;
  teeTime: string;
  teeBox: string;
  sessionName?: string;
  courseName?: string;
  requireBuggy?: boolean;
  manualOnly?: boolean;
}): Promise<void> {
  const token = getStoredToken();
  if (!token) throw new Error('请先登录');

  if (STORAGE_MODE === 'supabase') {
    const payload: Record<string, unknown> = {
      p_token: token,
      p_play_date: params.playDate,
      p_booking_id: params.bookingId.trim(),
      p_tee_time: params.teeTime.trim(),
      p_tee_box: params.teeBox.trim(),
      p_session_name: params.sessionName?.trim() || 'Morning',
      p_course_name: params.courseName?.trim() || 'Bukit Jalil',
      p_require_buggy: Boolean(params.requireBuggy),
    };
    if (params.manualOnly !== undefined) {
      payload.p_manual_only = Boolean(params.manualOnly);
    }
    try {
      await supabaseRpc('kl_admin_update_booking_meta', payload);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (params.manualOnly && /PGRST202|Could not find the function|kl_admin_update_booking_meta/i.test(msg)) {
        throw new Error('云端数据库尚未升级外部订场功能，请先在 Supabase SQL Editor 执行 supabase/upgrade_manual_booking.sql。');
      }
      if (!params.manualOnly && params.manualOnly !== undefined && /PGRST202|Could not find the function/i.test(msg)) {
        delete payload.p_manual_only;
        await supabaseRpc('kl_admin_update_booking_meta', payload);
        return;
      }
      throw err;
    }
    return;
  }

  upsertLocalBooking(params.playDate, (prev) => {
    const nextManual = params.manualOnly ?? Boolean(prev.manualOnly);
    const modeChanged = Boolean(prev.manualOnly) !== nextManual;
    const clearQueue = modeChanged || (nextManual && ['pending', 'running', 'failed'].includes(prev.editStatus));
    return {
      ...prev,
      bookingId: params.bookingId.trim(),
      teeTime: params.teeTime.trim(),
      teeBox: params.teeBox.trim(),
      sessionName: params.sessionName?.trim() || 'Morning',
      courseName: params.courseName?.trim() || 'Bukit Jalil',
      requireBuggy: Boolean(params.requireBuggy),
      manualOnly: nextManual,
      selectedPartners: modeChanged ? [] : prev.selectedPartners,
      syncedPlayers: modeChanged ? [] : prev.syncedPlayers,
      editStatus: clearQueue ? 'idle' : prev.editStatus,
      editCompletedAt: clearQueue ? null : prev.editCompletedAt,
      editMessage: clearQueue ? '' : prev.editMessage,
      updatedAt: new Date().toISOString(),
    };
  });
}

export async function adminCancelBookingEdit(playDate: string): Promise<void> {
  const token = getStoredToken();
  if (!token) throw new Error('请先登录');

  if (STORAGE_MODE === 'supabase') {
    await supabaseRpc('kl_admin_cancel_booking_edit', {
      p_token: token,
      p_play_date: playDate,
    });
    return;
  }

  upsertLocalBooking(playDate, (prev) => ({
    ...prev,
    editStatus: 'idle',
    editMessage: '',
    updatedAt: new Date().toISOString(),
  }));
}

// ============================================================================
// Bukit Jalil Masters 2026 — Registration & Anonymous Voting
// ============================================================================

export async function saveMastersRsvp(
  status: BookingRsvpStatus,
  note = '',
  targetMemberId?: CoreMemberId,
): Promise<void> {
  const token = getStoredToken();
  if (!token) throw new Error('请先使用 7 位核心球友账号登录');

  if (STORAGE_MODE === 'supabase') {
    await supabaseRpc('kl_masters_rsvp', {
      p_token: token,
      p_status: status,
      p_note: note.trim(),
      p_target_member_id: targetMemberId ?? null,
    });
    return;
  }

  const users = readJson<LocalUserRecord[]>(LOCAL_USERS_KEY, []);
  const caller = users.find((u) => u.id === token)?.squadMemberId ?? null;
  if (!caller) throw new Error('仅 7 位核心球友登录后可报名');
  const target = targetMemberId ?? caller;
  if (target !== caller && caller !== 'jmh') {
    throw new Error('只能修改自己的参赛状态');
  }
  const signups = readJson<MastersPublicState['signups']>(LOCAL_MASTERS_SIGNUPS_KEY, {});
  signups[target] = {
    status,
    note: note.trim().slice(0, 60),
    updatedAt: new Date().toISOString(),
  };
  writeJson(LOCAL_MASTERS_SIGNUPS_KEY, signups);

  // Keep local bets & cheers consistent when switching participation status
  const bets = readJson<MastersBetEntry[]>(LOCAL_MASTERS_BETS_KEY, []);
  const nextBets = bets.filter((b) => {
    if (status !== 'out' && b.bettorMemberId === target) return false;
    if (status === 'out' && b.targetMemberId === target) return false;
    return true;
  });
  if (nextBets.length !== bets.length) {
    writeJson(LOCAL_MASTERS_BETS_KEY, nextBets);
  }
  if (status !== 'out') {
    const cheers = readJson<EventCheerEntry[]>(LOCAL_EVENT_CHEERS_KEY, []);
    const targetUserIds = new Set(
      users.filter((u) => u.squadMemberId === target).map((u) => u.id),
    );
    const nextCheers = cheers.filter(
      (c) => !(c.eventKey === 'masters-2026' && targetUserIds.has(c.userId)),
    );
    if (nextCheers.length !== cheers.length) {
      writeJson(LOCAL_EVENT_CHEERS_KEY, nextCheers);
    }
  }
}

export async function fetchMyMastersBallot(): Promise<MastersBallot | null> {
  const token = getStoredToken();
  if (!token) return null;

  if (STORAGE_MODE === 'supabase') {
    try {
      return await supabaseRpc<MastersBallot | null>('kl_masters_get_my_ballot', {
        p_token: token,
      });
    } catch {
      return null;
    }
  }

  const users = readJson<LocalUserRecord[]>(LOCAL_USERS_KEY, []);
  const caller = users.find((u) => u.id === token)?.squadMemberId ?? null;
  if (!caller) return null;
  const ballots = readJson<Record<string, MastersBallot>>(LOCAL_MASTERS_BALLOTS_KEY, {});
  return ballots[caller] ?? null;
}

export async function submitMastersBallot(ballot: MastersBallot): Promise<MastersBallot> {
  const token = getStoredToken();
  if (!token) throw new Error('请先使用 7 位核心球友账号登录后再投票');

  if (STORAGE_MODE === 'supabase') {
    const res = await supabaseRpc<{ myBallot: MastersBallot }>('kl_masters_submit_ballot', {
      p_token: token,
      p_dates: ballot.dates,
      p_formats: ballot.formats,
      p_handicaps: ballot.handicaps,
      p_pairing_strategy: ballot.pairingStrategy,
      p_preferred_pairs: ballot.preferredPairs,
    });
    return res.myBallot;
  }

  const users = readJson<LocalUserRecord[]>(LOCAL_USERS_KEY, []);
  const caller = users.find((u) => u.id === token)?.squadMemberId ?? null;
  if (!caller) throw new Error('仅 7 位核心球友登录后可投票');
  const lockInfo = computeMastersLockInfo(buildLocalMastersState());
  if (lockInfo.isLocked) {
    throw new Error(
      `年终大赛各项选项投票已于开赛前 2 天（${lockInfo.lockDate ?? ''} 00:00 MYT）自动锁定停止！`,
    );
  }
  const signups = readJson<MastersPublicState['signups']>(LOCAL_MASTERS_SIGNUPS_KEY, {});
  if (signups[caller]?.status !== 'in') {
    throw new Error('请先点击「确认参赛」报名后，再参与匿名投票');
  }
  if (!isMastersBallotComplete(ballot)) {
    const missing = getMastersBallotMissingSummary(ballot);
    if (missing.missingHandicapsCount > 0) {
      throw new Error(
        '「个人赛 7 人让杆」为必投项，请投满全部 6 位待投球友（JHM/JMH/CSL/CLT/LMZ/LJ）后再提交',
      );
    }
    if (missing.missingPairingStrategy) {
      throw new Error('请先选择 1 种「双轨赛 3 人受罚玩法」（方案一或方案三）后再提交');
    }
    throw new Error('请完成全部必投项后再提交选票');
  }
  const ballots = readJson<Record<string, MastersBallot>>(LOCAL_MASTERS_BALLOTS_KEY, {});
  const saved: MastersBallot = {
    ...ballot,
    updatedAt: new Date().toISOString(),
  };
  ballots[caller] = saved;
  writeJson(LOCAL_MASTERS_BALLOTS_KEY, ballots);
  return saved;
}

export async function saveMastersConfig(
  config: Omit<MastersConfig, 'updatedAt'>,
): Promise<MastersPublicState | void> {
  const token = getStoredToken();
  if (!token) throw new Error('请先使用 JMH 管理员账号登录');

  if (STORAGE_MODE === 'supabase') {
    return supabaseRpc<MastersPublicState>('kl_masters_save_config', {
      p_token: token,
      p_final_date: config.finalDate,
      p_final_format: config.finalFormat,
      p_final_handicaps: { ...config.finalHandicaps, adx: 0 },
      p_teams: config.teams,
      p_rules_locked: config.rulesLocked,
    });
  }

  const users = readJson<LocalUserRecord[]>(LOCAL_USERS_KEY, []);
  const caller = users.find((u) => u.id === token)?.squadMemberId ?? null;
  if (caller !== 'jmh') throw new Error('仅 JMH 管理员可维护决赛规则与分组');
  const saved: MastersConfig = {
    ...config,
    finalHandicaps: { ...config.finalHandicaps, adx: 0 },
    updatedAt: new Date().toISOString(),
  };
  writeJson(LOCAL_MASTERS_CONFIG_KEY, saved);
  return buildLocalMastersState();
}

// Personal cards stay in the editor, never in the shared application state.
export async function getMyMastersScore(): Promise<MastersScoreEntry | null> {
  const token = getStoredToken();
  if (!token) throw new Error('请重新登录后查看自己的成绩卡。');
  if (STORAGE_MODE === 'supabase') {
    return supabaseRpc<MastersScoreEntry | null>('kl_masters_my_score', { p_token: token });
  }
  const caller = readJson<LocalUserRecord[]>(LOCAL_USERS_KEY, []).find((u) => u.id === token)?.squadMemberId;
  return readJson<MastersScoreEntry[]>(LOCAL_MASTERS_SCORES_KEY, []).find((s) => s.memberId === caller) ?? null;
}

function authorizeLocalCard(caller: CoreMemberId, target: CoreMemberId, removing: boolean) {
  if (target !== caller && caller !== 'jmh') throw new Error('无权操作这张成绩卡');
  const scores = readJson<MastersScoreEntry[]>(LOCAL_MASTERS_SCORES_KEY, []);
  const ready = publicCards(scores).scores.length > 0;
  const submitted = scores.some((s) => s.memberId === target);
  if (ready && (removing || (caller !== 'jmh' && (target !== 'lj' || submitted)))) {
    throw new Error('成绩已公布并锁定，仅 JMH 可更正，不能删除');
  }
  if (!ready && target !== caller && (submitted || removing)) {
    throw new Error('交齐前仅可代录尚未提交的成绩，已交卡由本人修改');
  }
  return scores;
}

export async function upsertMastersScore(input: {
  front9: number;
  back9: number;
  pars?: number;
  birdies?: number;
  bonusPoints?: number;
  note?: string;
  targetMemberId?: CoreMemberId;
}): Promise<MastersPublicState | void> {
  const token = getStoredToken();
  if (!token) throw new Error('请先使用 7 位核心球友账号登录');

  const f9 = Math.max(25, Math.min(95, Math.round(input.front9)));
  const b9 = Math.max(25, Math.min(95, Math.round(input.back9)));
  const pars = Math.max(0, Math.min(18, Math.round(input.pars ?? 0)));
  const birdies = Math.max(0, Math.min(18, Math.round(input.birdies ?? 0)));
  const bonusPoints = Number.isFinite(input.bonusPoints) ? Number(input.bonusPoints) : 0;
  const note = (input.note ?? '').trim().slice(0, 80);

  if (STORAGE_MODE === 'supabase') {
    return supabaseRpc<MastersPublicState>('kl_masters_upsert_score', {
      p_token: token,
      p_front9: f9,
      p_back9: b9,
      p_pars: pars,
      p_birdies: birdies,
      p_bonus_points: bonusPoints,
      p_note: note,
      p_target_member_id: input.targetMemberId ?? null,
    });
  }

  const users = readJson<LocalUserRecord[]>(LOCAL_USERS_KEY, []);
  const caller = users.find((u) => u.id === token)?.squadMemberId ?? null;
  if (!caller) throw new Error('仅 7 位核心球友登录后可录入成绩');
  const target = input.targetMemberId ?? caller;
  const scores = authorizeLocalCard(caller, target, false);
  const nextEntry: MastersScoreEntry = {
    memberId: target,
    front9: f9,
    back9: b9,
    gross: f9 + b9,
    pars,
    birdies,
    bonusPoints,
    note,
    updatedAt: new Date().toISOString(),
  };
  const nextList = [nextEntry, ...scores.filter((s) => s.memberId !== target)];
  writeJson(LOCAL_MASTERS_SCORES_KEY, nextList);
  return buildLocalMastersState();
}

export async function deleteMastersScore(
  targetMemberId?: CoreMemberId,
): Promise<MastersPublicState | void> {
  const token = getStoredToken();
  if (!token) throw new Error('请先登录');

  if (STORAGE_MODE === 'supabase') {
    return supabaseRpc<MastersPublicState>('kl_masters_delete_score', {
      p_token: token,
      p_target_member_id: targetMemberId ?? null,
    });
  }

  const users = readJson<LocalUserRecord[]>(LOCAL_USERS_KEY, []);
  const caller = users.find((u) => u.id === token)?.squadMemberId ?? null;
  if (!caller) throw new Error('仅 7 位核心球友可管理成绩');
  const target = targetMemberId ?? caller;
  const scores = authorizeLocalCard(caller, target, true);
  writeJson(
    LOCAL_MASTERS_SCORES_KEY,
    scores.filter((s) => s.memberId !== target),
  );
  return buildLocalMastersState();
}

// ============================================================================
// Site Page View Tracking & JMH-Only Analytics
// ============================================================================

const TRACKABLE_TABS = new Set([
  'news',
  'rankings',
  'gtour',
  'gear',
  'courses',
  'bukit-jalil',
  'squad',
  'game',
  'sub:china-open',
  'sub:gtour-main',
  'sub:rankings-men',
  'sub:rankings-women',
  'sub:gear-tech',
]);

const lastTrackedByTab = new Map<string, number>();

function detectDeviceType(): 'mobile' | 'tablet' | 'desktop' {
  if (typeof window === 'undefined') return 'desktop';
  const ua = navigator.userAgent || '';
  if (/iPad|Tablet/i.test(ua) || (window.innerWidth >= 768 && window.innerWidth < 1024)) {
    return 'tablet';
  }
  if (/Mobi|Android|iPhone|iPod|MicroMessenger/i.test(ua) || window.innerWidth < 768) {
    return 'mobile';
  }
  return 'desktop';
}

function detectReferrerSource(): string {
  if (typeof window === 'undefined') return 'direct';
  const ua = navigator.userAgent || '';
  if (/MicroMessenger/i.test(ua)) return 'wechat';
  const ref = document.referrer?.trim();
  if (!ref) return 'direct';
  try {
    const url = new URL(ref);
    if (url.hostname === window.location.hostname) return 'direct';
    return url.hostname.slice(0, 60);
  } catch {
    return 'direct';
  }
}

interface LocalPageViewRow {
  id: string;
  tabId: string;
  visitorId: string;
  viewerType: 'squad' | 'registered' | 'guest';
  squadMemberId: CoreMemberId | null;
  viewerLabel: string;
  deviceType: 'mobile' | 'tablet' | 'desktop';
  referrer: string;
  createdAt: string;
}

export async function trackPageView(tabId: string, currentUser: AuthUser | null): Promise<void> {
  if (!TRACKABLE_TABS.has(tabId)) return;
  const now = Date.now();
  const prevTs = lastTrackedByTab.get(tabId) ?? 0;
  if (now - prevTs < 4000) return;
  lastTrackedByTab.set(tabId, now);

  const visitorId = getOrCreateGuestBrowserId();
  const deviceType = detectDeviceType();
  const referrer = detectReferrerSource();
  const token = getStoredToken();

  if (STORAGE_MODE === 'supabase') {
    try {
      await supabaseRpc('kl_track_page_view', {
        p_tab_id: tabId,
        p_visitor_id: visitorId,
        p_token: token ?? null,
        p_device_type: deviceType,
        p_referrer: referrer,
      });
    } catch {
      // Analytics tracking must never disrupt normal browsing
    }
    return;
  }

  const list = readJson<LocalPageViewRow[]>(LOCAL_PAGE_VIEWS_KEY, []);
  const row: LocalPageViewRow = {
    id: `pv-${now}-${Math.random().toString(36).slice(2, 6)}`,
    tabId,
    visitorId,
    viewerType: currentUser?.squadMemberId
      ? 'squad'
      : currentUser
        ? 'registered'
        : 'guest',
    squadMemberId: currentUser?.squadMemberId ?? null,
    viewerLabel: currentUser?.squadMemberId
      ? currentUser.squadMemberId.toUpperCase()
      : currentUser
        ? `@${currentUser.username}`
        : '访客',
    deviceType,
    referrer,
    createdAt: new Date(now).toISOString(),
  };
  writeJson(LOCAL_PAGE_VIEWS_KEY, [row, ...list].slice(0, 500));
}

export async function adminGetAnalytics(
  days = 14,
  excludeJmh = false,
): Promise<SiteAnalyticsSummary> {
  const token = getStoredToken();
  if (!token) throw new Error('请先登录 JMH 管理员账号');

  if (STORAGE_MODE === 'supabase') {
    return supabaseRpc<SiteAnalyticsSummary>('kl_admin_get_analytics', {
      p_token: token,
      p_days: days,
      p_exclude_jmh: excludeJmh,
    });
  }

  const users = readJson<LocalUserRecord[]>(LOCAL_USERS_KEY, []);
  const caller = users.find((u) => u.id === token);
  if (caller?.squadMemberId !== 'jmh') {
    throw new Error('无权访问浏览统计（仅 JMH 管理员可查看）');
  }

  const rawRows = readJson<LocalPageViewRow[]>(LOCAL_PAGE_VIEWS_KEY, []).filter(
    (r) => !excludeJmh || r.squadMemberId !== 'jmh',
  );
  const allRows = rawRows.filter((r) => !r.tabId.startsWith('sub:'));
  const subRowsAll = rawRows.filter((r) => r.tabId.startsWith('sub:'));
  const now = new Date();
  const todayIso = now.toISOString().slice(0, 10);
  const sinceDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (days - 1));
  const sinceIso = sinceDate.toISOString().slice(0, 10);

  const rangeRows = allRows.filter((r) => r.createdAt.slice(0, 10) >= sinceIso);
  const rangeSubRows = subRowsAll.filter((r) => r.createdAt.slice(0, 10) >= sinceIso);
  const todayRows = allRows.filter((r) => r.createdAt.slice(0, 10) === todayIso);

  const dailyMap = new Map<string, { pv: number; uvs: Set<string> }>();
  for (let i = 0; i < days; i++) {
    const d = new Date(sinceDate.getFullYear(), sinceDate.getMonth(), sinceDate.getDate() + i);
    const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    dailyMap.set(iso, { pv: 0, uvs: new Set() });
  }
  const tabMap = new Map<string, { pv: number; uvs: Set<string> }>();
  const subTabMap = new Map<string, { pv: number; uvs: Set<string> }>();
  const byDevice: Record<string, number> = {};
  const byViewerType: Record<string, number> = {};
  const squadMap = new Map<CoreMemberId, { pv: number; days: Set<string>; lastSeenAt: string }>();
  const regMap = new Map<string, { pv: number; days: Set<string>; lastSeenAt: string }>();

  for (const r of rangeRows) {
    const dayKey = r.createdAt.slice(0, 10);
    const dayBucket = dailyMap.get(dayKey);
    if (dayBucket) {
      dayBucket.pv += 1;
      dayBucket.uvs.add(r.visitorId);
    }
    const tb = tabMap.get(r.tabId) ?? { pv: 0, uvs: new Set() };
    tb.pv += 1;
    tb.uvs.add(r.visitorId);
    tabMap.set(r.tabId, tb);

    byDevice[r.deviceType] = (byDevice[r.deviceType] ?? 0) + 1;
    byViewerType[r.viewerType] = (byViewerType[r.viewerType] ?? 0) + 1;

    if (r.squadMemberId) {
      const sb = squadMap.get(r.squadMemberId) ?? { pv: 0, days: new Set(), lastSeenAt: r.createdAt };
      sb.pv += 1;
      sb.days.add(dayKey);
      if (r.createdAt > sb.lastSeenAt) sb.lastSeenAt = r.createdAt;
      squadMap.set(r.squadMemberId, sb);
    } else if (r.viewerType === 'registered') {
      const rb = regMap.get(r.viewerLabel) ?? { pv: 0, days: new Set(), lastSeenAt: r.createdAt };
      rb.pv += 1;
      rb.days.add(dayKey);
      if (r.createdAt > rb.lastSeenAt) rb.lastSeenAt = r.createdAt;
      regMap.set(r.viewerLabel, rb);
    }
  }

  for (const r of rangeSubRows) {
    const sb = subTabMap.get(r.tabId) ?? { pv: 0, uvs: new Set() };
    sb.pv += 1;
    sb.uvs.add(r.visitorId);
    subTabMap.set(r.tabId, sb);
  }

  return {
    days,
    excludeJmh,
    todayPv: todayRows.length,
    todayUv: new Set(todayRows.map((r) => r.visitorId)).size,
    rangePv: rangeRows.length,
    rangeUv: new Set(rangeRows.map((r) => r.visitorId)).size,
    allTimePv: allRows.length,
    allTimeUv: new Set(allRows.map((r) => r.visitorId)).size,
    daily: Array.from(dailyMap.entries()).map(([date, v]) => ({
      date,
      pv: v.pv,
      uv: v.uvs.size,
    })),
    byTab: Array.from(tabMap.entries())
      .map(([tabId, v]) => ({ tabId, pv: v.pv, uv: v.uvs.size }))
      .sort((a, b) => b.pv - a.pv),
    bySubTab: Array.from(subTabMap.entries())
      .map(([tabId, v]) => ({ tabId, pv: v.pv, uv: v.uvs.size }))
      .sort((a, b) => b.pv - a.pv),
    byDevice,
    byViewerType,
    squadActivity: Array.from(squadMap.entries())
      .map(([memberId, v]) => ({
        memberId,
        pv: v.pv,
        daysActive: v.days.size,
        lastSeenAt: v.lastSeenAt,
      }))
      .sort((a, b) => b.pv - a.pv),
    registeredActivity: Array.from(regMap.entries())
      .map(([viewerLabel, v]) => ({
        viewerLabel,
        pv: v.pv,
        daysActive: v.days.size,
        lastSeenAt: v.lastSeenAt,
      }))
      .sort((a, b) => b.pv - a.pv),
    recent: rangeRows.slice(0, 40),
  };
}

function toggleEventCheerLocal(params: {
  currentUser: AuthUser;
  eventKey: string;
  targetMemberId: CoreMemberId;
  message?: string | null;
}): { action: 'added' | 'updated' | 'removed'; eventCheers: EventCheerEntry[]; scope: 'local' } {
  const list = readJson<EventCheerEntry[]>(LOCAL_EVENT_CHEERS_KEY, []);
  const cleanEventKey = params.eventKey.trim().slice(0, 64);
  const existingIdx = list.findIndex(
    (c) =>
      c.eventKey === cleanEventKey &&
      c.targetMemberId === params.targetMemberId &&
      c.userId === params.currentUser.id,
  );
  const hasMessageParam = params.message !== undefined && params.message !== null;
  const cleanMsg = hasMessageParam ? String(params.message).trim().slice(0, 40) : '';
  const nowIso = new Date().toISOString();

  let action: 'added' | 'updated' | 'removed';
  if (existingIdx >= 0) {
    if (!hasMessageParam) {
      list.splice(existingIdx, 1);
      action = 'removed';
    } else {
      list[existingIdx] = {
        ...list[existingIdx],
        username: params.currentUser.username,
        message: cleanMsg,
        updatedAt: nowIso,
      };
      action = 'updated';
    }
  } else {
    list.unshift({
      id: `cheer-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      eventKey: cleanEventKey,
      targetMemberId: params.targetMemberId,
      userId: params.currentUser.id,
      username: params.currentUser.username,
      message: cleanMsg,
      updatedAt: nowIso,
    });
    action = 'added';
  }

  const sorted = [...list]
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .slice(0, 300);
  writeJson(LOCAL_EVENT_CHEERS_KEY, sorted);
  return { action, eventCheers: sorted, scope: 'local' };
}

/**
 * 赛事应援点赞助威（允许：非 7 位核心球友注册账号 + 本场不参加的核心球友）
 * - message 未传 / null：已赞则取消，未赞则新增
 * - message 传入字符串：已赞则更新加油口号，未赞则点赞并附带加油口号
 */
export async function toggleEventCheer(params: {
  currentUser: AuthUser | null;
  eventKey: string;
  targetMemberId: CoreMemberId;
  message?: string | null;
  allowCoreNonParticipant?: boolean;
}): Promise<{
  action: 'added' | 'updated' | 'removed';
  eventCheers: EventCheerEntry[];
  scope: 'cloud' | 'local';
}> {
  if (!params.currentUser) {
    throw new Error('请先登录后再为参赛球友点赞助威');
  }
  if (params.currentUser.squadMemberId !== null) {
    if (params.currentUser.squadMemberId === params.targetMemberId) {
      throw new Error('不能给自己点赞助威，把加油送给参赛队友吧！');
    }
    if (!params.allowCoreNonParticipant) {
      throw new Error('点赞助威仅限非 7 位核心球友，或本场不参加的球友使用！');
    }
  }

  const cleanEventKey = params.eventKey.trim().slice(0, 64);
  if (cleanEventKey.length < 3) {
    throw new Error('无效的赛事标识');
  }

  if (STORAGE_MODE === 'supabase') {
    const token = getStoredToken();
    if (!token) throw new Error('登录状态已失效，请重新登录');
    try {
      const res = await supabaseRpc<{
        action: 'added' | 'updated' | 'removed';
        eventCheers: EventCheerEntry[];
      }>('kl_toggle_event_cheer', {
        p_token: token,
        p_event_key: cleanEventKey,
        p_target_member_id: params.targetMemberId,
        p_message: params.message === undefined ? null : params.message,
      });
      return { ...res, scope: 'cloud' };
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      // If upgrade_cheers.sql has not been executed in Supabase yet, degrade gracefully to local demo storage
      if (
        msg.includes('kl_toggle_event_cheer') &&
        (msg.includes('Could not find') || msg.includes('does not exist') || msg.includes('PGRST202'))
      ) {
        return toggleEventCheerLocal({
          currentUser: params.currentUser,
          eventKey: cleanEventKey,
          targetMemberId: params.targetMemberId,
          message: params.message,
        });
      }
      throw err;
    }
  }

  return toggleEventCheerLocal({
    currentUser: params.currentUser,
    eventKey: cleanEventKey,
    targetMemberId: params.targetMemberId,
    message: params.message,
  });
}

function placeMastersBetLocal(params: {
  currentUser: AuthUser;
  targetMemberId: CoreMemberId;
  joinDinner: boolean;
  note: string;
  mastersState?: MastersPublicState;
}): { bets: MastersBetEntry[]; scope: 'local' } {
  const lockInfo = computeMastersLockInfo(params.mastersState ?? buildLocalMastersState());
  if (lockInfo.isLocked) {
    throw new Error(
      `年终大赛押注已于开赛前 2 天（${lockInfo.lockDate ?? ''} 00:00 MYT）自动锁定停止！`,
    );
  }
  const signups =
    params.mastersState?.signups ??
    readJson<MastersPublicState['signups']>(LOCAL_MASTERS_SIGNUPS_KEY, {});
  if (params.currentUser.squadMemberId !== null) {
    if (params.currentUser.squadMemberId === params.targetMemberId) {
      throw new Error('不能押注自己！');
    }
    if (signups[params.currentUser.squadMemberId]?.status !== 'out') {
      throw new Error('年终大赛押注仅限非 7 位核心球友，或已选择「遗憾缺席」不参赛的核心球友参与');
    }
  }
  if (signups[params.targetMemberId]?.status !== 'in') {
    throw new Error('只能押注已「确认参赛」的年终大赛球友');
  }

  const bets = readJson<MastersBetEntry[]>(LOCAL_MASTERS_BETS_KEY, []);
  const targetTaken = bets.find(
    (b) => b.targetMemberId === params.targetMemberId && b.bettorUserId !== params.currentUser.id,
  );
  if (targetTaken) {
    const label = targetTaken.bettorMemberId
      ? targetTaken.bettorMemberId.toUpperCase()
      : `@${targetTaken.bettorUsername}`;
    throw new Error(
      `${params.targetMemberId.toUpperCase()} 已被 ${label} 抢先押注（每位参赛球友只能被押注 1 次）`,
    );
  }

  const myExisting = bets.find((b) => b.bettorUserId === params.currentUser.id);
  if (myExisting && myExisting.targetMemberId !== params.targetMemberId) {
    throw new Error(
      `你已经押注了 ${myExisting.targetMemberId.toUpperCase()}（每位球友只能押注 1 位参赛球友，如需更换请先取消当前押注）`,
    );
  }

  const nowIso = new Date().toISOString();
  const cleanNote = params.note.trim().slice(0, 40);
  let nextBets: MastersBetEntry[];
  if (myExisting) {
    nextBets = bets.map((b) =>
      b.id === myExisting.id
        ? {
            ...b,
            bettorUsername: params.currentUser.username,
            joinDinner: params.joinDinner,
            note: cleanNote,
            updatedAt: nowIso,
          }
        : b,
    );
  } else {
    nextBets = [
      ...bets,
      {
        id: `bet-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        eventId: 'masters-2026',
        bettorUserId: params.currentUser.id,
        bettorUsername: params.currentUser.username,
        bettorMemberId: params.currentUser.squadMemberId,
        targetMemberId: params.targetMemberId,
        joinDinner: params.joinDinner,
        note: cleanNote,
        updatedAt: nowIso,
      },
    ];
  }
  writeJson(LOCAL_MASTERS_BETS_KEY, nextBets);
  return { bets: nextBets, scope: 'local' };
}

export async function placeMastersBet(params: {
  currentUser: AuthUser | null;
  targetMemberId: CoreMemberId;
  joinDinner?: boolean;
  note?: string;
  mastersState?: MastersPublicState;
}): Promise<{ bets: MastersBetEntry[]; scope: 'cloud' | 'local' }> {
  if (!params.currentUser) {
    throw new Error('请先登录后再参与年终大赛押注');
  }
  const joinDinner = params.joinDinner ?? true;
  const note = (params.note ?? '').trim().slice(0, 40);

  if (STORAGE_MODE === 'supabase') {
    const token = getStoredToken();
    if (!token) throw new Error('登录状态已失效，请重新登录');
    try {
      const updated = await supabaseRpc<MastersPublicState>('kl_masters_place_bet', {
        p_token: token,
        p_target_member_id: params.targetMemberId,
        p_join_dinner: joinDinner,
        p_note: note,
      });
      return { bets: updated.bets ?? [], scope: 'cloud' };
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (
        msg.includes('kl_masters_place_bet') &&
        (msg.includes('Could not find') || msg.includes('does not exist') || msg.includes('PGRST202'))
      ) {
        return placeMastersBetLocal({
          currentUser: params.currentUser,
          targetMemberId: params.targetMemberId,
          joinDinner,
          note,
          mastersState: params.mastersState,
        });
      }
      throw err;
    }
  }

  return placeMastersBetLocal({
    currentUser: params.currentUser,
    targetMemberId: params.targetMemberId,
    joinDinner,
    note,
    mastersState: params.mastersState,
  });
}

export async function cancelMastersBet(params: {
  currentUser: AuthUser | null;
  mastersState?: MastersPublicState;
}): Promise<{ bets: MastersBetEntry[]; scope: 'cloud' | 'local' }> {
  if (!params.currentUser) {
    throw new Error('请先登录');
  }

  if (STORAGE_MODE === 'supabase') {
    const token = getStoredToken();
    if (!token) throw new Error('登录状态已失效，请重新登录');
    try {
      const updated = await supabaseRpc<MastersPublicState>('kl_masters_cancel_bet', {
        p_token: token,
      });
      return { bets: updated.bets ?? [], scope: 'cloud' };
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (
        msg.includes('kl_masters_cancel_bet') &&
        (msg.includes('Could not find') || msg.includes('does not exist') || msg.includes('PGRST202'))
      ) {
        const lockInfo = computeMastersLockInfo(params.mastersState ?? buildLocalMastersState());
        if (lockInfo.isLocked) {
          throw new Error(
            `年终大赛押注已于开赛前 2 天（${lockInfo.lockDate ?? ''} 00:00 MYT）自动锁定，无法再取消！`,
          );
        }
        const bets = readJson<MastersBetEntry[]>(LOCAL_MASTERS_BETS_KEY, []);
        const nextBets = bets.filter((b) => b.bettorUserId !== params.currentUser!.id);
        writeJson(LOCAL_MASTERS_BETS_KEY, nextBets);
        return { bets: nextBets, scope: 'local' };
      }
      throw err;
    }
  }

  const lockInfo = computeMastersLockInfo(params.mastersState ?? buildLocalMastersState());
  if (lockInfo.isLocked) {
    throw new Error(
      `年终大赛押注已于开赛前 2 天（${lockInfo.lockDate ?? ''} 00:00 MYT）自动锁定，无法再取消！`,
    );
  }
  const userId = params.currentUser.id;
  const bets = readJson<MastersBetEntry[]>(LOCAL_MASTERS_BETS_KEY, []);
  const nextBets = bets.filter((b) => b.bettorUserId !== userId);
  writeJson(LOCAL_MASTERS_BETS_KEY, nextBets);
  return { bets: nextBets, scope: 'local' };
}

// ============================================================================
// User Favorite Pro Golfers (Unlimited per Registered Account)
// ============================================================================

export function normalizeFavoritePlayerKey(playerName: string): string {
  return playerName
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\([^)]*\)/g, '')
    .replace(/（[^）]*）/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function readLocalFavoritesForUser(userId: string): string[] {
  const map = readJson<Record<string, string[]>>(LOCAL_FAVORITE_PLAYERS_KEY, {});
  return Array.isArray(map[userId]) ? map[userId] : [];
}

function writeLocalFavoritesForUser(userId: string, list: string[]): void {
  const map = readJson<Record<string, string[]>>(LOCAL_FAVORITE_PLAYERS_KEY, {});
  map[userId] = list;
  writeJson(LOCAL_FAVORITE_PLAYERS_KEY, map);
}

export async function fetchMyFavoritePlayers(
  currentUser: AuthUser | null,
): Promise<string[]> {
  if (!currentUser) return [];
  const localList = readLocalFavoritesForUser(currentUser.id);

  if (STORAGE_MODE === 'supabase') {
    const token = getStoredToken();
    if (!token) return localList;
    try {
      const cloudList = await supabaseRpc<string[]>('kl_get_my_favorite_players', {
        p_token: token,
      });
      if (Array.isArray(cloudList)) {
        writeLocalFavoritesForUser(currentUser.id, cloudList);
        return cloudList;
      }
    } catch {
      // Fall back gracefully if upgrade_favorites.sql has not been executed yet
      return localList;
    }
  }
  return localList;
}

export async function toggleFavoritePlayer(params: {
  subjectKey?: string;
  currentUser: AuthUser | null;
  playerName: string;
}): Promise<{
  action: 'added' | 'removed';
  favorites: string[];
  scope: 'cloud' | 'local';
}> {
  if (!params.currentUser) {
    throw new Error('请先登录后再关注喜欢的球星');
  }
  const key = normalizeFavoritePlayerKey(params.subjectKey ?? params.playerName);
  if (!key) {
    throw new Error('无效的球员名称');
  }

  const toggleLocal = () => {
    const prev = readLocalFavoritesForUser(params.currentUser!.id);
    const exists = prev.includes(key);
    const next = exists ? prev.filter((k) => k !== key) : [key, ...prev];
    writeLocalFavoritesForUser(params.currentUser!.id, next);
    return {
      action: (exists ? 'removed' : 'added') as 'added' | 'removed',
      favorites: next,
      scope: 'local' as const,
    };
  };

  if (STORAGE_MODE === 'supabase') {
    const token = getStoredToken();
    if (!token) throw new Error('登录状态已失效，请重新登录');
    try {
      const res = await supabaseRpc<{
        action: 'added' | 'removed';
        favorites: string[];
      }>('kl_toggle_favorite_player', {
        p_token: token,
        p_player_key: key,
        p_player_name: params.playerName.trim().slice(0, 120),
      });
      const favs = Array.isArray(res.favorites) ? res.favorites : [];
      writeLocalFavoritesForUser(params.currentUser.id, favs);
      return { action: res.action, favorites: favs, scope: 'cloud' };
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (
        msg.includes('kl_toggle_favorite_player') &&
        (msg.includes('Could not find') || msg.includes('does not exist') || msg.includes('PGRST202'))
      ) {
        return toggleLocal();
      }
      throw err;
    }
  }

  return toggleLocal();
}

// Independent of the booking and Masters RPCs. Never present a device-only
// entry as an accepted shared prediction or weekly score.
export async function clubHub(user:AuthUser|null, change?:Change, bookings:WeeklyBookingRecord[]=[], schedule?:PredictionSchedule):Promise<Hub> {
  if (STORAGE_MODE === 'local') return practiceHub(user, change, bookings, Date.now(), schedule);
  const token = user ? getStoredToken() || '' : '';
  if (change && !token) throw new Error('请先登录。');
  const args = !change ? {} : 'day' in change
    ? {p_day:change.day, p_pick:change.pick, p_score:change.total}
    : {p_course:change.course, p_holes:change.holes, p_score:change.total};
  let data: Hub;
  try {
    data = await supabaseRpc<Hub>('kl_club_hub', {p_token:token,...args});
  } catch (error) {
    if (error instanceof Error && error.message === 'CLUB_NOT_INSTALLED') return practiceHub(user,change,bookings,Date.now(),schedule);
    throw error;
  }
  if (!Array.isArray(data?.picks) || !Array.isArray(data?.games) || !data.week || !data.now)
    throw new Error('未能核实云端结果，请刷新重试。');
  return data;
}

export async function getMedalBook(user: AuthUser | null, claim?: Claim): Promise<MedalBook> {
  const token = user ? getStoredToken() : null;
  if (STORAGE_MODE !== 'supabase') throw new Error('历史认领需要连接云端。');
  if (claim && (!token || !user?.squadMemberId)) throw new Error('请先绑定球友档案。');
  const params: Record<string, unknown> = { p_token: token ?? '' };
  if (claim) {
    if (claim.pars !== undefined) params.p_pars = claim.pars;
    if (claim.birdies !== undefined) params.p_birdies = claim.birdies;
    if (claim.eagle !== undefined) params.p_eagle = claim.eagle;
    if (claim.holeInOne !== undefined) params.p_hole_in_one = claim.holeInOne;
  }
  const book = await supabaseRpc<MedalBook>('kl_medal_book', params);
  if (!book?.members || !CORE_SQUAD_OPTIONS.every(({id}) => Number.isInteger(book.members[id]?.initialPb)))
    throw new Error('未能核实奖章档案。');
  const supportsRareClaim = CORE_SQUAD_OPTIONS.every(({id}) =>
    book.members[id] && Object.prototype.hasOwnProperty.call(book.members[id], 'rareClaimedOn'),
  );
  if (claim) {
    const mine = book.me ? book.members[book.me] : undefined;
    const parsOk = claim.pars === undefined || Boolean(mine?.claimedOn);
    const rareOk = claim.eagle === undefined || Boolean(mine?.rareClaimedOn);
    if (!book.me || book.me !== user?.squadMemberId || !parsOk || !rareOk)
      throw new Error('未能核实认领结果，请刷新查看。');
  }
  return { ...book, supportsRareClaim };
}

export async function extraGames(change?:
  | {action:'create'; date:string; title:string; auto:boolean; late:boolean}
  | {action:'external'; date:string; title:string; draft:import('../utils/externalRound').ExternalDraft}
  | {action:'cancel'; id:string}
) {
  if (STORAGE_MODE !== 'supabase') throw new Error('临时加场需要连接云端。');
  if (change?.action==='external') {
    const {course,time,tee,players}=change.draft;
    let result: import('../types').ExtraSchedule;
    try {
      result=await supabaseRpc<import('../types').ExtraSchedule>('kl_create_external_round',{
        p_token:getStoredToken(),p_day:change.date,p_title:change.title.trim(),
        p_course:course,p_time:time,p_tee:tee,p_players:players,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (/PGRST202|Could not find the function|kl_create_external_round/i.test(msg)) {
        throw new Error('云端数据库尚未升级外场建局功能，请先在 Supabase SQL Editor 执行 supabase/upgrade_external_round.sql。');
      }
      throw err;
    }
    if (!result?.rounds?.some(r=>r.date===change.date && r.status==='manual' && r.teeTime===time))
      throw new Error('未能确认外场球局，请刷新核对。');
    return result;
  }
  const args = !change ? {} : {
    p_token:getStoredToken(), p_action:change.action,
    ...(change.action === 'cancel' ? {p_id:change.id} : {
      p_day:change.date, p_title:change.title.trim(), p_auto:change.auto, p_late:change.late
    })
  };
  const result = await supabaseRpc<import('../types').ExtraSchedule>('kl_extra_games', args);
  if (!Array.isArray(result?.rounds)) throw new Error('临时球局未同步，请刷新核对。');
  return result;
}

export async function saturdaySkips(
  change?: { action: 'skip' | 'resume'; date: string },
): Promise<string[]> {
  if (STORAGE_MODE !== 'supabase') throw new Error('周六休战需要连接云端。');
  const args = !change
    ? { p_action: 'list' }
    : { p_token: getStoredToken(), p_action: change.action, p_day: change.date };
  const result = await supabaseRpc<string[]>('kl_saturday_skips', args);
  if (!Array.isArray(result)) throw new Error('周六休战状态未同步，请刷新核对。');
  return result.filter((d): d is string => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d));
}
