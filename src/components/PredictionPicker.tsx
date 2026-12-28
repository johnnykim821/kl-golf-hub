import { RefreshCw } from "lucide-react";

export function PredictionPicker({ options, value, onChange, onRefresh, message }: {
  options: { day: string; label: string }[];
  value: string;
  onChange: (day: string) => void;
  onRefresh: () => void;
  message?: string;
}) {
  const status = message?.trim();

  return (
    <div className="w-full min-w-0 space-y-2">
      <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:items-center">
        {options.length > 0 && (
          <select
            aria-label="选择预测场次"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            className="h-10 w-full min-w-0 max-w-full sm:flex-1 truncate rounded-lg border border-[#0E3B2B]/25 bg-white px-3 text-sm font-medium text-[#0E3B2B] transition-colors hover:border-[#B28B39] focus:border-[#B28B39] focus:outline-none focus:ring-2 focus:ring-[#B28B39]/30"
          >
            {options.map(({ day, label }) => (
              <option key={day} value={day}>{label}</option>
            ))}
          </select>
        )}
        <button
          type="button"
          onClick={onRefresh}
          className="inline-flex h-10 w-full shrink-0 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-[#0E3B2B]/25 bg-[#0E3B2B]/5 px-3.5 text-sm font-medium text-[#0E3B2B] transition-colors hover:border-[#B28B39] hover:bg-[#0E3B2B]/10 focus-visible:border-[#B28B39] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B28B39]/35 sm:w-auto"
        >
          <RefreshCw className="size-4 shrink-0 text-[#B28B39]" aria-hidden="true" />
          刷新预测
        </button>
      </div>
      {status && (
        <p role="status" className="break-words rounded-lg border border-[#B28B39]/30 bg-[#0E3B2B]/5 px-3 py-2 text-sm leading-snug text-[#0E3B2B]">
          {status}
        </p>
      )}
    </div>
  );
}
