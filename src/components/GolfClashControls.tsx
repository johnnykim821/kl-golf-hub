import { useEffect, useRef, useState } from 'react';
import { Flame, RotateCcw } from 'lucide-react';

interface SpinBallControlProps {
  topspin: number; // -5..+5
  sidespin: number; // -4..+4
  disabled?: boolean;
  compact?: boolean;
  onChange: (topspin: number, sidespin: number) => void;
}

/**
 * Iconic Golf Clash Interactive Spin Ball Dial (Topspin / Backspin / Draw / Fade)!
 */
export function SpinBallControl({
  topspin,
  sidespin,
  disabled = false,
  compact = false,
  onChange,
}: SpinBallControlProps) {
  const padRef = useRef<HTMLDivElement | null>(null);
  const dragging = useRef(false);

  const updateFromPointer = (clientX: number, clientY: number) => {
    const el = padRef.current;
    if (!el || disabled) return;
    const rect = el.getBoundingClientRect();
    const nx = ((clientX - rect.left) / rect.width) * 2 - 1; // -1..+1
    const ny = 1 - ((clientY - rect.top) / rect.height) * 2; // +1 top .. -1 bottom
    const dist = Math.hypot(nx, ny);
    const clampedX = dist > 1 ? nx / dist : nx;
    const clampedY = dist > 1 ? ny / dist : ny;
    onChange(Math.round(clampedY * 5), Math.round(clampedX * 4));
  };

  const dotLeft = 50 + (sidespin / 4) * 38;
  const dotTop = 50 - (topspin / 5) * 38;

  return (
    <div
      className={`flex shrink-0 flex-col items-center rounded-xl border border-white/15 bg-black/25 ${
        compact ? 'px-2 py-2 sm:px-2.5' : 'p-3'
      }`}
    >
      <div className="flex w-full items-center justify-between gap-1 text-[10px]">
        <span className="font-bold text-[#E5C16C]">🌀 旋球</span>
        {(topspin !== 0 || sidespin !== 0) && (
          <button
            type="button"
            disabled={disabled}
            onClick={() => onChange(0, 0)}
            className="cursor-pointer inline-flex items-center gap-0.5 text-[9px] font-bold text-[#FDE68A] hover:underline"
          >
            <RotateCcw className="h-2.5 w-2.5" />
            归零
          </button>
        )}
      </div>

      {/* Tactile Golf Ball Spin Dial */}
      <div
        ref={padRef}
        onPointerDown={(e) => {
          if (disabled) return;
          dragging.current = true;
          e.currentTarget.setPointerCapture(e.pointerId);
          updateFromPointer(e.clientX, e.clientY);
        }}
        onPointerMove={(e) => {
          if (dragging.current) updateFromPointer(e.clientX, e.clientY);
        }}
        onPointerUp={() => {
          dragging.current = false;
        }}
        className={`relative mt-1.5 touch-none select-none rounded-full border-2 border-[#C59B42]/55 bg-[radial-gradient(circle_at_35%_30%,#FFFFFF_0%,#E2E8F0_68%,#94A3B8_100%)] shadow-inner ${
          disabled ? 'cursor-not-allowed opacity-45' : 'cursor-pointer'
        } ${compact ? 'h-16 w-16' : 'h-20 w-20'}`}
      >
        <div className="pointer-events-none absolute top-1/2 right-1.5 left-1.5 h-px bg-[#0E3B2B]/20" />
        <div className="pointer-events-none absolute top-1.5 bottom-1.5 left-1/2 w-px bg-[#0E3B2B]/20" />
        <span className="pointer-events-none absolute top-0.5 left-1/2 -translate-x-1/2 text-[7px] font-bold text-[#0E3B2B]/70">
          上
        </span>
        <span className="pointer-events-none absolute bottom-0.5 left-1/2 -translate-x-1/2 text-[7px] font-bold text-[#0E3B2B]/70">
          倒
        </span>

        {/* Red Spin Marker Dot */}
        <div
          className="pointer-events-none absolute h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-rose-600 shadow-md"
          style={{ left: `${dotLeft}%`, top: `${dotTop}%` }}
        />
      </div>

      <div className="mt-1 text-center text-[9.5px] font-semibold text-[#CFE2D7] whitespace-nowrap">
        {topspin > 0 ? `上+${topspin}` : topspin < 0 ? `倒${topspin}` : '平'} ·{' '}
        {sidespin < 0 ? `左${Math.abs(sidespin)}` : sidespin > 0 ? `右${sidespin}` : '直'}
      </div>
    </div>
  );
}

