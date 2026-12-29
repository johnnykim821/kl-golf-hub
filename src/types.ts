export type NewsCategory = 'ALL' | 'PGA' | 'LPGA' | 'DP_WORLD' | 'PLAYERS' | 'GEAR';

export interface NewsItem {
  id: string;
  category: Exclude<NewsCategory, 'ALL'>;
  titleZh: string;
  titleEn: string;
  summaryZh: string;
  detailsZh?: string[];
  keyTakeaway: string;
  source: string;
  publishedAt: string;
  url: string;
  tags: string[];
}

export interface NewsData {
  updatedAt: string;
  updatedBy: string;
  items: NewsItem[];
}

export interface OriginPoint {
  name: string;
  label: string;
  lat: number;
  lng: number;
  address: string;
}

export interface GolfCourse {
  id: string;
  nameEn: string;
  nameZh: string;
  area: string;
  lat: number;
  lng: number;
  driveMinutes: string;
  holes: number;
  par: number;
  tier: 'HOME' | 'CHAMPIONSHIP' | 'RESORT' | 'CLASSIC' | 'VALUE';
  difficulty: number;
  weekdayFee: string;
  weekendFee: string;
  buggyCaddie: string;
  bookingTip: string;
  weatherTip: string;
  highlights: string[];
  cautions: string[];
  tags: string[];
  isHome: boolean;
  isFeatured: boolean;
}

export interface GolfCourseWithDistance extends GolfCourse {
  distanceKm: number;
  rank: number;
}

export interface CoursesData {
  origin: OriginPoint;
  courses: GolfCourse[];
}

export interface HoleInfo {
  hole: number;
  par: number;
  si: number;
  blueYards: number;
  whiteYards: number;
  redYards: number;
  hazard: string;
  strategy: string;
  squadNote: string;
}

export interface BukitJalilData {
  clubName: string;
  clubNameZh: string;
  designer: string;
  openedYear: number;
  par: number;
  distanceFromHome: string;
  drivingRange: {
    bays: string;
    routine: string;
    focusTips: string[];
  };
  sub90Blueprint: {
    currentPB: number;
    targetScore: number;
    strategySummary: string;
  };
  holes: HoleInfo[];
}

export interface SquadMember {
  id: string;
  name: string;
  role: string;
  pb: number;
  target: number;
  avgScore: number;
  homeClub: string;
  motto: string;
  bagHighlight: string;
}

export interface RoundRecord {
  id: string;
  date: string;
  course: string;
  playerId: string;
  score: number;
  front9: number;
  back9: number;
  pars: number;
  birdies: number;
  putts: number;
  note: string;
}

export interface RangeLog {
  date: string;
  balls: number;
  focus: string;
  feeling: string;
}

export interface SquadData {
  groupName: string;
  homeCourse: string;
  weeklySchedule: string;
  meId: string;
  members: SquadMember[];
  rounds: RoundRecord[];
  rangeLogs: RangeLog[];
}

export type CoreMemberId = 'adx' | 'jhm' | 'jmh' | 'csl' | 'clt' | 'lmz' | 'lj';

export interface AuthUser {
  id: string;
  username: string;
  squadMemberId: CoreMemberId | null;
  createdAt?: string;
}

export interface MemberStatOverride {
  memberId: CoreMemberId;
  pb: number;
  target: number;
  motto?: string;
}

export type GamePbPlayerType = 'squad' | 'registered' | 'guest';

export interface GamePbEntry {
  id: string;
  courseId: string;
  holeCount: 9 | 18;
  playerKey: string;
  playerType: GamePbPlayerType;
  displayName: string;
  bestScore: number;
  toPar: number;
  birdies: number;
  pars: number;
  roundsPlayed: number;
  updatedAt: string;
}

export type BookingRsvpStatus = 'in' | 'maybe' | 'out';

export type BookingEditStatus = 'idle' | 'pending' | 'running' | 'synced' | 'failed';

export interface BookingSignupEntry {
  status: BookingRsvpStatus;
  note?: string;
  updatedAt?: string;
}

