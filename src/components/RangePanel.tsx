import { useCallback, useEffect, useRef, useState } from 'react';
import { RefreshCw, Trash2 } from 'lucide-react';
import type { AuthUser } from '../types';
import { deleteMyRange, getStoredToken, syncMyRange } from '../services/golfBackend';
import { bookingCycle } from '../utils/bookingDates';
import {
  confirmTaps, pendingRangeLogs, queueTap, queuedTaps, rangeStats, removePendingTap,
  type RangeBalls, type RangeRow,
} from '../utils/range';
import { RangeCheckin } from './RangeCheckin';
import { RangeImport } from './RangeImport';

interface Props {
  user: AuthUser | null;
  today: string;
  onLogin: () => void;
}

export function RangePanel({ user, today, onLogin }: Props) {
  return (
    <div id="squad-sec-range" className="scroll-mt-36 space-y-3 rounded-2xl border border-[#14533C]/15 bg-white p-4 shadow-sm sm:p-5">
      {user ? <PersonalRange user={user} today={today} /> : (
        <>
          <h2 className="font-bold text-[#0E3B2B]">练习打卡</h2>
          <p className="text-sm text-[#36493F]">登录后可以打卡、查看个人练习球数，并导入这台设备上的旧记录。</p>
          <button type="button" onClick={onLogin} className="min-h-12 w-full rounded-xl bg-[#0E3B2B] font-bold text-white">
            登录后打卡
          </button>
        </>
      )}
    </div>
  );
}

