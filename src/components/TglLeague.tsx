import { ChannelTabs } from './ChannelControls';
import { useMemo, useState } from 'react';
import { ArrowUpRight, Calendar, Trophy } from 'lucide-react';
import type { TglMatch, TglSeason } from '../types';
import type { IndoorSectionProps } from './IndoorSection';
import { resolveLocalPlayerProfile } from '../services/playerProfileService';
import { RosterCard } from './IndoorNav';
import { WatchLinks, type WatchLinkItem } from './WatchLinks';
import { COUNTRY_FLAG, usePlayerCard } from './usePlayerCard';

const LEAGUES = {
  tgl: { title: '男子 TGL', name: 'TGL', site: 'https://tglgolf.com' },
  wtgl: { title: '女子 WTGL', name: 'WTGL', site: 'https://wtglgolf.com' },
} as const;
type League = keyof typeof LEAGUES;

const CHANNELS: WatchLinkItem[] = [
  {
    label: '直播排期',
    kind: 'watch',
    href: 'https://www.spotvnow.com/upcoming/6875046bd3127919ef7f6fc2',
  },
  {
    label: '爱奇艺回看',
    kind: 'replay',
    href: 'https://sports.iqiyi.com/resource/pc/index_pc.html#/specialProgramNew/880459781',
  },
  { label: 'YouTube', kind: 'youtube', href: 'https://www.youtube.com/@TGL' },
];

const FINALS: Record<League, string> = {
  tgl: 'https://www.youtube.com/playlist?list=PLMmPzrHqSGUrSopM5Fc3byG77y0Mavqwc',
  wtgl: 'https://www.youtube.com/watch?v=BhFoNF-Zb28',
};

// Match IDs and replay pages verified against the 2026 WTGL schedule on iQIYI Sports.
const WTGL_REPLAYS: Record<number, string> = {
  200: '2586kofow9g',
  201: '2cvhju2xyvg',
  202: '11lfrd1dumw',
  205: '15i0wq0dx9o',
};

function replayUrl(league: League, year: number, match: TglMatch) {
  const id = league === 'wtgl' && year === 2026 && match.score && WTGL_REPLAYS[match.id];
  return id ? `https://sports.iqiyi.com/resource/pcw/play/${id}` : undefined;
}

export function TglLeague(props: IndoorSectionProps) {
  const [league, setLeague] = useState<League>('tgl');
  return (
    <div className="space-y-4">
      <ChannelTabs
        label="选择联赛"
        items={
          [
            ['tgl', '男子 TGL'],
            ['wtgl', '女子 WTGL'],
          ] as const
        }
        value={league}
        onChange={setLeague}
      />
      <LeagueBoard key={league} {...props} league={league} />
    </div>
  );
}

