import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { acknowledge, changed, version, type ClubSignals, type Versions } from '../utils/notices';

const empty: ClubSignals = { versions: {}, tasks: [] };
const defaults = {
  unread: (_id: string) => false,
  read: (..._ids: string[]) => {},
  report: (_signals: ClubSignals) => {},
  tasks: empty.tasks,
};
export const Notices = createContext(defaults);
export const useNotices = () => useContext(Notices);

function stored(key: string): Versions {
  try {
    const data = JSON.parse(localStorage.getItem(key) || '{}');
    if (data && typeof data === 'object' && Object.values(data).every(v => typeof v === 'string')) return data;
  } catch { /* Private browsers can block storage. */ }
  return {};
}

export function useNoticeState(account: string | undefined, feed: Versions, boardUnread = false) {
  const key = 'kl_seen_v1:' + account;
  const [record, setRecord] = useState(() => ({key, seen:stored(key)}));
  const [club, setClub] = useState({key, data:empty});
  const data = club.key === key ? club.data : empty;
  const versions = useMemo(() => ({...feed,...data.versions}),[feed,data]);
  const report = useCallback((signals: ClubSignals) => {
    if (account === undefined) return;
    setClub(old => {
      // The medal book is only available on the club home page.
      const versions = old.key === key ? {...old.data.versions, ...signals.versions} : signals.versions;
      const data = {...signals,versions};
      return old.key === key && JSON.stringify(old.data) === JSON.stringify(data) ? old : {key,data};
    });
  },[key,account]);
  const read = useCallback((...ids: string[]) => {
    if (account === undefined) return;
    setRecord(old => {
      const seen = acknowledge(old.key === key ? old.seen : stored(key), versions, ids);
      return old.key === key && old.seen === seen ? old : {key, seen};
    });
  },[account,key,versions]);
  useEffect(() => { read(); },[read]);
  useEffect(() => {
    if (record.key !== key || account === undefined || !Object.keys(record.seen).length) return;
    try { localStorage.setItem(key, JSON.stringify(record.seen)); } catch { /* Session only. */ }
  },[record,key,account]);
  useEffect(() => {
    function sync(e: StorageEvent) {
      if (e.key === key) setRecord({key, seen:acknowledge(stored(key), versions)});
    }
    window.addEventListener('storage',sync);
    return () => window.removeEventListener('storage',sync);
  },[key,versions]);
  const unread = (id: string) =>
    (boardUnread && (id === 'squad' || id === 'squad.leaderboard')) ||
    (record.key === key && changed(record.seen,versions,id));
  return {unread, read, report, tasks:data.tasks};
}

export function useViewed(...ids: string[]) {
  const {read} = useNotices();
  const keys = ids.filter(Boolean).join('|');
  useEffect(() => { if (keys) read(...keys.split('|')); }, [read,keys]);
}

export function Badge({dot, count = 0}: {dot?: boolean; count?: number}) {
  if (count > 0) return <span className="inline-flex h-[17px] min-w-[17px] shrink-0 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-bold text-white ring-1 ring-white" aria-label={count+' 项待办'}>{count > 99 ? '99+' : count}</span>;
  return dot ? <span className="inline-block size-2 shrink-0 rounded-full bg-red-600 align-top ring-1 ring-white"><span className="sr-only">未读</span></span> : null;
}

export function useReport(signals?: ClubSignals) {
  const {report} = useNotices();
  const encoded = signals && JSON.stringify(signals);
  useEffect(() => { if (encoded) report(JSON.parse(encoded)); },[encoded, report]);
}

export function magazineVisit(versions: Versions) {
  return version(Object.entries(versions).filter(([k]) => k.startsWith('news.')));
}
