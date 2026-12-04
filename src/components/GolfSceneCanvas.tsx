import { useEffect, useRef } from 'react';
import type { GameCourse, GameHole } from '../data/gameCourses';
import type { GamePlayer } from '../data/players';

export interface SceneBallPos {
  y: number; // 0 (tee) -> 1 (pin)
  x: number; // -1 (far left) -> +1 (far right)
}

export interface SceneWind {
  speed: number;
  dirX: number;
  dirY: number;
  label: string;
}

export type SceneSwingStage = 'IDLE' | 'POWER' | 'ACCURACY' | 'FLIGHT';
export type SceneLie = 'TEE' | 'FAIRWAY' | 'ROUGH' | 'BUNKER' | 'GREEN';
export type FlightOutcome = 'HOLED' | 'WATER' | 'GREEN' | 'BUNKER' | 'FAIRWAY' | 'ROUGH';

export interface ActiveFlightAnim {
  id: number;
  startTime: number;
  durationMs: number;
  from: SceneBallPos;
  to: SceneBallPos;
  isPutt: boolean;
  isSweet: boolean;
  clubId: string;
  outcome: FlightOutcome;
  calloutText: string;
  peakHeight: number;
}

export interface GolferStyle {
  polo: string;
  poloTrim: string;
  pants: string;
  hat: string;
  hatStyle: 'cap' | 'visor' | 'bucket';
  skin: string;
  hair: string;
  shoe: string;
}

export const GOLFER_STYLES: Record<string, GolferStyle> = {
  adx: {
    polo: '#0E4D36',
    poloTrim: '#E5C16C',
    pants: '#F4F1E8',
    hat: '#0B2F21',
    hatStyle: 'visor',
    skin: '#F3C7A2',
    hair: '#1D1D1F',
    shoe: '#FFFFFF',
  },
  jhm: {
    polo: '#1D4ED8',
    poloTrim: '#93C5FD',
    pants: '#E5E7EB',
    hat: '#1E3A8A',
    hatStyle: 'cap',
    skin: '#F2C6A0',
    hair: '#222226',
    shoe: '#FFFFFF',
  },
  jmh: {
    polo: '#C59B42',
    poloTrim: '#0E3B2B',
    pants: '#1C2E26',
    hat: '#0E3B2B',
    hatStyle: 'cap',
    skin: '#F4C9A4',
    hair: '#1E1B18',
    shoe: '#F8FAFC',
  },
  csl: {
    polo: '#0F766E',
    poloTrim: '#99F6E4',
    pants: '#334155',
    hat: '#134E4A',
    hatStyle: 'cap',
    skin: '#F0C09B',
    hair: '#1F2937',
    shoe: '#FFFFFF',
  },
  clt: {
    polo: '#6D28D9',
    poloTrim: '#DDD6FE',
    pants: '#F1F5F9',
    hat: '#4C1D95',
    hatStyle: 'visor',
    skin: '#F2C39C',
    hair: '#232329',
    shoe: '#FFFFFF',
  },
  lmz: {
    polo: '#C2410C',
    poloTrim: '#FED7AA',
    pants: '#292524',
    hat: '#7C2D12',
    hatStyle: 'cap',
    skin: '#EEBC95',
    hair: '#1C1917',
    shoe: '#F8FAFC',
  },
  lj: {
    polo: '#E11D48',
    poloTrim: '#FECDD3',
    pants: '#F5EFE0',
    hat: '#FDE68A',
    hatStyle: 'bucket',
    skin: '#F4C8A3',
    hair: '#262626',
    shoe: '#FFFFFF',
  },
};

export function GolferAvatarPortrait({
  playerId,
  size = 44,
}: {
  playerId: string;
  size?: number;
}) {
  const s = GOLFER_STYLES[playerId] ?? GOLFER_STYLES.jmh;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      className="shrink-0 rounded-full border-2 border-[#C59B42]/50 bg-gradient-to-b from-[#BCE3FF] to-[#DFF5E3] shadow-sm"
    >
      {/* Distant green hill */}
      <ellipse cx="32" cy="58" rx="34" ry="14" fill="#4BAE66" />
      {/* Mini golf club peeking behind shoulder */}
      <line x1="16" y1="52" x2="49" y2="15" stroke="#CBD5E1" strokeWidth="2.5" strokeLinecap="round" />
      <ellipse cx="51" cy="14" rx="4.5" ry="2.8" fill="#1E293B" transform="rotate(-35 51 14)" />
      {/* Shoulders & Polo */}
      <path d="M16 62 C18 46, 24 42, 32 42 C40 42, 46 46, 48 62 Z" fill={s.polo} />
      <path d="M27 42 L32 49 L37 42 Z" fill={s.poloTrim} />
      {/* Neck */}
      <rect x="28.5" y="36" width="7" height="7" rx="3" fill={s.skin} />
      {/* Head */}
      <circle cx="32" cy="28" r="11" fill={s.skin} />
      {/* Hair back */}
      <path d="M21 27 C21 19, 43 19, 43 27 C41 22, 23 22, 21 27 Z" fill={s.hair} />
      {/* Hat / Visor / Bucket */}
      {s.hatStyle === 'bucket' ? (
        <>
          <path d="M21 22 C22 14, 42 14, 43 22 Z" fill={s.hat} />
          <ellipse cx="32" cy="22" rx="15" ry="3.2" fill={s.hat} stroke="#C59B42" strokeWidth="1" />
        </>
      ) : s.hatStyle === 'visor' ? (
        <>
          <rect x="21" y="19" width="22" height="4.5" rx="2" fill={s.hat} />
          <path d="M22 22 Q33 25 45 21.5 L42 24 Q33 26.5 22 23.5 Z" fill={s.poloTrim} />
        </>
      ) : (
        <>
          <path d="M21 22 C21 13.5, 43 13.5, 43 22 Z" fill={s.hat} />
          <path d="M21 21.5 Q34 24.5 46 21.5 L44 23.5 Q33 26 21 23 Z" fill={s.hat} />
          <circle cx="32" cy="18.5" r="1.8" fill={s.poloTrim} />
        </>
      )}
      {/* Cute Eyes & Smile */}
      <circle cx="28" cy="28.5" r="1.4" fill="#18241E" />
      <circle cx="36" cy="28.5" r="1.4" fill="#18241E" />
      <path d="M28.5 33 Q32 36 35.5 33" fill="none" stroke="#8A4B2A" strokeWidth="1.5" strokeLinecap="round" />
      {/* Rosy cheeks */}
      <circle cx="24.8" cy="31" r="1.8" fill="#F472B6" opacity="0.35" />
      <circle cx="39.2" cy="31" r="1.8" fill="#F472B6" opacity="0.35" />
    </svg>
  );
}

/**
 * Full-body expressive cartoon golfer character illustration for the 7 friends gallery!
 */
