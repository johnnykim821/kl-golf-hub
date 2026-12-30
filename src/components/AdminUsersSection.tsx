import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ShieldAlert,
  RefreshCw,
  UserX,
  Unlink,
  KeyRound,
  Users,
  CheckCircle2,
  AlertCircle,
  Crown,
} from 'lucide-react';
import { ScoreDialog } from './ScoreDialog';
import type { AuthUser, CoreMemberId, StorageMode } from '../types';
import {
  CORE_SQUAD_OPTIONS,
  adminDeleteUser,
  adminListUsers,
  adminResetUserPassword,
  adminSetUserMember,
} from '../services/golfBackend';

interface AdminUsersSectionProps {
  currentUser: AuthUser | null;
  storageMode: StorageMode;
  onRefreshState: () => Promise<void>;
}

function formatDateTime(iso?: string): string {
  if (!iso) return '—';
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleString('zh-CN', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
  } catch {
    return iso;
  }
}

function PasswordResetDialog({ user, onDismiss }: { user: AuthUser; onDismiss: () => void }) {
  const input = useRef<HTMLInputElement>(null);
  const done = useRef<HTMLButtonElement>(null);
  const [status, setStatus] = useState<'editing' | 'saving' | 'saved'>('editing');
  const [error, setError] = useState('');
  const [visible, setVisible] = useState(false);
  const busy = status === 'saving';

  useEffect(() => {
    if (status === 'editing') input.current?.focus();
    if (status === 'saved') done.current?.focus();
  }, [status]);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (status !== 'editing' || !input.current) return;
    setError('');
    setVisible(false);
    setStatus('saving');
    try {
      await adminResetUserPassword(user.id, input.current.value);
      setStatus('saved');
    } catch (err) {
      setError(err instanceof Error ? err.message : '重置密码失败，请重试');
      setStatus('editing');
    }
  };

  return (
    <ScoreDialog title="重置密码" busy={busy} onDismiss={onDismiss}>
      <p className="mb-4 break-all text-sm font-bold text-[#0E3B2B]">账号 @{user.username}</p>
      {status === 'saved' ? (
        <>
          <p role="status" className="flex items-start gap-2 text-sm text-emerald-800">
            <CheckCircle2 className="size-5 shrink-0" />
            密码已重置，请让该球友使用新密码重新登录。
          </p>
          <button ref={done} type="button" onClick={onDismiss}
            className="mt-5 min-h-11 w-full cursor-pointer rounded-xl bg-[#0E3B2B] text-sm font-bold text-white">
            完成
          </button>
        </>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          <label className="block text-sm font-semibold text-[#0E3B2B]">
            新密码（至少 4 位）
            <input
              ref={input}
              type={visible ? 'text' : 'password'}
              required
              minLength={4}
              autoComplete="new-password"
              autoCapitalize="none"
              spellCheck={false}
              disabled={busy}
              onChange={() => setError('')}
              className="mt-2 block w-full rounded-xl border border-[#14533C]/30 px-3 py-2.5 text-base outline-none focus:border-[#0E3B2B] focus:ring-1 focus:ring-[#0E3B2B]"
            />
          </label>
          <label className="flex w-fit cursor-pointer items-center gap-2 text-sm">
            <input type="checkbox" checked={visible} disabled={busy}
              onChange={e => setVisible(e.target.checked)} className="size-4 accent-[#0E3B2B]" />
            显示新密码
          </label>
          {error && <p role="alert" className="break-words text-sm text-rose-800">{error}</p>}
          <div className="flex gap-2 text-sm font-bold">
            <button type="button" disabled={busy} onClick={onDismiss}
              className="min-h-11 cursor-pointer rounded-xl border border-slate-300 px-4 disabled:opacity-60">
              取消
            </button>
            <button type="submit" disabled={busy}
              className="min-h-11 flex-1 cursor-pointer rounded-xl bg-[#0E3B2B] text-white hover:bg-[#14533C] disabled:opacity-60">
              {busy ? '正在重置…' : '确认重置密码'}
            </button>
          </div>
        </form>
      )}
    </ScoreDialog>
  );
}

