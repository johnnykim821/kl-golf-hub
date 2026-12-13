import { useId, useState } from 'react';
import type { ClubProductEntry } from '../data/gearEncyclopediaClubs';
import type { ShaftProductEntry } from '../data/gearEncyclopediaShafts';

interface ClubVisualProps {
  club: ClubProductEntry;
  compact?: boolean;
}

export function ClubProductVisual({ club, compact = false }: ClubVisualProps) {
  const uid = useId().replace(/:/g, '');
  const [imgFailed, setImgFailed] = useState(false);
  const { primary, secondary, accent, faceAccent, badgeText } = club.visualTheme;
  const resolvedFace = faceAccent || accent;

  if (club.imageUrl && !imgFailed) {
    const src = club.imageUrl.startsWith('http')
      ? club.imageUrl
      : `${import.meta.env.BASE_URL}${club.imageUrl.replace(/^\/+/, '')}`;
    return (
      <div
        className={`relative w-full overflow-hidden rounded-xl bg-slate-900 ${
          compact ? 'h-36' : 'h-48 sm:h-56'
        }`}
      >
        <img
          src={src}
          alt={club.name}
          loading="lazy"
          onError={() => setImgFailed(true)}
          className="h-full w-full object-cover"
        />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-black/75 to-transparent" />
        <span className="absolute bottom-2.5 left-3 rounded-md bg-black/65 px-2 py-0.5 text-[10px] font-bold tracking-wider text-white backdrop-blur-sm">
          {badgeText}
        </span>
        <span className="absolute right-2.5 top-2.5 rounded-full bg-black/65 px-2.5 py-0.5 text-[11px] font-bold text-white backdrop-blur-sm">
          {club.year}
        </span>
      </div>
    );
  }

  return (
    <div
      className={`relative w-full overflow-hidden rounded-xl border border-slate-200/80 ${
        compact ? 'h-36' : 'h-48 sm:h-56'
      }`}
      style={{
        background: `radial-gradient(circle at 75% 25%, ${secondary} 0%, ${primary} 72%, #070B12 100%)`,
      }}
    >
      <svg
        viewBox="0 0 360 180"
        className="h-full w-full"
        role="img"
        aria-label={`${club.brand} ${club.name}`}
      >
        <defs>
          <pattern
            id={`carbon-${uid}`}
            width="8"
            height="8"
            patternUnits="userSpaceOnUse"
            patternTransform="rotate(35)"
          >
            <rect width="4" height="4" fill="#ffffff" fillOpacity="0.06" />
            <rect x="4" y="4" width="4" height="4" fill="#ffffff" fillOpacity="0.04" />
          </pattern>
          <linearGradient id={`gloss-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0.28" />
            <stop offset="45%" stopColor="#ffffff" stopOpacity="0.04" />
            <stop offset="100%" stopColor="#000000" stopOpacity="0.35" />
          </linearGradient>
          <linearGradient id={`steel-${uid}`} x1="0%" y1="0%" x2="100%" y2="85%">
            <stop offset="0%" stopColor="#F8FAFC" />
            <stop offset="40%" stopColor="#CBD5E1" />
            <stop offset="75%" stopColor="#64748B" />
            <stop offset="100%" stopColor="#334155" />
          </linearGradient>
          <radialGradient id={`glow-${uid}`} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor={accent} stopOpacity="0.38" />
            <stop offset="100%" stopColor={accent} stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* Studio backdrop grid & accent glow */}
        <circle cx="240" cy="88" r="95" fill={`url(#glow-${uid})`} />
        <line x1="16" y1="152" x2="344" y2="152" stroke="#ffffff" strokeOpacity="0.1" strokeWidth="1" />
        <text
          x="18"
          y="30"
          fill="#ffffff"
          fillOpacity="0.16"
          fontSize="22"
          fontWeight="800"
          letterSpacing="2"
        >
          {club.brand.toUpperCase().slice(0, 14)}
        </text>

        {club.category === 'driver' && (
          <g transform="translate(82, 20)">
            {/* Hosel & Shaft tip */}
            <path d="M 38 110 L 14 26 L 26 22 L 50 105 Z" fill="#1E293B" stroke="#94A3B8" strokeWidth="1.2" />
            <rect x="21" y="48" width="12" height="5" rx="1" transform="rotate(-16 27 50)" fill={accent} />
            {/* 460cc Pear-shaped Driver Crown */}
            <path
              d="M 46 95 C 46 52, 92 22, 146 26 C 194 29, 224 62, 218 100 C 213 130, 174 144, 126 142 C 80 140, 46 125, 46 95 Z"
              fill={secondary}
              stroke="#ffffff"
              strokeOpacity="0.28"
              strokeWidth="1.5"
            />
            {/* Carbon Crown Weave */}
            <path
              d="M 56 92 C 58 58, 98 31, 144 34 C 186 37, 212 65, 207 96 C 202 121, 168 134, 126 132 C 84 130, 54 116, 56 92 Z"
              fill={`url(#carbon-${uid})`}
            />
            {/* Gloss reflection */}
            <path
              d="M 56 92 C 58 58, 98 31, 144 34 C 186 37, 212 65, 207 96 C 202 121, 168 134, 126 132 C 84 130, 54 116, 56 92 Z"
              fill={`url(#gloss-${uid})`}
            />
            {/* Leading Face Edge (Carbon / Titanium Face Accent) */}
            <path
              d="M 52 108 C 80 131, 152 138, 198 122"
              fill="none"
              stroke={resolvedFace}
              strokeWidth="6"
              strokeLinecap="round"
            />
            {/* Adjustable Weight Track & Rear Inertia Generator */}
            <path
              d="M 108 112 Q 146 121 182 110"
              fill="none"
              stroke="#0F172A"
              strokeWidth="7"
              strokeLinecap="round"
            />
            <rect x="136" y="108" width="22" height="8" rx="3" fill={accent} />
            <circle cx="192" cy="64" r="6" fill="#0F172A" stroke={accent} strokeWidth="2" />
            {/* Crown Alignment Aid */}
            <polygon points="122,124 127,114 132,124" fill="#ffffff" fillOpacity="0.85" />
          </g>
        )}

        {club.category === 'fairway' && (
          <g transform="translate(88, 30)">
            <path d="M 38 98 L 16 20 L 27 17 L 49 94 Z" fill="#1E293B" stroke="#94A3B8" strokeWidth="1.2" />
            <rect x="23" y="42" width="11" height="4" rx="1" transform="rotate(-16 28 44)" fill={accent} />
            {/* Compact Fairway Wood Head */}
            <path
              d="M 48 86 C 50 54, 88 32, 134 34 C 176 36, 200 62, 194 92 C 188 116, 154 128, 114 126 C 74 124, 46 110, 48 86 Z"
              fill={secondary}
              stroke="#ffffff"
              strokeOpacity="0.28"
              strokeWidth="1.5"
            />
            <path
              d="M 56 84 C 58 58, 92 40, 132 42 C 168 44, 189 65, 184 89 C 179 109, 150 119, 115 117 C 80 115, 54 103, 56 84 Z"
              fill={`url(#carbon-${uid})`}
            />
            {/* Speed Pocket & Low Profile Face */}
            <path
              d="M 56 102 C 84 119, 146 123, 182 108"
              fill="none"
              stroke={resolvedFace}
              strokeWidth="5"
              strokeLinecap="round"
            />
            <path
              d="M 92 98 Q 126 106 160 98"
              fill="none"
              stroke={accent}
              strokeWidth="3.5"
              strokeLinecap="round"
            />
            <circle cx="172" cy="68" r="5" fill="#0F172A" stroke={accent} strokeWidth="1.8" />
          </g>
        )}

        {club.category === 'hybrid' && (
          <g transform="translate(96, 32)">
            <path d="M 42 94 L 22 14 L 32 11 L 52 90 Z" fill="#1E293B" stroke="#94A3B8" strokeWidth="1.2" />
            {/* Compact Rescue / Hybrid Head */}
            <path
              d="M 48 84 C 50 56, 80 38, 118 40 C 154 42, 174 64, 168 92 C 162 114, 134 124, 102 122 C 68 120, 46 108, 48 84 Z"
              fill={secondary}
              stroke="#ffffff"
              strokeOpacity="0.3"
              strokeWidth="1.5"
            />
            <path
              d="M 55 83 C 57 62, 84 46, 117 48 C 147 50, 164 67, 159 89 C 154 106, 131 115, 103 113 C 74 111, 53 101, 55 83 Z"
              fill={`url(#carbon-${uid})`}
            />
            {/* Heel-Toe Dual Weights */}
            <circle cx="80" cy="96" r="5.5" fill="#0F172A" stroke={accent} strokeWidth="2" />
            <circle cx="144" cy="94" r="5.5" fill="#0F172A" stroke={accent} strokeWidth="2" />
            <path d="M 60 109 C 86 121, 132 121, 156 109" fill="none" stroke={accent} strokeWidth="4" strokeLinecap="round" />
          </g>
        )}

        {club.category === 'iron' && (
          <g transform="translate(94, 24)">
            {/* Steel Hosel */}
            <path d="M 38 112 L 18 18 L 28 16 L 50 108 Z" fill={`url(#steel-${uid})`} />
            <rect x="23" y="42" width="12" height="5" rx="1" transform="rotate(-12 29 44)" fill={accent} />
            {/* Forged / Hollow Iron Head */}
            <path
              d="M 44 106 L 76 62 C 88 48, 108 42, 136 44 L 166 48 C 180 51, 186 64, 182 82 L 172 116 C 166 130, 148 136, 118 134 L 58 128 C 44 126, 38 116, 44 106 Z"
              fill={`url(#steel-${uid})`}
              stroke="#ffffff"
              strokeOpacity="0.45"
              strokeWidth="1.4"
            />
            {/* Cavity / Muscle Back Detail */}
            <path
              d="M 78 80 L 154 68 C 162 67, 166 74, 164 84 L 156 108 C 152 118, 138 122, 118 120 L 76 116 C 68 115, 68 92, 78 80 Z"
              fill={primary}
              fillOpacity="0.88"
              stroke={accent}
              strokeWidth="1.8"
            />
            {/* SpeedFoam / Tungsten Accent Bar */}
            <path d="M 86 104 L 150 96" stroke={accent} strokeWidth="4.5" strokeLinecap="round" />
            {/* Scoreline Accent */}
            <text x="148" y="127" fill="#0F172A" fontSize="14" fontWeight="900">
              7
            </text>
          </g>
        )}

        {club.category === 'wedge' && (
          <g transform="translate(94, 22)">
            <path d="M 42 114 L 22 18 L 32 16 L 54 110 Z" fill={`url(#steel-${uid})`} />
            <rect x="27" y="42" width="12" height="4.5" rx="1" transform="rotate(-12 33 44)" fill={accent} />
            {/* Teardrop Wedge Head */}
            <path
              d="M 46 108 C 52 84, 78 50, 114 42 C 146 35, 174 48, 176 76 C 178 106, 154 134, 116 136 C 78 138, 42 126, 46 108 Z"
              fill={`url(#steel-${uid})`}
              stroke="#ffffff"
              strokeOpacity="0.45"
              strokeWidth="1.4"
            />
            {/* Precision Milled Grooves */}
            {[64, 73, 82, 91, 100, 109, 118].map((y) => (
              <line
                key={y}
                x1="78"
                y1={y}
                x2="152"
                y2={y - 4}
                stroke="#1E293B"
                strokeWidth="2"
                strokeLinecap="round"
                strokeOpacity="0.78"
              />
            ))}
            <circle cx="156" cy="112" r="5" fill={accent} />
            <text x="122" y="128" fill="#0F172A" fontSize="12" fontWeight="900">
              56°
            </text>
          </g>
        )}

        {club.category === 'putter' && (
          <g transform="translate(88, 28)">
            {/* Center / Plumber Shaft */}
            <path d="M 102 74 L 96 10 L 106 10 L 112 74 Z" fill={`url(#steel-${uid})`} />
            {/* Modern High-MOI Mallet / Blade Putter Top View */}
            <path
              d="M 44 68 L 178 68 C 184 68, 188 74, 186 82 L 176 116 C 170 128, 154 132, 144 124 L 136 106 L 86 106 L 78 124 C 68 132, 52 128, 46 116 L 36 82 C 34 74, 38 68, 44 68 Z"
              fill={secondary}
              stroke="#ffffff"
              strokeOpacity="0.35"
              strokeWidth="1.6"
            />
            {/* Face Insert */}
            <rect x="52" y="64" width="118" height="7" rx="2" fill={accent} />
            {/* Alignment Sightlines */}
            <line x1="111" y1="74" x2="111" y2="104" stroke="#ffffff" strokeWidth="3.5" strokeLinecap="round" />
            <line x1="94" y1="78" x2="94" y2="100" stroke="#ffffff" strokeOpacity="0.5" strokeWidth="1.5" />
            <line x1="128" y1="78" x2="128" y2="100" stroke="#ffffff" strokeOpacity="0.5" strokeWidth="1.5" />
            {/* Sole Heel-Toe Weights */}
            <circle cx="62" cy="112" r="6" fill="#0F172A" stroke={accent} strokeWidth="2" />
            <circle cx="160" cy="112" r="6" fill="#0F172A" stroke={accent} strokeWidth="2" />
          </g>
        )}

        {/* Bottom-left Model Watermark */}
        <g transform="translate(14, 146)">
          <rect x="0" y="0" width="140" height="22" rx="6" fill="#000000" fillOpacity="0.52" />
          <text x="10" y="15" fill="#F8FAFC" fontSize="10.5" fontWeight="700" letterSpacing="0.5">
            {badgeText}
          </text>
        </g>
      </svg>

      {/* Year & Category corner badges */}
      <span className="absolute right-2.5 top-2.5 rounded-full bg-black/55 px-2.5 py-0.5 text-[11px] font-bold text-white backdrop-blur-sm">
        {club.year} 款
      </span>
    </div>
  );
}

interface ShaftVisualProps {
  shaft: ShaftProductEntry;
  compact?: boolean;
}

export function ShaftProductVisual({ shaft, compact = false }: ShaftVisualProps) {
  const uid = useId().replace(/:/g, '');
  const { base, stripe, accent, label } = shaft.visualTheme;

  return (
    <div
      className={`relative w-full overflow-hidden rounded-xl border border-slate-200/80 ${
        compact ? 'h-32' : 'h-44 sm:h-48'
      }`}
      style={{
        background: `linear-gradient(135deg, #0B1220 0%, #152238 55%, #0B1220 100%)`,
      }}
    >
      <svg
        viewBox="0 0 360 150"
        className="h-full w-full"
        role="img"
        aria-label={`${shaft.brand} ${shaft.name}`}
      >
        <defs>
          <linearGradient id={`cyl-${uid}`} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0.48" />
            <stop offset="28%" stopColor="#ffffff" stopOpacity="0.08" />
            <stop offset="70%" stopColor="#000000" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#000000" stopOpacity="0.6" />
          </linearGradient>
          <radialGradient id={`sglow-${uid}`} cx="50%" cy="50%" r="55%">
            <stop offset="0%" stopColor={accent} stopOpacity="0.28" />
            <stop offset="100%" stopColor={accent} stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* Subtle technical backdrop */}
        <circle cx="185" cy="75" r="110" fill={`url(#sglow-${uid})`} />
        <line x1="16" y1="124" x2="344" y2="124" stroke="#ffffff" strokeOpacity="0.1" strokeWidth="1" />
        <text
          x="16"
          y="28"
          fill="#ffffff"
          fillOpacity="0.18"
          fontSize="16"
          fontWeight="800"
          letterSpacing="1.6"
        >
          {shaft.brand.split(' ')[0].toUpperCase()}
        </text>

        {/* Tapered Golf Shaft Cylinder (Butt on left -> Tip on right) */}
        <g transform="translate(0, 6)">
          {/* Grip end sleeve */}
          <polygon points="18,52 66,53 66,85 18,86" fill="#0F172A" />
          {/* Main Shaft Body */}
          <polygon points="66,53 340,61 340,77 66,85" fill={base} />
          {/* Signature Brand Graphic Stripes */}
          <polygon points="104,54 128,55 122,83 98,84" fill={stripe} />
          <polygon points="134,55 144,55 138,83 128,83" fill={accent} />
          <polygon points="244,58 260,59 256,79 240,80" fill={stripe} fillOpacity="0.85" />
          <polygon points="266,59 273,59 270,79 263,79" fill={accent} />
          {/* Tip Adapter Ferrule */}
          <polygon points="326,61 344,61 344,77 326,77" fill="#334155" />
          <rect x="334" y="61" width="4" height="16" fill={accent} />
          {/* 3D Cylindrical Gloss Overlay */}
          <polygon points="18,52 344,61 344,77 18,86" fill={`url(#cyl-${uid})`} />

          {/* Printed Shaft Series Text */}
          <text
            x="156"
            y="72"
            fill="#FFFFFF"
            fontSize="11"
            fontWeight="900"
            letterSpacing="1.1"
          >
            {label}
          </text>

          {/* Butt / Mid / Tip Markers */}
          <text x="36" y="102" fill="#94A3B8" fontSize="8.5" fontWeight="700">
            BUTT 握把端
          </text>
          <text x="165" y="102" fill="#94A3B8" fontSize="8.5" fontWeight="700">
            MID 中段
          </text>
          <text x="292" y="102" fill="#94A3B8" fontSize="8.5" fontWeight="700">
            TIP 杆头端
          </text>
        </g>

        {/* Bottom Series Pill */}
        <g transform="translate(14, 118)">
          <rect x="0" y="0" width="166" height="21" rx="6" fill="#000000" fillOpacity="0.52" />
          <text x="9" y="14" fill="#F8FAFC" fontSize="10" fontWeight="700">
            {label} · TORQUE {shaft.torque.split(' ')[0]}
          </text>
        </g>
      </svg>

      <span className="absolute right-2.5 top-2.5 rounded-full bg-black/55 px-2.5 py-0.5 text-[11px] font-bold text-white backdrop-blur-sm">
        {shaft.year}
      </span>
    </div>
  );
}

interface EiProfileBarsProps {
  ei: { butt: number; mid: number; tip: number };
  compact?: boolean;
}

const EI_STIFFNESS_LABELS = ['', '偏柔', '中柔', '均衡', '偏硬', '极硬'];

export function EiProfileBars({ ei, compact = false }: EiProfileBarsProps) {
  const rows = [
    { key: 'butt', label: '握把端 (Butt)', val: ei.butt },
    { key: 'mid', label: '中段 (Mid)', val: ei.mid },
    { key: 'tip', label: '杆头端 (Tip)', val: ei.tip },
  ];

  return (
    <div className={compact ? 'space-y-1' : 'space-y-2'}>
      {rows.map((row) => (
        <div key={row.key} className="flex items-center gap-2">
          <span
            className={`shrink-0 font-semibold text-slate-600 ${
              compact ? 'w-20 text-[10px]' : 'w-28 text-xs'
            }`}
          >
            {row.label}
          </span>
          <div className="flex flex-1 items-center gap-1">
            {[1, 2, 3, 4, 5].map((step) => {
              const active = step <= row.val;
              const barColor = !active
                ? 'bg-slate-200'
                : row.val >= 5
                ? 'bg-rose-600'
                : row.val === 4
                ? 'bg-amber-500'
                : row.val === 3
                ? 'bg-emerald-600'
                : 'bg-sky-500';
              return (
                <span
                  key={step}
                  className={`flex-1 rounded-full ${compact ? 'h-1.5' : 'h-2.5'} ${barColor}`}
                />
              );
            })}
          </div>
          <span
            className={`shrink-0 text-right font-bold text-slate-700 ${
              compact ? 'w-8 text-[10px]' : 'w-12 text-xs'
            }`}
          >
            {EI_STIFFNESS_LABELS[row.val] || `${row.val}/5`}
          </span>
        </div>
      ))}
    </div>
  );
}
