import { useState } from 'react';
import { BookOpen, Check, ExternalLink, RotateCcw, X } from 'lucide-react';

function getOptionCode(index: number): string {
  return index >= 0 && index < 26
    ? String.fromCharCode(65 + index)
    : String(index + 1);
}

export function Challenge({
  onAnswer,
  question,
  options,
  correct,
  explanation,
  url,
}: {
  onAnswer?: () => void;
  question: string;
  options: string[];
  correct: number;
  explanation: string;
  url: string;
}) {
  const [selected, setSelected] = useState<number | null>(null);

  const isAnswered = selected !== null;
  const isCorrect = selected === correct;
  const hasValidCorrectOption = correct >= 0 && correct < options.length;
  const trimmedUrl = url.trim();

  return (
    <section className="overflow-hidden rounded-2xl border border-[#0E3B2B]/16 bg-[#FAF7F0] text-[#0E3B2B] shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#C8A45D]/35 bg-[#0E3B2B] px-4 py-3 text-[#FAF7F0] sm:px-6 sm:py-3.5">
        <div className="flex min-w-0 items-center gap-2">
          <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-[#C8A45D]/45 bg-[#C8A45D]/15 text-[#E5CA8C]">
            <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
          </span>
          <span className="text-xs font-semibold tracking-widest text-[#E8CF96]">
            每日规则挑战
          </span>
        </div>
        <span className="text-xs text-[#D5D0C3]">
          {isAnswered ? '已完成作答' : '选择一项查看解析'}
        </span>
      </div>

      <div className="p-4 sm:p-6">
        <h3 className="font-serif text-[15px] leading-relaxed font-semibold break-words text-[#0E3B2B] sm:text-lg">
          {question}
        </h3>

        <div className="mt-4 flex flex-col gap-2.5 sm:mt-5 sm:gap-3">
          {options.map((option, index) => {
            const isSelectedOption = selected === index;
            const isCorrectOption = index === correct;
            const isWrongSelected = isAnswered && isSelectedOption && !isCorrectOption;
            const isRightHighlight = isAnswered && isCorrectOption;
            const code = getOptionCode(index);

            let buttonStyle =
              'border-[#0E3B2B]/16 bg-white/80 text-[#1A2E25] hover:border-[#C8A45D] hover:bg-[#FDFBF6]';
            let badgeStyle =
              'border-[#0E3B2B]/20 bg-[#F3ECE0] text-[#0E3B2B]';

            if (isRightHighlight) {
              buttonStyle =
                'border-[#0E3B2B] bg-[#0E3B2B]/8 text-[#0E3B2B]';
              badgeStyle =
                'border-[#0E3B2B] bg-[#0E3B2B] text-[#FAF7F0]';
            } else if (isWrongSelected) {
              buttonStyle =
                'border-[#9E352E] bg-[#9E352E]/8 text-[#6E1F1A]';
              badgeStyle =
                'border-[#9E352E] bg-[#9E352E] text-[#FAF7F0]';
            } else if (isAnswered) {
              buttonStyle =
                'border-[#0E3B2B]/10 bg-[#F5F0E6]/70 text-[#5D6962]';
              badgeStyle =
                'border-[#0E3B2B]/12 bg-[#ECE5D7] text-[#6A736D]';
            }

            return (
              <button
                key={index}
                type="button"
                disabled={isAnswered}
                aria-pressed={isSelectedOption}
                onClick={() => { setSelected(index); onAnswer?.(); }}
                className={`flex w-full items-start gap-3 rounded-xl border p-3.5 text-left transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0E3B2B] focus-visible:ring-offset-2 focus-visible:ring-offset-[#FAF7F0] disabled:cursor-default sm:p-4 ${
                  isAnswered ? '' : 'cursor-pointer'
                } ${buttonStyle}`}
              >
                <span
                  className={`mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-xs font-semibold tabular-nums ${badgeStyle}`}
                >
                  {code}
                </span>

                <span className="flex min-w-0 flex-1 flex-col gap-1.5">
                  <span className="text-sm leading-relaxed font-medium break-words sm:text-[0.9375rem]">
                    {option}
                  </span>

                  {isAnswered && (isSelectedOption || isCorrectOption) && (
                    <span className="flex flex-wrap items-center gap-1.5">
                      {isSelectedOption && (
                        <span
                          className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium ${
                            isCorrectOption
                              ? 'bg-[#0E3B2B] text-[#E9D199]'
                              : 'bg-[#9E352E] text-[#FAF7F0]'
                          }`}
                        >
                          已选
                        </span>
                      )}
                      {isCorrectOption && (
                        <span className="inline-flex items-center rounded-full border border-[#0E3B2B]/25 bg-[#0E3B2B]/10 px-2 py-0.5 text-[11px] font-medium text-[#0E3B2B]">
                          正确选项
                        </span>
                      )}
                      {isWrongSelected && (
                        <span className="inline-flex items-center rounded-full border border-[#9E352E]/25 bg-[#9E352E]/10 px-2 py-0.5 text-[11px] font-medium text-[#8B2B25]">
                          回答有误
                        </span>
                      )}
                    </span>
                  )}
                </span>

                {isRightHighlight && (
                  <span
                    className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#0E3B2B] text-[#FAF7F0]"
                    aria-hidden="true"
                  >
                    <Check className="h-3.5 w-3.5" />
                  </span>
                )}
                {isWrongSelected && (
                  <span
                    className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#9E352E] text-[#FAF7F0]"
                    aria-hidden="true"
                  >
                    <X className="h-3.5 w-3.5" />
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {isAnswered && (
          <div
            role="status"
            aria-live="polite"
            className={`mt-4 rounded-xl border p-4 sm:mt-5 sm:p-5 ${
              isCorrect
                ? 'border-[#0E3B2B]/25 bg-[#0E3B2B]/6'
                : 'border-[#9E352E]/25 bg-[#9E352E]/6'
            }`}
          >
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                  isCorrect
                    ? 'bg-[#0E3B2B] text-[#E8CF96]'
                    : 'bg-[#9E352E] text-[#FAF7F0]'
                }`}
              >
                {isCorrect ? (
                  <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                ) : (
                  <X className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                )}
                <span>{isCorrect ? '回答正确' : '回答错误'}</span>
              </span>
              {!isCorrect && hasValidCorrectOption && (
                <span className="text-xs font-medium text-[#0E3B2B]">
                  正确选项：{getOptionCode(correct)}
                </span>
              )}
            </div>

            <p className="mt-3 text-sm leading-relaxed break-words text-[#24382F]">
              {explanation}
            </p>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#0E3B2B]/12 pt-3.5">
              {trimmedUrl ? (
                <a
                  href={trimmedUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg text-sm font-medium text-[#0E3B2B] underline decoration-[#C8A45D] underline-offset-4 transition-colors hover:text-[#7D5D22] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0E3B2B] focus-visible:ring-offset-2 focus-visible:ring-offset-[#FAF7F0]"
                >
                  <span>官方规则链接</span>
                  <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                </a>
              ) : (
                <span />
              )}

              <button
                type="button"
                onClick={() => setSelected(null)}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#0E3B2B]/25 bg-[#FAF7F0] px-3.5 py-1.5 text-xs font-semibold text-[#0E3B2B] transition-colors hover:border-[#0E3B2B] hover:bg-[#0E3B2B] hover:text-[#FAF7F0] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0E3B2B] focus-visible:ring-offset-2 focus-visible:ring-offset-[#FAF7F0]"
              >
                <RotateCcw className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>重答</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
