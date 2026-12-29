import { useEffect, useState } from 'react';
import { Heart } from 'lucide-react';
import type { AuthUser, NewsData, NewsItem, RankingsData } from '../types';
import { usePlayerCard } from './usePlayerCard';
import { ChannelTabs, ChannelDialog } from './ChannelControls';
import { WatchCenter } from './WatchCenter';
import { FollowingSection, type FollowEntry } from './FollowingSection';
import { FollowButton, useFollows } from './FollowProvider';
import {
  directoryFor,
  followedPeople,
  localText,
  matchesName,
  relevance,
  nameOf,
  recordText,
  type Subject,
  type Lang,
} from '../services/tourDirectory';
import { teamFixtures, watchEntries } from '../services/watchSchedule';

type Props = {
  data: RankingsData;
  currentUser: AuthUser | null;
  onOpenAuth: (mode: 'login' | 'register') => void;
};
export function useSubjectCard({ data, currentUser }: Props, lang: Lang = 'zh') {
  const [selected, setSelected] = useState<Subject>();
  const { map } = directoryFor(data);
  const { handleOpenPlayerProfile, playerCard } = usePlayerCard(currentUser, data);
  const open = (p: Subject) => {
    if (
      p.type === 'team' ||
      p.id.startsWith('golfzon ') ||
      p.id.startsWith('china open ') ||
      (lang === 'ko' && p.tours.includes('China Open'))
    )
      setSelected(p);
    else {
      setSelected(undefined);
      void handleOpenPlayerProfile({
        name: p.name,
        nameZh: p.zh,
        country: p.country,
        tourLabel: p.tours.join(' · '),
        rankBadge: p.labels[0] || p.tours[0],
      });
    }
  };
  const t = (s: string) => localText(s, lang);
  const fixtures =
    selected?.league && selected.code
      ? teamFixtures(data, selected.league, selected.code, new Date())
      : null;
  const card = (
    <>
      {playerCard}
      {selected && (
        <ChannelDialog title={nameOf(selected, lang)} onClose={() => setSelected(undefined)}>
          <div className="space-y-3 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <b>
                  {[...new Set([selected.zh, selected.ko, selected.name])].filter(Boolean).join(' · ')}
                </b>
                <p className="mt-1 text-xs">
                  {[selected.country, ...selected.tours].filter(Boolean).join(' · ')}
                </p>
              </div>
              <FollowButton
                id={selected.id}
                name={nameOf(selected, lang)}
                labels={[t('关注'), t('取消关注')]}
                beforeLogin={() => setSelected(undefined)}
              />
            </div>
            {((lang === 'ko' && selected.koLabels) || selected.labels).map((label) => (
              <p key={label} className="rounded-lg bg-[#0E3B2B] px-3 py-2 font-bold text-white">
                {label}
              </p>
            ))}
            {selected.records.length > 0 && <h3 className="font-bold">{t('比赛记录')}</h3>}
            {selected.records.map((r, i) => (
              <div className="rounded-xl bg-white p-3" key={i}>
                <p className="text-xs text-slate-600">{t(r.date)}</p>
                <b>{t(r.title)}</b>
                <p className="mt-1 font-semibold">{t(r.result)}</p>
              </div>
            ))}
            {fixtures?.latest && <p>最近赛果 · {fixtures.latest}</p>}
            {fixtures?.next && <p>下一场 · {fixtures.next}</p>}
            {selected.roster?.map((id) => {
              const p = map.get(id);
              return (
                p && (
                  <button
                    type="button"
                    key={id}
                    onClick={() => open(p)}
                    className="block min-h-11 w-full rounded-lg bg-white px-3 text-left"
                  >
                    {nameOf(p)} · {p.name} ›
                  </button>
                )
              );
            })}
          </div>
        </ChannelDialog>
      )}
    </>
  );
  return { open, card };
}

