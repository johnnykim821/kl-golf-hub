import { useEffect, useId, useState, type FormEvent } from 'react';
import { ScoreDialog } from './ScoreDialog';
import { ScoreFields, type Fields } from './FinalsBoard';
import { validNine } from '../utils/mastersFinals';
import { parseScoreExtrasFromNote, stripScoreExtrasTags } from '../utils/scoreExtras';
import type { CoreMemberId, RoundRecord } from '../types';

export type WeeklyDraft = Fields & {
  date: string;
  course: string;
};

export interface WeeklyScoreDialogProps {
  initial: {
    date: string;
    course: string;
    note: string;
    saved?: RoundRecord;
    fromBooking?: boolean;
  };
  prefill?: (date: string) => WeeklyScoreDialogProps['initial'];
  initialTarget: CoreMemberId;
  targets: CoreMemberId[];
  onSave: (target: CoreMemberId, value: WeeklyDraft) => Promise<void>;
  onClose: () => void;
  onScoreDraftChange: (active: boolean) => void;
}

function createInitialDraft(initial: WeeklyScoreDialogProps['initial']): WeeklyDraft {
  const { saved } = initial;
  const note = saved?.note ?? initial.note;
  const { eagles, holeInOnes } = parseScoreExtrasFromNote(note);
  return {
    date: initial.date,
    course: initial.course,
    front: saved ? String(saved.front9) : '',
    back: saved ? String(saved.back9) : '',
    pars: saved ? String(saved.pars) : '',
    birdies: saved ? String(saved.birdies) : '',
    eagles: eagles > 0 ? String(eagles) : '',
    holeInOnes: holeInOnes > 0 ? String(holeInOnes) : '',
    note: stripScoreExtrasTags(note),
  };
}

