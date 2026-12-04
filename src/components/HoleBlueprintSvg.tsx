import { useEffect, useState } from 'react';
import { Compass, Flag, Grid, Maximize2, Target, Waves } from 'lucide-react';
import { getCourseHolePlans, type CourseHolePlan } from '../data/allCourseHoles';

interface HoleBlueprintSvgProps {
  hole: CourseHolePlan;
  yards?: number;
  compact?: boolean;
  showRoute?: boolean;
}

function centerXAt(t: number, curve: number): number {
  return Math.sin(t * Math.PI) * curve * 46;
}

/**
 * Caddie Yardage-Book 2D Architectural Blueprint SVG for a single golf hole.
 * Supports both compact card thumbnails and detailed interactive hole inspection.
 */
export function HoleBlueprintSvg({
  hole,
  yards,
  compact = false,
  showRoute = true,
}: HoleBlueprintSvgProps) {
  const W = 340;
  const H = 136;
  const startX = 34;
  const endX = 296;
  const midY = 68;
  const displayYards = yards ?? hole.whiteYards;

  // Build smooth curved fairway polygon from tee (t=0) to green (t=1)
  const samples = 14;
  const halfW = (compact ? 17 : 19) * hole.fairwayWidth;
  const topPts: string[] = [];
  const botPts: string[] = [];

  for (let i = 0; i <= samples; i++) {
    const t = i / samples;
    const x = startX + t * (endX - startX);
    const cy = midY + centerXAt(t, hole.curve);
    const taper = t < 0.14 ? 0.65 + t * 2.5 : t > 0.85 ? 0.85 : 1.0;
    const hw = halfW * taper;
    topPts.push(`${x.toFixed(1)},${(cy - hw).toFixed(1)}`);
    botPts.unshift(`${x.toFixed(1)},${(cy + hw).toFixed(1)}`);
  }
  const fairwayPolygon = [...topPts, ...botPts].join(' ');

  const greenY = midY + centerXAt(1, hole.curve);
  const teeY = midY;

  // Recommended shot route waypoints (1 hop Par 3, 2 hops Par 4, 3 hops Par 5)
  const landingPoints: { x: number; y: number; label: string }[] = [];
  if (hole.par === 4) {
    const t1 = 0.58;
    landingPoints.push({
      x: startX + t1 * (endX - startX),
      y: midY + centerXAt(t1, hole.curve),
      label: `${Math.round(displayYards * 0.58)}yd`,
    });
  } else if (hole.par === 5) {
    const t1 = 0.42;
    const t2 = 0.76;
    landingPoints.push({
      x: startX + t1 * (endX - startX),
      y: midY + centerXAt(t1, hole.curve),
      label: `${Math.round(displayYards * 0.42)}yd`,
    });
    landingPoints.push({
      x: startX + t2 * (endX - startX),
      y: midY + centerXAt(t2, hole.curve),
      label: `${Math.round(displayYards * 0.76)}yd`,
    });
  }

  const routePath = [
    `${startX},${teeY}`,
    ...landingPoints.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`),
    `${endX},${greenY}`,
  ].join(' ');

  // Decorative treeline clusters placed deterministically around hole borders
  const trees = [
    { x: 74, y: 16, r: 9 },
    { x: 132, y: 14, r: 10 },
    { x: 205, y: 15, r: 8.5 },
    { x: 268, y: 18, r: 9 },
    { x: 88, y: 120, r: 9.5 },
    { x: 158, y: 122, r: 10 },
    { x: 230, y: 120, r: 8.5 },
    { x: 318, y: 36, r: 9 },
    { x: 320, y: 104, r: 9.5 },
  ];

  // Distance stakes along fairway for Par 4 / Par 5
  const stake150X = endX - Math.min(180, (150 / Math.max(250, displayYards)) * (endX - startX));
  const stake100X = endX - Math.min(140, (100 / Math.max(250, displayYards)) * (endX - startX));

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="block w-full select-none rounded-xl border border-[#14533C]/15 bg-[#1D573A]"
      aria-label={`第 ${hole.hole} 洞平面图`}
    >
      {/* Rough Background + Subtle Mow Stripes */}
      <rect x="0" y="0" width={W} height={H} fill="#215E40" />
      {[0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
        <rect
          key={i}
          x={i * 40}
          y="0"
          width="20"
          height={H}
          fill="#1D5439"
          opacity="0.55"
        />
      ))}

      {/* Perimeter Tree Canopies */}
      {trees.map((tr, i) => (
        <g key={i} opacity="0.72">
          <circle cx={tr.x + 2} cy={tr.y + 2} r={tr.r} fill="#103724" />
          <circle cx={tr.x} cy={tr.y} r={tr.r} fill="#164A31" />
          <circle cx={tr.x - 2} cy={tr.y - 2} r={tr.r * 0.55} fill="#266E49" />
        </g>
      ))}

      {/* Water Hazards */}
      {hole.water === 'left' && (
        <g>
          <ellipse cx="170" cy="24" rx="74" ry="15" fill="#2A86BA" stroke="#7CC8ED" strokeWidth="1.5" />
          <path d="M135 23 Q150 20 165 23 M178 26 Q194 23 210 26" stroke="#BCE7FA" strokeWidth="1" fill="none" opacity="0.75" />
        </g>
      )}
      {hole.water === 'right' && (
        <g>
          <ellipse cx="176" cy="112" rx="76" ry="15" fill="#2A86BA" stroke="#7CC8ED" strokeWidth="1.5" />
          <path d="M140 111 Q156 108 172 111 M184 114 Q200 111 215 114" stroke="#BCE7FA" strokeWidth="1" fill="none" opacity="0.75" />
        </g>
      )}
      {hole.water === 'front-green' && (
        <g>
          <ellipse cx="255" cy={greenY} rx="18" ry="38" fill="#2A86BA" stroke="#7CC8ED" strokeWidth="1.5" />
          <path d={`M248 ${greenY - 12} Q255 ${greenY - 15} 262 ${greenY - 12} M248 ${greenY + 12} Q255 ${greenY + 9} 262 ${greenY + 12}`} stroke="#BCE7FA" strokeWidth="1" fill="none" opacity="0.75" />
        </g>
      )}
      {hole.water === 'carry' && (
        <g>
          <rect x="132" y="10" width="48" height="116" rx="18" fill="#2A86BA" stroke="#7CC8ED" strokeWidth="1.5" />
          <path d="M144 46 Q156 43 168 46 M144 74 Q156 71 168 74 M144 98 Q156 95 168 98" stroke="#BCE7FA" strokeWidth="1" fill="none" opacity="0.75" />
        </g>
      )}

      {/* Fairway Corridor */}
      <polygon points={fairwayPolygon} fill="#44A560" stroke="#62C17C" strokeWidth="1.5" />

      {/* Mid-Fairway Bunker on longer holes */}
      {hole.par >= 4 && (
        <ellipse
          cx={startX + 0.56 * (endX - startX)}
          cy={midY + centerXAt(0.56, hole.curve) + (hole.curve >= 0 ? -halfW - 4 : halfW + 4)}
          rx="13"
          ry="6"
          fill="#EFE2B8"
          stroke="#C9B374"
          strokeWidth="1.2"
        />
      )}

      {/* Greenside Bunkers */}
      {(hole.bunker === 'left' || hole.bunker === 'both') && (
        <ellipse cx={endX - 18} cy={greenY - 24} rx="14" ry="7" fill="#EFE2B8" stroke="#C9B374" strokeWidth="1.2" />
      )}
      {(hole.bunker === 'right' || hole.bunker === 'both') && (
        <ellipse cx={endX - 14} cy={greenY + 24} rx="15" ry="7.5" fill="#EFE2B8" stroke="#C9B374" strokeWidth="1.2" />
      )}
      {hole.bunker === 'front' && (
        <ellipse cx={endX - 30} cy={greenY} rx="9" ry="16" fill="#EFE2B8" stroke="#C9B374" strokeWidth="1.2" />
      )}

      {/* Tee Boxes (Blue, White, Red) */}
      <rect x="14" y={teeY - 12} width="26" height="24" rx="4" fill="#59BD74" stroke="#E5C16C" strokeWidth="1" />
      <circle cx="19" cy={teeY} r="2.6" fill="#3B82F6" stroke="#FFFFFF" strokeWidth="0.7" />
      <circle cx="27" cy={teeY} r="2.6" fill="#FFFFFF" stroke="#0E3B2B" strokeWidth="0.7" />
      <circle cx="35" cy={teeY} r="2.6" fill="#EF4444" stroke="#FFFFFF" strokeWidth="0.7" />

      {/* Yardage Markers (Detailed Mode on Par 4/5) */}
      {!compact && hole.par >= 4 && (
        <>
          <g>
            <circle cx={stake150X} cy={midY + centerXAt((stake150X - startX) / (endX - startX), hole.curve)} r="2.5" fill="#FFFFFF" />
            <text
              x={stake150X}
              y={midY + centerXAt((stake150X - startX) / (endX - startX), hole.curve) + 12}
              textAnchor="middle"
              fontSize="7.5"
              fontWeight="700"
              fill="#E7F6EC"
            >
              150y
            </text>
          </g>
          <g>
            <circle cx={stake100X} cy={midY + centerXAt((stake100X - startX) / (endX - startX), hole.curve)} r="2.5" fill="#EF4444" />
            <text
              x={stake100X}
              y={midY + centerXAt((stake100X - startX) / (endX - startX), hole.curve) + 12}
              textAnchor="middle"
              fontSize="7.5"
              fontWeight="700"
              fill="#FEE2E2"
            >
              100y
            </text>
          </g>
        </>
      )}

      {/* Putting Green + Collar */}
      <ellipse cx={endX} cy={greenY} rx="22" ry="18" fill="#58BD73" opacity="0.65" />
      <ellipse cx={endX} cy={greenY} rx="18" ry="14" fill="#73DA8B" stroke="#B7F4C4" strokeWidth="1.4" />

      {/* Recommended Shot Strategy Route */}
      {showRoute && (
        <g>
          <polyline
            fill="none"
            stroke="#FDE68A"
            strokeWidth={compact ? '1.4' : '1.8'}
            strokeDasharray="4 3"
            opacity="0.92"
            points={routePath}
          />
          {landingPoints.map((lp, idx) => (
            <g key={idx}>
              <circle cx={lp.x} cy={lp.y} r={compact ? 4 : 5.5} fill="rgba(253,230,138,0.28)" stroke="#FDE68A" strokeWidth="1.2" />
              {!compact && (
                <text x={lp.x} y={lp.y - 8} textAnchor="middle" fontSize="8" fontWeight="800" fill="#FEF08A">
                  {lp.label}
                </text>
              )}
            </g>
          ))}
        </g>
      )}

      {/* Cup & Flagstick */}
      <circle cx={endX + 3} cy={greenY} r="2.4" fill="#0F1C15" />
      <line x1={endX + 3} y1={greenY} x2={endX + 3} y2={greenY - 17} stroke="#FFFFFF" strokeWidth="1.5" />
      <polygon
        points={`${endX + 3},${greenY - 17} ${endX + 14},${greenY - 13} ${endX + 3},${greenY - 9}`}
        fill="#E5C16C"
      />

      {/* Corner Hole & Par Tag */}
      <rect x="6" y="6" width={compact ? 64 : 76} height="17" rx="6" fill="rgba(10,36,25,0.84)" />
      <text x={compact ? 38 : 44} y="17.5" textAnchor="middle" fontSize="9" fontWeight="800" fill="#E5C16C">
        #{hole.hole} · Par {hole.par}
      </text>

      {/* Yardage Tag Bottom-Left */}
      <rect x="6" y={H - 22} width="54" height="16" rx="5" fill="rgba(10,36,25,0.78)" />
      <text x="33" y={H - 11} textAnchor="middle" fontSize="8.5" fontWeight="700" fill="#FFFFFF">
        {displayYards} yd
      </text>
    </svg>
  );
}

interface Course18HolePlansPanelProps {
  courseId: string;
  courseNameZh: string;
  courseNameEn: string;
}

/**
 * Full interactive 18-Hole Floor Plan Explorer for any KL golf course!
 * Supports Single-Hole Detailed Blueprint view + All-18-Holes Overview Grid.
 */
export function Course18HolePlansPanel({
  courseId,
  courseNameZh,
  courseNameEn,
}: Course18HolePlansPanelProps) {
  const plans = getCourseHolePlans(courseId);
  const [selectedHoleNum, setSelectedHoleNum] = useState<number>(1);
  const [viewMode, setViewMode] = useState<'DETAIL' | 'GRID'>('DETAIL');
  const [nineFilter, setNineFilter] = useState<'ALL' | 'OUT' | 'IN'>('ALL');

  // Reset to Hole 1 when switching courses
  useEffect(() => {
    setSelectedHoleNum(1);
  }, [courseId]);

  const activeHole = plans.find((h) => h.hole === selectedHoleNum) ?? plans[0];
  const visiblePlans = plans.filter((h) =>
    nineFilter === 'OUT' ? h.hole <= 9 : nineFilter === 'IN' ? h.hole >= 10 : true,
  );
  const totalPar = plans.reduce((acc, h) => acc + h.par, 0);
  const totalWhite = plans.reduce((acc, h) => acc + h.whiteYards, 0);

  return (
    <div className="rounded-2xl border border-[#14533C]/20 bg-white p-5 shadow-sm">
      {/* Header */}
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full bg-[#E8F0EC] px-3 py-1 text-[11px] font-bold text-[#0E3B2B]">
            <Compass className="h-3.5 w-3.5 text-[#C59B42]" />
            <span>球场 18 洞逐洞平面图 · 码数本攻略</span>
          </div>
          <h3 className="mt-1.5 text-lg font-bold text-[#0E3B2B]">
            {courseNameZh} · 全场 18 洞平面图
          </h3>
          <p className="text-xs text-[#64786D]">
            {courseNameEn} · Par {totalPar} · 白梯总长{' '}
            <span className="font-mono-num font-bold text-[#0E3B2B]">{totalWhite} yd</span>
            {activeHole.isOfficialCard
              ? '（真实记分卡码数）'
              : '（典型标准杆与球道地形参考图）'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl bg-[#F3F1E8] p-1 text-xs">
            <button
              type="button"
              onClick={() => setViewMode('DETAIL')}
              className={`cursor-pointer inline-flex items-center gap-1 rounded-lg px-3 py-1.5 font-bold transition ${
                viewMode === 'DETAIL' ? 'bg-[#0E3B2B] text-[#E5C16C]' : 'text-[#44594E]'
              }`}
            >
              <Maximize2 className="h-3.5 w-3.5" />
              单洞大图攻略
            </button>
            <button
              type="button"
              onClick={() => setViewMode('GRID')}
              className={`cursor-pointer inline-flex items-center gap-1 rounded-lg px-3 py-1.5 font-bold transition ${
                viewMode === 'GRID' ? 'bg-[#0E3B2B] text-[#E5C16C]' : 'text-[#44594E]'
              }`}
            >
              <Grid className="h-3.5 w-3.5" />
              18 洞全景平面图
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

          {/* Large Blueprint + Hole Tactical Breakdown */}
          <div className="grid gap-4 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <HoleBlueprintSvg hole={activeHole} />
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#5B6E64]">
                <span>🔵 蓝梯 / ⚪ 白梯 / 🔴 红梯 · 🟡 虚线为推荐安全落点路线</span>
                <span>150y 白桩 · 100y 红桩</span>
              </div>
            </div>

            <div className="flex flex-col justify-between rounded-xl border border-[#14533C]/12 bg-[#FAF8F2] p-4 lg:col-span-5">
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="font-mono-num flex h-9 w-9 items-center justify-center rounded-xl bg-[#0E3B2B] text-base font-extrabold text-[#E5C16C]">
                      {activeHole.hole}
                    </span>
                    <div>
                      <div className="text-base font-bold text-[#0E3B2B]">
                        第 {activeHole.hole} 洞 · Par {activeHole.par}
                      </div>
                      <div className="text-[11px] text-[#64786D]">
                        难度指数 SI {activeHole.si}{' '}
                        {activeHole.si <= 4
                          ? '（高难防爆洞）'
                          : activeHole.si >= 14
                            ? '（黄金抢分洞）'
                            : '（稳健保帕洞）'}
                      </div>
                    </div>
                  </div>
                  <Flag className="h-4 w-4 text-[#C59B42]" />
                </div>

                {/* Blue / White / Red Tee Yardage Strip */}
                <div className="grid grid-cols-3 gap-2 text-center text-xs">
                  <div className="rounded-lg border border-blue-200 bg-blue-50/70 py-1.5">
                    <div className="text-[10px] font-semibold text-blue-700">蓝梯 Blue</div>
                    <div className="font-mono-num font-extrabold text-blue-950">
                      {activeHole.blueYards} yd
                    </div>
                  </div>
                  <div className="rounded-lg border border-[#14533C]/20 bg-white py-1.5">
                    <div className="text-[10px] font-semibold text-[#54685D]">白梯 White</div>
                    <div className="font-mono-num font-extrabold text-[#0E3B2B]">
                      {activeHole.whiteYards} yd
                    </div>
                  </div>
                  <div className="rounded-lg border border-rose-200 bg-rose-50/70 py-1.5">
                    <div className="text-[10px] font-semibold text-rose-700">红梯 Red</div>
                    <div className="font-mono-num font-extrabold text-rose-950">
                      {activeHole.redYards} yd
                    </div>
                  </div>
                </div>

                <div className="rounded-lg bg-white p-3 text-xs border border-[#14533C]/10">
                  <div className="flex items-center gap-1.5 font-bold text-[#7A5311]">
                    <Waves className="h-3.5 w-3.5 text-sky-700" />
                    主要障碍分布
                  </div>
                  <p className="mt-1 text-[#354B40]">{activeHole.hazardNote}</p>
                </div>

                <div className="rounded-lg bg-white p-3 text-xs border border-[#14533C]/10">
                  <div className="flex items-center gap-1.5 font-bold text-[#0E3B2B]">
                    <Target className="h-3.5 w-3.5 text-[#C59B42]" />
                    球童推荐攻略
                  </div>
                  <p className="mt-1 leading-relaxed text-[#354B40]">{activeHole.tip}</p>
                </div>
              </div>

              <div className="mt-3 flex items-center justify-between pt-2">
                <button
                  type="button"
                  onClick={() => setSelectedHoleNum((n) => (n <= 1 ? 18 : n - 1))}
                  className="cursor-pointer rounded-lg border border-[#14533C]/20 bg-white px-3 py-1.5 text-xs font-bold text-[#0E3B2B] hover:bg-[#E8F0EC]"
                >
                  ← 上一洞
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedHoleNum((n) => (n >= 18 ? 1 : n + 1))}
                  className="cursor-pointer rounded-lg bg-[#0E3B2B] px-3 py-1.5 text-xs font-bold text-[#E5C16C] hover:bg-[#14533C]"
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
            <span className="text-[11px] text-[#64786D]">点击任意球洞平面图可查看大图攻略</span>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {visiblePlans.map((h) => (
              <button
                key={h.hole}
                type="button"
                onClick={() => {
                  setSelectedHoleNum(h.hole);
                  setViewMode('DETAIL');
                }}
                className="cursor-pointer group rounded-xl border border-[#14533C]/12 bg-[#FCFBF8] p-2.5 text-left transition hover:border-[#C59B42] hover:shadow-sm"
              >
                <HoleBlueprintSvg hole={h} compact />
                <div className="mt-2 flex items-center justify-between text-xs">
                  <span className="font-bold text-[#0E3B2B]">
                    第 {h.hole} 洞 · Par {h.par}
                  </span>
                  <span className="font-mono-num text-[11px] text-[#64786D]">
                    {h.whiteYards} yd · SI {h.si}
                  </span>
                </div>
                <p className="mt-0.5 line-clamp-1 text-[11px] text-[#5B6E64]">{h.hazardNote}</p>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