type LeagueView = 'matches' | 'points' | 'teams' | 'video';
export function LeagueBoard({
  data,
  currentUser,
  onOpenAuth,
  league,
  initialView = 'matches',
}: IndoorSectionProps & { league: League; initialView?: LeagueView }) {
  const [view, setView] = useState<LeagueView>(initialView);
  const [team, setTeam] = useState('');
  const { name: leagueName, site } = LEAGUES[league];
  const seasons = data[league] ?? [];
  const roster = league === 'wtgl' ? data.wtglRoster : data.tglRoster;
  const rosterSeason = seasons.find((season) => season.year === roster?.year);
  const { handleOpenPlayerProfile, playerCard } = usePlayerCard(currentUser, onOpenAuth);
  const [selectedYear, setSelectedYear] = useState<number | null>(seasons[0]?.year ?? null);

  const profiles = useMemo(() => {
    const members = Object.values(roster?.teams ?? {}).flat();
    return new Map(
      members.map((member) => {
        const profile = resolveLocalPlayerProfile(member);
        const detail = [
          profile?.nameZh,
          profile?.countryZh || member.country,
          profile?.age && `${profile.age} 岁`,
        ]
          .filter(Boolean)
          .join(' · ');
        return [
          member.name,
          {
            name: member.name,
            photo: profile?.photoUrl ?? null,
            flag: COUNTRY_FLAG[member.country] || '⛳',
            detail,
          },
        ];
      }),
    );
  }, [roster]);

  if (seasons.length === 0) {
    return (
      <section
        aria-label="SoFi Cup 常规赛积分榜"
        className="rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm"
      >
        <div className="mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-full bg-[#0E3B2B]/10 text-[#0E3B2B]">
          <Trophy className="h-5 w-5" aria-hidden="true" />
        </div>
        <h2 className="text-base font-semibold text-slate-900">SoFi Cup 常规赛积分榜</h2>
        <p className="mt-1 text-sm text-slate-500">暂无赛季积分数据</p>
      </section>
    );
  }

  const activeSeason = seasons.find((season) => season.year === selectedYear) ?? seasons[0];
  const replays = activeSeason.matches.flatMap((match) => {
    const href = replayUrl(league, activeSeason.year, match);
    return href ? [{ match, href }] : [];
  });
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#54685D]">
        <select
          aria-label="选择赛季"
          className="min-h-10 rounded-lg bg-white px-3 text-sm font-bold text-[#0E3B2B]"
          value={activeSeason.year}
          onChange={(e) => {
            setTeam('');
            setSelectedYear(Number(e.target.value));
          }}
        >
          {seasons.map((s) => (
            <option key={s.year} value={s.year}>
              {s.year} 赛季
            </option>
          ))}
        </select>
        <span>每日同步 · {data.updatedAt}</span>
      </div>
      <ChannelTabs
        label="联赛栏目"
        items={
          [
            ['matches', '赛程赛果'],
            ['points', '积分榜'],
            ['teams', '球队'],
            ['video', '视频'],
          ] as const
        }
        value={view}
        onChange={setView}
      />
      {view === 'video' && (
        <WatchLinks
          links={[...CHANNELS, { label: '决赛集锦', kind: 'highlights', href: FINALS[league] }]}
          note="直播排期以 SPOTV NOW 当地节目表为准。YouTube 为男女联赛官方频道，播放可能受地区或订阅限制。"
        >
          {replays.length > 0 && (
            <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs">
              <span className="mr-auto w-full py-1 font-bold text-[#0E3B2B] sm:w-auto">
                爱奇艺 · 单场回放
              </span>
              {replays.map(({ match, href }) => (
                <a
                  key={match.id}
                  href={href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-9 items-center gap-1 rounded-lg bg-[#FAF7EE] px-2.5 font-semibold text-[#745211] hover:underline"
                >
                  {match.away} vs {match.home} <ArrowUpRight size={13} />
                </a>
              ))}
            </div>
          )}
        </WatchLinks>
      )}
      {view === 'matches' && <MatchList league={league} key={activeSeason.year} season={activeSeason} />}
      {view === 'points' && (
        <Standings
          league={league}
          activeSeason={activeSeason}
          rosterYear={rosterSeason?.year}
          onTeam={(code) => {
            setTeam(code);
            setView('teams');
            window.scrollTo(0, 0);
          }}
        />
      )}
      {view === 'teams' && (!rosterSeason || activeSeason.year !== rosterSeason.year) && (
        <div className="rounded-xl bg-white p-4 text-sm">
          本赛季暂无阵容资料。
          {rosterSeason && (
            <button
              type="button"
              className="min-h-11 font-bold underline"
              onClick={() => {
                setTeam('');
                setSelectedYear(rosterSeason.year);
              }}
            >
              查看 {rosterSeason.year} 球队
            </button>
          )}
        </div>
      )}
      {view === 'teams' && roster && rosterSeason && activeSeason.year === rosterSeason.year && (
        <section id="tgl-roster" aria-label={`${leagueName} 球队阵容`}>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 pt-2">
            <div>
              <h2 className="text-lg font-bold text-[#0E3B2B]">
                {roster.year} {leagueName} 球队阵容
              </h2>
              <p className="mt-1 text-xs text-[#54685D]">点击球员查看个人档案</p>
            </div>
            <a
              href={`${site}/players`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-xs font-bold text-[#14533C] hover:underline"
            >
              {leagueName} 官方名单 <ArrowUpRight size={14} />
            </a>
          </div>

          <select
            aria-label="选择球队"
            className="mb-3 min-h-11 max-w-full rounded-lg bg-white px-2 text-sm"
            value={team}
            onChange={(e) => setTeam(e.target.value)}
          >
            <option value="">全部球队</option>
            {rosterSeason.teams.map((t) => (
              <option key={t.code} value={t.code}>
                {t.name}
              </option>
            ))}
          </select>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {rosterSeason.teams
              .filter((t) => !team || t.code === team)
              .map(({ name, code }) => {
                const members = roster.teams[code] ?? [];
                return (
                  <div key={code} id={`tgl-team-${code}`}>
                    <RosterCard
                      code={code}
                      name={name}
                      players={members.map((member) => profiles.get(member.name)!)}
                      onPlayer={(index) =>
                        void handleOpenPlayerProfile({
                          ...members[index],
                          tourLabel: leagueName,
                          rankBadge: `${leagueName} · ${name}`,
                        })
                      }
                    />
                  </div>
                );
              })}
          </div>
        </section>
      )}
      {playerCard}
    </div>
  );
}

function Standings({
  league,
  activeSeason,
  onTeam,
  rosterYear,
}: {
  league: League;
  rosterYear?: number;
  activeSeason: TglSeason;
  onTeam: (code: string) => void;
}) {
  const hasRoster = activeSeason.year === rosterYear;
  const notStarted = activeSeason.teams.every((team) => team.played === 0);

  return (
    <section
      aria-label="SoFi Cup 常规赛积分榜"
      className="@container overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
    >
      <header className="bg-[#0E3B2B] px-4 py-4 text-white @[360px]:px-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-[#E5C16C]">
              <Trophy className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="text-xs font-semibold tracking-wide">{LEAGUES[league].name} 联赛排名</span>
            </div>
            <h2 className="mt-1 text-base font-bold leading-snug text-white @[360px]:text-lg">
              SoFi Cup 常规赛积分榜
            </h2>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-white/15 pt-2.5 text-xs text-white/80">
          <span className="inline-flex items-center gap-1.5">
            <Calendar className="h-3.5 w-3.5 text-[#E5C16C]" aria-hidden="true" />
            <span>官方榜单更新于 {activeSeason.asOf}</span>
          </span>
          {notStarted && (
            <span className="rounded-full bg-[#E5C16C]/20 px-2.5 py-0.5 text-xs font-medium text-[#E5C16C]">
              尚未开赛
            </span>
          )}
        </div>
      </header>

      <table className="w-full border-collapse text-left">
        <thead>
          <tr className="border-b border-slate-200 bg-slate-50 whitespace-nowrap text-xs font-semibold text-slate-600">
            <th
              scope="col"
              className="w-10 whitespace-nowrap py-2.5 pl-3 pr-1.5 text-center @[360px]:pl-4"
            >
              名次
            </th>
            <th scope="col" className="py-2.5 px-1.5 @[360px]:px-2">
              {hasRoster ? '球队 · 查看阵容' : '球队'}
            </th>
            <th scope="col" className="hidden py-2.5 px-2 text-center @[360px]:table-cell">
              场次
            </th>
            <th scope="col" className="py-2.5 px-1.5 text-center @[360px]:px-2">
              <span className="@[360px]:hidden">胜/负/加</span>
              <span className="hidden @[360px]:inline">胜-负-加时负</span>
            </th>
            <th scope="col" className="hidden py-2.5 px-2 text-center @[420px]:table-cell">
              赢洞
            </th>
            <th scope="col" className="py-2.5 pl-1.5 pr-3 text-right @[360px]:pr-4">
              积分
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 text-sm">
          {activeSeason.teams.map((team) => (
            <tr key={team.code} className="transition-colors hover:bg-slate-50/80">
              <td className="py-3 pl-3 pr-1.5 text-center text-xs font-semibold tabular-nums text-slate-500 @[360px]:pl-4">
                {notStarted ? '-' : team.rank}
              </td>
              <td className="py-3 px-1.5 @[360px]:px-2">
                {hasRoster ? (
                  <button
                    type="button"
                    aria-label={`查看 ${team.name} 阵容`}
                    className="cursor-pointer text-left font-semibold text-[#14533C] underline decoration-[#C59B42]/60 underline-offset-4 hover:decoration-[#14533C]"
                    onClick={() => onTeam(team.code)}
                  >
                    {team.name}
                  </button>
                ) : (
                  <span className="font-semibold text-slate-900">{team.name}</span>
                )}
                <span className="ml-1.5 inline-block text-xs font-medium text-slate-500">
                  {team.code}
                </span>
              </td>
              <td className="hidden py-3 px-2 text-center text-xs tabular-nums text-slate-600 @[360px]:table-cell">
                {team.played}
              </td>
              <td className="py-3 px-1.5 text-center text-xs tabular-nums text-slate-700 @[360px]:px-2">
                {team.won}-{team.lost}-{team.otLost}
              </td>
              <td className="hidden py-3 px-2 text-center text-xs tabular-nums text-slate-600 @[420px]:table-cell">
                {team.holesWon}
              </td>
              <td className="py-3 pl-1.5 pr-3 text-right text-sm font-bold tabular-nums text-[#0E3B2B] @[360px]:pr-4">
                {team.points}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <footer className="border-t border-slate-100 bg-slate-50/70 px-3 py-2.5 text-xs text-slate-500 @[360px]:px-4">
        <p>战绩按胜、负、加时负排列。胜场积 2 分，加时负积 1 分。</p>
        <a
          href={`${LEAGUES[league].site}/standings`}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-2 inline-flex items-center gap-1 font-semibold text-[#14533C] hover:underline"
        >
          {LEAGUES[league].name} 官方积分榜 <ArrowUpRight size={14} />
        </a>
      </footer>
    </section>
  );
}

function MatchList({ season, league }: { season: TglSeason; league: League }) {
  const { site } = LEAGUES[league];
  const scheduled = season.matches.filter((match) => !match.score);
  const results = season.matches.filter((match) => match.score).reverse();
  const names = new Map(season.teams.map((team) => [team.code, team.name]));

  function matchRow(match: TglMatch) {
    const date = match.start
      ? match.start.slice(0, 16).replace('T', ' ')
      : `${match.dateET} 美东 · 时间待定`;
    const replay = replayUrl(league, season.year, match);
    return (
      <div key={match.id} className="flex flex-wrap items-center border-t border-[#14533C]/10">
        <a
          href={`${site}/match/${season.year}/${match.id}`}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`${date} ${names.get(match.away)} ${match.score?.join(' 比 ') ?? '对阵'} ${names.get(match.home)} · 官网详情`}
          className="flex flex-wrap items-center justify-between gap-1.5 flex-1 basis-60 px-4 py-3 text-[#0E3B2B] hover:bg-[#FAF7EE]"
        >
          <span className="text-xs tabular-nums text-[#54685D]">
            {date}
            {match.stage && match.stage !== 'Regular' && (
              <span className="block font-semibold text-[#85631C]">{match.stage}</span>
            )}
          </span>
          <span className="flex items-center gap-2 text-sm font-bold tabular-nums">
            <span title={names.get(match.away)}>{match.away}</span>
            <span className="min-w-9 rounded-md bg-[#E8F0EC] px-1.5 py-1 text-center text-xs">
              {match.score?.join(' : ') ?? 'VS'}
            </span>
            <span className="w-8" title={names.get(match.home)}>
              {match.home}
            </span>
            <ArrowUpRight size={14} className="text-[#64786D]" />
          </span>
        </a>
        {replay && (
          <a
            href={replay}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`${match.away} 对 ${match.home} 爱奇艺回放`}
            className="mx-3 my-1 rounded-lg bg-[#FAF7EE] px-3 py-2 text-xs font-bold text-[#745211] hover:underline"
          >
            回放 ↗
          </a>
        )}
      </div>
    );
  }

  function group(title: string, matches: TglMatch[]) {
    if (!matches.length) return null;
    const limit = scheduled.length && results.length ? 3 : 6;
    return (
      <div>
        <h4 className="bg-[#F4F8F5] px-4 py-2 text-xs font-bold text-[#14533C]">
          {title} · {matches.length} 场
        </h4>
        {matches.slice(0, limit).map(matchRow)}
        {matches.length > limit && (
          <details>
            <summary className="cursor-pointer border-t border-[#14533C]/10 py-3 text-center text-xs font-bold text-[#14533C]">
              其余 {matches.length - limit} 场{title}
            </summary>
            {matches.slice(limit).map(matchRow)}
          </details>
        )}
      </div>
    );
  }

  return (
    <section
      id="tgl-matches"
      className="overflow-hidden rounded-2xl border border-[#14533C]/15 bg-white shadow-sm"
    >
      <header className="p-4">
        <h3 className="flex items-center gap-2 font-bold text-[#0E3B2B]">
          <Calendar size={17} className="text-[#A87B20]" />
          {season.year} 赛季对阵
        </h3>
        <p className="mt-1 text-xs text-[#54685D]">吉隆坡时间（MYT） · 点击对阵查看官方详情</p>
      </header>
      <div className="flex flex-wrap gap-x-4 gap-y-2 px-4 pb-3 text-xs font-bold text-[#14533C]">
        <a
          href={`${site}/how-to-watch`}
          target="_blank"
          rel="noopener noreferrer"
          className="hover:underline"
        >
          各地转播平台 ↗
        </a>
        {league === 'tgl' && (
          <a
            href={`${site}/videos`}
            target="_blank"
            rel="noopener noreferrer"
            className="hover:underline"
          >
            官方视频库 ↗
          </a>
        )}
      </div>
      {group('赛程', scheduled)}
      {group('赛果', results)}
      {!season.matches.length && (
        <p className="px-4 pb-4 text-sm text-[#54685D]">本赛季仅收录常规赛积分榜。</p>
      )}
      <footer className="flex gap-4 border-t border-[#14533C]/10 p-4 text-xs font-semibold text-[#14533C]">
        <a
          href={`${site}/schedule`}
          target="_blank"
          rel="noopener noreferrer"
          className="hover:underline"
        >
          官方赛程 ↗
        </a>
        <a href={`${site}/results`} target="_blank" rel="noopener noreferrer" className="hover:underline">
          官方赛果 ↗
        </a>
      </footer>
    </section>
  );
}
