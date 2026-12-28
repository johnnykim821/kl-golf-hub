import { ChannelTabs } from './ChannelControls';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Shuffle,
  Play,
  Trophy,
  Wind,
  Flag,
  RotateCcw,
  Copy,
  Check,
  FastForward,
  ClipboardList,
  Users,
  ChevronLeft,
  ChevronRight,
  Volume2,
  VolumeX,
  Palette,
  Crosshair,
  Eye,
  Briefcase,
  Square,
} from 'lucide-react';
import type { AuthUser, CoreMemberId, GamePbEntry, MemberStatOverride } from '../types';
import { GAME_PLAYERS, type GamePlayer } from '../data/players';
import { GAME_COURSES, type GameCourse, type GameHole } from '../data/gameCourses';
import { GameWeeks } from './ClubExtras';
import { clubHub, submitGameScore } from '../services/golfBackend';
import type { CustomAvatarConfig } from '../data/avatarConfig';
import {
  EQUIPMENT_SLOTS,
  NONE_EQUIPMENT_ID,
  findEquipmentItem,
  findShaftItem,
  getEquippedClubForGame,
  resolveMemberBag,
  type MemberBagConfig,
  type ShaftSlotId,
} from '../data/equipmentCatalog';
import {
  GolfSceneCanvas,
  GolferAvatarPortrait,
  GolferFullCartoon,
  type ActiveFlightAnim,
  type FlightOutcome,
} from './GolfSceneCanvas';
import { AvatarCustomizerModal } from './AvatarCustomizerModal';
import { EquipmentBagModal } from './EquipmentBagModal';
import { GolfClashShotPad, SpinBallControl } from './GolfClashControls';
import { playCupDrop, playSwingHit, playWaterSplash } from '../utils/golfAudio';

type GamePhase = 'LOBBY' | 'PLAYING' | 'HOLE_SUMMARY' | 'FINISHED';
type SwingStage = 'IDLE' | 'POWER' | 'ACCURACY' | 'FLIGHT';
type BallLie = 'TEE' | 'FAIRWAY' | 'ROUGH' | 'BUNKER' | 'GREEN';

interface Club {
  id: string;
  label: string;
  baseYards: number;
  forgiveness: number;
  isPutter?: boolean;
}

const CLUBS: Club[] = [
  { id: '1W', label: '1W 一号木', baseYards: 228, forgiveness: 0.84 },
  { id: '3W', label: '3W 球道木', baseYards: 202, forgiveness: 0.9 },
  { id: 'HY', label: 'HY 小鸡腿', baseYards: 186, forgiveness: 0.98 },
  { id: '5I', label: '5I 五号铁', baseYards: 164, forgiveness: 0.96 },
  { id: '7I', label: '7I 七号铁', baseYards: 144, forgiveness: 1.04 },
  { id: '9I', label: '9I 九号铁', baseYards: 118, forgiveness: 1.1 },
  { id: 'PW', label: 'PW 挖起杆', baseYards: 94, forgiveness: 1.15 },
  { id: 'SW', label: 'SW 沙坑/切杆', baseYards: 64, forgiveness: 1.18 },
];

const PUTTER: Club = {
  id: 'PT',
  label: 'PT 果岭推杆',
  baseYards: 32,
  forgiveness: 1.15,
  isPutter: true,
};

interface BallPos {
  /** Normalized progress along hole: 0 (tee) -> 1 (pin) */
  y: number;
  /** Lateral offset from center fairway: -1 (far left) -> +1 (far right) */
  x: number;
}

interface ShotLog {
  stroke: number;
  club: string;
  yards: number;
  result: string;
}

interface HoleWind {
  speed: number; // 2 - 14 mph
  dirX: number; // -1 left, 0 calm, +1 right
  dirY: number; // -1 headwind, +1 tailwind
  label: string;
}

function drawRandomFlight(humanId: string): GamePlayer[] {
  const human = GAME_PLAYERS.find((p) => p.id === humanId) ?? GAME_PLAYERS[2];
  const others = GAME_PLAYERS.filter((p) => p.id !== human.id);
  const shuffled = [...others];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return [human, ...shuffled.slice(0, 3)];
}

function createHoleWind(course: GameCourse): HoleWind {
  const minWind = course.id === 'bukit-jalil' ? 5 : 7;
  const maxWind = course.id === 'the-mines' ? 16 : course.id === 'klgcc' ? 15 : 12;
  const speed = Math.floor(Math.random() * (maxWind - minWind + 1)) + minWind;
  const dirs: { dirX: number; dirY: number; label: string }[] = [
    { dirX: 0, dirY: 1, label: '顺风 ↑' },
    { dirX: 0, dirY: -1, label: '逆风 ↓' },
    { dirX: 1, dirY: 0, label: '右横风 →' },
    { dirX: -1, dirY: 0, label: '左横风 ←' },
    { dirX: 0.75, dirY: 0.65, label: '右顺风 ↗' },
    { dirX: -0.75, dirY: 0.65, label: '左顺风 ↖' },
    { dirX: 0.75, dirY: -0.65, label: '右逆风 ↘' },
    { dirX: -0.75, dirY: -0.65, label: '左逆风 ↙' },
  ];
  const pick = dirs[Math.floor(Math.random() * dirs.length)];
  return { speed, ...pick };
}

function createGreenBreak(course: GameCourse): number {
  const maxBreak = course.id === 'klgcc' ? 0.16 : course.id === 'the-mines' ? 0.15 : 0.13;
  const steps = [-1, -0.75, -0.5, 0, 0.5, 0.75, 1];
  const pick = steps[Math.floor(Math.random() * steps.length)];
  return Math.round(pick * maxBreak * 100) / 100;
}

function fairwayCenterAt(y: number, curve: number): number {
  return Math.sin(Math.min(1, Math.max(0, y)) * Math.PI) * curve * 0.36;
}

function distanceToPinYards(pos: BallPos, hole: GameHole): number {
  const dy = (1 - pos.y) * hole.yards;
  const dx = pos.x * 58;
  return Math.round(Math.hypot(dy, dx) * 10) / 10;
}

function recommendClub(distYards: number, lie: BallLie, player: GamePlayer): Club {
  if (lie === 'GREEN') return PUTTER;
  if (lie === 'BUNKER' && distYards < 78) return CLUBS[CLUBS.length - 1];
  const lieFactor = lie === 'ROUGH' ? 0.74 : lie === 'BUNKER' ? 0.56 : 1.0;
  for (let i = CLUBS.length - 1; i >= 0; i--) {
    const eff = CLUBS[i].baseYards * player.power * lieFactor;
    if (eff >= distYards * 0.94) return CLUBS[i];
  }
  return CLUBS[0];
}

function simulateAiHoleScore(player: GamePlayer, hole: GameHole, course: GameCourse): number {
  const courseMod = course.id === 'klgcc' ? 0.22 : course.id === 'the-mines' ? 0.12 : 0;
  const siMod = hole.si <= 4 ? 0.25 : hole.si >= 15 ? -0.18 : 0;
  // Box-Muller normal-ish roll
  const u1 = Math.max(0.001, Math.random());
  const u2 = Math.random();
  const z = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
  const expected = hole.par + player.aiExpectedOverPar + courseMod + siMod;
  const raw = Math.round(expected + z * player.aiVariance);
  const minScore = hole.par === 3 ? 2 : hole.par - 2;
  const maxScore = hole.par * 2; // Double Par cap
  return Math.max(minScore, Math.min(maxScore, raw));
}

function scoreTerm(strokes: number, par: number): { label: string; color: string } {
  const diff = strokes - par;
  if (strokes === 1) return { label: '一杆进洞 HIO!', color: 'text-amber-600' };
  if (diff <= -2) return { label: '老鹰 Eagle!', color: 'text-amber-600' };
  if (diff === -1) return { label: '小鸟 Birdie!', color: 'text-emerald-700' };
  if (diff === 0) return { label: '标准杆 Par', color: 'text-[#0E3B2B]' };
  if (diff === 1) return { label: '柏忌 +1', color: 'text-sky-800' };
  if (diff === 2) return { label: '双柏忌 +2', color: 'text-orange-700' };
  if (strokes >= par * 2) return { label: `Double Par (+${diff})`, color: 'text-rose-700' };
  return { label: `+${diff}`, color: 'text-rose-700' };
}

function formatToPar(diff: number): string {
  if (diff === 0) return 'E';
  return diff > 0 ? `+${diff}` : `${diff}`;
}

function buildBanter(
  holeNum: number,
  par: number,
  flight: GamePlayer[],
  holeScores: Record<string, number>,
  humanId: string,
): string {
  const human = flight.find((p) => p.id === humanId)!;
  const myScore = holeScores[humanId];
  const others = flight.filter((p) => p.id !== humanId);
  const bestAi = [...others].sort((a, b) => holeScores[a.id] - holeScores[b.id])[0];
  const worstAi = [...others].sort((a, b) => holeScores[b.id] - holeScores[a.id])[0];

  if (myScore <= par - 1) {
    return `🔥 ${human.code} 第 ${holeNum} 洞强势抓鸟！同组的 ${bestAi.code} 默默把一号木收进了球包。`;
  }
  if (myScore === par) {
    if (holeScores[bestAi.id] < par) {
      return `👏 ${human.code} 稳稳保 Par！不过 ${bestAi.code} 推进小鸟抢走风头。`;
    }
    return `⛳ ${human.code} 教科书级保 Par，${worstAi.code} 本洞交出 ${holeScores[worstAi.id]} 杆，正在球车里喝冰水冷静。`;
  }
  if (myScore === par + 1) {
    return `👍 ${human.code} 稳住 +1（破 90 节奏在线），${bestAi.code} 本洞打出 ${holeScores[bestAi.id]} 杆领跑。`;
  }
  return `😅 ${human.code} 这洞略微上头交了 ${myScore} 杆，好在 ${worstAi.code} 打出 ${holeScores[worstAi.id]} 杆陪你共进退，下一洞打回来！`;
}

