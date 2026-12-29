import { useViewed } from '../hooks/useNotices';
import { ChannelTabs } from './ChannelControls';
import { useState, type ReactNode } from 'react';
import { ChevronRight } from 'lucide-react';

export function IndoorNav({
  active,
  onChange,
}: {
  active: 'golfzon' | 'tgl';
  onChange: (next: 'golfzon' | 'tgl') => void;
}) {
  useViewed('rankings.gtour.' + active);
  return (
    <ChannelTabs
      label="室内模拟主导航" notices="rankings.gtour"
      items={
        [
          ['golfzon', 'GOLFZON'],
          ['tgl', 'TGL / WTGL'],
        ] as const
      }
      value={active}
      onChange={onChange}
    />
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
  action,
  players,
  onPlayer,
}: {
  code: string;
  name: string;
  action?: ReactNode;
  players: { name: string; photo: string | null; flag: string; detail: string }[];
  onPlayer: (index: number) => void;
}) {
  return (
    <section
      aria-label={name}
      className="h-full w-full min-w-0 rounded-2xl border border-[#0E3B2B]/15 bg-white shadow-xs"
    >
      <header className="flex items-center justify-between gap-2 border-b border-[#0E3B2B]/10 px-4 py-3">
        <h2 className="min-w-0 break-words text-sm font-semibold text-[#0E3B2B]">
          {name}
          <span className="ml-1 inline-block rounded-md bg-[#0E3B2B]/8 px-2 py-0.5 text-xs font-bold tracking-wider">
            {code}
          </span>
        </h2>
        {action}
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
              <PlayerAvatar key={player.photo ?? 'no-photo'} name={player.name} photo={player.photo} />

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