export function WeeklyScoreDialog({
  initial,
  initialTarget,
  prefill,
  targets,
  onSave,
  onClose,
  onScoreDraftChange,
}: WeeklyScoreDialogProps) {
  const [target, setTarget] = useState<CoreMemberId>(initialTarget);
  const [draft, setDraft] = useState<WeeklyDraft>(() => createInitialDraft(initial));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const targetSelectId = useId();
  const dateInputId = useId();
  const courseInputId = useId();

  useEffect(() => {
    onScoreDraftChange(true);
    return () => {
      onScoreDraftChange(false);
    };
  }, [onScoreDraftChange]);

  const original = createInitialDraft(initial);
  const dirty = (Object.keys(original) as (keyof WeeklyDraft)[]).some(key => draft[key] !== original[key]);
  const front = Number(draft.front);
  const back = Number(draft.back);
  const totalScore = validNine(front) && validNine(back) ? front + back : null;

  const handleDismiss = () => {
    if (busy) return;
    if (dirty && !window.confirm('当前有未保存的成绩改动，确定放弃并关闭吗？')) {
      return;
    }
    onClose();
  };

  const handleTargetChange = (nextTarget: CoreMemberId) => {
    if (busy || nextTarget === target) return;
    if (dirty && !window.confirm('切换球友将清空当前未保存的改动，确定继续吗？')) {
      return;
    }
    setTarget(nextTarget);
    setDraft(createInitialDraft(initial));
    setError(null);
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (busy) return;

    if (!draft.date || !draft.course.trim()) return setError('请填写下场日期和球场。');
    if (totalScore === null) return setError('前九和后九杆数各为 25 至 95 的整数。');
    const pars = Number(draft.pars);
    const birdies = Number(draft.birdies);
    const eagles = Number(draft.eagles);
    const holeInOnes = Number(draft.holeInOnes);
    if (![pars, birdies, eagles, holeInOnes].every((n) => Number.isInteger(n) && n >= 0) || pars + birdies + eagles + holeInOnes > 18) {
      return setError('保帕、小鸟、老鹰和一杆进洞须为非负整数，合计不超过 18 洞。');
    }

    setBusy(true);
    setError(null);
    try {
      await onSave(target, { ...draft, course: draft.course.trim() });
      onClose();
    } catch (err) {
      const message =
        err instanceof Error && err.message.trim() !== ''
          ? err.message
          : '保存成绩失败，请稍后重试。';
      setError(message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <ScoreDialog
      title={`${initial.saved ? '修改成绩' : initial.fromBooking ? '提交成绩' : '完赛录成绩'} · ${target.toUpperCase()}`}
      busy={busy}
      onDismiss={handleDismiss}
    >
      <form
        onSubmit={handleSubmit}
        noValidate
        className="w-full min-w-0 space-y-4 text-emerald-950"
      >
        {targets.length > 1 && (
          <div className="min-w-0">
            <label
              htmlFor={targetSelectId}
              className="mb-1 block text-xs font-semibold tracking-wide text-emerald-900"
            >
              选择球友
            </label>
            <select
              id={targetSelectId}
              value={target}
              disabled={busy}
              onChange={(e) => handleTargetChange(e.target.value as CoreMemberId)}
              className="w-full min-w-0 rounded-lg border border-emerald-800/30 bg-white px-3 py-2 text-sm font-medium text-emerald-950 shadow-xs focus:border-amber-600 focus:ring-2 focus:ring-amber-500/30 focus:outline-none disabled:cursor-not-allowed disabled:opacity-60"
            >
              {targets.map((memberId) => (
                <option key={memberId} value={memberId}>
                  {memberId.toUpperCase()}
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="min-w-0">
            <label
              htmlFor={dateInputId}
              className="mb-1 block text-xs font-semibold tracking-wide text-emerald-900"
            >
              日期 <span className="text-amber-700">*</span>
            </label>
            <input
              id={dateInputId}
              type="date"
              readOnly={initial.fromBooking}
              required
              disabled={busy}
              value={draft.date}
              onChange={(e) => {
                const date = e.target.value;
                const previous = prefill?.(draft.date);
                const next = prefill?.(date);
                // Only replace untouched booking fields when switching rounds.
                setDraft({
                  ...draft, date,
                  course: next && draft.course === previous?.course ? next.course : draft.course,
                  note: next && draft.note === previous?.note ? next.note : draft.note,
                });
              }}
              className="w-full min-w-0 rounded-lg border border-emerald-800/30 bg-white px-3 py-2 text-sm text-emerald-950 shadow-xs focus:border-amber-600 focus:ring-2 focus:ring-amber-500/30 focus:outline-none disabled:cursor-not-allowed disabled:opacity-60"
            />
          </div>

          <div className="min-w-0">
            <label
              htmlFor={courseInputId}
              className="mb-1 block text-xs font-semibold tracking-wide text-emerald-900"
            >
              球场 <span className="text-amber-700">*</span>
            </label>
            <input
              id={courseInputId}
              type="text"
              readOnly={initial.fromBooking}
              required
              disabled={busy}
              value={draft.course}
              onChange={(e) => setDraft({ ...draft, course: e.target.value })}
              placeholder="输入球场名称"
              className="w-full min-w-0 rounded-lg border border-emerald-800/30 bg-white px-3 py-2 text-sm text-emerald-950 shadow-xs focus:border-amber-600 focus:ring-2 focus:ring-amber-500/30 focus:outline-none disabled:cursor-not-allowed disabled:opacity-60"
            />
          </div>
        </div>

        <ScoreFields
          values={draft}
          onChange={(fields) => setDraft({ ...draft, ...fields })}
          disabled={busy}
        />

        {totalScore !== null && (
          <div className="flex items-center justify-between rounded-lg border border-amber-500/40 bg-emerald-950 px-3.5 py-2.5 text-amber-300">
            <span className="text-xs font-medium tracking-wide text-emerald-100">
              总杆数
            </span>
            <span className="text-lg font-bold tabular-nums text-amber-400">
              {totalScore} 杆
            </span>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-xs font-medium text-red-700"
          >
            {error}
          </div>
        )}

        <div className="flex items-center justify-end gap-2.5 border-t border-emerald-900/15 pt-3">
          <button
            type="button"
            disabled={busy}
            onClick={initial.fromBooking ? handleDismiss : onClose}
            className="rounded-lg border border-emerald-800/30 bg-white px-3.5 py-2 text-sm font-medium text-emerald-900 transition-colors hover:bg-emerald-50 disabled:cursor-not-allowed disabled:opacity-60"
          >
            取消
          </button>
          <button
            type="submit"
            disabled={busy}
            className="rounded-lg bg-emerald-900 px-4 py-2 text-sm font-semibold text-amber-300 shadow-sm transition-colors hover:bg-emerald-800 focus:ring-2 focus:ring-amber-500/50 focus:outline-none disabled:cursor-not-allowed disabled:opacity-60"
          >
            {busy ? '保存中...' : initial.saved ? '更新成绩' : '保存成绩'}
          </button>
        </div>
      </form>
    </ScoreDialog>
  );
}
