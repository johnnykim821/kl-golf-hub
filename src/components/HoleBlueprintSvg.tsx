import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import {
  Compass,
  ExternalLink,
  Flag,
  Grid,
  Maximize2,
  Satellite,
  Target,
  Waves,
  BookOpen,
} from 'lucide-react';
import { getCourseHolePlans, type CourseHolePlan } from '../data/allCourseHoles';
import realCourseMapsRaw from '../data/realCourseMaps.json';
import officialHoleMapsRaw from '../data/officialHoleMaps.json';
import coursesJson from '../data/courses.json';

interface OfficialHoleCourseBundle {
  kind: 'official-diagram' | 'official-aerial';
  label: string;
  count: number;
  holes: Record<string, string>;
}

const OFFICIAL_HOLE_MAPS = officialHoleMapsRaw as unknown as Record<
  string,
  OfficialHoleCourseBundle
>;

function getOfficialHoleImage(
  courseId: string,
  holeNumber: number,
): { src: string; kind: 'official-diagram' | 'official-aerial'; label: string } | null {
  const bundle = OFFICIAL_HOLE_MAPS[courseId];
  const rel = bundle?.holes?.[String(holeNumber)];
  if (!bundle || !rel) return null;
  const base = (import.meta.env.BASE_URL || '/').replace(/\/?$/, '/');
  return { src: `${base}${rel}`, kind: bundle.kind, label: bundle.label };
}

/**
 * Builds an organic tapered polygon ribbon hugging a real GPS centerline polyline
 * (so OSM courses with hole lines but no fairway polygons still render like a lush yardage book!).
 */
