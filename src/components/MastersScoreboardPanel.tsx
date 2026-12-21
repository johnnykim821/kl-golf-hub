import { useEffect, useState } from 'react';
import { Copy } from 'lucide-react';
import type { AuthUser, CoreMemberId, MastersPublicState, MastersScoreEntry } from '../types';
import { deleteMastersScore, upsertMastersScore } from '../services/golfBackend';
import { calculateFinals, COMPETITORS, finalsReport, HANDICAPS, validNine } from '../utils/mastersFinals';
import { ScoreDialog, ScoreLaunchButton } from './ScoreDialog';
import { FinalsBoard, ScoreActions, ScoreFields, type Fields } from './FinalsBoard';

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

function ScoreEditor({ state, viewer, onScoresUpdated, onScoreDraftChange, onClose }: Pick<Props,
  'state' | 'onScoresUpdated' | 'onScoreDraftChange'> & { viewer: CoreMemberId; onClose: (message?: string) => void }) {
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
    if (busy || conflict || (!remove && !dirty)) return;
    const pars = Number(values.pars);
    const birdies = Number(values.birdies);
    if (remove) {
      const hint = target === 'lj' ? '' : '六人重新交齐前将暂停排名。';
      if (!card || !window.confirm(`确定删除 ${code} 的年终赛成绩？${hint}`)) return;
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
      onClose(remove ? `已删除 ${code} 的成绩。` : `已保存 ${code} 的成绩，共 ${gross} 杆。`);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : '未能核实成绩，请刷新后核对。');
    } finally {
      setBusy(false);
    }
  }

  function dismiss() {
    if (!busy && (!dirty || window.confirm('关闭后会放弃本次填写的内容，确定关闭吗？'))) onClose();
  }

  return (
    <ScoreDialog title={`${card ? '修改成绩' : '提交成绩'} · ${code}`} busy={busy} onDismiss={dismiss}>
      <form onSubmit={(e) => { e.preventDefault(); void save(); }}
        className="space-y-4 text-sm text-[#0E3B2B]">
        {viewer === 'jmh' && (
          <label className="flex items-center text-xs font-bold">录入球友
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
        <ScoreFields values={values} disabled={busy || conflict} onChange={(fields) => {
          setDraft({ fields, original: card?.updatedAt });
          setMessage('');
        }} />
        {conflict && <p role="alert">这张成绩卡已有更新，请点击「取消」并核对最新成绩。</p>}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs font-bold tabular-nums">
            总杆 {gross ?? '—'} · {target === 'lj' ? '同场记录，不参与排名' :
              `让杆 ${HANDICAPS[target]} · 净杆 ${gross === null ? '—' : gross - HANDICAPS[target]}`}
          </div>
          <ScoreActions
            hasCard={Boolean(card)} dirty={dirty} busy={busy} conflict={conflict}
            onCancel={() => onClose()}
            onDelete={() => void save(true)}
          />
        </div>
        {message && <p role="status" className="text-xs font-semibold">{message}</p>}
      </form>
    </ScoreDialog>
  );
}

function ScoreEntry({ viewer, state, onScoresUpdated, onScoreDraftChange }: Pick<Props,
  'state' | 'onScoresUpdated' | 'onScoreDraftChange'> & { viewer: CoreMemberId }) {
  const [open, setOpen] = useState(false);
  const [notice, setNotice] = useState('');
  const submitted = state.scores?.some((s) => s.memberId === viewer);

  return (
    <div>
      <ScoreLaunchButton
        label={submitted ? '修改成绩' : '提交成绩'}
        onClick={() => { setNotice(''); setOpen(true); }}
      />
      {notice && <p role="status" className="mt-2 text-center text-sm font-semibold text-[#14533C]">{notice}</p>}
      {open && (
        <ScoreEditor state={state} viewer={viewer} onScoresUpdated={onScoresUpdated}
          onScoreDraftChange={onScoreDraftChange}
          onClose={(msg) => { setOpen(false); setNotice(msg ?? ''); }} />
      )}
    </div>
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
      onFlash(board.allSubmitted ? '已复制大赛成绩和排名。' : '已复制交卡进度。');
    } catch {
      onFlash('无法复制，请检查剪贴板权限。');
    }
  }
  return (
    <>
      {viewer ? (
        <ScoreEntry key={viewer} viewer={viewer} state={state} onScoresUpdated={props.onScoresUpdated}
          onScoreDraftChange={props.onScoreDraftChange} />
      ) : !currentUser && (
        <ScoreLaunchButton label="登录后提交成绩" onClick={() => onOpenAuth('login')} />
      )}
      <FinalsBoard {...board} />
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#385645]">
        <span>LJ · 同场不排名{guest ? ` · 总杆 ${guest.front9 + guest.back9}` : ''}</span>
        <button type="button" onClick={copyReport} className="inline-flex items-center gap-1 rounded-lg border border-[#14533C]/25 px-3 py-2 font-semibold">
          <Copy className="h-3.5 w-3.5" /> 复制{!board.allSubmitted ? '交卡进度' : board.complete ? '最终战报' : '待裁定成绩'}
        </button>
      </div>
    </>
  );
}
