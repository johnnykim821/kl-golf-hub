import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Heart } from 'lucide-react';
import type { AuthUser } from '../types';
import { fetchMyFavoritePlayers, toggleFavoritePlayer } from '../services/golfBackend';
import { playerKey } from '../services/tourDirectory';

type State = {
  keys: Set<string>;
  busy: string | null;
  loading: boolean;
  loggedIn: boolean;
  toggle: (id: string, label: string) => void;
};
const Context = createContext<State>({
  keys: new Set(),
  busy: null,
  loading: false,
  loggedIn: false,
  toggle: () => {},
});
export const useFollows = () => useContext(Context);

export function FollowProvider({
  user,
  onLogin,
  children,
}: {
  user: AuthUser | null;
  onLogin: () => void;
  children: ReactNode;
}) {
  const account = user?.id;
  const [snapshot, setSnapshot] = useState<{ account?: string; list: string[] }>({ list: [] });
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState('');
  const generation = useRef(0);
  const pending = useRef(false);
  const loading = account !== snapshot.account && !!account;
  const raw = account && account === snapshot.account ? snapshot.list : [];
  const keys = useMemo(() => new Set(raw.map((k) => playerKey(k))), [raw]);
  useEffect(() => {
    const seq = ++generation.current;
    pending.current = false;
    setBusy(null);
    setNotice('');
    if (!user) {
      setSnapshot({ list: [] });
      return;
    }
    setSnapshot({ list: [] });
    void fetchMyFavoritePlayers(user)
      .then((list) => {
        if (seq === generation.current) setSnapshot({ account, list });
      })
      .catch(() => {
        if (seq === generation.current) {
          setSnapshot({ account, list: [] });
          setNotice('暂时无法读取关注列表');
        }
      });
    return () => {
      generation.current++;
    };
  }, [account]);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(''), 2600);
    return () => clearTimeout(timer);
  }, [notice]);
  async function toggle(id: string, label: string) {
    if (!user) {
      onLogin();
      return;
    }
    if (!id || loading || pending.current) return;
    const seq = generation.current;
    pending.current = true;
    setBusy(id);
    try {
      // Keep pre-existing favorite keys removable after names gain a preferred spelling.
      const existing = raw.find((k) => playerKey(k) === id);
      const result = await toggleFavoritePlayer({
        currentUser: user,
        playerName: label,
        subjectKey: existing ?? id,
      });
      if (seq !== generation.current) return;
      setSnapshot({ account, list: result.favorites });
      setNotice(
        (result.action === 'added' ? '已关注 ' : '已取消关注 ') +
          label +
          (result.scope === 'local' ? ' · 仅本机' : ''),
      );
    } catch {
      if (seq === generation.current) setNotice('保存失败，请稍后重试');
    } finally {
      if (seq === generation.current) {
        pending.current = false;
        setBusy(null);
      }
    }
  }
  return (
    <Context.Provider value={{ keys, busy, loading, loggedIn: !!user, toggle }}>
      {children}
      {notice && (
        <div
          role="status"
          className="pointer-events-none fixed left-1/2 z-[100] w-max max-w-[90vw] -translate-x-1/2 rounded-xl bg-[#0E3B2B] px-4 py-3 text-sm text-white shadow-lg"
          style={{ bottom: 'calc(var(--mobile-bar, 0px) + 1rem)' }}
        >
          {notice}
        </div>
      )}
    </Context.Provider>
  );
}

export function FollowButton({
  id,
  name,
  beforeLogin,
  labels = ['关注', '取消关注'],
}: {
  id: string;
  name: string;
  beforeLogin?: () => void;
  labels?: [string, string];
}) {
  const { keys, busy, toggle, loading, loggedIn } = useFollows();
  const saved = keys.has(id);
  const label = labels[saved ? 1 : 0];
  return (
    <button
      type="button"
      aria-label={label + ' ' + name}
      aria-pressed={saved}
      disabled={!!busy || loading}
      className="inline-flex min-h-10 shrink-0 cursor-pointer items-center justify-center gap-1 rounded-xl border border-emerald-950/15 bg-white px-3 text-xs font-bold text-[#0E3B2B] disabled:opacity-60"
      onClick={() => {
        if (!loggedIn) beforeLogin?.();
        toggle(id, name);
      }}
    >
      <Heart aria-hidden size={16} className={saved ? 'fill-rose-500 text-rose-500' : ''} />
      {busy === id ? '…' : label}
    </button>
  );
}
