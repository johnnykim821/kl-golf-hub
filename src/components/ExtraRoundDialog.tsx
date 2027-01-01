import { useId, type FormEvent, type KeyboardEvent, type ReactNode } from 'react';
import { Calendar, Clock, Flag, Info, Loader, ShieldAlert, Users, WifiOff } from 'lucide-react';
import { ScoreDialog } from './ScoreDialog';

export function ExtraRoundDialog({
  courseFields,
  external,
  date,
  title,
  auto,
  min,
  preview,
  late,
  problem,
  offline,
  busy,
  onDate,
  onTitle,
  onAuto,
  onDismiss,
  onConfirm,
}: {
  courseFields: ReactNode;
  external: boolean;
  date: string;
  title: string;
  auto: boolean;
  min: string;
  preview: string;
  late: boolean;
  problem: string;
  offline: boolean;
  busy: boolean;
  onDate: (s: string) => void;
  onTitle: (s: string) => void;
  onAuto: (v: boolean) => void;
  onDismiss: () => void;
  onConfirm: () => void;
}) {
  const idPrefix = useId();
  const dateId = `${idPrefix}-date`;
  const titleId = `${idPrefix}-title`;
  const autoId = `${idPrefix}-auto`;
  const problemId = `${idPrefix}-problem`;

  const hasDate = date.trim().length > 0;
  const hasProblem = problem.trim().length > 0;
  const hasPreview = preview.trim().length > 0;
  const canSubmit = !busy && hasDate && !hasProblem;

  const submitLabel = external ? '创建外场球局' : auto ? (late ? '确认加场并立即抢位' : '确认加场并抢位') : '仅创建球局';

  function handleFormSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
  }

  function handleInputKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Enter') {
      event.preventDefault();
    }
  }

  function handleConfirm() {
    if (!canSubmit) {
      return;
    }
    onConfirm();
  }

  return (
    <ScoreDialog title="临时加场" busy={busy} onDismiss={onDismiss}>
      <form
        onSubmit={handleFormSubmit}
        noValidate
        className="w-full min-w-0 max-w-full space-y-4 text-[#0E3B2B]"
      >
        <div className="min-w-0 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor={dateId}
              className="inline-flex min-w-0 items-center gap-1.5 text-sm font-medium text-[#0E3B2B]"
            >
              <Calendar className="h-4 w-4 shrink-0 text-[#0E3B2B]/75" aria-hidden="true" />
              <span>比赛日期</span>
              <span className="text-red-600" aria-hidden="true">
                *
              </span>
            </label>
            <span className="shrink-0 text-xs text-[#0E3B2B]/55">必填</span>
          </div>
          <input
            id={dateId}
            type="date"
            required
            value={date}
            min={min || undefined}
            disabled={busy}
            aria-invalid={hasProblem || undefined}
            aria-describedby={hasProblem ? problemId : undefined}
            onChange={(event) => onDate(event.target.value)}
            onKeyDown={handleInputKeyDown}
            className="block h-11 w-full min-w-0 max-w-full appearance-none rounded-xl border border-[#0E3B2B]/20 bg-white px-3.5 text-sm text-[#0E3B2B] transition-colors focus:border-[#0E3B2B] focus:ring-2 focus:ring-[#E5C16C]/50 focus:outline-none disabled:cursor-not-allowed disabled:bg-[#0E3B2B]/[0.04] disabled:text-[#0E3B2B]/55"
          />
        </div>

        <div className="min-w-0 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor={titleId}
              className="inline-flex min-w-0 items-center gap-1.5 text-sm font-medium text-[#0E3B2B]"
            >
              <Flag className="h-4 w-4 shrink-0 text-[#0E3B2B]/75" aria-hidden="true" />
              <span>球局名称</span>
              <span className="text-xs font-normal text-[#0E3B2B]/55">选填</span>
            </label>
            <span className="shrink-0 tabular-nums text-xs text-[#0E3B2B]/50">{title.length}/24</span>
          </div>
          <input
            id={titleId}
            type="text"
            value={title}
            maxLength={24}
            disabled={busy}
            placeholder="留空则使用默认名称"
            onChange={(event) => onTitle(event.target.value)}
            onKeyDown={handleInputKeyDown}
            className="block h-11 w-full min-w-0 max-w-full rounded-xl border border-[#0E3B2B]/20 bg-white px-3.5 text-sm text-[#0E3B2B] placeholder:text-[#0E3B2B]/40 transition-colors focus:border-[#0E3B2B] focus:ring-2 focus:ring-[#E5C16C]/50 focus:outline-none disabled:cursor-not-allowed disabled:bg-[#0E3B2B]/[0.04] disabled:text-[#0E3B2B]/55"
          />
        </div>

        {courseFields}

        {!external && <div
          className={
            auto
              ? 'min-w-0 rounded-2xl border border-[#E5C16C] bg-[#0E3B2B]/[0.03] p-3.5 transition-colors'
              : 'min-w-0 rounded-2xl border border-[#0E3B2B]/15 bg-[#F8F7F2] p-3.5 transition-colors'
          }
        >
          <label htmlFor={autoId} className="flex cursor-pointer items-start gap-2.5 select-none">
            <input
              id={autoId}
              type="checkbox"
              checked={auto}
              disabled={busy}
              onChange={(event) => onAuto(event.target.checked)}
              onKeyDown={handleInputKeyDown}
              className="mt-0.5 h-4 w-4 shrink-0 rounded border-[#0E3B2B]/30 accent-[#0E3B2B] focus:ring-2 focus:ring-[#E5C16C]/60 disabled:cursor-not-allowed"
            />
            <span className="min-w-0 flex-1 space-y-1">
              <span className="flex flex-wrap items-center justify-between gap-1.5">
                <span className="text-sm font-semibold text-[#0E3B2B]">开启自动抢位</span>
                {auto ? (
                  <span className="inline-flex shrink-0 items-center rounded-full bg-[#0E3B2B] px-2 py-0.5 text-[11px] font-medium text-[#E5C16C]">
                    {late ? '立即抢位' : '自动抢位'}
                  </span>
                ) : (
                  <span className="inline-flex shrink-0 items-center rounded-full bg-[#0E3B2B]/10 px-2 py-0.5 text-[11px] font-medium text-[#0E3B2B]/70">
                    仅建球局
                  </span>
                )}
              </span>
              {!auto ? (
                <span className="block text-xs leading-relaxed text-[#0E3B2B]/70">
                  关闭后仅创建球局记录，不向球会订场。
                </span>
              ) : null}
            </span>
          </label>

          {auto ? (
            <div className="mt-3 space-y-2.5 border-t border-[#E5C16C]/40 pt-3 text-xs leading-relaxed">
              <div className="space-y-1.5 text-[#0E3B2B]/90">
                <div className="flex items-start gap-2">
                  <Users className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#0E3B2B]" aria-hidden="true" />
                  <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                    订场阵容：主会员本人 + 2 Guest
                  </span>
                </div>
                <div className="flex items-start gap-2">
                  <Clock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#0E3B2B]" aria-hidden="true" />
                  <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                    优先 07:33，满位改抢其他早场
                  </span>
                </div>
              </div>

              <div className="flex items-start gap-2 rounded-xl border border-[#E5C16C]/60 bg-[#E5C16C]/15 px-3 py-2 text-[#0E3B2B]">
                <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#0E3B2B]" aria-hidden="true" />
                <p className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                  确认后将通过球场原有的明文 HTTP 接口登录并真实下单。
                </p>
              </div>

              {offline ? (
                <div
                  role="status"
                  className="flex items-start gap-2 rounded-xl border border-amber-400 bg-amber-50 px-3 py-2.5 text-amber-950"
                >
                  <WifiOff className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
                  <div className="min-w-0 flex-1 space-y-0.5 [overflow-wrap:anywhere]">
                    <p className="font-semibold text-amber-900">Mac 当前未在线，可能错过抢位</p>
                    <p className="text-amber-900/85">
                      仍可先创建球局与任务，建议尽快恢复 Mac 在线以免错过开抢。
                    </p>
                  </div>
                </div>
              ) : null}
            </div>
          ) : null}
        </div>}

        <div className="min-w-0 space-y-2 rounded-2xl border border-[#0E3B2B]/12 bg-[#F8F7F2] px-3.5 py-3 text-xs leading-relaxed text-[#0E3B2B]/85">
          {hasPreview ? (
            <div className="flex items-start gap-2">
              <Clock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#0E3B2B]" aria-hidden="true" />
              <p className="min-w-0 flex-1 whitespace-pre-line font-medium text-[#0E3B2B] [overflow-wrap:anywhere]">
                {preview}
              </p>
            </div>
          ) : null}
          <div
            className={
              hasPreview
                ? 'flex items-start gap-2 border-t border-[#0E3B2B]/10 pt-2 text-[#0E3B2B]/70'
                : 'flex items-start gap-2 text-[#0E3B2B]/70'
            }
          >
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#0E3B2B]/65" aria-hidden="true" />
            <p className="min-w-0 flex-1 [overflow-wrap:anywhere]">
              {hasPreview
                ? '下架后保留历史成绩，不取消球场订单。'
                : '比赛次日 23:59 自动从首页下架，保留成绩。'}
            </p>
          </div>
        </div>

        {hasProblem ? (
          <div
            id={problemId}
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs leading-relaxed text-red-800"
          >
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
            <p className="min-w-0 flex-1 whitespace-pre-line [overflow-wrap:anywhere]">{problem}</p>
          </div>
        ) : null}

        <div className="flex flex-col-reverse gap-2 pt-1 min-[380px]:flex-row min-[380px]:items-center">
          <button
            type="button"
            disabled={busy}
            onClick={onDismiss}
            className="min-h-10 w-full rounded-xl border border-[#0E3B2B]/20 bg-white px-4 py-2 text-sm font-medium text-[#0E3B2B] transition-colors hover:bg-[#0E3B2B]/[0.04] focus:ring-2 focus:ring-[#E5C16C]/50 focus:outline-none disabled:cursor-not-allowed disabled:opacity-50 min-[380px]:w-auto"
          >
            取消
          </button>
          <button
            type="button"
            disabled={!canSubmit}
            aria-busy={busy || undefined}
            onClick={handleConfirm}
            className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-[#E5C16C]/55 bg-[#0E3B2B] px-4 py-2.5 text-center text-sm font-semibold leading-snug text-[#FBF7EC] shadow-sm transition-colors hover:bg-[#0E3B2B]/90 focus:ring-2 focus:ring-[#E5C16C]/60 focus:outline-none disabled:cursor-not-allowed disabled:border-transparent disabled:bg-[#0E3B2B]/30 disabled:text-white/80 disabled:shadow-none min-[380px]:flex-1"
          >
            {busy ? (
              <Loader className="h-4 w-4 shrink-0 animate-spin text-[#E5C16C]" aria-hidden="true" />
            ) : null}
            <span>{submitLabel}</span>
          </button>
        </div>
      </form>
    </ScoreDialog>
  );
}