interface GolfClashShotPadProps {
  clubLabel: string;
  idealPowerPct: number;
  sweetHalfWidth: number; // ~4.0 .. 8.5 (on 0..100 scale)
  needleSpeedMultiplier?: number; // 1.0 normal, 1.25 rough, 1.38 bunker, etc.
  lieHazardHint?: string | null;
  resetKey?: string | number;
  disabled: boolean;
  onPullPowerChange: (powerPct: number, isPulling: boolean) => void;
  onReleaseShot: (powerPct: number, accuracyVal: number) => void;
}

type ReleaseGrade = 'PERFECT' | 'GREAT_L' | 'GREAT_R' | 'HOOK' | 'SLICE';

/**
 * Compact, Pro-Difficulty Golf Clash Shot Pad glued directly under the 2.5D Course Canvas!
 * - Hold & pull golf ball down to set power (pull past 102% for Overpower!)
 * - Fast swinging pendulum needle (faster on long clubs, rough, bunker & Overpower!)
 * - On release, needle FREEZES at the exact release position with honest PERFECT / GREAT / HOOK / SLICE feedback!
 */
export function GolfClashShotPad({
  clubLabel,
  idealPowerPct,
  sweetHalfWidth,
  needleSpeedMultiplier = 1,
  lieHazardHint = null,
  resetKey,
  disabled,
  onPullPowerChange,
  onReleaseShot,
}: GolfClashShotPadProps) {
  const [isPulling, setIsPulling] = useState(false);
  const [pullPct, setPullPct] = useState(0); // 0..115
  const [needleVal, setNeedleVal] = useState(50); // 0..100 (50 = dead center PERFECT!)
  const [frozenNeedleVal, setFrozenNeedleVal] = useState<number | null>(null);
  const [lastGrade, setLastGrade] = useState<ReleaseGrade | null>(null);

  const startYRef = useRef(0);
  const pullRef = useRef(0);
  const needleRef = useRef(50);
  const dirRef = useRef(1);
  const rafRef = useRef<number | null>(null);
  const speedMultRef = useRef(needleSpeedMultiplier);
  speedMultRef.current = needleSpeedMultiplier;

  // Reset frozen needle only when starting a brand-new hole
  useEffect(() => {
    setFrozenNeedleVal(null);
    setLastGrade(null);
    setNeedleVal(50);
  }, [resetKey]);

  const isOverpower = pullPct > 102;

  // Fast, challenging Swinging Pendulum Needle loop while pulling back!
  useEffect(() => {
    if (!isPulling) {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      return;
    }

    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      // Tour-Pro Golf Clash speed: brisk & tense base (152/s), fierce on Overpower (228/s)
      const baseSpeed = pullRef.current > 102 ? 228 : 152;
      const speed = baseSpeed * speedMultRef.current;
      let next = needleRef.current + dirRef.current * speed * dt;
      if (next >= 96) {
        next = 96;
        dirRef.current = -1;
      } else if (next <= 4) {
        next = 4;
        dirRef.current = 1;
      }
      needleRef.current = next;
      setNeedleVal(next);
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [isPulling]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (disabled) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    startYRef.current = e.clientY;
    // Start needle from randomized left or right side so player can't memorize fixed timing!
    const startFromLeft = Math.random() < 0.5;
    const startPos = startFromLeft ? 10 + Math.random() * 14 : 76 + Math.random() * 14;
    pullRef.current = 10;
    needleRef.current = startPos;
    dirRef.current = startFromLeft ? 1 : -1;
    setFrozenNeedleVal(null);
    setLastGrade(null);
    setPullPct(10);
    setNeedleVal(startPos);
    setIsPulling(true);
    onPullPowerChange(10, true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isPulling || disabled) return;
    const dy = Math.max(0, e.clientY - startYRef.current);
    // Smooth 54px drag = 100% power; up to 62px = 115% Overpower (drag back near top <10% to cancel)
    const pct = Math.min(115, Math.max(0, Math.round((dy / 54) * 100)));
    pullRef.current = pct;
    setPullPct(pct);
    onPullPowerChange(pct, true);
  };

  const handlePointerUp = () => {
    if (!isPulling) return;
    const finalPower = pullRef.current;
    const finalAcc = needleRef.current;
    setIsPulling(false);
    setPullPct(0);
    onPullPowerChange(0, false);

    // Fire shot on any genuine pull >= 10% (only dragging back up to the top cancels!)
    if (finalPower >= 10) {
      // FREEZE needle right where the player released!
      setFrozenNeedleVal(finalAcc);
      setNeedleVal(finalAcc);
      const err = finalAcc - 50;
      const absErr = Math.abs(err);
      let grade: ReleaseGrade;
      if (absErr <= sweetHalfWidth) grade = 'PERFECT';
      else if (absErr <= sweetHalfWidth * 2.3) grade = err < 0 ? 'GREAT_L' : 'GREAT_R';
      else grade = err < 0 ? 'HOOK' : 'SLICE';
      setLastGrade(grade);
      onReleaseShot(finalPower, finalAcc);
    }
  };

  // Display needle at live pulling position, OR FROZEN at exact release position (NEVER snaps to 0!)
  const displayedNeedleVal = isPulling
    ? needleVal
    : frozenNeedleVal !== null
      ? frozenNeedleVal
      : 50;
  const needleAngleDeg = ((displayedNeedleVal - 50) / 50) * 44;
  const isInPerfectNow = Math.abs(displayedNeedleVal - 50) <= sweetHalfWidth;
  const greatHalfWidth = Math.min(34, sweetHalfWidth * 2.3);

  // Exact pixel-matched 44px travel scale for BOTH golf ball and target power ring!
  const ballOffsetPx = isPulling ? Math.min(44, (pullPct / 115) * 44) : 0;
  const shakeX = isOverpower ? Math.sin(needleVal * 1.9) * 3.5 : 0;

  const gradeBadge = (() => {
    if (isPulling) {
      return isOverpower
        ? { text: '🔥 OVERPOWER 超力红区！', cls: 'text-orange-300' }
        : isInPerfectNow
          ? { text: '★ PERFECT!', cls: 'text-[#FDE68A]' }
          : { text: '对准金心松手击球', cls: 'text-[#CFE2D7]' };
    }
    if (lastGrade === 'PERFECT') return { text: '★ PERFECT! 精准命中正中', cls: 'text-[#FDE68A]' };
    if (lastGrade === 'GREAT_L') return { text: '↙ GREAT 略微偏左', cls: 'text-sky-300' };
    if (lastGrade === 'GREAT_R') return { text: '↗ GREAT 略微偏右', cls: 'text-sky-300' };
    if (lastGrade === 'HOOK') return { text: '⬅ HOOK 大左拉！', cls: 'text-rose-400' };
    if (lastGrade === 'SLICE') return { text: '➡ SLICE 大右曲！', cls: 'text-rose-400' };
    return { text: '👇 按住高尔夫球下拉蓄力，看准指针松手', cls: 'text-[#CFE2D7]' };
  })();

  const needleBarColor = isPulling
    ? isInPerfectNow
      ? 'bg-[#FDE68A] shadow-[#FDE68A]'
      : 'bg-white'
    : lastGrade === 'PERFECT'
      ? 'bg-[#FDE68A] shadow-[#FDE68A]'
      : lastGrade === 'HOOK' || lastGrade === 'SLICE'
        ? 'bg-rose-400 shadow-rose-500'
        : lastGrade === 'GREAT_L' || lastGrade === 'GREAT_R'
          ? 'bg-sky-300 shadow-sky-400'
          : 'bg-white/85';

  return (
    <div className="flex min-w-0 flex-1 flex-col gap-2 rounded-xl border border-white/15 bg-black/25 px-2 py-2 text-white sm:px-3 sm:py-2.5">
      {/* Compact Header Row */}
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-1 text-[11px]">
        <span className="min-w-0 max-w-full truncate font-bold text-[#E5C16C]">{clubLabel}</span>
        <div className="flex min-w-0 flex-wrap items-center gap-1.5 font-mono-num text-[10.5px] text-[#CFE2D7]">
          {lieHazardHint && (
            <span className="max-w-full truncate rounded bg-rose-500/25 px-1.5 py-0.5 text-[9.5px] font-bold text-rose-200">
              {lieHazardHint}
            </span>
          )}
          <span className="whitespace-nowrap">
            建议力度 <strong className="text-[#FDE68A]">{idealPowerPct}%</strong>
          </span>
        </div>
      </div>

      {/* Horizontal Compact Controls: Left = Pendulum Precision Gauge, Right = Pull-Back Ball */}
      <div className="grid min-w-0 grid-cols-12 items-stretch gap-2 sm:gap-2.5">
        {/* Swinging Pendulum Precision Gauge (fixed h-[96px] & fixed label rows prevent vertical jitter) */}
        <div className="col-span-7 flex h-[96px] min-w-0 flex-col justify-between rounded-xl bg-black/40 px-2 py-2 sm:px-2.5">
          <div className="relative h-10 w-full shrink-0 overflow-hidden">
            {/* Colored precision zones (Red Hook/Slice -> Blue Great -> Narrow Gold PERFECT!) */}
            <div className="relative mt-4 h-3 w-full overflow-hidden rounded-full bg-rose-600/75">
              <div
                className="absolute inset-y-0 bg-sky-500/80"
                style={{
                  left: `${Math.max(0, 50 - greatHalfWidth)}%`,
                  width: `${Math.min(100, greatHalfWidth * 2)}%`,
                }}
              />
              <div
                className="absolute inset-y-0 bg-gradient-to-r from-[#F59E0B] via-[#FEF08A] to-[#F59E0B] shadow-[0_0_10px_#FDE68A]"
                style={{
                  left: `${50 - sweetHalfWidth}%`,
                  width: `${sweetHalfWidth * 2}%`,
                }}
              />
              <div className="absolute inset-y-0 left-1/2 w-0.5 -translate-x-1/2 bg-[#0E3B2B]" />
            </div>

            {/* Swinging / Frozen Pendulum Needle */}
            <div
              className="pointer-events-none absolute bottom-0 left-1/2 h-9 origin-bottom will-change-transform"
              style={{
                transform: `translate3d(-50%, 0, 0) rotate(${needleAngleDeg.toFixed(2)}deg)`,
              }}
            >
              <div className={`h-9 w-1.5 rounded-full shadow-lg ${needleBarColor}`} />
            </div>
          </div>

          <div className="flex h-3.5 shrink-0 items-center justify-between gap-1 text-[9px] leading-none font-bold text-[#94A3B8]">
            <span className="whitespace-nowrap">HOOK 左</span>
            <span className="whitespace-nowrap">右 SLICE</span>
          </div>

          <div className={`h-4 w-full shrink-0 truncate text-center text-[10px] leading-4 font-bold ${gradeBadge.cls}`}>
            {gradeBadge.text}
          </div>
        </div>

        {/* Compact Pull-Back Golf Ball Arena (fits right under the course!) */}
        <div
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className={`relative col-span-5 flex h-[96px] min-w-0 touch-none select-none flex-col items-center justify-start rounded-xl border border-dashed pt-1.5 transition ${
            disabled
              ? 'cursor-not-allowed border-white/10 opacity-50'
              : isOverpower
                ? 'cursor-grabbing border-orange-400 bg-orange-500/20'
                : isPulling
                  ? 'cursor-grabbing border-[#E5C16C] bg-white/10'
                  : 'cursor-grab border-white/30 bg-white/5 hover:border-[#E5C16C]'
          }`}
        >
          {/* Glowing Target Power Ring positioned at idealPowerPct depth */}
          <div
            className={`pointer-events-none absolute h-11 w-11 rounded-full border-2 transition ${
              isOverpower
                ? 'border-orange-400 shadow-[0_0_18px_rgba(249,115,22,0.8)]'
                : isPulling && Math.abs(pullPct - idealPowerPct) <= 6
                  ? 'border-[#FACC15] shadow-[0_0_16px_rgba(250,204,21,0.9)]'
                  : 'border-[#E5C16C]/65'
            }`}
            style={{ top: `${4 + Math.min(44, (idealPowerPct / 115) * 44)}px` }}
          />

          {/* Draggable 3D Golf Ball */}
          <div
            className="relative z-10 flex h-10 w-10 items-center justify-center rounded-full border-2 border-white/85 bg-[radial-gradient(circle_at_35%_30%,#FFFFFF_0%,#E2E8F0_65%,#94A3B8_100%)] text-[10px] font-extrabold text-[#0E3B2B] shadow-lg"
            style={{
              transform: `translate(${shakeX}px, ${ballOffsetPx}px) scale(${isPulling ? 1.07 : 1})`,
            }}
          >
            {isPulling ? `${pullPct}%` : '下拉'}
          </div>

          <div className="pointer-events-none absolute right-1 bottom-1 left-1 h-3.5 overflow-hidden text-center text-[9px] leading-[14px] font-bold">
            {disabled ? (
              <span className="text-[#E5C16C]">⛳ 飞行追踪中</span>
            ) : isOverpower ? (
              <span className="inline-flex items-center gap-0.5 text-orange-300">
                <Flame className="h-3 w-3" />
                超力红区
              </span>
            ) : (
              <span className="text-[#B8D2C3]">对准金圈松手</span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
