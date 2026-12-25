import { useEffect, useState } from 'react';
import { Copy } from 'lucide-react';
import type { AuthUser, CoreMemberId, MastersPublicState, MastersScoreEntry } from '../types';
import { deleteMastersScore, getMyMastersScore, STORAGE_MODE, upsertMastersScore } from '../services/golfBackend';
import { calculateFinals, COMPETITORS, finalsReport, HANDICAPS, publicCards, validNine } from '../utils/mastersFinals';
import { encodeScoreExtrasInNote, parseScoreExtrasFromNote, stripScoreExtrasTags } from '../utils/scoreExtras';
import { ScoreDialog, ScoreLaunchButton } from './ScoreDialog';
import { FinalsBoard, ScoreActions, ScoreFields, type Fields } from './FinalsBoard';

interface Props {
  state: MastersPublicState;
  currentUser: AuthUser | null;
  onOpenAuth: (mode: 'login') => void;
  onFlash: (msg: string) => void;
  onRefreshState: () => Promise<void>;
  onScoresUpdated: (state: MastersPublicState) => void;
  onScoreDraftChange: (dirty: boolean) => void;
}

function fieldsFor(card?: MastersScoreEntry): Fields {
  const { eagles, holeInOnes } = parseScoreExtrasFromNote(card?.note);
  return {
    front: String(card?.front9 ?? ''), back: String(card?.back9 ?? ''),
    pars: String(card?.pars ?? ''), birdies: String(card?.birdies ?? ''),
    eagles: card ? String(eagles) : '',
    holeInOnes: card ? String(holeInOnes) : '',
    note: stripScoreExtrasTags(card?.note),
  };
}

