import type { martialProfile, PickEntry } from '../utils/clubExtras';
import { useEffect, useState } from 'react';
import { Award, Check, Lock, LogIn, Sparkles, Users } from 'lucide-react';

export function FunPrediction({
  event,
  deadline,
  players,
  locked, pending,
  result,
  saved,
  canPlay,
  onLogin,
  onSave,
  scope,
  board, insights, revealed,
}: {
  insights?: Record<string,ReturnType<typeof martialProfile>>;
  revealed?: PickEntry[];
  event: string;
  deadline: string;
  players: string[];
  locked: boolean;
  pending?: string;
  result: string;
  saved?: { pick: string; total: number };
  canPlay: boolean;
  onLogin: () => void;
  onSave: (pick: string, total: number) => Promise<void>;
  scope: string;
  board: { name: string; points: number; me: boolean }[];
}) {
  const [pick, setPick] = useState(saved?.pick ?? '');
  const [total, setTotal] = useState(saved ? String(saved.total) : '');
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [ok, setOk] = useState(false);

  useEffect(() => {
    if (!dirty) {
      setPick(saved?.pick ?? '');
      setTotal(saved ? String(saved.total) : '');
    }
  }, [saved?.pick, saved?.total, dirty]);

  const parsedTotal = Number(total);
  const validTotal = Number.isInteger(parsedTotal) && parsedTotal >= 50 && parsedTotal <= 190;
  const selected = insights?.[pick];
  const rival = selected && players.find(id=>(insights?.[id]?.stageNum ?? 0) > selected.stageNum);
  const editable = canPlay && !locked && !pending;

  const handleSave = async () => {
    if (!editable || saving || !players.includes(pick) || !validTotal) return;
    setSaving(true);
    setError('');
    setOk(false);
    try {
      await onSave(pick, parsedTotal);
      setDirty(false);
      setOk(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : '保存失败，请重试');
    } finally {
      setSaving(false);
    }
  };

  let rank = 1;
  return (
    <section
      {...(dirty ? { 'data-update-draft': '' } : {})}
      className="min-w-0 rounded-2xl border border-[#E5C16C]/30 bg-[#0E3B2B] p-4 text-[#FAF6EE] shadow-lg"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <h3 className="text-base font-semibold tracking-tight text-[#E5C16C] break-words">
            {event || '赛前趣味预测'}
          </h3>
          <p className="mt-1 text-xs text-[#FAF6EE]/75 break-words">
            截止：{deadline}（吉隆坡）· {scope}
          </p>
        </div>
      </div>

      {result && (
        <div className="mt-3 rounded-xl border border-[#E5C16C]/25 bg-[#FAF6EE]/5 px-3 py-2 text-xs text-[#E5C16C] break-words">
          赛果：{result}
        </div>
      )}

      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <div className="min-w-0 space-y-3 rounded-xl border border-[#FAF6EE]/10 bg-[#FAF6EE]/[0.04] p-3">
          <div className="flex items-center justify-between gap-2 text-xs text-[#FAF6EE]/80">
            <span className="inline-flex items-center gap-1 font-medium text-[#E5C16C]">
              <Sparkles className="h-3.5 w-3.5 shrink-0" />
              最低总杆预测
            </span>
            {locked && (
              <span className="inline-flex items-center gap-1 rounded-full bg-[#FAF6EE]/10 px-2 py-0.5 text-[11px]">
                <Lock className="h-3 w-3" /> 已封盘
              </span>
            )}
          </div>

          <p className="text-[11px] leading-relaxed text-[#FAF6EE]/70">
            猜中最低总杆球友得 3 分，并列也算。猜中所选球友的杆数加 2 分，差 1 杆加 1 分。积分仅供娱乐。
          </p>

          {saved && (
            <div className="rounded-lg border border-[#E5C16C]/30 bg-[#E5C16C]/10 px-2.5 py-1.5 text-xs">
              我的预测：<span className="font-semibold text-[#E5C16C]">{saved.pick.toUpperCase()}</span> ·{' '}
              <span className="font-semibold tabular-nums">{saved.total}</span> 杆
            </div>
          )}

          {pending ? (
            <p role="status" className="flex items-center gap-2 rounded-lg bg-white/10 p-3 text-sm">
              <Users size={16} />{pending}
            </p>
          ) : !canPlay && !locked ? (
            <button
              type="button"
              onClick={onLogin}
              aria-label="登录后参与预测"
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#E5C16C] px-3 py-2 text-xs font-semibold text-[#0E3B2B] transition hover:bg-[#E5C16C]/90"
            >
              <LogIn className="h-3.5 w-3.5" /> 登录后参与预测
            </button>
          ) : players.length === 0 ? (
            <div className="flex items-center gap-2 rounded-lg border border-dashed border-[#FAF6EE]/20 px-3 py-4 text-xs text-[#FAF6EE]/65">
              <Users className="h-4 w-4 shrink-0" /> 等待名单公布
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5" role="group" aria-label="选择最低总杆球友">
                {players.map((p) => {
                  const active = pick === p;
                  return (
                    <button
                      key={p}
                      type="button"
                      disabled={!editable || saving}
                      onClick={() => {
                        setPick(p);
                        setDirty(true);
                        setOk(false);
                      }}
                      aria-label={`选择球友 ${p.toUpperCase()}`}
                      aria-pressed={active}
                      className={`rounded-lg border px-0.5 py-1.5 text-xs font-semibold tracking-wide transition disabled:opacity-50 ${
                        active
                          ? 'border-[#E5C16C] bg-[#E5C16C] text-[#0E3B2B]'
                          : 'border-[#FAF6EE]/20 bg-[#FAF6EE]/5 text-[#FAF6EE] hover:border-[#E5C16C]/50'
                      }`}
                    >
                      {p.toUpperCase()}
                      {insights?.[p] && <span className="block text-[11px] font-normal tracking-normal">
                        {insights[p]?.title}<br/>PB {insights[p]?.pb}
                      </span>}
                    </button>
                  );
                })}
              </div>

              {selected && <div className="space-y-1 rounded-lg bg-white/10 p-2.5 text-xs leading-relaxed">
                <strong className="text-[#E5C16C]">{selected.title} · {selected.stageLabel}</strong>
                <p>功力 {selected.percent}%{selected.count > 0 && ` · 近${selected.count}场均杆 ${selected.average}`}</p>
                {!locked && <>
                  <p>{rival ? '越级挑战 '+rival.toUpperCase()+'！' : '守擂之战！'}
                    {validTotal && parsedTotal < selected.pb ? '猜他突破档案 PB '+(selected.pb-parsedTotal)+' 杆。' : '能否打出 '+(selected.pb-1)+' 杆，突破档案 PB？'}</p>
                  {selected.comeback>0 && <p>曾在后九比前九少打 {selected.comeback} 杆，这次能否后程发力？</p>}
                </>}
              </div>}
              <div className="flex items-center gap-2">
                <input
                  inputMode="numeric"
                  type="number"
                  min={50}
                  max={190}
                  step={1}
                  disabled={!editable || saving}
                  value={total}
                  onChange={(e) => {
                    setTotal(e.target.value);
                    setDirty(true);
                    setOk(false);
                  }}
                  placeholder="总杆 50–190"
                  aria-label="预测18洞总杆数"
                  className="min-w-0 flex-1 rounded-lg border border-[#FAF6EE]/20 bg-[#0E3B2B] px-2.5 py-1.5 text-base tabular-nums text-[#FAF6EE] placeholder:text-[#FAF6EE]/40 focus:border-[#E5C16C] focus:outline-none disabled:opacity-50"
                />
                <button
                  type="button"
                  disabled={!editable || saving || !players.includes(pick) || !validTotal}
                  onClick={handleSave}
                  aria-label="保存预测"
                  className="shrink-0 rounded-lg bg-[#E5C16C] px-3 py-1.5 text-xs font-semibold text-[#0E3B2B] transition hover:bg-[#E5C16C]/90 disabled:opacity-40"
                >
                  {saving ? '保存中…' : '保存'}
                </button>
              </div>
              {error && <p className="text-[11px] text-rose-300">{error}</p>}
              {ok && (
                <p className="inline-flex items-center gap-1 text-[11px] text-emerald-300">
                  <Check className="h-3 w-3" /> 已保存预测
                </p>
              )}
            </>
          )}
        </div>

        <div className="min-w-0 rounded-xl border border-[#FAF6EE]/10 bg-[#FAF6EE]/[0.04] p-3">
          {!!revealed?.length && <div className="mb-4 space-y-1 text-xs">
            <strong className="text-[#E5C16C]">本场预测揭晓</strong>
            {revealed.map(p=><p key={p.name}>{p.name} 选了 {p.pick.toUpperCase()} · {p.total} 杆</p>)}
          </div>}
          <div className="mb-2 flex items-center gap-1.5 text-xs font-medium text-[#E5C16C]">
            <Award className="h-3.5 w-3.5 shrink-0" /> 比赛当月积分榜
          </div>
          {board.length === 0 ? (
            <p className="py-4 text-center text-xs text-[#FAF6EE]/60">暂无积分记录</p>
          ) : (
            <ul className="space-y-1.5">
              {board.map((row, i) => {
                if (i > 0 && row.points !== board[i - 1].points) rank = i + 1;
                return (
                  <li
                    key={`${row.name}-${i}`}
                    className={`flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-xs ${
                      row.me ? 'border border-[#E5C16C]/50 bg-[#E5C16C]/15 font-semibold' : 'bg-[#FAF6EE]/5'
                    }`}
                  >
                    <span className="min-w-0 truncate">
                      <span className="mr-2 inline-block w-4 tabular-nums text-[#E5C16C]">{rank}</span>
                      {row.name}
                    </span>
                    <span className="shrink-0 tabular-nums text-[#E5C16C]">{row.points} 分</span>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}
