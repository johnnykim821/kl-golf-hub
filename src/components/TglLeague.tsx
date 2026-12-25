import { useMemo, useState } from 'react';
import { ArrowUpRight, Calendar, Trophy, Users } from 'lucide-react';
import type { TglMatch, TglSeason } from '../types';
import type { IndoorSectionProps } from './IndoorSection';
import { resolveLocalPlayerProfile } from '../services/playerProfileService';
import { scrollToElementBelowHeader } from '../utils/scrollToElement';
import { RosterCard } from './IndoorNav';
import { COUNTRY_FLAG, usePlayerCard } from './usePlayerCard';

export function TglLeague({ data, currentUser, onOpenAuth }: IndoorSectionProps) {
  const seasons = data.tgl ?? [];
  const roster = data.tglRoster;
  const rosterSeason = seasons.find((season) => season.year === roster?.year);
  const { handleOpenPlayerProfile, playerCard } = usePlayerCard(currentUser, onOpenAuth);
  const [selectedYear, setSelectedYear] = useState<number | null>(
    seasons[0]?.year ?? null,
  );

  const profiles = useMemo(() => {
    const members = Object.values(roster?.teams ?? {}).flat();
    return new Map(members.map((member) => {
      const profile = resolveLocalPlayerProfile(member);
      const detail = [profile?.nameZh, profile?.countryZh || member.country,
        profile?.age && `${profile.age} 岁`].filter(Boolean).join(' · ');
      return [member.name, {
        name: member.name, photo: profile?.photoUrl ?? null,
        flag: COUNTRY_FLAG[member.country] || '⛳', detail,
      }];
    }));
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
        <h2 className="text-base font-semibold text-slate-900">
          SoFi Cup 常规赛积分榜
        </h2>
        <p className="mt-1 text-sm text-slate-500">暂无赛季积分数据</p>
      </section>
    );
  }

  const activeSeason =
    seasons.find((season) => season.year === selectedYear) ?? seasons[0];
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-[#0E3B2B]">
        {rosterSeason && (
          <button type="button" onClick={() => scrollToElementBelowHeader('tgl-roster')}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#C59B42]/50 bg-[#FAF7EE] px-3 py-2.5 hover:bg-[#F5E7C0]">
            <Users size={15} /> 球队阵容 · {rosterSeason.teams.length} 队 {profiles.size} 人
          </button>
        )}
        <button type="button" onClick={() => scrollToElementBelowHeader('tgl-matches')}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#14533C]/15 bg-white px-3 py-2.5 hover:bg-[#E8F0EC]">
          <Calendar size={15} /> 赛程与赛果
        </button>
        <span className="text-[11px] font-medium text-[#54685D] sm:ml-auto">每日同步 · {data.updatedAt}</span>
      </div>
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.65fr)_minmax(20rem,1fr)]">
        <Standings seasons={seasons} activeSeason={activeSeason} onSelect={setSelectedYear}
          rosterYear={rosterSeason?.year} />
        <MatchList key={activeSeason.year} season={activeSeason} />
      </div>
      {roster && rosterSeason && (
        <section id="tgl-roster" aria-label="TGL 球队阵容">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 pt-2">
            <div>
              <h2 className="text-lg font-bold text-[#0E3B2B]">{roster.year} 赛季球队阵容</h2>
              <p className="mt-1 text-xs text-[#54685D]">点击球员查看个人档案</p>
            </div>
            <a href="https://tglgolf.com/players" target="_blank" rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-xs font-bold text-[#14533C] hover:underline">
              TGL 官方名单 <ArrowUpRight size={14} />
            </a>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {rosterSeason.teams.map(({ name, code }) => {
              const members = roster.teams[code] ?? [];
              return (
                <div key={code} id={`tgl-team-${code}`}>
                  <RosterCard code={code} name={name}
                    players={members.map((member) => profiles.get(member.name)!)}
                    onPlayer={(index) => void handleOpenPlayerProfile({
                      ...members[index], tourLabel: 'TGL', rankBadge: `TGL · ${name}`,
                    })}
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

function Standings({ seasons, activeSeason, onSelect, rosterYear }: {
  rosterYear?: number;
  seasons: TglSeason[];
  activeSeason: TglSeason;
  onSelect: (year: number) => void;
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
              <span className="text-xs font-semibold tracking-wide">
                TGL 联赛排名
              </span>
            </div>
            <h2 className="mt-1 text-base font-bold leading-snug text-white @[360px]:text-lg">
              SoFi Cup 常规赛积分榜
            </h2>
          </div>

          <div
            role="group"
            aria-label="选择赛季"
            className="flex flex-wrap items-center gap-1.5"
          >
            {seasons.map((season) => {
              const isSelected = season.year === activeSeason.year;
              return (
                <button
                  key={season.year}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => onSelect(season.year)}
                  className={`cursor-pointer rounded-lg px-3 py-2 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E5C16C] ${
                    isSelected
                      ? 'bg-[#E5C16C] text-[#0E3B2B]'
                      : 'bg-white/10 text-white/85 hover:bg-white/20 hover:text-white'
                  }`}
                >
                  {season.year}
                </button>
              );
            })}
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
            <th scope="col" className="w-10 whitespace-nowrap py-2.5 pl-3 pr-1.5 text-center @[360px]:pl-4">
              名次
            </th>
            <th scope="col" className="py-2.5 px-1.5 @[360px]:px-2">
              {hasRoster ? '球队 · 查看阵容' : '球队'}
            </th>
            <th
              scope="col"
              className="hidden py-2.5 px-2 text-center @[360px]:table-cell"
            >
              场次
            </th>
            <th scope="col" className="py-2.5 px-1.5 text-center @[360px]:px-2">
              <span className="@[360px]:hidden">胜/负/加</span>
              <span className="hidden @[360px]:inline">胜-负-加时负</span>
            </th>
            <th
              scope="col"
              className="hidden py-2.5 px-2 text-center @[420px]:table-cell"
            >
              赢洞
            </th>
            <th
              scope="col"
              className="py-2.5 pl-1.5 pr-3 text-right @[360px]:pr-4"
            >
              积分
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 text-sm">
          {activeSeason.teams.map((team) => (
            <tr
              key={team.code}
              className="transition-colors hover:bg-slate-50/80"
            >
              <td className="py-3 pl-3 pr-1.5 text-center text-xs font-semibold tabular-nums text-slate-500 @[360px]:pl-4">
                {notStarted ? '-' : team.rank}
              </td>
              <td className="py-3 px-1.5 @[360px]:px-2">
                {hasRoster ? (
                  <button type="button" aria-label={`查看 ${team.name} 阵容`}
                    className="cursor-pointer text-left font-semibold text-[#14533C] underline decoration-[#C59B42]/60 underline-offset-4 hover:decoration-[#14533C]"
                    onClick={() => scrollToElementBelowHeader(`tgl-team-${team.code}`)}>
                    {team.name}
                  </button>
                ) : <span className="font-semibold text-slate-900">{team.name}</span>}
                <span className="ml-1.5 inline-block text-xs font-medium text-slate-500">{team.code}</span>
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
        <a href="https://tglgolf.com/standings" target="_blank" rel="noopener noreferrer"
          className="mt-2 inline-flex items-center gap-1 font-semibold text-[#14533C] hover:underline">
          TGL 官方积分榜 <ArrowUpRight size={14} />
        </a>
      </footer>
    </section>
  );
}

function MatchList({ season }: { season: TglSeason }) {
  const scheduled = season.matches.filter((match) => !match.score);
  const results = season.matches.filter((match) => match.score).reverse();
  const names = new Map(season.teams.map((team) => [team.code, team.name]));

  function matchRow(match: TglMatch) {
    const date = match.start
      ? match.start.slice(0, 16).replace('T', ' ')
      : `${match.dateET} 美东 · 时间待定`;
    return (
      <a
        key={match.id}
        href={`https://tglgolf.com/match/${season.year}/${match.id}`}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={`${date} ${names.get(match.away)} ${match.score?.join(' 比 ') ?? '对阵'} ${names.get(match.home)} · 官网详情`}
        className="flex flex-wrap items-center justify-between gap-1.5 border-t border-[#14533C]/10 px-4 py-3 text-[#0E3B2B] hover:bg-[#FAF7EE]"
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
          <span className="w-8" title={names.get(match.home)}>{match.home}</span>
          <ArrowUpRight size={14} className="text-[#64786D]" />
        </span>
      </a>
    );
  }

  function group(title: string, matches: TglMatch[]) {
    if (!matches.length) return null;
    const limit = scheduled.length && results.length ? 3 : 6;
    return (
      <div>
        <h4 className="bg-[#F4F8F5] px-4 py-2 text-xs font-bold text-[#14533C]">{title} · {matches.length} 场</h4>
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
    <section id="tgl-matches" className="overflow-hidden rounded-2xl border border-[#14533C]/15 bg-white shadow-sm">
      <header className="p-4">
        <h3 className="flex items-center gap-2 font-bold text-[#0E3B2B]">
          <Calendar size={17} className="text-[#A87B20]" />{season.year} 赛季对阵
        </h3>
        <p className="mt-1 text-xs text-[#54685D]">吉隆坡时间（MYT） · 点击对阵查看官方详情</p>
      </header>
      {group('赛程', scheduled)}
      {group('赛果', results)}
      {!season.matches.length && <p className="px-4 pb-4 text-sm text-[#54685D]">本赛季仅收录常规赛积分榜。</p>}
      <footer className="flex gap-4 border-t border-[#14533C]/10 p-4 text-xs font-semibold text-[#14533C]">
        <a href="https://tglgolf.com/schedule" target="_blank" rel="noopener noreferrer" className="hover:underline">官方赛程 ↗</a>
        <a href="https://tglgolf.com/results" target="_blank" rel="noopener noreferrer" className="hover:underline">官方赛果 ↗</a>
      </footer>
    </section>
  );
}
