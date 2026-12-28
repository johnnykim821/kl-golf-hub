import { useEffect, useRef } from 'react';
import type { GameCourse, GameHole } from '../data/gameCourses';
import type { GamePlayer } from '../data/players';
import {
  getBuildScale,
  getHeightScale,
  resolveAvatar,
  type CustomAvatarConfig,
} from '../data/avatarConfig';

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
  topspin: number; // -5..+5
  sidespin: number; // -4..+4
}

export function GolferAvatarPortrait({
  playerId,
  avatarOverride,
  size = 44,
}: {
  playerId: string;
  avatarOverride?: Partial<CustomAvatarConfig>;
  size?: number;
}) {
  const av = resolveAvatar(playerId, avatarOverride ? { [playerId]: avatarOverride } : undefined);
  const headRx = av.faceShape === 'round' ? 12 : av.faceShape === 'sharp' ? 10 : 11;
  const headRy = av.faceShape === 'round' ? 10.5 : av.faceShape === 'sharp' ? 12 : 11;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      className="shrink-0 rounded-full border-2 border-[#C59B42]/50 bg-gradient-to-b from-[#BCE3FF] to-[#DFF5E3] shadow-sm"
    >
      <ellipse cx="32" cy="58" rx="34" ry="14" fill="#4BAE66" />
      <line x1="16" y1="52" x2="49" y2="15" stroke="#CBD5E1" strokeWidth="2.4" strokeLinecap="round" />
      <ellipse cx="51" cy="14" rx="4.5" ry="2.8" fill="#1E293B" transform="rotate(-35 51 14)" />
      {/* Shoulders */}
      <path d="M16 62 C18 46, 24 42, 32 42 C40 42, 46 46, 48 62 Z" fill={av.topColor} />
      {av.topPattern !== 'solid' && <path d="M27 42 L32 49 L37 42 Z" fill={av.topTrim} />}
      <rect x="28.5" y="36" width="7" height="7" rx="3" fill={av.skin} />
      {/* Face */}
      {av.faceShape === 'square' ? (
        <rect x="21" y="17.5" width="22" height="21" rx="6" fill={av.skin} />
      ) : (
        <ellipse cx="32" cy="28" rx={headRx} ry={headRy} fill={av.skin} />
      )}
      {/* Hair */}
      {av.hairStyle !== 'bald' && (
        <path
          d={
            av.hairStyle === 'curly'
              ? 'M20 26 Q22 15 28 18 Q32 13 37 18 Q43 15 44 26 Q40 21 32 21 Q24 21 20 26 Z'
              : av.hairStyle === 'spiky'
                ? 'M21 26 L23 16 L28 20 L32 14 L36 20 L41 16 L43 26 Q32 21 21 26 Z'
                : 'M21 26 C21 17, 43 17, 43 26 C40 21, 24 21, 21 26 Z'
          }
          fill={av.hairColor}
        />
      )}
      {/* Hat */}
      {av.hatStyle === 'bucket' && (
        <>
          <path d="M21 22 C22 14, 42 14, 43 22 Z" fill={av.hatColor} />
          <ellipse cx="32" cy="22" rx="15" ry="3.2" fill={av.hatColor} stroke="#C59B42" strokeWidth="0.9" />
        </>
      )}
      {av.hatStyle === 'visor' && (
        <>
          <rect x="21" y="19" width="22" height="4.5" rx="2" fill={av.hatColor} />
          <path d="M22 22 Q33 25 45 21.5 L42 24 Q33 26.5 22 23.5 Z" fill={av.topTrim} />
        </>
      )}
      {av.hatStyle === 'cap' && (
        <>
          <path d="M21 22 C21 13.5, 43 13.5, 43 22 Z" fill={av.hatColor} />
          <path d="M21 21.5 Q34 24.5 46 21.5 L44 23.5 Q33 26 21 23 Z" fill={av.hatColor} />
        </>
      )}
      {av.hatStyle === 'beret' && (
        <ellipse cx="30" cy="18.5" rx="14" ry="5.5" fill={av.hatColor} transform="rotate(-10 30 18.5)" />
      )}
      {/* Eyes or Sunglasses */}
      {av.sunglasses !== 'none' ? (
        <g>
          <rect x="23" y="25.5" width="7.5" height="4.5" rx="1.6" fill="#0F172A" stroke="#E5C16C" strokeWidth="0.6" />
          <rect x="33.5" y="25.5" width="7.5" height="4.5" rx="1.6" fill="#0F172A" stroke="#E5C16C" strokeWidth="0.6" />
          <line x1="30.5" y1="27.2" x2="33.5" y2="27.2" stroke="#E5C16C" strokeWidth="1" />
        </g>
      ) : (
        <>
          <circle cx="28" cy="28.5" r="1.4" fill="#18241E" />
          <circle cx="36" cy="28.5" r="1.4" fill="#18241E" />
        </>
      )}
      <path d="M28.5 33.5 Q32 36 35.5 33.5" fill="none" stroke="#8A4B2A" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

/**
 * Full-body customizable cartoon golfer SVG supporting skin, face shape, hair, height, build,
 * hat, sunglasses, top pattern/color, and shorts vs pants!
 */
export function GolferFullCartoon({
  playerId,
  code,
  rank,
  pb,
  avatarOverride,
  active = false,
}: {
  playerId: string;
  code: string;
  rank: number;
  pb: number;
  avatarOverride?: Partial<CustomAvatarConfig>;
  active?: boolean;
}) {
  const av = resolveAvatar(playerId, avatarOverride ? { [playerId]: avatarOverride } : undefined);
  const scaleX = getBuildScale(av.build);
  const scaleY = getHeightScale(av.height);
  const poseVariant = rank % 3;

  const headRx = av.faceShape === 'round' ? 18.5 : av.faceShape === 'sharp' ? 15.2 : 16.8;
  const headRy = av.faceShape === 'round' ? 16 : av.faceShape === 'sharp' ? 18 : 17;

  return (
    <svg
      viewBox="0 0 120 156"
      className="h-auto w-full select-none"
      aria-label={`${code} 自定义卡通高尔夫形象`}
    >
      <defs>
        <linearGradient id={`sky-${playerId}-${rank}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={active ? '#FEF3C7' : '#DBEAFE'} />
          <stop offset="65%" stopColor="#E6F7EB" />
          <stop offset="100%" stopColor="#BCE8C7" />
        </linearGradient>
      </defs>

      <rect x="2" y="2" width="116" height="152" rx="16" fill={`url(#sky-${playerId}-${rank})`} />
      <circle cx="96" cy="24" r="10" fill="#FDE68A" opacity="0.72" />
      <path d="M16 28 Q22 20 30 24 Q37 19 42 28 Z" fill="#FFFFFF" opacity="0.75" />

      {/* Turf mound */}
      <ellipse cx="60" cy="136" rx="52" ry="18" fill="#4DB567" />
      <ellipse cx="60" cy="134" rx={26 * scaleX} ry="5.5" fill="#0E3B2B" opacity="0.22" />

      {/* Scalable Character Body anchored at feet (60, 134) */}
      <g transform={`translate(60, 134) scale(${scaleX.toFixed(2)}, ${scaleY.toFixed(2)}) translate(-60, -134)`}>
        {/* Golf Club */}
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

        {/* Legs: Shorts (skin calves + white socks!) vs Full Pants */}
        {av.bottomType === 'shorts' ? (
          <>
            {/* Bare calves */}
            <path d="M50 112 L48 128" stroke={av.skin} strokeWidth="8.5" strokeLinecap="round" />
            <path d="M70 112 L72 128" stroke={av.skin} strokeWidth="8.5" strokeLinecap="round" />
            {/* White golf crew socks */}
            <path d="M48.5 123 L48 130" stroke="#FFFFFF" strokeWidth="9" strokeLinecap="round" />
            <path d="M71.5 123 L72 130" stroke="#FFFFFF" strokeWidth="9" strokeLinecap="round" />
            {/* Shorts */}
            <path d="M51 96 L49 114" stroke={av.bottomColor} strokeWidth="12.5" strokeLinecap="round" />
            <path d="M69 96 L71 114" stroke={av.bottomColor} strokeWidth="12.5" strokeLinecap="round" />
            <rect x="44" y="94" width="32" height="12" rx="4" fill={av.bottomColor} />
          </>
        ) : (
          <>
            <path d="M51 98 L47 129" stroke={av.bottomColor} strokeWidth="11.5" strokeLinecap="round" />
            <path d="M69 98 L73 129" stroke={av.bottomColor} strokeWidth="11.5" strokeLinecap="round" />
            <rect x="44" y="94" width="32" height="10" rx="3" fill={av.bottomColor} />
          </>
        )}

        {/* Shoes */}
        <ellipse cx="47.5" cy="132" rx="10" ry="4.8" fill={av.shoeColor} stroke="#1E293B" strokeWidth="1.4" />
        <ellipse cx="72.5" cy="132" rx="10" ry="4.8" fill={av.shoeColor} stroke="#1E293B" strokeWidth="1.4" />

        {/* Belt */}
        <rect x="44" y="93" width="32" height="4.8" rx="2" fill="#1E293B" />
        <rect x="57" y="93" width="6" height="4.8" rx="1" fill="#E5C16C" />

        {/* Polo Shirt Torso */}
        <rect x="41" y="61" width="38" height="35" rx="12" fill={av.topColor} stroke="rgba(14,59,43,0.12)" strokeWidth="1" />
        {av.topPattern === 'stripe' && <rect x="41.5" y="75" width="37" height="5.5" fill={av.topTrim} />}
        {av.topPattern === 'collar' && (
          <>
            <rect x="41.5" y="61" width="37" height="8" rx="4" fill={av.topTrim} opacity="0.88" />
          </>
        )}
        <path d="M53 61 L60 72 L67 61 Z" fill={av.topTrim} />

        {/* Arms */}
        {poseVariant === 1 ? (
          <>
            <path d="M43 68 Q31 80 38 92" fill="none" stroke={av.skin} strokeWidth="6.5" strokeLinecap="round" />
            <path d="M77 68 Q89 74 88 83" fill="none" stroke={av.skin} strokeWidth="6.5" strokeLinecap="round" />
            <circle cx="88" cy="83" r="4.5" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="1" />
          </>
        ) : poseVariant === 2 ? (
          <>
            <path d="M43 68 Q29 74 33 62" fill="none" stroke={av.skin} strokeWidth="6.5" strokeLinecap="round" />
            <path d="M77 68 Q92 60 95 48" fill="none" stroke={av.skin} strokeWidth="6.5" strokeLinecap="round" />
            <circle cx="95" cy="48" r="4.5" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="1" />
          </>
        ) : (
          <>
            <path d="M43 68 Q29 78 35 86" fill="none" stroke={av.skin} strokeWidth="6.5" strokeLinecap="round" />
            <path d="M77 68 Q88 60 80 50" fill="none" stroke={av.skin} strokeWidth="6.5" strokeLinecap="round" />
            <circle cx="80" cy="50" r="4.5" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="1" />
          </>
        )}

        {/* Neck & Counter-scaled Head so face doesn't look overly stretched */}
        <g transform={`translate(60, 56) scale(${(1 / Math.sqrt(scaleX)).toFixed(2)}, ${(1 / Math.sqrt(scaleY)).toFixed(2)}) translate(-60, -56)`}>
          <rect x="55" y="51" width="10" height="10" rx="4" fill={av.skin} />
          {/* Ears */}
          <circle cx="43.5" cy="42" r="3.4" fill={av.skin} />
          <circle cx="76.5" cy="42" r="3.4" fill={av.skin} />

          {/* Face Shape */}
          {av.faceShape === 'square' ? (
            <rect x="43.5" y="25" width="33" height="32" rx="9" fill={av.skin} />
          ) : (
            <ellipse cx="60" cy="41" rx={headRx} ry={headRy} fill={av.skin} />
          )}

          {/* Hair Style */}
          {av.hairStyle === 'bald' ? (
            <ellipse cx="53" cy="30" rx="5" ry="2.2" fill="#FFFFFF" opacity="0.4" transform="rotate(-18 53 30)" />
          ) : av.hairStyle === 'curly' ? (
            <path
              d="M42 38 Q42 23 50 25 Q55 18 62 24 Q70 19 74 26 Q79 27 78 38 Q72 30 60 31 Q48 30 42 38 Z"
              fill={av.hairColor}
            />
          ) : av.hairStyle === 'spiky' ? (
            <path
              d="M43 38 L44 26 L50 30 L55 21 L61 29 L66 21 L71 29 L76 25 L77 38 Q60 30 43 38 Z"
              fill={av.hairColor}
            />
          ) : av.hairStyle === 'sidepart' ? (
            <path
              d="M43 39 C43 24, 77 24, 77 38 C73 30, 58 29, 49 34 C46 36, 44 37, 43 39 Z"
              fill={av.hairColor}
            />
          ) : (
            <path d="M43 38 C43 25, 77 25, 77 38 C72 31, 48 31, 43 38 Z" fill={av.hairColor} />
          )}

          {/* Hat Style */}
          {av.hatStyle === 'bucket' && (
            <>
              <path d="M43 31 C45 19, 75 19, 77 31 Z" fill={av.hatColor} />
              <ellipse cx="60" cy="31" rx="23" ry="4.8" fill={av.hatColor} stroke="#C59B42" strokeWidth="1.2" />
            </>
          )}
          {av.hatStyle === 'visor' && (
            <>
              <rect x="43" y="26.5" width="34" height="6.5" rx="2.5" fill={av.hatColor} />
              <path d="M44 30.5 Q62 35.5 81 30 L77 33.5 Q61 37.5 44 33 Z" fill={av.topTrim} />
            </>
          )}
          {av.hatStyle === 'cap' && (
            <>
              <path d="M43 31 C43 18.5, 77 18.5, 77 31 Z" fill={av.hatColor} />
              <path d="M43 30 Q62 35.5 82 30.5 L79 33.5 Q61 37.5 43 33 Z" fill={av.hatColor} />
              <circle cx="60" cy="25.5" r="2.5" fill={av.topTrim} />
            </>
          )}
          {av.hatStyle === 'beret' && (
            <>
              <ellipse cx="57" cy="26.5" rx="20" ry="7.5" fill={av.hatColor} transform="rotate(-8 57 26.5)" />
              <line x1="56" y1="19" x2="55" y2="16" stroke={av.hatColor} strokeWidth="2.4" strokeLinecap="round" />
            </>
          )}

          {/* Eyes or Sunglasses */}
          {av.sunglasses === 'sport' ? (
            <g>
              <path
                d="M44 38.5 Q60 36 76 38.5 L74 44.5 Q66 46 61.5 42.5 L58.5 42.5 Q54 46 46 44.5 Z"
                fill="#0F172A"
                stroke="#38BDF8"
                strokeWidth="1.2"
              />
              <line x1="48" y1="40" x2="54" y2="41.5" stroke="#BAE6FD" strokeWidth="1.2" opacity="0.7" />
              <line x1="65" y1="40" x2="71" y2="41.5" stroke="#BAE6FD" strokeWidth="1.2" opacity="0.7" />
            </g>
          ) : av.sunglasses === 'aviator' ? (
            <g>
              <path d="M46 38.5 Q52 37.5 57.5 39 Q57 45.5 51 45.5 Q45.5 45 46 38.5 Z" fill="#1E293B" stroke="#E5C16C" strokeWidth="1.1" />
              <path d="M62.5 39 Q68 37.5 74 38.5 Q74.5 45 69 45.5 Q63 45.5 62.5 39 Z" fill="#1E293B" stroke="#E5C16C" strokeWidth="1.1" />
              <line x1="57.5" y1="39.5" x2="62.5" y2="39.5" stroke="#E5C16C" strokeWidth="1.2" />
            </g>
          ) : av.sunglasses === 'classic' ? (
            <g>
              <rect x="46" y="38" width="11.5" height="7" rx="2.2" fill="#111827" stroke="#000000" strokeWidth="1.2" />
              <rect x="62.5" y="38" width="11.5" height="7" rx="2.2" fill="#111827" stroke="#000000" strokeWidth="1.2" />
              <line x1="57.5" y1="40.5" x2="62.5" y2="40.5" stroke="#111827" strokeWidth="1.8" />
            </g>
          ) : (
            <>
              <circle cx="54" cy="41.5" r="2" fill="#18241E" />
              <circle cx="66" cy="41.5" r="2" fill="#18241E" />
              <circle cx="54.7" cy="40.8" r="0.7" fill="#FFFFFF" />
              <circle cx="66.7" cy="40.8" r="0.7" fill="#FFFFFF" />
            </>
          )}

          {/* Smile & Blush */}
          <path d="M54.5 48.5 Q60 52.8 65.5 48.5" fill="none" stroke="#8A4B2A" strokeWidth="1.9" strokeLinecap="round" />
          <circle cx="49" cy="45.5" r="2.4" fill="#F472B6" opacity="0.28" />
          <circle cx="71" cy="45.5" r="2.4" fill="#F472B6" opacity="0.28" />
        </g>
      </g>

      {/* Golf Ball */}
      <circle cx="31" cy="133" r="3.8" fill="#FFFFFF" stroke="#0E3B2B" strokeWidth="1" />

      {/* Rank Pill Top-Left */}
      <rect x="8" y="8" width="26" height="17" rx="8.5" fill="#0E3B2B" />
      <text x="21" y="19.5" textAnchor="middle" fontSize="9.5" fontWeight="800" fill="#E5C16C">
        #{rank}
      </text>

      {/* Bottom Name & PB Tag */}
      <rect x="12" y="137" width="96" height="16" rx="8" fill={active ? '#0E3B2B' : 'rgba(14,59,43,0.88)'} />
      <text x="60" y="148" textAnchor="middle" fontSize="9.5" fontWeight="800" fill="#E5C16C">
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
  avatarsMap: Record<string, Partial<CustomAvatarConfig>>;
  ball: SceneBallPos;
  trail: SceneBallPos[];
  lie: SceneLie;
  wind: SceneWind;
  aimOffset: number;
  aimDepthFrac: number; // 0.35..0.95 target ring depth along view
  topspin: number; // -5..+5
  sidespin: number; // -4..+4
  aerialZoom: boolean;
  swingStage: SceneSwingStage;
  powerMeter: number;
  clubId: string;
  distRemainingYards: number;
  greenBreak?: number;
  strokesThisHole?: number;
  flightAnim: ActiveFlightAnim | null;
  onDragAim?: (deltaAimOffset: number, deltaDepth: number) => void;
}

const LOGICAL_W = 840;
const LOGICAL_H = 440;
const HORIZON_Y = 148;

function fairwayCenterAt(y: number, curve: number): number {
  return Math.sin(y * Math.PI) * curve * 0.42;
}

function projectPoint(
  u: number,
  z: number,
  horizonY = HORIZON_Y,
  camOffsetU = 0,
): { x: number; y: number; scale: number } {
  const clampedZ = Math.max(-0.08, Math.min(1.06, z));
  const depth = Math.pow(Math.max(0.001, clampedZ), 0.72);
  const y = LOGICAL_H - 18 - depth * (LOGICAL_H - 18 - (horizonY + 12));
  const scale = 1 - depth * 0.82;
  const spread = 355 * scale;
  const x = LOGICAL_W * 0.5 + (u - camOffsetU * (1 - depth * 0.6)) * spread;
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
  ctx.strokeStyle = '#6B4C35';
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(sway * 5 - 4, -36, sway * 9, -72);
  ctx.stroke();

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
  horizonY: number,
) {
  const sky = ctx.createLinearGradient(0, 0, 0, horizonY + 24);
  if (courseId === 'klgcc') {
    sky.addColorStop(0, '#1B64C2');
    sky.addColorStop(0.58, '#66B4F2');
    sky.addColorStop(1, '#E2F1FC');
  } else if (courseId === 'the-mines') {
    sky.addColorStop(0, '#1F80BE');
    sky.addColorStop(0.55, '#72C6E8');
    sky.addColorStop(1, '#F8E9C4');
  } else {
    sky.addColorStop(0, '#2F7CD1');
    sky.addColorStop(0.56, '#7CC2F4');
    sky.addColorStop(1, '#F6E5B6');
  }
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, LOGICAL_W, horizonY + 28);

  const sunX = courseId === 'klgcc' ? 140 : courseId === 'the-mines' ? 685 : 645;
  const sunY = Math.max(28, horizonY - 92);
  const glow = ctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, 92);
  glow.addColorStop(0, 'rgba(255, 252, 224, 0.95)');
  glow.addColorStop(0.3, 'rgba(255, 236, 170, 0.42)');
  glow.addColorStop(1, 'rgba(255, 236, 170, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(sunX, sunY, 92, 0, Math.PI * 2);
  ctx.fill();

  const drift = (t * (5 + windSpeed * 1.1)) % (LOGICAL_W + 240);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.82)';
  [
    { x: 110, y: 36, s: 1.0 },
    { x: 370, y: 26, s: 0.85 },
    { x: 630, y: 44, s: 0.92 },
  ].forEach((c) => {
    const cx = ((c.x + drift) % (LOGICAL_W + 220)) - 110;
    const cy = Math.min(horizonY - 26, c.y);
    ctx.beginPath();
    ctx.arc(cx, cy, 17 * c.s, 0, Math.PI * 2);
    ctx.arc(cx + 15 * c.s, cy - 5 * c.s, 20 * c.s, 0, Math.PI * 2);
    ctx.arc(cx + 33 * c.s, cy, 15 * c.s, 0, Math.PI * 2);
    ctx.fill();
  });

  // Hills
  ctx.fillStyle = courseId === 'klgcc' ? '#6D9E9E' : '#6A9C88';
  ctx.beginPath();
  ctx.moveTo(0, horizonY + 12);
  ctx.quadraticCurveTo(160, horizonY - 30, 340, horizonY - 10);
  ctx.quadraticCurveTo(540, horizonY - 36, 720, horizonY - 12);
  ctx.lineTo(LOGICAL_W, horizonY - 18);
  ctx.lineTo(LOGICAL_W, horizonY + 20);
  ctx.lineTo(0, horizonY + 20);
  ctx.closePath();
  ctx.fill();

  if (courseId === 'klgcc') {
    // Petronas Twin Towers + KL Tower + Merdeka 118
    ctx.save();
    ctx.fillStyle = '#537A94';
    ctx.beginPath();
    ctx.moveTo(286, horizonY + 4);
    ctx.lineTo(294, horizonY - 50);
    ctx.lineTo(299, horizonY - 72);
    ctx.lineTo(304, horizonY - 46);
    ctx.lineTo(311, horizonY + 4);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#6086A0';
    ctx.fillRect(362, horizonY - 44, 5, 48);
    ctx.beginPath();
    ctx.ellipse(364.5, horizonY - 45, 9, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(363.5, horizonY - 62, 2, 14);

    const drawTower = (tx: number) => {
      ctx.fillStyle = '#4B748F';
      ctx.fillRect(tx - 8, horizonY - 48, 16, 52);
      ctx.fillStyle = '#7AA7C4';
      ctx.fillRect(tx - 6, horizonY - 60, 12, 14);
      ctx.fillStyle = '#B7D8EE';
      ctx.beginPath();
      ctx.moveTo(tx - 4, horizonY - 60);
      ctx.lineTo(tx, horizonY - 78);
      ctx.lineTo(tx + 4, horizonY - 60);
      ctx.closePath();
      ctx.fill();
    };
    drawTower(515);
    drawTower(545);
    ctx.fillStyle = '#DCEEFB';
    ctx.fillRect(523, horizonY - 31, 14, 3.5);
    ctx.restore();
  } else if (courseId === 'the-mines') {
    ctx.save();
    const lakeGrad = ctx.createLinearGradient(0, horizonY - 12, 0, horizonY + 18);
    lakeGrad.addColorStop(0, '#1B82A8');
    lakeGrad.addColorStop(1, '#3DB6D4');
    ctx.fillStyle = lakeGrad;
    ctx.fillRect(0, horizonY - 6, LOGICAL_W, 24);
    ctx.fillStyle = '#E8D6B5';
    ctx.fillRect(510, horizonY - 28, 118, 24);
    ctx.fillStyle = '#C59B42';
    [526, 569, 612].forEach((dx, idx) => {
      const r = idx === 1 ? 13 : 8.5;
      ctx.beginPath();
      ctx.arc(dx, horizonY - 28, r, Math.PI, 0);
      ctx.fill();
    });
    ctx.restore();
  } else {
    // Bukit Jalil Stadium + The Tropika Towers + Clubhouse
    ctx.save();
    ctx.fillStyle = '#D9E5EC';
    ctx.beginPath();
    ctx.moveTo(155, horizonY + 6);
    ctx.quadraticCurveTo(225, horizonY - 28, 295, horizonY + 6);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(162, horizonY + 2);
    ctx.quadraticCurveTo(225, horizonY - 34, 288, horizonY + 2);
    ctx.stroke();

    const drawCondo = (cx: number, h: number) => {
      ctx.fillStyle = '#6C8798';
      ctx.fillRect(cx, horizonY - h, 26, h + 6);
      ctx.fillStyle = '#E2ECEF';
      ctx.fillRect(cx + 2, horizonY - h + 2, 22, 4);
      ctx.fillStyle = 'rgba(255,248,215,0.45)';
      for (let wy = horizonY - h + 10; wy < horizonY - 2; wy += 7) {
        ctx.fillRect(cx + 4, wy, 7, 3);
        ctx.fillRect(cx + 14, wy, 7, 3);
      }
    };
    drawCondo(578, 52);
    drawCondo(612, 60);

    ctx.fillStyle = '#F2E8D5';
    ctx.fillRect(465, horizonY - 12, 56, 17);
    ctx.fillStyle = '#A84E32';
    ctx.beginPath();
    ctx.moveTo(458, horizonY - 11);
    ctx.lineTo(493, horizonY - 25);
    ctx.lineTo(528, horizonY - 11);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // Treeline
  ctx.fillStyle = '#256B41';
  ctx.beginPath();
  ctx.moveTo(0, horizonY + 14);
  for (let x = 0; x <= LOGICAL_W; x += 26) {
    const bump = 10 + Math.sin(x * 0.045) * 6 + Math.cos(x * 0.11) * 4;
    ctx.arc(x, horizonY + 8, bump, Math.PI, 0);
  }
  ctx.lineTo(LOGICAL_W, horizonY + 24);
  ctx.lineTo(0, horizonY + 24);
  ctx.closePath();
  ctx.fill();
}

function drawCustomHeadCanvas(
  ctx: CanvasRenderingContext2D,
  av: CustomAvatarConfig,
  celebrate: boolean,
  sweatDrop: boolean,
  lookUp = 0,
) {
  const rx = av.faceShape === 'round' ? 13.5 : av.faceShape === 'sharp' ? 11.2 : 12.4;
  const ry = av.faceShape === 'round' ? 11.5 : av.faceShape === 'sharp' ? 13 : 12.2;

  ctx.fillStyle = av.skin;
  if (av.faceShape === 'square') {
    ctx.beginPath();
    ctx.roundRect(-12, -12, 24, 24, 6);
    ctx.fill();
  } else {
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Hair
  if (av.hairStyle !== 'bald') {
    ctx.fillStyle = av.hairColor;
    ctx.beginPath();
    if (av.hairStyle === 'spiky') {
      ctx.moveTo(-12, -2);
      ctx.lineTo(-10, -13);
      ctx.lineTo(-4, -9);
      ctx.lineTo(0, -16);
      ctx.lineTo(5, -9);
      ctx.lineTo(11, -13);
      ctx.lineTo(12, -2);
      ctx.closePath();
    } else {
      ctx.arc(-1, -2, 12.5, Math.PI * 0.85, Math.PI * 2.05);
    }
    ctx.fill();
  }

  // Hat
  if (av.hatStyle === 'bucket') {
    ctx.fillStyle = av.hatColor;
    ctx.beginPath();
    ctx.arc(0, -5, 12.5, Math.PI, 0);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(1, -5, 17, 4, 0.08, 0, Math.PI * 2);
    ctx.fill();
  } else if (av.hatStyle === 'visor') {
    ctx.fillStyle = av.hatColor;
    ctx.fillRect(-12, -9, 24, 5);
    ctx.fillStyle = av.topTrim;
    ctx.beginPath();
    ctx.ellipse(9, -6, 11, 3.2, 0.12, 0, Math.PI * 2);
    ctx.fill();
  } else if (av.hatStyle === 'cap') {
    ctx.fillStyle = av.hatColor;
    ctx.beginPath();
    ctx.arc(0, -5, 12.8, Math.PI, 0);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(9, -5.5, 11, 3.2, 0.1, 0, Math.PI * 2);
    ctx.fill();
  } else if (av.hatStyle === 'beret') {
    ctx.fillStyle = av.hatColor;
    ctx.beginPath();
    ctx.ellipse(-2, -9, 14, 5.2, -0.15, 0, Math.PI * 2);
    ctx.fill();
  }

  // Sunglasses or Eyes
  if (av.sunglasses !== 'none') {
    ctx.fillStyle = '#0F172A';
    ctx.strokeStyle = av.sunglasses === 'aviator' ? '#E5C16C' : av.sunglasses === 'sport' ? '#38BDF8' : '#111827';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.roundRect(1, -3.5 + lookUp, 11.5, 4.6, 1.5);
    ctx.fill();
    ctx.stroke();
  } else {
    ctx.fillStyle = '#18241E';
    ctx.beginPath();
    ctx.arc(4, -0.5 + lookUp, 1.45, 0, Math.PI * 2);
    ctx.arc(9.5, -0.5 + lookUp, 1.45, 0, Math.PI * 2);
    ctx.fill();
  }

  // Smile / reaction
  ctx.strokeStyle = '#7C3E24';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  if (celebrate) {
    ctx.arc(6.5, 4, 3.2, 0, Math.PI);
  } else if (sweatDrop) {
    ctx.moveTo(4.5, 5.5);
    ctx.quadraticCurveTo(7, 3.5, 9.5, 5.5);
  } else {
    ctx.moveTo(4.5, 4.5);
    ctx.quadraticCurveTo(7, 6.6, 9.5, 4.5);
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
}

function drawCustomLegsCanvas(ctx: CanvasRenderingContext2D, av: CustomAvatarConfig) {
  if (av.bottomType === 'shorts') {
    // Bare skin calves + white socks + shorts!
    ctx.strokeStyle = av.skin;
    ctx.lineWidth = 7.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-10, -2);
    ctx.lineTo(-10, -18);
    ctx.moveTo(10, -1);
    ctx.lineTo(10, -18);
    ctx.stroke();

    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(-10, -2);
    ctx.lineTo(-10, -8);
    ctx.moveTo(10, -1);
    ctx.lineTo(10, -7);
    ctx.stroke();

    ctx.strokeStyle = av.bottomColor;
    ctx.lineWidth = 10.5;
    ctx.beginPath();
    ctx.moveTo(-10, -17);
    ctx.lineTo(-7, -34);
    ctx.moveTo(10, -17);
    ctx.lineTo(7, -34);
    ctx.stroke();
  } else {
    ctx.strokeStyle = av.bottomColor;
    ctx.lineWidth = 9.8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-10, -2);
    ctx.quadraticCurveTo(-13, -18, -7, -34);
    ctx.moveTo(10, -1);
    ctx.quadraticCurveTo(13, -17, 7, -34);
    ctx.stroke();
  }

  // Shoes
  ctx.fillStyle = av.shoeColor;
  ctx.beginPath();
  ctx.ellipse(-11.5, 0, 9, 4.5, 0, 0, Math.PI * 2);
  ctx.ellipse(11, 1, 9.5, 4.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#1E293B';
  ctx.lineWidth = 1.3;
  ctx.stroke();
}

function drawCartoonGolfer(
  ctx: CanvasRenderingContext2D,
  av: CustomAvatarConfig,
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
  const bx = getBuildScale(av.build);
  const hy = getHeightScale(av.height);
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale * bx, scale * hy);

  let clubAngle = 0.25 + Math.sin(t * 3.1) * 0.04;
  let torsoLean = isPutt ? 0.24 : 0.16;
  let bodyBounce = Math.sin(t * 2.5) * 1.1;
  let celebrate = false;
  let sweatDrop = false;

  if (swingStage === 'POWER' || swingStage === 'ACCURACY') {
    const p = Math.min(1.15, Math.max(0.15, powerMeter / 100));
    clubAngle = 0.25 - p * (isPutt ? 0.85 : 2.35) + (powerMeter > 100 ? Math.sin(t * 26) * 0.06 : 0);
    torsoLean = (isPutt ? 0.24 : 0.14) - p * 0.12;
  } else if (swingStage === 'FLIGHT' && flightProgress !== null) {
    if (flightProgress < 0.16) {
      const k = flightProgress / 0.16;
      const startAng = 0.25 - Math.max(0.5, powerMeter / 100) * (isPutt ? 0.85 : 2.35);
      clubAngle = startAng + k * (isPutt ? 1.55 : 4.25);
      torsoLean = 0.12 + k * 0.08;
    } else if (flightProgress < 0.72) {
      clubAngle = isPutt ? 0.95 : 2.25;
      torsoLean = -0.06;
    } else if (outcome === 'HOLED' || outcome === 'GREEN') {
      celebrate = true;
      bodyBounce = -Math.abs(Math.sin(t * 11)) * 9;
    } else if (outcome === 'WATER') {
      sweatDrop = true;
      clubAngle = 0.55;
      torsoLean = 0.26;
    } else {
      clubAngle = isPutt ? 0.85 : 2.15;
    }
  }

  ctx.fillStyle = 'rgba(8, 28, 18, 0.34)';
  ctx.beginPath();
  ctx.ellipse(2, 4, 28, 8, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.translate(0, bodyBounce);
  drawCustomLegsCanvas(ctx, av);

  ctx.save();
  ctx.translate(0, -34);
  ctx.rotate(torsoLean * 0.45);

  ctx.fillStyle = av.topColor;
  ctx.beginPath();
  ctx.roundRect(-14.5, -32, 29, 34, 10);
  ctx.fill();
  if (av.topPattern === 'stripe') {
    ctx.fillStyle = av.topTrim;
    ctx.fillRect(-13.5, -18, 27, 4.5);
  } else if (av.topPattern === 'collar') {
    ctx.fillStyle = av.topTrim;
    ctx.fillRect(-13.5, -32, 27, 6);
  }
  ctx.fillStyle = av.topTrim;
  ctx.beginPath();
  ctx.moveTo(-6, -32);
  ctx.lineTo(0, -25);
  ctx.lineTo(6, -32);
  ctx.closePath();
  ctx.fill();

  // Head
  ctx.save();
  ctx.translate(2, -45);
  ctx.scale(1 / Math.sqrt(bx), 1 / Math.sqrt(hy));
  drawCustomHeadCanvas(ctx, av, celebrate, sweatDrop, 0);
  ctx.restore();

  // Arms + Club
  ctx.save();
  ctx.translate(4, -24);
  if (celebrate) {
    ctx.strokeStyle = av.skin;
    ctx.lineWidth = 5.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-8, 0);
    ctx.lineTo(-18, -22);
    ctx.moveTo(4, 0);
    ctx.lineTo(18, -26);
    ctx.stroke();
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
    if (swingStage === 'FLIGHT' && flightProgress !== null && flightProgress < 0.2) {
      ctx.strokeStyle = 'rgba(255, 241, 168, 0.78)';
      ctx.lineWidth = 7.5;
      ctx.beginPath();
      ctx.arc(0, 0, 52, 0.2, 1.8);
      ctx.stroke();
    }
    ctx.strokeStyle = av.skin;
    ctx.lineWidth = 5.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-4, 0);
    ctx.lineTo(8, 22);
    ctx.moveTo(4, 0);
    ctx.lineTo(10, 22);
    ctx.stroke();

    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(9, 23, 4.2, 0, Math.PI * 2);
    ctx.fill();

    const clubLen = clubId === '1W' ? 56 : clubId === 'PT' ? 42 : 49;
    ctx.strokeStyle = '#E2E8F0';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(9, 22);
    ctx.lineTo(16, 22 + clubLen);
    ctx.stroke();

    ctx.fillStyle = clubId === '1W' ? '#0F172A' : clubId === 'PT' ? '#C59B42' : '#94A3B8';
    ctx.beginPath();
    if (clubId === '1W') ctx.ellipse(21, 22 + clubLen, 8.5, 5.2, 0.2, 0, Math.PI * 2);
    else if (clubId === 'PT') ctx.roundRect(13, 19 + clubLen, 12, 5.5, 2);
    else ctx.ellipse(19.5, 22 + clubLen, 6.2, 3.2, 0.25, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  ctx.restore();
  ctx.restore();
}

function drawSpectatorGolfer(
  ctx: CanvasRenderingContext2D,
  teammate: GamePlayer,
  av: CustomAvatarConfig,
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
  const bx = getBuildScale(av.build);
  const hy = getHeightScale(av.height);
  ctx.save();
  ctx.translate(x, y);

  const isReacting = swingStage === 'FLIGHT' && flightProgress !== null && flightProgress > 0.62;
  const isCheering = isReacting && (outcome === 'HOLED' || outcome === 'GREEN' || isSweet);
  const isShocked = isReacting && (outcome === 'WATER' || outcome === 'BUNKER');

  const bounce = isCheering
    ? -Math.abs(Math.sin(t * 11 + slotIdx)) * 9
    : Math.sin(t * 2.1 + slotIdx * 1.7) * 0.9;

  ctx.fillStyle = 'rgba(8, 28, 18, 0.3)';
  ctx.beginPath();
  ctx.ellipse(0, 4, 21 * scale * bx, 6.5 * scale, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.translate(0, bounce);
  ctx.scale((facingRight ? scale : -scale) * bx, scale * hy);

  drawCustomLegsCanvas(ctx, av);

  ctx.fillStyle = av.topColor;
  ctx.beginPath();
  ctx.roundRect(-13, -64, 26, 33, 9);
  ctx.fill();
  if (av.topPattern !== 'solid') {
    ctx.fillStyle = av.topTrim;
    ctx.fillRect(-12, -50, 24, 4);
  }

  ctx.strokeStyle = av.skin;
  ctx.lineWidth = 4.8;
  ctx.lineCap = 'round';
  if (isCheering) {
    const clap = Math.sin(t * 16 + slotIdx) * 4;
    ctx.beginPath();
    ctx.moveTo(-10, -54);
    ctx.lineTo(-17, -74 + clap);
    ctx.moveTo(10, -54);
    ctx.lineTo(17, -74 - clap);
    ctx.stroke();
  } else if (isShocked) {
    ctx.beginPath();
    ctx.moveTo(-10, -54);
    ctx.lineTo(-14, -71);
    ctx.moveTo(10, -54);
    ctx.lineTo(14, -71);
    ctx.stroke();
  } else if (slotIdx === 0) {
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
    ctx.beginPath();
    ctx.moveTo(-10, -54);
    ctx.lineTo(-14, -38);
    ctx.moveTo(10, -54);
    ctx.lineTo(12, -73);
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.moveTo(-10, -54);
    ctx.lineTo(-4, -42);
    ctx.moveTo(10, -54);
    ctx.lineTo(4, -42);
    ctx.stroke();
  }

  ctx.save();
  ctx.translate(0, -74);
  ctx.scale(0.9 / Math.sqrt(bx), 0.9 / Math.sqrt(hy));
  drawCustomHeadCanvas(ctx, av, isCheering, isShocked, swingStage === 'FLIGHT' ? -1.8 : 0);
  ctx.restore();

  ctx.restore();

  // Name Tag Pill
  ctx.fillStyle = 'rgba(14, 59, 43, 0.88)';
  ctx.strokeStyle = 'rgba(229, 193, 108, 0.72)';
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

  let bubble: string | null = null;
  if (isCheering) {
    bubble = ['👏 好球!', '🔥 太稳了!', '🐮 PERFECT!'][slotIdx % 3];
  } else if (isShocked) {
    bubble =
      outcome === 'WATER'
        ? ['💦 下水啦!', '🧋 冰茶稳了!', '😱 哎呀!'][slotIdx % 3]
        : ['🏖️ 沙坑见!', '😅 救帕加油!', '👀 切出来!'][slotIdx % 3];
  } else if (swingStage === 'POWER' && slotIdx === 1) {
    bubble = '👀 看你表演';
  }

  if (bubble) {
    const by = -98 * scale * hy + bounce;
    ctx.font = 'bold 10px system-ui, -apple-system, sans-serif';
    const tw = Math.max(46, ctx.measureText(bubble).width + 14);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.95)';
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

/**
 * Golf Clash Iconic Concentric Bullseye Target Ring (White -> Blue -> Orange -> Red -> Gold!)
 */
function drawGolfClashTargetRing(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  pulse: number,
) {
  const r = Math.max(18, 42 * scale) * (1 + Math.sin(pulse * 4) * 0.03);
  const ry = r * 0.42;
  const rings: [number, string][] = [
    [1.0, 'rgba(255, 255, 255, 0.78)'],
    [0.8, 'rgba(37, 99, 235, 0.82)'],
    [0.6, 'rgba(249, 115, 22, 0.86)'],
    [0.4, 'rgba(220, 38, 38, 0.9)'],
    [0.2, 'rgba(250, 204, 21, 0.98)'],
  ];

  ctx.save();
  rings.forEach(([frac, fill]) => {
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.ellipse(x, y, r * frac, ry * frac, 0, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.strokeStyle = 'rgba(14, 59, 43, 0.6)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.ellipse(x, y, r, ry, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

/**
 * Golf Clash Style Circular Wind Compass Widget (top-left of viewport)
 */
function drawWindCompass(ctx: CanvasRenderingContext2D, wind: SceneWind, t: number) {
  const cx = 50;
  const cy = 50;
  const r = 32;

  ctx.save();
  // Dark glass dial
  ctx.fillStyle = 'rgba(10, 34, 24, 0.84)';
  ctx.strokeStyle = 'rgba(229, 193, 108, 0.8)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Inner ring
  ctx.strokeStyle = 'rgba(255,255,255,0.2)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(cx, cy, r - 6, 0, Math.PI * 2);
  ctx.stroke();

  // Rotating wind arrow pointing in actual wind direction
  const angle = Math.atan2(-wind.dirY, wind.dirX) + Math.sin(t * 3) * 0.04;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angle);
  ctx.fillStyle = '#38BDF8';
  ctx.beginPath();
  ctx.moveTo(22, 0);
  ctx.lineTo(4, -7);
  ctx.lineTo(8, -2.5);
  ctx.lineTo(-18, -2.5);
  ctx.lineTo(-18, 2.5);
  ctx.lineTo(8, 2.5);
  ctx.lineTo(4, 7);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Speed pill below compass
  ctx.fillStyle = '#0E3B2B';
  ctx.strokeStyle = '#E5C16C';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.roundRect(cx - 32, cy + r - 6, 64, 18, 9);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 10px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`${wind.speed} mph`, cx, cy + r + 3.5);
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

  const pin = toMini({ y: 1, x: 0 });
  ctx.fillStyle = '#7CE095';
  ctx.beginPath();
  ctx.arc(pin.x, pin.y, 9, 0, Math.PI * 2);
  ctx.fill();

  const bPt = toMini(ball);
  ctx.strokeStyle = 'rgba(229, 193, 108, 0.75)';
  ctx.lineWidth = 1.2;
  ctx.setLineDash([3, 3]);
  ctx.beginPath();
  ctx.moveTo(bPt.x, bPt.y);
  ctx.lineTo(Math.min(mx + mw - 10, bPt.x + 28), bPt.y + aimOffset * 38);
  ctx.stroke();
  ctx.setLineDash([]);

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
  avatarsMap,
  ball,
  trail,
  lie,
  wind,
  aimOffset,
  aimDepthFrac,
  topspin,
  sidespin,
  aerialZoom,
  swingStage,
  powerMeter,
  clubId,
  distRemainingYards,
  greenBreak = 0,
  strokesThisHole = 0,
  flightAnim,
  onDragAim,
}: GolfSceneCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const dragRef = useRef<{ active: boolean; lastX: number; lastY: number }>({
    active: false,
    lastX: 0,
    lastY: 0,
  });

  // Pointer drag directly on the 2.5D course to move the Golf Clash Target Bullseye Ring!
  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (swingStage !== 'IDLE' || !onDragAim) return;
    dragRef.current = { active: true, lastX: e.clientX, lastY: e.clientY };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!dragRef.current.active || !onDragAim) return;
    const dx = e.clientX - dragRef.current.lastX;
    const dy = e.clientY - dragRef.current.lastY;
    dragRef.current.lastX = e.clientX;
    dragRef.current.lastY = e.clientY;
    onDragAim(dx * 0.0022, -dy * 0.0022);
  };

  const handlePointerUp = () => {
    dragRef.current.active = false;
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const targetW = LOGICAL_W * dpr;
    const targetH = LOGICAL_H * dpr;
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    const playerAvatar = resolveAvatar(player.id, avatarsMap);
    const spectatorAvatars = spectators.map((sp) => resolveAvatar(sp.id, avatarsMap));

    let rafId = 0;

    const render = (now: number) => {
      const t = now / 1000;
      ctx.save();
      ctx.scale(dpr, dpr);

      let flightProgress: number | null = null;
      let activeBallWorld: SceneBallPos = ball;
      let ballArcHeight = 0;

      // Dynamic Golf Clash Camera Tracking!
      // - Setup mode: behind golfer (horizon = 148)
      // - Aerial Zoom mode: elevated high over landing zone (horizon = 98)
      // - Flight Chase Camera: glides forward behind the soaring ball!
      let chaseFactor = 0;
      if (flightAnim) {
        const rawP = Math.min(1, Math.max(0, (now - flightAnim.startTime) / flightAnim.durationMs));
        flightProgress = rawP;
        const moveP = rawP <= 0.14 ? 0 : Math.min(1, (rawP - 0.14) / 0.72);
        const eased = 1 - Math.pow(1 - moveP, 1.55);
        // Curve trajectory mid-flight using sidespin!
        const spinBend = Math.sin(eased * Math.PI) * (flightAnim.sidespin * 0.045);
        activeBallWorld = {
          y: flightAnim.from.y + (flightAnim.to.y - flightAnim.from.y) * eased,
          x: flightAnim.from.x + (flightAnim.to.x - flightAnim.from.x) * eased + spinBend,
        };
        if (!flightAnim.isPutt && moveP > 0 && moveP < 1) {
          if (moveP < 0.76) {
            ballArcHeight = Math.sin((moveP / 0.76) * Math.PI) * flightAnim.peakHeight;
          } else if (moveP < 0.9) {
            // 1st Bounce!
            const b1 = (moveP - 0.76) / 0.14;
            ballArcHeight = Math.sin(b1 * Math.PI) * (flightAnim.peakHeight * 0.18);
          } else {
            // 2nd Bounce & Spin Check!
            const b2 = (moveP - 0.9) / 0.1;
            ballArcHeight = Math.sin(b2 * Math.PI) * (flightAnim.peakHeight * 0.06);
          }
        }
        // Smooth chase camera fly-forward during mid-to-late flight
        if (!flightAnim.isPutt && rawP > 0.2) {
          chaseFactor = Math.min(1, (rawP - 0.2) / 0.55);
        }
      }

      const dynamicHorizon = aerialZoom && swingStage !== 'FLIGHT' ? 104 : HORIZON_Y - chaseFactor * 28;

      // 1. Sky + Real KL Landmarks
      drawCourseBackdrop(ctx, course.id, t, wind.speed, dynamicHorizon);

      const isGreenCloseUp = lie === 'GREEN' && (!flightAnim || flightAnim.isPutt);

      if (isGreenCloseUp) {
        // =================================================================
        // GOLF CLASH PUTTING GREEN CLOSE-UP (Dynamic Distance + Camera Angle!)
        // =================================================================
        const puttTurnIdx = Math.max(0, strokesThisHole + trail.length);
        const viewAngleShift = Math.max(
          -0.32,
          Math.min(0.32, ball.x * 1.45 + Math.sin(puttTurnIdx * 1.85) * 0.15),
        );
        const breakScale = Math.min(1, distRemainingYards / 10);
        const effectiveBreak = greenBreak * breakScale;

        const greenBg = ctx.createLinearGradient(0, dynamicHorizon, 0, LOGICAL_H);
        greenBg.addColorStop(0, '#36944E');
        greenBg.addColorStop(0.35, '#4DB466');
        greenBg.addColorStop(1, '#37924F');
        ctx.fillStyle = greenBg;
        ctx.fillRect(0, dynamicHorizon + 8, LOGICAL_W, LOGICAL_H - dynamicHorizon);

        // Mowed green stripes shift dynamically with camera angle on every putt!
        for (let i = -6; i <= 6; i++) {
          if (i % 2 !== 0) continue;
          const stripeShift = viewAngleShift * 0.48;
          const pNearL = projectPoint(i * 0.24 - 0.12 + stripeShift, 0.02, dynamicHorizon);
          const pNearR = projectPoint(i * 0.24 + 0.12 + stripeShift, 0.02, dynamicHorizon);
          const pFarL = projectPoint(i * 0.24 - 0.12 + stripeShift * 0.35, 0.96, dynamicHorizon);
          const pFarR = projectPoint(i * 0.24 + 0.12 + stripeShift * 0.35, 0.96, dynamicHorizon);
          ctx.fillStyle = 'rgba(255, 255, 255, 0.075)';
          ctx.beginPath();
          ctx.moveTo(pNearL.x, pNearL.y);
          ctx.lineTo(pNearR.x, pNearR.y);
          ctx.lineTo(pFarR.x, pFarR.y);
          ctx.lineTo(pFarL.x, pFarL.y);
          ctx.closePath();
          ctx.fill();
        }

        // Putting Slope Grid Lines + Animated Break Chevrons showing green slope!
        ctx.strokeStyle = 'rgba(255,255,255,0.16)';
        ctx.lineWidth = 1;
        for (let gz = 0.2; gz <= 0.85; gz += 0.15) {
          const left = projectPoint(-0.9, gz, dynamicHorizon);
          const right = projectPoint(0.9, gz, dynamicHorizon);
          ctx.beginPath();
          ctx.moveTo(left.x, left.y);
          ctx.lineTo(right.x, right.y);
          ctx.stroke();

          // Subtle animated slope dots drifting in the direction of greenBreak
          if (Math.abs(effectiveBreak) >= 0.02) {
            const slopeDir = effectiveBreak > 0 ? 1 : -1;
            const driftSpeed = 0.28 + Math.abs(effectiveBreak) * 3.5;
            for (let di = -2; di <= 2; di++) {
              const rawU = ((di * 0.36 + t * driftSpeed * slopeDir + 1.8) % 1.44) - 0.72;
              const dotPt = projectPoint(rawU, gz, dynamicHorizon);
              ctx.fillStyle = 'rgba(254, 240, 138, 0.65)';
              ctx.beginPath();
              ctx.arc(dotPt.x, dotPt.y, 2.1 * dotPt.scale + 0.8, 0, Math.PI * 2);
              ctx.fill();
            }
          }
        }

        // Background trees shift horizontally with the camera viewing angle!
        drawRainTree(ctx, 76 + viewAngleShift * 95, dynamicHorizon + 38, 1.05 - viewAngleShift * 0.15);
        drawRainTree(ctx, 768 + viewAngleShift * 85, dynamicHorizon + 36, 1.1 + viewAngleShift * 0.15);

        // True dramatic cup depth & slight angle shift: 3ft tap-in is RIGHT in front, 40ft lag putt is far away!
        const cupZ = Math.min(0.86, Math.max(0.24, 0.19 + Math.sqrt(Math.max(0.35, distRemainingYards)) * 0.155));
        const cupU = -viewAngleShift * 0.42;
        const cupPt = projectPoint(cupU, cupZ, dynamicHorizon);

        // Glowing High-Visibility Gold Cup Halo when aim + greenBreak is lined up into the cup!
        const netLineErr = aimOffset + effectiveBreak;
        const linedUp = Math.abs(netLineErr) <= (distRemainingYards <= 2.2 ? 0.075 : 0.052);
        if (linedUp && swingStage !== 'FLIGHT') {
          const pulse = 0.88 + Math.sin(t * 5) * 0.12;
          ctx.fillStyle = 'rgba(250, 204, 21, 0.42)';
          ctx.beginPath();
          ctx.ellipse(
            cupPt.x,
            cupPt.y,
            (26 * cupPt.scale + 10) * pulse,
            (11 * cupPt.scale + 4) * pulse,
            0,
            0,
            Math.PI * 2,
          );
          ctx.fill();
        }

        // Scale cup & flagstick realistically with distance (close tap-ins show a large inviting cup!)
        const cupRx = 11.5 * cupPt.scale + 4.2;
        const cupRy = 4.6 * cupPt.scale + 1.9;
        ctx.fillStyle = '#0B1610';
        ctx.beginPath();
        ctx.ellipse(cupPt.x, cupPt.y, cupRx, cupRy, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 1.8;
        ctx.stroke();

        const flagH = Math.round(62 + cupPt.scale * 42);
        ctx.strokeStyle = '#F8FAFC';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(cupPt.x, cupPt.y);
        ctx.lineTo(cupPt.x, cupPt.y - flagH);
        ctx.stroke();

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

        const ballStartU = viewAngleShift * 0.18;
        const ballStartPt = projectPoint(ballStartU, 0.14, dynamicHorizon);
        if (swingStage !== 'FLIGHT') {
          // High-Contrast Curved Putting Aim Line (dark outline + vivid Gold/White or Bright Orange — NO faint blue!)
          const rawAimPt = projectPoint(cupU + aimOffset * 1.65, cupZ, dynamicHorizon);
          const breakEndPt = projectPoint(cupU + netLineErr * 1.65, cupZ, dynamicHorizon);
          const ctrlX = (ballStartPt.x + rawAimPt.x) * 0.5 + (rawAimPt.x - breakEndPt.x) * 0.25;
          const ctrlY = (ballStartPt.y + breakEndPt.y) * 0.5;

          ctx.save();
          ctx.lineCap = 'round';
          // Dark shadow casing for crisp readability against bright green grass
          ctx.strokeStyle = 'rgba(7, 25, 17, 0.85)';
          ctx.lineWidth = 7.4;
          ctx.setLineDash([10, 7]);
          ctx.beginPath();
          ctx.moveTo(ballStartPt.x, ballStartPt.y);
          ctx.quadraticCurveTo(ctrlX, ctrlY, breakEndPt.x, breakEndPt.y);
          ctx.stroke();

          // Vivid inner guide line: Bright White-Gold when lined up, High-Visibility Bright Orange-Yellow when off-line
          ctx.strokeStyle = linedUp ? '#FEF08A' : '#FF9F1C';
          ctx.lineWidth = 3.8;
          ctx.shadowColor = linedUp ? '#FACC15' : '#EA580C';
          ctx.shadowBlur = linedUp ? 10 : 6;
          ctx.beginPath();
          ctx.moveTo(ballStartPt.x, ballStartPt.y);
          ctx.quadraticCurveTo(ctrlX, ctrlY, breakEndPt.x, breakEndPt.y);
          ctx.stroke();
          ctx.setLineDash([]);

          // Crisp target bullseye dot at predicted cup-level arrival point
          ctx.fillStyle = linedUp ? '#FEF08A' : '#FF9F1C';
          ctx.strokeStyle = '#071911';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(breakEndPt.x, breakEndPt.y, 5.2, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }

        let curGreenPt = ballStartPt;
        if (flightAnim && flightProgress !== null) {
          const moveP = flightProgress <= 0.14 ? 0 : Math.min(1, (flightProgress - 0.14) / 0.72);
          const eased = 1 - Math.pow(1 - moveP, 1.8);
          const targetU = flightAnim.outcome === 'HOLED' ? cupU : cupU + flightAnim.to.x * 1.9;
          const targetZ = flightAnim.outcome === 'HOLED' ? cupZ : Math.max(0.24, cupZ * 0.9);
          const curU = ballStartU + (targetU - ballStartU) * eased;
          const curZ = 0.14 + (targetZ - 0.14) * eased;
          curGreenPt = projectPoint(curU, curZ, dynamicHorizon);

          // High-contrast Pure White putt roll trail with dark shadow backing
          ctx.save();
          ctx.lineCap = 'round';
          ctx.strokeStyle = 'rgba(7, 25, 17, 0.7)';
          ctx.lineWidth = 6.2;
          ctx.beginPath();
          ctx.moveTo(ballStartPt.x, ballStartPt.y);
          ctx.lineTo(curGreenPt.x, curGreenPt.y);
          ctx.stroke();
          ctx.strokeStyle = '#FFFFFF';
          ctx.lineWidth = 3.2;
          ctx.beginPath();
          ctx.moveTo(ballStartPt.x, ballStartPt.y);
          ctx.lineTo(curGreenPt.x, curGreenPt.y);
          ctx.stroke();
          ctx.restore();
        }

        const ballDroppedInCup =
          flightAnim?.outcome === 'HOLED' && flightProgress !== null && flightProgress > 0.82;
        if (!ballDroppedInCup) {
          const br = Math.max(4.5, 7.6 * curGreenPt.scale + 2.2);
          ctx.fillStyle = 'rgba(0,0,0,0.3)';
          ctx.beginPath();
          ctx.ellipse(curGreenPt.x + 2, curGreenPt.y + 3, br, br * 0.45, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#FFFFFF';
          ctx.beginPath();
          ctx.arc(curGreenPt.x, curGreenPt.y - 2, br, 0, Math.PI * 2);
          ctx.fill();
        }

        // Dynamic Watching Teammates reposition around the green collar on every putt!
        const spectatorPresets = [
          [
            { x: 112, y: 316, s: 0.78, right: true },
            { x: 184, y: 296, s: 0.71, right: true },
            { x: 720, y: 310, s: 0.76, right: false },
          ],
          [
            { x: 132, y: 300, s: 0.74, right: true },
            { x: 646, y: 292, s: 0.7, right: false },
            { x: 728, y: 320, s: 0.8, right: false },
          ],
          [
            { x: 96, y: 332, s: 0.82, right: true },
            { x: 670, y: 306, s: 0.74, right: false },
            { x: 748, y: 290, s: 0.68, right: false },
          ],
        ];
        const greenSpectatorSpots = spectatorPresets[puttTurnIdx % spectatorPresets.length];
        spectators.slice(0, 3).forEach((mate, idx) => {
          const sp = greenSpectatorSpots[idx];
          drawSpectatorGolfer(
            ctx,
            mate,
            spectatorAvatars[idx],
            sp.x + viewAngleShift * 26,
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

        drawCartoonGolfer(
          ctx,
          playerAvatar,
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

        // Live Putt Distance Pill at top-center so player sees exact updated distance on every putt!
        if (!flightAnim) {
          const feetDisp = Math.max(1, Math.round(distRemainingYards * 3));
          ctx.save();
          const pillW = 218;
          const pillX = LOGICAL_W * 0.5 - pillW / 2;
          ctx.fillStyle = 'rgba(10, 36, 25, 0.84)';
          ctx.strokeStyle = linedUp ? '#FACC15' : 'rgba(229, 193, 108, 0.65)';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.roundRect(pillX, 14, pillW, 28, 14);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = linedUp ? '#FEF08A' : '#F8FAFC';
          ctx.font = 'bold 12px system-ui, -apple-system, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(
            `⛳ 第 ${strokesThisHole + 1} 杆推杆 · 距洞 ${feetDisp} 英尺`,
            LOGICAL_W * 0.5,
            28.5,
          );
          ctx.restore();
        }
      } else {
        // =================================================================
        // 2.5D / 3D CHASE CAMERA FAIRWAY VIEW (GOLF CLASH STYLE!)
        // =================================================================
        const roughGrad = ctx.createLinearGradient(0, dynamicHorizon, 0, LOGICAL_H);
        roughGrad.addColorStop(0, '#23663D');
        roughGrad.addColorStop(0.45, '#2A7646');
        roughGrad.addColorStop(1, '#1E5A35');
        ctx.fillStyle = roughGrad;
        ctx.fillRect(0, dynamicHorizon + 10, LOGICAL_W, LOGICAL_H - dynamicHorizon);

        // Chase camera advances viewOriginY smoothly forward behind the ball (up to 0.92 near green!)
        const baseOriginY = Math.min(0.92, ball.y);
        const chaseAdvance =
          flightAnim && !flightAnim.isPutt
            ? chaseFactor * Math.max(0, Math.min(0.45, (flightAnim.to.y - baseOriginY) * 0.58))
            : aerialZoom
              ? Math.min(0.32, (1 - baseOriginY) * 0.35)
              : 0;
        const viewOriginY = Math.min(0.93, baseOriginY + chaseAdvance);
        const viewSpanY = Math.max(0.08, 1 - viewOriginY);
        const toLocalZ = (worldY: number) => (worldY - viewOriginY) / viewSpanY;
        const camOffsetU = chaseFactor * (activeBallWorld.x - ball.x) * 0.45;

        // Sliced perspective fairway stripes
        const slices = 22;
        for (let i = slices - 1; i >= 0; i--) {
          const z0 = i / slices;
          const z1 = (i + 1) / slices;
          const wy0 = viewOriginY + z0 * viewSpanY;
          const wy1 = viewOriginY + z1 * viewSpanY;

          const c0 = fairwayCenterAt(wy0, hole.curve) - ball.x * (1 - z0) * 0.55;
          const c1 = fairwayCenterAt(wy1, hole.curve) - ball.x * (1 - z1) * 0.55;
          const hw = 0.36 * hole.fairwayWidth;

          const p0L = projectPoint(c0 - hw, z0, dynamicHorizon, camOffsetU);
          const p0R = projectPoint(c0 + hw, z0, dynamicHorizon, camOffsetU);
          const p1L = projectPoint(c1 - hw, z1, dynamicHorizon, camOffsetU);
          const p1R = projectPoint(c1 + hw, z1, dynamicHorizon, camOffsetU);

          ctx.fillStyle = i % 2 === 0 ? '#45A95F' : '#3C9954';
          ctx.beginPath();
          ctx.moveTo(p0L.x, p0L.y);
          ctx.lineTo(p0R.x, p0R.y);
          ctx.lineTo(p1R.x, p1R.y);
          ctx.lineTo(p1L.x, p1L.y);
          ctx.closePath();
          ctx.fill();
        }

        const drawPerspectiveWater = (uCenter: number, zCenter: number, rx: number, rz: number) => {
          if (zCenter < -0.05 || zCenter > 1.05) return;
          const pt = projectPoint(uCenter, zCenter, dynamicHorizon, camOffsetU);
          const w = rx * 320 * pt.scale;
          const h = rz * 115 * pt.scale + 8;
          ctx.fillStyle = '#D5C392';
          ctx.beginPath();
          ctx.ellipse(pt.x, pt.y + 2, w + 5, h + 3, 0, 0, Math.PI * 2);
          ctx.fill();
          const wg = ctx.createLinearGradient(pt.x - w, pt.y - h, pt.x + w, pt.y + h);
          wg.addColorStop(0, '#1D74A8');
          wg.addColorStop(0.5, '#34A3D4');
          wg.addColorStop(1, '#1C6B9C');
          ctx.fillStyle = wg;
          ctx.beginPath();
          ctx.ellipse(pt.x, pt.y, w, h, 0, 0, Math.PI * 2);
          ctx.fill();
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

        if (hole.water === 'left') drawPerspectiveWater(-0.72, toLocalZ(0.56), 0.34, 0.28);
        else if (hole.water === 'right') drawPerspectiveWater(0.72, toLocalZ(0.56), 0.34, 0.28);
        else if (hole.water === 'front-green') drawPerspectiveWater(0, toLocalZ(0.84), 0.44, 0.14);
        else if (hole.water === 'carry') drawPerspectiveWater(0, toLocalZ(0.52), 0.92, 0.19);

        const drawPerspectiveBunker = (uCenter: number, zCenter: number, size: number) => {
          // Only render distant bunkers strictly AHEAD of the golfer (never falsely under feet when lie !== 'BUNKER'!)
          if (zCenter < 0.26 || zCenter > 1.02) return;
          const shiftedU = uCenter - ball.x * (1 - zCenter) * 0.55;
          const pt = projectPoint(shiftedU, zCenter, dynamicHorizon, camOffsetU);
          const rx = size * 68 * pt.scale;
          const ry = size * 22 * pt.scale + 3;
          ctx.fillStyle = '#AE9359';
          ctx.beginPath();
          ctx.ellipse(pt.x, pt.y - 2, rx, ry, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#F3E5BC';
          ctx.beginPath();
          ctx.ellipse(pt.x, pt.y + 1, rx * 0.94, ry * 0.85, 0, 0, Math.PI * 2);
          ctx.fill();
        };

        if (hole.bunker === 'left' || hole.bunker === 'both') drawPerspectiveBunker(-0.46, toLocalZ(0.84), 1.0);
        if (hole.bunker === 'right' || hole.bunker === 'both') drawPerspectiveBunker(0.48, toLocalZ(0.86), 1.05);
        if (hole.bunker === 'front') drawPerspectiveBunker(0.05, toLocalZ(0.83), 1.15);

        // Distant Putting Green & Flagstick
        const greenPt = projectPoint(-ball.x * 0.08, 0.96, dynamicHorizon, camOffsetU);
        const greenRx = 72 * greenPt.scale + 22;
        const greenRy = 18 * greenPt.scale + 7;
        ctx.fillStyle = '#6BD484';
        ctx.strokeStyle = '#A6F0B7';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(greenPt.x, greenPt.y, greenRx, greenRy, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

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

        // Tropical Trees along corridor
        [
          { u: -1.12, z: 0.9, type: 'rain' },
          { u: 1.14, z: 0.92, type: 'palm' },
          { u: -1.04, z: 0.72, type: 'palm' },
          { u: 1.06, z: 0.7, type: 'rain' },
          { u: -1.08, z: 0.48, type: 'rain' },
          { u: 1.1, z: 0.46, type: 'palm' },
          { u: -1.16, z: 0.22, type: 'palm' },
          { u: 1.18, z: 0.24, type: 'rain' },
        ].forEach((tr, idx) => {
          const p = projectPoint(tr.u, tr.z, dynamicHorizon, camOffsetU);
          const sway = Math.sin(t * 1.4 + idx) * (0.25 + wind.speed * 0.04);
          if (tr.type === 'palm') drawPalmTree(ctx, p.x, p.y + 8, p.scale * 1.35 + 0.2, sway);
          else drawRainTree(ctx, p.x, p.y + 10, p.scale * 1.25 + 0.25);
        });

        const ballOriginPt = projectPoint(0, 0.09, dynamicHorizon, camOffsetU);

        // Golf Clash Interactive Target Bullseye Ring + Multi-Bounce Ball Guide!
        if (swingStage !== 'FLIGHT') {
          const targetZ = Math.min(0.95, Math.max(0.32, aimDepthFrac));
          const targetU = aimOffset * 2.0;
          const targetPt = projectPoint(targetU, targetZ, dynamicHorizon, camOffsetU);

          // Draw Concentric Golf Clash Target Bullseye!
          drawGolfClashTargetRing(ctx, targetPt.x, targetPt.y, targetPt.scale * 1.25, t);

          // Glowing Multi-Bounce Ball Guide (reacts live to Topspin/Backspin & Sidespin!)
          const spinRollDeltaZ = Math.max(0.02, Math.min(0.24, 0.1 + topspin * 0.022));
          const spinCurveU = sidespin * 0.045;
          const bounce1Pt = projectPoint(
            targetU + spinCurveU * 0.7,
            Math.min(0.99, targetZ + spinRollDeltaZ * 0.55),
            dynamicHorizon,
            camOffsetU,
          );
          const rollEndPt = projectPoint(
            targetU + spinCurveU * 1.35,
            Math.min(1.0, targetZ + spinRollDeltaZ),
            dynamicHorizon,
            camOffsetU,
          );

          // Carry arc preview (high-contrast bright gold-white with dark backing so it pops over grass!)
          if (!aerialZoom) {
            ctx.save();
            ctx.strokeStyle = 'rgba(7, 25, 17, 0.55)';
            ctx.lineWidth = 4.6;
            ctx.setLineDash([7, 6]);
            ctx.beginPath();
            ctx.moveTo(ballOriginPt.x, ballOriginPt.y - 3);
            ctx.quadraticCurveTo(
              (ballOriginPt.x + targetPt.x) * 0.5 + sidespin * 16,
              Math.min(ballOriginPt.y, targetPt.y) - 72,
              targetPt.x,
              targetPt.y,
            );
            ctx.stroke();

            ctx.strokeStyle = '#FEF08A';
            ctx.lineWidth = 2.4;
            ctx.beginPath();
            ctx.moveTo(ballOriginPt.x, ballOriginPt.y - 3);
            ctx.quadraticCurveTo(
              (ballOriginPt.x + targetPt.x) * 0.5 + sidespin * 16,
              Math.min(ballOriginPt.y, targetPt.y) - 72,
              targetPt.x,
              targetPt.y,
            );
            ctx.stroke();
            ctx.setLineDash([]);
            ctx.restore();
          }

          // 1st Bounce hop + 2nd roll guide line (high-contrast dark-cased bright gold/white!)
          ctx.save();
          ctx.strokeStyle = 'rgba(7, 25, 17, 0.72)';
          ctx.lineWidth = 5.2;
          ctx.beginPath();
          ctx.moveTo(targetPt.x, targetPt.y);
          ctx.quadraticCurveTo(
            (targetPt.x + bounce1Pt.x) * 0.5,
            Math.min(targetPt.y, bounce1Pt.y) - (14 - topspin * 1.2),
            bounce1Pt.x,
            bounce1Pt.y,
          );
          ctx.lineTo(rollEndPt.x, rollEndPt.y);
          ctx.stroke();

          ctx.strokeStyle = '#FFFFFF';
          ctx.lineWidth = 2.8;
          ctx.beginPath();
          ctx.moveTo(targetPt.x, targetPt.y);
          ctx.quadraticCurveTo(
            (targetPt.x + bounce1Pt.x) * 0.5,
            Math.min(targetPt.y, bounce1Pt.y) - (14 - topspin * 1.2),
            bounce1Pt.x,
            bounce1Pt.y,
          );
          ctx.lineTo(rollEndPt.x, rollEndPt.y);
          ctx.stroke();
          ctx.restore();

          ctx.fillStyle = '#FACC15';
          ctx.beginPath();
          ctx.arc(bounce1Pt.x, bounce1Pt.y, 3.6, 0, Math.PI * 2);
          ctx.arc(rollEndPt.x, rollEndPt.y, 4.4, 0, Math.PI * 2);
          ctx.fill();
        }

        // Foreground Golfer + 3 Watching Teammates (visible when not zoomed into aerial view & before chase cam flies past them)
        const showForegroundGolfers = !aerialZoom && chaseFactor < 0.35;
        if (showForegroundGolfers) {
          ctx.save();
          ctx.globalAlpha = Math.max(0, 1 - chaseFactor * 3.2);
          if (lie === 'TEE') {
            ctx.fillStyle = '#53BC6F';
            ctx.beginPath();
            ctx.ellipse(ballOriginPt.x, ballOriginPt.y + 8, 125, 24, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#FFFFFF';
            ctx.beginPath();
            ctx.arc(ballOriginPt.x - 95, ballOriginPt.y + 6, 6, 0, Math.PI * 2);
            ctx.arc(ballOriginPt.x + 95, ballOriginPt.y + 6, 6, 0, Math.PI * 2);
            ctx.fill();
          } else if (lie === 'BUNKER') {
            ctx.fillStyle = '#B89A58';
            ctx.beginPath();
            ctx.ellipse(ballOriginPt.x, ballOriginPt.y + 7, 148, 32, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#F3E5BC';
            ctx.beginPath();
            ctx.ellipse(ballOriginPt.x, ballOriginPt.y + 11, 138, 27, 0, 0, Math.PI * 2);
            ctx.fill();
          } else if (lie === 'FAIRWAY') {
            // Crisp lush emerald fairway lie pad under feet so exiting a bunker visibly switches to grass!
            ctx.fillStyle = '#4EBA6A';
            ctx.beginPath();
            ctx.ellipse(ballOriginPt.x, ballOriginPt.y + 10, 146, 26, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = 'rgba(255,255,255,0.22)';
            ctx.lineWidth = 1.5;
            ctx.stroke();
          } else if (lie === 'ROUGH') {
            // Darker tufted rough grass pad under feet
            ctx.fillStyle = '#1C5E35';
            ctx.beginPath();
            ctx.ellipse(ballOriginPt.x, ballOriginPt.y + 10, 146, 28, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#2B7D48';
            for (let gi = -5; gi <= 5; gi++) {
              const gx = ballOriginPt.x + gi * 22;
              const gy = ballOriginPt.y + 8 + (gi % 2) * 5;
              ctx.beginPath();
              ctx.moveTo(gx - 5, gy + 5);
              ctx.lineTo(gx, gy - 6);
              ctx.lineTo(gx + 5, gy + 5);
              ctx.fill();
            }
          }

          // 3 Watching Teammates!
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
              spectatorAvatars[idx],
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

          // Active Swinging Golfer!
          drawCartoonGolfer(
            ctx,
            playerAvatar,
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
          ctx.restore();
        }

        // ProTracer Ball Flight & Bounces
        if (flightAnim && flightProgress !== null) {
          const moveP = flightProgress <= 0.14 ? 0 : Math.min(1, (flightProgress - 0.14) / 0.72);
          const tracerPts: { x: number; y: number }[] = [];
          const steps = 26;
          for (let sIdx = 0; sIdx <= steps; sIdx++) {
            const frac = (sIdx / steps) * moveP;
            const eased = 1 - Math.pow(1 - frac, 1.55);
            const wy = flightAnim.from.y + (flightAnim.to.y - flightAnim.from.y) * eased;
            const wx =
              flightAnim.from.x +
              (flightAnim.to.x - flightAnim.from.x) * eased +
              Math.sin(eased * Math.PI) * (flightAnim.sidespin * 0.045);
            const localZ = Math.min(0.98, Math.max(0.06, 0.09 + toLocalZ(wy) * 0.88));
            const localU = (wx - ball.x) * 1.25;
            const pt = projectPoint(localU, localZ, dynamicHorizon, camOffsetU);
            let hArc = 0;
            if (frac > 0 && frac < 0.76) hArc = Math.sin((frac / 0.76) * Math.PI) * flightAnim.peakHeight;
            else if (frac >= 0.76 && frac < 0.9) hArc = Math.sin(((frac - 0.76) / 0.14) * Math.PI) * (flightAnim.peakHeight * 0.18);
            else if (frac >= 0.9) hArc = Math.sin(((frac - 0.9) / 0.1) * Math.PI) * (flightAnim.peakHeight * 0.06);
            tracerPts.push({ x: pt.x, y: pt.y - hArc });
          }

          if (tracerPts.length > 1) {
            ctx.save();
            ctx.strokeStyle = flightAnim.isSweet ? 'rgba(255, 214, 89, 0.95)' : 'rgba(56, 189, 248, 0.9)';
            ctx.lineWidth = flightAnim.isSweet ? 4.4 : 3.2;
            ctx.lineCap = 'round';
            ctx.shadowColor = flightAnim.isSweet ? '#F59E0B' : '#38BDF8';
            ctx.shadowBlur = 12;
            ctx.beginPath();
            tracerPts.forEach((tp, idx) => {
              if (idx === 0) ctx.moveTo(tp.x, tp.y);
              else ctx.lineTo(tp.x, tp.y);
            });
            ctx.stroke();
            ctx.restore();
          }

          const curZ = Math.min(0.98, Math.max(0.06, 0.09 + toLocalZ(activeBallWorld.y) * 0.88));
          const curU = (activeBallWorld.x - ball.x) * 1.25;
          const groundPt = projectPoint(curU, curZ, dynamicHorizon, camOffsetU);
          const br = Math.max(2.8, 6.4 * groundPt.scale + 1.5);

          ctx.fillStyle = 'rgba(0,0,0,0.28)';
          ctx.beginPath();
          ctx.ellipse(groundPt.x, groundPt.y + 2, br * 1.1, br * 0.45, 0, 0, Math.PI * 2);
          ctx.fill();

          if (!(flightAnim.outcome === 'WATER' && moveP > 0.82)) {
            ctx.fillStyle = '#FFFFFF';
            ctx.beginPath();
            ctx.arc(groundPt.x, groundPt.y - ballArcHeight - 2, br, 0, Math.PI * 2);
            ctx.fill();
          }

          if (moveP > 0.78) {
            const landFrac = Math.min(1, (moveP - 0.78) / 0.22);
            const isWater = flightAnim.outcome === 'WATER';
            const isBunker = flightAnim.outcome === 'BUNKER';
            const isHoled = flightAnim.outcome === 'HOLED';
            for (let pi = 0; pi < 12; pi++) {
              const ang = -Math.PI * (0.1 + (pi / 12) * 0.8);
              const dist = landFrac * (isWater || isHoled ? 44 : 26);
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
                isWater ? 4 : 2.8,
                0,
                Math.PI * 2,
              );
              ctx.fill();
            }
            ctx.globalAlpha = 1;
          }
        } else if (!aerialZoom) {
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
        }
      }

      // Broadcast Callout Banner during flight
      if (flightAnim && flightProgress !== null && flightProgress > 0.22) {
        const pop = Math.min(1, (flightProgress - 0.22) / 0.14);
        ctx.save();
        ctx.globalAlpha = pop;
        const badgeW = 256;
        const badgeH = 38;
        const bx = LOGICAL_W * 0.5 - badgeW / 2;
        const by = 18 + (1 - pop) * 14;
        ctx.fillStyle =
          flightAnim.outcome === 'WATER'
            ? 'rgba(12, 74, 110, 0.94)'
            : flightAnim.outcome === 'HOLED' || flightAnim.isSweet
              ? 'rgba(14, 59, 43, 0.95)'
              : 'rgba(24, 36, 30, 0.9)';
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

      // Golf Clash Wind Compass (top-left) + Tactical Minimap (top-right)
      drawWindCompass(ctx, wind, t);
      drawMinimap(ctx, hole, ball, trail, aimOffset, activeBallWorld);

      // Interactive Drag Hint Pill (bottom-right when IDLE)
      if (swingStage === 'IDLE') {
        ctx.save();
        ctx.fillStyle = 'rgba(10, 36, 25, 0.72)';
        ctx.beginPath();
        ctx.roundRect(LOGICAL_W - 208, LOGICAL_H - 30, 196, 22, 11);
        ctx.fill();
        ctx.fillStyle = '#E5C16C';
        ctx.font = 'bold 10px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('👆 拖动画面即可移动落点靶环', LOGICAL_W - 110, LOGICAL_H - 19);
        ctx.restore();
      }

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
    avatarsMap,
    ball,
    trail,
    lie,
    wind,
    aimOffset,
    aimDepthFrac,
    topspin,
    sidespin,
    aerialZoom,
    swingStage,
    powerMeter,
    clubId,
    distRemainingYards,
    greenBreak,
    strokesThisHole,
    flightAnim,
  ]);

  return (
    <canvas
      ref={canvasRef}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      className="block aspect-[840/440] max-h-[42vh] w-full max-w-full touch-none select-none bg-[#1B4D35] cursor-crosshair sm:max-h-[48vh]"
      aria-label={`${course.nameZh} 第 ${hole.hole} 洞 决战高尔夫实景球场`}
    />
  );
}
