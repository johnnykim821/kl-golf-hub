import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
  Sparkles,
  Users,
  ChevronLeft,
  ChevronRight,
  Target,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { GAME_PLAYERS, type GamePlayer } from '../data/players';
import { GAME_COURSES, type GameCourse, type GameHole } from '../data/gameCourses';
import {
  GolfSceneCanvas,
  GolferAvatarPortrait,
  GolferFullCartoon,
  type ActiveFlightAnim,
  type FlightOutcome,
} from './GolfSceneCanvas';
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
  { id: '3W', label: '3W 三号木', baseYards: 202, forgiveness: 0.9 },
  { id: '7W', label: '7W 七号木', baseYards: 182, forgiveness: 0.96 },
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
  const maxWind = course.id === 'the-mines' ? 14 : course.id === 'klgcc' ? 11 : 9;
  const speed = Math.floor(Math.random() * maxWind) + 2;
  const dirs: { dirX: number; dirY: number; label: string }[] = [
    { dirX: 0, dirY: 1, label: '顺风 ↑' },
    { dirX: 0, dirY: -1, label: '逆风 ↓' },
    { dirX: 1, dirY: 0, label: '右横风 →' },
    { dirX: -1, dirY: 0, label: '左横风 ←' },
    { dirX: 0.7, dirY: 0.7, label: '右顺风 ↗' },
    { dirX: -0.7, dirY: 0.7, label: '左顺风 ↖' },
    { dirX: 0.7, dirY: -0.7, label: '右逆风 ↘' },
    { dirX: -0.7, dirY: -0.7, label: '左逆风 ↙' },
  ];
  const pick = dirs[Math.floor(Math.random() * dirs.length)];
  return { speed, ...pick };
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
  const lieFactor = lie === 'ROUGH' ? 0.85 : lie === 'BUNKER' ? 0.68 : 1.0;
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

