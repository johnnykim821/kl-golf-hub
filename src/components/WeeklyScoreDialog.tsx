import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { ScoreDialog } from './ScoreDialog';
import { ScoreFields, type Fields } from './FinalsBoard';
import { HolePad } from './HolePad';
import { summarize } from '../utils/holeScores';
import { validNine } from '../utils/mastersFinals';
import { parseScoreExtrasFromNote, stripScoreExtrasTags } from '../utils/scoreExtras';
import type { CoreMemberId, RoundRecord } from '../types';

export type WeeklyDraft = Fields & {
  date: string;
  course: string;
  byHole?: boolean;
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
  holes?: {
    pars: readonly number[];
    strokes: (number | null)[];
    onPick: (index: number, value: number | null) => void;
    startHole: number;
    message: string;
    pending: boolean;
  };
  onSave: (target: CoreMemberId, value: WeeklyDraft) => Promise<void>;
  onClose: () => void;
  onScoreDraftChange: (active: boolean) => void;
}

function formatRelative(relative: number): string {
  if (relative === 0) return 'E';
  return relative > 0 ? `+${relative}` : String(relative);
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
  holes,
  onSave,
  onClose,
  onScoreDraftChange,
}: WeeklyScoreDialogProps) {
  const bookingHoles = initial.fromBooking ? holes : undefined;
  const summary = bookingHoles ? summarize(bookingHoles.pars, bookingHoles.strokes) : null;
  const hasRecordedHoles = summary !== null && summary.played > 0;

  const [target, setTarget] = useState<CoreMemberId>(initialTarget);
  const [draft, setDraft] = useState<WeeklyDraft>(() => createInitialDraft(initial));
  const [mode, setMode] = useState<'quick' | 'holes'>(() =>
    hasRecordedHoles ? 'holes' : 'quick'
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const manualModeRef = useRef(false);
  const autoSwitchedRef = useRef(hasRecordedHoles);

  const targetSelectId = useId();
  const dateInputId = useId();
  const courseInputId = useId();

  useEffect(() => {
    onScoreDraftChange(true);
    return () => {
      onScoreDraftChange(false);
    };
  }, [onScoreDraftChange]);

  useEffect(() => {
    if (!bookingHoles || manualModeRef.current || autoSwitchedRef.current || !hasRecordedHoles) {
      return;
    }
    autoSwitchedRef.current = true;
    setMode('holes');
  }, [bookingHoles, hasRecordedHoles]);

  const holeMode = Boolean(bookingHoles && mode === 'holes');
  const isHoleRoundComplete = summary !== null && summary.played === 18;

  const original = createInitialDraft(initial);
  const footer = useRef<HTMLDivElement>(null);
  const wasComplete = useRef(isHoleRoundComplete);
  useEffect(() => {
    if (holeMode && isHoleRoundComplete && !wasComplete.current) {
      footer.current?.scrollIntoView({block:'nearest'});
    }
    wasComplete.current = isHoleRoundComplete;
  }, [holeMode, isHoleRoundComplete]);
  const dirty = (Object.keys(original) as (keyof WeeklyDraft)[]).some(key => draft[key] !== original[key]);
  const front = Number(draft.front);
  const back = Number(draft.back);
  const totalScore = validNine(front) && validNine(back) ? front + back : null;

  const handleModeChange = (nextMode: 'quick' | 'holes') => {
    if (busy) return;
    manualModeRef.current = true;
    if (nextMode !== mode) {
      setMode(nextMode);
      setError(null);
    }
  };

  const handleDismiss = () => {
    if (busy) return;
    if (dirty && !window.confirm('快速录入有未保存的改动，确定放弃并关闭吗？')) {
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

    let submission: WeeklyDraft;
    if (holeMode) {
      if (!bookingHoles || !summary || !isHoleRoundComplete || bookingHoles.pending) return;
      submission = {
        date: original.date,
        course: original.course.trim(),
        front: String(summary.front),
        back: String(summary.back),
        pars: String(summary.pars),
        birdies: String(summary.birdies),
        eagles: String(summary.eagles),
        holeInOnes: String(summary.holeInOnes),
        note: original.note,
        byHole: true,
      };
    } else {
      submission = { ...draft, course: draft.course.trim() };
    }

    if (!submission.date || !submission.course) return setError('请填写下场日期和球场。');
    const submitFront = Number(submission.front);
    const submitBack = Number(submission.back);
    if (!validNine(submitFront) || !validNine(submitBack)) {
      return setError('前九和后九杆数各为 25 至 95 的整数。');
    }
    if (bookingHoles && (submitFront > 2 * bookingHoles.pars.slice(0,9).reduce((a,b)=>a+b,0) ||
        submitBack > 2 * bookingHoles.pars.slice(9).reduce((a,b)=>a+b,0))) {
      return setError('每九洞小计不能超过该九洞标准杆的两倍。');
    }
    if (submitFront+submitBack<55) return setError('正式成绩总杆不能低于 55 杆，请核对。');
    const pars = Number(submission.pars);
    const birdies = Number(submission.birdies);
    const eagles = Number(submission.eagles);
    const holeInOnes = Number(submission.holeInOnes);
    if (![pars, birdies, eagles, holeInOnes].every((n) => Number.isInteger(n) && n >= 0) || pars + birdies + eagles + holeInOnes > 18) {
      return setError('保帕、小鸟、老鹰和一杆进洞须为非负整数，合计不超过 18 洞。');
    }

    setBusy(true);
    setError(null);
    try {
      await onSave(target, submission);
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

        {bookingHoles && (
          <div
            role="group"
            aria-label="录入模式"
            className="grid w-full min-w-0 grid-cols-2 gap-1 rounded-lg border border-emerald-800/20 bg-emerald-950/5 p-1"
          >
            <button
              type="button"
              disabled={busy}
              aria-pressed={!holeMode}
              onClick={() => handleModeChange('quick')}
              className={`min-w-0 truncate rounded-md px-2 py-1.5 text-xs font-semibold transition-colors focus:ring-2 focus:ring-amber-500/40 focus:outline-none disabled:cursor-not-allowed disabled:opacity-60 ${
                !holeMode
                  ? 'bg-emerald-900 text-amber-300 shadow-xs'
                  : 'text-emerald-900 hover:bg-white/70'
              }`}
            >
              快速录入
            </button>
            <button
              type="button"
              disabled={busy}
              aria-pressed={holeMode}
              onClick={() => handleModeChange('holes')}
              className={`min-w-0 truncate rounded-md px-2 py-1.5 text-xs font-semibold transition-colors focus:ring-2 focus:ring-amber-500/40 focus:outline-none disabled:cursor-not-allowed disabled:opacity-60 ${
                holeMode
                  ? 'bg-emerald-900 text-amber-300 shadow-xs'
                  : 'text-emerald-900 hover:bg-white/70'
              }`}
            >
              逐洞记分
            </button>
          </div>
        )}

        {holeMode && bookingHoles && summary ? (
          <div className="min-w-0 space-y-3">
            <div className="min-w-0 space-y-1 rounded-lg border border-emerald-800/15 bg-emerald-50/70 px-2.5 py-2 text-xs text-emerald-900">
              <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
                <span className="min-w-0 break-words font-semibold text-emerald-950">
                  {original.course || '未填球场'}
                </span>
                <span className="shrink-0 tabular-nums text-emerald-800/80">
                  {original.date}
                </span>
              </div>
              {bookingHoles.message && (
                <p className="break-words text-[11px] leading-snug text-emerald-800">
                  {bookingHoles.message}
                </p>
              )}
              <p className="break-words text-[11px] leading-snug text-emerald-800/80">
                已登录用户可查看逐洞进度。
              </p>
            </div>

            <div className="min-w-0">
              <HolePad
                pars={bookingHoles.pars}
                strokes={bookingHoles.strokes}
                onPick={bookingHoles.onPick}
                startHole={bookingHoles.startHole}
                disabled={busy}
              />
            </div>

            <div className="min-w-0 space-y-2 rounded-lg border border-amber-500/40 bg-emerald-950 px-3 py-2.5 text-emerald-100">
              <div className="grid grid-cols-3 gap-1.5 text-center">
                <div className="min-w-0 rounded-md bg-emerald-900/70 px-1.5 py-1.5">
                  <div className="text-[11px] text-emerald-200/80">前九</div>
                  <div className="text-base font-bold tabular-nums text-amber-300">
                    {summary.front > 0 ? summary.front : '—'}
                  </div>
                </div>
                <div className="min-w-0 rounded-md bg-emerald-900/70 px-1.5 py-1.5">
                  <div className="text-[11px] text-emerald-200/80">后九</div>
                  <div className="text-base font-bold tabular-nums text-amber-300">
                    {summary.back > 0 ? summary.back : '—'}
                  </div>
                </div>
                <div className="min-w-0 rounded-md bg-emerald-900/70 px-1.5 py-1.5">
                  <div className="text-[11px] text-emerald-200/80">总杆</div>
                  <div className="text-base font-bold tabular-nums text-amber-400">
                    {summary.played > 0 ? summary.total : '—'}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 border-t border-emerald-800/80 pt-2 text-[11px] text-emerald-100/90">
                <span className="tabular-nums font-medium text-amber-300">
                  已录 {summary.played}/18 洞
                  {summary.played > 0 ? ` (${formatRelative(summary.relative)})` : ''}
                </span>
                <span className="tabular-nums">保帕 {summary.pars}</span>
                <span className="tabular-nums">小鸟 {summary.birdies}</span>
                {summary.eagles > 0 && <span className="tabular-nums">老鹰 {summary.eagles}</span>}
                {summary.holeInOnes > 0 && (
                  <span className="tabular-nums">一杆进洞 {summary.holeInOnes}</span>
                )}
              </div>

              {!isHoleRoundComplete ? (
                <p className="break-words text-[11px] leading-snug text-amber-200/90">
                  未满 18 洞仅自动保存逐洞，录满 18 洞后可正式提交。
                </p>
              ) : bookingHoles.pending ? (
                <p className="break-words text-[11px] leading-snug text-amber-200/90">
                  逐洞同步中，完成后可正式提交。
                </p>
              ) : null}
            </div>
          </div>
        ) : (
          <>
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
          </>
        )}

        {error && (
          <div
            role="alert"
            className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-xs font-medium text-red-700"
          >
            {error}
          </div>
        )}

        <div ref={footer} className="flex flex-wrap items-center justify-end gap-2.5 border-t border-emerald-900/15 pt-3">
          <button
            type="button"
            disabled={busy}
            onClick={holeMode || initial.fromBooking ? handleDismiss : onClose}
            className="whitespace-nowrap rounded-lg border border-emerald-800/30 bg-white px-3.5 py-2 text-sm font-medium text-emerald-900 transition-colors hover:bg-emerald-50 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {holeMode ? '稍后继续' : '取消'}
          </button>
          <button
            type="submit"
            disabled={busy || (holeMode && (!isHoleRoundComplete || Boolean(bookingHoles?.pending)))}
            className="whitespace-nowrap rounded-lg bg-emerald-900 px-4 py-2 text-sm font-semibold text-amber-300 shadow-sm transition-colors hover:bg-emerald-800 focus:ring-2 focus:ring-amber-500/50 focus:outline-none disabled:cursor-not-allowed disabled:opacity-60"
          >
            {busy
              ? holeMode
                ? '提交中...'
                : '保存中...'
              : initial.saved
                ? '更新成绩'
                : holeMode
                  ? '提交成绩'
                  : '保存成绩'}
          </button>
        </div>
      </form>
    </ScoreDialog>
  );
}