export function DirectoryList({
  people,
  onOpen,
  lang = 'zh',
  indoor = false,
  initialFilter = 'all',
}: {
  people: Subject[];
  onOpen: (p: Subject) => void;
  lang?: Lang;
  indoor?: boolean;
  initialFilter?: 'all' | 'men' | 'women';
}) {
  const { keys } = useFollows();
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<'all' | 'men' | 'women' | 'teams'>(initialFilter);
  const [tour, setTour] = useState('');
  const [limit, setLimit] = useState(16);
  const t = (s: string) => localText(s, lang);
  const results = people.filter(
    (p) =>
      (filter === 'all' || (filter === 'teams' ? p.type === 'team' : filter === p.gender)) &&
      (!tour || p.tours.includes(tour)) &&
      matchesName(p, q),
  );
  const tabs = [
    ['all', t('全部')],
    ['men', t('男子')],
    ['women', t('女子')],
    ...(!indoor ? [['teams', t('球队')] as const] : []),
  ] as const;
  return (
    <section className="space-y-3">
      <div className="flex gap-2">
        <input
          type="search"
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setLimit(16);
          }}
          placeholder={t('搜索姓名或地区')}
          aria-label={t('搜索球员')}
          className="min-h-11 min-w-0 flex-1 rounded-xl border border-green-950/20 bg-white px-3 text-base"
        />
        {!indoor && (
          <select
            aria-label="赛事筛选"
            value={tour}
            onChange={(e) => {
              setTour(e.target.value);
              setLimit(16);
              setFilter('all');
            }}
            className="max-w-[41%] rounded-xl bg-white px-2 text-sm"
          >
            <option value="">全部赛事</option>
            {[
              'PGA',
              'LPGA',
              'DP_WORLD',
              'OWGR',
              'Rolex',
              'GTOUR',
              'WGTOUR',
              'TGL',
              'WTGL',
              'China Open',
            ].map((v) => (
              <option value={v} key={v}>
                {v === 'DP_WORLD' ? '欧巡' : v}
              </option>
            ))}
          </select>
        )}
      </div>
      <ChannelTabs
        label={t('球员资料库')}
        items={tabs}
        value={filter}
        onChange={(v) => {
          setFilter(v);
          setLimit(16);
        }}
      />
      <p className="text-xs text-slate-600">
        {t('球员资料库')} · {results.length}
      </p>
      <div className="grid gap-2 md:grid-cols-2">
        {results.slice(0, limit).map((p) => (
          <div
            key={p.id}
            className={
              'flex min-w-0 items-center gap-2 rounded-xl p-2 ' +
              (keys.has(p.id) ? 'bg-amber-100' : 'bg-white')
            }
          >
            <button
              type="button"
              aria-haspopup="dialog"
              onClick={() => onOpen(p)}
              className="flex min-h-14 min-w-0 flex-1 items-center gap-2 text-left"
            >
              {p.photo ? (
                <img
                  alt=""
                  loading="lazy"
                  className="size-11 shrink-0 rounded-full bg-emerald-50 object-cover"
                  src={p.photo}
                />
              ) : (
                <span
                  aria-hidden
                  className="grid size-10 shrink-0 place-items-center rounded-full bg-[#E8F0EC] font-bold text-[#0E3B2B]"
                >
                  {nameOf(p, lang)[0]}
                </span>
              )}
              <span className="min-w-0 text-sm">
                <b className="block break-words">{nameOf(p, lang)}</b>
                <span className="block break-words text-xs text-slate-600">
                  {[
                    lang === 'zh' ? p.ko || p.name : p.zh || p.name,
                    (lang === 'ko' && p.koLabels?.[0]) || p.labels[0] || p.tours[0],
                  ]
                    .filter((n) => n && n !== nameOf(p, lang))
                    .join(' · ')}
                </span>
              </span>
            </button>
            <FollowButton id={p.id} name={nameOf(p, lang)} labels={[t('关注'), t('取消关注')]} />
          </div>
        ))}
      </div>
      {!results.length && <p className="p-4 text-center text-sm">{t('没有符合条件的球员')}</p>}
      {results.length > limit && (
        <button
          className="min-h-11 w-full rounded-xl bg-white font-bold"
          type="button"
          onClick={() => setLimit((n) => n + 16)}
        >
          + {Math.min(results.length - limit, 16)}
        </button>
      )}
    </section>
  );
}

