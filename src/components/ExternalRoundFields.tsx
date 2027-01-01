import { useId } from 'react';
import type { ExternalDraft } from '../utils/externalRound';

const MAX_PLAYERS = 4;
const TEE_OPTIONS = ['1', '10'] as const;

export function ExternalRoundFields({
  draft,
  courses,
  members,
  disabled,
  onChange,
}: {
  draft: ExternalDraft;
  courses: { name: string; scoring: boolean }[];
  members: string[];
  disabled: boolean;
  onChange: (value: ExternalDraft) => void;
}) {
  const courseId = useId();
  const timeId = useId();

  const isExternal = draft.course !== '';
  const selectedCourse = isExternal
    ? courses.find((course) => course.name === draft.course)
    : undefined;
  const selectedPlayers = new Set(draft.players);
  const selectedCount = draft.players.length;
  const isFull = selectedCount >= MAX_PLAYERS;

  const handleTogglePlayer = (member: string) => {
    if (disabled) {
      return;
    }

    if (selectedPlayers.has(member)) {
      onChange({
        ...draft,
        players: draft.players.filter((item) => item !== member),
      });
      return;
    }

    if (isFull) {
      return;
    }

    onChange({
      ...draft,
      players: [...draft.players, member],
    });
  };

  return (
    <div className="w-full min-w-0 space-y-2.5 text-[#0E3B2B]">
      <div className="flex min-w-0 items-center gap-2">
        <label
          htmlFor={courseId}
          className="shrink-0 text-xs font-semibold text-[#0E3B2B]"
        >
          球场
        </label>
        <select
          id={courseId}
          value={draft.course}
          disabled={disabled}
          onChange={(event) =>
            onChange({
              ...draft,
              course: event.target.value,
            })
          }
          className="h-9 min-w-0 flex-1 rounded-lg border border-[#0E3B2B]/25 bg-white px-2.5 text-sm text-[#0E3B2B] transition-colors focus:border-[#0E3B2B] focus:outline-none focus:ring-2 focus:ring-[#C59B42]/40 disabled:cursor-not-allowed disabled:bg-neutral-100 disabled:text-neutral-500"
        >
          <option value="">Bukit Jalil（默认）</option>
          {courses.map((course) => (
            <option key={course.name} value={course.name}>
              {course.name}
            </option>
          ))}
        </select>
      </div>

      {isExternal && (
        <div className="min-w-0 space-y-2.5 rounded-xl border border-[#0E3B2B]/15 bg-[#0E3B2B]/[0.03] p-2.5">
          <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 border-b border-[#0E3B2B]/10 pb-2 text-xs">
            <span className="inline-flex items-center gap-1.5 text-[#0E3B2B]/85">
              <span
                className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#C59B42]"
                aria-hidden="true"
              />
              <span>仅网站登记</span>
            </span>

            <span
              className={
                selectedCourse?.scoring
                  ? 'rounded-full border border-[#0E3B2B]/20 bg-[#0E3B2B]/10 px-2 py-0.5 text-[11px] font-medium text-[#0E3B2B]'
                  : 'rounded-full border border-[#C59B42]/40 bg-[#C59B42]/15 px-2 py-0.5 text-[11px] font-medium text-[#7A5B14]'
              }
            >
              {selectedCourse?.scoring ? '支持逐洞记分' : '不支持逐洞记分'}
            </span>
          </div>

          <div className="flex min-w-0 items-center gap-2">
            <label
              htmlFor={timeId}
              className="w-16 shrink-0 text-xs font-medium text-[#0E3B2B]"
            >
              开球时间
              <span className="ml-0.5 text-[#C59B42]" aria-hidden="true">
                *
              </span>
            </label>
            <input
              id={timeId}
              type="time"
              required
              value={draft.time}
              disabled={disabled}
              onChange={(event) =>
                onChange({
                  ...draft,
                  time: event.target.value,
                })
              }
              className="h-9 min-w-0 max-w-full flex-1 rounded-lg border border-[#0E3B2B]/25 bg-white px-2.5 text-sm text-[#0E3B2B] transition-colors focus:border-[#0E3B2B] focus:outline-none focus:ring-2 focus:ring-[#C59B42]/40 disabled:cursor-not-allowed disabled:bg-neutral-100 disabled:text-neutral-500"
            />
          </div>

          <div className="flex min-w-0 items-center gap-2">
            <span className="w-16 shrink-0 text-xs font-medium text-[#0E3B2B]">
              发球台
            </span>
            <div
              className="grid min-w-0 flex-1 grid-cols-2 gap-1.5"
              role="group"
              aria-label="发球台"
            >
              {TEE_OPTIONS.map((tee) => {
                const isActive = draft.tee === tee;
                return (
                  <button
                    key={tee}
                    type="button"
                    disabled={disabled}
                    aria-pressed={isActive}
                    onClick={() => {
                      if (disabled) {
                        return;
                      }
                      onChange({
                        ...draft,
                        tee,
                      });
                    }}
                    className={
                      isActive
                        ? 'h-8 min-w-0 rounded-lg border border-[#0E3B2B] bg-[#0E3B2B] px-2 text-xs font-semibold text-white transition-colors focus:outline-none focus:ring-2 focus:ring-[#C59B42]/50 disabled:cursor-not-allowed disabled:opacity-50'
                        : 'h-8 min-w-0 rounded-lg border border-[#0E3B2B]/20 bg-white px-2 text-xs font-medium text-[#0E3B2B] transition-colors hover:border-[#C59B42] hover:bg-[#C59B42]/10 focus:outline-none focus:ring-2 focus:ring-[#C59B42]/50 disabled:cursor-not-allowed disabled:opacity-50'
                    }
                  >
                    {tee}号洞
                  </button>
                );
              })}
            </div>
          </div>

          <div className="min-w-0 space-y-1.5">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-medium text-[#0E3B2B]">
                参与球友
                <span className="ml-0.5 text-[#C59B42]" aria-hidden="true">
                  *
                </span>
              </span>
              <span className="shrink-0 font-medium text-[#0E3B2B]/75">
                已选 {selectedCount}/{MAX_PLAYERS}
              </span>
            </div>

            {members.length > 0 ? (
              <div
                className="flex min-w-0 flex-wrap gap-1.5"
                role="group"
                aria-label="参与球友"
              >
                {members.map((member) => {
                  const isSelected = selectedPlayers.has(member);
                  const isButtonDisabled = disabled || (!isSelected && isFull);

                  return (
                    <button
                      key={member}
                      type="button"
                      disabled={isButtonDisabled}
                      aria-pressed={isSelected}
                      onClick={() => handleTogglePlayer(member)}
                      className={
                        isSelected
                          ? 'h-8 min-w-[2.875rem] max-w-full truncate rounded-lg border border-[#0E3B2B] bg-[#0E3B2B] px-2.5 text-xs font-semibold uppercase tracking-wide text-white shadow-xs ring-1 ring-[#C59B42]/45 transition-colors focus:outline-none focus:ring-2 focus:ring-[#C59B42]/60 disabled:cursor-not-allowed disabled:opacity-50'
                          : 'h-8 min-w-[2.875rem] max-w-full truncate rounded-lg border border-[#0E3B2B]/20 bg-white px-2.5 text-xs font-semibold uppercase tracking-wide text-[#0E3B2B] transition-colors hover:border-[#C59B42] hover:bg-[#C59B42]/10 focus:outline-none focus:ring-2 focus:ring-[#C59B42]/50 disabled:cursor-not-allowed disabled:border-neutral-200 disabled:bg-neutral-100 disabled:text-neutral-400'
                      }
                    >
                      {member.toUpperCase()}
                    </button>
                  );
                })}
              </div>
            ) : (
              <p className="text-xs text-[#0E3B2B]/60">暂无可选球友</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
