import { useState } from 'react';
import type { AuthUser, RankingsData } from '../types';
import { GTourSection } from './GTourSection';
import { IndoorNav } from './IndoorNav';
import { TglLeague } from './TglLeague';

export interface IndoorSectionProps {
  onNavigate?: (id: string) => void;
  data: RankingsData;
  currentUser: AuthUser | null;
  onOpenAuth: (mode: 'login' | 'register') => void;
}

export function IndoorSection(props: IndoorSectionProps) {
  const [league, setLeague] = useState<'golfzon' | 'tgl'>('golfzon');

  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between gap-1">
        <h1 className="text-xl font-extrabold text-[#0E3B2B] sm:text-2xl">室内模拟</h1>
        {props.onNavigate && (
          <div className="flex gap-1 text-xs font-bold text-[#0E3B2B]">
            <button
              type="button"
              className="min-h-10 rounded-lg bg-white px-2"
              onClick={() => props.onNavigate?.('following')}
            >
              我的关注
            </button>
            <button
              type="button"
              className="min-h-10 rounded-lg bg-white px-2"
              onClick={() => props.onNavigate?.('watch')}
            >
              观赛中心
            </button>
          </div>
        )}
      </div>
      <IndoorNav active={league} onChange={setLeague} />
      {league === 'golfzon' ? <GTourSection {...props} /> : <TglLeague {...props} />}
    </section>
  );
}
