import { Trophy, ChevronRight } from 'lucide-react';
import { finalsArchive } from '../utils/finalsArchive';
import type { MastersPublicState } from '../types';

export function ChampionshipLink({ state, open }: { state?: MastersPublicState; open: () => void }) {
  const winner = finalsArchive(state)?.teams.find((t) => t.champion);
  return (
    <button
      type="button"
      onClick={open}
      className="flex w-full items-center gap-3 rounded-2xl border border-[#C59B42]/40 bg-[#FCF4DC] p-4 text-left text-[#644809]"
    >
      <Trophy size={25} className="shrink-0 text-[#A87C1F]" />
      <span className="flex-1 text-sm font-bold">
        2026 年终总决赛
        <span className="mt-1 block text-xs font-medium">
          {winner ? '团队冠军 · ' + winner.names : '个人与团队排名'} · 晚餐名单
        </span>
      </span>
      <ChevronRight size={17} />
    </button>
  );
}

export function FinalsArchive({ state, retry }: { state?: MastersPublicState; retry: () => void }) {
  const archive = finalsArchive(state);
  if (!archive)
    return (
      <div role="status" className="rounded-xl bg-white p-6 text-center">
        暂未读到完整的总决赛档案。
        <button type="button" onClick={retry} className="p-2 font-bold underline">
          重新加载
        </button>
      </div>
    );
  const { teams, players, dinner } = archive;
  const champion = teams.find((t) => t.champion);
  return (
    <article className="mx-auto max-w-3xl space-y-3 text-[#0E3B2B]">
      <header className="rounded-2xl border-2 border-[#C59B42] bg-linear-to-br from-[#14533C] to-[#09281D] p-5 text-center text-[#F5DC93]">
        <Trophy className="mx-auto mb-3" size={32} />
        <p className="font-serif text-sm tracking-[.14em]">BUKIT JALIL MASTERS</p>
        <h2 className="my-1 text-xl font-bold text-white">2026 年终总决赛</h2>
        <p className="text-xs text-white/80">2026.12.26 · Bukit Jalil Golf &amp; Country Resort</p>
        {champion && (
          <div className="mx-auto mt-4 max-w-sm border-t border-[#E5C16C]/30 pt-3">
            <p className="text-xs">团队总冠军 · 净杆 {champion.total}</p>
            <p className="mt-1 font-serif text-2xl font-bold">{champion.names}</p>
          </div>
        )}
      </header>
      <section className="rounded-2xl bg-white p-4">
        <h3 className="mb-2 font-bold">团队净杆榜</h3>
        {teams.map((t) => (
          <p key={t.names} className="flex items-center gap-4 border-t border-green-950/10 py-2 text-sm">
            <b className="text-[#926B18]">{t.rank}</b>
            {t.names}
            <b className="ml-auto">{t.total}</b>
          </p>
        ))}
      </section>
      <section className="rounded-2xl bg-white p-3 sm:p-4">
        <h3 className="mb-2 font-bold">个人净杆榜</h3>
        <table className="w-full text-center text-xs tabular-nums sm:text-sm">
          <thead className="bg-[#F1F6F2]">
            <tr>
              {['名次', '球友', '前九', '后九', '总杆', '让杆', '净杆'].map((h) => (
                <th key={h} className="py-2">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {players.map((p) => (
              <tr key={p.id} className="border-b border-green-950/10">
                <td className="py-3">{p.rank}</td>
                <th scope="row">{p.id.toUpperCase()}</th>
                <td>{p.front}</td>
                <td>{p.back}</td>
                <td>{p.gross}</td>
                <td>{p.handicap}</td>
                <td className="font-bold">{p.net}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      <section className="rounded-2xl bg-white p-4">
        <h3 className="mb-3 font-bold">晚餐纪念</h3>
        <div className="grid gap-3 sm:grid-cols-2">
          {(
            [
              ['买单', dinner.payers, dinner.payerCount],
              ['免单', dinner.free, dinner.freeCount],
            ] as const
          ).map(([label, pairs, count]) => (
            <div
              key={label}
              className={'rounded-xl p-3 text-sm ' + (label === '买单' ? 'bg-[#FCF4DC]' : 'bg-[#F1F6F2]')}
            >
              <h4 className="mb-1 font-bold">
                {label} · {count} 人
              </h4>
              {pairs.map((pair) => (
                <p key={pair.playerId} className="break-all py-1">
                  <b>{pair.playerId.toUpperCase()}</b>
                  {pair.bettor && ' + ' + pair.bettor}
                </p>
              ))}
            </div>
          ))}
        </div>
      </section>
    </article>
  );
}