function ScoreEditor({ state, viewer, onScoresUpdated, onScoreDraftChange, onClose }: Pick<Props,
  'state' | 'onScoresUpdated' | 'onScoreDraftChange'> & { viewer: CoreMemberId; onClose: (message?: string) => void }) {
  const [target, setTarget] = useState(viewer);
  const [draft, setDraft] = useState<{ fields: Fields; original?: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const published = Boolean(state.scores?.length);
  const submitted = state.submittedIds?.includes(target);
  const privateEntry = !published && submitted && viewer === target;
  const [ownCard, setOwnCard] = useState<MastersScoreEntry | null>(null);
  const [readError, setReadError] = useState(false);
  useEffect(() => {
    if (!privateEntry) return;
    let active = true;
    setReadError(false);
    setOwnCard(null);
    void getMyMastersScore().then((own) => {
      if (!active) return;
      if (own?.memberId === viewer) setOwnCard(own);
      else setReadError(true);
    }).catch(() => { if (active) setReadError(true); });
    return () => { active = false; };
  }, [privateEntry, viewer]);

  const card = published ? state.scores?.find((s) => s.memberId === target)
    : privateEntry ? ownCard ?? undefined : undefined;
  const values = draft?.fields ?? fieldsFor(card);
  const front9 = Number(values.front);
  const back9 = Number(values.back);
  const gross = validNine(front9) && validNine(back9) ? front9 + back9 : null;
  const dirty = draft !== null;
  const proxyBlocked = !published && viewer !== target && submitted;
  const conflict = dirty && draft.original !== card?.updatedAt;
  const blocked = Boolean(proxyBlocked || (privateEntry && !card) || conflict);
  const code = target.toUpperCase();

  useEffect(() => {
    onScoreDraftChange(dirty || busy);
    return () => onScoreDraftChange(false);
  }, [onScoreDraftChange, dirty, busy]);

  async function save(remove = false) {
    if (busy || blocked || (remove && published) || (!remove && !dirty)) return;
    const pars = Number(values.pars);
    const birdies = Number(values.birdies);
    const eagles = Number(values.eagles);
    const holeInOnes = Number(values.holeInOnes);
    if (remove) {
      const hint = target === 'lj' ? '' : '删除后需要重新交卡。';
      if (!card || !window.confirm(`确定删除 ${code} 的年终赛成绩？${hint}`)) return;
    } else {
      if (gross === null) return setMessage('请填写前九和后九杆数，各为 25 至 95 的整数。');
      if (![pars, birdies, eagles, holeInOnes].every((n) => Number.isInteger(n) && n >= 0) || pars + birdies + eagles + holeInOnes > 18) {
        return setMessage('保帕、小鸟、老鹰和一杆进洞须为非负整数，合计不超过 18 洞。');
      }
    }
    setBusy(true);
    setMessage('');
    try {
      const encodedNote = encodeScoreExtrasInNote(values.note, { eagles, holeInOnes }, 80);
      const updated = remove
        ? await deleteMastersScore(target)
        : await upsertMastersScore({ targetMemberId: target, front9, back9, pars, birdies, note: encodedNote });
      const saved = updated?.scores?.find((s) => s.memberId === target);
      if (!updated || updated.eventId !== 'masters-2026' || updated.scorePrivacy !== 'sealed-v1' ||
          !updated.submittedIds || updated.submittedIds.includes(target) === remove ||
          (updated.scores?.length && !remove && (saved?.front9 !== front9 || saved?.back9 !== back9))) {
        throw new Error('未能核实提交结果，请刷新成绩后核对。');
      }
      onScoresUpdated(updated);
      onClose(remove ? `已删除 ${code} 的成绩。` : `已保存 ${code} 的成绩。`);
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
              {[...COMPETITORS, 'lj' as const].map((id) => (
                <option key={id} value={id} disabled={!published && id !== viewer && state.submittedIds?.includes(id)}>
                  {id.toUpperCase()}{id === 'lj' ? '（不排名）' : ''}
                </option>
              ))}
            </select>
          </label>
        )}
        {privateEntry && !card && <p role="status">{readError
          ? '无法读取本人成绩，请关闭并刷新后重试。' : '正在读取本人成绩…'}</p>}
        {proxyBlocked && <p role="alert">该球友已经交卡，公布前仅本人可以修改。</p>}
        {!published && <p className="text-xs text-[#385645]">交齐前只有本人能查看和修改已交成绩。六人交齐后公布并锁定，仅 JMH 可纠错。</p>}
        <ScoreFields values={values} disabled={busy || blocked} onChange={(fields) => {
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
            hasCard={Boolean(card)} dirty={dirty} busy={busy} conflict={blocked}
            onCancel={() => onClose()}
            onDelete={published ? undefined : () => void save(true)}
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
  const submitted = state.submittedIds?.includes(viewer);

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
  const cards = publicCards(state.scores ?? [], state.submittedIds);
  const board = calculateFinals(cards.scores, cards.submittedIds, state.bets ?? []);
  const guest = cards.scores.find((s) => s.memberId === 'lj');
  const secure = STORAGE_MODE === 'local' || state.scorePrivacy === 'sealed-v1';
  const canEdit = viewer && (!board.allSubmitted || viewer === 'jmh' || (viewer === 'lj' && !guest));
  const { onRefreshState } = props;
  useEffect(() => {
    if (STORAGE_MODE !== 'supabase' || board.allSubmitted || !secure) return;
    // Update open scoreboards on match day, even for a spectator waiting for the last card.
    const timer = window.setInterval(() => {
      const date = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
      if (!document.hidden && (date === '2026-12-26' || cards.submittedIds.length > 0)) void onRefreshState();
    }, 15000);
    return () => window.clearInterval(timer);
  }, [board.allSubmitted, cards.submittedIds.length, onRefreshState, secure]);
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
      {secure && board.allSubmitted && (
        <p className="text-sm font-semibold text-[#14533C]">六人已交齐，成绩已锁定。如需纠错，请联系 JMH。</p>
      )}
      {!secure ? (
        <p role="status" className="rounded-xl bg-amber-50 p-3 text-sm text-amber-950">
          正在等待数据库启用成绩保密，暂不能交卡。请稍后刷新。
        </p>
      ) : canEdit ? (
        <ScoreEntry key={viewer} viewer={viewer} state={{ ...state, ...cards }} onScoresUpdated={props.onScoresUpdated}
          onScoreDraftChange={props.onScoreDraftChange} />
      ) : !currentUser && !board.allSubmitted && (
        <ScoreLaunchButton label="登录后提交成绩" onClick={() => onOpenAuth('login')} />
      )}
      {secure && (board.allSubmitted || (viewer && cards.submittedIds.includes(viewer))) && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#F5F3E8] p-3 text-xs text-[#14533C]">
          <span>{board.allSubmitted ? '已交齐，可查看每周战报、历史交锋和荣誉。' : '你已交卡。六人交齐后，战报、交锋和荣誉会自动更新。'}</span>
          <button type="button" className="rounded-lg bg-[#14533C] px-3 py-2 font-bold text-white"
            onClick={() => {
              window.history.replaceState(null, '', '#squad');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}>查看球友首页</button>
        </div>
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
