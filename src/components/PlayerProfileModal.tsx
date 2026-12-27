import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Award, Briefcase, Flame, Heart, Loader2, Sparkles, Trophy, User } from 'lucide-react';
import { PLAYER_PROFILES_UPDATED_AT, type ResolvedPlayerProfile } from '../services/playerProfileService';
import { acquireDesktopScrollLock } from '../utils/scrollLock';

interface PlayerProfileModalProps {
  isOpen: boolean;
  loading: boolean;
  profile: ResolvedPlayerProfile | null;
  countryFlag: string;
  recentResults?: string[];
  favoriteDisabled?: boolean;
  isFavorited?: boolean;
  onToggleFavorite?: () => void;
  onClose: () => void;
}

export function PlayerProfileModal({
  isOpen,
  loading,
  profile,
  countryFlag,
  recentResults,
  favoriteDisabled,
  isFavorited = false,
  onToggleFavorite,
  onClose,
}: PlayerProfileModalProps) {
  const [imgStage, setImgStage] = useState<'primary' | 'fallback' | 'none'>('primary');
  const backdropRef = useRef<HTMLDivElement | null>(null);
  const scrollBodyRef = useRef<HTMLDivElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    setImgStage('primary');
    if (scrollBodyRef.current) {
      scrollBodyRef.current.scrollTop = 0;
    }
  }, [profile?.nameEn, profile?.photoUrl, isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const releaseScrollLock = acquireDesktopScrollLock();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseRef.current();
    };
    const onBackdropTouchMove = (e: TouchEvent) => {
      // Block background scroll on iOS only when dragging outside the scrollable card body
      if (scrollBodyRef.current && scrollBodyRef.current.contains(e.target as Node)) {
        return;
      }
      e.preventDefault();
    };

    const backdropEl = backdropRef.current;
    window.addEventListener('keydown', onKeyDown);
    backdropEl?.addEventListener('touchmove', onBackdropTouchMove, { passive: false });
    return () => {
      releaseScrollLock();
      window.removeEventListener('keydown', onKeyDown);
      backdropEl?.removeEventListener('touchmove', onBackdropTouchMove);
    };
  }, [isOpen]);

  if (!isOpen || typeof document === 'undefined') return null;

  const activePhotoSrc =
    imgStage === 'primary'
      ? profile?.photoUrl || null
      : imgStage === 'fallback'
        ? profile?.fallbackPhotoUrl || null
        : null;

  const initials = (profile?.nameEn || 'G')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() || '')
    .join('');

  return createPortal(
    <div
      ref={backdropRef}
      className="fixed top-0 left-0 z-[60] box-border flex h-[100dvh] w-full items-center justify-center overscroll-contain bg-black/65 p-3 sm:p-4 sm:backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={profile?.nameEn || '职业球星档案'}
        className="flex max-h-[86dvh] w-full max-w-xl min-w-0 flex-col overflow-hidden rounded-2xl border border-[#C59B42]/60 bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Augusta Broadcast Banner */}
        <div className="relative bg-gradient-to-br from-[#0E3B2B] via-[#14533C] to-[#082218] px-4 pt-4 pb-5 text-white sm:px-5">
          {/* Top bar with Rank Badge & Top-Right Close Button (no X icon) */}
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1 rounded-full bg-[#C59B42] px-2.5 py-0.5 text-[10px] font-extrabold text-[#0E3B2B]">
              <User className="h-3 w-3" />
              {profile?.rankBadge || '职业球星档案'}
            </span>
            <div className="flex shrink-0 items-center gap-2">
              {onToggleFavorite && profile && (
                <button
                  type="button"
                  disabled={favoriteDisabled}
                  aria-pressed={isFavorited}
                  onClick={onToggleFavorite}
                  className={`cursor-pointer inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-extrabold transition ${
                    isFavorited
                      ? 'border-[#E5C16C] bg-[#FAF2DC] text-[#7A5913]'
                      : 'border-white/25 bg-white/10 text-white hover:bg-white/20'
                  }`}
                >
                  <Heart
                    className={`h-3.5 w-3.5 ${
                      isFavorited ? 'fill-rose-500 text-rose-500' : 'text-white'
                    }`}
                  />
                  {isFavorited ? '已关注' : '关注'}
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="cursor-pointer shrink-0 rounded-lg bg-[#C59B42] px-3.5 py-1.5 text-xs font-extrabold text-[#0E3B2B] shadow-xs transition hover:bg-[#D8B25C]"
              >
                关闭
              </button>
            </div>
          </div>

          {loading ? (
            <div className="flex flex-col items-center justify-center gap-2.5 py-10 text-xs text-[#CFE2D7]">
              <Loader2 className="h-6 w-6 animate-spin text-[#E5C16C]" />
              <span>正在拉取球星头像与官方档案...</span>
            </div>
          ) : profile ? (
            <div className="mt-4 flex items-end gap-4">
              {/* Player Portrait Photo Pedestal */}
              <div className="relative h-24 w-24 shrink-0 overflow-hidden rounded-2xl border-2 border-[#E5C16C]/75 bg-gradient-to-b from-[#1B6649] via-[#114431] to-[#0A2B1F] shadow-lg sm:h-28 sm:w-28">
                {activePhotoSrc ? (
                  <img
                    src={activePhotoSrc}
                    alt={profile.nameEn}
                    onError={() => {
                      if (imgStage === 'primary' && profile.fallbackPhotoUrl) {
                        setImgStage('fallback');
                      } else {
                        setImgStage('none');
                      }
                    }}
                    className="h-full w-full object-cover object-top"
                  />
                ) : (
                  <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-[#14533C] to-[#0A291E] text-center">
                    <span className="text-2xl leading-none">{countryFlag}</span>
                    <span className="font-mono-num mt-1 text-base font-extrabold text-[#E5C16C]">
                      {initials}
                    </span>
                  </div>
                )}
              </div>

              {/* Player Identity */}
              <div className="min-w-0 flex-1 pb-0.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-lg leading-none">{countryFlag}</span>
                  <span className="rounded bg-white/15 px-1.5 py-0.5 text-[10px] font-bold text-[#FDE68A]">
                    {profile.countryZh}
                  </span>
                  <span className="rounded bg-black/25 px-1.5 py-0.5 text-[10px] font-semibold text-[#CBE0D4]">
                    {profile.tour}
                  </span>
                </div>
                <h3 className="mt-1.5 break-words text-base font-extrabold text-white sm:text-xl">
                  {profile.nameZh ? `${profile.nameZh}` : profile.nameEn}
                </h3>
                {profile.nameZh && (
                  <div className="break-words text-xs font-semibold text-[#CFE2D7]">{profile.nameEn}</div>
                )}
                {profile.tags.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1">
                    {profile.tags.map((tag) => (
                      <span
                        key={tag}
                        className="rounded-full border border-[#E5C16C]/35 bg-black/25 px-2 py-0.5 text-[10px] font-bold text-[#FDE68A]"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ) : null}
        </div>

        {/* Scrollable Details Body */}
        {!loading && profile && (
          <div
            ref={scrollBodyRef}
            className="min-w-0 flex-1 space-y-4 overflow-y-auto overscroll-contain p-4 sm:p-5"
          >
            {/* Quick Bio Fact Grid */}
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              <div className="rounded-xl border border-[#14533C]/12 bg-[#FAF8F2] p-2.5 text-center">
                <div className="text-[10px] font-semibold text-[#64786D]">年龄 / 生日</div>
                <div className="font-mono-num mt-0.5 text-xs font-extrabold text-[#0E3B2B]">
                  {profile.age ? `${profile.age} 岁` : '—'}
                </div>
                {profile.dob && (
                  <div className="font-mono-num text-[10px] text-[#7A5913]">{profile.dob}</div>
                )}
              </div>

              <div className="rounded-xl border border-[#14533C]/12 bg-[#FAF8F2] p-2.5 text-center">
                <div className="text-[10px] font-semibold text-[#64786D]">身高</div>
                <div className="font-mono-num mt-0.5 text-xs font-extrabold text-[#0E3B2B]">
                  {profile.heightCm || '—'}
                </div>
                <div className="text-[10px] text-[#64786D]">官方档案</div>
              </div>

              <div className="rounded-xl border border-[#14533C]/12 bg-[#FAF8F2] p-2.5 text-center">
                <div className="text-[10px] font-semibold text-[#64786D]">转职业年份</div>
                <div className="font-mono-num mt-0.5 text-xs font-extrabold text-[#0E3B2B]">
                  {profile.turnedPro || '职业球员'}
                </div>
                <div className="text-[10px] text-[#64786D]">Turned Pro</div>
              </div>

              <div className="rounded-xl border border-[#14533C]/12 bg-[#FAF8F2] p-2.5 text-center">
                <div className="text-[10px] font-semibold text-[#64786D]">所属巡回赛</div>
                <div className="mt-0.5 truncate text-xs font-extrabold text-[#0E3B2B]">
                  {profile.tour.split('/')[0].trim()}
                </div>
                <div className="text-[10px] text-[#64786D]">{profile.country || 'PRO'}</div>
              </div>
            </div>

            {/* Auto-Synced Recent Form & Live Ranking Context */}
            {profile.recentFormZh && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/75 px-3.5 py-2.5">
                <div className="flex items-center gap-1.5 text-[11px] font-extrabold text-emerald-900">
                  <Flame className="h-3.5 w-3.5 text-orange-500" />
                  <span>最新排名与近期赛况（自动同步）</span>
                </div>
                <div className="mt-1 text-xs font-semibold text-emerald-950">{profile.recentFormZh}</div>
              </div>
            )}

            {/* Majors & Career Highlights */}
            {(profile.majors || profile.careerHighlight) && (
              <div className="rounded-xl border border-[#C59B42]/40 bg-[#FAF7EE] p-3.5">
                <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#0E3B2B]">
                  <Trophy className="h-3.5 w-3.5 text-[#C59B42]" />
                  <span>大满贯与生涯高光荣誉</span>
                </div>
                {profile.majors && (
                  <div className="mt-1.5 text-xs font-bold text-[#7A5913]">{profile.majors}</div>
                )}
                {profile.careerHighlight && (
                  <div className="mt-1 text-xs leading-relaxed text-[#354B40]">
                    {profile.careerHighlight}
                  </div>
                )}
              </div>
            )}

            {/* Bio */}
            <div className="rounded-xl border border-[#14533C]/12 bg-[#FCFBF8] p-3.5">
              <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#0E3B2B]">
                <Sparkles className="h-3.5 w-3.5 text-[#14533C]" />
                <span>球星个人简介</span>
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-[#2C4035]">{profile.bioZh}</p>
              {recentResults?.length ? (
                <div className="mt-3 space-y-2 text-xs">
                  <h4 className="font-bold">比赛记录</h4>
                  {recentResults.map((r, i) => (
                    <p key={i}>{r}</p>
                  ))}
                </div>
              ) : null}
            </div>

            {/* Play Style */}
            {profile.playStyle && (
              <div className="rounded-xl border border-[#14533C]/12 bg-white p-3.5">
                <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#0E3B2B]">
                  <Award className="h-3.5 w-3.5 text-[#C59B42]" />
                  <span>技术特点与球风</span>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-[#4A5E53]">{profile.playStyle}</p>
              </div>
            )}

            {/* Full 2026 WITB Table (All Clubs + Exact Shafts!) */}
            {profile.witb && profile.witb.length > 0 && (
              <div className="overflow-hidden rounded-xl border border-[#C59B42]/45 bg-white">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#14533C]/10 bg-[#FAF7EE] px-3.5 py-2.5">
                  <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#0E3B2B]">
                    <Briefcase className="h-3.5 w-3.5 text-[#9B7218]" />
                    <span>球包装备与杆身明细（WITB）</span>
                  </div>
                  {profile.witbAsOf && (
                    <span className="font-mono-num rounded-full bg-[#0E3B2B] px-2 py-0.5 text-[10px] font-bold text-[#E5C16C]">
                      资料日期 {profile.witbAsOf}
                    </span>
                  )}
                </div>
                <div className="divide-y divide-[#14533C]/8">
                  {profile.witb.map((item, idx) => (
                    <div
                      key={`${item.category}-${idx}`}
                      className="flex items-start gap-2.5 px-3.5 py-2 text-xs"
                    >
                      <span className="mt-0.5 w-16 shrink-0 rounded-md bg-[#E8F0EC] px-1.5 py-0.5 text-center text-[10px] font-extrabold text-[#0E3B2B]">
                        {item.category}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="font-bold text-[#14251D]">{item.club}</div>
                        {item.shaft && (
                          <div className="mt-0.5 text-[11px] font-medium text-[#7A5913]">
                            杆身：{item.shaft}
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Footer Caption */}
        <div className="border-t border-[#14533C]/10 bg-[#FCFBF8] px-4 py-2 text-center text-[10.5px] text-[#64786D]">
          KL Fairway 球星档案库 · 本地高清肖像 + 官方资料自动定期同步
          {PLAYER_PROFILES_UPDATED_AT ? `（更新于 ${PLAYER_PROFILES_UPDATED_AT}）` : ''}
        </div>
      </div>
    </div>,
    document.body,
  );
}