export interface BookingSyncedPlayer {
  // 年终赛同一天有两组，发球信息分别挂在各组主订人名下。
  flight?: { teeTime: string; teeBox: string };
  counter: number;
  guestType: string;
  name: string;
  squadMemberId?: CoreMemberId | null;
}

export interface WeeklyBookingRecord {
  playDate: string; // YYYY-MM-DD
  courseName: string;
  bookingId: string;
  teeTime: string;
  teeBox: string;
  sessionName: string;
  pax: number;
  requireBuggy: boolean;
  manualOnly?: boolean;
  signups: Partial<Record<CoreMemberId, BookingSignupEntry>>;
  selectedPartners: CoreMemberId[];
  editStatus: BookingEditStatus;
  editRequestedAt?: string | null;
  editCompletedAt?: string | null;
  editMessage?: string;
  syncedPlayers?: BookingSyncedPlayer[];
  updatedAt?: string;
}

export interface MastersBallot {
  dates: string[];
  formats: string[];
  handicaps: Partial<Record<CoreMemberId, number>>;
  pairingStrategy: string;
  preferredPairs: string[];
  updatedAt?: string;
}

export interface MastersAnonymousTally {
  totalVoters: number;
  incompleteVoters?: number;
  dateCounts: Record<string, number>;
  formatCounts: Record<string, number>;
  handicapCounts: Record<string, Record<string, number>>;
  pairingStrategyCounts: Record<string, number>;
  pairCounts: Record<string, number>;
}

export interface MastersTeamEntry {
  id: string;
  name: string;
  members: CoreMemberId[];
  teamHandicap: number;
  front9?: number | null;
  back9?: number | null;
  note?: string;
}

export interface MastersConfig {
  finalDate: string;
  finalFormat: string;
  finalHandicaps: Partial<Record<CoreMemberId, number>>;
  teams: MastersTeamEntry[];
  rulesLocked: boolean;
  updatedAt?: string | null;
}

export interface MastersScoreEntry {
  memberId: CoreMemberId;
  front9: number;
  back9: number;
  gross: number;
  pars: number;
  birdies: number;
  bonusPoints: number;
  note: string;
  updatedAt?: string;
}

export interface MastersBetEntry {
  id: string;
  eventId: string;
  bettorUserId: string;
  bettorUsername: string;
  bettorMemberId: CoreMemberId | null;
  targetMemberId: CoreMemberId;
  joinDinner: boolean;
  note: string;
  updatedAt: string;
}

export interface MastersLockInfo {
  effectiveDate: string | null;
  dateSource: 'official' | 'leading_vote' | 'none';
  lockDate: string | null;
  isLocked: boolean;
  daysUntilLock: number | null;
}

export interface MastersPublicState {
  eventId: string;
  signups: Partial<Record<CoreMemberId, BookingSignupEntry>>;
  tally: MastersAnonymousTally;
  config?: MastersConfig;
  // Before all six competitors submit, the public snapshot contains IDs only.
  scorePrivacy?: 'sealed-v1';
  submittedIds?: CoreMemberId[];
  scores?: MastersScoreEntry[];
  bets?: MastersBetEntry[];
  lockInfo?: MastersLockInfo;
}

export interface AnalyticsDailyPoint {
  date: string;
  pv: number;
  uv: number;
}

export interface AnalyticsTabStat {
  tabId: string;
  pv: number;
  uv: number;
}

export interface AnalyticsSquadActivity {
  memberId: CoreMemberId;
  pv: number;
  daysActive: number;
  lastSeenAt: string;
}

export interface AnalyticsRegisteredActivity {
  viewerLabel: string;
  pv: number;
  daysActive: number;
  lastSeenAt: string;
}

export interface AnalyticsRecentView {
  id: number | string;
  tabId: string;
  viewerType: 'squad' | 'registered' | 'guest';
  squadMemberId?: CoreMemberId | null;
  viewerLabel: string;
  deviceType: 'mobile' | 'tablet' | 'desktop';
  referrer: string;
  createdAt: string;
}