function buildCenterlineRibbon(
  pts: [number, number][],
  halfWidthAt: (frac: number) => number,
): string {
  if (pts.length < 2) return '';
  // Resample polyline gently so curves & pinch zones look smooth
  const dense: [number, number][] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const [x1, y1] = pts[i];
    const [x2, y2] = pts[i + 1];
    const steps = 4;
    for (let s = 0; s < steps; s++) {
      const f = s / steps;
      dense.push([x1 + (x2 - x1) * f, y1 + (y2 - y1) * f]);
    }
  }
  dense.push(pts[pts.length - 1]);

  const leftSide: [number, number][] = [];
  const rightSide: [number, number][] = [];
  const n = dense.length;

  for (let i = 0; i < n; i++) {
    const prev = dense[Math.max(0, i - 1)];
    const next = dense[Math.min(n - 1, i + 1)];
    const dx = next[0] - prev[0];
    const dy = next[1] - prev[1];
    const len = Math.hypot(dx, dy) || 1;
    // Perpendicular unit normal
    const nx = -dy / len;
    const ny = dx / len;
    const frac = i / Math.max(1, n - 1);
    const hw = halfWidthAt(frac);
    leftSide.push([dense[i][0] + nx * hw, dense[i][1] + ny * hw]);
    rightSide.unshift([dense[i][0] - nx * hw, dense[i][1] - ny * hw]);
  }

  return [...leftSide, ...rightSide]
    .map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`)
    .join(' ');
}

interface RealOsmHoleMap {
  hole: number;
  par: number | null;
  lengthM: number;
  bearingDeg: number;
  teeLatLng: [number, number];
  greenLatLng: [number, number];
  line: [number, number][];
  fairways: [number, number][][];
  greens: [number, number][][];
  bunkers: [number, number][][];
  tees: [number, number][][];
  waters: [number, number][][];
}

interface RealCourseMapBundle {
  holeCount: number;
  holes: Record<string, RealOsmHoleMap>;
}

const REAL_MAPS = realCourseMapsRaw as unknown as Record<string, RealCourseMapBundle>;

export const OFFICIAL_COURSE_GUIDE_URLS: Record<string, { label: string; url: string }> = {
  'bukit-jalil': { label: 'Berjaya Clubs 武吉加里尔官网', url: 'https://www.berjayaclubs.com/jalil/' },
  klgcc: { label: 'KLGCC 西场官方逐洞图', url: 'https://www.klgcc.com/golf/courses/west-course' },
  'the-mines': { label: 'The Mines 官网球场指南', url: 'https://www.theminesgolf.com/course-guide' },
  'kota-permai': { label: 'Kota Permai 官方 18 洞图', url: 'https://www.kotapermai.com.my/golf/' },
  saujana: { label: 'Saujana Palm 官方逐洞图', url: 'https://www.saujanagolf.com.my/' },
  glenmarie: { label: 'Glenmarie Garden 官方图', url: 'https://www.glenmarie.com.my/golf/garden-course' },
  tropicana: { label: 'Tropicana 官网球场指南', url: 'https://tropicanagolf.com/the-club/golf-course' },
  'palm-garden': { label: 'Palm Garden 官网球场指南', url: 'https://www.palmgardengolf.com/golf-courses/eugenia' },
  rsgc: { label: 'RSGC 皇家雪兰莪官网', url: 'https://www.thersgc.com/' },
  kgns: { label: 'KGNS 梳邦国家官方码数本', url: 'https://www.subanggolf.com/putra-course' },
  'seri-selangor': { label: 'Seri Selangor 官网', url: 'https://www.seriselangor.com/' },
  'sungai-long': { label: 'Sungai Long 官网', url: 'https://www.slgcc.com.my/' },
  kinrara: { label: 'Kinrara Golf 球场信息', url: 'https://www.kinraragolf.com/' },
};

export function getRealHoleGeometry(courseId: string, holeNumber: number): RealOsmHoleMap | null {
  return REAL_MAPS[courseId]?.holes?.[String(holeNumber)] ?? null;
}

interface HoleBlueprintSvgProps {
  courseId?: string;
  hole: CourseHolePlan;
  yards?: number;
  compact?: boolean;
  showRoute?: boolean;
}

/**
 * Authentic Vertical Printed Club Scorecard / Yardage Book Hole Map (Tee Bottom -> Green Top).
 * Automatically uses REAL OpenStreetMap GPS geometry (exact fairway, green, bunker, water polygons
 * & compass bearing) when available, and gracefully renders an organic hand-illustrated club
 * scorecard layout for courses without OSM per-hole polygons.
 */
export function HoleBlueprintSvg({
  courseId = 'bukit-jalil',
  hole,
  yards,
  compact = false,
  showRoute = true,
}: HoleBlueprintSvgProps) {
  const officialImg = getOfficialHoleImage(courseId, hole.hole);
  const realHole = getRealHoleGeometry(courseId, hole.hole);
  const displayYards = yards ?? hole.whiteYards;

  // Priority 1: REAL Official Club Original Scorecard Diagram / Drone Aerial (90 official maps across 5 clubs!)
  if (officialImg) {
    const isAerial = officialImg.kind === 'official-aerial';
    return (
      <div
        className={`relative overflow-hidden rounded-xl border border-[#C59B42]/50 shadow-inner ${
          isAerial ? 'bg-[#0E3B2B]' : 'bg-white'
        }`}
      >
        {/* Top Printed Header Stamp */}
        <div className="pointer-events-none absolute top-2 left-2 z-10 rounded-md bg-[#0E3B2B]/90 px-2 py-0.5 text-[10px] font-extrabold text-[#E5C16C] shadow">
          HOLE {hole.hole} · PAR {hole.par}
        </div>

        <img
          src={officialImg.src}
          alt={`${courseId} 第 ${hole.hole} 洞官方球洞图`}
          loading="lazy"
          className={`block w-full ${
            isAerial
              ? compact
                ? 'h-40 object-cover'
                : 'h-[300px] object-cover'
              : compact
                ? 'h-48 object-contain p-2 pt-7 pb-7'
                : 'h-[330px] object-contain p-3 pt-8 pb-8'
          }`}
        />

        {/* Bottom Yardage & Official Source Stamp */}
        <div className="pointer-events-none absolute right-2 bottom-2 left-2 z-10 flex items-center justify-between gap-1">
          <span className="font-mono-num rounded bg-[#0E3B2B]/90 px-2 py-0.5 text-[9.5px] font-bold text-white shadow">
            {displayYards} YDS
          </span>
          <span className="rounded bg-emerald-800/90 px-2 py-0.5 text-[9px] font-bold text-[#A7F3D0] shadow">
            {isAerial ? '官网航拍图' : '官网原版图'}
          </span>
        </div>
      </div>
    );
  }

  // Vertical Scorecard Portrait Aspect Ratio (just like real club yardage books & scorecards!)
  const W = 220;
  const H = compact ? 250 : 320;
  const padX = 24;
  const topY = 38;
  const botY = H - 36;
  const stripePatternId = `fairway-stripes-${courseId}-${hole.hole}-${compact ? 'c' : 'f'}`;

  if (realHole) {
    // Compute clean bounding box from real GPS hole line + nearby greens/bunkers
    const allRefPts: [number, number][] = [
      ...realHole.line,
      ...realHole.greens.flat(),
      ...realHole.bunkers.flat(),
    ];
    let minX = -46;
    let maxX = 46;
    let minY = -18;
    let maxY = realHole.lengthM + 26;

    allRefPts.forEach(([x, y]) => {
      if (Math.abs(x) <= 95 && y >= -35 && y <= realHole.lengthM + 45) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    });

    const spanX = Math.max(96, maxX - minX + 26);
    const spanY = Math.max(120, maxY - minY + 18);
    const scale = Math.min((W - padX * 2) / spanX, (botY - topY) / spanY);
    const midWorldX = (minX + maxX) / 2;
    const midWorldY = (minY + maxY) / 2;

    const toSvg = ([wx, wy]: [number, number]): [number, number] => [
      W / 2 + (wx - midWorldX) * scale,
      (topY + botY) / 2 - (wy - midWorldY) * scale,
    ];

    const polyStr = (pts: [number, number][]) =>
      pts.map((p) => toSvg(p).map((v) => v.toFixed(1)).join(',')).join(' ');

    const teeSvg = toSvg(realHole.line[0]);
    const greenSvg = toSvg(realHole.line[realHole.line.length - 1]);
    const lineSvgPts: [number, number][] = realHole.line.map((p) => toSvg(p));
    const linePtsStr = polyStr(realHole.line);

    // Synthesize a rich organic yardage-book fairway ribbon along the real GPS centerline ONLY if OSM didn't map fairway polygons
    const hasRealFairways = realHole.fairways.length > 0;
    const hasRealGreens = realHole.greens.length > 0;
    const hasRealBunkers = realHole.bunkers.length > 0;

    const roughRibbonPts = !hasRealFairways
      ? buildCenterlineRibbon(lineSvgPts, (f) => {
          const baseW = hole.par === 3 ? 20 : 28 * hole.fairwayWidth;
          const taper = f < 0.14 ? 0.62 + f * 2.5 : f > 0.88 ? 0.85 : 1.0 + Math.sin(f * Math.PI * 2) * 0.12;
          return baseW * taper;
        })
      : '';

    const fairwayRibbonPts = !hasRealFairways
      ? buildCenterlineRibbon(lineSvgPts, (f) => {
          if (hole.par === 3 && f < 0.72) return 7;
          const baseW = hole.par === 3 ? 11 : 17.5 * hole.fairwayWidth;
          const shape = f < 0.16 ? 0.45 + f * 3.1 : f > 0.88 ? 0.65 : 0.92 + Math.sin(f * Math.PI * 3) * 0.16;
          return baseW * shape;
        })
      : '';

    // 100yd / 150yd / 200yd arcs from real green (1 yd = 0.9144 m)
    const yardArcs = hole.par === 3 ? [] : hole.par === 4 ? [100, 150] : [100, 150, 200];

    return (
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="block w-full select-none rounded-xl border border-[#C59B42]/45 bg-[#F6F1E2] shadow-inner"
        aria-label={`第 ${hole.hole} 洞官方记分卡实测平面图`}
      >
        <defs>
          <pattern id={stripePatternId} width="10" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(-24)">
            <rect width="10" height="10" fill="#88CE7B" />
            <rect width="5" height="10" fill="#99DA8C" />
          </pattern>
        </defs>

        {/* Warm Ivory Printed Scorecard Paper Background */}
        <rect x="0" y="0" width={W} height={H} rx="10" fill="#F6F1E2" />
        {/* Subtle inner yardage book frame */}
        <rect x="5" y="5" width={W - 10} height={H - 10} rx="7" fill="#DCEAD4" stroke="#C59B42" strokeWidth="1" />

        {/* Subtle topographic terrain lines */}
        <path
          d={`M 10 ${H * 0.28} Q ${W * 0.5} ${H * 0.22} ${W - 10} ${H * 0.31}`}
          fill="none"
          stroke="#BFD5B6"
          strokeWidth="1"
          strokeDasharray="3 4"
        />
        <path
          d={`M 10 ${H * 0.68} Q ${W * 0.5} ${H * 0.74} ${W - 10} ${H * 0.64}`}
          fill="none"
          stroke="#BFD5B6"
          strokeWidth="1"
          strokeDasharray="3 4"
        />

        {/* Real Water Hazards (OSM Polygons!) */}
        {realHole.waters.map((poly, idx) => (
          <g key={`w-${idx}`}>
            <polygon
              points={polyStr(poly)}
              fill="#5AB4DE"
              stroke="#22719C"
              strokeWidth="1.2"
              opacity="0.92"
            />
          </g>
        ))}

        {/* Real Fairways (OSM Polygons) OR Lush Sculpted Yardage-Book Corridor hugging Real GPS Line */}
        {hasRealFairways ? (
          realHole.fairways.map((poly, idx) => (
            <polygon
              key={`fw-${idx}`}
              points={polyStr(poly)}
              fill={`url(#${stripePatternId})`}
              stroke="#46924D"
              strokeWidth="1.2"
            />
          ))
        ) : (
          <g>
            {/* Dark-green rough tree-lined boundary */}
            <polygon points={roughRibbonPts} fill="#5B9E5C" opacity="0.45" />
            {/* Mowed-stripe organic fairway hugging real GPS dogleg! */}
            <polygon
              points={fairwayRibbonPts}
              fill={`url(#${stripePatternId})`}
              stroke="#46924D"
              strokeWidth="1.2"
            />
            {/* Flanking tropical tree canopy accents */}
            {[0.25, 0.52, 0.76].map((frac, ti) => {
              const pIdx = Math.min(lineSvgPts.length - 1, Math.round(frac * (lineSvgPts.length - 1)));
              const [cx, cy] = lineSvgPts[pIdx];
              const side = ti % 2 === 0 ? -1 : 1;
              const tx = Math.max(18, Math.min(W - 18, cx + side * 36));
              return (
                <g key={`tr-${ti}`} opacity="0.72">
                  <circle cx={tx} cy={cy} r="9.5" fill="#3D7C47" />
                  <circle cx={tx - 3} cy={cy - 3} r="5.5" fill="#63A867" />
                </g>
              );
            })}
          </g>
        )}

        {/* Real Tee Boxes OR Classic 3-Marker Tee Pad */}
        {realHole.tees.length > 0 ? (
          realHole.tees.map((poly, idx) => (
            <polygon
              key={`tee-${idx}`}
              points={polyStr(poly)}
              fill="#5BB365"
              stroke="#1F5C38"
              strokeWidth="1"
            />
          ))
        ) : (
          <g>
            <rect
              x={teeSvg[0] - 12}
              y={teeSvg[1] - 5}
              width="24"
              height="10"
              rx="3"
              fill="#5BB365"
              stroke="#1F5C38"
              strokeWidth="1"
            />
            <circle cx={teeSvg[0] - 6} cy={teeSvg[1]} r="1.8" fill="#2563EB" />
            <circle cx={teeSvg[0]} cy={teeSvg[1]} r="1.8" fill="#FFFFFF" stroke="#0E3B2B" strokeWidth="0.5" />
            <circle cx={teeSvg[0] + 6} cy={teeSvg[1]} r="1.8" fill="#DC2626" />
          </g>
        )}

        {/* Real Sand Bunkers (OSM Polygons) OR Greenside Strategic Bunkers */}
        {hasRealBunkers ? (
          realHole.bunkers.map((poly, idx) => (
            <polygon
              key={`bk-${idx}`}
              points={polyStr(poly)}
              fill="#F5E5B8"
              stroke="#B69652"
              strokeWidth="1.1"
            />
          ))
        ) : (
          <g>
            {(hole.bunker === 'left' || hole.bunker === 'both') && (
              <path
                d={`M ${greenSvg[0] - 24} ${greenSvg[1] - 3} Q ${greenSvg[0] - 30} ${greenSvg[1] + 10} ${greenSvg[0] - 16} ${greenSvg[1] + 13} Q ${greenSvg[0] - 12} ${greenSvg[1] + 4} ${greenSvg[0] - 16} ${greenSvg[1] - 3} Z`}
                fill="#F5E5B8"
                stroke="#B69652"
                strokeWidth="1.1"
              />
            )}
            {(hole.bunker === 'right' || hole.bunker === 'both') && (
              <path
                d={`M ${greenSvg[0] + 16} ${greenSvg[1] - 3} Q ${greenSvg[0] + 30} ${greenSvg[1] + 4} ${greenSvg[0] + 22} ${greenSvg[1] + 14} Q ${greenSvg[0] + 13} ${greenSvg[1] + 9} ${greenSvg[0] + 15} ${greenSvg[1] - 2} Z`}
                fill="#F5E5B8"
                stroke="#B69652"
                strokeWidth="1.1"
              />
            )}
            {hole.bunker === 'front' && (
              <ellipse cx={greenSvg[0]} cy={greenSvg[1] + 18} rx="14" ry="6" fill="#F5E5B8" stroke="#B69652" strokeWidth="1.1" />
            )}
          </g>
        )}

        {/* Real Putting Greens (OSM Polygons) OR Sculpted Peanut Green with Contour */}
        {hasRealGreens ? (
          realHole.greens.map((poly, idx) => (
            <polygon
              key={`gr-${idx}`}
              points={polyStr(poly)}
              fill="#46B85B"
              stroke="#14533C"
              strokeWidth="1.3"
            />
          ))
        ) : (
          <g>
            <path
              d={`M ${greenSvg[0] - 15} ${greenSvg[1] + 3} C ${greenSvg[0] - 19} ${greenSvg[1] - 11}, ${greenSvg[0] + 18} ${greenSvg[1] - 12}, ${greenSvg[0] + 15} ${greenSvg[1] + 3} C ${greenSvg[0] + 12} ${greenSvg[1] + 14}, ${greenSvg[0] - 10} ${greenSvg[1] + 14}, ${greenSvg[0] - 15} ${greenSvg[1] + 3} Z`}
              fill="#46B85B"
              stroke="#14533C"
              strokeWidth="1.3"
            />
            <ellipse
              cx={greenSvg[0]}
              cy={greenSvg[1]}
              rx="8"
              ry="5"
              fill="none"
              stroke="#A7F3D0"
              strokeWidth="0.7"
              strokeDasharray="2 2"
              opacity="0.7"
            />
          </g>
        )}

        {/* 100yd / 150yd / 200yd Distance Arcs from Green Center (Real Yardage Book!) */}
        {!compact &&
          yardArcs.map((yd) => {
            const rPx = yd * 0.9144 * scale;
            if (rPx > botY - topY - 12 || rPx < 18) return null;
            return (
              <g key={`arc-${yd}`}>
                <circle
                  cx={greenSvg[0]}
                  cy={greenSvg[1]}
                  r={rPx}
                  fill="none"
                  stroke="#0E3B2B"
                  strokeWidth="0.7"
                  strokeDasharray="3 3"
                  opacity="0.38"
                />
                <text
                  x={Math.min(W - 22, greenSvg[0] + rPx * 0.52)}
                  y={Math.min(botY - 6, greenSvg[1] + rPx * 0.86)}
                  fontSize="7.5"
                  fontWeight="700"
                  fill="#0E3B2B"
                  opacity="0.75"
                >
                  {yd}y
                </text>
              </g>
            );
          })}

        {/* Real GPS Hole Centerline (Tee -> Dogleg -> Pin) */}
        {showRoute && (
          <polyline
            points={linePtsStr}
            fill="none"
            stroke="#0E3B2B"
            strokeWidth={compact ? '1.2' : '1.5'}
            strokeDasharray="4 3"
            opacity="0.7"
          />
        )}

        {/* Tee Marker Dot */}
        <circle cx={teeSvg[0]} cy={teeSvg[1]} r="4" fill="#FFFFFF" stroke="#0E3B2B" strokeWidth="1.4" />
        <text
          x={teeSvg[0]}
          y={Math.min(H - 12, teeSvg[1] + 13)}
          textAnchor="middle"
          fontSize="7.5"
          fontWeight="800"
          fill="#0E3B2B"
        >
          TEE
        </text>

        {/* Flagstick on Green */}
        <circle cx={greenSvg[0]} cy={greenSvg[1]} r="2.6" fill="#0E3B2B" />
        <line x1={greenSvg[0]} y1={greenSvg[1]} x2={greenSvg[0]} y2={greenSvg[1] - 15} stroke="#0E3B2B" strokeWidth="1.5" />
        <polygon
          points={`${greenSvg[0]},${greenSvg[1] - 15} ${greenSvg[0] + 10},${greenSvg[1] - 11.5} ${greenSvg[0]},${greenSvg[1] - 8}`}
          fill="#D97706"
        />

        {/* Printed Header Stamp: Hole # + Par + Real GPS Tag */}
        <rect x="10" y="10" width="90" height="20" rx="5" fill="#0E3B2B" />
        <text x="55" y="23" textAnchor="middle" fontSize="9.5" fontWeight="800" fill="#E5C16C">
          HOLE {hole.hole} · PAR {hole.par}
        </text>

        {/* Real North Compass Arrow rotated by exact GPS bearing! */}
        <g transform={`translate(${W - 24}, 23)`}>
          <circle cx="0" cy="0" r="11" fill="#F6F1E2" stroke="#0E3B2B" strokeWidth="1" />
          <g transform={`rotate(${-realHole.bearingDeg})`}>
            <polygon points="0,-8 3,2 0,0 -3,2" fill="#B91C1C" />
            <polygon points="0,8 2.5,0 0,1.5 -2.5,0" fill="#0E3B2B" />
          </g>
          <text x="0" y="18" textAnchor="middle" fontSize="6.5" fontWeight="800" fill="#0E3B2B">
            N
          </text>
        </g>

        {/* Bottom Printed Yardage & GPS Badge */}
        <rect x="10" y={H - 24} width="64" height="15" rx="4" fill="#0E3B2B" opacity="0.9" />
        <text x="42" y={H - 14} textAnchor="middle" fontSize="8" fontWeight="700" fill="#FFFFFF">
          {displayYards} YDS
        </text>

        <rect x={W - 68} y={H - 24} width="58" height="15" rx="4" fill="#14533C" opacity="0.85" />
        <text x={W - 39} y={H - 14} textAnchor="middle" fontSize="7.2" fontWeight="700" fill="#A7F3D0">
          GPS实测图
        </text>
      </svg>
    );
  }

  // =========================================================================
  // FALLBACK: Vertical Printed Scorecard Hand-Illustrated Map (for 5 courses without OSM hole lines)
  // =========================================================================
  const midX = W / 2;
  const fTeeY = H - 42;
  const fGreenY = 54;
  const bendX = midX + hole.curve * 58;
  const midY = (fTeeY + fGreenY) / 2;
  const greenX = midX + hole.curve * 22;

  const fwWidth = 22 * hole.fairwayWidth;
  // Organic vertical curved fairway path (Tee bottom -> Green top)
  const fwPath = `
    M ${midX - 11} ${fTeeY}
    Q ${bendX - fwWidth} ${midY} ${greenX - 14} ${fGreenY + 12}
    L ${greenX + 14} ${fGreenY + 12}
    Q ${bendX + fwWidth} ${midY} ${midX + 11} ${fTeeY}
    Z
  `;

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="block w-full select-none rounded-xl border border-[#C59B42]/45 bg-[#F6F1E2] shadow-inner"
      aria-label={`第 ${hole.hole} 洞记分卡平面图`}
    >
      <defs>
        <pattern id={stripePatternId} width="10" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(-24)">
          <rect width="10" height="10" fill="#88CE7B" />
          <rect width="5" height="10" fill="#99DA8C" />
        </pattern>
      </defs>
      <rect x="0" y="0" width={W} height={H} rx="10" fill="#F6F1E2" />
      <rect x="5" y="5" width={W - 10} height={H - 10} rx="7" fill="#DCEAD4" stroke="#C59B42" strokeWidth="1" />

      {/* Organic Tree Clusters lining rough */}
      {[
        [28, 74], [24, 128], [32, 185], [190, 82], [194, 140], [186, 198],
      ].map(([tx, ty], i) => (
        <g key={i} opacity="0.72">
          <circle cx={tx} cy={ty} r="13" fill="#3D7C47" />
          <circle cx={tx - 4} cy={ty - 4} r="7.5" fill="#63A867" />
        </g>
      ))}

      {/* Sculpted Water Hazard */}
      {hole.water === 'left' && (
        <path
          d={`M 20 ${midY - 38} Q 68 ${midY - 22} 54 ${midY + 26} Q 34 ${midY + 54} 16 ${midY + 30} Z`}
          fill="#65B8DF"
          stroke="#2C7DA8"
          strokeWidth="1.2"
        />
      )}
      {hole.water === 'right' && (
        <path
          d={`M ${W - 20} ${midY - 38} Q ${W - 68} ${midY - 22} ${W - 54} ${midY + 26} Q ${W - 34} ${midY + 54} ${W - 16} ${midY + 30} Z`}
          fill="#65B8DF"
          stroke="#2C7DA8"
          strokeWidth="1.2"
        />
      )}
      {hole.water === 'front-green' && (
        <ellipse cx={greenX} cy={fGreenY + 32} rx="42" ry="15" fill="#65B8DF" stroke="#2C7DA8" strokeWidth="1.2" />
      )}
      {hole.water === 'carry' && (
        <path
          d={`M 18 ${midY + 12} Q ${W / 2} ${midY - 8} ${W - 18} ${midY + 10} L ${W - 18} ${midY + 36} Q ${W / 2} ${midY + 18} 18 ${midY + 36} Z`}
          fill="#65B8DF"
          stroke="#2C7DA8"
          strokeWidth="1.2"
        />
      )}

      {/* Vertical Fairway with Mowed Stripes */}
      <path d={fwPath} fill={`url(#${stripePatternId})`} stroke="#46924D" strokeWidth="1.2" />

      {/* Organic Kidney Sand Bunkers */}
      {(hole.bunker === 'left' || hole.bunker === 'both') && (
        <path
          d={`M ${greenX - 30} ${fGreenY - 4} Q ${greenX - 36} ${fGreenY + 12} ${greenX - 20} ${fGreenY + 16} Q ${greenX - 15} ${fGreenY + 6} ${greenX - 20} ${fGreenY - 4} Z`}
          fill="#F4E3B2"
          stroke="#B69652"
          strokeWidth="1.1"
        />
      )}
      {(hole.bunker === 'right' || hole.bunker === 'both') && (
        <path
          d={`M ${greenX + 20} ${fGreenY - 4} Q ${greenX + 36} ${fGreenY + 4} ${greenX + 26} ${fGreenY + 18} Q ${greenX + 16} ${fGreenY + 12} ${greenX + 18} ${fGreenY - 2} Z`}
          fill="#F4E3B2"
          stroke="#B69652"
          strokeWidth="1.1"
        />
      )}
      {hole.bunker === 'front' && (
        <ellipse cx={greenX} cy={fGreenY + 24} rx="18" ry="8" fill="#F4E3B2" stroke="#B69652" strokeWidth="1.1" />
      )}

      {/* Sculpted Peanut Green */}
      <path
        d={`M ${greenX - 17} ${fGreenY + 4} C ${greenX - 22} ${fGreenY - 12}, ${greenX + 20} ${fGreenY - 14}, ${greenX + 17} ${fGreenY + 4} C ${greenX + 14} ${fGreenY + 16}, ${greenX - 12} ${fGreenY + 16}, ${greenX - 17} ${fGreenY + 4} Z`}
        fill="#4EB961"
        stroke="#14533C"
        strokeWidth="1.3"
      />

      {/* Distance Arcs */}
      {!compact && hole.par >= 4 && (
        <>
          <circle cx={greenX} cy={fGreenY} r="58" fill="none" stroke="#0E3B2B" strokeWidth="0.7" strokeDasharray="3 3" opacity="0.35" />
          <text x={greenX + 34} y={fGreenY + 50} fontSize="7.5" fontWeight="700" fill="#0E3B2B" opacity="0.7">100y</text>
          <circle cx={greenX} cy={fGreenY} r="96" fill="none" stroke="#0E3B2B" strokeWidth="0.7" strokeDasharray="3 3" opacity="0.35" />
          <text x={greenX + 46} y={fGreenY + 86} fontSize="7.5" fontWeight="700" fill="#0E3B2B" opacity="0.7">150y</text>
        </>
      )}

      {/* Shot Guide Line */}
      {showRoute && (
        <path
          d={`M ${midX} ${fTeeY} Q ${bendX} ${midY} ${greenX} ${fGreenY}`}
          fill="none"
          stroke="#0E3B2B"
          strokeWidth="1.3"
          strokeDasharray="4 3"
          opacity="0.7"
        />
      )}

      {/* Tee Boxes (Blue/White/Red) */}
      <rect x={midX - 16} y={fTeeY - 5} width="32" height="12" rx="3" fill="#5BB365" stroke="#1F5C38" strokeWidth="1" />
      <circle cx={midX - 8} cy={fTeeY + 1} r="2.2" fill="#2563EB" />
      <circle cx={midX} cy={fTeeY + 1} r="2.2" fill="#FFFFFF" stroke="#0E3B2B" strokeWidth="0.6" />
      <circle cx={midX + 8} cy={fTeeY + 1} r="2.2" fill="#DC2626" />

      {/* Flagstick */}
      <circle cx={greenX} cy={fGreenY} r="2.5" fill="#0E3B2B" />
      <line x1={greenX} y1={fGreenY} x2={greenX} y2={fGreenY - 15} stroke="#0E3B2B" strokeWidth="1.5" />
      <polygon points={`${greenX},${fGreenY - 15} ${greenX + 10},${fGreenY - 11.5} ${greenX},${fGreenY - 8}`} fill="#D97706" />

      {/* Top Header Stamp */}
      <rect x="10" y="10" width="90" height="20" rx="5" fill="#0E3B2B" />
      <text x="55" y="23" textAnchor="middle" fontSize="9.5" fontWeight="800" fill="#E5C16C">
        HOLE {hole.hole} · PAR {hole.par}
      </text>

      {/* Bottom Yardage Stamp */}
      <rect x="10" y={H - 24} width="64" height="15" rx="4" fill="#0E3B2B" opacity="0.9" />
      <text x="42" y={H - 14} textAnchor="middle" fontSize="8" fontWeight="700" fill="#FFFFFF">
        {displayYards} YDS
      </text>
      <rect x={W - 64} y={H - 24} width="54" height="15" rx="4" fill="#7A5913" opacity="0.85" />
      <text x={W - 37} y={H - 14} textAnchor="middle" fontSize="7.2" fontWeight="700" fill="#FEF3C7">
        记分卡图
      </text>
    </svg>
  );
}