export function GolfGameSection({ defaultPlayerId }: { defaultPlayerId?: string | null } = {}) {
  const initialId = defaultPlayerId || 'jmh';
  const [phase, setPhase] = useState<GamePhase>('LOBBY');
  const [selectedCourseId, setSelectedCourseId] = useState<string>('bukit-jalil');
  const [selectedPlayerId, setSelectedPlayerId] = useState<string>(initialId);
  const [holeCount, setHoleCount] = useState<9 | 18>(18);
  const [flight, setFlight] = useState<GamePlayer[]>(() => drawRandomFlight(initialId));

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

  // Current hole live play state
  const [ball, setBall] = useState<BallPos>({ y: 0, x: 0 });
  const [trail, setTrail] = useState<BallPos[]>([{ y: 0, x: 0 }]);
  const [lie, setLie] = useState<BallLie>('TEE');
  const [strokesThisHole, setStrokesThisHole] = useState(0);
  const [wind, setWind] = useState<HoleWind>(() => createHoleWind(GAME_COURSES[0]));
  const [aimOffset, setAimOffset] = useState(0); // -0.25 .. +0.25
  const [selectedClub, setSelectedClub] = useState<Club>(CLUBS[0]);
  const [shotLogs, setShotLogs] = useState<ShotLog[]>([]);
  const [statusBanner, setStatusBanner] = useState('站上发球台，观察风向与障碍，准备开球！');
  const [lastHoleBanter, setLastHoleBanter] = useState('');
  const [copiedReport, setCopiedReport] = useState(false);

  // Timing meter & 2.5D flight animation state
  const [swingStage, setSwingStage] = useState<SwingStage>('IDLE');
  const [powerMeter, setPowerMeter] = useState(0); // 0..100
  const [lockedPower, setLockedPower] = useState(0);
  const [accMeter, setAccMeter] = useState(50); // 0..100 (50 is dead center)
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [flightAnim, setFlightAnim] = useState<ActiveFlightAnim | null>(null);
  const rafRef = useRef<number | null>(null);
  const dirRef = useRef<number>(1);
  const meterValRef = useRef<number>(0);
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
    () => GAME_PLAYERS.find((p) => p.id === selectedPlayerId) ?? GAME_PLAYERS[2],
    [selectedPlayerId],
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
      setAimOffset(0);
      setShotLogs([]);
      setFlightAnim(null);
      setSwingStage('IDLE');
      setPowerMeter(0);
      setAccMeter(50);
      setSelectedClub(recommendClub(h.yards, 'TEE', player));
      setStatusBanner(`第 ${h.hole} 洞 · Par ${h.par} · ${h.yards} 码 — ${h.tip}`);
    },
    [clearFlightTimers],
  );

  const startNewRound = () => {
    const initScores: Record<string, number[]> = {};
    flight.forEach((p) => {
      initScores[p.id] = [];
    });
    setScores(initScores);
    setShowScorecardModal(false);
    setPhase('PLAYING');
    setupHole(0, course, humanPlayer);
  };

  // Sweet spot width in accuracy meter (0..100 scale, centered at 50)
  const sweetHalfWidth = useMemo(() => {
    const skill = lie === 'GREEN' ? humanPlayer.putting : humanPlayer.accuracy;
    const greenPenalty = lie === 'GREEN' ? 1 / course.greenSpeed : 1;
    const base = lie === 'GREEN' ? 12 : 11;
    return Math.max(5.5, Math.min(18, base * skill * selectedClub.forgiveness * greenPenalty));
  }, [humanPlayer, lie, selectedClub, course.greenSpeed]);

  // Target ideal power % shown as gold marker on the power gauge
  const idealPowerPct = useMemo(() => {
    if (lie === 'GREEN') {
      const maxPutYards = Math.max(12, Math.min(34, distRemaining * 1.45));
      const adjusted = distRemaining / course.greenSpeed;
      return Math.min(95, Math.max(15, Math.round((adjusted / maxPutYards) * 100)));
    }
    const lieFactor = lie === 'ROUGH' ? 0.85 : lie === 'BUNKER' ? 0.68 : 1.0;
    const maxYards = selectedClub.baseYards * humanPlayer.power * lieFactor;
    const windHelp = wind.dirY * wind.speed * 0.9;
    const needed = Math.max(10, distRemaining - windHelp);
    return Math.min(98, Math.max(22, Math.round((needed / maxYards) * 100)));
  }, [lie, distRemaining, selectedClub, humanPlayer.power, wind, course.greenSpeed]);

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
      },
      onLanded: () => void,
    ) => {
      clearFlightTimers();
      const durationMs = config.isPutt ? 980 : 1280;
      const peakHeight = config.isPutt
        ? 0
        : config.clubId === 'PW' || config.clubId === 'SW'
          ? 122
          : config.clubId === '1W' || config.clubId === '3W'
            ? 84
            : 102;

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

      // Putting physics on the green
      if (lie === 'GREEN') {
        const maxPutYards = Math.max(12, Math.min(34, distRemaining * 1.45));
        const rollYards = (powerPct / 100) * maxPutYards * course.greenSpeed;
        const distDiff = Math.abs(rollYards - distRemaining);
        const lateralMissYards = Math.abs(accuracyRatio) * (distRemaining * 0.24);
        const holed =
          (isSweet && distDiff <= Math.max(1.35, distRemaining * 0.16)) ||
          (distRemaining <= 2.8 && Math.abs(errFromCenter) <= sweetHalfWidth * 1.45 && distDiff <= 1.8);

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

        // Missed putt: move closer to pin
        const remainingAfter = Math.max(
          0.9,
          Math.min(distRemaining * 0.85, Math.hypot(distDiff, lateralMissYards)),
        );
        const newY = Math.max(0.86, 1 - remainingAfter / currentHole.yards);
        const newX = Math.max(-0.22, Math.min(0.22, accuracyRatio * 0.12));
        const feetLeft = Math.max(2, Math.round(remainingAfter * 3));
        const feedback =
          rollYards > distRemaining + 1.5
            ? `力道略大推过了洞口，剩 ${feetLeft} 英尺`
            : rollYards < distRemaining - 1.5
              ? `推短了，还差 ${feetLeft} 英尺`
              : `擦洞边而过！只剩 ${feetLeft} 英尺`;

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

      // Full / Approach / Chip Shot physics
      const lieFactor = lie === 'ROUGH' ? 0.84 : lie === 'BUNKER' ? 0.66 : 1.0;
      const mishitFactor = isSweet ? 1.0 : Math.max(0.74, 1 - Math.abs(accuracyRatio) * 0.24);
      const rawCarry = selectedClub.baseYards * humanPlayer.power * (powerPct / 100) * lieFactor * mishitFactor;
      const windForward = wind.dirY * wind.speed * (selectedClub.baseYards / 180) * 1.1;
      const totalYards = Math.max(12, Math.round(rawCarry + windForward));

      const progressDelta = totalYards / currentHole.yards;
      let newY = ball.y + progressDelta;
      const windLateral = (wind.dirX * wind.speed) / 95;
      const dispersion = accuracyRatio * (isSweet ? 0.14 : 0.62) / selectedClub.forgiveness;
      let newX = ball.x + aimOffset + dispersion + windLateral;

      // Clamp overshoot past green
      if (newY > 1.06) newY = 1.04;
      newX = Math.max(-0.96, Math.min(0.96, newX));

      const distAfter = distanceToPinYards({ y: newY, x: newX }, currentHole);

      // Rare miraculous chip-in / hole-in-one!
      if (distAfter <= 1.6 && isSweet) {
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
            calloutText: `🤯 直接进洞！${term.label}`,
            isGreatScore: true,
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
        const dropY = Math.max(0.15, newY - 0.14);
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
          },
          () => {
            setBall(dropPos);
            setTrail((t) => [...t, dropPos]);
            setLie('ROUGH');
            setStrokesThisHole(penaltyTotal);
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

      // Check green landing
      if (distAfter <= 24) {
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
            calloutText: `🎯 上果岭！${totalYards} 码 · 距洞 ${feet} 尺`,
          },
          () => {
            setBall(greenPos);
            setTrail((t) => [...t, greenPos]);
            setLie('GREEN');
            setStrokesThisHole(nextStroke);
            setSelectedClub(PUTTER);
            setAimOffset(0);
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

      // Check bunker or rough or fairway
      const offCenter = Math.abs(newX - center);
      const fwHalf = 0.32 * currentHole.fairwayWidth;
      const inBunker =
        newY > 0.55 &&
        offCenter > fwHalf * 0.92 &&
        offCenter < fwHalf + 0.22 &&
        ((currentHole.bunker === 'left' && newX < center) ||
          (currentHole.bunker === 'right' && newX > center) ||
          currentHole.bunker === 'both' ||
          (currentHole.bunker === 'front' && newY > 0.72));

      let nextLie: BallLie = 'FAIRWAY';
      let lieMsg = isSweet ? '✨ 甜点击球！稳稳落在球道中央' : '落在球道内，位置不错';
      let outcome: FlightOutcome = 'FAIRWAY';
      let callout = isSweet ? `✨ NICE SHOT！${totalYards} 码` : `⛳ ${totalYards} 码 · 球道`;

      if (inBunker) {
        nextLie = 'BUNKER';
        lieMsg = '🏖️ 掉进沙坑！下一杆注意选 SW 脱困';
        outcome = 'BUNKER';
        callout = `🏖️ 进沙坑 · ${totalYards} 码`;
      } else if (offCenter > fwHalf) {
        nextLie = 'ROUGH';
        lieMsg = newX < center ? '🌿 偏左进长草区，下杆距离约打 85 折' : '🌿 偏右进长草区，下杆距离约打 85 折';
        outcome = 'ROUGH';
        callout = `🌿 长草区 · ${totalYards} 码`;
      }

      const nextPos = { y: newY, x: newX };
      setStatusBanner(`⛳ ${selectedClub.label} 击球出膛，飞行中...`);
      launchShotFlight(
        {
          from: ball,
          to: nextPos,
          isPutt: false,
          isSweet,
          clubId: selectedClub.id,
          outcome,
          calloutText: callout,
        },
        () => {
          setBall(nextPos);
          setTrail((t) => [...t, nextPos]);
          setLie(nextLie);
          setStrokesThisHole(nextStroke);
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
      humanPlayer,
      wind,
      ball,
      aimOffset,
      finishHole,
      launchShotFlight,
    ],
  );

  // RequestAnimationFrame loop for timing bar
  useEffect(() => {
    if (swingStage === 'IDLE' || swingStage === 'FLIGHT') {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      return;
    }

    let last = performance.now();
    const speedPerSec = swingStage === 'POWER' ? 92 : 118;

    const tick = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      let nextVal = meterValRef.current + dirRef.current * speedPerSec * dt;
      if (nextVal >= 100) {
        nextVal = 100;
        dirRef.current = -1;
      } else if (nextVal <= 0) {
        nextVal = 0;
        dirRef.current = 1;
      }
      meterValRef.current = nextVal;
      if (swingStage === 'POWER') {
        setPowerMeter(nextVal);
      } else {
        setAccMeter(nextVal);
      }
      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [swingStage]);

  const handleSwingAction = useCallback(() => {
    if (phase !== 'PLAYING' || swingStage === 'FLIGHT') return;
    if (swingStage === 'IDLE') {
      meterValRef.current = 5;
      dirRef.current = 1;
      setPowerMeter(5);
      setSwingStage('POWER');
    } else if (swingStage === 'POWER') {
      const p = Math.max(10, Math.round(meterValRef.current));
      setLockedPower(p);
      meterValRef.current = 12;
      dirRef.current = 1;
      setAccMeter(12);
      setSwingStage('ACCURACY');
    } else if (swingStage === 'ACCURACY') {
      const acc = meterValRef.current;
      executeShot(lockedPower, acc);
    }
  }, [phase, swingStage, executeShot, lockedPower]);

  // Keyboard Spacebar support for desktop players
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' && phase === 'PLAYING' && !showScorecardModal) {
        const tag = (e.target as HTMLElement)?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'BUTTON') return;
        e.preventDefault();
        handleSwingAction();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [phase, showScorecardModal, handleSwingAction]);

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

  // Helper to convert normalized hole coords to SVG canvas coords (left=tee -> right=green)
  const toSvg = (p: BallPos) => {
    const sx = 55 + p.y * 480;
    const sy = 140 + p.x * 105;
    return { sx, sy };
  };

  // Build fairway polygon for current hole SVG
  const fairwayPoints = useMemo(() => {
    const topPts: string[] = [];
    const botPts: string[] = [];
    const halfW = 36 * currentHole.fairwayWidth;
    for (let step = 0; step <= 10; step++) {
      const y = step / 10;
      const cx = fairwayCenterAt(y, currentHole.curve);
      const sx = 55 + y * 480;
      const sy = 140 + cx * 105;
      topPts.push(`${sx},${sy - halfW}`);
      botPts.unshift(`${sx},${sy + halfW}`);
    }
    return [...topPts, ...botPts].join(' ');
  }, [currentHole]);

  // =========================================================================
  // RENDER: LOBBY
  // =========================================================================
  if (phase === 'LOBBY') {
    return (
      <section className="space-y-6">
        {/* Hero */}
        <div className="rounded-2xl bg-gradient-to-br from-[#0E3B2B] via-[#14533C] to-[#0B2D21] p-6 text-white shadow-md md:p-8">
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div>
              <div className="inline-flex items-center gap-1.5 rounded-full bg-[#C59B42] px-3 py-1 text-xs font-bold text-[#0E3B2B]">
                <Sparkles className="h-3.5 w-3.5" />
                <span>球友专属 · 18 洞四人组队模拟高尔夫</span>
              </div>
              <h2 className="mt-3 text-2xl font-bold md:text-3xl">
                吉隆坡 18 洞球友挑战赛
              </h2>
              <p className="mt-1.5 max-w-2xl text-sm text-[#CBE0D4]">
                选好你的身份，系统自动从 7 位球友中为你随机抽签组成 4 人 Flight，在 Bukit Jalil 主场或 KLGCC 西场实景开杆！打完一键生成战报发球友群！
              </p>
            </div>

            <div className="inline-flex self-start rounded-xl bg-black/25 p-1 text-xs">
              <button
                onClick={() => setHoleCount(18)}
                className={`cursor-pointer rounded-lg px-3.5 py-2 font-bold transition ${
                  holeCount === 18 ? 'bg-[#C59B42] text-[#0E3B2B]' : 'text-[#CBE0D4] hover:text-white'
                }`}
              >
                标准 18 洞
              </button>
              <button
                onClick={() => setHoleCount(9)}
                className={`cursor-pointer rounded-lg px-3.5 py-2 font-bold transition ${
                  holeCount === 9 ? 'bg-[#C59B42] text-[#0E3B2B]' : 'text-[#CBE0D4] hover:text-white'
                }`}
              >
                快速前 9 洞
              </button>
            </div>
          </div>

          {/* 7 Friends Full-Body Cartoon Character Lineup Gallery */}
          <div className="mt-6 border-t border-white/15 pt-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-bold text-[#E5C16C]">
                🎨 周六破九小分队 · 7 位球友专属卡通形象（点击人物一键选角）
              </span>
              <span className="text-[#B8D2C3]">
                开球后同组另外 3 位球友会在球场边实时围观你挥杆！
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-7">
              {GAME_PLAYERS.map((p) => {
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
                    />
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Step 1: Course Selection */}
        <div className="rounded-2xl border border-[#14533C]/15 bg-white p-5 shadow-sm">
          <h3 className="flex items-center gap-2 text-base font-bold text-[#0E3B2B]">
            <Flag className="h-4 w-4 text-[#C59B42]" />
            第一步：选择开球球场
          </h3>
          <div className="mt-3 grid gap-3 md:grid-cols-3">
            {GAME_COURSES.map((c) => {
              const active = c.id === selectedCourseId;
              return (
                <button
                  key={c.id}
                  onClick={() => setSelectedCourseId(c.id)}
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
                </button>
              );
            })}
          </div>
        </div>

        {/* Step 2: Select Yourself (7 friends ordered High -> Low) */}
        <div className="rounded-2xl border border-[#14533C]/15 bg-white p-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-base font-bold text-[#0E3B2B]">
              <Users className="h-4 w-4 text-[#C59B42]" />
              第二步：选择你自己（7 位球友按真实实力从高到低排列）
            </h3>
            <span className="text-xs text-[#64786D]">
              不同人物拥有不同挥杆距离与甜点宽容度，但手感好人人都能赢 ADX！
            </span>
          </div>

          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {GAME_PLAYERS.map((p) => {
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
                      <GolferAvatarPortrait playerId={p.id} size={42} />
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
                </button>
              );
            })}
          </div>
        </div>

        {/* Step 3: Random 4-Ball Flight & Start */}
        <div className="rounded-2xl border border-[#C59B42]/45 bg-[#FAF7EE] p-5 shadow-sm">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-bold text-[#0E3B2B]">
                  第三步：今日随机 4 人 Flight 分组
                </h3>
                <button
                  onClick={handleRerollFlight}
                  className="cursor-pointer inline-flex items-center gap-1 rounded-lg border border-[#14533C]/20 bg-white px-2.5 py-1 text-xs font-semibold text-[#0E3B2B] transition hover:bg-[#E8F0EC]"
                >
                  <Shuffle className="h-3.5 w-3.5" />
                  重新抽签换队友
                </button>
              </div>
              <div className="mt-3 flex flex-wrap gap-2.5">
                {flight.map((member, idx) => (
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

            <button
              onClick={startNewRound}
              className="cursor-pointer inline-flex items-center justify-center gap-2 rounded-2xl bg-[#0E3B2B] px-7 py-4 text-sm font-extrabold text-[#E5C16C] shadow-lg transition hover:bg-[#14533C] hover:scale-[1.01]"
            >
              <Play className="h-5 w-5 fill-[#E5C16C]" />
              <span>
                {course.nameZh} · {holeCount} 洞开球！
              </span>
            </button>
          </div>
        </div>
      </section>
    );
  }

  // =========================================================================
  // RENDER: FINAL 18-HOLE PODIUM & SCORECARD
  // =========================================================================
  if (phase === 'FINISHED') {
    const winner = leaderboard[0];
    const totalPar = activeHoles.reduce((a, b) => a + b.par, 0);
    return (
      <section className="space-y-6">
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
                onClick={handleCopyReport}
                className="cursor-pointer inline-flex items-center gap-1.5 rounded-xl bg-[#C59B42] px-4 py-2.5 text-xs font-extrabold text-[#0E3B2B] transition hover:bg-[#D7AE57]"
              >
                {copiedReport ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                {copiedReport ? '战报已复制！去群里粘贴' : '复制战报发球友群'}
              </button>
              <button
                onClick={() => {
                  setFlight(drawRandomFlight(selectedPlayerId));
                  setPhase('LOBBY');
                }}
                className="cursor-pointer inline-flex items-center gap-1.5 rounded-xl border border-white/25 bg-white/10 px-4 py-2.5 text-xs font-bold text-white transition hover:bg-white/20"
              >
                <RotateCcw className="h-4 w-4" />
                重新随机 4 人再来一局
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
      </section>
    );
  }

  // =========================================================================
  // RENDER: PLAYING & HOLE SUMMARY
  // =========================================================================
  const svgBall = toSvg(ball);
  const pinSvg = toSvg({ y: 1, x: 0 });
  const lieLabel: Record<BallLie, string> = {
    TEE: '发球台 100%',
    FAIRWAY: '球道 100%',
    ROUGH: '长草 84%',
    BUNKER: '沙坑 66%',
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
            onClick={() => {
              clearFlightTimers();
              setFlightAnim(null);
              setSwingStage('IDLE');
              setPhase('LOBBY');
            }}
            className="cursor-pointer rounded-lg px-2 py-1.5 text-xs text-[#6B7E73] hover:bg-rose-50 hover:text-rose-700"
          >
            回大厅
          </button>
        </div>
      </div>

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
      <div className="grid gap-5 lg:grid-cols-12">
        {/* Left: Overhead Hole Canvas + Swing Console */}
        <div className="space-y-4 lg:col-span-8">
          {/* Overhead SVG Golf Hole Visualization */}
          <div className="overflow-hidden rounded-2xl border border-[#14533C]/20 bg-[#1B4D35] shadow-md">
            <div className="flex flex-wrap items-center justify-between gap-2 bg-[#0E3B2B] px-4 py-2 text-xs text-[#E5EFE9]">
              <div className="flex items-center gap-3">
                <span className="font-bold text-[#E5C16C]">
                  {humanPlayer.code} · 本洞第 {strokesThisHole + (phase === 'PLAYING' ? 1 : 0)} 杆
                </span>
                <span className="rounded bg-white/15 px-2 py-0.5">{lieLabel[lie]}</span>
              </div>
              <div className="font-mono-num font-bold text-white">
                {lie === 'GREEN'
                  ? `距洞口 ${Math.max(1, Math.round(distRemaining * 3))} 英尺`
                  : `距旗杆 ${Math.round(distRemaining)} 码`}
              </div>
            </div>

            {/* 2.5D Scenic KL Course Canvas with Animated Cartoon Golfer, 3 Watching Teammates & ProTracer */}
            <GolfSceneCanvas
              course={course}
              hole={currentHole}
              player={humanPlayer}
              spectators={flight.filter((p) => p.id !== humanPlayer.id)}
              ball={ball}
              trail={trail}
              lie={lie}
              wind={wind}
              aimOffset={aimOffset}
              swingStage={swingStage}
              powerMeter={swingStage === 'ACCURACY' || swingStage === 'FLIGHT' ? lockedPower : powerMeter}
              clubId={selectedClub.id}
              distRemainingYards={distRemaining}
              flightAnim={flightAnim}
            />

            {/* Status Commentary Bar */}
            <div className="bg-[#0B2D21] px-4 py-2.5 text-xs text-[#F5ECD4]">
              💬 {statusBanner}
            </div>
          </div>

          {/* Either Hole Summary Panel OR Swing Controls */}
          {phase === 'HOLE_SUMMARY' ? (
            <div className="rounded-2xl border-2 border-[#C59B42] bg-[#FAF7EE] p-5 shadow-md">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <span className="rounded-full bg-[#0E3B2B] px-3 py-1 text-xs font-bold text-[#E5C16C]">
                    第 {currentHole.hole} 洞完赛战报
                  </span>
                  <p className="mt-2.5 text-sm font-bold text-[#0E3B2B]">{lastHoleBanter}</p>
                </div>
                <button
                  onClick={handleNextHole}
                  className="cursor-pointer shrink-0 rounded-xl bg-[#0E3B2B] px-5 py-3 text-xs font-extrabold text-[#E5C16C] shadow-sm transition hover:bg-[#14533C]"
                >
                  {holeIndex + 1 >= activeHoles.length
                    ? '查看 18 洞最终颁奖台 🏆'
                    : `进入第 ${currentHole.hole + 1} 洞 →`}
                </button>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                {flight.map((p) => {
                  const s = scores[p.id]?.[holeIndex] ?? currentHole.par;
                  const term = scoreTerm(s, currentHole.par);
                  return (
                    <div
                      key={p.id}
                      className={`rounded-xl border p-3 text-center ${
                        p.id === humanPlayer.id
                          ? 'border-[#C59B42] bg-white'
                          : 'border-[#14533C]/12 bg-white/75'
                      }`}
                    >
                      <div className="text-xs font-bold text-[#0E3B2B]">
                        {p.code} {p.id === humanPlayer.id ? '(你)' : ''}
                      </div>
                      <div className="font-mono-num mt-1 text-xl font-extrabold text-[#0E3B2B]">
                        {s} 杆
                      </div>
                      <div className={`text-[11px] font-bold ${term.color}`}>{term.label}</div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="rounded-2xl border border-[#14533C]/15 bg-white p-5 shadow-sm space-y-4">
              {/* Club Selector & Aiming */}
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex flex-wrap gap-1.5">
                  {lie === 'GREEN' ? (
                    <span className="rounded-lg bg-[#0E3B2B] px-3 py-1.5 text-xs font-bold text-[#E5C16C]">
                      ⛳ 已自动切换：{PUTTER.label}
                    </span>
                  ) : (
                    CLUBS.map((club) => {
                      const active = selectedClub.id === club.id;
                      const estYards = Math.round(
                        club.baseYards *
                          humanPlayer.power *
                          (lie === 'ROUGH' ? 0.84 : lie === 'BUNKER' ? 0.66 : 1),
                      );
                      return (
                        <button
                          key={club.id}
                          disabled={swingStage !== 'IDLE'}
                          onClick={() => setSelectedClub(club)}
                          className={`cursor-pointer rounded-lg px-2.5 py-1.5 text-xs font-semibold transition disabled:opacity-60 ${
                            active
                              ? 'bg-[#0E3B2B] text-[#E5C16C]'
                              : 'bg-[#F3F1E8] text-[#35493E] hover:bg-[#E8F0EC]'
                          }`}
                        >
                          {club.id}{' '}
                          <span className="font-mono-num opacity-80">{estYards}y</span>
                        </button>
                      );
                    })
                  )}
                </div>

                {/* Aiming Adjuster */}
                {lie !== 'GREEN' && (
                  <div className="inline-flex items-center gap-1 rounded-lg bg-[#F3F1E8] p-1 text-xs">
                    <button
                      disabled={swingStage !== 'IDLE'}
                      onClick={() => setAimOffset((v) => Math.max(-0.24, Math.round((v - 0.08) * 100) / 100))}
                      className="cursor-pointer rounded p-1 hover:bg-white"
                      title="向左修正瞄准"
                    >
                      <ChevronLeft className="h-4 w-4 text-[#0E3B2B]" />
                    </button>
                    <span className="px-2 text-[11px] font-semibold text-[#0E3B2B]">
                      {aimOffset < 0 ? '偏左瞄' : aimOffset > 0 ? '偏右瞄' : '瞄正中'}
                    </span>
                    <button
                      disabled={swingStage !== 'IDLE'}
                      onClick={() => setAimOffset((v) => Math.min(0.24, Math.round((v + 0.08) * 100) / 100))}
                      className="cursor-pointer rounded p-1 hover:bg-white"
                      title="向右修正瞄准"
                    >
                      <ChevronRight className="h-4 w-4 text-[#0E3B2B]" />
                    </button>
                  </div>
                )}
              </div>

              {/* Dual Timing Meters */}
              <div className="grid gap-3 sm:grid-cols-2">
                {/* 1. Power Bar */}
                <div className="rounded-xl bg-[#F6F4EC] p-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-[#0E3B2B]">① 挥杆力度 Power</span>
                    <span className="font-mono-num font-bold text-[#9B7218]">
                      建议力度 ~{idealPowerPct}%
                    </span>
                  </div>
                  <div className="relative mt-2 h-6 overflow-hidden rounded-full bg-[#DCE5DF]">
                    {/* Ideal Power Zone */}
                    <div
                      className="absolute top-0 bottom-0 bg-[#C59B42]/40 border-x border-[#9B7218]"
                      style={{
                        left: `${Math.max(0, idealPowerPct - 7)}%`,
                        width: '14%',
                      }}
                    />
                    {/* Active fill */}
                    <div
                      className="h-full bg-gradient-to-r from-[#1D6B4E] to-[#0E3B2B]"
                      style={{
                        width: `${swingStage === 'ACCURACY' ? lockedPower : powerMeter}%`,
                      }}
                    />
                  </div>
                </div>

                {/* 2. Accuracy Sweet-Spot Bar */}
                <div className="rounded-xl bg-[#F6F4EC] p-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-[#0E3B2B]">② 击球甜点 Accuracy</span>
                    <span className="text-[11px] text-[#5B6E64]">← 左拉 | 金区甜点 | 右曲 →</span>
                  </div>
                  <div className="relative mt-2 h-6 overflow-hidden rounded-full bg-[#DCE5DF]">
                    {/* Gold Sweet Spot */}
                    <div
                      className="absolute top-0 bottom-0 bg-[#C59B42]/60 border-x border-[#8E640C]"
                      style={{
                        left: `${50 - sweetHalfWidth}%`,
                        width: `${sweetHalfWidth * 2}%`,
                      }}
                    />
                    {/* Center tick */}
                    <div className="absolute top-0 bottom-0 left-1/2 w-0.5 bg-[#0E3B2B]" />
                    {/* Moving Needle */}
                    <div
                      className="absolute top-0.5 bottom-0.5 w-2.5 -translate-x-1/2 rounded-full bg-[#0E3B2B] shadow"
                      style={{ left: `${accMeter}%` }}
                    />
                  </div>
                </div>
              </div>

              {/* Big Primary Swing Button */}
              <button
                onClick={handleSwingAction}
                disabled={swingStage === 'FLIGHT'}
                className={`cursor-pointer flex w-full items-center justify-center gap-2 rounded-xl py-3.5 text-sm font-extrabold shadow-md transition active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-80 ${
                  swingStage === 'IDLE'
                    ? 'bg-[#0E3B2B] text-[#E5C16C] hover:bg-[#14533C]'
                    : swingStage === 'POWER'
                      ? 'bg-[#C59B42] text-[#0E3B2B] hover:bg-[#D4AA50]'
                      : swingStage === 'FLIGHT'
                        ? 'bg-[#1A4D38] text-[#E5C16C]'
                        : 'bg-emerald-700 text-white hover:bg-emerald-800'
                }`}
              >
                <Target className="h-4 w-4" />
                {swingStage === 'IDLE' &&
                  `开始挥杆 · ${selectedClub.label}（点击或按空格键）`}
                {swingStage === 'POWER' &&
                  `点击锁定力度！（当前 ${Math.round(powerMeter)}%，目标约 ${idealPowerPct}%）`}
                {swingStage === 'ACCURACY' && '瞄准金色甜点，点击击球！！'}
                {swingStage === 'FLIGHT' && '⛳ 挥杆击球 · 追踪飞行轨迹中...'}
              </button>
            </div>
          )}
        </div>

        {/* Right: Live 4-Ball Leaderboard & Shot Log */}
        <div className="space-y-4 lg:col-span-4">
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
                尚未开球。点击下方按钮或按键盘「空格键」挥出第一杆！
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
    </section>
  );
}