export function GolferFullCartoon({
  playerId,
  code,
  rank,
  pb,
  active = false,
}: {
  playerId: string;
  code: string;
  rank: number;
  pb: number;
  active?: boolean;
}) {
  const s = GOLFER_STYLES[playerId] ?? GOLFER_STYLES.jmh;
  const poseVariant = rank % 3; // 0: club over shoulder, 1: leaning on club, 2: waving / holding wedge

  return (
    <svg
      viewBox="0 0 120 154"
      className="h-auto w-full select-none"
      aria-label={`${code} 卡通高尔夫形象`}
    >
      <defs>
        <linearGradient id={`sky-${playerId}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={active ? '#FEF3C7' : '#DBEAFE'} />
          <stop offset="65%" stopColor="#E6F7EB" />
          <stop offset="100%" stopColor="#BCE8C7" />
        </linearGradient>
      </defs>

      {/* Card backdrop sky + sunlit turf */}
      <rect x="2" y="2" width="116" height="150" rx="16" fill={`url(#sky-${playerId})`} />
      {/* Mini sun & cloud */}
      <circle cx="96" cy="24" r="10" fill="#FDE68A" opacity="0.7" />
      <path d="M16 28 Q22 20 30 24 Q37 19 42 28 Z" fill="#FFFFFF" opacity="0.75" />

      {/* Lush tee mound at bottom */}
      <ellipse cx="60" cy="136" rx="52" ry="18" fill="#4DB567" />
      <ellipse cx="60" cy="134" rx="28" ry="6" fill="#0E3B2B" opacity="0.22" />

      {/* Golf Club behind/beside body based on pose */}
      {poseVariant === 1 ? (
        <>
          <line x1="88" y1="82" x2="96" y2="132" stroke="#94A3B8" strokeWidth="3.2" strokeLinecap="round" />
          <ellipse cx="99" cy="133" rx="6.5" ry="3.5" fill="#1E293B" />
        </>
      ) : (
        <>
          <line x1="30" y1="76" x2="95" y2="28" stroke="#CBD5E1" strokeWidth="3.2" strokeLinecap="round" />
          <ellipse cx="97" cy="27" rx="7.5" ry="4.5" fill="#0F172A" transform="rotate(-32 97 27)" />
        </>
      )}

      {/* Shoes */}
      <ellipse cx="48" cy="132" rx="10" ry="5" fill={s.shoe} stroke="#1E293B" strokeWidth="1.5" />
      <ellipse cx="72" cy="132" rx="10" ry="5" fill={s.shoe} stroke="#1E293B" strokeWidth="1.5" />

      {/* Legs / Trousers */}
      <path d="M51 98 L47 129" stroke={s.pants} strokeWidth="11" strokeLinecap="round" />
      <path d="M69 98 L73 129" stroke={s.pants} strokeWidth="11" strokeLinecap="round" />
      {/* Belt */}
      <rect x="44" y="94" width="32" height="5" rx="2" fill="#1E293B" />
      <rect x="57" y="94" width="6" height="5" rx="1" fill="#E5C16C" />

      {/* Torso / Polo Shirt */}
      <rect x="42" y="62" width="36" height="35" rx="11" fill={s.polo} />
      <rect x="42" y="76" width="36" height="5.5" fill={s.poloTrim} />
      <path d="M53 62 L60 72 L67 62 Z" fill={s.poloTrim} />

      {/* Arms */}
      {poseVariant === 1 ? (
        <>
          <path d="M44 68 Q32 80 39 92" fill="none" stroke={s.skin} strokeWidth="6.5" strokeLinecap="round" />
          <path d="M76 68 Q88 74 88 83" fill="none" stroke={s.skin} strokeWidth="6.5" strokeLinecap="round" />
          <circle cx="88" cy="83" r="4.5" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="1" />
        </>
      ) : poseVariant === 2 ? (
        <>
          <path d="M44 68 Q30 74 34 62" fill="none" stroke={s.skin} strokeWidth="6.5" strokeLinecap="round" />
          <path d="M76 68 Q92 60 95 48" fill="none" stroke={s.skin} strokeWidth="6.5" strokeLinecap="round" />
          <circle cx="95" cy="48" r="4.5" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="1" />
        </>
      ) : (
        <>
          <path d="M44 68 Q30 78 36 86" fill="none" stroke={s.skin} strokeWidth="6.5" strokeLinecap="round" />
          <path d="M76 68 Q88 60 80 50" fill="none" stroke={s.skin} strokeWidth="6.5" strokeLinecap="round" />
          <circle cx="80" cy="50" r="4.5" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="1" />
        </>
      )}

      {/* Neck & Head */}
      <rect x="55" y="53" width="10" height="10" rx="4" fill={s.skin} />
      <circle cx="60" cy="41" r="17" fill={s.skin} />
      {/* Hair */}
      <path d="M43 40 C43 26, 77 26, 77 40 C73 32, 47 32, 43 40 Z" fill={s.hair} />

      {/* Signature Hat / Visor / Bucket Hat */}
      {s.hatStyle === 'bucket' ? (
        <>
          <path d="M43 32 C45 20, 75 20, 77 32 Z" fill={s.hat} />
          <ellipse cx="60" cy="32" rx="23" ry="4.8" fill={s.hat} stroke="#C59B42" strokeWidth="1.2" />
        </>
      ) : s.hatStyle === 'visor' ? (
        <>
          <rect x="43" y="27" width="34" height="6.5" rx="2.5" fill={s.hat} />
          <path d="M44 31 Q62 36 81 30.5 L77 34 Q61 38 44 33.5 Z" fill={s.poloTrim} />
        </>
      ) : (
        <>
          <path d="M43 32 C43 19, 77 19, 77 32 Z" fill={s.hat} />
          <path d="M43 31 Q62 36 82 31 L79 34 Q61 38 43 33.5 Z" fill={s.hat} />
          <circle cx="60" cy="26.5" r="2.6" fill={s.poloTrim} />
        </>
      )}

      {/* Expressive Cartoon Face */}
      <circle cx="54" cy="41.5" r="2" fill="#18241E" />
      <circle cx="66" cy="41.5" r="2" fill="#18241E" />
      <circle cx="54.7" cy="40.8" r="0.7" fill="#FFFFFF" />
      <circle cx="66.7" cy="40.8" r="0.7" fill="#FFFFFF" />
      <path d="M54.5 48 Q60 52.5 65.5 48" fill="none" stroke="#8A4B2A" strokeWidth="2" strokeLinecap="round" />
      <circle cx="49" cy="45" r="2.6" fill="#F472B6" opacity="0.32" />
      <circle cx="71" cy="45" r="2.6" fill="#F472B6" opacity="0.32" />

      {/* Golf Ball at feet */}
      <circle cx="33" cy="133" r="4" fill="#FFFFFF" stroke="#0E3B2B" strokeWidth="1" />

      {/* Rank Pill Top-Left */}
      <rect x="8" y="8" width="26" height="17" rx="8.5" fill="#0E3B2B" />
      <text x="21" y="19.5" textAnchor="middle" fontSize="9.5" fontWeight="800" fill="#E5C16C">
        #{rank}
      </text>

      {/* Name & PB Tag Bottom */}
      <rect x="14" y="135" width="92" height="16" rx="8" fill={active ? '#0E3B2B' : 'rgba(14,59,43,0.88)'} />
      <text x="60" y="146" textAnchor="middle" fontSize="9.5" fontWeight="800" fill="#E5C16C">
        {code} · PB {pb}
      </text>
    </svg>
  );
}

interface GolfSceneCanvasProps {
  course: GameCourse;
  hole: GameHole;
  player: GamePlayer;
  spectators: GamePlayer[];
  ball: SceneBallPos;
  trail: SceneBallPos[];
  lie: SceneLie;
  wind: SceneWind;
  aimOffset: number;
  swingStage: SceneSwingStage;
  powerMeter: number;
  clubId: string;
  distRemainingYards: number;
  flightAnim: ActiveFlightAnim | null;
}

const LOGICAL_W = 840;
const LOGICAL_H = 440;
const HORIZON_Y = 148;

function fairwayCenterAt(y: number, curve: number): number {
  return Math.sin(y * Math.PI) * curve * 0.42;
}

// Perspective projection: world (u in [-1.2..1.2], z in [0..1] where 0=near camera, 1=horizon/pin)
function projectPoint(u: number, z: number): { x: number; y: number; scale: number } {
  const clampedZ = Math.max(-0.08, Math.min(1.06, z));
  const depth = Math.pow(Math.max(0.001, clampedZ), 0.72);
  const y = LOGICAL_H - 18 - depth * (LOGICAL_H - 18 - (HORIZON_Y + 12));
  const scale = 1 - depth * 0.82; // 1.0 near -> 0.18 far
  const spread = 355 * scale;
  const x = LOGICAL_W * 0.5 + u * spread;
  return { x, y, scale };
}

function drawPalmTree(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  sway: number,
  tint = '#1B5E38',
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);

  // Curved trunk
  ctx.strokeStyle = '#6B4C35';
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(sway * 5 - 4, -36, sway * 9, -72);
  ctx.stroke();

  // Palm fronds
  const topX = sway * 9;
  const topY = -72;
  const angles = [-2.6, -2.0, -1.2, -0.5, 0.2, 0.9];
  ctx.strokeStyle = tint;
  ctx.lineWidth = 4.2;
  angles.forEach((ang, idx) => {
    const a = ang + sway * 0.08;
    const len = idx % 2 === 0 ? 32 : 26;
    ctx.beginPath();
    ctx.moveTo(topX, topY);
    ctx.quadraticCurveTo(
      topX + Math.cos(a) * len * 0.6,
      topY + Math.sin(a) * len * 0.6 - 7,
      topX + Math.cos(a) * len,
      topY + Math.sin(a) * len + 6,
    );
    ctx.stroke();
  });
  ctx.restore();
}

function drawRainTree(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  dark = '#1D5E3A',
  light = '#2F824F',
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);

  ctx.fillStyle = '#5D4030';
  ctx.fillRect(-4, -28, 8, 28);

  ctx.fillStyle = dark;
  ctx.beginPath();
  ctx.ellipse(0, -34, 34, 18, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = light;
  ctx.beginPath();
  ctx.ellipse(-10, -40, 20, 13, 0, 0, Math.PI * 2);
  ctx.ellipse(12, -39, 18, 12, 0, 0, Math.PI * 2);
  ctx.ellipse(0, -45, 21, 13, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawCourseBackdrop(
  ctx: CanvasRenderingContext2D,
  courseId: string,
  t: number,
  windSpeed: number,
) {
  // 1. Sky Gradient tailored to each KL course
  const sky = ctx.createLinearGradient(0, 0, 0, HORIZON_Y + 24);
  if (courseId === 'klgcc') {
    sky.addColorStop(0, '#1B64C2');
    sky.addColorStop(0.58, '#66B4F2');
    sky.addColorStop(1, '#E2F1FC');
  } else if (courseId === 'the-mines') {
    sky.addColorStop(0, '#1F80BE');
    sky.addColorStop(0.55, '#72C6E8');
    sky.addColorStop(1, '#F8E9C4');
  } else {
    // Bukit Jalil warm golden tropical morning
    sky.addColorStop(0, '#2F7CD1');
    sky.addColorStop(0.56, '#7CC2F4');
    sky.addColorStop(1, '#F6E5B6');
  }
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, LOGICAL_W, HORIZON_Y + 28);

  // 2. Warm Sun Glow
  const sunX = courseId === 'klgcc' ? 140 : courseId === 'the-mines' ? 685 : 645;
  const sunY = 56;
  const glow = ctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, 92);
  glow.addColorStop(0, 'rgba(255, 252, 224, 0.95)');
  glow.addColorStop(0.3, 'rgba(255, 236, 170, 0.42)');
  glow.addColorStop(1, 'rgba(255, 236, 170, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(sunX, sunY, 92, 0, Math.PI * 2);
  ctx.fill();

  // 3. Drifting Fluffy Clouds
  const drift = (t * (5 + windSpeed * 1.1)) % (LOGICAL_W + 240);
  const clouds = [
    { x: 110, y: 42, s: 1.0 },
    { x: 370, y: 30, s: 0.85 },
    { x: 630, y: 52, s: 0.92 },
    { x: 860, y: 38, s: 0.78 },
  ];
  ctx.fillStyle = 'rgba(255, 255, 255, 0.82)';
  clouds.forEach((c) => {
    const cx = ((c.x + drift) % (LOGICAL_W + 220)) - 110;
    ctx.beginPath();
    ctx.arc(cx, c.y, 18 * c.s, 0, Math.PI * 2);
    ctx.arc(cx + 16 * c.s, c.y - 6 * c.s, 21 * c.s, 0, Math.PI * 2);
    ctx.arc(cx + 35 * c.s, c.y, 16 * c.s, 0, Math.PI * 2);
    ctx.fill();
  });

  // 4. Distant Titiwangsa Hills
  ctx.fillStyle = courseId === 'klgcc' ? '#6D9E9E' : '#6A9C88';
  ctx.beginPath();
  ctx.moveTo(0, HORIZON_Y + 12);
  ctx.quadraticCurveTo(160, HORIZON_Y - 34, 340, HORIZON_Y - 12);
  ctx.quadraticCurveTo(540, HORIZON_Y - 40, 720, HORIZON_Y - 14);
  ctx.lineTo(LOGICAL_W, HORIZON_Y - 22);
  ctx.lineTo(LOGICAL_W, HORIZON_Y + 20);
  ctx.lineTo(0, HORIZON_Y + 20);
  ctx.closePath();
  ctx.fill();

  // 5. Real KL Course-Specific Landmarks on the Horizon!
  if (courseId === 'klgcc') {
    // --- KLGCC: Petronas Twin Towers + KL Tower + Merdeka 118 Skyline ---
    ctx.save();
    // Merdeka 118 spire (left-center)
    ctx.fillStyle = '#537A94';
    ctx.beginPath();
    ctx.moveTo(286, HORIZON_Y + 4);
    ctx.lineTo(294, HORIZON_Y - 56);
    ctx.lineTo(299, HORIZON_Y - 82);
    ctx.lineTo(304, HORIZON_Y - 52);
    ctx.lineTo(311, HORIZON_Y + 4);
    ctx.closePath();
    ctx.fill();

    // KL Tower (center-left)
    ctx.fillStyle = '#6086A0';
    ctx.fillRect(362, HORIZON_Y - 48, 5, 52);
    ctx.beginPath();
    ctx.ellipse(364.5, HORIZON_Y - 49, 10, 5.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(363.5, HORIZON_Y - 68, 2, 16);

    // Petronas Twin Towers (iconic center-right!)
    const drawTower = (tx: number) => {
      ctx.fillStyle = '#4B748F';
      ctx.fillRect(tx - 8, HORIZON_Y - 54, 16, 58);
      ctx.fillStyle = '#7AA7C4';
      ctx.fillRect(tx - 6, HORIZON_Y - 66, 12, 16);
      ctx.fillStyle = '#B7D8EE';
      ctx.beginPath();
      ctx.moveTo(tx - 4, HORIZON_Y - 66);
      ctx.lineTo(tx, HORIZON_Y - 86);
      ctx.lineTo(tx + 4, HORIZON_Y - 66);
      ctx.closePath();
      ctx.fill();
      // Subtle floor gleam
      ctx.fillStyle = 'rgba(255,255,255,0.32)';
      for (let fy = HORIZON_Y - 50; fy < HORIZON_Y; fy += 7) {
        ctx.fillRect(tx - 5, fy, 10, 1.5);
      }
    };
    drawTower(515);
    drawTower(545);
    // Skybridge between twin towers
    ctx.fillStyle = '#DCEEFB';
    ctx.fillRect(523, HORIZON_Y - 34, 14, 3.5);

    // PGA/LPGA White Championship Hospitality Tents near horizon
    ctx.fillStyle = '#F8FAFC';
    ctx.beginPath();
    ctx.moveTo(145, HORIZON_Y + 6);
    ctx.lineTo(155, HORIZON_Y - 8);
    ctx.lineTo(205, HORIZON_Y - 8);
    ctx.lineTo(215, HORIZON_Y + 6);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#C59B42';
    ctx.fillRect(156, HORIZON_Y - 2, 48, 3);
    ctx.restore();
  } else if (courseId === 'the-mines') {
    // --- THE MINES: Turquoise Tin-Mine Lake + Palace of the Golden Horses ---
    ctx.save();
    // Expansive turquoise mine lake band along horizon
    const lakeGrad = ctx.createLinearGradient(0, HORIZON_Y - 12, 0, HORIZON_Y + 18);
    lakeGrad.addColorStop(0, '#1B82A8');
    lakeGrad.addColorStop(1, '#3DB6D4');
    ctx.fillStyle = lakeGrad;
    ctx.fillRect(0, HORIZON_Y - 6, LOGICAL_W, 24);

    // Animated water sparkles
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    for (let i = 0; i < 18; i++) {
      const sx = ((i * 53 + t * 18) % LOGICAL_W);
      const sy = HORIZON_Y + (i % 3) * 4;
      ctx.fillRect(sx, sy, 14, 1.5);
    }

    // Palace of the Golden Horses silhouette on far lake shore
    ctx.fillStyle = '#E8D6B5';
    ctx.fillRect(510, HORIZON_Y - 30, 118, 26);
    ctx.fillStyle = '#C59B42';
    // Golden Moorish domes
    [526, 569, 612].forEach((dx, idx) => {
      const r = idx === 1 ? 14 : 9;
      ctx.beginPath();
      ctx.arc(dx, HORIZON_Y - 30, r, Math.PI, 0);
      ctx.fill();
      ctx.fillRect(dx - 1, HORIZON_Y - 30 - r - 6, 2, 7);
    });
    // Arches
    ctx.fillStyle = '#7C5D32';
    for (let ax = 520; ax <= 614; ax += 14) {
      ctx.fillRect(ax, HORIZON_Y - 18, 6, 10);
    }
    ctx.restore();
  } else {
    // --- BUKIT JALIL: National Stadium Arch + The Tropika Bukit Jalil Twin Towers + Clubhouse ---
    ctx.save();
    // Bukit Jalil National Stadium iconic swooping roof (left-center)
    ctx.fillStyle = '#D9E5EC';
    ctx.beginPath();
    ctx.moveTo(155, HORIZON_Y + 6);
    ctx.quadraticCurveTo(225, HORIZON_Y - 32, 295, HORIZON_Y + 6);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(162, HORIZON_Y + 2);
    ctx.quadraticCurveTo(225, HORIZON_Y - 38, 288, HORIZON_Y + 2);
    ctx.stroke();

    // The Tropika Bukit Jalil modern twin condo towers overlooking the course (right!)
    const drawCondo = (cx: number, h: number) => {
      ctx.fillStyle = '#6C8798';
      ctx.fillRect(cx, HORIZON_Y - h, 26, h + 6);
      ctx.fillStyle = '#E2ECEF';
      ctx.fillRect(cx + 2, HORIZON_Y - h + 2, 22, 4);
      ctx.fillStyle = 'rgba(255,248,215,0.45)';
      for (let wy = HORIZON_Y - h + 10; wy < HORIZON_Y - 2; wy += 7) {
        ctx.fillRect(cx + 4, wy, 7, 3);
        ctx.fillRect(cx + 14, wy, 7, 3);
      }
    };
    drawCondo(578, 56);
    drawCondo(612, 64);

    // Resort Clubhouse warm terracotta roof (center-right)
    ctx.fillStyle = '#F2E8D5';
    ctx.fillRect(465, HORIZON_Y - 13, 56, 18);
    ctx.fillStyle = '#A84E32';
    ctx.beginPath();
    ctx.moveTo(458, HORIZON_Y - 12);
    ctx.lineTo(493, HORIZON_Y - 27);
    ctx.lineTo(528, HORIZON_Y - 12);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // 6. Lush Malaysian Tropical Treeline right along the horizon
  ctx.fillStyle = '#256B41';
  ctx.beginPath();
  ctx.moveTo(0, HORIZON_Y + 14);
  for (let x = 0; x <= LOGICAL_W; x += 26) {
    const bump = 10 + Math.sin(x * 0.045) * 6 + Math.cos(x * 0.11) * 4;
    ctx.arc(x, HORIZON_Y + 8, bump, Math.PI, 0);
  }
  ctx.lineTo(LOGICAL_W, HORIZON_Y + 24);
  ctx.lineTo(0, HORIZON_Y + 24);
  ctx.closePath();
  ctx.fill();
}

function drawCartoonGolfer(
  ctx: CanvasRenderingContext2D,
  playerId: string,
  x: number,
  y: number,
  scale: number,
  swingStage: SceneSwingStage,
  powerMeter: number,
  flightProgress: number | null,
  isPutt: boolean,
  clubId: string,
  outcome: FlightOutcome | null,
  t: number,
) {
  const s = GOLFER_STYLES[playerId] ?? GOLFER_STYLES.jmh;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);

  // Determine swing angle (radians, 0 = address pointing down toward ball)
  // Negative = backswing up-left, Positive = follow-through up-right
  let clubAngle = 0.25 + Math.sin(t * 3.1) * 0.04; // subtle live waggle
  let torsoLean = isPutt ? 0.24 : 0.16;
  let bodyBounce = Math.sin(t * 2.5) * 1.1;
  let celebrate = false;
  let sweatDrop = false;

  if (swingStage === 'POWER') {
    const p = powerMeter / 100;
    clubAngle = 0.25 - p * (isPutt ? 0.85 : 2.35);
    torsoLean = (isPutt ? 0.24 : 0.14) - p * 0.12;
  } else if (swingStage === 'ACCURACY') {
    const p = Math.max(0.35, powerMeter / 100);
    clubAngle = 0.25 - p * (isPutt ? 0.85 : 2.35) + Math.sin(t * 14) * 0.04;
    torsoLean = 0.08;
  } else if (swingStage === 'FLIGHT' && flightProgress !== null) {
    if (flightProgress < 0.16) {
      // Explosive downswing through impact!
      const k = flightProgress / 0.16;
      const startAng = 0.25 - Math.max(0.5, powerMeter / 100) * (isPutt ? 0.85 : 2.35);
      clubAngle = startAng + k * (isPutt ? 1.55 : 4.25);
      torsoLean = 0.12 + k * 0.08;
    } else if (flightProgress < 0.72) {
      // Pro Follow-through finish pose watching the ball fly!
      clubAngle = isPutt ? 0.95 : 2.25;
      torsoLean = -0.06;
    } else {
      // Reaction!
      if (outcome === 'HOLED' || outcome === 'GREEN') {
        celebrate = true;
        bodyBounce = -Math.abs(Math.sin(t * 11)) * 9;
        clubAngle = 2.65;
      } else if (outcome === 'WATER') {
        sweatDrop = true;
        clubAngle = 0.55;
        torsoLean = 0.26;
      } else {
        clubAngle = isPutt ? 0.85 : 2.15;
      }
    }
  }

  // Ground shadow
  ctx.fillStyle = 'rgba(8, 28, 18, 0.34)';
  ctx.beginPath();
  ctx.ellipse(2, 4, 28, 8, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.translate(0, bodyBounce);

  // Shoes
  ctx.fillStyle = s.shoe;
  ctx.beginPath();
  ctx.ellipse(-12, 0, 9, 4.5, 0, 0, Math.PI * 2);
  ctx.ellipse(11, 1, 9.5, 4.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#1E293B';
  ctx.lineWidth = 1.4;
  ctx.stroke();

  // Legs / Trousers
  ctx.strokeStyle = s.pants;
  ctx.lineWidth = 9.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-10, -2);
  ctx.quadraticCurveTo(-13, -18, -7, -34);
  ctx.moveTo(10, -1);
  ctx.quadraticCurveTo(13, -17, 7, -34);
  ctx.stroke();

  // Torso (rotates slightly with swing)
  ctx.save();
  ctx.translate(0, -34);
  ctx.rotate(torsoLean * 0.45);

  // Polo shirt body
  ctx.fillStyle = s.polo;
  ctx.beginPath();
  ctx.roundRect(-14, -32, 28, 34, 10);
  ctx.fill();
  // Collar & Accent stripe
  ctx.fillStyle = s.poloTrim;
  ctx.fillRect(-13, -18, 26, 4.5);
  ctx.beginPath();
  ctx.moveTo(-6, -32);
  ctx.lineTo(0, -25);
  ctx.lineTo(6, -32);
  ctx.closePath();
  ctx.fill();

  // Head
  ctx.save();
  ctx.translate(2, -45);
  ctx.fillStyle = s.skin;
  ctx.beginPath();
  ctx.arc(0, 0, 12.5, 0, Math.PI * 2);
  ctx.fill();

  // Hair
  ctx.fillStyle = s.hair;
  ctx.beginPath();
  ctx.arc(-1, -2, 12.5, Math.PI * 0.85, Math.PI * 2.05);
  ctx.fill();

  // Hat / Visor / Bucket Hat
  if (s.hatStyle === 'bucket') {
    ctx.fillStyle = s.hat;
    ctx.beginPath();
    ctx.arc(0, -5, 12.5, Math.PI, 0);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(1, -5, 17, 4, 0.08, 0, Math.PI * 2);
    ctx.fill();
  } else if (s.hatStyle === 'visor') {
    ctx.fillStyle = s.hat;
    ctx.fillRect(-12, -9, 24, 5);
    ctx.fillStyle = s.poloTrim;
    ctx.beginPath();
    ctx.ellipse(9, -6, 11, 3.2, 0.12, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.fillStyle = s.hat;
    ctx.beginPath();
    ctx.arc(0, -5, 12.8, Math.PI, 0);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(9, -5.5, 11, 3.2, 0.1, 0, Math.PI * 2);
    ctx.fill();
  }

  // Face looking toward fairway (right-ish)
  ctx.fillStyle = '#18241E';
  ctx.beginPath();
  ctx.arc(4, -0.5, 1.5, 0, Math.PI * 2);
  ctx.arc(9.5, -0.5, 1.5, 0, Math.PI * 2);
  ctx.fill();
  // Smile or O-face
  ctx.strokeStyle = '#7C3E24';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  if (celebrate) {
    ctx.arc(6.5, 4, 3.2, 0, Math.PI);
  } else if (sweatDrop) {
    ctx.moveTo(4.5, 5.5);
    ctx.quadraticCurveTo(7, 3.5, 9.5, 5.5);
  } else {
    ctx.moveTo(4.5, 4.5);
    ctx.quadraticCurveTo(7, 6.8, 9.5, 4.5);
  }
  ctx.stroke();

  if (sweatDrop) {
    ctx.fillStyle = '#38BDF8';
    ctx.beginPath();
    ctx.moveTo(-8, -5);
    ctx.quadraticCurveTo(-11, 1, -8, 3);
    ctx.quadraticCurveTo(-5, 1, -8, -5);
    ctx.fill();
  }
  ctx.restore(); // end head

  // Arms + Golf Club pivoting from shoulders!
  ctx.save();
  ctx.translate(4, -24);

  if (celebrate) {
    // Fist-pump celebration pose!
    ctx.strokeStyle = s.skin;
    ctx.lineWidth = 5.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-8, 0);
    ctx.lineTo(-18, -22);
    ctx.moveTo(4, 0);
    ctx.lineTo(18, -26);
    ctx.stroke();
    // Raised club in right hand
    ctx.strokeStyle = '#E2E8F0';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(18, -26);
    ctx.lineTo(36, -54);
    ctx.stroke();
    ctx.fillStyle = '#0F172A';
    ctx.beginPath();
    ctx.ellipse(37, -55, 6, 3.5, -0.6, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.rotate(clubAngle);

    // Swing motion swoosh trail during downswing
    if (swingStage === 'FLIGHT' && flightProgress !== null && flightProgress < 0.2) {
      ctx.strokeStyle = 'rgba(255, 241, 168, 0.72)';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.arc(0, 0, 52, 0.2, 1.8);
      ctx.stroke();
    }

    // Arms gripping club
    ctx.strokeStyle = s.skin;
    ctx.lineWidth = 5.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-4, 0);
    ctx.lineTo(8, 22);
    ctx.moveTo(4, 0);
    ctx.lineTo(10, 22);
    ctx.stroke();

    // White golf glove
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(9, 23, 4.2, 0, Math.PI * 2);
    ctx.fill();

    // Golf Club Shaft
    const clubLen = clubId === '1W' ? 56 : clubId === 'PT' ? 42 : 49;
    ctx.strokeStyle = '#E2E8F0';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(9, 22);
    ctx.lineTo(16, 22 + clubLen);
    ctx.stroke();

    // Club Head (Driver oversized, Putter mallet, Iron blade)
    ctx.fillStyle = clubId === '1W' ? '#0F172A' : clubId === 'PT' ? '#C59B42' : '#94A3B8';
    ctx.beginPath();
    if (clubId === '1W') {
      ctx.ellipse(21, 22 + clubLen, 8.5, 5.2, 0.2, 0, Math.PI * 2);
    } else if (clubId === 'PT') {
      ctx.roundRect(13, 19 + clubLen, 12, 5.5, 2);
    } else {
      ctx.ellipse(19.5, 22 + clubLen, 6.2, 3.2, 0.25, 0, Math.PI * 2);
    }
    ctx.fill();
  }
  ctx.restore(); // end arms
  ctx.restore(); // end torso
  ctx.restore(); // end golfer
}

/**
 * Draws one of the 3 watching teammates in the gallery!
 * They watch your swing attentively, lean on clubs, turn to follow the shot,
 * jump & clap on great shots, and pop funny reaction bubbles!
 */
function drawSpectatorGolfer(
  ctx: CanvasRenderingContext2D,
  teammate: GamePlayer,
  x: number,
  y: number,
  scale: number,
  facingRight: boolean,
  slotIdx: number,
  swingStage: SceneSwingStage,
  flightProgress: number | null,
  outcome: FlightOutcome | null,
  isSweet: boolean,
  t: number,
) {
  const s = GOLFER_STYLES[teammate.id] ?? GOLFER_STYLES.adx;
  ctx.save();
  ctx.translate(x, y);

  const isReacting = swingStage === 'FLIGHT' && flightProgress !== null && flightProgress > 0.62;
  const isCheering = isReacting && (outcome === 'HOLED' || outcome === 'GREEN' || isSweet);
  const isShocked = isReacting && (outcome === 'WATER' || outcome === 'BUNKER');

  const bounce = isCheering
    ? -Math.abs(Math.sin(t * 11 + slotIdx)) * 9
    : Math.sin(t * 2.1 + slotIdx * 1.7) * 0.9;

  // Ground shadow
  ctx.fillStyle = 'rgba(8, 28, 18, 0.3)';
  ctx.beginPath();
  ctx.ellipse(0, 4, 21 * scale, 6.5 * scale, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.translate(0, bounce);
  ctx.scale(facingRight ? scale : -scale, scale);

  // Shoes
  ctx.fillStyle = s.shoe;
  ctx.beginPath();
  ctx.ellipse(-8, 0, 7.5, 3.8, 0, 0, Math.PI * 2);
  ctx.ellipse(8, 0, 7.5, 3.8, 0, 0, Math.PI * 2);
  ctx.fill();

  // Legs
  ctx.strokeStyle = s.pants;
  ctx.lineWidth = 8.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-7, -2);
  ctx.lineTo(-5, -31);
  ctx.moveTo(7, -2);
  ctx.lineTo(5, -31);
  ctx.stroke();

  // Polo Torso
  ctx.fillStyle = s.polo;
  ctx.beginPath();
  ctx.roundRect(-12.5, -62, 25, 33, 9);
  ctx.fill();
  ctx.fillStyle = s.poloTrim;
  ctx.fillRect(-12, -49, 24, 4);

  // Arms & casual spectator prop (golf club leaning or clapping hands!)
  ctx.strokeStyle = s.skin;
  ctx.lineWidth = 4.8;
  ctx.lineCap = 'round';
  if (isCheering) {
    // Both arms raised cheering / clapping!
    const clap = Math.sin(t * 16 + slotIdx) * 4;
    ctx.beginPath();
    ctx.moveTo(-10, -54);
    ctx.lineTo(-17, -74 + clap);
    ctx.moveTo(10, -54);
    ctx.lineTo(17, -74 - clap);
    ctx.stroke();
  } else if (isShocked) {
    // Hands up to head in disbelief!
    ctx.beginPath();
    ctx.moveTo(-10, -54);
    ctx.lineTo(-14, -71);
    ctx.moveTo(10, -54);
    ctx.lineTo(14, -71);
    ctx.stroke();
  } else if (slotIdx === 0) {
    // Leaning casually on golf club while watching you
    ctx.beginPath();
    ctx.moveTo(-10, -54);
    ctx.lineTo(-15, -38);
    ctx.moveTo(10, -54);
    ctx.lineTo(19, -40);
    ctx.stroke();
    ctx.strokeStyle = '#CBD5E1';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(19, -42);
    ctx.lineTo(24, 1);
    ctx.stroke();
    ctx.fillStyle = '#0F172A';
    ctx.beginPath();
    ctx.ellipse(26, 1, 5, 2.8, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (slotIdx === 1) {
    // Shading eyes to watch your drive!
    ctx.beginPath();
    ctx.moveTo(-10, -54);
    ctx.lineTo(-14, -38);
    ctx.moveTo(10, -54);
    ctx.lineTo(12, -73);
    ctx.stroke();
  } else {
    // Folded / relaxed arms watching attentively
    ctx.beginPath();
    ctx.moveTo(-10, -54);
    ctx.lineTo(-4, -42);
    ctx.moveTo(10, -54);
    ctx.lineTo(4, -42);
    ctx.stroke();
  }

  // Head
  ctx.save();
  ctx.translate(0, -73);
  ctx.fillStyle = s.skin;
  ctx.beginPath();
  ctx.arc(0, 0, 11.2, 0, Math.PI * 2);
  ctx.fill();

  // Hair
  ctx.fillStyle = s.hair;
  ctx.beginPath();
  ctx.arc(-1, -2, 11.2, Math.PI * 0.85, Math.PI * 2.05);
  ctx.fill();

  // Hat / Visor / Bucket
  if (s.hatStyle === 'bucket') {
    ctx.fillStyle = s.hat;
    ctx.beginPath();
    ctx.arc(0, -4.5, 11, Math.PI, 0);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(0, -4.5, 15.5, 3.6, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (s.hatStyle === 'visor') {
    ctx.fillStyle = s.hat;
    ctx.fillRect(-11, -8, 22, 4.5);
    ctx.fillStyle = s.poloTrim;
    ctx.beginPath();
    ctx.ellipse(8, -5.5, 9.5, 2.8, 0.1, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.fillStyle = s.hat;
    ctx.beginPath();
    ctx.arc(0, -4.5, 11.4, Math.PI, 0);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(8, -5, 9.5, 2.8, 0.1, 0, Math.PI * 2);
    ctx.fill();
  }

  // Eyes watching the active hitter / flying ball
  ctx.fillStyle = '#18241E';
  const lookUp = swingStage === 'FLIGHT' ? -1.8 : 0;
  ctx.beginPath();
  ctx.arc(3.2, -0.5 + lookUp, 1.35, 0, Math.PI * 2);
  ctx.arc(8.2, -0.5 + lookUp, 1.35, 0, Math.PI * 2);
  ctx.fill();

  // Expression
  ctx.strokeStyle = '#7C3E24';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  if (isCheering) {
    ctx.arc(5.5, 3.5, 2.8, 0, Math.PI);
  } else if (isShocked) {
    ctx.arc(5.5, 4.5, 2.2, 0, Math.PI * 2);
  } else {
    ctx.moveTo(3.5, 4);
    ctx.quadraticCurveTo(5.8, 6, 8, 4);
  }
  ctx.stroke();
  ctx.restore(); // end head

  ctx.restore(); // end scaled body

  // Crisp Name Tag Pill below feet (never flipped!)
  ctx.fillStyle = 'rgba(14, 59, 43, 0.86)';
  ctx.strokeStyle = 'rgba(229, 193, 108, 0.7)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(-22, 7, 44, 16, 8);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#E5C16C';
  ctx.font = 'bold 9.5px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(teammate.code, 0, 15.5);

  // Animated Speech Bubble Reaction!
  let bubble: string | null = null;
  if (isCheering) {
    const cheerLines = ['👏 好球!', '🔥 太稳了!', '🐮 666!'];
    bubble = cheerLines[slotIdx % cheerLines.length];
  } else if (isShocked) {
    const teaseLines =
      outcome === 'WATER'
        ? ['💦 下水啦!', '🧋 冰茶稳了!', '😱 哎呀!']
        : ['🏖️ 沙坑见!', '😅 救帕加油!', '👀 切出来!'];
    bubble = teaseLines[slotIdx % teaseLines.length];
  } else if (swingStage === 'POWER' && slotIdx === 1) {
    bubble = '👀 看你表演';
  } else if (swingStage === 'ACCURACY' && slotIdx === 0) {
    bubble = '🤫 稳住甜点';
  }

  if (bubble) {
    const by = -98 * scale + bounce;
    ctx.font = 'bold 10px system-ui, -apple-system, sans-serif';
    const tw = Math.max(46, ctx.measureText(bubble).width + 14);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.94)';
    ctx.strokeStyle = '#0E3B2B';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(-tw / 2, by - 12, tw, 20, 10);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#0E3B2B';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(bubble, 0, by - 1.5);
  }

  ctx.restore();
}

function drawMinimap(
  ctx: CanvasRenderingContext2D,
  hole: GameHole,
  ball: SceneBallPos,
  trail: SceneBallPos[],
  aimOffset: number,
  activeBallPos: SceneBallPos,
) {
  const mx = LOGICAL_W - 152;
  const my = 12;
  const mw = 140;
  const mh = 76;

  ctx.save();
  ctx.fillStyle = 'rgba(10, 36, 25, 0.82)';
  ctx.strokeStyle = 'rgba(229, 193, 108, 0.55)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.roundRect(mx, my, mw, mh, 10);
  ctx.fill();
  ctx.stroke();

  const toMini = (pt: SceneBallPos) => ({
    x: mx + 14 + pt.y * (mw - 28),
    y: my + mh * 0.5 + pt.x * (mh * 0.34),
  });

  // Water indicator
  ctx.fillStyle = 'rgba(56, 163, 219, 0.78)';
  if (hole.water === 'left') {
    ctx.beginPath();
    ctx.ellipse(mx + mw * 0.5, my + 16, 36, 7, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (hole.water === 'right') {
    ctx.beginPath();
    ctx.ellipse(mx + mw * 0.5, my + mh - 16, 36, 7, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (hole.water === 'front-green') {
    ctx.beginPath();
    ctx.ellipse(mx + mw - 34, my + mh * 0.5, 9, 19, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (hole.water === 'carry') {
    ctx.fillRect(mx + mw * 0.45, my + 8, 22, mh - 16);
  }

  // Fairway ribbon
  ctx.strokeStyle = '#53C072';
  ctx.lineWidth = 16 * hole.fairwayWidth;
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (let i = 0; i <= 12; i++) {
    const yy = i / 12;
    const pt = toMini({ y: yy, x: fairwayCenterAt(yy, hole.curve) });
    if (i === 0) ctx.moveTo(pt.x, pt.y);
    else ctx.lineTo(pt.x, pt.y);
  }
  ctx.stroke();

  // Green
  const pin = toMini({ y: 1, x: 0 });
  ctx.fillStyle = '#7CE095';
  ctx.beginPath();
  ctx.arc(pin.x, pin.y, 9, 0, Math.PI * 2);
  ctx.fill();

  // Aim line
  const bPt = toMini(ball);
  ctx.strokeStyle = 'rgba(229, 193, 108, 0.75)';
  ctx.lineWidth = 1.2;
  ctx.setLineDash([3, 3]);
  ctx.beginPath();
  ctx.moveTo(bPt.x, bPt.y);
  ctx.lineTo(Math.min(mx + mw - 10, bPt.x + 28), bPt.y + aimOffset * 38);
  ctx.stroke();
  ctx.setLineDash([]);

  // Trail
  if (trail.length > 1) {
    ctx.strokeStyle = 'rgba(255,255,255,0.65)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    trail.forEach((pt, idx) => {
      const m = toMini(pt);
      if (idx === 0) ctx.moveTo(m.x, m.y);
      else ctx.lineTo(m.x, m.y);
    });
    ctx.stroke();
  }

  // Flag & Ball
  ctx.fillStyle = '#E5C16C';
  ctx.beginPath();
  ctx.arc(pin.x, pin.y, 2.6, 0, Math.PI * 2);
  ctx.fill();

  const cur = toMini(activeBallPos);
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.arc(cur.x, cur.y, 3.2, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#E5C16C';
  ctx.font = 'bold 9px system-ui, sans-serif';
  ctx.fillText('雷达图', mx + 8, my + 13);
  ctx.restore();
}

export function GolfSceneCanvas({
  course,
  hole,
  player,
  spectators,
  ball,
  trail,
  lie,
  wind,
  aimOffset,
  swingStage,
  powerMeter,
  clubId,
  distRemainingYards,
  flightAnim,
}: GolfSceneCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = LOGICAL_W * dpr;
    canvas.height = LOGICAL_H * dpr;

    let rafId = 0;

    const render = (now: number) => {
      const t = now / 1000;
      ctx.save();
      ctx.scale(dpr, dpr);

      // Compute flight progress if shot is currently in flight
      let flightProgress: number | null = null;
      let activeBallWorld: SceneBallPos = ball;
      let ballArcHeight = 0;
      const tracerPoints: { x: number; y: number }[] = [];

      if (flightAnim) {
        const rawP = Math.min(1, Math.max(0, (now - flightAnim.startTime) / flightAnim.durationMs));
        flightProgress = rawP;
        // Ball begins moving right after downswing impact (p > 0.14)
        const moveP = rawP <= 0.14 ? 0 : Math.min(1, (rawP - 0.14) / 0.72);
        const eased = 1 - Math.pow(1 - moveP, 1.55);
        activeBallWorld = {
          y: flightAnim.from.y + (flightAnim.to.y - flightAnim.from.y) * eased,
          x: flightAnim.from.x + (flightAnim.to.x - flightAnim.from.x) * eased,
        };
        // Parabolic bounce arc (or rolling on green)
        if (!flightAnim.isPutt && moveP > 0 && moveP < 1) {
          if (moveP < 0.82) {
            const flightU = moveP / 0.82;
            ballArcHeight = Math.sin(flightU * Math.PI) * flightAnim.peakHeight;
          } else {
            // Landing bounce!
            const bounceU = (moveP - 0.82) / 0.18;
            ballArcHeight = Math.sin(bounceU * Math.PI) * (flightAnim.peakHeight * 0.14);
          }
        }
      }

      // 1. Sky + Real KL Course Landmarks
      drawCourseBackdrop(ctx, course.id, t, wind.speed);

      const isGreenCloseUp = lie === 'GREEN' && (!flightAnim || flightAnim.isPutt);

      if (isGreenCloseUp) {
        // =================================================================
        // CLOSE-UP PUTTING GREEN VIEW
        // =================================================================
        const greenBg = ctx.createLinearGradient(0, HORIZON_Y, 0, LOGICAL_H);
        greenBg.addColorStop(0, '#3C9E55');
        greenBg.addColorStop(0.35, '#54BC6E');
        greenBg.addColorStop(1, '#3D9D56');
        ctx.fillStyle = greenBg;
        ctx.fillRect(0, HORIZON_Y + 8, LOGICAL_W, LOGICAL_H - HORIZON_Y);

        // Perspective putting green mow stripes
        for (let i = -5; i <= 5; i++) {
          if (i % 2 !== 0) continue;
          const pNearL = projectPoint(i * 0.24 - 0.12, 0.02);
          const pNearR = projectPoint(i * 0.24 + 0.12, 0.02);
          const pFarL = projectPoint(i * 0.24 - 0.12, 0.96);
          const pFarR = projectPoint(i * 0.24 + 0.12, 0.96);
          ctx.fillStyle = 'rgba(255, 255, 255, 0.07)';
          ctx.beginPath();
          ctx.moveTo(pNearL.x, pNearL.y);
          ctx.lineTo(pNearR.x, pNearR.y);
          ctx.lineTo(pFarR.x, pFarR.y);
          ctx.lineTo(pFarL.x, pFarL.y);
          ctx.closePath();
          ctx.fill();
        }

        // Subtle putting grid arcs
        ctx.strokeStyle = 'rgba(255,255,255,0.14)';
        ctx.lineWidth = 1;
        for (let gz = 0.2; gz <= 0.85; gz += 0.16) {
          const left = projectPoint(-0.9, gz);
          const right = projectPoint(0.9, gz);
          ctx.beginPath();
          ctx.moveTo(left.x, left.y);
          ctx.lineTo(right.x, right.y);
          ctx.stroke();
        }

        // Surrounding bunker & trees framing the green
        drawRainTree(ctx, 76, HORIZON_Y + 38, 1.05);
        drawRainTree(ctx, 768, HORIZON_Y + 36, 1.1);
        drawPalmTree(ctx, 142, HORIZON_Y + 26, 0.72, Math.sin(t * 1.8) * 0.5);
        drawPalmTree(ctx, 706, HORIZON_Y + 28, 0.75, Math.cos(t * 1.6) * 0.5);

        // Cup & Animated Flagstick ahead
        const cupZ = Math.min(0.84, Math.max(0.45, 0.48 + distRemainingYards * 0.015));
        const cupPt = projectPoint(0, cupZ);
        ctx.fillStyle = '#0F1C15';
        ctx.beginPath();
        ctx.ellipse(cupPt.x, cupPt.y, 11 * cupPt.scale + 4, 4.5 * cupPt.scale + 1.8, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 1.5;
        ctx.stroke();

        // Flagstick
        const flagH = 92;
        ctx.strokeStyle = '#F8FAFC';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(cupPt.x, cupPt.y);
        ctx.lineTo(cupPt.x, cupPt.y - flagH);
        ctx.stroke();

        // Fluttering flag responding to wind
        const wDir = wind.dirX >= 0 ? 1 : -1;
        const flutter = Math.sin(t * (4 + wind.speed * 0.45)) * 4;
        ctx.fillStyle = '#E5C16C';
        ctx.beginPath();
        ctx.moveTo(cupPt.x, cupPt.y - flagH);
        ctx.quadraticCurveTo(
          cupPt.x + wDir * 20,
          cupPt.y - flagH + 6 + flutter,
          cupPt.x + wDir * 36,
          cupPt.y - flagH + 12 + flutter * 0.6,
        );
        ctx.lineTo(cupPt.x, cupPt.y - flagH + 22);
        ctx.closePath();
        ctx.fill();

        // Aiming line on green
        const ballStartPt = projectPoint(0, 0.14);
        if (swingStage !== 'FLIGHT') {
          const aimEnd = projectPoint(aimOffset * 1.4, cupZ);
          ctx.strokeStyle = 'rgba(229, 193, 108, 0.9)';
          ctx.lineWidth = 2.5;
          ctx.setLineDash([7, 6]);
          ctx.beginPath();
          ctx.moveTo(ballStartPt.x, ballStartPt.y);
          ctx.lineTo(aimEnd.x, aimEnd.y);
          ctx.stroke();
          ctx.setLineDash([]);
        }

        // Rolling golf ball on green
        let curGreenPt = ballStartPt;
        if (flightAnim && flightProgress !== null) {
          const moveP = flightProgress <= 0.14 ? 0 : Math.min(1, (flightProgress - 0.14) / 0.72);
          const eased = 1 - Math.pow(1 - moveP, 1.8);
          const targetU = flightAnim.outcome === 'HOLED' ? 0 : flightAnim.to.x * 1.8;
          const targetZ = flightAnim.outcome === 'HOLED' ? cupZ : cupZ * 0.88;
          curGreenPt = projectPoint(targetU * eased, 0.14 + (targetZ - 0.14) * eased);

          // Roll line trace
          ctx.strokeStyle = 'rgba(255,255,255,0.65)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(ballStartPt.x, ballStartPt.y);
          ctx.lineTo(curGreenPt.x, curGreenPt.y);
          ctx.stroke();
        }

        // Hide ball inside cup when holed at end of flight
        const ballDroppedInCup =
          flightAnim?.outcome === 'HOLED' && flightProgress !== null && flightProgress > 0.82;
        if (!ballDroppedInCup) {
          const br = Math.max(4, 7.5 * curGreenPt.scale + 2);
          ctx.fillStyle = 'rgba(0,0,0,0.28)';
          ctx.beginPath();
          ctx.ellipse(curGreenPt.x + 2, curGreenPt.y + 3, br, br * 0.45, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#FFFFFF';
          ctx.beginPath();
          ctx.arc(curGreenPt.x, curGreenPt.y - 2, br, 0, Math.PI * 2);
          ctx.fill();
        }

        // Other 3 teammates watching respectfully from the green fringe!
        const greenSpectatorSpots = [
          { x: 118, y: 316, s: 0.78, right: true },
          { x: 186, y: 298, s: 0.72, right: true },
          { x: 716, y: 312, s: 0.76, right: false },
        ];
        spectators.slice(0, 3).forEach((mate, idx) => {
          const sp = greenSpectatorSpots[idx];
          drawSpectatorGolfer(
            ctx,
            mate,
            sp.x,
            sp.y,
            sp.s,
            sp.right,
            idx,
            swingStage,
            flightProgress,
            flightAnim?.outcome ?? null,
            Boolean(flightAnim?.isSweet),
            t,
          );
        });

        // Cartoon golfer putting in foreground!
        drawCartoonGolfer(
          ctx,
          player.id,
          ballStartPt.x - 58,
          ballStartPt.y + 12,
          1.22,
          swingStage,
          powerMeter,
          flightProgress,
          true,
          'PT',
          flightAnim?.outcome ?? null,
          t,
        );
      } else {
        // =================================================================
        // 2.5D PERSPECTIVE FAIRWAY / TEE / APPROACH VIEW
        // =================================================================
        // Base rough terrain
        const roughGrad = ctx.createLinearGradient(0, HORIZON_Y, 0, LOGICAL_H);
        roughGrad.addColorStop(0, '#23663D');
        roughGrad.addColorStop(0.45, '#2A7646');
        roughGrad.addColorStop(1, '#1E5A35');
        ctx.fillStyle = roughGrad;
        ctx.fillRect(0, HORIZON_Y + 10, LOGICAL_W, LOGICAL_H - HORIZON_Y);

        const viewOriginY = Math.min(0.84, ball.y);
        const viewSpanY = Math.max(0.16, 1 - viewOriginY);
        const toLocalZ = (worldY: number) => (worldY - viewOriginY) / viewSpanY;

        // Render perspective sliced fairway stripes from horizon (z=1) toward camera (z=0)
        const slices = 22;
        for (let i = slices - 1; i >= 0; i--) {
          const z0 = i / slices;
          const z1 = (i + 1) / slices;
          const wy0 = viewOriginY + z0 * viewSpanY;
          const wy1 = viewOriginY + z1 * viewSpanY;

          const c0 = fairwayCenterAt(wy0, hole.curve) - ball.x * (1 - z0) * 0.55;
          const c1 = fairwayCenterAt(wy1, hole.curve) - ball.x * (1 - z1) * 0.55;
          const hw = 0.36 * hole.fairwayWidth;

          const p0L = projectPoint(c0 - hw, z0);
          const p0R = projectPoint(c0 + hw, z0);
          const p1L = projectPoint(c1 - hw, z1);
          const p1R = projectPoint(c1 + hw, z1);

          ctx.fillStyle = i % 2 === 0 ? '#45A95F' : '#3C9954';
          ctx.beginPath();
          ctx.moveTo(p0L.x, p0L.y);
          ctx.lineTo(p0R.x, p0R.y);
          ctx.lineTo(p1R.x, p1R.y);
          ctx.lineTo(p1L.x, p1L.y);
          ctx.closePath();
          ctx.fill();
        }

        // Water Hazards in true 2.5D perspective!
        const drawPerspectiveWater = (uCenter: number, zCenter: number, rx: number, rz: number) => {
          if (zCenter < -0.05 || zCenter > 1.05) return;
          const pt = projectPoint(uCenter, zCenter);
          const w = rx * 320 * pt.scale;
          const h = rz * 115 * pt.scale + 8;

          // Sandy bank rim
          ctx.fillStyle = '#D5C392';
          ctx.beginPath();
          ctx.ellipse(pt.x, pt.y + 2, w + 5, h + 3, 0, 0, Math.PI * 2);
          ctx.fill();

          // Shimmering water fill
          const wg = ctx.createLinearGradient(pt.x - w, pt.y - h, pt.x + w, pt.y + h);
          wg.addColorStop(0, '#1D74A8');
          wg.addColorStop(0.5, '#34A3D4');
          wg.addColorStop(1, '#1C6B9C');
          ctx.fillStyle = wg;
          ctx.beginPath();
          ctx.ellipse(pt.x, pt.y, w, h, 0, 0, Math.PI * 2);
          ctx.fill();

          // Animated wave highlights
          ctx.strokeStyle = 'rgba(255,255,255,0.45)';
          ctx.lineWidth = 1.4;
          for (let wi = -1; wi <= 1; wi++) {
            const wx = pt.x + Math.sin(t * 2 + wi * 2) * (w * 0.25);
            const wy = pt.y + wi * (h * 0.35);
            ctx.beginPath();
            ctx.moveTo(wx - w * 0.25, wy);
            ctx.lineTo(wx + w * 0.25, wy);
            ctx.stroke();
          }
        };

        if (hole.water === 'left') {
          drawPerspectiveWater(-0.72, toLocalZ(0.56), 0.34, 0.28);
        } else if (hole.water === 'right') {
          drawPerspectiveWater(0.72, toLocalZ(0.56), 0.34, 0.28);
        } else if (hole.water === 'front-green') {
          drawPerspectiveWater(0, toLocalZ(0.84), 0.44, 0.14);
        } else if (hole.water === 'carry') {
          drawPerspectiveWater(0, toLocalZ(0.52), 0.92, 0.19);
        }

        // Sculpted 3D Bunkers around fairway/green
        const drawPerspectiveBunker = (uCenter: number, zCenter: number, size: number) => {
          if (zCenter < 0.05 || zCenter > 1.02) return;
          const pt = projectPoint(uCenter, zCenter);
          const rx = size * 68 * pt.scale;
          const ry = size * 22 * pt.scale + 3;
          // Recessed shadow lip
          ctx.fillStyle = '#AE9359';
          ctx.beginPath();
          ctx.ellipse(pt.x, pt.y - 2, rx, ry, 0, 0, Math.PI * 2);
          ctx.fill();
          // Bright sand floor
          ctx.fillStyle = '#F3E5BC';
          ctx.beginPath();
          ctx.ellipse(pt.x, pt.y + 1, rx * 0.94, ry * 0.85, 0, 0, Math.PI * 2);
          ctx.fill();
        };

        if (hole.bunker === 'left' || hole.bunker === 'both') {
          drawPerspectiveBunker(-0.46, toLocalZ(0.84), 1.0);
        }
        if (hole.bunker === 'right' || hole.bunker === 'both') {
          drawPerspectiveBunker(0.48, toLocalZ(0.86), 1.05);
        }
        if (hole.bunker === 'front') {
          drawPerspectiveBunker(0.05, toLocalZ(0.83), 1.15);
        }

        // Distant Putting Green & Flagstick!
        const greenPt = projectPoint(-ball.x * 0.08, 0.96);
        const greenRx = 72 * greenPt.scale + 22;
        const greenRy = 18 * greenPt.scale + 7;
        ctx.fillStyle = '#6BD484';
        ctx.strokeStyle = '#A6F0B7';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(greenPt.x, greenPt.y, greenRx, greenRy, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Flagstick on distant green
        const pinH = 44 * greenPt.scale + 24;
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(greenPt.x, greenPt.y);
        ctx.lineTo(greenPt.x, greenPt.y - pinH);
        ctx.stroke();
        const wDir = wind.dirX >= 0 ? 1 : -1;
        const flutter = Math.sin(t * (4 + wind.speed * 0.45)) * 2.5;
        ctx.fillStyle = '#E5C16C';
        ctx.beginPath();
        ctx.moveTo(greenPt.x, greenPt.y - pinH);
        ctx.lineTo(greenPt.x + wDir * 19, greenPt.y - pinH + 6 + flutter);
        ctx.lineTo(greenPt.x, greenPt.y - pinH + 12);
        ctx.closePath();
        ctx.fill();

        // Layered Tropical Trees lining left & right flanks with depth scale
        const treeSlots = [
          { u: -1.12, z: 0.9, type: 'rain' },
          { u: 1.14, z: 0.92, type: 'palm' },
          { u: -1.04, z: 0.72, type: 'palm' },
          { u: 1.06, z: 0.7, type: 'rain' },
          { u: -1.08, z: 0.48, type: 'rain' },
          { u: 1.1, z: 0.46, type: 'palm' },
          { u: -1.16, z: 0.22, type: 'palm' },
          { u: 1.18, z: 0.24, type: 'rain' },
        ];
        treeSlots.forEach((tr, idx) => {
          const p = projectPoint(tr.u, tr.z);
          const sway = Math.sin(t * 1.4 + idx) * (0.25 + wind.speed * 0.04);
          if (tr.type === 'palm') {
            drawPalmTree(ctx, p.x, p.y + 8, p.scale * 1.35 + 0.2, sway);
          } else {
            drawRainTree(ctx, p.x, p.y + 10, p.scale * 1.25 + 0.25);
          }
        });

        // Foreground Lie Surface (Tee Box Markers / Bunker Sand / Rough Grass)
        const ballOriginPt = projectPoint(0, 0.09);
        if (lie === 'TEE') {
          // Manicured teeing ground + white tee markers
          ctx.fillStyle = '#53BC6F';
          ctx.beginPath();
          ctx.ellipse(ballOriginPt.x, ballOriginPt.y + 8, 125, 24, 0, 0, Math.PI * 2);
          ctx.fill();
          // White tee markers
          ctx.fillStyle = '#FFFFFF';
          ctx.beginPath();
          ctx.arc(ballOriginPt.x - 95, ballOriginPt.y + 6, 6, 0, Math.PI * 2);
          ctx.arc(ballOriginPt.x + 95, ballOriginPt.y + 6, 6, 0, Math.PI * 2);
          ctx.fill();
        } else if (lie === 'BUNKER') {
          ctx.fillStyle = '#F3E5BC';
          ctx.beginPath();
          ctx.ellipse(ballOriginPt.x, ballOriginPt.y + 10, 140, 28, 0, 0, Math.PI * 2);
          ctx.fill();
        }

        // Golden 3D Aiming Arc Preview (before shot)
        if (swingStage !== 'FLIGHT') {
          const aimTargetU = aimOffset * 1.9 + wind.dirX * (wind.speed * 0.015);
          const aimEndPt = projectPoint(aimTargetU, 0.72);
          ctx.strokeStyle = 'rgba(229, 193, 108, 0.85)';
          ctx.lineWidth = 2.4;
          ctx.setLineDash([8, 7]);
          ctx.beginPath();
          ctx.moveTo(ballOriginPt.x, ballOriginPt.y - 2);
          ctx.quadraticCurveTo(
            (ballOriginPt.x + aimEndPt.x) * 0.5,
            Math.min(ballOriginPt.y, aimEndPt.y) - 65,
            aimEndPt.x,
            aimEndPt.y,
          );
          ctx.stroke();
          ctx.setLineDash([]);

          // Target landing ring
          ctx.strokeStyle = '#E5C16C';
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.ellipse(aimEndPt.x, aimEndPt.y, 14, 5, 0, 0, Math.PI * 2);
          ctx.stroke();
        }

        // ProTracer Ball Flight & Ball Render
        if (flightAnim && flightProgress !== null) {
          const moveP = flightProgress <= 0.14 ? 0 : Math.min(1, (flightProgress - 0.14) / 0.72);
          const steps = 24;
          for (let sIdx = 0; sIdx <= steps; sIdx++) {
            const frac = (sIdx / steps) * moveP;
            const eased = 1 - Math.pow(1 - frac, 1.55);
            const wy = flightAnim.from.y + (flightAnim.to.y - flightAnim.from.y) * eased;
            const wx = flightAnim.from.x + (flightAnim.to.x - flightAnim.from.x) * eased;
            const localZ = Math.min(0.98, Math.max(0.09, 0.09 + toLocalZ(wy) * 0.88));
            const localU = (wx - ball.x) * 1.25;
            const pt = projectPoint(localU, localZ);
            let hArc = 0;
            if (frac > 0 && frac < 0.82) {
              hArc = Math.sin((frac / 0.82) * Math.PI) * flightAnim.peakHeight;
            } else if (frac >= 0.82) {
              hArc = Math.sin(((frac - 0.82) / 0.18) * Math.PI) * (flightAnim.peakHeight * 0.14);
            }
            tracerPoints.push({ x: pt.x, y: pt.y - hArc });
          }

          // Glowing ProTracer Ribbon!
          if (tracerPoints.length > 1) {
            ctx.save();
            ctx.strokeStyle = flightAnim.isSweet ? 'rgba(255, 214, 89, 0.92)' : 'rgba(255, 255, 255, 0.86)';
            ctx.lineWidth = flightAnim.isSweet ? 4.2 : 3;
            ctx.lineCap = 'round';
            ctx.shadowColor = flightAnim.isSweet ? '#F59E0B' : '#FFFFFF';
            ctx.shadowBlur = 10;
            ctx.beginPath();
            tracerPoints.forEach((tp, idx) => {
              if (idx === 0) ctx.moveTo(tp.x, tp.y);
              else ctx.lineTo(tp.x, tp.y);
            });
            ctx.stroke();
            ctx.restore();
          }

          // Ground shadow + flying ball
          const curZ = Math.min(0.98, Math.max(0.09, 0.09 + toLocalZ(activeBallWorld.y) * 0.88));
          const curU = (activeBallWorld.x - ball.x) * 1.25;
          const groundPt = projectPoint(curU, curZ);
          const br = Math.max(2.6, 6.2 * groundPt.scale + 1.5);

          ctx.fillStyle = 'rgba(0,0,0,0.28)';
          ctx.beginPath();
          ctx.ellipse(groundPt.x, groundPt.y + 2, br * 1.1, br * 0.45, 0, 0, Math.PI * 2);
          ctx.fill();

          // Hide ball if splashed into water at end of flight
          const splashed = flightAnim.outcome === 'WATER' && moveP > 0.84;
          if (!splashed) {
            ctx.fillStyle = '#FFFFFF';
            ctx.beginPath();
            ctx.arc(groundPt.x, groundPt.y - ballArcHeight - 2, br, 0, Math.PI * 2);
            ctx.fill();
          }

          // Impact turf/spark particles right at golfer swing impact (0.14..0.34)
          if (flightProgress >= 0.14 && flightProgress <= 0.36) {
            const pFrac = (flightProgress - 0.14) / 0.22;
            for (let pi = 0; pi < 8; pi++) {
              const ang = -Math.PI * 0.15 - pi * 0.32;
              const dist = pFrac * (28 + (pi % 3) * 14);
              ctx.fillStyle = flightAnim.isSweet ? '#FDE68A' : '#86EFAC';
              ctx.globalAlpha = 1 - pFrac;
              ctx.beginPath();
              ctx.arc(
                ballOriginPt.x + Math.cos(ang) * dist,
                ballOriginPt.y + Math.sin(ang) * dist * 0.7,
                2.8,
                0,
                Math.PI * 2,
              );
              ctx.fill();
            }
            ctx.globalAlpha = 1;
          }

          // Landing splash / sand / confetti particles (moveP > 0.82)
          if (moveP > 0.82) {
            const landFrac = Math.min(1, (moveP - 0.82) / 0.18);
            const isWater = flightAnim.outcome === 'WATER';
            const isBunker = flightAnim.outcome === 'BUNKER';
            const isHoled = flightAnim.outcome === 'HOLED';
            for (let pi = 0; pi < 12; pi++) {
              const ang = -Math.PI * (0.1 + (pi / 12) * 0.8);
              const dist = landFrac * (isWater || isHoled ? 42 : 24);
              ctx.fillStyle = isWater
                ? '#E0F2FE'
                : isBunker
                  ? '#FDE68A'
                  : isHoled
                    ? pi % 2 === 0
                      ? '#F59E0B'
                      : '#34D399'
                    : '#BBF7D0';
              ctx.globalAlpha = 1 - landFrac * 0.9;
              ctx.beginPath();
              ctx.arc(
                groundPt.x + Math.cos(ang) * dist,
                groundPt.y + Math.sin(ang) * dist * 0.85,
                isWater ? 3.8 : 2.6,
                0,
                Math.PI * 2,
              );
              ctx.fill();
            }
            ctx.globalAlpha = 1;
          }
        } else {
          // Ball sitting ready on Tee / Fairway / Rough / Bunker
          if (lie === 'TEE') {
            ctx.strokeStyle = '#F5ECD4';
            ctx.lineWidth = 2.2;
            ctx.beginPath();
            ctx.moveTo(ballOriginPt.x, ballOriginPt.y + 4);
            ctx.lineTo(ballOriginPt.x, ballOriginPt.y - 3);
            ctx.stroke();
          }
          ctx.fillStyle = 'rgba(0,0,0,0.3)';
          ctx.beginPath();
          ctx.ellipse(ballOriginPt.x + 1, ballOriginPt.y + 4, 7, 3, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#FFFFFF';
          ctx.beginPath();
          ctx.arc(ballOriginPt.x, ballOriginPt.y - 4, 6.2, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#CBD5E1';
          ctx.lineWidth = 1;
          ctx.stroke();
        }

        // Other 3 teammates standing around the tee/fairway watching you swing!
        const fairwaySpectatorSpots = [
          { x: 112, y: 378, s: 0.88, right: true },
          { x: 188, y: 344, s: 0.78, right: true },
          { x: 706, y: 368, s: 0.86, right: false },
        ];
        spectators.slice(0, 3).forEach((mate, idx) => {
          const sp = fairwaySpectatorSpots[idx];
          drawSpectatorGolfer(
            ctx,
            mate,
            sp.x,
            sp.y,
            sp.s,
            sp.right,
            idx,
            swingStage,
            flightProgress,
            flightAnim?.outcome ?? null,
            Boolean(flightAnim?.isSweet),
            t,
          );
        });

        // Draw our Cartoon Golfer in the foreground!
        drawCartoonGolfer(
          ctx,
          player.id,
          ballOriginPt.x - 56,
          ballOriginPt.y + 12,
          1.22,
          swingStage,
          powerMeter,
          flightProgress,
          false,
          clubId,
          flightAnim?.outcome ?? null,
          t,
        );
      }

      // 7. Subtle Wind Breeze Streaks across sky
      if (wind.speed >= 4 && wind.dirX !== 0) {
        ctx.strokeStyle = 'rgba(255,255,255,0.28)';
        ctx.lineWidth = 1.4;
        for (let wi = 0; wi < 4; wi++) {
          const span = LOGICAL_W + 120;
          const rawX = (t * (32 + wind.speed * 5) + wi * 230) % span;
          const wx = wind.dirX > 0 ? rawX - 60 : LOGICAL_W + 60 - rawX;
          const wy = 62 + wi * 26;
          ctx.beginPath();
          ctx.moveTo(wx, wy);
          ctx.lineTo(wx + wind.dirX * 36, wy);
          ctx.stroke();
        }
      }

      // 8. Floating Broadcast Callout Banner during/after shot!
      if (flightAnim && flightProgress !== null && flightProgress > 0.25) {
        const pop = Math.min(1, (flightProgress - 0.25) / 0.15);
        ctx.save();
        ctx.globalAlpha = pop;
        const badgeW = 240;
        const badgeH = 38;
        const bx = LOGICAL_W * 0.5 - badgeW / 2;
        const by = 18 + (1 - pop) * 14;
        ctx.fillStyle =
          flightAnim.outcome === 'WATER'
            ? 'rgba(12, 74, 110, 0.92)'
            : flightAnim.outcome === 'HOLED' || flightAnim.isSweet
              ? 'rgba(14, 59, 43, 0.94)'
              : 'rgba(24, 36, 30, 0.88)';
        ctx.strokeStyle = '#E5C16C';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.roundRect(bx, by, badgeW, badgeH, 19);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#FDE68A';
        ctx.font = 'bold 14px system-ui, -apple-system, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(flightAnim.calloutText, LOGICAL_W * 0.5, by + badgeH / 2 + 1);
        ctx.restore();
      }

      // 9. Picture-in-Picture Tactical Overhead Minimap (top-right)
      drawMinimap(ctx, hole, ball, trail, aimOffset, activeBallWorld);

      // 10. Course Landmark Watermark Badge (top-left)
      ctx.save();
      ctx.fillStyle = 'rgba(10, 36, 25, 0.72)';
      ctx.beginPath();
      ctx.roundRect(12, 12, 208, 30, 10);
      ctx.fill();
      ctx.fillStyle = '#E5C16C';
      ctx.font = 'bold 11px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      const landmarkLabel =
        course.id === 'klgcc'
          ? '📍 KLGCC 西场 · 远眺双子塔'
          : course.id === 'the-mines'
            ? '📍 The Mines · 矿湖与金马皇宫'
            : '📍 Bukit Jalil · 体育场 & Tropika';
      ctx.fillText(landmarkLabel, 22, 27);
      ctx.restore();

      ctx.restore();
      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [
    course,
    hole,
    player,
    spectators,
    ball,
    trail,
    lie,
    wind,
    aimOffset,
    swingStage,
    powerMeter,
    clubId,
    distRemainingYards,
    flightAnim,
  ]);

  return (
    <canvas
      ref={canvasRef}
      className="block aspect-[840/440] w-full select-none bg-[#1B4D35]"
      aria-label={`${course.nameZh} 第 ${hole.hole} 洞 2.5D 实景球场`}
    />
  );
}
