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
    <section aria-label="室内模拟" className="space-y-3">
      <IndoorNav active={league} onChange={setLeague} />
      {league === 'golfzon' ? <GTourSection {...props} /> : <TglLeague {...props} />}
    </section>
  );
}
