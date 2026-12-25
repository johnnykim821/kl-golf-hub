import { useEffect, useMemo, useState } from 'react';
import { X, LogIn, UserPlus, ShieldCheck, Cloud, HardDrive, CheckCircle2, AlertCircle } from 'lucide-react';
import type { AuthUser, CoreMemberId, StorageMode } from '../types';
import { CORE_SQUAD_OPTIONS, loginUser, registerUser } from '../services/golfBackend';

interface AuthModalProps {
  isOpen: boolean;
  initialMode?: 'login' | 'register';
  claimedMemberIds: CoreMemberId[];
  storageMode: StorageMode;
  onClose: () => void;
  onSuccess: (user: AuthUser) => Promise<void> | void;
}

const NONE_OPTION = '__NONE__';

export function AuthModal({
  isOpen,
  initialMode = 'login',
  claimedMemberIds,
  storageMode,
  onClose,
  onSuccess,
}: AuthModalProps) {
  const [mode, setMode] = useState<'login' | 'register'>(initialMode);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [selectedIdentity, setSelectedIdentity] = useState<string>(NONE_OPTION);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const availableMembers = useMemo(
    () => CORE_SQUAD_OPTIONS.filter((opt) => !claimedMemberIds.includes(opt.id)),
    [claimedMemberIds],
  );

  useEffect(() => {
    if (isOpen) {
      setMode(initialMode);
      setError(null);
      setPassword('');
      setConfirmPassword('');
    }
  }, [isOpen, initialMode]);

  // The background roster refresh must not reset a login form in progress.
  const firstAvailable = availableMembers[0]?.id ?? NONE_OPTION;
  useEffect(() => {
    if (isOpen) setSelectedIdentity(firstAvailable);
  }, [isOpen, initialMode, firstAvailable]);

  // If the currently selected member gets claimed while modal is open, reset selection
  useEffect(() => {
    if (
      selectedIdentity !== NONE_OPTION &&
      claimedMemberIds.includes(selectedIdentity as CoreMemberId)
    ) {
      setSelectedIdentity(availableMembers.length > 0 ? availableMembers[0].id : NONE_OPTION);
    }
  }, [claimedMemberIds, selectedIdentity, availableMembers]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (mode === 'register') {
      if (password !== confirmPassword) {
        setError('两次输入的密码不一致');
        return;
      }
      setSubmitting(true);
      try {
        const squadMemberId: CoreMemberId | null =
          selectedIdentity === NONE_OPTION ? null : (selectedIdentity as CoreMemberId);
        const user = await registerUser(username, password, squadMemberId);
        await onSuccess(user);
        onClose();
      } catch (err) {
        setError(err instanceof Error ? err.message : '注册失败，请重试');
      } finally {
        setSubmitting(false);
      }
    } else {
      setSubmitting(true);
      try {
        const user = await loginUser(username, password);
        await onSuccess(user);
        onClose();
      } catch (err) {
        setError(err instanceof Error ? err.message : '登录失败，请检查用户名和密码');
      } finally {
        setSubmitting(false);
      }
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md overflow-hidden rounded-2xl border border-[#C59B42]/40 bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="flex items-center justify-between bg-[#0E3B2B] px-5 py-4 text-white">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#14533C] text-[#E5C16C]">
              {mode === 'login' ? <LogIn className="h-4 w-4" /> : <UserPlus className="h-4 w-4" />}
            </div>
            <div>
              <h3 className="text-base font-bold">
                {mode === 'login' ? '球友登录' : '注册新账号（无需邮箱）'}
              </h3>
              <p className="text-[11px] text-[#BFD8CA]">
                KL Fairway · 7 位核心球友专属身份认领
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-lg p-1.5 text-[#BFD8CA] transition hover:bg-white/10 hover:text-white"
            aria-label="关闭弹窗"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Mode Tabs */}
        <div className="grid grid-cols-2 border-b border-[#14533C]/12 bg-[#FAF8F2] p-1.5">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setError(null);
            }}
            className={`cursor-pointer rounded-xl py-2 text-xs font-bold transition ${
              mode === 'login'
                ? 'bg-[#0E3B2B] text-[#E5C16C] shadow-sm'
                : 'text-[#4D6257] hover:text-[#0E3B2B]'
            }`}
          >
            已有账号 · 登录
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('register');
              setError(null);
            }}
            className={`cursor-pointer rounded-xl py-2 text-xs font-bold transition ${
              mode === 'register'
                ? 'bg-[#0E3B2B] text-[#E5C16C] shadow-sm'
                : 'text-[#4D6257] hover:text-[#0E3B2B]'
            }`}
          >
            首次来访 · 注册
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="space-y-4 p-5">
          {error && (
            <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs font-medium text-rose-700">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div>
            <label className="block text-xs font-bold text-[#1E3328]">用户名</label>
            <input
              type="text"
              required
              minLength={2}
              maxLength={24}
              autoComplete="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="输入用户名（2-24字符，如 johnny 或 adx）"
              className="mt-1.5 w-full rounded-xl border border-[#14533C]/20 bg-[#FCFBF8] px-3.5 py-2.5 text-sm text-[#18241E] outline-none transition focus:border-[#0E3B2B] focus:bg-white focus:ring-2 focus:ring-[#0E3B2B]/15"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-[#1E3328]">密码</label>
            <input
              type="password"
              required
              minLength={4}
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="至少 4 位密码"
              className="mt-1.5 w-full rounded-xl border border-[#14533C]/20 bg-[#FCFBF8] px-3.5 py-2.5 text-sm text-[#18241E] outline-none transition focus:border-[#0E3B2B] focus:bg-white focus:ring-2 focus:ring-[#0E3B2B]/15"
            />
          </div>

          {mode === 'register' && (
            <>
              <div>
                <label className="block text-xs font-bold text-[#1E3328]">确认密码</label>
                <input
                  type="password"
                  required
                  minLength={4}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="再次输入密码"
                  className="mt-1.5 w-full rounded-xl border border-[#14533C]/20 bg-[#FCFBF8] px-3.5 py-2.5 text-sm text-[#18241E] outline-none transition focus:border-[#0E3B2B] focus:bg-white focus:ring-2 focus:ring-[#0E3B2B]/15"
                />
              </div>

              {/* 7-Member Unique Identity Claiming List + 8th Option */}
              <div className="rounded-xl border border-[#C59B42]/40 bg-[#FAF7EE] p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="flex items-center gap-1.5 text-xs font-bold text-[#0E3B2B]">
                    <ShieldCheck className="h-4 w-4 text-[#C59B42]" />
                    选择你的身份（唯一绑定）
                  </label>
                  <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-bold text-[#6E4F0E]">
                    待认领 {availableMembers.length}/7
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-[#5B6E64]">
                  7 位球友每人仅可绑定 1 个账号，已被认领的身份会自动从下方列表移除；绑定后可编辑个人 PB 并记录每次下场成绩。
                </p>

                <div className="mt-2.5 max-h-48 space-y-1.5 overflow-y-auto pr-0.5">
                  {availableMembers.map((opt) => {
                    const checked = selectedIdentity === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setSelectedIdentity(opt.id)}
                        className={`cursor-pointer flex w-full items-center justify-between rounded-xl border px-3 py-2 text-left transition ${
                          checked
                            ? 'border-[#0E3B2B] bg-[#0E3B2B] text-white shadow-sm'
                            : 'border-[#14533C]/15 bg-white text-[#18241E] hover:border-[#C59B42]'
                        }`}
                      >
                        <div>
                          <span className="font-mono-num text-xs font-extrabold">{opt.label}</span>
                          <span
                            className={`ml-2 text-[11px] ${
                              checked ? 'text-[#D6E6DD]' : 'text-[#5B6E64]'
                            }`}
                          >
                            {opt.subtitle}
                          </span>
                        </div>
                        {checked && <CheckCircle2 className="h-4 w-4 shrink-0 text-[#E5C16C]" />}
                      </button>
                    );
                  })}

                  {/* Always-available 8th option */}
                  <button
                    type="button"
                    onClick={() => setSelectedIdentity(NONE_OPTION)}
                    className={`cursor-pointer flex w-full items-center justify-between rounded-xl border px-3 py-2 text-left transition ${
                      selectedIdentity === NONE_OPTION
                        ? 'border-[#0E3B2B] bg-[#0E3B2B] text-white shadow-sm'
                        : 'border-dashed border-[#14533C]/25 bg-white/80 text-[#3C5045] hover:border-[#0E3B2B]'
                    }`}
                  >
                    <div>
                      <span className="text-xs font-bold">我不是上面任何人</span>
                      <span
                        className={`ml-2 text-[11px] ${
                          selectedIdentity === NONE_OPTION ? 'text-[#D6E6DD]' : 'text-[#64786D]'
                        }`}
                      >
                        普通球友 · 可点赞助威 & 参与年终大赛押注晚饭局
                      </span>
                    </div>
                    {selectedIdentity === NONE_OPTION && (
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-[#E5C16C]" />
                    )}
                  </button>
                </div>
              </div>
            </>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="cursor-pointer flex w-full items-center justify-center gap-2 rounded-xl bg-[#0E3B2B] py-2.5 text-sm font-bold text-[#E5C16C] shadow-sm transition hover:bg-[#14533C] disabled:opacity-60"
          >
            {submitting
              ? '处理中...'
              : mode === 'login'
                ? '立即登录'
                : selectedIdentity === NONE_OPTION
                  ? '注册普通账号'
                  : `注册并认领 ${selectedIdentity.toUpperCase()} 身份`}
          </button>

          {/* Storage status footer */}
          <div className="flex items-center justify-center gap-1.5 pt-1 text-[11px] text-[#64786D]">
            {storageMode === 'supabase' ? (
              <>
                <Cloud className="h-3.5 w-3.5 text-emerald-700" />
                <span>Supabase 云端已连接 · 全员多设备实时同步</span>
              </>
            ) : (
              <>
                <HardDrive className="h-3.5 w-3.5 text-amber-700" />
                <span>当前为本机演示模式 · 填入 Supabase 密钥即刻开启多手机同步</span>
              </>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}
