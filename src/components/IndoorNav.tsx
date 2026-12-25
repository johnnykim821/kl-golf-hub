import { useState } from 'react';
import { ChevronRight, Flag, Trophy } from 'lucide-react';

export function IndoorNav({
  active,
  onChange,
}: {
  active: 'golfzon' | 'tgl';
  onChange: (next: 'golfzon' | 'tgl') => void;
}) {
  const items = [
    {
      id: 'golfzon' as const,
      title: 'GOLFZON',
      subtitle: 'GTOUR · WGTOUR · CHINA OPEN',
      Icon: Flag,
    },
    {
      id: 'tgl' as const,
      title: 'TGL',
      subtitle: '男子 TGL · 女子 WTGL',
      Icon: Trophy,
    },
  ];

  return (
    <nav aria-label="室内模拟主导航" className="grid grid-cols-2 gap-2.5 sm:gap-4">
      {items.map(({ id, title, subtitle, Icon }) => {
        const isActive = active === id;
        return (
          <button
            key={id}
            type="button"
            aria-pressed={isActive}
            onClick={() => onChange(id)}
            className={`cursor-pointer flex min-w-0 flex-col items-start justify-between rounded-2xl border p-3 text-left sm:p-5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5C16C] focus-visible:ring-offset-2 ${
              isActive
                ? 'border-[#0E3B2B] bg-[#0E3B2B] text-white shadow-sm'
                : 'border-[#0E3B2B]/15 bg-white text-[#0E3B2B] hover:border-[#0E3B2B]/35 hover:bg-[#0E3B2B]/[0.02]'
            }`}
          >
            <div className="mb-2.5 flex w-full items-center justify-between gap-2 sm:mb-3">
              <span
                className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl sm:h-10 sm:w-10 ${
                  isActive
                    ? 'bg-[#E5C16C] text-[#0E3B2B]'
                    : 'bg-[#0E3B2B]/8 text-[#0E3B2B]'
                }`}
              >
                <Icon className="h-4 w-4 sm:h-5 sm:w-5" aria-hidden="true" />
              </span>
              <span
                className={`h-2 w-2 shrink-0 rounded-full ${
                  isActive ? 'bg-[#E5C16C]' : 'bg-transparent'
                }`}
                aria-hidden="true"
              />
            </div>
            <div className="min-w-0 w-full">
              <div
                className={`break-words text-sm font-bold tracking-wide sm:text-lg ${
                  isActive ? 'text-[#E5C16C]' : 'text-[#0E3B2B]'
                }`}
              >
                {title}
              </div>
              <div
                className={`mt-0.5 text-balance [word-break:keep-all] text-[11px] leading-snug sm:mt-1 sm:text-xs ${
                  isActive ? 'text-white/85' : 'text-[#0E3B2B]/65'
                }`}
              >
                {subtitle}
              </div>
            </div>
          </button>
        );
      })}
    </nav>
  );
}

function PlayerAvatar({ name, photo }: { name: string; photo: string | null }) {
  const [failed, setFailed] = useState(false);
  const initial = name.trim().charAt(0).toUpperCase() || '?';

  if (!photo || failed) {
    return (
      <span
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#0E3B2B]/10 text-xs font-semibold text-[#0E3B2B]"
        aria-hidden="true"
      >
        {initial}
      </span>
    );
  }

  return (
    <img
      src={photo}
      alt=""
      loading="lazy"
      onError={() => setFailed(true)}
      className="h-9 w-9 shrink-0 rounded-full border border-[#0E3B2B]/10 object-cover"
    />
  );
}

export function RosterCard({
  code,
  name,
  players,
  onPlayer,
}: {
  code: string;
  name: string;
  players: { name: string; photo: string | null; flag: string; detail: string }[];
  onPlayer: (index: number) => void;
}) {
  return (
    <section aria-label={name} className="h-full w-full min-w-0 rounded-2xl border border-[#0E3B2B]/15 bg-white shadow-xs">
      <header className="flex items-center justify-between gap-2 border-b border-[#0E3B2B]/10 px-4 py-3">
        <h2 className="min-w-0 break-words text-sm font-semibold text-[#0E3B2B]">
          {name}
        </h2>
        <span className="shrink-0 rounded-md bg-[#0E3B2B]/8 px-2 py-0.5 text-xs font-bold tracking-wider text-[#0E3B2B]">
          {code}
        </span>
      </header>

      <ul className="divide-y divide-[#0E3B2B]/10">
        {players.map((player, index) => (
          <li key={`${player.name}-${index}`}>
            <button
              type="button"
              aria-haspopup="dialog"
              aria-label={player.name}
              onClick={() => onPlayer(index)}
              className="group flex w-full cursor-pointer items-center gap-3 px-4 py-2.5 text-left transition-colors hover:bg-[#0E3B2B]/[0.03] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#0E3B2B]"
            >
              <PlayerAvatar
                key={player.photo ?? 'no-photo'}
                name={player.name}
                photo={player.photo}
              />

              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
                  <span className="break-words text-sm font-medium leading-snug text-[#0E3B2B]">
                    {player.name}
                  </span>
                  <span className="shrink-0 text-xs" aria-hidden="true">
                    {player.flag}
                  </span>
                </div>
                <p className="mt-0.5 break-words text-xs leading-snug text-[#0E3B2B]/65">
                  {player.detail}
                </p>
              </div>

              <ChevronRight
                className="h-4 w-4 shrink-0 text-[#0E3B2B]/40 transition-transform group-hover:translate-x-0.5 group-hover:text-[#0E3B2B]"
                aria-hidden="true"
              />
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
