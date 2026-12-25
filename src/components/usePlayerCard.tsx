import { useCallback, useEffect, useRef, useState } from 'react';
import type { AuthUser } from '../types';
import { fetchMyFavoritePlayers, normalizeFavoritePlayerKey, toggleFavoritePlayer } from '../services/golfBackend';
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

export function usePlayerCard(currentUser: AuthUser | null, onOpenAuth: (mode: 'login' | 'register') => void) {
  // Account favorite pro players (unlimited per account, cloud-synced + local fallback)
  const [favoriteKeys, setFavoriteKeys] = useState<Set<string>>(() => new Set());
  const [favoriteBusyKey, setFavoriteBusyKey] = useState<string | null>(null);
  const [favoriteToast, setFavoriteToast] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void fetchMyFavoritePlayers(currentUser).then((keys) => {
      if (active) setFavoriteKeys(new Set(keys));
    });
    return () => {
      active = false;
    };
  }, [currentUser]);

  const flashFavoriteToast = useCallback((msg: string) => {
    setFavoriteToast(msg);
    window.setTimeout(() => {
      setFavoriteToast((prev) => (prev === msg ? null : prev));
    }, 2600);
  }, []);

  const handleToggleFavorite = useCallback(
    async (playerName: string, displayLabel?: string, e?: React.MouseEvent) => {
      e?.stopPropagation();
      if (!currentUser) {
        flashFavoriteToast('请先登录账号，即可不限个数关注喜欢的球星！');
        onOpenAuth('login');
        return;
      }
      const key = normalizeFavoritePlayerKey(playerName);
      if (!key) return;

      // Optimistic toggle for snappy feel
      const wasFav = favoriteKeys.has(key);
      setFavoriteKeys((prev) => {
        const next = new Set(prev);
        if (wasFav) next.delete(key);
        else next.add(key);
        return next;
      });
      setFavoriteBusyKey(key);
      try {
        const res = await toggleFavoritePlayer({ currentUser, playerName });
        setFavoriteKeys(new Set(res.favorites));
        const label = displayLabel || playerName;
        if (res.action === 'added') {
          flashFavoriteToast(
            res.scope === 'local'
              ? `❤️ 已关注 ${label}（本机已保存，多设备同步请执行 upgrade_favorites.sql）`
              : `❤️ 已关注 ${label}！`,
          );
        } else {
          flashFavoriteToast(`已取消关注 ${label}`);
        }
      } catch (err) {
        // Revert optimistic toggle on error
        setFavoriteKeys((prev) => {
          const next = new Set(prev);
          if (wasFav) next.add(key);
          else next.delete(key);
          return next;
        });
        flashFavoriteToast(`⚠️ ${err instanceof Error ? err.message : '关注操作失败'}`);
      } finally {
        setFavoriteBusyKey(null);
      }
    },
    [currentUser, favoriteKeys, flashFavoriteToast, onOpenAuth],
  );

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
        isFavorited={
          activePlayerProfile
            ? favoriteKeys.has(normalizeFavoritePlayerKey(activePlayerProfile.nameEn))
            : false
        }
        onToggleFavorite={
          activePlayerProfile
            ? () => {
                if (!currentUser) close();
                void handleToggleFavorite(
                  activePlayerProfile.nameEn,
                  activePlayerProfile.nameZh
                    ? `${activePlayerProfile.nameZh} (${activePlayerProfile.nameEn})`
                    : activePlayerProfile.nameEn,
                );
              }
            : undefined
        }
        onClose={close}
      />
      {favoriteToast && (
        <div role="status" className="pointer-events-none fixed bottom-5 left-1/2 z-[70] w-max max-w-[90vw] -translate-x-1/2 rounded-xl border border-[#C59B42]/55 bg-[#FAF7EE] px-4 py-2 text-xs font-bold text-[#0E3B2B] shadow-md">
          {favoriteToast}
        </div>
      )}
    </>
  );

  return { playerCard, playerModalOpen, handleOpenPlayerProfile, favoriteKeys, favoriteBusyKey, handleToggleFavorite };
}
