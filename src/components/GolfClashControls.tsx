import { useEffect, useRef, useState } from 'react';
import { Flame, RotateCcw } from 'lucide-react';

interface SpinBallControlProps {
  topspin: number; // -5..+5
  sidespin: number; // -4..+4
  disabled?: boolean;
  onChange: (topspin: number, sidespin: number) => void;
}

/**
 * Iconic Golf Clash Interactive Spin Ball Dial (Topspin / Backspin / Draw / Fade)!
 */
export function SpinBallControl({
  topspin,
  sidespin,
  disabled = false,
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
    <div className="flex flex-col items-center rounded-xl border border-[#14533C]/15 bg-[#F6F4EC] p-3">
      <div className="flex w-full items-center justify-between text-[11px]">
        <span className="font-bold text-[#0E3B2B]">🌀 旋球控制</span>
        {(topspin !== 0 || sidespin !== 0) && (
          <button
            type="button"
            disabled={disabled}
            onClick={() => onChange(0, 0)}
            className="cursor-pointer inline-flex items-center gap-0.5 text-[10px] font-bold text-[#7A5913] hover:underline"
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
        className="relative mt-2 h-24 w-24 touch-none select-none rounded-full border-2 border-[#0E3B2B]/30 bg-[radial-gradient(circle_at_35%_30%,#FFFFFF_0%,#E2E8F0_68%,#94A3B8_100%)] shadow-inner cursor-pointer"
      >
        {/* Crosshair */}
        <div className="pointer-events-none absolute top-1/2 right-2 left-2 h-px bg-[#0E3B2B]/20" />
        <div className="pointer-events-none absolute top-2 bottom-2 left-1/2 w-px bg-[#0E3B2B]/20" />
        <span className="pointer-events-none absolute top-1 left-1/2 -translate-x-1/2 text-[8px] font-bold text-[#0E3B2B]/65">
          上旋
        </span>
        <span className="pointer-events-none absolute bottom-1 left-1/2 -translate-x-1/2 text-[8px] font-bold text-[#0E3B2B]/65">
          倒旋
        </span>

        {/* Red Spin Marker Dot */}
        <div
          className="pointer-events-none absolute h-5 w-5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-rose-600 shadow-md"
          style={{ left: `${dotLeft}%`, top: `${dotTop}%` }}
        />
      </div>

      <div className="mt-2 text-center text-[10px] font-semibold text-[#3C5045]">
        {topspin > 0 ? `上旋 +${topspin}` : topspin < 0 ? `倒旋 ${topspin}` : '平旋'} ·{' '}
        {sidespin < 0 ? `左曲 ${Math.abs(sidespin)}` : sidespin > 0 ? `右曲 ${sidespin}` : '直飞'}
      </div>
    </div>
  );
}

interface GolfClashShotPadProps {
  clubLabel: string;
  idealPowerPct: number;
  sweetHalfWidth: number; // 5.5..18 (on 0..100 scale)
  disabled: boolean;
  onPullPowerChange: (powerPct: number, isPulling: boolean) => void;
  onReleaseShot: (powerPct: number, accuracyVal: number) => void;
}

/**
 * Authentic Golf Clash Pull-Back Ball + Swinging Pendulum Needle ("PERFECT!") Shot Pad!
 * - Hold & drag the golf ball DOWN into the glowing target ring (pull past 100% for Overpower!)
 * - Watch the golden pendulum needle sweep smoothly across the bullseye
 * - Release right at center for ★ PERFECT SHOT!
 */
export function GolfClashShotPad({
  clubLabel,
  idealPowerPct,
  sweetHalfWidth,
  disabled,
  onPullPowerChange,
  onReleaseShot,
}: GolfClashShotPadProps) {
  const [isPulling, setIsPulling] = useState(false);
  const [pullPct, setPullPct] = useState(0); // 0..115 (100+ = Overpower!)
  const [needleVal, setNeedleVal] = useState(50); // 0..100 (50 = dead center PERFECT!)
  const startYRef = useRef(0);
  const pullRef = useRef(0);
  const needleRef = useRef(50);
  const dirRef = useRef(1);
  const rafRef = useRef<number | null>(null);

  const isOverpower = pullPct > 102;

  // Swinging Pendulum Needle loop while pulling back!
  useEffect(() => {
    if (!isPulling) {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      return;
    }

    let last = performance.now();
    const tick = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      // Faster needle on Overpower just like Golf Clash!
      const speed = pullRef.current > 102 ? 158 : 112;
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
    pullRef.current = 25;
    needleRef.current = 18;
    dirRef.current = 1;
    setPullPct(25);
    setNeedleVal(18);
    setIsPulling(true);
    onPullPowerChange(25, true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isPulling || disabled) return;
    const dy = Math.max(0, e.clientY - startYRef.current);
    // 96px drag = 100% power; up to 112px = 115% Overpower!
    const pct = Math.min(115, Math.max(15, Math.round((dy / 94) * 100)));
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
    if (finalPower >= 18) {
      onReleaseShot(finalPower, finalAcc);
    }
  };

  const isInPerfect = Math.abs(needleVal - 50) <= sweetHalfWidth;
  const ballOffsetPx = isPulling ? Math.min(82, (pullPct / 115) * 82) : 0;
  const shakeX = isOverpower ? Math.sin(needleVal * 1.4) * 3 : 0;

  // Pendulum needle angle (-42deg to +42deg)
  const needleAngleDeg = ((needleVal - 50) / 50) * 44;

  return (
    <div className="flex flex-col items-center rounded-2xl border-2 border-[#C59B42]/45 bg-gradient-to-b from-[#0E3B2B] to-[#08241A] p-4 text-white shadow-lg">
      <div className="flex w-full items-center justify-between text-xs">
        <span className="font-bold text-[#E5C16C]">🎯 决战高尔夫 · 下拉蓄力击球</span>
        <span className="font-mono-num text-[11px] text-[#CFE2D7]">
          {clubLabel} · 建议力度 <strong className="text-[#E5C16C]">{idealPowerPct}%</strong>
        </span>
      </div>

      {/* Swinging Pendulum Precision Gauge */}
      <div className="relative mt-3 h-14 w-full max-w-[300px] overflow-hidden rounded-xl bg-black/35 px-3 py-2">
        {/* Colored precision zones */}
        <div className="relative mt-4 h-3.5 w-full overflow-hidden rounded-full bg-[#334155]">
          <div className="absolute inset-y-0 left-[22%] right-[22%] bg-sky-500/55" />
          <div
            className="absolute inset-y-0 bg-gradient-to-r from-[#F59E0B] via-[#FDE68A] to-[#F59E0B] shadow-[0_0_12px_#FDE68A]"
            style={{
              left: `${50 - sweetHalfWidth}%`,
              width: `${sweetHalfWidth * 2}%`,
            }}
          />
          <div className="absolute inset-y-0 left-1/2 w-0.5 -translate-x-1/2 bg-[#0E3B2B]" />
        </div>

        {/* Swinging Pendulum Needle */}
        <div
          className="pointer-events-none absolute top-1 bottom-1 left-1/2 origin-bottom"
          style={{
            transform: `translateX(-50%) rotate(${isPulling ? needleAngleDeg : 0}deg)`,
          }}
        >
          <div
            className={`h-11 w-1.5 rounded-full shadow-lg ${
              isPulling && isInPerfect ? 'bg-[#FDE68A] shadow-[#FDE68A]' : 'bg-white'
            }`}
          />
        </div>

        <div className="mt-1 flex justify-between text-[9px] font-bold text-[#94A3B8]">
          <span>左偏 HOOK</span>
          <span className={isPulling && isInPerfect ? 'text-[#FDE68A]' : 'text-[#E5C16C]'}>
            ★ PERFECT!
          </span>
          <span>右偏 SLICE</span>
        </div>
      </div>

      {/* Pull-Back Interactive Golf Ball Arena */}
      <div
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className={`relative mt-3 flex h-36 w-full max-w-[260px] touch-none select-none flex-col items-center justify-start rounded-2xl border border-dashed pt-3 transition ${
          disabled
            ? 'cursor-not-allowed border-white/10 opacity-50'
            : isOverpower
              ? 'cursor-grabbing border-orange-400 bg-orange-500/15'
              : isPulling
                ? 'cursor-grabbing border-[#E5C16C] bg-white/8'
                : 'cursor-grab border-white/25 bg-white/5 hover:border-[#E5C16C]'
        }`}
      >
        {/* Glowing Target Power Circle (positioned at idealPowerPct depth!) */}
        <div
          className={`pointer-events-none absolute h-16 w-16 rounded-full border-2 transition ${
            isOverpower
              ? 'border-orange-400 shadow-[0_0_24px_rgba(249,115,22,0.75)]'
              : isPulling && Math.abs(pullPct - idealPowerPct) <= 8
                ? 'border-[#38BDF8] shadow-[0_0_20px_rgba(56,189,248,0.7)]'
                : 'border-[#E5C16C]/60'
          }`}
          style={{ top: `${12 + Math.min(72, (idealPowerPct / 115) * 72)}px` }}
        />

        {/* Draggable 3D Golf Ball */}
        <div
          className="relative z-10 flex h-14 w-14 items-center justify-center rounded-full border-2 border-white/80 bg-[radial-gradient(circle_at_35%_30%,#FFFFFF_0%,#E2E8F0_65%,#94A3B8_100%)] text-[11px] font-extrabold text-[#0E3B2B] shadow-xl"
          style={{
            transform: `translate(${shakeX}px, ${ballOffsetPx}px) scale(${isPulling ? 1.06 : 1})`,
          }}
        >
          {isPulling ? `${pullPct}%` : '按住下拉'}
        </div>

        {/* Live Instruction Pill */}
        <div className="pointer-events-none absolute right-2 bottom-2 left-2 text-center text-[11px] font-bold">
          {disabled ? (
            <span className="text-[#E5C16C]">⛳ 击球飞行追踪中...</span>
          ) : isOverpower ? (
            <span className="inline-flex items-center gap-1 text-orange-300">
              <Flame className="h-3.5 w-3.5" />
              OVERPOWER 超力红区！看准指针松手！
            </span>
          ) : isPulling ? (
            <span className="text-[#FDE68A]">
              保持下拉对准蓝圈，指针过 ★ PERFECT 松手击球！
            </span>
          ) : (
            <span className="text-[#CFE2D7]">
              👇 按住高尔夫球向下拉动蓄力，看准指针松手出杆！
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