/**
 * Interactive Esri High-Res Satellite Aerial Hole Viewer (China-accessible, no Google Maps!)
 * Zooms directly onto the exact GPS tee-to-green polyline of the hole when available.
 */
export function HoleSatelliteAerialMap({
  courseId,
  holeNumber,
}: {
  courseId: string;
  holeNumber: number;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);

  const realHole = getRealHoleGeometry(courseId, holeNumber);
  const courseMeta = coursesJson.courses.find((c) => c.id === courseId) ?? coursesJson.courses[0];

  useEffect(() => {
    if (!containerRef.current) return;
    if (mapRef.current) {
      mapRef.current.remove();
      mapRef.current = null;
    }

    const center: [number, number] = realHole
      ? [
          (realHole.teeLatLng[0] + realHole.greenLatLng[0]) / 2,
          (realHole.teeLatLng[1] + realHole.greenLatLng[1]) / 2,
        ]
      : [courseMeta.lat, courseMeta.lng];

    const map = L.map(containerRef.current, {
      center,
      zoom: realHole ? 17 : 15,
      scrollWheelZoom: false,
      attributionControl: false,
    });

    L.tileLayer(
      'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
      { maxZoom: 19 },
    ).addTo(map);

    if (realHole) {
      const tee = realHole.teeLatLng;
      const green = realHole.greenLatLng;

      // Draw Tee -> Green flight corridor line
      L.polyline([tee, green], {
        color: '#FDE68A',
        weight: 3,
        dashArray: '6 6',
      }).addTo(map);

      // Tee Marker
      L.circleMarker(tee, {
        radius: 6,
        fillColor: '#FFFFFF',
        color: '#0E3B2B',
        weight: 2,
        fillOpacity: 1,
      })
        .bindTooltip(`第 ${holeNumber} 洞发球台 (TEE)`, { permanent: true, direction: 'bottom', offset: [0, 6] })
        .addTo(map);

      // Green Pin Marker
      L.circleMarker(green, {
        radius: 6,
        fillColor: '#F59E0B',
        color: '#FFFFFF',
        weight: 2,
        fillOpacity: 1,
      })
        .bindTooltip(`🚩 果岭 (GREEN)`, { permanent: true, direction: 'top', offset: [0, -6] })
        .addTo(map);

      map.fitBounds(L.latLngBounds([tee, green]).pad(0.42), { maxZoom: 18 });
    } else {
      L.circleMarker([courseMeta.lat, courseMeta.lng], {
        radius: 7,
        fillColor: '#F59E0B',
        color: '#FFFFFF',
        weight: 2,
        fillOpacity: 1,
      })
        .bindTooltip(`${courseMeta.nameZh} 航拍总览`, { permanent: true, direction: 'top' })
        .addTo(map);
    }

    mapRef.current = map;
    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, [courseId, holeNumber, realHole, courseMeta.lat, courseMeta.lng, courseMeta.nameZh]);

  return (
    <div className="relative overflow-hidden rounded-xl border border-[#C59B42]/45 shadow-inner">
      <div ref={containerRef} className="h-[320px] w-full" />
      <div className="absolute bottom-2 left-2 z-[400] rounded-lg bg-[#0E3B2B]/85 px-2.5 py-1 text-[10px] font-bold text-[#E5C16C]">
        {realHole
          ? `🛰️ 真实 GPS 卫星航拍 · 第 ${holeNumber} 洞实景`
          : `🛰️ 球场高清卫星航拍（支持缩放拖动查看各球道）`}
      </div>
    </div>
  );
}

interface Course18HolePlansPanelProps {
  courseId: string;
  courseNameZh: string;
  courseNameEn: string;
}

/**
 * Official Club Scorecard-Style 18-Hole Explorer for all 13 KL Golf Courses!
 * Features:
 * - Portrait Printed Scorecard Maps (powered by REAL OpenStreetMap GPS polygons on 8 KL courses!)
 * - 1-click toggle between Printed Scorecard Map & Real Esri High-Res Satellite Aerial Hole View
 * - Full 18-Hole Scorecard Grid + Direct Official Club Course Guide link
 */
export function Course18HolePlansPanel({
  courseId,
  courseNameZh,
  courseNameEn,
}: Course18HolePlansPanelProps) {
  const plans = getCourseHolePlans(courseId);
  const [selectedHoleNum, setSelectedHoleNum] = useState<number>(1);
  const [viewMode, setViewMode] = useState<'DETAIL' | 'GRID'>('DETAIL');
  const [mapVisualMode, setMapVisualMode] = useState<'SCORECARD' | 'SATELLITE'>('SCORECARD');
  const [nineFilter, setNineFilter] = useState<'ALL' | 'OUT' | 'IN'>('ALL');

  useEffect(() => {
    setSelectedHoleNum(1);
    setMapVisualMode('SCORECARD');
  }, [courseId]);

  const activeHole = plans.find((h) => h.hole === selectedHoleNum) ?? plans[0];
  const visiblePlans = plans.filter((h) =>
    nineFilter === 'OUT' ? h.hole <= 9 : nineFilter === 'IN' ? h.hole >= 10 : true,
  );
  const totalPar = plans.reduce((acc, h) => acc + h.par, 0);
  const totalWhite = plans.reduce((acc, h) => acc + h.whiteYards, 0);
  const hasRealGpsCount = REAL_MAPS[courseId]?.holeCount ?? 0;
  const officialBundle = OFFICIAL_HOLE_MAPS[courseId];
  const officialLink = OFFICIAL_COURSE_GUIDE_URLS[courseId];

  return (
    <div className="rounded-2xl border border-[#C59B42]/40 bg-white p-5 shadow-sm">
      {/* Header */}
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#0E3B2B] px-3 py-1 text-[11px] font-bold text-[#E5C16C]">
              <Compass className="h-3.5 w-3.5" />
              <span>官方记分卡码数本 · 18 洞平面图</span>
            </span>
            {officialBundle && (
              <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-900">
                ★ 已收录 {officialBundle.count} 洞{officialBundle.label}
              </span>
            )}
            {hasRealGpsCount > 0 && (
              <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
                ✓ 已接入 {hasRealGpsCount} 洞真实 GPS 球道测绘
              </span>
            )}
          </div>
          <h3 className="mt-1.5 text-lg font-bold text-[#0E3B2B]">
            {courseNameZh} · 记分卡逐洞图册
          </h3>
          <p className="text-xs text-[#64786D]">
            {courseNameEn} · Par {totalPar} · 白梯总长{' '}
            <span className="font-mono-num font-bold text-[#0E3B2B]">{totalWhite} yd</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {officialLink && (
            <a
              href={officialLink.url}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 rounded-xl border border-[#C59B42]/50 bg-[#FAF7EE] px-3 py-1.5 text-xs font-bold text-[#7A5913] transition hover:bg-[#F3E9CE]"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              {officialLink.label}
            </a>
          )}
          <div className="inline-flex rounded-xl bg-[#F3F1E8] p-1 text-xs">
            <button
              type="button"
              onClick={() => setViewMode('DETAIL')}
              className={`cursor-pointer inline-flex items-center gap-1 rounded-lg px-3 py-1.5 font-bold transition ${
                viewMode === 'DETAIL' ? 'bg-[#0E3B2B] text-[#E5C16C]' : 'text-[#44594E]'
              }`}
            >
              <Maximize2 className="h-3.5 w-3.5" />
              单洞记分卡
            </button>
            <button
              type="button"
              onClick={() => setViewMode('GRID')}
              className={`cursor-pointer inline-flex items-center gap-1 rounded-lg px-3 py-1.5 font-bold transition ${
                viewMode === 'GRID' ? 'bg-[#0E3B2B] text-[#E5C16C]' : 'text-[#44594E]'
              }`}
            >
              <Grid className="h-3.5 w-3.5" />
              18 洞全景册
            </button>
          </div>
        </div>
      </div>

      {viewMode === 'DETAIL' ? (
        <div className="mt-4 space-y-4">
          {/* 1-18 Quick Hole Selector Pills */}
          <div className="grid grid-cols-6 gap-1.5 sm:grid-cols-9 lg:grid-cols-18">
            {plans.map((h) => {
              const active = h.hole === activeHole.hole;
              return (
                <button
                  key={h.hole}
                  type="button"
                  onClick={() => setSelectedHoleNum(h.hole)}
                  className={`cursor-pointer rounded-lg border py-1.5 text-center transition ${
                    active
                      ? 'border-[#C59B42] bg-[#0E3B2B] text-[#E5C16C] shadow-xs'
                      : 'border-[#14533C]/12 bg-[#FAF9F4] text-[#2D4438] hover:border-[#C59B42]'
                  }`}
                >
                  <div className="font-mono-num text-xs font-extrabold">{h.hole}</div>
                  <div
                    className={`text-[9px] font-semibold ${
                      active ? 'text-[#CFE2D7]' : 'text-[#6A7D72]'
                    }`}
                  >
                    P{h.par}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Scorecard Map + Real Satellite Toggle + Official Club Card Breakdown */}
          <div className="grid gap-5 lg:grid-cols-12">
            <div className="space-y-2.5 lg:col-span-5">
              {/* Toggle between Printed Scorecard Drawing & Real Satellite Aerial */}
              <div className="flex items-center justify-between gap-2">
                <div className="inline-flex rounded-lg bg-[#F3F1E8] p-1 text-xs">
                  <button
                    type="button"
                    onClick={() => setMapVisualMode('SCORECARD')}
                    className={`cursor-pointer inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-bold transition ${
                      mapVisualMode === 'SCORECARD'
                        ? 'bg-[#0E3B2B] text-[#E5C16C]'
                        : 'text-[#44594E]'
                    }`}
                  >
                    <BookOpen className="h-3.5 w-3.5" />
                    {officialBundle ? '官网原版球洞图' : '记分卡平面图'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setMapVisualMode('SATELLITE')}
                    className={`cursor-pointer inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-bold transition ${
                      mapVisualMode === 'SATELLITE'
                        ? 'bg-[#0E3B2B] text-[#E5C16C]'
                        : 'text-[#44594E]'
                    }`}
                  >
                    <Satellite className="h-3.5 w-3.5" />
                    真实卫星航拍
                  </button>
                </div>
                {!officialBundle && (
                  <span className="text-[11px] font-semibold text-[#64786D]">
                    发球台在下 → 果岭在上
                  </span>
                )}
              </div>

              {mapVisualMode === 'SCORECARD' ? (
                <div
                  className={`mx-auto ${
                    officialBundle?.kind === 'official-aerial' || courseId === 'kota-permai'
                      ? 'max-w-[460px]'
                      : 'max-w-[300px]'
                  }`}
                >
                  <HoleBlueprintSvg courseId={courseId} hole={activeHole} />
                </div>
              ) : (
                <HoleSatelliteAerialMap courseId={courseId} holeNumber={activeHole.hole} />
              )}
            </div>

            <div className="flex flex-col justify-between rounded-xl border border-[#C59B42]/35 bg-[#FAF8F2] p-4 lg:col-span-7">
              <div className="space-y-3.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <span className="font-mono-num flex h-10 w-10 items-center justify-center rounded-xl bg-[#0E3B2B] text-lg font-extrabold text-[#E5C16C]">
                      {activeHole.hole}
                    </span>
                    <div>
                      <div className="text-base font-bold text-[#0E3B2B]">
                        第 {activeHole.hole} 洞 · Par {activeHole.par}
                      </div>
                      <div className="text-xs text-[#64786D]">
                        难度指数 SI {activeHole.si}{' '}
                        {activeHole.si <= 4
                          ? '（高难防爆洞 · 守 +1 即赢）'
                          : activeHole.si >= 14
                            ? '（黄金抢分洞 · 积极保帕抓鸟）'
                            : '（稳健标准保帕洞）'}
                      </div>
                    </div>
                  </div>
                  <Flag className="h-5 w-5 text-[#C59B42]" />
                </div>

                {/* Printed Official Club Scorecard Row */}
                <div className="overflow-hidden rounded-xl border border-[#0E3B2B]/20 bg-white">
                  <div className="grid grid-cols-5 bg-[#0E3B2B] py-1.5 text-center text-[10px] font-bold text-[#E5C16C]">
                    <span>HOLE</span>
                    <span>PAR / SI</span>
                    <span>蓝梯 BLUE</span>
                    <span>白梯 WHITE</span>
                    <span>红梯 RED</span>
                  </div>
                  <div className="font-mono-num grid grid-cols-5 py-2.5 text-center text-xs font-extrabold">
                    <span className="text-[#0E3B2B]">#{activeHole.hole}</span>
                    <span className="text-[#0E3B2B]">
                      {activeHole.par} / SI {activeHole.si}
                    </span>
                    <span className="text-blue-700">{activeHole.blueYards} yd</span>
                    <span className="text-[#0E3B2B]">{activeHole.whiteYards} yd</span>
                    <span className="text-rose-700">{activeHole.redYards} yd</span>
                  </div>
                </div>

                <div className="rounded-xl border border-[#14533C]/10 bg-white p-3.5 text-xs">
                  <div className="flex items-center gap-1.5 font-bold text-[#7A5311]">
                    <Waves className="h-3.5 w-3.5 text-sky-700" />
                    球道地形与障碍分布
                  </div>
                  <p className="mt-1 text-[#354B40]">{activeHole.hazardNote}</p>
                </div>

                <div className="rounded-xl border border-[#14533C]/10 bg-white p-3.5 text-xs">
                  <div className="flex items-center gap-1.5 font-bold text-[#0E3B2B]">
                    <Target className="h-3.5 w-3.5 text-[#C59B42]" />
                    球童码数本攻略建议
                  </div>
                  <p className="mt-1 leading-relaxed text-[#354B40]">{activeHole.tip}</p>
                </div>
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-[#14533C]/10 pt-3">
                <button
                  type="button"
                  onClick={() => setSelectedHoleNum((n) => (n <= 1 ? 18 : n - 1))}
                  className="cursor-pointer rounded-lg border border-[#14533C]/20 bg-white px-3.5 py-1.5 text-xs font-bold text-[#0E3B2B] hover:bg-[#E8F0EC]"
                >
                  ← 上一洞
                </button>
                <span className="font-mono-num text-xs font-semibold text-[#64786D]">
                  {activeHole.hole} / 18
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedHoleNum((n) => (n >= 18 ? 1 : n + 1))}
                  className="cursor-pointer rounded-lg bg-[#0E3B2B] px-3.5 py-1.5 text-xs font-bold text-[#E5C16C] hover:bg-[#14533C]"
                >
                  下一洞 →
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="mt-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex rounded-lg bg-[#F3F1E8] p-1 text-xs">
              {(
                [
                  ['ALL', '全部 18 洞'],
                  ['OUT', '前九 OUT (1-9)'],
                  ['IN', '后九 IN (10-18)'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setNineFilter(id)}
                  className={`cursor-pointer rounded-md px-2.5 py-1 font-semibold transition ${
                    nineFilter === id ? 'bg-[#0E3B2B] text-white' : 'text-[#44594E]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <span className="text-[11px] text-[#64786D]">点击任意记分卡球洞图可查看大图或切卫星实景</span>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {visiblePlans.map((h) => (
              <button
                key={h.hole}
                type="button"
                onClick={() => {
                  setSelectedHoleNum(h.hole);
                  setViewMode('DETAIL');
                }}
                className="cursor-pointer group rounded-xl border border-[#C59B42]/30 bg-[#FCFBF8] p-2 text-left transition hover:border-[#0E3B2B] hover:shadow-md"
              >
                <HoleBlueprintSvg courseId={courseId} hole={h} compact />
                <div className="mt-1.5 flex items-center justify-between text-[11px]">
                  <span className="font-bold text-[#0E3B2B]">第 {h.hole} 洞</span>
                  <span className="font-mono-num text-[#64786D]">
                    P{h.par} · {h.whiteYards}y
                  </span>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