function PersonalRange({ user, today }: { user: AuthUser; today: string }) {
  const account = user.id;
  const [logs, setLogs] = useState<RangeRow[] | null>(null);
  const [legacy, setLegacy] = useState<RangeRow[]>([]);
  const [pending, setPending] = useState<RangeRow[]>([]);
  const [busy, setBusy] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [localError, setLocalError] = useState('');
  const [unavailable, setUnavailable] = useState(false);
  const inFlight = useRef(false);
  const [session] = useState(getStoredToken);

  const sync = useCallback(async (tap?: RangeBalls, imports: RangeRow[] = []): Promise<boolean> => {
    if (inFlight.current) return false;
    if (getStoredToken() !== session || !session) {
      setLogs(null);
      setLegacy([]);
      setPending([]);
      setUnavailable(false);
      setError('登录状态已改变，请刷新页面后再打卡。');
      return false;
    }
    inFlight.current = true;
    setBusy(true);
    setConfirmDeleteId(null);
    setNotice('');
    setError('');
    let waiting: RangeRow[] = [];
    let newTapId: string | null = null;
    try {
      const date = bookingCycle().today;
      if (tap) {
        newTapId = crypto.randomUUID();
        queueTap(localStorage, account, { id: newTapId, date, balls: tap });
      }
      waiting = queuedTaps(localStorage, account);
      setPending(waiting);
      // The server stamps today's taps. Preserve dates for older unsent taps.
      const entries = waiting.map(row => row.date === date ? { id: row.id, balls: row.balls } : row);
      const saved = await syncMyRange(account, [...entries, ...imports]);
      setLogs(saved);
      setUnavailable(false);
      setPending([]);
      if (imports.length) setNotice(`已导入 ${imports.length} 条练习记录`);
      else if (tap) setNotice(`已同步 ${tap} 颗球`);
      else if (waiting.length) setNotice('待同步记录已保存到云端');
      try {
        confirmTaps(localStorage, account, waiting);
        const read = () => pendingRangeLogs(localStorage, saved);
        const rows = navigator.locks ? await navigator.locks.request('kl-range-import', read) : read();
        setLegacy(rows);
        setLocalError('');
      } catch {
        setLegacy([]);
        setLocalError('本机旧记录暂时无法读取，请检查浏览器存储。');
      }
      return true;
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg === 'RANGE_NOT_INSTALLED') {
        setUnavailable(true);
        setError('云端打卡尚未启用。以下仅统计本机待同步记录。启用后重新打开本页，即可同步并导入旧打卡。');
        return Boolean(tap);
      } else if (msg === 'RANGE_UPGRADE_REQUIRED') {
        if (newTapId) {
          removePendingTap(localStorage, account, newTapId);
          setPending(queuedTaps(localStorage, account));
        }
        setError('云端练习打卡需先升级数据库：请在 Supabase SQL Editor 运行最新版 supabase/upgrade_range.sql 后再提交多选球数。');
        return false;
      } else if (msg.includes('重新登录') || getStoredToken() !== session) {
        setLogs(null);
        setUnavailable(false);
        setLegacy([]);
        setPending([]);
        setError('登录状态已改变，请刷新页面后再打卡。');
        return false;
      } else if (err instanceof DOMException && ['QuotaExceededError', 'SecurityError'].includes(err.name)) {
        setError('无法写入浏览器存储，本次打卡未提交。');
        return false;
      } else if (imports.length) {
        setError('未能确认导入结果，请刷新记录后重试。');
        return false;
      } else {
        setError('暂时无法同步，请检查网络后重试。');
        return Boolean(tap);
      }
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }, [account, session]);

  const removeLog = useCallback(async (row: RangeRow) => {
    if (inFlight.current) return;
    if (unavailable) {
      removePendingTap(localStorage, account, row.id);
      setPending(queuedTaps(localStorage, account));
      setConfirmDeleteId(null);
      setNotice(`已删除 ${row.date} 的 ${row.balls} 颗球记录`);
      return;
    }
    if (getStoredToken() !== session || !session) {
      setLogs(null);
      setLegacy([]);
      setPending([]);
      setUnavailable(false);
      setError('登录状态已改变，请刷新页面后再操作。');
      return;
    }
    inFlight.current = true;
    setBusy(true);
    setConfirmDeleteId(null);
    setNotice('');
    setError('');
    try {
      const saved = await deleteMyRange(account, row.id);
      setLogs(saved);
      setNotice(`已删除 ${row.date} 的 ${row.balls} 颗球记录`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg === 'RANGE_UPGRADE_REQUIRED') {
        setError('云端删除功能需先升级数据库：请在 Supabase SQL Editor 运行最新版 supabase/upgrade_range.sql 后再试。');
      } else if (msg.includes('重新登录') || getStoredToken() !== session) {
        setLogs(null);
        setUnavailable(false);
        setLegacy([]);
        setPending([]);
        setError('登录状态已改变，请刷新页面后再操作。');
      } else {
        setError('暂时无法删除该记录，请检查网络后重试。');
      }
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }, [account, session, unavailable]);

  useEffect(() => {
    const refresh = () => { if (!document.hidden) void sync(); };
    const changed = () => {
      if (getStoredToken() !== session) window.location.reload();
    };
    void sync();
    window.addEventListener('focus', refresh);
    window.addEventListener('online', refresh);
    window.addEventListener('storage', changed);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      window.removeEventListener('focus', refresh);
      window.removeEventListener('online', refresh);
      window.removeEventListener('storage', changed);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [session, sync]);

  const rows = unavailable ? pending : logs;
  return (
    <>
      {unavailable && error && <p role="alert" className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">{error}</p>}
      {rows && (
        <RangeCheckin
          {...rangeStats(rows, today)}
          disabled={busy || (!unavailable && pending.length > 0)}
          onCheckin={balls => sync(balls)}
        />
      )}
      <div className="flex items-center justify-between gap-2 text-xs text-[#36493F]">
        <span role="status" className="min-w-0 break-all">
          {busy ? '正在同步练习记录…' : notice || user.username}
        </span>
        <button type="button" disabled={busy} onClick={() => void sync()}
          className="flex min-h-10 shrink-0 items-center gap-1 rounded-lg px-2 font-semibold text-[#14533C]">
          <RefreshCw size={14} aria-hidden="true" />{error ? '重试同步' : '刷新记录'}
        </button>
      </div>
      {!unavailable && error && <p role="alert" className="text-sm text-amber-800">{error}</p>}
      {pending.length > 0 && !busy && (
        <p className="text-sm text-amber-800">本机待同步 {pending.length} 条，共 {pending.reduce((n, row) => n + row.balls, 0)} 颗。请勿重复打卡。</p>
      )}
      {localError && <p role="alert" className="text-sm text-amber-800">{localError}</p>}
      {logs && !unavailable && legacy.length > 500 && (
        <p className="text-xs text-[#36493F]">每次最多导入 500 条旧打卡。</p>
      )}
      {logs && !unavailable && (
        <RangeImport rows={legacy} account={user.username} busy={busy}
          onImport={ids => void sync(undefined, legacy.filter(row => ids.includes(row.id)))} />
      )}
      {rows && rows.length > 0 && (
        <ul aria-label="练习记录" className="space-y-2">
          {rows.map(row => {
            const confirming = confirmDeleteId === row.id;
            return (
              <li key={row.id} className="flex items-center justify-between gap-2 rounded-xl bg-[#F6F4EC] px-3 py-2 text-sm">
                <div className="flex min-w-0 items-center gap-3">
                  <time className="font-mono-num text-[#0E3B2B]">{row.date}</time>
                  <span className="font-mono-num font-bold text-[#0E3B2B]">{row.balls} 颗</span>
                </div>
                {confirming ? (
                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void removeLog(row)}
                      className="inline-flex min-h-8 cursor-pointer items-center rounded-lg bg-rose-600 px-2.5 py-1 text-xs font-bold text-white transition hover:bg-rose-700 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      确认删除
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => setConfirmDeleteId(null)}
                      className="inline-flex min-h-8 cursor-pointer items-center rounded-lg border border-[#0E3B2B]/20 bg-white px-2 py-1 text-xs font-semibold text-[#36493F] transition hover:bg-[#E8F0EC]"
                    >
                      取消
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setConfirmDeleteId(row.id)}
                    aria-label={`删除 ${row.date} ${row.balls} 颗练习记录`}
                    className="inline-flex min-h-8 shrink-0 cursor-pointer items-center gap-1 rounded-lg border border-rose-200 bg-white px-2.5 py-1 text-xs font-semibold text-rose-700 transition hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <Trash2 size={13} aria-hidden="true" />
                    <span>删除</span>
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
