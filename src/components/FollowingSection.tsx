import { useMemo, useState } from 'react';
import { Calendar, Compass, Heart, LogIn, Newspaper, Trophy, Tv } from 'lucide-react';
import { ChannelTabs } from './ChannelControls';

export interface FollowEntry {
  id: string;
  name: string;
  subtitle: string;
  type: 'player' | 'team';
  photo?: string;
  latest?: string;
  next?: string;
  related?: string;
}

type FollowTab = 'all' | 'player' | 'team';

const TYPE_LABELS: Record<FollowEntry['type'], string> = {
  player: '球员',
  team: '球队',
};

export function FollowingSection({
  entries,
  loggedIn,
  busy,
  onOpen,
  onRemove,
  onLogin,
  onBrowse,
  onWatch,
  onRelated,
}: {
  entries: FollowEntry[];
  loggedIn: boolean;
  busy: boolean;
  onOpen: (id: string) => void;
  onRemove: (id: string) => void;
  onLogin: () => void;
  onBrowse: () => void;
  onWatch: () => void;
  onRelated?: (id: string) => void;
}) {
  const [activeTab, setActiveTab] = useState<FollowTab>('all');

  const { playerCount, teamCount } = useMemo(() => {
    let players = 0;
    let teams = 0;
    for (const entry of entries) {
      if (entry.type === 'player') {
        players += 1;
      } else {
        teams += 1;
      }
    }
    return { playerCount: players, teamCount: teams };
  }, [entries]);

  const tabItems = [
    ['all', `全部 (${entries.length})`],
    ['player', `球员 (${playerCount})`],
    ['team', `球队 (${teamCount})`],
  ] as const;

  const filteredEntries = useMemo(() => {
    if (activeTab === 'all') {
      return entries;
    }
    return entries.filter((entry) => entry.type === activeTab);
  }, [entries, activeTab]);

  return (
    <section
      aria-label="我的关注"
      className="w-full max-w-full overflow-x-clip rounded-3xl border border-[#0E3B2B]/10 bg-[#F7F4EC] p-3.5 text-[#0E3B2B] sm:p-5"
    >
      <header className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <span
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#0E3B2B] text-[#E5C16C]"
            aria-hidden="true"
          >
            <Heart className="h-4 w-4 fill-current" />
          </span>
          <h2 className="min-w-0 break-words text-lg font-bold tracking-tight text-[#0E3B2B] sm:text-xl">
            我的关注
          </h2>
        </div>

        <button
          type="button"
          onClick={onWatch}
          className="inline-flex max-w-full shrink-0 items-center gap-1.5 rounded-xl border border-[#0E3B2B]/20 bg-white px-3 py-1.5 text-xs font-semibold text-[#0E3B2B] shadow-xs transition-colors hover:border-[#0E3B2B] hover:bg-[#0E3B2B] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5C16C]"
        >
          <Tv className="h-3.5 w-3.5 shrink-0 text-[#E5C16C]" aria-hidden="true" />
          <span>观赛中心</span>
        </button>
      </header>

      {!loggedIn ? (
        <div className="mt-4 rounded-2xl border border-[#0E3B2B]/12 bg-white p-5 text-center shadow-xs">
          <div
            className="mx-auto mb-2.5 inline-flex h-10 w-10 items-center justify-center rounded-full bg-[#0E3B2B] text-[#E5C16C]"
            aria-hidden="true"
          >
            <LogIn className="h-5 w-5" />
          </div>
          <h3 className="break-words text-sm font-bold text-[#0E3B2B] sm:text-base">
            登录后查看我的关注
          </h3>
          <p className="mt-1 break-words text-xs leading-relaxed text-neutral-600">
            登录即可收藏关注的球员与球队，集中浏览最近成绩、下一场赛程与相关新闻。
          </p>
          <div className="mt-4 flex justify-center">
            <button
              type="button"
              onClick={onLogin}
              className="inline-flex max-w-full items-center justify-center gap-1.5 rounded-xl bg-[#0E3B2B] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#0E3B2B]/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5C16C] focus-visible:ring-offset-1"
            >
              <LogIn className="h-3.5 w-3.5 shrink-0 text-[#E5C16C]" aria-hidden="true" />
              <span>立即登录</span>
            </button>
          </div>
        </div>
      ) : (
        <>
          <div className="mt-3.5 min-w-0 max-w-full">
            <ChannelTabs label="关注分类" items={tabItems} value={activeTab} onChange={setActiveTab} />
          </div>

          {entries.length === 0 ? (
            <div className="mt-4 rounded-2xl border border-[#0E3B2B]/12 bg-white p-5 text-center shadow-xs">
              <div
                className="mx-auto mb-2.5 inline-flex h-10 w-10 items-center justify-center rounded-full bg-[#F7F4EC] text-[#0E3B2B]"
                aria-hidden="true"
              >
                <Compass className="h-5 w-5" />
              </div>
              <h3 className="break-words text-sm font-bold text-[#0E3B2B] sm:text-base">暂无关注内容</h3>
              <p className="mt-1 break-words text-xs leading-relaxed text-neutral-600">
                关注喜欢的球员或球队后，这里会汇总展示最新动态与赛程信息。
              </p>
              <div className="mt-4 flex justify-center">
                <button
                  type="button"
                  onClick={onBrowse}
                  className="inline-flex max-w-full items-center justify-center gap-1.5 rounded-xl bg-[#0E3B2B] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#0E3B2B]/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5C16C] focus-visible:ring-offset-1"
                >
                  <Compass className="h-3.5 w-3.5 shrink-0 text-[#E5C16C]" aria-hidden="true" />
                  <span>发现球员</span>
                </button>
              </div>
            </div>
          ) : filteredEntries.length === 0 ? (
            <div className="mt-4 rounded-2xl border border-[#0E3B2B]/12 bg-white p-5 text-center shadow-xs">
              <p className="break-words text-sm font-semibold text-[#0E3B2B]">
                {activeTab === 'player' ? '暂无关注的球员' : '暂无关注的球队'}
              </p>
              <p className="mt-1 break-words text-xs text-neutral-600">
                可以切换回全部关注，或前往发现更多目标。
              </p>
              <div className="mt-3.5 flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => setActiveTab('all')}
                  className="rounded-xl border border-[#0E3B2B]/20 bg-[#F7F4EC] px-3.5 py-2 text-xs font-semibold text-[#0E3B2B] transition-colors hover:border-[#0E3B2B]/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5C16C]"
                >
                  查看全部（{entries.length}）
                </button>
                <button
                  type="button"
                  onClick={onBrowse}
                  className="rounded-xl bg-[#0E3B2B] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#0E3B2B]/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5C16C]"
                >
                  发现球员
                </button>
              </div>
            </div>
          ) : (
            <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
              {filteredEntries.map((entry) => {
                const photo = entry.photo?.trim();
                const latest = entry.latest?.trim();
                const next = entry.next?.trim();
                const related = entry.related?.trim();
                const hasDetails = Boolean(latest || next);

                return (
                  <article
                    key={entry.id}
                    className="flex flex-wrap min-w-0 items-start gap-2 rounded-2xl border border-[#0E3B2B]/12 bg-white p-3.5 shadow-xs transition-colors hover:border-[#0E3B2B]/25 sm:p-4"
                  >
                    <button
                      type="button"
                      onClick={() => onOpen(entry.id)}
                      className="block min-w-0 flex-1 rounded-xl text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5C16C] focus-visible:ring-offset-2"
                    >
                      <span className="flex min-w-0 items-center gap-3">
                        {photo ? (
                          <img
                            src={photo}
                            alt={entry.name}
                            loading="lazy"
                            className="h-11 w-11 shrink-0 rounded-full border border-[#E5C16C]/70 bg-[#F7F4EC] object-cover"
                          />
                        ) : null}

                        <span className="block min-w-0 flex-1">
                          <span className="flex flex-wrap items-center gap-1.5">
                            <span className="min-w-0 break-words text-sm font-bold leading-snug text-[#0E3B2B] sm:text-base">
                              {entry.name}
                            </span>
                            <span className="shrink-0 rounded-full bg-[#0E3B2B]/8 px-2 py-0.5 text-[11px] font-semibold text-[#0E3B2B]">
                              {TYPE_LABELS[entry.type]}
                            </span>
                          </span>
                          <span className="mt-0.5 block break-words text-xs text-neutral-600">
                            {entry.subtitle}
                          </span>
                        </span>
                      </span>

                      {hasDetails ? (
                        <span className="mt-3 block space-y-1.5 border-t border-[#0E3B2B]/8 pt-2.5 text-xs">
                          {latest ? (
                            <span className="flex items-start gap-1.5 text-[#0E3B2B]/85">
                              <span className="inline-flex shrink-0 items-center gap-1 font-semibold text-[#0E3B2B]">
                                <Trophy
                                  className="h-3.5 w-3.5 shrink-0 text-[#E5C16C]"
                                  aria-hidden="true"
                                />
                                <span>最近成绩</span>
                              </span>
                              <span className="min-w-0 flex-1 break-words text-neutral-700">
                                {latest}
                              </span>
                            </span>
                          ) : null}

                          {next ? (
                            <span className="flex items-start gap-1.5 text-[#0E3B2B]/85">
                              <span className="inline-flex shrink-0 items-center gap-1 font-semibold text-[#0E3B2B]">
                                <Calendar
                                  className="h-3.5 w-3.5 shrink-0 text-[#0E3B2B]/70"
                                  aria-hidden="true"
                                />
                                <span>下一场</span>
                              </span>
                              <span className="min-w-0 flex-1 break-words text-neutral-700">{next}</span>
                            </span>
                          ) : null}
                        </span>
                      ) : null}
                    </button>

                    <button
                      type="button"
                      onClick={() => onRemove(entry.id)}
                      disabled={busy}
                      aria-label={'取消关注 ' + entry.name}
                      title={'取消关注 ' + entry.name}
                      className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[#0E3B2B]/15 bg-[#F7F4EC] text-[#0E3B2B] transition-colors hover:border-[#E5C16C] hover:bg-[#E5C16C]/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5C16C] focus-visible:ring-offset-1 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <Heart className="h-4 w-4 fill-[#0E3B2B] text-[#0E3B2B]" aria-hidden="true" />
                    </button>
                    {related && (
                      <button
                        type="button"
                        onClick={() => onRelated?.(entry.id)}
                        className="flex min-h-11 w-full items-start gap-2 border-t border-emerald-900/10 pt-3 text-left text-xs"
                      >
                        <span className="inline-flex shrink-0 items-center gap-1 font-semibold text-[#16533F]">
                          <Newspaper size={14} />
                          相关新闻
                        </span>
                        <span className="text-neutral-700">{related} ›</span>
                      </button>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </>
      )}
    </section>
  );
}
