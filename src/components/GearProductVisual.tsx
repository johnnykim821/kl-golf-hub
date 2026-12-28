import { useId, useState } from 'react';
import type { CatalogClub } from '../data/gearEncyclopediaClubs';
import type { ShaftProductEntry } from '../data/gearEncyclopediaShafts';
import type { ShoeProductEntry } from '../data/gearEncyclopediaShoes';
import { SHOE_SOLE_META } from '../data/gearEncyclopediaShoes';
import type { TechProductEntry } from '../data/gearEncyclopediaTech';
import { TECH_CATEGORY_META } from '../data/gearEncyclopediaTech';
import gearCatalogImagesJson from '../data/gearCatalogImages.json';
import gearModelImagesJson from '../data/gearModelImages.json';

const GEAR_CATALOG_IMAGES = gearCatalogImagesJson as Record<string, string>;
const GEAR_MODEL_IMAGES = gearModelImagesJson as Record<string, string>;

function resolveAssetUrl(raw?: string): string | null {
  if (!raw) return null;
  if (raw.startsWith('http://') || raw.startsWith('https://')) return raw;
  return `${import.meta.env.BASE_URL}${raw.replace(/^\/+/, '')}`;
}

interface ClubVisualProps {
  club: CatalogClub;
  compact?: boolean;
}