export interface SiteAnalyticsSummary {
  days: number;
  excludeJmh: boolean;
  todayPv: number;
  todayUv: number;
  rangePv: number;
  rangeUv: number;
  allTimePv: number;
  allTimeUv: number;
  daily: AnalyticsDailyPoint[];
  byTab: AnalyticsTabStat[];
  bySubTab?: AnalyticsTabStat[];
  byDevice: Record<string, number>;
  byViewerType: Record<string, number>;
  squadActivity: AnalyticsSquadActivity[];
  registeredActivity?: AnalyticsRegisteredActivity[];
  recent: AnalyticsRecentView[];
}

export interface EventCheerEntry {
  id: string;
  eventKey: string;
  targetMemberId: CoreMemberId;
  userId: string;
  username: string;
  message: string;
  updatedAt: string;
}

export interface ClubSyncState {
  claimedMemberIds: CoreMemberId[];
  memberStats: Record<string, MemberStatOverride>;
  rounds: RoundRecord[];
  avatars?: Record<string, Record<string, string>>;
  bags?: Record<string, Record<string, unknown>>;
  gamePbs?: GamePbEntry[];
  weeklyBookings?: WeeklyBookingRecord[];
  masters2026?: MastersPublicState;
  eventCheers?: EventCheerEntry[];
}

export type StorageMode = 'supabase' | 'local';

export type TourId = 'PGA' | 'DP_WORLD' | 'LPGA' | 'GTOUR' | 'WGTOUR';

export interface TourEvent {
  id: string;
  nameZh: string;
  nameEn: string;
  dates: string;
  venue: string;
  purse?: string;
  status: 'PAST' | 'UPCOMING';
  winner?: string;
  winningScore?: string;
  runnerUp?: string;
  highlight: string;
}

export interface TourStandingEntry {
  rank: number;
  player: string;
  country: string;
  points: string;
  note?: string;
}

export interface LiveTournamentLeader {
  pos: string;
  player: string;
  shortName: string;
  country: string;
  roundScore: string;
  thru: string;
  total: string;
  rounds: (number | null)[];
}

export interface LiveTournamentBoard {
  id: string;
  tourId: TourId;
  nameEn: string;
  nameZh: string;
  dates: string;
  venue: string;
  purse?: string;
  state: 'LIVE' | 'BREAK' | 'FINAL' | 'UPCOMING';
  statusLabel: string;
  activeRound: number;
  roundColLabel: string;
  totalPlayers: number;
  leaders: LiveTournamentLeader[];
}

export interface TourData {
  id: TourId;
  nameZh: string;
  nameEn: string;
  seasonLabel: string;
  standingsTitle: string;
  pastEvents: TourEvent[];
  upcomingEvents: TourEvent[];
  standings: TourStandingEntry[];
  liveTournaments?: LiveTournamentBoard[];
}

export interface WorldRankingEntry {
  rank: number;
  player: string;
  playerZh?: string;
  country: string;
  points?: string;
  change?: string;
}

export interface TglMatch {
  id: number;
  away: string;
  home: string;
  start?: string;
  dateET?: string;
  score?: readonly number[];
  stage?: string;
}

export interface TglSeason {
  year: number;
  asOf: string;
  teams: {
    rank: number;
    code: string;
    name: string;
    played: number;
    points: number;
    won: number;
    lost: number;
    otLost: number;
    holesWon: number;
  }[];
  matches: TglMatch[];
}

export interface TglRoster {
  year: number;
  teams: Record<string, { name: string; country: string }[]>;
}

export interface RankingsData {
  updatedAt: string;
  updatedBy: string;
  menRankingAsOf: string;
  womenRankingAsOf: string;
  tours: TourData[];
  tgl?: TglSeason[];
  tglRoster?: TglRoster;
  wtgl?: TglSeason[];
  wtglRoster?: TglRoster;
  menWorldRanking: WorldRankingEntry[];
  menChinaOutsideTop100?: WorldRankingEntry[];
  womenWorldRanking: WorldRankingEntry[];
  womenChinaOutsideTop100?: WorldRankingEntry[];
}

export interface ExtraRound {
  date: string;
  title: string;
  id: string;
  status: 'manual'|'pending'|'scheduled'|'running'|'booked'|'failed'|'uncertain';
  teeTime?: string;
  teeBox?: string;
}
export interface ExtraSchedule {
  online: boolean;
  rounds: ExtraRound[];
}
