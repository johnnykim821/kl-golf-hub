import { useId, useMemo, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import type { RangeRow } from '../utils/range';

export interface RangeImportProps {
  rows: RangeRow[];
  account: string;
  busy: boolean;
  onImport: (ids: string[]) => void;
}

function formatRowCode(id: string): string {
  return id.length > 10 ? `…${id.slice(-6)}` : id;
}

export function RangeImport({
  rows,
  account,
  busy,
  onImport,
}: RangeImportProps) {
  const [expanded, setExpanded] = useState(false);
  const [selectedIds, setSelectedIds] = useState<ReadonlySet<string>>(
    () => new Set(),
  );
  const panelId = useId();
  const headingId = useId();

  const selectedRows = useMemo(
    () => rows.filter((row) => selectedIds.has(row.id)),
    [rows, selectedIds],
  );

  if (rows.length === 0) {
    return null;
  }

  const selectedCount = selectedRows.length;
  const selectedBalls = selectedRows.reduce((sum, row) => sum + row.balls, 0);
  const allSelected = selectedCount === rows.length;

  const handleToggleRow = (id: string) => {
    if (busy) {
      return;
    }
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const handleToggleAll = () => {
    if (busy) {
      return;
    }
    setSelectedIds(
      allSelected ? new Set() : new Set(rows.map((row) => row.id)),
    );
  };

  const handleConfirm = () => {
    if (busy || selectedRows.length === 0) {
      return;
    }
    onImport(selectedRows.map((row) => row.id));
  };

  return (
    <section
      aria-labelledby={headingId}
      className="w-full min-w-0 rounded-xl border border-[#0E3B2B]/15 bg-[#E8F0EC] p-3 text-[#0E3B2B]"
    >
      <button
        type="button"
        aria-expanded={expanded}
        aria-controls={panelId}
        onClick={() => setExpanded((prev) => !prev)}
        className="flex w-full min-w-0 cursor-pointer items-center justify-between gap-2 rounded-lg text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0E3B2B]"
      >
        <span id={headingId} className="min-w-0 flex-1 text-sm font-semibold leading-snug">
          本机待导入练习打卡（{rows.length} 条）
        </span>
        <span className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-[#0E3B2B]/80">
          {expanded ? '收起' : '展开'}
          <ChevronDown size={16} aria-hidden="true" className={expanded ? 'rotate-180' : ''} />
        </span>
      </button>

      {expanded && (
        <div
          id={panelId}
          className="mt-3 space-y-3 border-t border-[#0E3B2B]/15 pt-3"
        >
          <div className="space-y-1.5 text-xs leading-5 text-[#0E3B2B]/85">
            <p>
              旧练习打卡未关联账号。如有多人使用过本机，请仅勾选属于自己的记录。
            </p>
            <p className="rounded-lg bg-white/60 px-2.5 py-1.5 text-[#0E3B2B]">
              <span className="text-[#0E3B2B]/75">导入账号 </span>
              <span className="font-semibold break-all">{account}</span>
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="tabular-nums text-[#0E3B2B]/80">
              已选 {selectedCount} / {rows.length} 条
            </span>
            <button
              type="button"
              disabled={busy}
              onClick={handleToggleAll}
              className="cursor-pointer rounded-md border border-[#0E3B2B]/25 bg-white/75 px-2.5 py-1 font-medium text-[#0E3B2B] transition-colors hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0E3B2B] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {allSelected ? '取消全选' : '全选'}
            </button>
          </div>

          <ul
            aria-label="待导入练习打卡列表"
            className="max-h-60 divide-y divide-[#0E3B2B]/10 overflow-y-auto overscroll-contain rounded-lg border border-[#0E3B2B]/15 bg-white/75"
          >
            {rows.map((row, index) => {
              const checked = selectedIds.has(row.id);
              const shortCode = formatRowCode(row.id);

              return (
                <li key={row.id} className="min-w-0">
                  <label
                    className={`flex min-w-0 items-start gap-2.5 px-2.5 py-2 transition-colors ${
                      busy
                        ? 'cursor-not-allowed opacity-60'
                        : 'cursor-pointer hover:bg-[#E8F0EC]/60'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      disabled={busy}
                      onChange={() => handleToggleRow(row.id)}
                      className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer rounded border-[#0E3B2B]/40 accent-[#0E3B2B] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0E3B2B] disabled:cursor-not-allowed"
                    />
                    <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <span className="flex min-w-0 items-baseline justify-between gap-2 text-sm leading-snug">
                        <span className="truncate font-medium tabular-nums">
                          {row.date}
                        </span>
                        <span className="shrink-0 font-semibold tabular-nums">
                          {row.balls} 颗
                        </span>
                      </span>
                      <span
                        title={row.id}
                        className="truncate text-[11px] leading-tight text-[#0E3B2B]/65 tabular-nums"
                      >
                        第 {index + 1} 条 · 编号 {shortCode}
                      </span>
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>

          <button
            type="button"
            disabled={busy || selectedCount === 0 || selectedCount > 500}
            onClick={handleConfirm}
            className="w-full cursor-pointer rounded-lg bg-[#0E3B2B] px-3 py-2.5 text-sm font-medium text-white tabular-nums transition-colors hover:bg-[#0E3B2B]/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0E3B2B] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {selectedCount > 500 ? '请每次选择不超过 500 条' : busy
              ? '同步中…'
              : `确认导入 ${selectedCount} 条（共 ${selectedBalls} 颗）`}
          </button>
        </div>
      )}
    </section>
  );
}