export function GolfGameSection({
  defaultPlayerId,
  loggedInMemberId = null,
  currentUser = null,
  memberStats,
  avatarsMap,
  bagsMap,
  gamePbs,
  onAvatarSaved,
}: {
  defaultPlayerId?: string | null;
  loggedInMemberId?: CoreMemberId | null;
  currentUser?: AuthUser | null;
  memberStats?: Record<string, MemberStatOverride>;
  avatarsMap?: Record<string, Partial<CustomAvatarConfig>>;
  bagsMap?: Record<string, Partial<MemberBagConfig>>;
  gamePbs?: GamePbEntry[];
  onAvatarSaved?: () => Promise<void> | void;
} = {}) {
  const initialId = defaultPlayerId || 'jmh';
  const [phase, setPhase] = useState<GamePhase>('LOBBY');
  const [selectedCourseId, setSelectedCourseId] = useState<string>('bukit-jalil');
  const [selectedPlayerId, setSelectedPlayerId] = useState<string>(initialId);
  const [holeCount, setHoleCount] = useState<9 | 18>(18);
  const [weeklyNotice, setWeeklyNotice] = useState('');
  const [weekRevision, setWeekRevision] = useState(0);

  const [lobby, setLobby] = useState<'start' | 'course' | 'player' | 'gear' | 'boards'>('start');
  const [board, setBoard] = useState<'weekly' | 'pb'>('weekly');
  const [flight, setFlight] = useState<GamePlayer[]>(() => drawRandomFlight(initialId));

  // Per-course Game PB leaderboard state (only real completed games!)
  const [localGamePbs, setLocalGamePbs] = useState<GamePbEntry[]>([]);
  const [pbBoardCourseId, setPbBoardCourseId] = useState<string>('bukit-jalil');
  const [pbBoardHoles, setPbBoardHoles] = useState<9 | 18>(18);
  const [pbSubmitBanner, setPbSubmitBanner] = useState<string | null>(null);
  const roundInstanceIdRef = useRef<number>(0);
  const submittedRoundIdRef = useRef<number>(-1);

  const mergedGamePbs = useMemo(() => {
    const byId = new Map<string, GamePbEntry>();
    for (const item of gamePbs ?? []) byId.set(item.id, item);
    for (const item of localGamePbs) byId.set(item.id, item);
    return Array.from(byId.values()).sort(
      (a, b) => a.bestScore - b.bestScore || a.updatedAt.localeCompare(b.updatedAt),
    );
  }, [gamePbs, localGamePbs]);

  // Merge live cloud PB stats into the 7 players and recompute live PB rank order
  const syncedPlayers = useMemo(() => {
    const withLivePb = GAME_PLAYERS.map((p) => {
      const ov = memberStats?.[p.id];
      return {
        ...p,
        pb: ov?.pb ?? p.pb,
      };
    });
    const sorted = [...withLivePb].sort((a, b) => a.pb - b.pb || a.rank - b.rank);
    const rankById: Record<string, number> = {};
    sorted.forEach((p, idx) => {
      rankById[p.id] = idx + 1;
    });
    return sorted.map((p) => ({
      ...p,
      rank: rankById[p.id],
    }));
  }, [memberStats]);

  const resolvedFlight = useMemo(
    () => flight.map((f) => syncedPlayers.find((sp) => sp.id === f.id) ?? f),
    [flight, syncedPlayers],
  );

  // Custom cartoon avatar & WITB equipment bag state (merges cloud + immediate local optimistic updates)
  const [localAvatars, setLocalAvatars] = useState<Record<string, Partial<CustomAvatarConfig>>>({});
  const [localBags, setLocalBags] = useState<Record<string, Partial<MemberBagConfig>>>({});
  const [customizerOpen, setCustomizerOpen] = useState(false);
  const [bagModalOpen, setBagModalOpen] = useState(false);
  const [bagModalPlayerId, setBagModalPlayerId] = useState<CoreMemberId>(initialId as CoreMemberId);
  const [avatarToast, setAvatarToast] = useState<string | null>(null);

  const mergedAvatars = useMemo(
    () => ({ ...(avatarsMap ?? {}), ...localAvatars }),
    [avatarsMap, localAvatars],
  );
  const mergedBags = useMemo(
    () => ({ ...(bagsMap ?? {}), ...localBags }),
    [bagsMap, localBags],
  );

  useEffect(() => {
    if (defaultPlayerId && phase === 'LOBBY') {
      setSelectedPlayerId(defaultPlayerId);
      setFlight(drawRandomFlight(defaultPlayerId));
    }
  }, [defaultPlayerId, phase]);

  // Round state
  const [holeIndex, setHoleIndex] = useState(0);
  const [scores, setScores] = useState<Record<string, number[]>>({});
  const [showScorecardModal, setShowScorecardModal] = useState(false);
  const [confirmStopRound, setConfirmStopRound] = useState(false);

  // Current hole live play state
  const [ball, setBall] = useState<BallPos>({ y: 0, x: 0 });
  const [trail, setTrail] = useState<BallPos[]>([{ y: 0, x: 0 }]);
  const [lie, setLie] = useState<BallLie>('TEE');
  const [strokesThisHole, setStrokesThisHole] = useState(0);
  const [wind, setWind] = useState<HoleWind>(() => createHoleWind(GAME_COURSES[0]));
  const [greenBreak, setGreenBreak] = useState<number>(() => createGreenBreak(GAME_COURSES[0])); // -0.16 (breaks left) .. +0.16 (breaks right)
  const [aimOffset, setAimOffset] = useState(0); // -0.28 .. +0.28
  const [aimDepthFrac, setAimDepthFrac] = useState(0.72); // 0.35 .. 0.95 (target bullseye ring depth)
  const [topspin, setTopspin] = useState(0); // -5 (backspin) .. +5 (topspin)
  const [sidespin, setSidespin] = useState(0); // -4 (draw) .. +4 (fade)
  const [aerialZoom, setAerialZoom] = useState(false);
  const [selectedClub, setSelectedClub] = useState<Club>(CLUBS[0]);
  const [shotLogs, setShotLogs] = useState<ShotLog[]>([]);
  const [statusBanner, setStatusBanner] = useState('拖动球道靶心瞄准，调好旋球，按住高尔夫球下拉蓄力击球！');
  const [lastHoleBanter, setLastHoleBanter] = useState('');
  const [copiedReport, setCopiedReport] = useState(false);

  // Golf Clash pull-back power & 2.5D flight animation state
  const [swingStage, setSwingStage] = useState<SwingStage>('IDLE');
  const [powerMeter, setPowerMeter] = useState(0); // 0..115
  const [lockedPower, setLockedPower] = useState(0);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [flightAnim, setFlightAnim] = useState<ActiveFlightAnim | null>(null);
  const flightTimersRef = useRef<number[]>([]);

  const clearFlightTimers = useCallback(() => {
    flightTimersRef.current.forEach((id) => window.clearTimeout(id));
    flightTimersRef.current = [];
  }, []);

  useEffect(() => clearFlightTimers, [clearFlightTimers]);

  const course = useMemo(
    () => GAME_COURSES.find((c) => c.id === selectedCourseId) ?? GAME_COURSES[0],
    [selectedCourseId],
  );
  const humanPlayer = useMemo(
    () => syncedPlayers.find((p) => p.id === selectedPlayerId) ?? syncedPlayers[0],
    [selectedPlayerId, syncedPlayers],
  );
  const activePlayerBag = useMemo(
    () => resolveMemberBag(humanPlayer.id, mergedBags),
    [humanPlayer.id, mergedBags],
  );
  const equippedClub = useMemo(
    () => getEquippedClubForGame(selectedClub.id, activePlayerBag),
    [selectedClub.id, activePlayerBag],
  );
  const activeHoles = useMemo(() => course.holes.slice(0, holeCount), [course, holeCount]);
  const currentHole = activeHoles[holeIndex] ?? activeHoles[0];

  const distRemaining = useMemo(
    () => distanceToPinYards(ball, currentHole),
    [ball, currentHole],
  );

  // Re-draw random 4-ball whenever user changes identity in Lobby
  const handleSelectHuman = (id: string) => {
    setSelectedPlayerId(id);
    setFlight(drawRandomFlight(id));
  };

  const handleRerollFlight = () => {
    setFlight(drawRandomFlight(selectedPlayerId));
  };

  const setupHole = useCallback(
    (idx: number, targetCourse: GameCourse, player: GamePlayer) => {
      clearFlightTimers();
      const h = targetCourse.holes[idx];
      const w = createHoleWind(targetCourse);
      setHoleIndex(idx);
      setBall({ y: 0, x: 0 });
      setTrail([{ y: 0, x: 0 }]);
      setLie('TEE');
      setStrokesThisHole(0);
      setWind(w);
      setGreenBreak(createGreenBreak(targetCourse));
      setAimOffset(0);
      setAimDepthFrac(0.72);
      setTopspin(0);
      setSidespin(0);
      setAerialZoom(false);
      setShotLogs([]);
      setFlightAnim(null);
      setSwingStage('IDLE');
      setPowerMeter(0);
      setLockedPower(0);
      setSelectedClub(recommendClub(h.yards, 'TEE', player));
      setStatusBanner(`第 ${h.hole} 洞 · Par ${h.par} · ${h.yards} 码 — ${h.tip}`);
    },
    [clearFlightTimers],
  );

  const startNewRound = () => {
    window.scrollTo(0,0);
    setLobby('start');
    const initScores: Record<string, number[]> = {};
    flight.forEach((p) => {
      initScores[p.id] = [];
    });
    roundInstanceIdRef.current = Date.now();
    setPbSubmitBanner(null);
    setScores(initScores);
    setShowScorecardModal(false);
    setConfirmStopRound(false);
    setPhase('PLAYING');
    setupHole(0, course, humanPlayer);
  };

  const stopRoundToLobby = () => {
    clearFlightTimers();
    setFlightAnim(null);
    setSwingStage('IDLE');
    setPowerMeter(0);
    setLockedPower(0);
    setShowScorecardModal(false);
    setConfirmStopRound(false);
    setScores({});
    setHoleIndex(0);
    setPhase('LOBBY');
  };

  // Tour-Pro sweet spot width in accuracy meter (0..100 scale, centered at 50): ~3.8..7.0
  const sweetHalfWidth = useMemo(() => {
    const skill = lie === 'GREEN' ? humanPlayer.putting : humanPlayer.accuracy;
    const greenPenalty = lie === 'GREEN' ? Math.max(0.82, 1 / course.greenSpeed) : 1;
    const liePenalty = lie === 'BUNKER' ? 0.74 : lie === 'ROUGH' ? 0.82 : 1.0;
    const gearForgive = 1 + (equippedClub.item.forgivenessMod ?? 0) * 1.8;
    const base = lie === 'GREEN' ? 5.6 : 5.5;
    return Math.max(
      3.8,
      Math.min(7.0, base * skill * selectedClub.forgiveness * gearForgive * greenPenalty * liePenalty),
    );
  }, [humanPlayer, lie, selectedClub, equippedClub, course.greenSpeed]);

  // Tour-Pro pendulum needle speed multiplier: pressure on putts, brisk on 1W, rough & bunker!
  const needleSpeedMultiplier = useMemo(() => {
    let mult = course.id === 'klgcc' ? 1.08 : course.id === 'the-mines' ? 1.05 : 1.0;
    if (lie === 'BUNKER') mult *= 1.28;
    else if (lie === 'ROUGH') mult *= 1.18;
    else if (lie === 'GREEN') mult *= 1.02;
    else if (selectedClub.id === '1W') mult *= 1.14;
    else if (selectedClub.id === '3W') mult *= 1.08;
    return Math.round(mult * 100) / 100;
  }, [course.id, lie, selectedClub.id]);

  const lieHazardHint = useMemo(() => {
    if (lie === 'BUNKER') return `🏖️ 沙坑 56% · 摆针 ${needleSpeedMultiplier}x`;
    if (lie === 'ROUGH') return `🌿 长草 74% · 摆针 ${needleSpeedMultiplier}x`;
    if (lie === 'GREEN') {
      const effBreak = Math.round(greenBreak * Math.min(1, distRemaining / 10) * 100);
      if (Math.abs(effBreak) < 2) return `⛳ 平直果岭 · 摆针 ${needleSpeedMultiplier}x`;
      const dir = effBreak > 0 ? `右偏坡 ↗（左瞄 ${effBreak}）` : `左偏坡 ↙（右瞄 ${Math.abs(effBreak)}）`;
      return `⛳ 暗线：${dir}`;
    }
    if (selectedClub.id === '1W') return `🪵 一号木职业挑战 · 摆针 ${needleSpeedMultiplier}x`;
    return null;
  }, [lie, needleSpeedMultiplier, greenBreak, distRemaining, selectedClub.id]);

  // Target ideal power % shown as gold marker on the power gauge
  const idealPowerPct = useMemo(() => {
    if (lie === 'GREEN') {
      // Scale putting stroke smoothly down for short tap-ins (so 3ft putts sit comfortably at ~40-60% pull!)
      const maxPutYards = Math.max(2.2, Math.min(34, distRemaining * 1.55));
      const adjusted = distRemaining / course.greenSpeed;
      return Math.min(95, Math.max(20, Math.round((adjusted / maxPutYards) * 100)));
    }
    const lieFactor = lie === 'ROUGH' ? 0.74 : lie === 'BUNKER' ? 0.56 : 1.0;
    const gearDist = 1 + (equippedClub.item.distanceMod ?? 0);
    const maxYards = selectedClub.baseYards * humanPlayer.power * gearDist * lieFactor;
    const windHelp = wind.dirY * wind.speed * (selectedClub.baseYards / 155) * 1.4;
    const needed = Math.max(10, distRemaining - windHelp);
    return Math.min(100, Math.max(20, Math.round((needed / maxYards) * 100)));
  }, [lie, distRemaining, selectedClub, equippedClub, humanPlayer.power, wind, course.greenSpeed]);

  // Finish a hole (record human + simulate 3 AI teammates)
  const finishHole = useCallback(
    (finalHumanStrokes: number) => {
      const holeScores: Record<string, number> = { [humanPlayer.id]: finalHumanStrokes };
      flight.forEach((p) => {
        if (p.id !== humanPlayer.id) {
          holeScores[p.id] = simulateAiHoleScore(p, currentHole, course);
        }
      });

      setScores((prev) => {
        const next: Record<string, number[]> = {};
        flight.forEach((p) => {
          const arr = [...(prev[p.id] ?? [])];
          arr[holeIndex] = holeScores[p.id];
          next[p.id] = arr;
        });
        return next;
      });

      setLastHoleBanter(buildBanter(currentHole.hole, currentHole.par, flight, holeScores, humanPlayer.id));
      setSwingStage('IDLE');
      setPhase('HOLE_SUMMARY');
    },
    [flight, humanPlayer.id, currentHole, course, holeIndex],
  );

  const launchShotFlight = useCallback(
    (
      config: {
        from: BallPos;
        to: BallPos;
        isPutt: boolean;
        isSweet: boolean;
        clubId: string;
        outcome: FlightOutcome;
        calloutText: string;
        isGreatScore?: boolean;
        topspin?: number;
        sidespin?: number;
      },
      onLanded: () => void,
    ) => {
      clearFlightTimers();
      setAerialZoom(false);
      const durationMs = config.isPutt ? 1020 : 1480;
      const peakHeight = config.isPutt
        ? 0
        : config.clubId === 'PW' || config.clubId === 'SW'
          ? 126
          : config.clubId === '1W' || config.clubId === '3W'
            ? 88
            : 106;

      setSwingStage('FLIGHT');
      setFlightAnim({
        id: Date.now(),
        startTime: performance.now(),
        durationMs,
        from: config.from,
        to: config.to,
        isPutt: config.isPutt,
        isSweet: config.isSweet,
        clubId: config.clubId,
        outcome: config.outcome,
        calloutText: config.calloutText,
        peakHeight,
        topspin: config.topspin ?? 0,
        sidespin: config.sidespin ?? 0,
      });

      // Play club impact right at downswing contact
      const tImpact = window.setTimeout(() => {
        playSwingHit(config.isSweet, config.isPutt, soundEnabled);
      }, Math.round(durationMs * 0.13));

      // Play landing splash / cup-drop chime
      const tLandSound = window.setTimeout(() => {
        if (config.outcome === 'WATER') {
          playWaterSplash(soundEnabled);
        } else if (config.outcome === 'HOLED') {
          playCupDrop(Boolean(config.isGreatScore), soundEnabled);
        }
      }, Math.round(durationMs * 0.8));

      // Settle shot state after animation completes
      const tFinish = window.setTimeout(() => {
        setFlightAnim(null);
        setSwingStage('IDLE');
        onLanded();
      }, durationMs + 60);

      flightTimersRef.current = [tImpact, tLandSound, tFinish];
    },
    [clearFlightTimers, soundEnabled],
  );

  // Execute shot physics once both Power & Accuracy are locked
  const executeShot = useCallback(
    (powerPct: number, accuracyVal: number) => {
      const nextStroke = strokesThisHole + 1;
      const errFromCenter = accuracyVal - 50; // negative = pull left, positive = slice right
      const isSweet = Math.abs(errFromCenter) <= sweetHalfWidth;
      const accuracyRatio = errFromCenter / 50; // -1 .. +1
      const maxHoleStrokes = currentHole.par * 2; // Double Par cap (Par 3->6, Par 4->8, Par 5->10)

      // Putting physics on the green (distance-scaled Green Break + accurate remaining position!)
      if (lie === 'GREEN') {
        const maxPutYards = Math.max(2.2, Math.min(34, distRemaining * 1.55));
        const rollYards = (powerPct / 100) * maxPutYards * course.greenSpeed;
        const distDiff = Math.abs(rollYards - distRemaining);
        // Short tap-ins feel less slope break than long lag putts
        const breakScale = Math.min(1, distRemaining / 10);
        const effectiveBreak = greenBreak * breakScale;
        const netLineErr = aimOffset + effectiveBreak + accuracyRatio * 0.22;
        const lateralMissYards = Math.abs(netLineErr) * Math.max(2.6, distRemaining * 0.62);
        const goodLine = Math.abs(netLineErr) <= (distRemaining <= 2.2 ? 0.075 : 0.052);
        const goodSpeed = distDiff <= Math.max(0.85, distRemaining * 0.11);
        const holed =
          (isSweet && goodLine && goodSpeed) ||
          (distRemaining <= 1.25 && Math.abs(errFromCenter) <= sweetHalfWidth * 1.6 && Math.abs(netLineErr) <= 0.1 && distDiff <= 1.1);

        if (holed) {
          const term = scoreTerm(nextStroke, currentHole.par);
          setStatusBanner(`⛳ 推杆滚动中... 路线极正！`);
          launchShotFlight(
            {
              from: ball,
              to: { y: 1, x: 0 },
              isPutt: true,
              isSweet: true,
              clubId: 'PT',
              outcome: 'HOLED',
              calloutText: `🎉 进洞！${term.label}`,
              isGreatScore: nextStroke <= currentHole.par,
            },
            () => {
              setBall({ y: 1, x: 0 });
              setTrail((t) => [...t, { y: 1, x: 0 }]);
              setStrokesThisHole(nextStroke);
              setShotLogs((logs) => [
                {
                  stroke: nextStroke,
                  club: PUTTER.label,
                  yards: Math.round(distRemaining * 3),
                  result: `进洞！${term.label}`,
                },
                ...logs,
              ]);
              setStatusBanner(`🎉 漂亮推杆进洞！本洞 ${nextStroke} 杆（${term.label}）`);
              finishHole(nextStroke);
            },
          );
          return;
        }

        // Missed putt: place ball accurately at remainingAfter yards (NEVER jumps backward!)
        const remainingAfter = Math.max(
          0.6,
          Math.min(distRemaining * 0.82, Math.hypot(distDiff, lateralMissYards)),
        );
        const missAngle = Math.atan2(
          lateralMissYards * Math.sign(netLineErr || 1),
          Math.max(0.35, distDiff),
        );
        const dxYards = Math.sin(missAngle) * remainingAfter;
        const dyYards = Math.cos(missAngle) * remainingAfter;
        const newY = Math.max(0.88, Math.min(0.998, 1 - dyYards / currentHole.yards));
        const newX = Math.max(-0.2, Math.min(0.2, dxYards / 58));
        const feetLeft = Math.max(2, Math.round(remainingAfter * 3));
        const feedback =
          !goodLine && Math.abs(effectiveBreak) >= 0.03
            ? `果岭暗线拐偏了（${effectiveBreak > 0 ? '向右侧滑' : '向左侧滑'}），剩 ${feetLeft} 英尺`
            : rollYards > distRemaining + 1.1
              ? `推大了滚过洞口，剩 ${feetLeft} 英尺回推`
              : rollYards < distRemaining - 1.1
                ? `力道略短，还差 ${feetLeft} 英尺`
                : `擦洞边涮出！还剩 ${feetLeft} 英尺`;

        setStatusBanner('⛳ 果岭推杆滚动中...');
        launchShotFlight(
          {
            from: ball,
            to: { y: newY, x: newX },
            isPutt: true,
            isSweet,
            clubId: 'PT',
            outcome: 'GREEN',
            calloutText: `还差 ${feetLeft} 英尺`,
          },
          () => {
            setBall({ y: newY, x: newX });
            setTrail((t) => [...t, { y: newY, x: newX }]);
            setStrokesThisHole(nextStroke);
            setShotLogs((logs) => [
              { stroke: nextStroke, club: PUTTER.label, yards: Math.round(rollYards * 3), result: feedback },
              ...logs,
            ]);
            setStatusBanner(`果岭推杆：${feedback}`);

            if (nextStroke >= maxHoleStrokes) {
              setStatusBanner(`🛑 已达本洞 Double Par（${maxHoleStrokes} 杆）封顶，捡球进入下一洞！`);
              finishHole(maxHoleStrokes);
            }
          },
        );
        return;
      }

      // Full / Approach / Chip Shot physics (Tour-Pro 2D vector-to-pin ballistics)
      const isOverpower = powerPct > 102;
      const lieFactor = lie === 'ROUGH' ? 0.74 : lie === 'BUNKER' ? 0.56 : 1.0;
      const mishitFactor = isSweet ? 1.0 : Math.max(0.7, 1 - Math.abs(accuracyRatio) * 0.35);
      const gearDist = 1 + (equippedClub.item.distanceMod ?? 0);
      const gearForgive = 1 + (equippedClub.item.forgivenessMod ?? 0) * 1.6;
      const rawCarry =
        selectedClub.baseYards * humanPlayer.power * gearDist * (powerPct / 100) * lieFactor * mishitFactor;
      const windForward = wind.dirY * wind.speed * (selectedClub.baseYards / 155) * 1.4;
      const spinRollYards = topspin * 4.5; // +Topspin rolls further, -Backspin bites & stops faster!
      const totalYards = Math.max(10, Math.round(rawCarry + windForward + spinRollYards));

      // Compute 2D direction vector from current ball toward the pin (0, hole.yards)
      const lateralScale = 58;
      const currY_yd = ball.y * currentHole.yards;
      const currX_yd = ball.x * lateralScale;
      const toPinY = currentHole.yards - currY_yd;
      const toPinX = 0 - currX_yd;
      const toPinDist = Math.hypot(toPinY, toPinX);
      const dirY = toPinDist > 0.1 ? toPinY / toPinDist : 1;
      const dirX = toPinDist > 0.1 ? toPinX / toPinDist : 0;
      const perpX = dirY;
      const perpY = -dirX;

      // Crosswind, sidespin, aimOffset & timing dispersion applied perpendicular to shot line
      const windLateral = (wind.dirX * wind.speed) / 52;
      const spinLateral = sidespin * 0.055;
      const opPenalty = isOverpower && !isSweet ? 1.42 : 1.0;
      const dispersion =
        (accuracyRatio * (isSweet ? 0.08 : 0.96) * opPenalty) / (selectedClub.forgiveness * gearForgive);
      const lateralDevYards = (aimOffset + dispersion + windLateral + spinLateral) * lateralScale;

      const nextY_yd = Math.max(
        6,
        Math.min(currentHole.yards + 16, currY_yd + dirY * totalYards + perpY * lateralDevYards),
      );
      const nextX_yd = Math.max(
        -0.96 * lateralScale,
        Math.min(0.96 * lateralScale, currX_yd + dirX * totalYards + perpX * lateralDevYards),
      );
      const newY = nextY_yd / currentHole.yards;
      const newX = nextX_yd / lateralScale;
      const shotTopspin = topspin;
      const shotSidespin = sidespin;
      const perfectTag = isSweet ? '★ PERFECT! ' : isOverpower ? '🔥 OVERPOWER! ' : '';

      const distAfter = distanceToPinYards({ y: newY, x: newX }, currentHole);

      // Rare miraculous chip-in / hole-in-one (<= 0.7 yd + PERFECT)
      if (distAfter <= 0.7 && isSweet) {
        const term = scoreTerm(nextStroke, currentHole.par);
        setStatusBanner(`✨ ${selectedClub.label} 完美起飞，直奔旗杆！！`);
        launchShotFlight(
          {
            from: ball,
            to: { y: 1, x: 0 },
            isPutt: false,
            isSweet: true,
            clubId: selectedClub.id,
            outcome: 'HOLED',
            calloutText: `🤯 ★ PERFECT! 直接进洞！${term.label}`,
            isGreatScore: true,
            topspin: shotTopspin,
            sidespin: shotSidespin,
          },
          () => {
            setBall({ y: 1, x: 0 });
            setTrail((t) => [...t, { y: 1, x: 0 }]);
            setStrokesThisHole(nextStroke);
            setShotLogs((logs) => [
              { stroke: nextStroke, club: selectedClub.label, yards: totalYards, result: `神仙球直接进洞！${term.label}` },
              ...logs,
            ]);
            setStatusBanner(`🤯 不可思议！${selectedClub.label} ${totalYards} 码直接进洞（${term.label}）！`);
            finishHole(nextStroke);
          },
        );
        return;
      }

      // Check water hazard
      const center = fairwayCenterAt(newY, currentHole.curve);
      const inWater =
        (currentHole.water === 'left' && newX < -0.56 && newY > 0.25 && newY < 0.92) ||
        (currentHole.water === 'right' && newX > 0.56 && newY > 0.25 && newY < 0.92) ||
        (currentHole.water === 'front-green' && newY > 0.78 && newY < 0.91 && Math.abs(newX) < 0.45) ||
        (currentHole.water === 'carry' && newY > 0.42 && newY < 0.65);

      if (inWater) {
        const penaltyTotal = nextStroke + 1;
        const baseDropY = Math.max(0.15, newY - 0.14);
        const dropY =
          currentHole.water === 'carry'
            ? Math.min(0.4, baseDropY)
            : currentHole.water === 'front-green'
              ? Math.min(0.76, baseDropY)
              : baseDropY;
        const dropX = fairwayCenterAt(dropY, currentHole.curve);
        const dropPos = { y: dropY, x: dropX };
        setStatusBanner(`😬 ${selectedClub.label} 飞向水障区域...`);
        launchShotFlight(
          {
            from: ball,
            to: { y: newY, x: newX },
            isPutt: false,
            isSweet: false,
            clubId: selectedClub.id,
            outcome: 'WATER',
            calloutText: '💦 SPLASH！下水罚 1 杆',
            topspin: shotTopspin,
            sidespin: shotSidespin,
          },
          () => {
            setBall(dropPos);
            setTrail((t) => [...t, dropPos]);
            setLie('ROUGH');
            setStrokesThisHole(penaltyTotal);
            setTopspin(0);
            setSidespin(0);
            setAimOffset(0);
            setSelectedClub(recommendClub(distanceToPinYards(dropPos, currentHole), 'ROUGH', humanPlayer));
            setShotLogs((logs) => [
              { stroke: nextStroke, club: selectedClub.label, yards: totalYards, result: '💦 下水！罚 1 杆水边抛球' },
              ...logs,
            ]);
            setStatusBanner(`💦 哎呀，球落入水障！罚 1 杆后在球道边抛球（当前第 ${penaltyTotal} 杆）`);
            if (penaltyTotal >= maxHoleStrokes) {
              setStatusBanner(`💦 下水罚杆后已达本洞 Double Par（${maxHoleStrokes} 杆）封顶，捡球前往下一洞！`);
              finishHole(maxHoleStrokes);
            }
          },
        );
        return;
      }

      // Check green landing (tight Tour-Pro 16-yard target green!)
      if (distAfter <= 16) {
        const greenPos = { y: Math.min(0.99, Math.max(0.88, newY)), x: Math.max(-0.22, Math.min(0.22, newX)) };
        const feet = Math.max(3, Math.round(distanceToPinYards(greenPos, currentHole) * 3));
        setStatusBanner(`🎯 ${selectedClub.label} 漂亮高弹道，飞向果岭！`);
        launchShotFlight(
          {
            from: ball,
            to: greenPos,
            isPutt: false,
            isSweet,
            clubId: selectedClub.id,
            outcome: 'GREEN',
            calloutText: `${perfectTag}🎯 上果岭！${totalYards} 码 · 距洞 ${feet} 尺`,
            topspin: shotTopspin,
            sidespin: shotSidespin,
          },
          () => {
            setBall(greenPos);
            setTrail((t) => [...t, greenPos]);
            setLie('GREEN');
            setStrokesThisHole(nextStroke);
            setSelectedClub(PUTTER);
            setAimOffset(0);
            setTopspin(0);
            setSidespin(0);
            setShotLogs((logs) => [
              {
                stroke: nextStroke,
                club: selectedClub.label,
                yards: totalYards,
                result: `🎯 漂亮上果岭！距旗杆 ${feet} 英尺`,
              },
              ...logs,
            ]);
            setStatusBanner(`🎯 上果岭成功！距离洞口约 ${feet} 英尺（${course.greenSpeedLabel}），准备推杆！`);
            if (nextStroke >= maxHoleStrokes) {
              setStatusBanner(`🛑 已达本洞 Double Par（${maxHoleStrokes} 杆）封顶，捡球进入下一洞！`);
              finishHole(maxHoleStrokes);
            }
          },
        );
        return;
      }

      // Check bunker or rough or fairway (narrower championship fairway + discrete greenside bunkers)
      const offCenter = Math.abs(newX - center);
      const fwHalf = 0.27 * currentHole.fairwayWidth;
      const escapedCurrentBunker = lie === 'BUNKER' && totalYards >= 22 && powerPct >= 30 && (isSweet || Math.abs(accuracyRatio) <= 0.65);
      const inBunker =
        !escapedCurrentBunker &&
        newY > 0.74 &&
        newY < 0.91 &&
        offCenter > fwHalf * 0.92 &&
        offCenter < fwHalf + 0.24 &&
        ((currentHole.bunker === 'left' && newX < center) ||
          (currentHole.bunker === 'right' && newX > center) ||
          currentHole.bunker === 'both' ||
          (currentHole.bunker === 'front' && newY > 0.77 && newY < 0.89));

      let nextLie: BallLie = 'FAIRWAY';
      let lieMsg = isSweet ? '★ PERFECT 甜点击球！稳稳落在球道中央' : '落在球道内，位置不错';
      let outcome: FlightOutcome = 'FAIRWAY';
      let callout = isSweet ? `★ PERFECT! ${totalYards} 码` : `${perfectTag}⛳ ${totalYards} 码 · 球道`;

      if (inBunker) {
        nextLie = 'BUNKER';
        lieMsg = '🏖️ 掉进沙坑！下一杆注意选 SW 脱困';
        outcome = 'BUNKER';
        callout = `🏖️ 进沙坑 · ${totalYards} 码`;
      } else if (offCenter > fwHalf) {
        nextLie = 'ROUGH';
        lieMsg = newX < center ? '🌿 偏左进长草区，下杆距离约打 7.4 折' : '🌿 偏右进长草区，下杆距离约打 7.4 折';
        outcome = 'ROUGH';
        callout = `🌿 长草区 · ${totalYards} 码`;
      }

      const nextPos = { y: newY, x: newX };
      setStatusBanner(`⛳ ${selectedClub.label} 击球出膛，3D 镜头追踪飞行中...`);
      launchShotFlight(
        {
          from: ball,
          to: nextPos,
          isPutt: false,
          isSweet,
          clubId: selectedClub.id,
          outcome,
          calloutText: callout,
          topspin: shotTopspin,
          sidespin: shotSidespin,
        },
        () => {
          setBall(nextPos);
          setTrail((t) => [...t, nextPos]);
          setLie(nextLie);
          setStrokesThisHole(nextStroke);
          setTopspin(0);
          setSidespin(0);
          setAimOffset(0);
          setSelectedClub(recommendClub(distAfter, nextLie, humanPlayer));
          setShotLogs((logs) => [
            { stroke: nextStroke, club: selectedClub.label, yards: totalYards, result: `${totalYards} 码 · ${lieMsg}` },
            ...logs,
          ]);
          setStatusBanner(`${selectedClub.label} 打出 ${totalYards} 码 — ${lieMsg}（剩余 ${Math.round(distAfter)} 码）`);

          if (nextStroke >= maxHoleStrokes) {
            setStatusBanner(`🛑 已达本洞 Double Par（${maxHoleStrokes} 杆）封顶，捡球进入下一洞！`);
            finishHole(maxHoleStrokes);
          }
        },
      );
    },
    [
      strokesThisHole,
      sweetHalfWidth,
      currentHole,
      lie,
      distRemaining,
      course.greenSpeed,
      course.greenSpeedLabel,
      selectedClub,
      equippedClub,
      humanPlayer,
      wind,
      greenBreak,
      ball,
      aimOffset,
      topspin,
      sidespin,
      finishHole,
      launchShotFlight,
    ],
  );

  // Drag directly on the 2.5D course canvas to move Golf Clash Bullseye Target Ring
  const handleCanvasDragAim = useCallback(
    (deltaAimOffset: number, deltaDepthFrac: number) => {
      setAimOffset((v) => Math.max(-0.28, Math.min(0.28, Math.round((v + deltaAimOffset) * 1000) / 1000)));
      if (lie !== 'GREEN') {
        setAimDepthFrac((v) => Math.max(0.38, Math.min(0.94, Math.round((v + deltaDepthFrac) * 1000) / 1000)));
      }
    },
    [lie],
  );

  const handleSimCurrentHole = () => {
    const simulated = simulateAiHoleScore(humanPlayer, currentHole, course);
    finishHole(simulated);
  };

  const handleNextHole = () => {
    if (holeIndex + 1 >= activeHoles.length) {
      setPhase('FINISHED');
    } else {
      setPhase('PLAYING');
      setupHole(holeIndex + 1, course, humanPlayer);
    }
  };

  // Live 4-Ball Leaderboard calculations
  const leaderboard = useMemo(() => {
    const playedPar = activeHoles
      .slice(0, scores[humanPlayer.id]?.length ?? 0)
      .reduce((acc, h) => acc + h.par, 0);

    return flight
      .map((p) => {
        const arr = scores[p.id] ?? [];
        const total = arr.reduce((a, b) => a + b, 0);
        const holesPlayed = arr.length;
        const toPar = holesPlayed > 0 ? total - playedPar : 0;
        const birdies = arr.filter((s, idx) => s <= (activeHoles[idx]?.par ?? 4) - 1).length;
        const pars = arr.filter((s, idx) => s === (activeHoles[idx]?.par ?? 4)).length;
        return { player: p, total, holesPlayed, toPar, birdies, pars, holeScores: arr };
      })
      .sort((a, b) => a.total - b.total || a.player.rank - b.player.rank);
  }, [flight, scores, activeHoles, humanPlayer.id]);

  // Shareable group chat text report
  const matchReportText = useMemo(() => {
    const totalPar = activeHoles.reduce((a, b) => a + b.par, 0);
    const lines = [
      `⛳ 【KL Fairway ${holeCount}洞四人约战战报】`,
      `📍 球场：${course.nameZh} (Par ${totalPar})`,
      `👥 随机4人组：${flight.map((f) => f.code).join(' / ')}`,
      `————————————`,
      ...leaderboard.map((row, i) => {
        const medal = i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : '🧋';
        const meTag = row.player.id === humanPlayer.id ? ' (我)' : '';
        return `${medal} ${row.player.code}${meTag}：${row.total} 杆 (${formatToPar(row.toPar)}) · ${row.birdies}鸟 ${row.pars}帕`;
      }),
      `————————————`,
      `第 4 名记得请大家喝冰茶！谁不服再来一局！`,
    ];
    return lines.join('\n');
  }, [activeHoles, holeCount, course.nameZh, flight, leaderboard, humanPlayer.id]);

  const handleCopyReport = async () => {
    try {
      await navigator.clipboard.writeText(matchReportText);
      setCopiedReport(true);
      setTimeout(() => setCopiedReport(false), 2200);
    } catch {
      // ignore
    }
  };

  const handleAvatarModalSaved = (
    playerId: CoreMemberId,
    config: CustomAvatarConfig,
    scope: 'cloud' | 'local',
  ) => {
    setLocalAvatars((prev) => ({ ...prev, [playerId]: config }));
    setAvatarToast(
      scope === 'cloud'
        ? `✅ 已将 ${playerId.toUpperCase()} 的专属卡通形象同步到云端，全队 7 人均可见！`
        : `✅ 已在本地保存 ${playerId.toUpperCase()} 的专属卡通形象（登录后可同步云端）`,
    );
    window.setTimeout(() => setAvatarToast(null), 4200);
    if (scope === 'cloud' && onAvatarSaved) {
      void onAvatarSaved();
    }
  };

  const handleBagModalSaved = (
    playerId: CoreMemberId,
    bag: MemberBagConfig,
    scope: 'cloud' | 'local',
  ) => {
    setLocalBags((prev) => ({ ...prev, [playerId]: bag }));
    setAvatarToast(
      scope === 'cloud'
        ? `🎒 已将 ${playerId.toUpperCase()} 的 6 槽球包装备库同步到云端，全队均可见！`
        : `🎒 已在本地保存 ${playerId.toUpperCase()} 的球包装备库（登录后可云端同步）`,
    );
    window.setTimeout(() => setAvatarToast(null), 4200);
    if (scope === 'cloud' && onAvatarSaved) {
      void onAvatarSaved();
    }
  };

  const openBagFor = (memberId: CoreMemberId) => {
    setBagModalPlayerId(memberId);
    setBagModalOpen(true);
  };

  // Auto-submit the human player's completed round to the per-course Game PB Leaderboard
  useEffect(() => {
    if (phase !== 'FINISHED') return;
    const roundId = roundInstanceIdRef.current;
    if (!roundId || submittedRoundIdRef.current === roundId) return;
    const humanRow = leaderboard.find((row) => row.player.id === humanPlayer.id);
    if (!humanRow || humanRow.holesPlayed < activeHoles.length) return;

    submittedRoundIdRef.current = roundId;
    setPbBoardCourseId(course.id);
    setPbBoardHoles(holeCount);

    if (currentUser) {
      setWeeklyNotice('正在同步周榜…');
      void clubHub(currentUser,{course:course.id, holes:holeCount, total:humanRow.total})
        .then(hub => {
          setWeeklyNotice(hub.practice ? '已记入本机练习榜，不计入云端周榜。' : '本场已计入周榜，按本周最佳成绩排名。');
          setWeekRevision(v => v+1);
        })
        .catch(() => setWeeklyNotice('周榜同步未成功，本场成绩未确认。'));
    } else setWeeklyNotice('周榜仅记录登录后完成的比赛。');

    void submitGameScore({
      currentUser,
      courseId: course.id,
      holeCount,
      score: humanRow.total,
      toPar: humanRow.toPar,
      birdies: humanRow.birdies,
      pars: humanRow.pars,
    })
      .then((res) => {
        setLocalGamePbs((prev) => [
          ...prev.filter((item) => item.id !== res.entry.id),
          res.entry,
        ]);
        const scopeTag = res.scope === 'cloud' ? '（已同步云端全员榜单）' : '（已保存至本机榜单）';
        setPbSubmitBanner(
          res.isNewPb
            ? `🔥 新纪录！你以「${res.entry.displayName}」打出 ${res.entry.bestScore} 杆（${formatToPar(res.entry.toPar)}），已刷新【${course.nameZh} · ${holeCount}洞】游戏 PB！${scopeTag}`
            : `⛳ 本局成绩已计入「${res.entry.displayName}」战绩（当前【${course.nameZh} · ${holeCount}洞】个人游戏 PB 为 ${res.entry.bestScore} 杆）${scopeTag}`,
        );
        if (res.scope === 'cloud' && onAvatarSaved) {
          void onAvatarSaved();
        }
      })
      .catch(() => {
        // ignore transient submission errors
      });
  }, [
    phase,
    leaderboard,
    humanPlayer.id,
    activeHoles.length,
    course.id,
    course.nameZh,
    holeCount,
    currentUser,
    onAvatarSaved,
  ]);

  const renderCoursePbBoard = (targetCourseId: string, targetHoles: 9 | 18, allowSwitch: boolean) => {
    const targetCourse = GAME_COURSES.find((c) => c.id === targetCourseId) ?? GAME_COURSES[0];
    const entries = mergedGamePbs.filter(
      (item) => item.courseId === targetCourseId && item.holeCount === targetHoles,
    );

    return (
      <div className="rounded-2xl border border-[#C59B42]/45 bg-white p-5 shadow-sm">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="flex items-center gap-2 text-base font-bold text-[#0E3B2B]">
              <Trophy className="h-4 w-4 text-[#C59B42]" />
              <span>
                {allowSwitch ? '各球场小游戏 PB 排行榜' : `${targetCourse.nameZh} · ${targetHoles} 洞游戏 PB 排行榜`}
              </span>
            </h3>
            <p className="mt-0.5 text-[11px] text-[#5B6E64]">
              仅统计真实玩家完赛成绩（7 位球友显示代码 · 非 7 人注册用户显示用户名 · 未登录显示 访客1/2/3）
            </p>
          </div>

          {allowSwitch && (
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-xl bg-[#F3F1E8] p-1 text-xs">
                {GAME_COURSES.map((c) => {
                  const active = c.id === targetCourseId;
                  return (
                    <button
                      key={`pb-tab-${c.id}`}
                      type="button"
                      onClick={() => setPbBoardCourseId(c.id)}
                      className={`cursor-pointer rounded-lg px-2.5 py-1 font-bold transition ${
                        active
                          ? 'bg-[#0E3B2B] text-[#E5C16C] shadow-xs'
                          : 'text-[#4A5E53] hover:text-[#0E3B2B]'
                      }`}
                    >
                      {c.nameZh.replace(' 主场', '').replace(' 西场', '')}
                    </button>
                  );
                })}
              </div>

              <div className="inline-flex rounded-xl bg-[#F3F1E8] p-1 text-xs">
                {([18, 9] as const).map((hc) => (
                  <button
                    key={`pb-holes-${hc}`}
                    type="button"
                    onClick={() => setPbBoardHoles(hc)}
                    className={`cursor-pointer rounded-lg px-2.5 py-1 font-bold transition ${
                      targetHoles === hc
                        ? 'bg-[#C59B42] text-[#0E3B2B]'
                        : 'text-[#4A5E53] hover:text-[#0E3B2B]'
                    }`}
                  >
                    {hc}洞
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {entries.length === 0 ? (
          <div className="mt-4 rounded-xl border border-dashed border-[#14533C]/20 bg-[#FAF8F2] px-4 py-6 text-center">
            <div className="text-sm font-bold text-[#0E3B2B]">
              ⛳ 【{targetCourse.nameZh} · {targetHoles} 洞】排行榜虚位以待！
            </div>
            <p className="mt-1 text-xs text-[#5B6E64]">
              当前还没有玩家在此球场完成 {targetHoles} 洞游戏，完成一局即可抢占榜首成为球场纪录保持者！
            </p>
          </div>
        ) : (
          <div className="mt-4 space-y-2">
            {entries.map((entry, idx) => {
              const medal = idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : `#${idx + 1}`;
              const roleBadge =
                entry.playerType === 'squad'
                  ? { text: '核心球友', cls: 'bg-[#0E3B2B] text-[#E5C16C]' }
                  : entry.playerType === 'registered'
                    ? { text: '注册球友', cls: 'bg-sky-100 text-sky-900' }
                    : { text: '访客玩家', cls: 'bg-slate-200 text-slate-700' };
              return (
                <div
                  key={entry.id}
                  className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-xs ${
                    idx === 0
                      ? 'border-[#C59B42] bg-[#FAF7EE]'
                      : 'border-[#14533C]/12 bg-[#FCFBF8]'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <span className="font-mono-num w-6 text-center text-sm font-extrabold text-[#0E3B2B]">
                      {medal}
                    </span>
                    <div>
                      <div className="flex items-center gap-1.5">
                        <span className="text-sm font-extrabold text-[#0E3B2B]">
                          {entry.displayName}
                        </span>
                        <span className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${roleBadge.cls}`}>
                          {roleBadge.text}
                        </span>
                      </div>
                      <div className="mt-0.5 text-[10px] text-[#64786D]">
                        {entry.birdies} 鸟 · {entry.pars} 帕 · 完赛 {entry.roundsPlayed} 局
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <span
                      className={`font-mono-num rounded-lg px-2 py-0.5 text-xs font-bold ${
                        entry.toPar < 0
                          ? 'bg-emerald-100 text-emerald-800'
                          : entry.toPar === 0
                            ? 'bg-[#E8F0EC] text-[#0E3B2B]'
                            : 'bg-[#F3F1E8] text-[#7A5913]'
                      }`}
                    >
                      {formatToPar(entry.toPar)}
                    </span>
                    <span className="font-mono-num rounded-lg bg-[#0E3B2B] px-2.5 py-1 text-sm font-extrabold text-[#E5C16C]">
                      {entry.bestScore} 杆
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  };

  // =========================================================================
  // RENDER: LOBBY
  // =========================================================================
  if (phase === 'LOBBY') {
    return (
      <section className="space-y-3 pb-24">
        {avatarToast && (
          <div className="rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-2.5 text-xs font-bold text-emerald-900 shadow-sm">
            {avatarToast}
          </div>
        )}
        <h2 className="text-lg font-extrabold text-[#0E3B2B]">吉隆坡球友挑战赛</h2>
        <ChannelTabs
          label="小游戏大厅"
          items={
            [
              ['start', '开球'],
              ['course', '球场'],
              ['player', '人物'],
              ['gear', '装备'],
              ['boards', '排行榜'],
            ] as const
          }
          value={lobby}
          onChange={setLobby}
        />
        {lobby === 'start' && (
          <>
            <div className="space-y-4 rounded-2xl bg-gradient-to-br from-[#0E3B2B] to-[#14533C] p-5 text-white">
              <p className="text-sm text-[#E5C16C]">{humanPlayer.code} · 4 人同组</p>
              <h3 className="text-xl font-bold">{course.nameZh}</h3>
              <div className="inline-flex self-start rounded-xl bg-black/25 p-1 text-xs">
                <button
                  onClick={() => {
                    setHoleCount(18);
                    setPbBoardHoles(18);
                  }}
                  className={`cursor-pointer rounded-lg px-3.5 py-2 font-bold transition ${
                    holeCount === 18 ? 'bg-[#C59B42] text-[#0E3B2B]' : 'text-[#CBE0D4] hover:text-white'
                  }`}
                >
                  标准 18 洞
                </button>
                <button
                  onClick={() => {
                    setHoleCount(9);
                    setPbBoardHoles(9);
                  }}
                  className={`cursor-pointer rounded-lg px-3.5 py-2 font-bold transition ${
                    holeCount === 9 ? 'bg-[#C59B42] text-[#0E3B2B]' : 'text-[#CBE0D4] hover:text-white'
                  }`}
                >
                  快速前 9 洞
                </button>
              </div>

              <button
                type="button"
                onClick={startNewRound}
                className="flex min-h-14 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#E5C16C] text-lg font-bold text-[#0E3B2B]"
              >
                <Play size={20} />
                立即开球 · {holeCount} 洞
              </button>
              <p className="text-sm text-white/85">拖动靶心瞄准，下拉蓄力，摆针到中心时击球。</p>
            </div>
            <div className="rounded-2xl border-2 border-[#C59B42]/55 bg-[#FAF7EE] p-5 shadow-sm">
              <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-base font-bold text-[#0E3B2B]">今日同组球友</h3>
                    <button
                      onClick={handleRerollFlight}
                      className="cursor-pointer inline-flex items-center gap-1 min-h-10 rounded-lg border border-[#14533C]/20 bg-white px-2.5 py-1 text-xs font-semibold text-[#0E3B2B] transition hover:bg-[#E8F0EC]"
                    >
                      <Shuffle className="h-3.5 w-3.5" />
                      重新抽签换队友
                    </button>
                  </div>
                  <p className="mt-1.5 text-xs font-semibold text-[#64786D]">
                    可在上方切换球场、人物和装备。
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2.5">
                    {resolvedFlight.map((member, idx) => (
                      <div
                        key={member.id}
                        className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs ${
                          idx === 0
                            ? 'border-[#C59B42] bg-[#0E3B2B] text-white'
                            : 'border-[#14533C]/15 bg-white text-[#18241E]'
                        }`}
                      >
                        <span
                          className="flex h-6 w-6 items-center justify-center rounded-full text-[10px] font-bold text-white"
                          style={{ backgroundColor: idx === 0 ? '#C59B42' : member.avatarBg }}
                        >
                          {member.code}
                        </span>
                        <div>
                          <div className="font-bold">
                            {member.code} {idx === 0 ? '(你操控)' : '(AI 同组)'}
                          </div>
                          <div className={`text-[10px] ${idx === 0 ? 'text-[#CBE0D4]' : 'text-[#64786D]'}`}>
                            实力 #{member.rank} · PB {member.pb}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </>
        )}
        {lobby === 'course' && (
          <div className="rounded-2xl border border-[#14533C]/15 bg-white p-5 shadow-sm">
            <h3 className="flex items-center gap-2 text-base font-bold text-[#0E3B2B]">
              <Flag className="h-4 w-4 text-[#C59B42]" />
              选择开球球场
            </h3>
            <div className="mt-3 grid gap-3 md:grid-cols-3">
              {GAME_COURSES.map((c) => {
                const active = c.id === selectedCourseId;
                const courseLeader = mergedGamePbs.find(
                  (item) => item.courseId === c.id && item.holeCount === holeCount,
                );
                return (
                  <button
                    key={c.id}
                    onClick={() => {
                      setSelectedCourseId(c.id);
                      setPbBoardCourseId(c.id);
                    }}
                    className={`cursor-pointer text-left rounded-xl border p-4 transition ${
                      active
                        ? 'border-[#C59B42] bg-[#FAF7EE] ring-2 ring-[#C59B42]/25'
                        : 'border-[#14533C]/15 bg-[#FCFBF8] hover:border-[#14533C]/40'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-base font-bold text-[#0E3B2B]">{c.nameZh}</span>
                      <span className="font-mono-num rounded bg-[#0E3B2B] px-2 py-0.5 text-[11px] font-bold text-[#E5C16C]">
                        Par {c.par}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-[#54685D]">{c.subtitle}</p>
                    <div className="mt-3 flex items-center justify-between border-t border-[#14533C]/10 pt-2 text-[11px] text-[#64786D]">
                      <span>{c.difficultyLabel}</span>
                      <span className="font-semibold text-[#14533C]">{c.greenSpeedLabel}</span>
                    </div>
                    <div className="mt-2 rounded-lg bg-[#0E3B2B]/6 px-2.5 py-1 text-[10px] font-bold text-[#0E3B2B]">
                      {courseLeader
                        ? `🏆 ${holeCount}洞纪录：${courseLeader.displayName} · ${courseLeader.bestScore} 杆 (${formatToPar(courseLeader.toPar)})`
                        : `🏆 ${holeCount}洞纪录：暂无记录，等你登顶`}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}
        {lobby === 'player' && (
          <>
            <div className="rounded-2xl bg-[#0E3B2B] p-4 text-white">
              <div className="space-y-2">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-bold text-[#E5C16C]">
                    🎨 周六破九小分队 · 7 位球友专属卡通形象与球包装备库
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => openBagFor(selectedPlayerId as CoreMemberId)}
                      className="cursor-pointer inline-flex items-center gap-1.5 rounded-xl border border-[#E5C16C]/60 bg-white/12 px-3.5 py-2 text-xs font-extrabold text-[#FDE68A] shadow-md transition hover:bg-white/22"
                    >
                      <Briefcase className="h-3.5 w-3.5" />
                      球包装备库 (WITB)
                    </button>
                    <button
                      type="button"
                      onClick={() => setCustomizerOpen(true)}
                      className="cursor-pointer inline-flex items-center gap-1.5 rounded-xl bg-[#C59B42] px-3.5 py-2 text-xs font-extrabold text-[#0E3B2B] shadow-md transition hover:bg-[#D8B25C]"
                    >
                      <Palette className="h-3.5 w-3.5" />
                      捏脸换装 · 自定义形象
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-7">
                  {syncedPlayers.map((p) => {
                    const active = p.id === selectedPlayerId;
                    return (
                      <button
                        key={`hero-char-${p.id}`}
                        type="button"
                        onClick={() => handleSelectHuman(p.id)}
                        className={`cursor-pointer group rounded-2xl p-1.5 transition ${
                          active
                            ? 'bg-[#C59B42] ring-2 ring-[#FDE68A] shadow-lg -translate-y-0.5'
                            : 'bg-white/10 hover:bg-white/20'
                        }`}
                      >
                        <GolferFullCartoon
                          playerId={p.id}
                          code={p.code}
                          rank={p.rank}
                          pb={p.pb}
                          active={active}
                          avatarOverride={mergedAvatars[p.id]}
                        />
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>{' '}
            <div className="rounded-2xl border border-[#14533C]/15 bg-white p-5 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="flex items-center gap-2 text-base font-bold text-[#0E3B2B]">
                  <Users className="h-4 w-4 text-[#C59B42]" />
                  选择出战人物（7 位球友按真实实力从高到低排列）
                </h3>
                <span className="text-xs text-[#64786D]">
                  不同人物拥有不同挥杆距离与甜点宽容度，但手感好人人都能赢 ADX！
                </span>
              </div>

              <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {syncedPlayers.map((p) => {
                  const active = p.id === selectedPlayerId;
                  return (
                    <button
                      key={p.id}
                      onClick={() => handleSelectHuman(p.id)}
                      className={`cursor-pointer text-left rounded-xl border p-3.5 transition ${
                        active
                          ? 'border-[#C59B42] bg-[#FAF7EE] ring-2 ring-[#C59B42]/30'
                          : 'border-[#14533C]/12 bg-[#FCFBF8] hover:border-[#14533C]/35'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2.5">
                          <GolferAvatarPortrait
                            playerId={p.id}
                            avatarOverride={mergedAvatars[p.id]}
                            size={42}
                          />
                          <div>
                            <div className="flex items-center gap-1.5 text-sm font-bold text-[#0E3B2B]">
                              <span>{p.code}</span>
                              {p.isMe && (
                                <span className="rounded bg-[#C59B42] px-1.5 py-0.5 text-[10px] font-bold text-[#0E3B2B]">
                                  站长本人
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-[#64786D]">
                              实力 #{p.rank} · PB {p.pb}
                            </div>
                          </div>
                        </div>
                      </div>
                      <p className="mt-2 text-[11px] font-semibold text-[#14533C]">{p.title}</p>
                      <p className="mt-0.5 text-[11px] text-[#5B6E64] line-clamp-1">{p.signatureLine}</p>

                      {/* Mini Skill Bars */}
                      <div className="mt-2.5 space-y-1 text-[10px] text-[#5B6E64]">
                        <div className="flex items-center gap-2">
                          <span className="w-7">距离</span>
                          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[#E5ECE7]">
                            <div
                              className="h-full rounded-full bg-[#0E3B2B]"
                              style={{ width: `${Math.min(100, Math.round((p.power / 1.15) * 100))}%` }}
                            />
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="w-7">精准</span>
                          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[#E5ECE7]">
                            <div
                              className="h-full rounded-full bg-[#C59B42]"
                              style={{ width: `${Math.min(100, Math.round((p.accuracy / 1.2) * 100))}%` }}
                            />
                          </div>
                        </div>
                      </div>
                      <div className="mt-2 flex items-center justify-between border-t border-[#14533C]/10 pt-2 text-[10px]">
                        <span className="truncate text-[#4B6156]">
                          {(() => {
                            const drv = findEquipmentItem(
                              'driver',
                              resolveMemberBag(p.id, mergedBags).driver,
                            );
                            return drv.id === NONE_EQUIPMENT_ID
                              ? '🪵 一号木：无'
                              : `🪵 ${drv.brand} ${drv.model}`;
                          })()}
                        </span>
                        <span
                          role="button"
                          tabIndex={0}
                          onClick={(e) => {
                            e.stopPropagation();
                            openBagFor(p.id as CoreMemberId);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.stopPropagation();
                              openBagFor(p.id as CoreMemberId);
                            }
                          }}
                          className="shrink-0 rounded bg-[#0E3B2B]/10 px-1.5 py-0.5 font-bold text-[#0E3B2B] hover:bg-[#0E3B2B] hover:text-[#E5C16C]"
                        >
                          🎒 装备
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </>
        )}
        {lobby === 'gear' && (
          <div className="mt-4 rounded-xl border border-[#14533C]/15 bg-[#FAF8F2] p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold text-[#0E3B2B]">
                <Briefcase className="h-4 w-4 text-[#C59B42]" />
                <span>{humanPlayer.code} 当前主战装备库（6 大核心槽位 · 开球直接生效）</span>
              </div>
              <button
                type="button"
                onClick={() => openBagFor(humanPlayer.id as CoreMemberId)}
                className="cursor-pointer rounded-lg bg-[#0E3B2B] px-3 py-1 text-[11px] font-bold text-[#E5C16C] transition hover:bg-[#14533C]"
              >
                打开装备库更换球杆 →
              </button>
            </div>
            <div className="mt-2.5 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
              {EQUIPMENT_SLOTS.map((slot) => {
                const eq = findEquipmentItem(slot.id, activePlayerBag[slot.id]);
                const isNone = eq.id === NONE_EQUIPMENT_ID;
                const sh =
                  slot.hasShaft && !isNone
                    ? findShaftItem(slot.id as ShaftSlotId, activePlayerBag.shafts?.[slot.id as ShaftSlotId])
                    : null;
                return (
                  <button
                    key={slot.id}
                    type="button"
                    onClick={() => openBagFor(humanPlayer.id as CoreMemberId)}
                    className="cursor-pointer rounded-xl border border-[#14533C]/12 bg-white px-2.5 py-2 text-left transition hover:border-[#C59B42]"
                  >
                    <div className="text-[10px] font-semibold text-[#64786D]">
                      {slot.icon} {slot.labelZh}
                    </div>
                    <div className="mt-0.5 truncate text-[11px] font-extrabold text-[#0E3B2B]">
                      {isNone ? '无' : eq.brand}
                    </div>
                    <div className="truncate text-[10px] font-semibold text-[#7A5913]">
                      {isNone ? '未装备' : eq.model}
                    </div>
                    {sh && (
                      <div className="mt-0.5 truncate text-[9px] text-[#5B6E64]">
                        杆身：{sh.id === 'stock' ? 'Stock' : sh.model}
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}
        {lobby === 'boards' && (
          <>
            <ChannelTabs
              label="小游戏排行榜"
              items={
                [
                  ['weekly', '小游戏周榜'],
                  ['pb', '球场纪录'],
                ] as const
              }
              value={board}
              onChange={setBoard}
            />
            {board === 'weekly' && (
              <GameWeeks
                user={currentUser}
                stats={memberStats}
                pbs={mergedGamePbs}
                key={currentUser?.id}
                initial={{ course: course.id, holes: holeCount }}
                onPlay={(choice) => {
                  setSelectedCourseId(choice.course);
                  setHoleCount(choice.holes);
                  setPbBoardCourseId(choice.course);
                  setPbBoardHoles(choice.holes);
                  setLobby('start');
                  window.scrollTo(0, 0);
                }}
              />
            )}

            {board === 'pb' && renderCoursePbBoard(pbBoardCourseId, pbBoardHoles, true)}
          </>
        )}
        {/* 7-Member Custom Avatar Studio Modal */}
        <AvatarCustomizerModal
          isOpen={customizerOpen}
          initialPlayerId={selectedPlayerId as CoreMemberId}
          loggedInMemberId={loggedInMemberId}
          memberStats={memberStats}
          avatarsMap={mergedAvatars}
          onClose={() => setCustomizerOpen(false)}
          onSaved={handleAvatarModalSaved}
        />

        {/* 7-Member Golf Equipment Bag Modal */}
        <EquipmentBagModal
          isOpen={bagModalOpen}
          initialPlayerId={bagModalPlayerId}
          loggedInMemberId={loggedInMemberId}
          memberStats={memberStats}
          avatarsMap={mergedAvatars}
          bagsMap={mergedBags}
          onClose={() => setBagModalOpen(false)}
          onSaved={handleBagModalSaved}
        />

        {/* Floating Centered Oval Start Game Pill (Safe from iPhone rounded bottom corners) */}
        {lobby!=='start' && typeof document !== 'undefined' &&
          !customizerOpen &&
          !bagModalOpen &&
          createPortal(
            <div
              style={{
                position: 'fixed',
                left: 0,
                right: 0,
                bottom: 'calc(var(--mobile-bar) + 0.9rem)',
                zIndex: 40,
              }}
              className="pointer-events-none flex justify-center px-5"
            >
              <div className="pointer-events-auto flex w-full max-w-sm items-center justify-between gap-2.5 rounded-full border-2 border-[#C59B42]/80 bg-[#0E3B2B] py-1.5 pr-1.5 pl-4 text-white shadow-[0_10px_28px_rgba(14,59,43,0.36)]">
                <div className="flex min-w-0 flex-1 items-center gap-2">
                  <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#C59B42] text-[10px] font-extrabold text-[#0E3B2B]">
                    {humanPlayer.code}
                  </span>
                  <div className="min-w-0">
                    <div className="truncate text-xs font-extrabold text-white">
                      {course.nameZh}
                    </div>
                    <div className="font-mono-num text-[10px] font-semibold text-[#D6E6DD]">
                      {holeCount} 洞 · 4 人同组
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={startNewRound}
                  className="cursor-pointer inline-flex shrink-0 items-center justify-center gap-1.5 rounded-full bg-[#C59B42] px-4 py-2 text-xs font-extrabold text-[#0E3B2B] shadow-sm transition hover:bg-[#D8B25C] active:scale-95"
                >
                  <Play className="h-3.5 w-3.5 fill-[#0E3B2B]" />
                  <span>开始游戏</span>
                </button>
              </div>
            </div>,
            document.body,
          )}
      </section>
    );
  }

  // =========================================================================
  // RENDER: FINAL 18-HOLE PODIUM & SCORECARD
  // =========================================================================
  if (phase === 'FINISHED') {
    const winner = leaderboard[0];
    const totalPar = activeHoles.reduce((a, b) => a + b.par, 0);
    const handleReturnToLobby = () => {
      clearFlightTimers();
      setFlightAnim(null);
      setSwingStage('IDLE');
      setFlight(drawRandomFlight(selectedPlayerId));
      setPhase('LOBBY');
    };
    return (
      <section className="space-y-6">
        {/* Top Back-to-Lobby Navigation Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={handleReturnToLobby}
            className="cursor-pointer inline-flex items-center gap-1.5 rounded-xl border border-[#14533C]/25 bg-white px-4 py-2 text-xs font-extrabold text-[#0E3B2B] shadow-xs transition hover:border-[#C59B42] hover:bg-[#FAF7EE]"
          >
            <ChevronLeft className="h-4 w-4 text-[#C59B42]" />
            返回小游戏主页（换球场 / 捏脸 / 看全榜）
          </button>
          <button
            type="button"
            onClick={startNewRound}
            className="cursor-pointer inline-flex items-center gap-1.5 rounded-xl bg-[#0E3B2B] px-4 py-2 text-xs font-bold text-[#E5C16C] shadow-xs transition hover:bg-[#14533C]"
          >
            <Play className="h-3.5 w-3.5 fill-[#E5C16C]" />
            {course.nameZh} 再打一局
          </button>
        </div>

        {pbSubmitBanner && (
          <div className="rounded-xl border border-[#C59B42] bg-[#FAF7EE] px-4 py-3 text-xs font-extrabold text-[#0E3B2B] shadow-sm">
            {pbSubmitBanner}
          </div>
        )}

        <div className="rounded-2xl bg-gradient-to-br from-[#0E3B2B] via-[#14533C] to-[#0A291E] p-6 text-white shadow-lg md:p-8">
          <div className="flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
            <div>
              <div className="inline-flex items-center gap-1.5 rounded-full bg-[#C59B42] px-3 py-1 text-xs font-bold text-[#0E3B2B]">
                <Trophy className="h-3.5 w-3.5" />
                <span>{course.nameZh} · {holeCount} 洞完赛颁奖台</span>
              </div>
              <h2 className="mt-3 text-3xl font-bold">
                🏆 本场冠军：{winner.player.code}（{winner.total} 杆 / {formatToPar(winner.toPar)}）
              </h2>
              <p className="mt-1.5 text-sm text-[#CBE0D4]">
                {winner.player.id === humanPlayer.id
                  ? '太强了！你力压全组夺得冠军，赶紧把战报发到球友群炫耀一下！'
                  : `本场由 ${winner.player.code} 拔得头筹，第 4 名 ${leaderboard[3]?.player.code} 请喝会所冰茶！`}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleReturnToLobby}
                className="cursor-pointer inline-flex items-center gap-1.5 rounded-xl border border-white/30 bg-white/15 px-4 py-2.5 text-xs font-bold text-white transition hover:bg-white/25"
              >
                <ChevronLeft className="h-4 w-4 text-[#E5C16C]" />
                返回游戏主页
              </button>
              <button
                type="button"
                onClick={handleCopyReport}
                className="cursor-pointer inline-flex items-center gap-1.5 rounded-xl bg-[#C59B42] px-4 py-2.5 text-xs font-extrabold text-[#0E3B2B] transition hover:bg-[#D7AE57]"
              >
                {copiedReport ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                {copiedReport ? '战报已复制！去群里粘贴' : '复制战报发球友群'}
              </button>
              <button
                type="button"
                onClick={startNewRound}
                className="cursor-pointer inline-flex items-center gap-1.5 rounded-xl border border-[#E5C16C]/45 bg-[#14533C] px-4 py-2.5 text-xs font-bold text-[#E5C16C] transition hover:bg-[#1A684B]"
              >
                <RotateCcw className="h-4 w-4" />
                立即再来一局
              </button>
            </div>
          </div>

          {/* 4-Player Podium Cards */}
          <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {leaderboard.map((row, idx) => (
              <div
                key={row.player.id}
                className={`rounded-xl border p-4 ${
                  idx === 0
                    ? 'border-[#E5C16C] bg-[#C59B42]/20'
                    : 'border-white/15 bg-black/20'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-lg">
                    {idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : '🧋'}
                  </span>
                  <span className="font-mono-num text-xs text-[#CBE0D4]">
                    {formatToPar(row.toPar)}
                  </span>
                </div>
                <div className="mt-2 text-lg font-bold text-white">
                  {row.player.code} {row.player.id === humanPlayer.id ? '(你)' : ''}
                </div>
                <div className="font-mono-num mt-1 text-2xl font-extrabold text-[#E5C16C]">
                  {row.total} 杆
                </div>
                <div className="mt-1 text-xs text-[#BFD8CA]">
                  {row.birdies} 鸟 · {row.pars} 帕 · Par {totalPar}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Live Per-Course Game PB Leaderboard right after finishing */}
        <p role="status" className="text-sm font-bold text-[#14533C]">{weeklyNotice}</p>
        <GameWeeks user={currentUser} stats={memberStats} pbs={mergedGamePbs} key={currentUser?.id} initial={{course:course.id,holes:holeCount}} revision={weekRevision}/>
        {renderCoursePbBoard(course.id, holeCount, false)}

        {/* Full 18-Hole PGA Scorecard Table */}
        <div className="overflow-hidden rounded-2xl border border-[#14533C]/15 bg-white p-5 shadow-sm">
          <h3 className="text-base font-bold text-[#0E3B2B]">完整逐洞记分卡</h3>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[720px] border-collapse text-center text-xs">
              <thead>
                <tr className="bg-[#0E3B2B] text-[#E5C16C]">
                  <th className="px-2.5 py-2 text-left">洞号</th>
                  {activeHoles.map((h) => (
                    <th key={h.hole} className="font-mono-num px-1.5 py-2">
                      {h.hole}
                    </th>
                  ))}
                  <th className="px-2.5 py-2">总杆</th>
                </tr>
                <tr className="bg-[#F3F1E8] text-[#4B5E54]">
                  <td className="px-2.5 py-1.5 text-left font-bold">Par</td>
                  {activeHoles.map((h) => (
                    <td key={h.hole} className="font-mono-num px-1.5 py-1.5">
                      {h.par}
                    </td>
                  ))}
                  <td className="font-mono-num px-2.5 py-1.5 font-bold">{totalPar}</td>
                </tr>
              </thead>
              <tbody>
                {leaderboard.map((row) => (
                  <tr
                    key={row.player.id}
                    className={`border-t border-[#14533C]/10 ${
                      row.player.id === humanPlayer.id ? 'bg-[#FAF7EE] font-bold' : ''
                    }`}
                  >
                    <td className="px-2.5 py-2 text-left text-[#0E3B2B]">
                      {row.player.code}
                      {row.player.id === humanPlayer.id ? ' (你)' : ''}
                    </td>
                    {activeHoles.map((h, idx) => {
                      const s = row.holeScores[idx];
                      const diff = s - h.par;
                      const badge =
                        diff <= -1
                          ? 'rounded-full bg-emerald-600 text-white'
                          : diff === 0
                            ? 'text-[#0E3B2B]'
                            : diff === 1
                              ? 'rounded bg-sky-100 text-sky-900'
                              : 'rounded bg-rose-100 text-rose-800';
                      return (
                        <td key={h.hole} className="px-1 py-2">
                          <span className={`font-mono-num inline-flex h-6 w-6 items-center justify-center ${badge}`}>
                            {s ?? '-'}
                          </span>
                        </td>
                      );
                    })}
                    <td className="font-mono-num px-2.5 py-2 font-extrabold text-[#0E3B2B]">
                      {row.total}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Bottom Back-to-Lobby Action Bar */}
        <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
          <button
            type="button"
            onClick={handleReturnToLobby}
            className="cursor-pointer inline-flex items-center gap-1.5 rounded-xl border border-[#14533C]/25 bg-white px-5 py-2.5 text-xs font-extrabold text-[#0E3B2B] shadow-xs transition hover:border-[#C59B42] hover:bg-[#FAF7EE]"
          >
            <ChevronLeft className="h-4 w-4 text-[#C59B42]" />
            返回 18 洞小游戏主页
          </button>
          <button
            type="button"
            onClick={startNewRound}
            className="cursor-pointer inline-flex items-center gap-1.5 rounded-xl bg-[#0E3B2B] px-5 py-2.5 text-xs font-extrabold text-[#E5C16C] shadow-sm transition hover:bg-[#14533C]"
          >
            <RotateCcw className="h-4 w-4" />
            立即再来一局
          </button>
        </div>
      </section>
    );
  }

  // =========================================================================
  // RENDER: PLAYING & HOLE SUMMARY
  // =========================================================================
  const lieLabel: Record<BallLie, string> = {
    TEE: '发球台 100%',
    FAIRWAY: '球道 100%',
    ROUGH: '长草 74%',
    BUNKER: '沙坑 56%',
    GREEN: '果岭推杆',
  };

  return (
    <section className="space-y-4">
      {/* Compact Top HUD */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#14533C]/15 bg-white px-4 py-3 shadow-sm">
        <div className="flex flex-wrap items-center gap-3">
          <span className="rounded-lg bg-[#0E3B2B] px-2.5 py-1 text-xs font-bold text-[#E5C16C]">
            {course.nameZh}
          </span>
          <div className="flex items-center gap-2 text-sm font-bold text-[#0E3B2B]">
            <span className="font-mono-num">
              第 {currentHole.hole}/{holeCount} 洞
            </span>
            <span className="text-[#C59B42]">·</span>
            <span>Par {currentHole.par}</span>
            <span className="text-[#C59B42]">·</span>
            <span className="font-mono-num">{currentHole.yards} 码</span>
            <span className="hidden text-xs font-normal text-[#64786D] sm:inline">
              (SI {currentHole.si} · 封顶 Double Par {currentHole.par * 2} 杆)
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-[#E8F0EC] px-3 py-1 text-xs font-semibold text-[#0E3B2B]">
            <Wind className="h-3.5 w-3.5 text-[#14533C]" />
            <span>
              {wind.label} {wind.speed} mph
            </span>
          </div>
          <button
            onClick={() => setSoundEnabled((v) => !v)}
            title={soundEnabled ? '关闭击球音效' : '开启击球音效'}
            className="cursor-pointer inline-flex items-center gap-1 rounded-lg border border-[#14533C]/20 bg-[#FAF9F4] px-2.5 py-1.5 text-xs font-semibold text-[#0E3B2B] hover:bg-[#E8F0EC]"
          >
            {soundEnabled ? <Volume2 className="h-3.5 w-3.5 text-[#14533C]" /> : <VolumeX className="h-3.5 w-3.5 text-[#64786D]" />}
            <span className="hidden sm:inline">{soundEnabled ? '音效开' : '静音'}</span>
          </button>
          <button
            onClick={() => openBagFor(humanPlayer.id as CoreMemberId)}
            className="cursor-pointer inline-flex items-center gap-1 rounded-lg border border-[#C59B42]/45 bg-[#FAF7EE] px-2.5 py-1.5 text-xs font-bold text-[#0E3B2B] hover:bg-[#F3ECD6]"
          >
            <Briefcase className="h-3.5 w-3.5 text-[#9B7218]" />
            装备库
          </button>
          <button
            onClick={() => setShowScorecardModal((v) => !v)}
            className="cursor-pointer inline-flex items-center gap-1 rounded-lg border border-[#14533C]/20 bg-[#FAF9F4] px-2.5 py-1.5 text-xs font-semibold text-[#0E3B2B] hover:bg-[#E8F0EC]"
          >
            <ClipboardList className="h-3.5 w-3.5" />
            记分卡
          </button>
          {phase === 'PLAYING' && (
            <button
              onClick={handleSimCurrentHole}
              disabled={swingStage === 'FLIGHT'}
              title="快速模拟本洞杆数"
              className="cursor-pointer inline-flex items-center gap-1 rounded-lg border border-[#14533C]/20 bg-[#FAF9F4] px-2.5 py-1.5 text-xs font-semibold text-[#54685D] hover:bg-[#E8F0EC] disabled:opacity-50"
            >
              <FastForward className="h-3.5 w-3.5" />
              模拟本洞
            </button>
          )}
          <button
            type="button"
            onClick={() => setConfirmStopRound((v) => !v)}
            title="终止当前比赛并返回游戏主页"
            className="cursor-pointer inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-bold text-rose-700 transition hover:bg-rose-100"
          >
            <Square className="h-3 w-3 fill-rose-600" />
            停止比赛
          </button>
        </div>
      </div>

      {/* Inline Stop-Round Confirmation Banner */}
      {confirmStopRound && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-300 bg-rose-50 px-4 py-2.5 text-xs text-rose-900 shadow-xs">
          <span className="font-bold">
            🛑 确定要停止当前这局比赛并返回主页吗？（未完赛对局不会计入球场 PB 榜）
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={stopRoundToLobby}
              className="cursor-pointer rounded-lg bg-rose-600 px-3 py-1.5 font-bold text-white transition hover:bg-rose-700"
            >
              确认停止并回主页
            </button>
            <button
              type="button"
              onClick={() => setConfirmStopRound(false)}
              className="cursor-pointer rounded-lg border border-rose-300 bg-white px-3 py-1.5 font-semibold text-rose-800 hover:bg-rose-100/50"
            >
              继续比赛
            </button>
          </div>
        </div>
      )}

      {/* Collapsible Live Scorecard */}
      {showScorecardModal && (
        <div className="overflow-x-auto rounded-2xl border border-[#C59B42]/40 bg-white p-4 shadow-md">
          <table className="w-full min-w-[660px] border-collapse text-center text-xs">
            <thead>
              <tr className="bg-[#0E3B2B] text-[#E5C16C]">
                <th className="px-2 py-1.5 text-left">球员</th>
                {activeHoles.map((h) => (
                  <th key={h.hole} className="font-mono-num px-1 py-1.5">
                    {h.hole}
                  </th>
                ))}
                <th className="px-2 py-1.5">总计</th>
              </tr>
            </thead>
            <tbody>
              {leaderboard.map((row) => (
                <tr key={row.player.id} className="border-t border-[#14533C]/10">
                  <td className="px-2 py-1.5 text-left font-bold text-[#0E3B2B]">
                    {row.player.code}
                  </td>
                  {activeHoles.map((h, idx) => (
                    <td key={h.hole} className="font-mono-num px-1 py-1.5">
                      {row.holeScores[idx] ?? '·'}
                    </td>
                  ))}
                  <td className="font-mono-num px-2 py-1.5 font-bold text-[#0E3B2B]">
                    {row.total || '-'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Main Arena Grid */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Left: Unified Single-Screen Golf Canvas (PLAYING) OR Broadcast Intermission Screen (HOLE_SUMMARY) */}
        <div className="min-w-0 space-y-3 lg:col-span-8">
          {phase === 'HOLE_SUMMARY' ? (
            /* Broadcast-Style Hole Complete Intermission Screen (Replaces Frozen Last-Putt Canvas!) */
            (() => {
              const myHoleScore = scores[humanPlayer.id]?.[holeIndex] ?? currentHole.par;
              const myTerm = scoreTerm(myHoleScore, currentHole.par);
              const myDiff = myHoleScore - currentHole.par;
              const isFinalHole = holeIndex + 1 >= activeHoles.length;
              const nextHole = !isFinalHole ? activeHoles[holeIndex + 1] : null;
              const heroEmoji =
                myHoleScore === 1
                  ? '🤯'
                  : myDiff <= -2
                    ? '🦅'
                    : myDiff === -1
                      ? '🔥'
                      : myDiff === 0
                        ? '⛳'
                        : myDiff === 1
                          ? '👍'
                          : '💪';
              return (
                <div className="overflow-hidden rounded-2xl border-2 border-[#C59B42]/65 bg-gradient-to-br from-[#0B2D21] via-[#124633] to-[#082218] text-white shadow-xl">
                  {/* Broadcast Top Bar */}
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/15 bg-black/25 px-4 py-2.5 text-xs">
                    <div className="flex items-center gap-2">
                      <span className="rounded-full bg-[#C59B42] px-2.5 py-0.5 text-[11px] font-extrabold text-[#0E3B2B]">
                        第 {currentHole.hole}/{holeCount} 洞完赛过场
                      </span>
                      <span className="font-semibold text-[#D6E7DD]">
                        {course.nameZh} · Par {currentHole.par} · {currentHole.yards} 码
                      </span>
                    </div>
                    <span className="font-mono-num text-[11px] font-bold text-[#FDE68A]">
                      已完成 {holeIndex + 1} / {holeCount} 洞
                    </span>
                  </div>

                  {/* Center Celebration Hero */}
                  <div className="px-5 pt-5 pb-4 text-center sm:px-7">
                    <div className="inline-flex items-center gap-2 rounded-full border border-[#E5C16C]/40 bg-black/25 px-4 py-1.5 text-xs font-bold text-[#FDE68A]">
                      <span>{heroEmoji}</span>
                      <span>
                        {humanPlayer.code} 本洞成绩：{myHoleScore} 杆 · {myTerm.label}
                      </span>
                    </div>
                    <p className="mx-auto mt-3 max-w-2xl text-sm font-semibold leading-relaxed text-[#E6F2EB]">
                      {lastHoleBanter}
                    </p>

                    {/* 4-Player Hole Score + Cumulative Match Standings Grid */}
                    <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
                      {leaderboard.map((row, rankIdx) => {
                        const holeScore = row.holeScores[holeIndex] ?? currentHole.par;
                        const term = scoreTerm(holeScore, currentHole.par);
                        const holeDiff = holeScore - currentHole.par;
                        const isMe = row.player.id === humanPlayer.id;
                        const medal = rankIdx === 0 ? '🥇' : rankIdx === 1 ? '🥈' : rankIdx === 2 ? '🥉' : '4th';
                        const holePillCls =
                          holeDiff <= -1
                            ? 'bg-emerald-500/25 text-emerald-200 border-emerald-400/40'
                            : holeDiff === 0
                              ? 'bg-[#C59B42]/20 text-[#FDE68A] border-[#C59B42]/45'
                              : holeDiff === 1
                                ? 'bg-sky-500/20 text-sky-200 border-sky-400/35'
                                : 'bg-rose-500/25 text-rose-200 border-rose-400/35';
                        return (
                          <div
                            key={row.player.id}
                            className={`flex flex-col items-center rounded-2xl border p-3.5 transition ${
                              isMe
                                ? 'border-[#E5C16C] bg-white/14 shadow-lg ring-1 ring-[#FDE68A]/40'
                                : 'border-white/15 bg-black/25'
                            }`}
                          >
                            <div className="flex w-full items-center justify-between text-[10px] font-bold">
                              <span className="text-[#FDE68A]">{medal}</span>
                              <span className="font-mono-num text-[#CBE0D4]">
                                总 {row.total} ({formatToPar(row.toPar)})
                              </span>
                            </div>
                            <div className="mt-2">
                              <GolferAvatarPortrait
                                playerId={row.player.id}
                                avatarOverride={mergedAvatars[row.player.id]}
                                size={48}
                              />
                            </div>
                            <div className="mt-1.5 text-xs font-extrabold text-white">
                              {row.player.code} {isMe ? '(你)' : ''}
                            </div>
                            <div className="font-mono-num mt-1 text-2xl font-black text-[#FDE68A]">
                              {holeScore} <span className="text-xs font-bold text-[#DCECE2]">杆</span>
                            </div>
                            <span
                              className={`mt-1.5 rounded-full border px-2 py-0.5 text-[10px] font-bold ${holePillCls}`}
                            >
                              {term.label}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Bottom Next-Hole Preview & Action Bar */}
                  <div className="flex flex-col items-center justify-between gap-3 border-t border-white/15 bg-black/30 px-5 py-4 sm:flex-row sm:px-7">
                    <div className="text-center text-xs text-[#CBE0D4] sm:text-left">
                      {nextHole ? (
                        <>
                          <div className="font-bold text-[#FDE68A]">
                            ⏭ 下一洞预告：第 {nextHole.hole} 洞 · Par {nextHole.par} · {nextHole.yards} 码
                          </div>
                          <div className="mt-0.5 text-[11px] text-[#B4D0C0]">{nextHole.tip}</div>
                        </>
                      ) : (
                        <div className="font-bold text-[#FDE68A]">
                          🏆 本局 {holeCount} 洞已全部打完！点击右侧进入最终颁奖台与 PB 榜结算
                        </div>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={handleNextHole}
                      className="cursor-pointer inline-flex shrink-0 items-center gap-2 rounded-xl bg-[#C59B42] px-6 py-3 text-sm font-extrabold text-[#0E3B2B] shadow-lg transition hover:bg-[#D8B25C] hover:scale-[1.02]"
                    >
                      <Play className="h-4 w-4 fill-[#0E3B2B]" />
                      <span>
                        {isFinalHole
                          ? `查看 ${holeCount} 洞最终颁奖台 🏆`
                          : `开始第 ${currentHole.hole + 1} 洞 →`}
                      </span>
                    </button>
                  </div>
                </div>
              );
            })()
          ) : (
            <div className="w-full max-w-full overflow-hidden rounded-2xl border-2 border-[#C59B42]/40 bg-[#0B2D21] shadow-lg">
              {/* Ultra-Compact Stadium Top Strip */}
              <div className="flex flex-wrap items-center justify-between gap-2 bg-[#0E3B2B] px-3 py-1.5 text-[11px] text-[#E5EFE9]">
                <div className="flex items-center gap-2">
                  <span className="font-bold text-[#E5C16C]">
                    {humanPlayer.code} · 第 {strokesThisHole + (phase === 'PLAYING' ? 1 : 0)} 杆
                  </span>
                  <span className="rounded bg-white/15 px-1.5 py-0.5 text-[10px] font-semibold">
                    {lieLabel[lie]}
                  </span>
                  {lie === 'GREEN' && Math.abs(greenBreak * Math.min(1, distRemaining / 10)) >= 0.02 && (
                    <span className="rounded bg-amber-400/20 px-1.5 py-0.5 text-[10px] font-bold text-[#FDE68A]">
                      {greenBreak > 0
                        ? `坡度 ↗ 右拐 ${Math.round(greenBreak * Math.min(1, distRemaining / 10) * 100)}`
                        : `坡度 ↙ 左拐 ${Math.round(Math.abs(greenBreak) * Math.min(1, distRemaining / 10) * 100)}`}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  {lie !== 'GREEN' && phase === 'PLAYING' && (
                    <button
                      type="button"
                      disabled={swingStage === 'FLIGHT'}
                      onClick={() => setAerialZoom((v) => !v)}
                      className={`cursor-pointer inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-bold transition disabled:opacity-50 ${
                        aerialZoom
                          ? 'bg-[#C59B42] text-[#0E3B2B]'
                          : 'bg-white/15 text-[#E5EFE9] hover:bg-white/25'
                      }`}
                    >
                      <Eye className="h-3 w-3" />
                      {aerialZoom ? '切回挥杆' : '高空俯瞰'}
                    </button>
                  )}
                  <div className="font-mono-num font-bold text-white">
                    {lie === 'GREEN'
                      ? `距洞 ${Math.max(1, Math.round(distRemaining * 3))} 尺`
                      : `距旗 ${Math.round(distRemaining)} 码`}
                  </div>
                </div>
              </div>

              {/* 2.5D Golf Scene Canvas with floating 1-line status ticker */}
              <div className="relative w-full overflow-hidden">
                <GolfSceneCanvas
                  course={course}
                  hole={currentHole}
                  player={humanPlayer}
                  spectators={flight.filter((p) => p.id !== humanPlayer.id)}
                  avatarsMap={mergedAvatars}
                  ball={ball}
                  trail={trail}
                  lie={lie}
                  wind={wind}
                  aimOffset={aimOffset}
                  aimDepthFrac={aimDepthFrac}
                  topspin={topspin}
                  sidespin={sidespin}
                  aerialZoom={aerialZoom}
                  swingStage={swingStage}
                  powerMeter={swingStage === 'ACCURACY' || swingStage === 'FLIGHT' ? lockedPower : powerMeter}
                  clubId={selectedClub.id}
                  distRemainingYards={distRemaining}
                  greenBreak={greenBreak}
                  strokesThisHole={strokesThisHole}
                  flightAnim={flightAnim}
                  onDragAim={handleCanvasDragAim}
                />
                <div className="pointer-events-none absolute right-2 bottom-1.5 left-2 truncate rounded-md bg-black/50 px-2.5 py-0.5 text-[10px] font-semibold text-[#F5ECD4] backdrop-blur-[1px]">
                  💬 {statusBanner}
                </div>
              </div>

              {/* Directly Glued Golf Clash Shot Console (ZERO gap from grass — always visible together!) */}
              {phase === 'PLAYING' && (
                <div className="min-w-0 space-y-2 border-t border-[#C59B42]/30 bg-gradient-to-b from-[#0E3B2B] to-[#08241A] p-2.5">
                  {/* Slim Single-Row Club Selector + Aiming Fine-Tune */}
                  <div className="flex min-w-0 flex-wrap items-center justify-between gap-1.5">
                    <div className="flex min-w-0 max-w-full flex-1 gap-1 overflow-x-auto pb-0.5">
                      {lie === 'GREEN' ? (
                        <span className="max-w-full truncate rounded-md bg-[#C59B42]/20 px-2.5 py-1 text-[11px] font-bold text-[#FDE68A]">
                          ⛳ {PUTTER.label}（请按果岭坡度调整左右瞄准）
                        </span>
                      ) : (
                        CLUBS.map((club) => {
                          const active = selectedClub.id === club.id;
                          const estYards = Math.round(
                            club.baseYards *
                              humanPlayer.power *
                              (lie === 'ROUGH' ? 0.74 : lie === 'BUNKER' ? 0.56 : 1),
                          );
                          return (
                            <button
                              key={club.id}
                              disabled={swingStage !== 'IDLE'}
                              onClick={() => setSelectedClub(club)}
                              className={`cursor-pointer shrink-0 rounded-md px-2 py-1 text-[10.5px] font-bold transition disabled:opacity-55 ${
                                active
                                  ? 'bg-[#C59B42] text-[#0E3B2B] shadow-xs'
                                  : 'bg-white/10 text-[#DCEAE2] hover:bg-white/20'
                              }`}
                            >
                              {club.id}{' '}
                              <span className="font-mono-num opacity-85">{estYards}y</span>
                            </button>
                          );
                        })
                      )}
                    </div>

                    {/* Aiming Fine-Tuner (works for both fairway wind & green break!) */}
                    <div className="inline-flex shrink-0 items-center gap-0.5 rounded-lg bg-black/35 p-0.5 text-[10.5px] text-white">
                      <button
                        disabled={swingStage === 'FLIGHT'}
                        onClick={() => setAimOffset((v) => Math.max(-0.28, Math.round((v - 0.03) * 100) / 100))}
                        className="cursor-pointer rounded p-1 hover:bg-white/15"
                        title="向左微调瞄准"
                      >
                        <ChevronLeft className="h-3.5 w-3.5 text-[#E5C16C]" />
                      </button>
                      <span className="inline-flex items-center gap-1 px-1.5 font-semibold text-[#FDE68A]">
                        <Crosshair className="h-3 w-3" />
                        {aimOffset < -0.015
                          ? `左瞄 ${Math.round(Math.abs(aimOffset) * 100)}`
                          : aimOffset > 0.015
                            ? `右瞄 ${Math.round(aimOffset * 100)}`
                            : '瞄正中'}
                      </span>
                      <button
                        disabled={swingStage === 'FLIGHT'}
                        onClick={() => setAimOffset((v) => Math.min(0.28, Math.round((v + 0.03) * 100) / 100))}
                        className="cursor-pointer rounded p-1 hover:bg-white/15"
                        title="向右微调瞄准"
                      >
                        <ChevronRight className="h-3.5 w-3.5 text-[#E5C16C]" />
                      </button>
                    </div>
                  </div>

                  {/* Compact Side-by-Side Spin Dial + Pull-Back Pendulum Shot Pad */}
                  <div className="flex min-w-0 items-stretch gap-2">
                    <SpinBallControl
                      topspin={topspin}
                      sidespin={sidespin}
                      compact
                      disabled={lie === 'GREEN' || swingStage === 'FLIGHT'}
                      onChange={(ts, ss) => {
                        setTopspin(ts);
                        setSidespin(ss);
                      }}
                    />
                    <GolfClashShotPad
                      clubLabel={
                        equippedClub.item.id === NONE_EQUIPMENT_ID
                          ? `${selectedClub.id} · 未装备`
                          : `${selectedClub.id} · ${equippedClub.item.brand} ${equippedClub.item.model}${
                              equippedClub.shaft && equippedClub.shaft.id !== 'stock'
                                ? ` (${equippedClub.shaft.model})`
                                : ''
                            }`
                      }
                      idealPowerPct={idealPowerPct}
                      sweetHalfWidth={sweetHalfWidth}
                      needleSpeedMultiplier={needleSpeedMultiplier}
                      lieHazardHint={lieHazardHint}
                      resetKey={`${course.id}-${holeIndex}-${roundInstanceIdRef.current}`}
                      disabled={swingStage === 'FLIGHT'}
                      onPullPowerChange={(pct, pulling) => {
                        setPowerMeter(pct);
                        setLockedPower(pct);
                        setSwingStage(pulling ? 'POWER' : 'IDLE');
                      }}
                      onReleaseShot={(finalPower, finalAcc) => executeShot(finalPower, finalAcc)}
                    />
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right: Live 4-Ball Leaderboard & Shot Log */}
        <div className="min-w-0 space-y-4 lg:col-span-4">
          {/* Live 4-Ball Standings */}
          <div className="rounded-2xl border border-[#14533C]/15 bg-white p-4 shadow-sm">
            <h3 className="flex items-center gap-1.5 text-sm font-bold text-[#0E3B2B]">
              <Trophy className="h-4 w-4 text-[#C59B42]" />
              同组 4 人实时领先榜
            </h3>
            <div className="mt-3 space-y-2">
              {leaderboard.map((row, idx) => {
                const isMe = row.player.id === humanPlayer.id;
                return (
                  <div
                    key={row.player.id}
                    className={`flex items-center justify-between rounded-xl border px-3 py-2.5 text-xs ${
                      isMe
                        ? 'border-[#C59B42] bg-[#FAF7EE]'
                        : 'border-[#14533C]/10 bg-[#FCFBF8]'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <span className="font-mono-num w-4 font-bold text-[#64786D]">
                        {idx + 1}
                      </span>
                      <span
                        className="flex h-6 w-6 items-center justify-center rounded-full text-[10px] font-bold text-white"
                        style={{ backgroundColor: row.player.avatarBg }}
                      >
                        {row.player.code}
                      </span>
                      <div>
                        <div className="font-bold text-[#0E3B2B]">
                          {row.player.code} {isMe ? '(你)' : ''}
                        </div>
                        <div className="text-[10px] text-[#64786D]">
                          完赛 {row.holesPlayed} 洞 · {row.birdies}鸟 {row.pars}帕
                        </div>
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="font-mono-num text-sm font-extrabold text-[#0E3B2B]">
                        {row.holesPlayed > 0 ? `${row.total} 杆` : '开球中'}
                      </div>
                      {row.holesPlayed > 0 && (
                        <div
                          className={`font-mono-num text-[11px] font-bold ${
                            row.toPar < 0
                              ? 'text-emerald-700'
                              : row.toPar === 0
                                ? 'text-[#0E3B2B]'
                                : 'text-[#8A6118]'
                          }`}
                        >
                          {formatToPar(row.toPar)}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Current Hole Shot-by-Shot Log */}
          <div className="rounded-2xl border border-[#14533C]/15 bg-white p-4 shadow-sm">
            <h3 className="text-sm font-bold text-[#0E3B2B]">本洞逐杆记录</h3>
            {shotLogs.length === 0 ? (
              <p className="mt-2 text-xs text-[#6B7E73]">
                尚未开球。拖动球道靶心瞄准，调好旋球后按住下方高尔夫球下拉蓄力击球！
              </p>
            ) : (
              <div className="mt-2.5 space-y-2">
                {shotLogs.map((log, i) => (
                  <div
                    key={i}
                    className="rounded-lg bg-[#F6F4EC] px-3 py-2 text-xs"
                  >
                    <div className="flex items-center justify-between font-bold text-[#0E3B2B]">
                      <span>
                        第 {log.stroke} 杆 · {log.club}
                      </span>
                      <span className="font-mono-num text-[#14533C]">
                        {log.club.includes('推杆') ? `${log.yards} ft` : `${log.yards} yd`}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-[#4C6156]">{log.result}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 7-Member Golf Equipment Bag Modal (Accessible Mid-Round!) */}
      <EquipmentBagModal
        isOpen={bagModalOpen}
        initialPlayerId={bagModalPlayerId}
        loggedInMemberId={loggedInMemberId}
        memberStats={memberStats}
        avatarsMap={mergedAvatars}
        bagsMap={mergedBags}
        onClose={() => setBagModalOpen(false)}
        onSaved={handleBagModalSaved}
      />
    </section>
  );
}
