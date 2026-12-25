import { useState } from 'react';
import type { AuthUser, RankingsData } from '../types';
import { GTourSection } from './GTourSection';
import { IndoorNav } from './IndoorNav';
import { TglLeague } from './TglLeague';

export interface IndoorSectionProps {
  data: RankingsData;
  currentUser: AuthUser | null;
  onOpenAuth: (mode: 'login' | 'register') => void;
}

export function IndoorSection(props: IndoorSectionProps) {
  const [league, setLeague] = useState<'golfzon' | 'tgl'>('golfzon');

  return (
    <section className="space-y-4 sm:space-y-5">
      <h1 className="text-xl font-extrabold text-[#0E3B2B] sm:text-2xl">室内模拟</h1>
      <IndoorNav active={league} onChange={setLeague} />
      {league === 'golfzon' ? (
        <GTourSection data={props.data} currentUser={props.currentUser} />
      ) : (
        <TglLeague {...props} />
      )}
    </section>
  );
}
