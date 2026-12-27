import { useCallback, useRef, useState } from 'react';
import type { AuthUser } from '../types';
import { useFollows } from './FollowProvider';
import type { RankingsData } from '../types';
import { directoryFor, recordText, playerKey } from '../services/tourDirectory';
import {
  resolvePlayerProfile,
  type PlayerLookupInput,
  type ResolvedPlayerProfile,
} from '../services/playerProfileService';
import { PlayerProfileModal } from './PlayerProfileModal';

export const COUNTRY_FLAG: Record<string, string> = {
  USA: '🇺🇸',
  NIR: '🇬🇧',
  ENG: '🏴󠁧󠁢󠁥󠁮󠁧󠁿',
  SCO: '🏴󠁧󠁢󠁳󠁣󠁴󠁿',
  WAL: '🏴󠁧󠁢󠁷󠁬󠁳󠁿',
  IRL: '🇮🇪',
  ESP: '🇪🇸',
  NOR: '🇳🇴',
  SWE: '🇸🇪',
  KOR: '🇰🇷',
  THA: '🇹🇭',
  JPN: '🇯🇵',
  CHN: '🇨🇳',
  AUS: '🇦🇺',
  CAN: '🇨🇦',
  MEX: '🇲🇽',
  RSA: '🇿🇦',
  CHI: '🇨🇱',
  AUT: '🇦🇹',
  FRA: '🇫🇷',
  GER: '🇩🇪',
  ITA: '🇮🇹',
  DEN: '🇩🇰',
  NZL: '🇳🇿',
  ARG: '🇦🇷',
  COL: '🇨🇴',
  BEL: '🇧🇪',
  NED: '🇳🇱',
  TPE: '🇹🇼',
  MAS: '🇲🇾',
  IND: '🇮🇳',
  VEN: '🇻🇪',
  FIN: '🇫🇮',
  POL: '🇵🇱',
  PHI: '🇵🇭',
  SUI: '🇨🇭',
  PUR: '🇵🇷',
  ZIM: '🇿🇼',
  PAR: '🇵🇾',
  CZE: '🇨🇿',
};

export function usePlayerCard(currentUser: AuthUser | null, data: RankingsData) {
  const { keys: favoriteKeys, busy: favoriteBusyKey, loading, toggle } = useFollows();
  const handleToggleFavorite = (playerName: string, label?: string, e?: React.MouseEvent) => {
    e?.stopPropagation();
    toggle(playerKey(playerName), label || playerName);
  };
  const [selectedName, setSelectedName] = useState('');
  // Interactive Player Profile Modal (click ANY player across World Rankings, Tour Standings, Live & Full Leaderboards!)
  const [playerModalOpen, setPlayerModalOpen] = useState(false);
  const [playerModalLoading, setPlayerModalLoading] = useState(false);
  const [activePlayerProfile, setActivePlayerProfile] = useState<ResolvedPlayerProfile | null>(null);
  const [activePlayerFlag, setActivePlayerFlag] = useState('⛳');

  const request = useRef(0);
  const close = useCallback(() => {
    request.current++;
    setPlayerModalOpen(false);
  }, []);
  const handleOpenPlayerProfile = useCallback(async (input: PlayerLookupInput) => {
    const id = ++request.current;
    setSelectedName(input.name);
    setPlayerModalOpen(true);
    setPlayerModalLoading(true);
    setActivePlayerFlag(COUNTRY_FLAG[(input.country || '').toUpperCase()] || '⛳');
    setActivePlayerProfile(null);
    try {
      const resolved = await resolvePlayerProfile(input);
      if (id !== request.current) return;
      setActivePlayerProfile(resolved);
      if (resolved.country) {
        setActivePlayerFlag(COUNTRY_FLAG[resolved.country] || '⛳');
      }
    } finally {
      if (id === request.current) setPlayerModalLoading(false);
    }
  }, []);

  const playerCard = (
    <>
      <PlayerProfileModal
        isOpen={playerModalOpen}
        loading={playerModalLoading}
        profile={activePlayerProfile}
        countryFlag={activePlayerFlag}
        recentResults={
          selectedName
            ? directoryFor(data)
                .map.get(playerKey(selectedName))
                ?.records.slice(0, 4)
                .map((r) => recordText(r))
            : undefined
        }
        favoriteDisabled={!!favoriteBusyKey || loading}
        isFavorited={activePlayerProfile ? favoriteKeys.has(playerKey(selectedName)) : false}
        onToggleFavorite={
          activePlayerProfile
            ? () => {
                if (!currentUser) close();
                void handleToggleFavorite(
                  selectedName,
                  activePlayerProfile.nameZh
                    ? `${activePlayerProfile.nameZh} (${activePlayerProfile.nameEn})`
                    : activePlayerProfile.nameEn,
                );
              }
            : undefined
        }
        onClose={close}
      />
    </>
  );

  return {
    playerCard,
    playerModalOpen,
    handleOpenPlayerProfile,
    favoriteKeys,
    favoriteBusyKey,
    handleToggleFavorite,
  };
}
