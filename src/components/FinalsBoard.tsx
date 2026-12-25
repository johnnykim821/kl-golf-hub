import type { ChangeEvent } from 'react';
import { CardProgress } from './CardProgress';
import { Award, Flag, Info, Users, UtensilsCrossed } from 'lucide-react';
import type { DinnerSettlement } from '../utils/mastersFinals';

export interface BoardProps {
  players: {
    id: string;
    rank: number | null;
    handicap: number;
    front: number | null;
    back: number | null;
    frontNet?: number | null;
    backNet?: number | null;
    gross: number | null;
    net: number | null;
    result: string;
    reason?: string;
    tieNote?: string;
    bettor?: string | null;
  }[];
  teams: {
    id: string;
    rank: number | null;
    names: string;
    breakdown: string;
    total: number | null;
    champion: boolean;
    tieNote?: string;
  }[];
  explanations?: {
    title: string;
    detail: string;
  }[];
  dinner?: DinnerSettlement | null;
  summary: string;
  complete: boolean;
  allSubmitted: boolean;
}

export interface Fields {
  front: string;
  back: string;
  pars: string;
  birdies: string;
  eagles: string;
  holeInOnes: string;
  note: string;
}

function formatNum(value: number | null): string {
  return value === null ? '—' : String(value);
}

function formatRank(rank: number | null): string {
  return rank === null ? '—' : `第${rank}名`;
}