export function TourPages(
  props: Props & { page: 'watch' | 'following' | 'players'; news: NewsData; go: (page: string) => void },
) {
  const { data, page, news, go, onOpenAuth } = props;
  const { keys, loggedIn, busy, loading, toggle } = useFollows();
  const [story, setStory] = useState<NewsItem>();
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const update = () => setNow(new Date());
    update();
    const id = setInterval(update, 60000);
    window.addEventListener('focus', update);
    return () => {
      clearInterval(id);
      window.removeEventListener('focus', update);
    };
  }, []);
  const { map } = directoryFor(data);
  const { open, card } = useSubjectCard(props);
  if (page === 'watch')
    return <WatchCenter entries={watchEntries(data, keys, now)} updatedAt={data.updatedAt} />;
  if (page === 'players')
    return (
      <div className="space-y-3 text-[#0E3B2B]">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-bold">球员资料库</h2>
          <button
            type="button"
            onClick={() => go('following')}
            className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-white px-3 text-sm font-bold"
          >
            <Heart size={16} />
            我的关注 ›
          </button>
        </div>
        <DirectoryList people={Array.from(map.values())} onOpen={open} />
        {card}
      </div>
    );
  if (loading) return <p role="status">正在读取关注列表…</p>;
  const followed = followedPeople(data, keys);
  const articles = new Map<string, NewsItem>();
  const entries = followed.map((p): FollowEntry => {
    const teams = (p.type === 'team' ? [p] : p.teams.map((k) => map.get(k))).filter(
      (v): v is Subject => !!v,
    );
    const fixtures = teams.map((s) => teamFixtures(data, s.league!, s.code!, now));
    const article = news.items
      .map((item) => ({ item, score: relevance(item, [p]) }))
      .sort((a, b) => b.score - a.score)[0];
    if (article?.score) articles.set(p.id, article.item);
    const next = fixtures
      .map((f) => f.next)
      .filter(Boolean)
      .sort()[0];
    return {
      id: p.id,
      name: nameOf(p),
      subtitle: [
        ...new Set([
          p.ko,
          p.name,
          p.tours.join(' · '),
          p.records.length || p.type === 'team' ? p.labels[0] : undefined,
        ]),
      ]
        .filter((n) => n && n !== nameOf(p))
        .join(' · '),
      type: p.type,
      photo: p.photo,
      latest:
        p.type === 'team' ? fixtures[0]?.latest : p.records[0] ? recordText(p.records[0]) : p.labels[0],
      next: next ? (p.type === 'team' ? '' : '所属球队 · ') + next : undefined,
      related: articles.get(p.id)?.titleZh,
    };
  });
  const find = (id: string) => followed.find((p) => p.id === id)!;
  return (
    <>
      <FollowingSection
        onRelated={(id) => setStory(articles.get(id))}
        entries={entries}
        loggedIn={loggedIn}
        busy={!!busy}
        onOpen={(id) => open(find(id))}
        onRemove={(id) => toggle(id, nameOf(find(id)))}
        onLogin={() => onOpenAuth('login')}
        onBrowse={() => go('players')}
        onWatch={() => go('watch')}
      />
      {story && (
        <ChannelDialog title="相关新闻" onClose={() => setStory(undefined)}>
          <div className="space-y-3 text-sm">
            <h3 className="text-lg font-bold">{story.titleZh}</h3>
            <p>
              {story.source} · {story.publishedAt}
            </p>
            <p>{story.summaryZh}</p>
            {story.detailsZh?.map((text, i) => <p key={i} className="text-base leading-8">{text}</p>)}
            {story.keyTakeaway && <p>{story.keyTakeaway}</p>}
            <a
              className="inline-flex min-h-11 items-center font-bold underline"
              href={story.url}
              target="_blank"
              rel="noopener noreferrer"
            >
              查看原文 ↗
            </a>
          </div>
        </ChannelDialog>
      )}
      {loggedIn && entries.length > 0 && (
        <button
          type="button"
          onClick={() => go('players')}
          className="mt-3 min-h-11 w-full rounded-xl bg-white text-sm font-bold"
        >
          发现球员和球队 ›
        </button>
      )}
      {card}
    </>
  );
}
