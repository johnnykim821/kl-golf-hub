import { useEffect, useState } from 'react';
import { Copy, PencilLine, Trash2 } from 'lucide-react';
import type { AuthUser, CoreMemberId, MastersPublicState, MastersScoreEntry } from '../types';
import { deleteMastersScore, upsertMastersScore } from '../services/golfBackend';
import { calculateFinals, COMPETITORS, finalsReport, HANDICAPS, validNine } from '../utils/mastersFinals';
import { FinalsBoard, ScoreFields, type Fields } from './FinalsBoard';

interface Props {
  state: MastersPublicState;
  currentUser: AuthUser | null;
  onOpenAuth: (mode: 'login') => void;
  onFlash: (msg: string) => void;
  onScoresUpdated: (state: MastersPublicState) => void;
  onScoreDraftChange: (dirty: boolean) => void;
}

function fieldsFor(card?: MastersScoreEntry): Fields {
  return {
    front: String(card?.front9 ?? ''), back: String(card?.back9 ?? ''),
    pars: String(card?.pars ?? ''), birdies: String(card?.birdies ?? ''), note: card?.note ?? '',
  };
}

function ScoreEditor({ state, viewer, onScoresUpdated, onScoreDraftChange }: Pick<Props,
  'state' | 'onScoresUpdated' | 'onScoreDraftChange'> & { viewer: CoreMemberId }) {
  const [target, setTarget] = useState(viewer);
  const [draft, setDraft] = useState<{ fields: Fields; original?: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const card = state.scores?.find((s) => s.memberId === target);
  const values = draft?.fields ?? fieldsFor(card);
  const front9 = Number(values.front);
  const back9 = Number(values.back);
  const gross = validNine(front9) && validNine(back9) ? front9 + back9 : null;
  const dirty = draft !== null;
  const conflict = dirty && draft.original !== card?.updatedAt;
  const code = target.toUpperCase();

  useEffect(() => {
    onScoreDraftChange(dirty || busy);
    return () => onScoreDraftChange(false);
  }, [onScoreDraftChange, dirty, busy]);

  async function save(remove = false) {
    if (busy || conflict) return;
    const pars = Number(values.pars);
    const birdies = Number(values.birdies);
    if (remove) {
      if (!card || !window.confirm(`确定删除 ${code} 的年终赛成绩？删除后将重新计算排名。`)) return;
    } else {
      if (gross === null) return setMessage('请填写前九和后九杆数，各为 25 至 95 的整数。');
      if (![pars, birdies].every((n) => Number.isInteger(n) && n >= 0) || pars + birdies > 18) {
        return setMessage('保帕和小鸟须为非负整数，合计不超过 18 洞。');
      }
    }
    setBusy(true);
    setMessage('');
    try {
      const updated = remove
        ? await deleteMastersScore(target)
        : await upsertMastersScore({ targetMemberId: target, front9, back9, pars, birdies, note: values.note });
      const saved = updated?.scores?.find((s) => s.memberId === target);
      if (!updated || updated.eventId !== 'masters-2026' || !Array.isArray(updated.scores) ||
          (remove ? Boolean(saved) : saved?.front9 !== front9 || saved?.back9 !== back9)) {
        throw new Error('未能核实提交结果，请刷新成绩后核对。');
      }
      onScoresUpdated(updated);
      setDraft(null);
      setMessage(remove ? `已删除 ${code} 的成绩。` : `已保存 ${code} 的成绩，共 ${gross} 杆。`);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : '未能核实成绩，请刷新后核对。');
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={(e) => { e.preventDefault(); void save(); }}
      className="space-y-3 rounded-xl border border-[#14533C]/20 bg-[#F3F8F5] p-3 text-sm text-[#0E3B2B] sm:p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="inline-flex items-center gap-2 font-bold">
          <PencilLine className="h-4 w-4" /> 赛后交卡 · {code}
        </h3>
        {viewer === 'jmh' && (
          <label className="text-xs">录入球友
            <select className="ml-2 rounded border border-[#14533C]/30 bg-white p-2" value={target} disabled={busy}
              onChange={(e) => {
                if (dirty && !window.confirm('切换球友会放弃未保存的成绩，继续吗？')) return;
                setTarget(e.target.value as CoreMemberId);
                setDraft(null);
                setMessage('');
              }}>
              {COMPETITORS.map((id) => <option key={id} value={id}>{id.toUpperCase()}</option>)}
              <option value="lj">LJ（不排名）</option>
            </select>
          </label>
        )}
      </div>
      <ScoreFields values={values} disabled={busy || conflict} onChange={(fields) => {
        setDraft({ fields, original: card?.updatedAt });
        setMessage('');
      }} />
      {conflict && <p role="alert">这张成绩卡已有更新，请放弃草稿并核对最新成绩。</p>}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="text-xs font-bold tabular-nums">
          总杆 {gross ?? '—'} · {target === 'lj' ? '同场记录，不参与排名' :
            `让杆 ${HANDICAPS[target]} · 净杆 ${gross === null ? '—' : gross - HANDICAPS[target]}`}
        </div>
        <div className="flex flex-wrap items-center gap-3 text-xs font-semibold">
          {dirty ? (
            <button type="button" disabled={busy} onClick={() => { setDraft(null); setMessage(''); }}>放弃草稿</button>
          ) : card && (
            <button type="button" disabled={busy} onClick={() => void save(true)} className="inline-flex items-center gap-1 text-rose-800">
              <Trash2 className="h-3.5 w-3.5" /> 删除成绩
            </button>
          )}
          <button type="submit" disabled={busy || conflict || !dirty}
            className="rounded-lg bg-[#0E3B2B] px-4 py-2.5 text-white disabled:opacity-50">
            {busy ? '处理中…' : card ? '更新成绩' : '提交成绩'}
          </button>
        </div>
      </div>
      {message && <p role="status" className="text-xs font-semibold">{message}</p>}
    </form>
  );
}

export function MastersScoreboardPanel(props: Props) {
  const { state, currentUser, onOpenAuth, onFlash } = props;
  const viewer = currentUser?.squadMemberId;
  const scores = state.scores ?? [];
  const board = calculateFinals(scores);
  const guest = scores.find((s) => s.memberId === 'lj');
  async function copyReport() {
    try {
      await navigator.clipboard.writeText(finalsReport(board));
      onFlash('已复制大赛成绩和排名。');
    } catch {
      onFlash('无法复制，请检查剪贴板权限。');
    }
  }
  return (
    <>
      <FinalsBoard {...board} />
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#385645]">
        <span>LJ · 同场不排名{guest ? ` · 总杆 ${guest.front9 + guest.back9}` : ''}</span>
        <button type="button" onClick={copyReport} className="inline-flex items-center gap-1 rounded-lg border border-[#14533C]/25 px-3 py-2 font-semibold">
          <Copy className="h-3.5 w-3.5" /> 复制{board.complete ? '最终战报' : '暂榜'}
        </button>
      </div>
      {viewer ? (
        <ScoreEditor key={viewer} viewer={viewer} state={state} onScoresUpdated={props.onScoresUpdated}
          onScoreDraftChange={props.onScoreDraftChange} />
      ) : !currentUser && (
        <button type="button" onClick={() => onOpenAuth('login')} className="rounded-lg bg-[#0E3B2B] px-4 py-2 text-sm font-semibold text-white">
          球友登录后交卡
        </button>
      )}
    </>
  );
}