export function AdminUsersSection({
  currentUser,
  storageMode,
  onRefreshState,
}: AdminUsersSectionProps) {
  const [users, setUsers] = useState<AuthUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyUserId, setBusyUserId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const [resetTarget, setResetTarget] = useState<AuthUser | null>(null);

  const isAdmin = currentUser?.squadMemberId === 'jmh';

  const flash = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };

  const loadUsers = useCallback(async () => {
    if (!isAdmin) return;
    setLoading(true);
    setError(null);
    try {
      const list = await adminListUsers();
      setUsers(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : '加载用户列表失败');
    } finally {
      setLoading(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  const claimedMap = useMemo(() => {
    const map = new Map<CoreMemberId, AuthUser>();
    users.forEach((u) => {
      if (u.squadMemberId) map.set(u.squadMemberId, u);
    });
    return map;
  }, [users]);

  if (!isAdmin) {
    return (
      <section className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-center text-sm font-semibold text-rose-800">
        无权访问该页面（仅 JMH 管理员可查看）。
      </section>
    );
  }

  const handleSetMember = async (user: AuthUser, nextMemberId: CoreMemberId | null) => {
    setBusyUserId(user.id);
    setError(null);
    try {
      await adminSetUserMember(user.id, nextMemberId);
      await Promise.all([loadUsers(), onRefreshState()]);
      flash(
        nextMemberId
          ? `已将 @${user.username} 绑定为 ${nextMemberId.toUpperCase()}！`
          : `已取消 @${user.username} 的认领身份，该位置已重新开放注册！`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : '修改认领状态失败');
    } finally {
      setBusyUserId(null);
    }
  };

  const handleDeleteUser = async (user: AuthUser) => {
    const extra = user.squadMemberId
      ? `（将同时释放 ${user.squadMemberId.toUpperCase()} 的认领名额）`
      : '';
    if (!window.confirm(`确定要永久删除注册用户 @${user.username} 吗？${extra}`)) {
      return;
    }
    setBusyUserId(user.id);
    setError(null);
    try {
      await adminDeleteUser(user.id);
      await Promise.all([loadUsers(), onRefreshState()]);
      flash(`已删除用户 @${user.username}${extra}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : '删除用户失败');
    } finally {
      setBusyUserId(null);
    }
  };

  const claimedCount = claimedMap.size;

  return (
    <section className="space-y-6">
      {/* Feedback & Error Banners */}
      {toast && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-2.5 text-xs font-bold text-emerald-900 shadow-sm">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
          <span>{toast}</span>
        </div>
      )}
      {error && (
        <div className="flex items-start gap-2 rounded-xl border border-rose-300 bg-rose-50 px-4 py-2.5 text-xs font-semibold text-rose-800 shadow-sm">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Header + 7-Member Claim Overview */}
      <div className="rounded-2xl border border-[#C59B42]/45 bg-white p-5 shadow-sm">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-[#0E3B2B] px-3 py-1 text-xs font-bold text-[#E5C16C]">
              <Crown className="h-3.5 w-3.5" />
              <span>仅 JMH 管理员可见 · 注册用户管理中心</span>
            </div>
            <h2 className="mt-2 text-2xl font-bold text-[#0E3B2B]">
              注册用户信息 & 7 位球友认领管理
            </h2>
            <p className="mt-1 text-xs text-[#54685D]">
              数据源：{storageMode === 'supabase' ? '☁️ Supabase 云端数据库' : '💻 本机演示模式'} ·
              当前共 <strong className="font-mono-num text-[#0E3B2B]">{users.length}</strong> 位注册用户，
              7 位核心球友已认领 <strong className="font-mono-num text-[#0E3B2B]">{claimedCount}/7</strong>
            </p>
          </div>

          <button
            type="button"
            onClick={() => void loadUsers()}
            disabled={loading}
            className="cursor-pointer inline-flex items-center gap-1.5 self-start rounded-xl border border-[#14533C]/20 bg-[#FAF8F2] px-3.5 py-2 text-xs font-bold text-[#0E3B2B] transition hover:bg-[#E8F0EC] disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            刷新用户列表
          </button>
        </div>

        {/* 7-Member Claim Status Grid */}
        <div className="mt-5 border-t border-[#14533C]/10 pt-4">
          <h3 className="mb-2.5 flex items-center gap-1.5 text-xs font-bold text-[#0E3B2B]">
            <Users className="h-3.5 w-3.5 text-[#C59B42]" />
            7 位核心球友认领状态一览
          </h3>
          <div className="grid gap-2 sm:grid-cols-2 md:grid-cols-4 lg:grid-cols-7">
            {CORE_SQUAD_OPTIONS.map((opt) => {
              const owner = claimedMap.get(opt.id);
              const isSelf = opt.id === 'jmh';
              return (
                <div
                  key={opt.id}
                  className={`rounded-xl border p-2.5 text-xs ${
                    owner
                      ? isSelf
                        ? 'border-[#C59B42] bg-[#FAF7EE]'
                        : 'border-emerald-200 bg-emerald-50/70'
                      : 'border-dashed border-[#14533C]/20 bg-[#FCFBF8]'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono-num font-extrabold text-[#0E3B2B]">{opt.label}</span>
                    <span
                      className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                        owner
                          ? isSelf
                            ? 'bg-[#0E3B2B] text-[#E5C16C]'
                            : 'bg-emerald-700 text-white'
                          : 'bg-[#EEF3F0] text-[#5B6E64]'
                      }`}
                    >
                      {owner ? (isSelf ? '管理员' : '已认领') : '待认领'}
                    </span>
                  </div>
                  <div className="mt-1.5 truncate text-[11px] font-semibold text-[#1E3328]">
                    {owner ? `@${owner.username}` : '无人绑定'}
                  </div>
                  {owner && !isSelf && (
                    <button
                      type="button"
                      disabled={busyUserId === owner.id}
                      onClick={() => handleSetMember(owner, null)}
                      className="cursor-pointer mt-2 inline-flex w-full items-center justify-center gap-1 rounded-lg border border-amber-300 bg-white py-1 text-[10px] font-bold text-amber-800 transition hover:bg-amber-50 disabled:opacity-50"
                    >
                      <Unlink className="h-3 w-3" />
                      取消认领
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {resetTarget && (
        <PasswordResetDialog user={resetTarget} onDismiss={() => setResetTarget(null)} />
      )}

      {/* Registered Users Table / List */}
      <div className="rounded-2xl border border-[#14533C]/15 bg-white p-5 shadow-sm">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="flex items-center gap-2 text-base font-bold text-[#0E3B2B]">
            <ShieldAlert className="h-4 w-4 text-[#14533C]" />
            全部注册用户清单（{users.length} 人）
          </h3>
          <span className="text-[11px] text-[#64786D]">
            取消认领或删除用户后，对应身份立即恢复可选
          </span>
        </div>

        {loading && users.length === 0 ? (
          <div className="py-10 text-center text-xs text-[#5B6E64]">正在加载用户数据...</div>
        ) : users.length === 0 ? (
          <div className="py-10 text-center text-xs text-[#5B6E64]">暂无注册用户。</div>
        ) : (
          <div className="space-y-2.5">
            {users.map((u) => {
              const isSelfAdmin = u.squadMemberId === 'jmh';
              const isBusy = busyUserId === u.id;
              const assignableOptions = CORE_SQUAD_OPTIONS.filter(
                (opt) =>
                  opt.id !== 'jmh' &&
                  (!claimedMap.has(opt.id) || opt.id === u.squadMemberId),
              );

              return (
                <div
                  key={u.id}
                  className={`flex flex-col gap-3 rounded-xl border p-3.5 transition lg:flex-row lg:items-center lg:justify-between ${
                    isSelfAdmin
                      ? 'border-[#C59B42]/60 bg-[#FAF7EE]'
                      : 'border-[#14533C]/12 bg-[#FCFBF8]'
                  }`}
                >
                  {/* Left: User info */}
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span
                      className={`font-mono-num inline-flex min-w-[54px] justify-center rounded-lg px-2.5 py-1 text-xs font-extrabold ${
                        isSelfAdmin
                          ? 'bg-[#0E3B2B] text-[#E5C16C]'
                          : u.squadMemberId
                            ? 'bg-emerald-700 text-white'
                            : 'bg-[#E8F0EC] text-[#4B6156]'
                      }`}
                    >
                      {u.squadMemberId ? u.squadMemberId.toUpperCase() : '访客'}
                    </span>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-[#0E3B2B]">@{u.username}</span>
                        {isSelfAdmin && (
                          <span className="rounded bg-[#0E3B2B] px-1.5 py-0.5 text-[10px] font-bold text-[#E5C16C]">
                            网站管理员（受保护）
                          </span>
                        )}
                      </div>
                      <div className="font-mono-num mt-0.5 text-[11px] text-[#64786D]">
                        注册时间：{formatDateTime(u.createdAt)}
                      </div>
                    </div>
                  </div>

                  {/* Right: Admin Actions */}
                  {isSelfAdmin ? (
                    <span className="text-[11px] font-semibold text-[#7A5913]">
                      本人管理员账号受保护，不可删除或解绑
                    </span>
                  ) : (
                    <div className="flex flex-wrap items-center gap-2">
                      {/* Direct Reassign Dropdown */}
                      <select
                        aria-label={`修改 @${u.username} 的认领身份`}
                        disabled={isBusy}
                        value={u.squadMemberId || ''}
                        onChange={(e) => {
                          const val = e.target.value;
                          void handleSetMember(u, val ? (val as CoreMemberId) : null);
                        }}
                        className="cursor-pointer rounded-lg border border-[#14533C]/20 bg-white px-2.5 py-1.5 text-xs font-semibold text-[#0E3B2B] outline-none focus:border-[#0E3B2B] disabled:opacity-50"
                      >
                        <option value="">未认领（普通球友）</option>
                        {assignableOptions.map((opt) => (
                          <option key={opt.id} value={opt.id}>
                            绑定为 {opt.label}
                          </option>
                        ))}
                      </select>

                      {u.squadMemberId && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleSetMember(u, null)}
                          className="cursor-pointer inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-xs font-bold text-amber-800 transition hover:bg-amber-100 disabled:opacity-50"
                        >
                          <Unlink className="h-3.5 w-3.5" />
                          取消认领
                        </button>
                      )}

                      <button
                        type="button"
                        disabled={isBusy}
                        aria-haspopup="dialog"
                        onClick={() => setResetTarget(u)}
                        className="cursor-pointer inline-flex items-center gap-1 rounded-lg border border-[#14533C]/20 bg-white px-2.5 py-1.5 text-xs font-semibold text-[#0E3B2B] transition hover:bg-[#E8F0EC] disabled:opacity-50"
                      >
                        <KeyRound className="h-3.5 w-3.5 text-[#C59B42]" />
                        重置密码
                      </button>

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleDeleteUser(u)}
                        className="cursor-pointer inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-bold text-rose-700 transition hover:bg-rose-100 disabled:opacity-50"
                      >
                        <UserX className="h-3.5 w-3.5" />
                        删除用户
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