export function FinalsBoard(props: BoardProps) {
  const { players, teams, explanations = [], dinner = null, summary, complete, allSubmitted } = props;
  if (!allSubmitted) return <CardProgress players={players} teams={teams} summary={summary} />;
  const badgeLabel = complete ? '终榜' : '待裁定';

  return (
    <section
      aria-label="高尔夫比赛成绩榜"
      className="w-full max-w-full bg-white text-[#0E3B2B] antialiased"
    >
      <div className="border-b border-[#0E3B2B]/15 pb-3 mb-4 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Flag className="w-4 h-4 text-[#C59B42] shrink-0" aria-hidden="true" />
          <h2 className="text-base font-semibold tracking-tight text-[#0E3B2B]">
            决赛成绩榜
          </h2>
        </div>
        <span
          className={`inline-flex items-center px-2 py-0.5 text-xs font-medium rounded-sm border ${
            complete
              ? 'bg-[#0E3B2B] text-white border-[#0E3B2B]'
              : 'bg-[#C59B42]/15 text-[#0E3B2B] border-[#C59B42]'
          }`}
        >
          {badgeLabel}
        </span>
      </div>

      {summary ? (
        <p className="mb-4 text-xs sm:text-sm leading-relaxed text-[#0E3B2B]/90 bg-[#0E3B2B]/[0.03] border-l-2 border-[#C59B42] px-3 py-2 font-medium">
          {summary}
        </p>
      ) : null}

      {explanations.length > 0 ? (
        <div className="mb-5 rounded-md border border-[#C59B42]/45 bg-[#FAF8F1] p-3">
          <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-[#0E3B2B]">
            <Info className="h-3.5 w-3.5 shrink-0 text-[#C59B42]" aria-hidden="true" />
            <span>为什么是这个结果 · 判定依据</span>
          </div>
          <ol className="space-y-1.5 text-xs leading-relaxed text-[#0E3B2B]/90 tabular-nums">
            {explanations.map((item) => (
              <li key={item.title}>
                <span className="font-semibold text-[#0E3B2B]">{item.title}：</span>
                <span>{item.detail}</span>
              </li>
            ))}
          </ol>
        </div>
      ) : null}

      {dinner && dinner.hasBets ? (
        <div className="mb-5 rounded-md border border-[#0E3B2B]/15 bg-white p-3">
          <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[#0E3B2B]">
              <UtensilsCrossed className="h-3.5 w-3.5 shrink-0 text-[#C59B42]" aria-hidden="true" />
              <span>晚饭买单结算（1对1 押注同享奖惩）</span>
            </div>
            <span className="text-[11px] font-medium text-[#0E3B2B]/70 tabular-nums">
              共 {dinner.payerHeadcount + dinner.freeHeadcount + dinner.pendingHeadcount} 人 · 买单 {dinner.payerHeadcount} 人 / 免单 {dinner.freeHeadcount} 人
            </span>
          </div>

          <div className="grid gap-2.5 sm:grid-cols-2">
            <div className="rounded-sm border border-rose-200 bg-rose-50/70 p-2.5">
              <div className="text-xs font-semibold text-rose-900">
                买单组（{dinner.payerHeadcount} 人 · 共同付饭钱）
              </div>
              {dinner.payers.length > 0 ? (
                <ul className="mt-1.5 space-y-1 text-xs text-rose-950">
                  {dinner.payers.map((pair) => (
                    <li key={pair.playerId} className="flex flex-wrap items-center justify-between gap-1">
                      <span className="font-semibold">
                        {pair.playerId.toUpperCase()}
                        {pair.bettor ? ` + ${pair.bettor}` : ''}
                      </span>
                      <span className="text-[11px] text-rose-800/80">{pair.reason}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-1.5 text-xs text-rose-800/75">待同分裁定后确定。</p>
              )}
            </div>

            <div className="rounded-sm border border-emerald-200 bg-emerald-50/60 p-2.5">
              <div className="text-xs font-semibold text-[#0E3B2B]">
                免单组（{dinner.freeHeadcount} 人 · 本场免单）
              </div>
              {dinner.free.length > 0 ? (
                <ul className="mt-1.5 space-y-1 text-xs text-[#0E3B2B]">
                  {dinner.free.map((pair) => (
                    <li key={pair.playerId} className="flex flex-wrap items-center justify-between gap-1">
                      <span className="font-semibold">
                        {pair.playerId.toUpperCase()}
                        {pair.bettor ? ` + ${pair.bettor}` : ''}
                      </span>
                      <span className="text-[11px] text-[#0E3B2B]/70">{pair.reason}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-1.5 text-xs text-[#0E3B2B]/70">待同分裁定后确定。</p>
              )}
            </div>
          </div>

          {dinner.pending.length > 0 ? (
            <div className="mt-2 rounded-sm border border-amber-200 bg-amber-50/75 px-2.5 py-2 text-xs text-amber-950">
              <span className="font-semibold">待裁定（{dinner.pendingHeadcount} 人）：</span>
              <span>
                {dinner.pending
                  .map((pair) => `${pair.playerId.toUpperCase()}${pair.bettor ? ` + ${pair.bettor}` : ''}`)
                  .join('、')}
              </span>
            </div>
          ) : null}
        </div>
      ) : null}

      <div className="mb-5">
        <div className="flex items-center gap-1.5 mb-2">
          <Users className="w-4 h-4 text-[#0E3B2B] shrink-0" aria-hidden="true" />
          <h3 className="text-sm font-semibold text-[#0E3B2B]">
            团队净杆榜
          </h3>
        </div>

        <ul className="divide-y divide-[#0E3B2B]/10 border border-[#0E3B2B]/15 rounded-sm">
          {teams.map((team) => (
            <li
              key={team.id}
              className={`px-3 py-2.5 flex items-center justify-between gap-2 ${
                team.champion ? 'bg-[#C59B42]/10' : 'bg-white'
              }`}
            >
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                  <span className="text-xs font-semibold tabular-nums text-[#0E3B2B]">
                    {formatRank(team.rank)}
                  </span>
                  <span className="text-sm font-medium text-[#0E3B2B] truncate">
                    {team.names}
                  </span>
                  {team.champion ? (
                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[11px] font-medium bg-[#F4E3B2] text-[#0E3B2B] rounded-sm shrink-0">
                      <Award className="w-3 h-3" aria-hidden="true" />
                      冠军免罚
                    </span>
                  ) : null}
                  {team.tieNote ? (
                    <span className="inline-flex items-center px-1.5 py-0.5 text-[10px] font-medium bg-[#0E3B2B]/[0.07] text-[#0E3B2B] rounded-sm shrink-0">
                      {team.tieNote}
                    </span>
                  ) : null}
                </div>
                <p className="text-xs text-[#0E3B2B]/70 mt-0.5 tabular-nums break-words">
                  {team.breakdown}
                </p>
              </div>
              <div className="text-right shrink-0 pl-2">
                <span className="block text-[11px] text-[#0E3B2B]/60">净杆和</span>
                <span className="text-base font-bold tabular-nums text-[#0E3B2B]">
                  {formatNum(team.total)}
                </span>
              </div>
            </li>
          ))}
        </ul>
      </div>

      <div>
        <h3 className="text-sm font-semibold text-[#0E3B2B] mb-2">
          个人净杆榜
        </h3>
        <div className="w-full overflow-x-auto border border-[#0E3B2B]/15 rounded-sm">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="bg-[#0E3B2B] text-white">
                <th scope="col" className="py-2 px-2 font-medium whitespace-nowrap">
                  名次
                </th>
                <th scope="col" className="py-2 px-2 font-medium whitespace-nowrap">
                  代号
                </th>
                <th scope="col" className="py-2 px-1.5 font-medium text-right whitespace-nowrap">
                  前九
                </th>
                <th scope="col" className="py-2 px-1.5 font-medium text-right whitespace-nowrap">
                  后九
                </th>
                <th scope="col" className="py-2 px-1.5 font-medium text-right whitespace-nowrap">
                  总杆
                </th>
                <th scope="col" className="py-2 px-1.5 font-medium text-right whitespace-nowrap">
                  让杆
                </th>
                <th scope="col" className="py-2 px-1.5 font-medium text-right whitespace-nowrap">
                  净杆
                </th>
                <th scope="col" className="py-2 px-2 font-medium text-right whitespace-nowrap">
                  状态
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#0E3B2B]/10 tabular-nums">
              {players.map((player) => (
                <tr key={player.id} className="bg-white hover:bg-[#0E3B2B]/[0.02]">
                  <td className="py-2 px-2 font-medium text-[#0E3B2B] whitespace-nowrap">
                    {formatNum(player.rank)}
                  </td>
                  <td className="py-2 px-2 font-semibold text-[#0E3B2B] whitespace-nowrap">
                    <div>{player.id.toUpperCase()}</div>
                    {player.bettor ? (
                      <div className="text-[10px] font-normal text-[#0E3B2B]/65">押：{player.bettor}</div>
                    ) : null}
                    {player.tieNote ? (
                      <div className="text-[10px] font-normal text-[#8E640C]">{player.tieNote}</div>
                    ) : null}
                  </td>
                  <td className="py-2 px-1.5 text-right text-[#0E3B2B]/85 whitespace-nowrap">
                    <div>{formatNum(player.front)}</div>
                    {player.frontNet != null && (
                      <div className="text-[10px] text-[#0E3B2B]/55">净{player.frontNet}</div>
                    )}
                  </td>
                  <td className="py-2 px-1.5 text-right text-[#0E3B2B]/85 whitespace-nowrap">
                    <div>{formatNum(player.back)}</div>
                    {player.backNet != null && (
                      <div className="text-[10px] text-[#0E3B2B]/55">净{player.backNet}</div>
                    )}
                  </td>
                  <td className="py-2 px-1.5 text-right text-[#0E3B2B]/85 whitespace-nowrap">
                    {formatNum(player.gross)}
                  </td>
                  <td className="py-2 px-1.5 text-right text-[#0E3B2B]/70 whitespace-nowrap">
                    {player.handicap}
                  </td>
                  <td className="py-2 px-1.5 text-right font-semibold text-[#0E3B2B] whitespace-nowrap">
                    {formatNum(player.net)}
                  </td>
                  <td className="py-2 px-2 text-right whitespace-nowrap">
                    <span className={`inline-block px-1.5 py-0.5 text-[11px] font-semibold rounded-sm ${
                      player.result === '受罚' ? 'bg-rose-50 text-rose-800' :
                      player.result === '免罚' ? 'bg-[#F4E3B2] text-[#0E3B2B]' :
                      'bg-[#0E3B2B]/[0.06] text-[#0E3B2B]'
                    }`}>
                      {player.result}
                    </span>
                    {player.reason ? (
                      <div className="mt-0.5 text-[10px] text-[#0E3B2B]/65">{player.reason}</div>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}

export function ScoreActions(props: {
  hasCard: boolean;
  dirty: boolean;
  busy: boolean;
  conflict: boolean;
  onCancel: () => void;
  onDelete?: () => void;
}) {
  const { hasCard, dirty, busy, conflict, onCancel, onDelete } = props;

  return (
    <div className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        disabled={busy}
        onClick={onCancel}
        className="px-3.5 py-2 text-xs sm:text-sm font-medium rounded-sm border border-[#C59B42] bg-white text-[#0E3B2B] hover:bg-[#C59B42]/10 disabled:opacity-45 disabled:cursor-not-allowed"
      >
        取消
      </button>
      <button
        type="submit"
        disabled={!dirty || busy || conflict}
        className="px-3.5 py-2 text-xs sm:text-sm font-medium rounded-sm border border-[#0E3B2B] bg-[#0E3B2B] text-white hover:bg-[#0E3B2B]/90 disabled:opacity-45 disabled:cursor-not-allowed"
      >
        {busy ? '处理中…' : hasCard ? '更新成绩' : '提交成绩'}
      </button>
      {hasCard && !dirty && onDelete ? (
        <button
          type="button"
          disabled={busy}
          onClick={onDelete}
          className="px-3.5 py-2 text-xs sm:text-sm font-medium rounded-sm border border-rose-200 bg-rose-50 text-rose-800 hover:bg-rose-100 disabled:opacity-45 disabled:cursor-not-allowed"
        >
          删除成绩
        </button>
      ) : null}
    </div>
  );
}

export function ScoreFields(props: {
  values: Fields;
  onChange: (fields: Fields) => void;
  disabled: boolean;
}) {
  const { values, onChange, disabled } = props;

  const handleChange =
    (key: keyof Fields) =>
    (e: ChangeEvent<HTMLInputElement>) => {
      onChange({
        ...values,
        [key]: e.target.value,
      });
    };

  const inputClass =
    'mt-1 block w-full min-w-0 rounded-md border border-[#0E3B2B]/25 bg-white px-2.5 py-2 text-base text-[#0E3B2B] tabular-nums placeholder:text-[#0E3B2B]/40 focus:border-[#C59B42] focus:outline-none focus:ring-1 focus:ring-[#C59B42] disabled:bg-[#0E3B2B]/5 disabled:text-[#0E3B2B]/50 disabled:cursor-not-allowed';

  return (
    <div className="grid grid-cols-2 gap-3 w-full max-w-full">
      <label className="block text-xs font-medium text-[#0E3B2B]">
        <span>
          前九（1–9 洞）<span className="text-[#C59B42]">*</span>
        </span>
        <input
          type="number"
          name="front"
          inputMode="numeric"
          required
          min={25}
          max={95}
          step={1}
          disabled={disabled}
          value={values.front}
          onChange={handleChange('front')}
          placeholder="25-95"
          className={inputClass}
        />
      </label>

      <label className="block text-xs font-medium text-[#0E3B2B]">
        <span>
          后九（10–18 洞）<span className="text-[#C59B42]">*</span>
        </span>
        <input
          type="number"
          name="back"
          inputMode="numeric"
          required
          min={25}
          max={95}
          step={1}
          disabled={disabled}
          value={values.back}
          onChange={handleChange('back')}
          placeholder="25-95"
          className={inputClass}
        />
      </label>

      <div className="col-span-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
        <label className="block text-xs font-medium text-[#0E3B2B]">
          <span>保帕数</span>
          <input
            type="number"
            name="pars"
            inputMode="numeric"
            min={0}
            max={18}
            step={1}
            disabled={disabled}
            value={values.pars}
            onChange={handleChange('pars')}
            placeholder="0-18"
            className={inputClass}
          />
        </label>

        <label className="block text-xs font-medium text-[#0E3B2B]">
          <span>小鸟数</span>
          <input
            type="number"
            name="birdies"
            inputMode="numeric"
            min={0}
            max={18}
            step={1}
            disabled={disabled}
            value={values.birdies}
            onChange={handleChange('birdies')}
            placeholder="0-18"
            className={inputClass}
          />
        </label>

        <label className="block text-xs font-medium text-[#0E3B2B]">
          <span>老鹰数</span>
          <input
            type="number"
            name="eagles"
            inputMode="numeric"
            min={0}
            max={18}
            step={1}
            disabled={disabled}
            value={values.eagles}
            onChange={handleChange('eagles')}
            placeholder="0-18"
            className={inputClass}
          />
        </label>

        <label className="block text-xs font-medium text-[#0E3B2B]">
          <span>一杆进洞</span>
          <input
            type="number"
            name="holeInOnes"
            inputMode="numeric"
            min={0}
            max={18}
            step={1}
            disabled={disabled}
            value={values.holeInOnes}
            onChange={handleChange('holeInOnes')}
            placeholder="0-18"
            className={inputClass}
          />
        </label>
      </div>

      <label className="col-span-2 block text-xs font-medium text-[#0E3B2B]">
        <span>备注</span>
        <input
          type="text"
          name="note"
          maxLength={80}
          disabled={disabled}
          value={values.note}
          onChange={handleChange('note')}
          placeholder="最多80字"
          className={inputClass}
        />
      </label>
    </div>
  );
}