export function ClubProductVisual({ club, compact = false }: ClubVisualProps) {
  const uid = useId().replace(/:/g, '');
  const [failedId, setFailedId] = useState<string | null>(null);
  const { primary, secondary, accent, faceAccent, badgeText } = club.visualTheme;
  const resolvedFace = faceAccent || accent;

  const photoPath = club.imageUrl || GEAR_CATALOG_IMAGES[club.id] || GEAR_MODEL_IMAGES[club.id];
  const photoUrl = resolveAssetUrl(photoPath);

  if (photoUrl && failedId !== club.id) {
    const photoBadge = (club.generationLabel || badgeText).replace(/\s*·\s*示意图$/, '');
    return (
      <div
        className={`relative w-full overflow-hidden rounded-xl border border-slate-200/90 bg-gradient-to-b from-white via-white to-slate-50 ${
          compact ? 'h-44' : 'h-60 sm:h-72'
        }`}
      >
        <img
          src={photoUrl}
          alt={club.name}
          loading="lazy"
          onError={() => setFailedId(club.id)}
          className="h-full w-full object-contain p-2 transition duration-300 group-hover:scale-[1.03]"
        />
        <span className="absolute left-2.5 top-2.5 rounded-md bg-slate-900/90 px-2 py-0.5 text-[10px] font-bold tracking-wide text-white">
          {photoBadge}
        </span>
        <span className="absolute right-2.5 top-2.5 rounded-full bg-emerald-800/90 px-2.5 py-0.5 text-[11px] font-extrabold text-white shadow-xs">
          {club.year ?? "型号档案"}
        </span>
      </div>
    );
  }

  return (
    <div
      className={`relative w-full overflow-hidden rounded-xl border border-slate-200/80 ${
        compact ? 'h-44' : 'h-60 sm:h-72'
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
            <path d="M 38 110 L 14 26 L 26 22 L 50 105 Z" fill="#1E293B" stroke="#94A3B8" strokeWidth="1.2" />
            <path
              d="M 46 95 C 46 52, 92 22, 146 26 C 194 29, 224 62, 218 100 C 213 130, 174 144, 126 142 C 80 140, 46 125, 46 95 Z"
              fill={secondary}
              stroke="#ffffff"
              strokeOpacity="0.28"
              strokeWidth="1.5"
            />
            <path
              d="M 56 92 C 58 58, 98 31, 144 34 C 186 37, 212 65, 207 96 C 202 121, 168 134, 126 132 C 84 130, 54 116, 56 92 Z"
              fill={`url(#carbon-${uid})`}
            />
            <path
              d="M 56 92 C 58 58, 98 31, 144 34 C 186 37, 212 65, 207 96 C 202 121, 168 134, 126 132 C 84 130, 54 116, 56 92 Z"
              fill={`url(#gloss-${uid})`}
            />
            <path d="M 52 108 C 80 131, 152 138, 198 122" fill="none" stroke={resolvedFace} strokeWidth="6" strokeLinecap="round" />
            <rect x="136" y="108" width="22" height="8" rx="3" fill={accent} />
          </g>
        )}

        {(club.category === 'fairway' || club.category === 'hybrid') && (
          <g transform="translate(92, 30)">
            <path d="M 38 98 L 16 20 L 27 17 L 49 94 Z" fill="#1E293B" stroke="#94A3B8" strokeWidth="1.2" />
            <path
              d="M 48 86 C 50 54, 88 32, 134 34 C 176 36, 200 62, 194 92 C 188 116, 154 128, 114 126 C 74 124, 46 110, 48 86 Z"
              fill={secondary}
              stroke="#ffffff"
              strokeOpacity="0.28"
              strokeWidth="1.5"
            />
            <path d="M 56 102 C 84 119, 146 123, 182 108" fill="none" stroke={resolvedFace} strokeWidth="5" strokeLinecap="round" />
          </g>
        )}

        {(club.category === 'iron' || club.category === 'wedge') && (
          <g transform="translate(94, 24)">
            <path d="M 38 112 L 18 18 L 28 16 L 50 108 Z" fill={`url(#steel-${uid})`} />
            <path
              d="M 44 106 L 76 62 C 88 48, 108 42, 136 44 L 166 48 C 180 51, 186 64, 182 82 L 172 116 C 166 130, 148 136, 118 134 L 58 128 C 44 126, 38 116, 44 106 Z"
              fill={`url(#steel-${uid})`}
              stroke="#ffffff"
              strokeOpacity="0.45"
              strokeWidth="1.4"
            />
            <path d="M 86 104 L 150 96" stroke={accent} strokeWidth="4.5" strokeLinecap="round" />
          </g>
        )}

        {club.category === 'putter' && (
          <g transform="translate(88, 28)">
            <path d="M 102 74 L 96 10 L 106 10 L 112 74 Z" fill={`url(#steel-${uid})`} />
            <path
              d="M 44 68 L 178 68 C 184 68, 188 74, 186 82 L 176 116 C 170 128, 154 132, 144 124 L 136 106 L 86 106 L 78 124 C 68 132, 52 128, 46 116 L 36 82 C 34 74, 38 68, 44 68 Z"
              fill={secondary}
              stroke="#ffffff"
              strokeOpacity="0.35"
              strokeWidth="1.6"
            />
            <rect x="52" y="64" width="118" height="7" rx="2" fill={accent} />
            <line x1="111" y1="74" x2="111" y2="104" stroke="#ffffff" strokeWidth="3.5" strokeLinecap="round" />
          </g>
        )}

        <g transform="translate(14, 146)">
          <rect x="0" y="0" width="150" height="22" rx="6" fill="#000000" fillOpacity="0.52" />
          <text x="10" y="15" fill="#F8FAFC" fontSize="10.5" fontWeight="700" letterSpacing="0.5">
            {badgeText}
          </text>
        </g>
      </svg>

      <span className="absolute right-2.5 top-2.5 rounded-full bg-black/70 px-2.5 py-0.5 text-[11px] font-bold text-white">
        {club.year ?? "型号档案"}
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
  const [failedId, setFailedId] = useState<string | null>(null);
  const { base, stripe, accent, label } = shaft.visualTheme;

  const photoPath = shaft.imageUrl || GEAR_CATALOG_IMAGES[shaft.id];
  const photoUrl = resolveAssetUrl(photoPath);

  if (photoUrl && failedId !== shaft.id) {
    return (
      <div
        className={`relative w-full overflow-hidden rounded-xl border border-slate-200/90 bg-gradient-to-b from-white via-white to-slate-50 ${
          compact ? 'h-40' : 'h-56 sm:h-64'
        }`}
      >
        <img
          src={photoUrl}
          alt={shaft.name}
          loading="lazy"
          onError={() => setFailedId(shaft.id)}
          className="h-full w-full object-contain p-2 transition duration-300 group-hover:scale-[1.03]"
        />
        <span className="absolute left-2.5 top-2.5 rounded-md bg-slate-900/90 px-2 py-0.5 text-[10px] font-bold tracking-wide text-white">
          {label}
        </span>
        <span className="absolute right-2.5 top-2.5 rounded-full bg-sky-900/90 px-2.5 py-0.5 text-[11px] font-extrabold text-white shadow-xs">
          {shaft.year}
        </span>
      </div>
    );
  }

  return (
    <div
      className={`relative w-full overflow-hidden rounded-xl border border-slate-200/80 ${
        compact ? 'h-40' : 'h-56 sm:h-64'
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

        <g transform="translate(0, 6)">
          <polygon points="18,52 66,53 66,85 18,86" fill="#0F172A" />
          <polygon points="66,53 340,61 340,77 66,85" fill={base} />
          <polygon points="104,54 128,55 122,83 98,84" fill={stripe} />
          <polygon points="134,55 144,55 138,83 128,83" fill={accent} />
          <polygon points="244,58 260,59 256,79 240,80" fill={stripe} fillOpacity="0.85" />
          <polygon points="266,59 273,59 270,79 263,79" fill={accent} />
          <polygon points="326,61 344,61 344,77 326,77" fill="#334155" />
          <rect x="334" y="61" width="4" height="16" fill={accent} />
          <polygon points="18,52 344,61 344,77 18,86" fill={`url(#cyl-${uid})`} />
          <text x="156" y="72" fill="#FFFFFF" fontSize="11" fontWeight="900" letterSpacing="1.1">
            {label}
          </text>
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

        <g transform="translate(14, 118)">
          <rect x="0" y="0" width="166" height="21" rx="6" fill="#000000" fillOpacity="0.52" />
          <text x="9" y="14" fill="#F8FAFC" fontSize="10" fontWeight="700">
            {label} · TORQUE {shaft.torque.split(' ')[0]}
          </text>
        </g>
      </svg>

      <span className="absolute right-2.5 top-2.5 rounded-full bg-black/70 px-2.5 py-0.5 text-[11px] font-bold text-white">
        {shaft.year}
      </span>
    </div>
  );
}

interface ShoeVisualProps {
  shoe: ShoeProductEntry;
  compact?: boolean;
}

export function ShoeProductVisual({ shoe, compact = false }: ShoeVisualProps) {
  const [failedId, setFailedId] = useState<string | null>(null);
  const photoPath = shoe.imageUrl || GEAR_CATALOG_IMAGES[shoe.id];
  const photoUrl = resolveAssetUrl(photoPath);
  const soleLabel = SHOE_SOLE_META[shoe.soleType].short;

  if (photoUrl && failedId !== shoe.id) {
    return (
      <div
        className={`relative w-full overflow-hidden rounded-xl border border-slate-200/90 bg-gradient-to-b from-white via-white to-slate-50 ${
          compact ? 'h-44' : 'h-60 sm:h-72'
        }`}
      >
        <img
          src={photoUrl}
          alt={shoe.name}
          loading="lazy"
          onError={() => setFailedId(shoe.id)}
          className="h-full w-full object-contain p-2.5 transition duration-300 group-hover:scale-[1.03]"
        />
        <span
          className={`absolute left-2.5 top-2.5 rounded-md px-2 py-0.5 text-[10px] font-bold tracking-wide text-white ${
            shoe.soleType === 'spiked' ? 'bg-slate-900/90' : 'bg-emerald-700/95'
          }`}
        >
          {soleLabel}
        </span>
        <span className="absolute right-2.5 top-2.5 rounded-full bg-slate-900/80 px-2.5 py-0.5 text-[11px] font-extrabold text-white shadow-xs">
          {shoe.year}
        </span>
      </div>
    );
  }

  return (
    <div
      className={`relative flex w-full flex-col items-center justify-center overflow-hidden rounded-xl border border-slate-200/80 p-4 text-center text-white ${
        compact ? 'h-44' : 'h-60 sm:h-72'
      }`}
      style={{
        background: `linear-gradient(135deg, #0F172A 0%, ${shoe.accentColor} 100%)`,
      }}
    >
      <span className="text-3xl">👟</span>
      <span className="mt-2 text-xs font-black tracking-wider">{shoe.brand}</span>
      <span className="mt-1 text-[11px] text-white/80">{soleLabel} · {shoe.year}</span>
    </div>
  );
}

interface TechVisualProps {
  tech: TechProductEntry;
  compact?: boolean;
}

export function TechProductVisual({ tech, compact = false }: TechVisualProps) {
  const [failedId, setFailedId] = useState<string | null>(null);
  const photoPath = tech.imageUrl || GEAR_CATALOG_IMAGES[tech.id];
  const photoUrl = resolveAssetUrl(photoPath);
  const catMeta = TECH_CATEGORY_META[tech.category];

  if (photoUrl && failedId !== tech.id) {
    return (
      <div
        className={`relative w-full overflow-hidden rounded-xl border border-slate-200/90 bg-gradient-to-b from-white via-white to-slate-50 ${
          compact ? 'h-44' : 'h-60 sm:h-72'
        }`}
      >
        <img
          src={photoUrl}
          alt={tech.name}
          loading="lazy"
          onError={() => setFailedId(tech.id)}
          className="h-full w-full object-contain p-2.5 transition duration-300 group-hover:scale-[1.03]"
        />
        <span className="absolute left-2.5 top-2.5 rounded-md bg-indigo-900/90 px-2 py-0.5 text-[10px] font-bold tracking-wide text-white">
          {catMeta.icon} {catMeta.short}
        </span>
        <span className="absolute right-2.5 top-2.5 rounded-full bg-slate-900/80 px-2.5 py-0.5 text-[11px] font-extrabold text-white shadow-xs">
          {tech.year}
        </span>
      </div>
    );
  }

  return (
    <div
      className={`relative flex w-full flex-col items-center justify-center overflow-hidden rounded-xl border border-slate-200/80 p-4 text-center text-white ${
        compact ? 'h-44' : 'h-60 sm:h-72'
      }`}
      style={{
        background: `linear-gradient(135deg, #0F172A 0%, ${tech.accentColor} 100%)`,
      }}
    >
      <span className="text-3xl">{catMeta.icon}</span>
      <span className="mt-2 text-xs font-black tracking-wider">{tech.brand}</span>
      <span className="mt-1 text-[11px] text-white/80">
        {catMeta.short} · {tech.year}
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
