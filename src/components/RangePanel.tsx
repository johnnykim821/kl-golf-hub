import { useCallback, useEffect, useRef, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import type { AuthUser } from '../types';
import { getStoredToken, syncMyRange } from '../services/golfBackend';
import { bookingCycle } from '../utils/bookingDates';
import {
  confirmTaps, pendingRangeLogs, queueTap, queuedTaps, rangeStats,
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
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [localError, setLocalError] = useState('');
  const [unavailable, setUnavailable] = useState(false);
  const inFlight = useRef(false);
  const [session] = useState(getStoredToken);

  const sync = useCallback(async (tap?: RangeBalls, imports: RangeRow[] = []) => {
    if (inFlight.current) return;
    if (getStoredToken() !== session || !session) {
      setLogs(null);
      setLegacy([]);
      setPending([]);
      setUnavailable(false);
      setError('登录状态已改变，请刷新页面后再打卡。');
      return;
    }
    inFlight.current = true;
    setBusy(true);
    setNotice('');
    setError('');
    let waiting: RangeRow[] = [];
    try {
      const date = bookingCycle().today;
      if (tap) queueTap(localStorage, account, { id: crypto.randomUUID(), date, balls: tap });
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
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg === 'RANGE_NOT_INSTALLED') {
        setUnavailable(true);
        setError('云端打卡尚未启用。以下仅统计本机待同步记录。启用后重新打开本页，即可同步并导入旧打卡。');
      } else if (msg.includes('重新登录') || getStoredToken() !== session) {
        setLogs(null);
        setUnavailable(false);
        setLegacy([]);
        setPending([]);
        setError('登录状态已改变，请刷新页面后再打卡。');
      } else if (err instanceof DOMException && ['QuotaExceededError', 'SecurityError'].includes(err.name)) {
        setError('无法写入浏览器存储，本次打卡未提交。');
      } else if (imports.length) {
        setError('未能确认导入结果，请刷新记录后重试。');
      } else {
        setError('暂时无法同步，请检查网络后重试。');
      }
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }, [account, session]);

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
          onCheckin={balls => void sync(balls)}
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
          {rows.map(row => (
            <li key={row.id} className="flex items-center justify-between rounded-xl bg-[#F6F4EC] px-3 py-2.5 text-sm">
              <time className="font-mono-num text-[#0E3B2B]">{row.date}</time>
              <span className="font-mono-num font-bold text-[#0E3B2B]">{row.balls} 颗</span>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
