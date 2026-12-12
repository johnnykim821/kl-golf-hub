import { useEffect, useState } from 'react';
import { X, Save, RotateCcw, Shuffle, Sparkles } from 'lucide-react';
import type { CoreMemberId, MemberStatOverride } from '../types';
import { GAME_PLAYERS } from '../data/players';
import {
  BOTTOM_COLORS,
  BOTTOM_TYPES,
  BUILD_OPTIONS,
  CLOTHING_COLORS,
  DEFAULT_AVATARS,
  FACE_SHAPES,
  HAIR_COLORS,
  HAIR_STYLES,
  HAT_STYLES,
  HEIGHT_OPTIONS,
  SKIN_TONES,
  SUNGLASSES_OPTIONS,
  TOP_PATTERNS,
  resolveAvatar,
  type CustomAvatarConfig,
} from '../data/avatarConfig';
import { GolferFullCartoon } from './GolfSceneCanvas';
import { saveMemberAvatar } from '../services/golfBackend';

interface AvatarCustomizerModalProps {
  isOpen: boolean;
  initialPlayerId: CoreMemberId;
  loggedInMemberId: CoreMemberId | null;
  memberStats?: Record<string, MemberStatOverride>;
  avatarsMap: Record<string, Partial<CustomAvatarConfig>>;
  onClose: () => void;
  onSaved: (playerId: CoreMemberId, config: CustomAvatarConfig, scope: 'cloud' | 'local') => void;
}

export function AvatarCustomizerModal({
  isOpen,
  initialPlayerId,
  loggedInMemberId,
  memberStats,
  avatarsMap,
  onClose,
  onSaved,
}: AvatarCustomizerModalProps) {
  const isAdmin = loggedInMemberId === 'jmh';
  const [targetId, setTargetId] = useState<CoreMemberId>(initialPlayerId);
  const [draftsByMember, setDraftsByMember] = useState<
    Partial<Record<CoreMemberId, CustomAvatarConfig>>
  >({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (isOpen) {
      const startId = isAdmin ? initialPlayerId : loggedInMemberId || initialPlayerId;
      setTargetId(startId);
      setDraftsByMember({});
    }
  }, [isOpen, initialPlayerId, isAdmin, loggedInMemberId]);

  if (!isOpen) return null;

  const targetPlayer = GAME_PLAYERS.find((p) => p.id === targetId) ?? GAME_PLAYERS[2];
  const draft = draftsByMember[targetId] ?? resolveAvatar(targetId, avatarsMap);
  const dirtyIds = Object.keys(draftsByMember) as CoreMemberId[];

  const setDraft = (
    updater: CustomAvatarConfig | ((prev: CustomAvatarConfig) => CustomAvatarConfig),
  ) => {
    setDraftsByMember((prevMap) => {
      const cur = prevMap[targetId] ?? resolveAvatar(targetId, avatarsMap);
      const nextVal = typeof updater === 'function' ? updater(cur) : updater;
      return {
        ...prevMap,
        [targetId]: nextVal,
      };
    });
  };

  const handleSwitchTarget = (nextId: CoreMemberId) => {
    setTargetId(nextId);
  };

  const handleRandomize = () => {
    const pick = <T,>(arr: T[]): T => arr[Math.floor(Math.random() * arr.length)];
    const topC = pick(CLOTHING_COLORS);
    const hatC = pick(CLOTHING_COLORS);
    setDraft({
      skin: pick(SKIN_TONES).hex,
      faceShape: pick(FACE_SHAPES).id,
      hairStyle: pick(HAIR_STYLES).id,
      hairColor: pick(HAIR_COLORS).hex,
      height: pick(HEIGHT_OPTIONS).id,
      build: pick(BUILD_OPTIONS).id,
      hatStyle: pick(HAT_STYLES).id,
      hatColor: hatC.hex,
      sunglasses: pick(SUNGLASSES_OPTIONS).id,
      topColor: topC.hex,
      topTrim: topC.trim,
      topPattern: pick(TOP_PATTERNS).id,
      bottomType: pick(BOTTOM_TYPES).id,
      bottomColor: pick(BOTTOM_COLORS).hex,
      shoeColor: '#FFFFFF',
    });
  };

  const handleReset = () => {
    setDraft({ ...DEFAULT_AVATARS[targetId] });
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const idsToSave: CoreMemberId[] = dirtyIds.length > 0 ? dirtyIds : [targetId];
      const savedResults: { memberId: CoreMemberId; cfg: CustomAvatarConfig; scope: 'cloud' | 'local' }[] = [];
      for (const memberId of idsToSave) {
        const cfg = draftsByMember[memberId] ?? resolveAvatar(memberId, avatarsMap);
        const scope = await saveMemberAvatar(
          memberId,
          cfg as unknown as Record<string, string>,
        );
        savedResults.push({ memberId, cfg, scope });
      }
      for (const item of savedResults) {
        onSaved(item.memberId, item.cfg, item.scope);
      }
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const canCloudSave = Boolean(loggedInMemberId && (isAdmin || loggedInMemberId === targetId));

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3 backdrop-blur-[2px] sm:p-5"
      onClick={onClose}
    >
      <div
        className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-[#C59B42]/50 bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between bg-[#0E3B2B] px-5 py-3.5 text-white">
          <div className="flex items-center gap-2.5">
            <Sparkles className="h-5 w-5 text-[#E5C16C]" />
            <div>
              <h3 className="text-base font-bold">球友卡通形象捏脸 & 穿搭工作室</h3>
              <p className="text-[11px] text-[#BFD8CA]">
                自定义肤色、脸型、发型、身高、胖瘦、帽子、墨镜、上衣与短裤/长裤（局内挥杆 & 围观同步生效！）
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-lg p-1.5 text-[#BFD8CA] hover:bg-white/10 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="grid flex-1 gap-5 overflow-y-auto p-5 lg:grid-cols-12">
          {/* Left: Live Full-Body Cartoon Preview */}
          <div className="flex flex-col items-center justify-between rounded-2xl border border-[#C59B42]/35 bg-[#FAF8F2] p-4 lg:col-span-4">
            <div className="w-full">
              {/* Target selector (JMH admin can customize all 7; others customize themselves or preview) */}
              <div className="mb-3">
                <div className="mb-1.5 text-[11px] font-bold text-[#0E3B2B]">
                  {isAdmin ? '👑 管理员可切换定制全部 7 人形象：' : '当前编辑人物：'}
                </div>
                <div className="flex flex-wrap gap-1">
                  {GAME_PLAYERS.map((p) => {
                    const active = p.id === targetId;
                    const disabled = !isAdmin && loggedInMemberId !== null && p.id !== loggedInMemberId;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        disabled={disabled}
                        onClick={() => handleSwitchTarget(p.id as CoreMemberId)}
                        className={`cursor-pointer inline-flex items-center gap-1 font-mono-num rounded-lg px-2 py-1 text-[11px] font-bold transition disabled:cursor-not-allowed disabled:opacity-40 ${
                          active
                            ? 'bg-[#0E3B2B] text-[#E5C16C]'
                            : 'border border-[#14533C]/15 bg-white text-[#354B40] hover:border-[#C59B42]'
                        }`}
                      >
                        <span>{p.code}</span>
                        {Boolean(draftsByMember[p.id as CoreMemberId]) && (
                          <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="mx-auto max-w-[205px]">
                <GolferFullCartoon
                  playerId={targetId}
                  code={targetPlayer.code}
                  rank={targetPlayer.rank}
                  pb={memberStats?.[targetId]?.pb ?? targetPlayer.pb}
                  avatarOverride={draft}
                  active
                />
              </div>
            </div>

            <div className="mt-4 flex w-full gap-2">
              <button
                type="button"
                onClick={handleRandomize}
                className="cursor-pointer inline-flex flex-1 items-center justify-center gap-1 rounded-xl border border-[#14533C]/20 bg-white py-2 text-xs font-bold text-[#0E3B2B] hover:bg-[#E8F0EC]"
              >
                <Shuffle className="h-3.5 w-3.5 text-[#C59B42]" />
                随机穿搭
              </button>
              <button
                type="button"
                onClick={handleReset}
                className="cursor-pointer inline-flex items-center justify-center gap-1 rounded-xl border border-[#14533C]/20 bg-white px-3 py-2 text-xs font-semibold text-[#54685D] hover:bg-[#EEE]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                重置
              </button>
            </div>
          </div>

          {/* Right: Full Trait Controls */}
          <div className="space-y-4 text-xs lg:col-span-8">
            {/* 1. Skin Tone + Face Shape */}
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="font-bold text-[#0E3B2B]">① 肤色</label>
                <div className="mt-1.5 flex flex-wrap gap-2">
                  {SKIN_TONES.map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => setDraft((d) => ({ ...d, skin: st.hex }))}
                      className={`cursor-pointer flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold ${
                        draft.skin === st.hex
                          ? 'border-[#0E3B2B] bg-[#FAF7EE] ring-2 ring-[#C59B42]/40'
                          : 'border-[#14533C]/15 bg-white'
                      }`}
                    >
                      <span
                        className="h-3.5 w-3.5 rounded-full border border-black/15"
                        style={{ backgroundColor: st.hex }}
                      />
                      {st.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="font-bold text-[#0E3B2B]">② 脸型</label>
                <div className="mt-1.5 grid grid-cols-2 gap-1.5">
                  {FACE_SHAPES.map((fs) => (
                    <button
                      key={fs.id}
                      type="button"
                      onClick={() => setDraft((d) => ({ ...d, faceShape: fs.id }))}
                      className={`cursor-pointer rounded-lg border py-1.5 font-semibold ${
                        draft.faceShape === fs.id
                          ? 'border-[#0E3B2B] bg-[#0E3B2B] text-[#E5C16C]'
                          : 'border-[#14533C]/15 bg-[#FCFBF8] text-[#354B40]'
                      }`}
                    >
                      {fs.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* 2. Height + Body Build (矮胖/高瘦/壮实) */}
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="font-bold text-[#0E3B2B]">③ 身高</label>
                <div className="mt-1.5 grid grid-cols-3 gap-1.5">
                  {HEIGHT_OPTIONS.map((ho) => (
                    <button
                      key={ho.id}
                      type="button"
                      onClick={() => setDraft((d) => ({ ...d, height: ho.id }))}
                      className={`cursor-pointer rounded-lg border py-1.5 font-semibold ${
                        draft.height === ho.id
                          ? 'border-[#0E3B2B] bg-[#0E3B2B] text-[#E5C16C]'
                          : 'border-[#14533C]/15 bg-[#FCFBF8] text-[#354B40]'
                      }`}
                    >
                      {ho.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="font-bold text-[#0E3B2B]">④ 体型（瘦 / 匀称 / 壮 / 微胖）</label>
                <div className="mt-1.5 grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                  {BUILD_OPTIONS.map((bo) => (
                    <button
                      key={bo.id}
                      type="button"
                      onClick={() => setDraft((d) => ({ ...d, build: bo.id }))}
                      className={`cursor-pointer rounded-lg border py-1.5 font-semibold ${
                        draft.build === bo.id
                          ? 'border-[#0E3B2B] bg-[#0E3B2B] text-[#E5C16C]'
                          : 'border-[#14533C]/15 bg-[#FCFBF8] text-[#354B40]'
                      }`}
                    >
                      {bo.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* 3. Hair Style & Color */}
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="font-bold text-[#0E3B2B]">⑤ 发型</label>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {HAIR_STYLES.map((hs) => (
                    <button
                      key={hs.id}
                      type="button"
                      onClick={() => setDraft((d) => ({ ...d, hairStyle: hs.id }))}
                      className={`cursor-pointer rounded-lg border px-2.5 py-1.5 font-semibold ${
                        draft.hairStyle === hs.id
                          ? 'border-[#0E3B2B] bg-[#0E3B2B] text-[#E5C16C]'
                          : 'border-[#14533C]/15 bg-[#FCFBF8] text-[#354B40]'
                      }`}
                    >
                      {hs.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="font-bold text-[#0E3B2B]">⑥ 发色</label>
                <div className="mt-1.5 flex flex-wrap gap-2">
                  {HAIR_COLORS.map((hc) => (
                    <button
                      key={hc.hex}
                      type="button"
                      onClick={() => setDraft((d) => ({ ...d, hairColor: hc.hex }))}
                      className={`cursor-pointer flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold ${
                        draft.hairColor === hc.hex
                          ? 'border-[#0E3B2B] bg-[#FAF7EE] ring-2 ring-[#C59B42]/40'
                          : 'border-[#14533C]/15 bg-white'
                      }`}
                    >
                      <span
                        className="h-3.5 w-3.5 rounded-full border border-black/15"
                        style={{ backgroundColor: hc.hex }}
                      />
                      {hc.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* 4. Hat + Sunglasses */}
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="font-bold text-[#0E3B2B]">⑦ 帽子款式 & 配色</label>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {HAT_STYLES.map((ht) => (
                    <button
                      key={ht.id}
                      type="button"
                      onClick={() => setDraft((d) => ({ ...d, hatStyle: ht.id }))}
                      className={`cursor-pointer rounded-lg border px-2.5 py-1 font-semibold ${
                        draft.hatStyle === ht.id
                          ? 'border-[#0E3B2B] bg-[#0E3B2B] text-[#E5C16C]'
                          : 'border-[#14533C]/15 bg-[#FCFBF8] text-[#354B40]'
                      }`}
                    >
                      {ht.label}
                    </button>
                  ))}
                </div>
                {draft.hatStyle !== 'none' && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {CLOTHING_COLORS.map((c) => (
                      <button
                        key={`hat-${c.hex}`}
                        type="button"
                        title={c.label}
                        onClick={() => setDraft((d) => ({ ...d, hatColor: c.hex }))}
                        className={`cursor-pointer h-6 w-6 rounded-full border-2 ${
                          draft.hatColor === c.hex
                            ? 'border-[#C59B42] scale-110 shadow'
                            : 'border-black/15'
                        }`}
                        style={{ backgroundColor: c.hex }}
                      />
                    ))}
                  </div>
                )}
              </div>

              <div>
                <label className="font-bold text-[#0E3B2B]">⑧ 墨镜</label>
                <div className="mt-1.5 grid grid-cols-2 gap-1.5">
                  {SUNGLASSES_OPTIONS.map((sg) => (
                    <button
                      key={sg.id}
                      type="button"
                      onClick={() => setDraft((d) => ({ ...d, sunglasses: sg.id }))}
                      className={`cursor-pointer rounded-lg border py-1.5 font-semibold ${
                        draft.sunglasses === sg.id
                          ? 'border-[#0E3B2B] bg-[#0E3B2B] text-[#E5C16C]'
                          : 'border-[#14533C]/15 bg-[#FCFBF8] text-[#354B40]'
                      }`}
                    >
                      {sg.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* 5. Top Polo + Bottom (Shorts vs Pants) */}
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="font-bold text-[#0E3B2B]">⑨ 上衣 Polo 款式 & 配色</label>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {TOP_PATTERNS.map((tp) => (
                    <button
                      key={tp.id}
                      type="button"
                      onClick={() => setDraft((d) => ({ ...d, topPattern: tp.id }))}
                      className={`cursor-pointer rounded-lg border px-2.5 py-1 font-semibold ${
                        draft.topPattern === tp.id
                          ? 'border-[#0E3B2B] bg-[#0E3B2B] text-[#E5C16C]'
                          : 'border-[#14533C]/15 bg-[#FCFBF8] text-[#354B40]'
                      }`}
                    >
                      {tp.label}
                    </button>
                  ))}
                </div>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {CLOTHING_COLORS.map((c) => (
                    <button
                      key={`top-${c.hex}`}
                      type="button"
                      title={c.label}
                      onClick={() =>
                        setDraft((d) => ({ ...d, topColor: c.hex, topTrim: c.trim }))
                      }
                      className={`cursor-pointer h-6 w-6 rounded-full border-2 ${
                        draft.topColor === c.hex
                          ? 'border-[#C59B42] scale-110 shadow'
                          : 'border-black/15'
                      }`}
                      style={{ backgroundColor: c.hex }}
                    />
                  ))}
                </div>
              </div>

              <div>
                <label className="font-bold text-[#0E3B2B]">⑩ 下装（短裤 / 长裤）& 配色</label>
                <div className="mt-1.5 grid grid-cols-2 gap-1.5">
                  {BOTTOM_TYPES.map((bt) => (
                    <button
                      key={bt.id}
                      type="button"
                      onClick={() => setDraft((d) => ({ ...d, bottomType: bt.id }))}
                      className={`cursor-pointer rounded-lg border py-1.5 font-semibold ${
                        draft.bottomType === bt.id
                          ? 'border-[#0E3B2B] bg-[#0E3B2B] text-[#E5C16C]'
                          : 'border-[#14533C]/15 bg-[#FCFBF8] text-[#354B40]'
                      }`}
                    >
                      {bt.label}
                    </button>
                  ))}
                </div>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {BOTTOM_COLORS.map((bc) => (
                    <button
                      key={`bot-${bc.hex}`}
                      type="button"
                      title={bc.label}
                      onClick={() => setDraft((d) => ({ ...d, bottomColor: bc.hex }))}
                      className={`cursor-pointer h-6 w-6 rounded-full border-2 ${
                        draft.bottomColor === bc.hex
                          ? 'border-[#C59B42] scale-110 shadow'
                          : 'border-black/15'
                      }`}
                      style={{ backgroundColor: bc.hex }}
                    />
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#14533C]/12 bg-[#FAF8F2] px-5 py-3">
          <span className="text-[11px] text-[#5B6E64]">
            {canCloudSave
              ? '☁️ 点击保存将同步到云端，全队所有球友手机实时可见你的新形象！'
              : '💻 当前未登录本人核心账号，保存后将在本机浏览器生效（登录后可云端同步全队）'}
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={onClose}
              className="cursor-pointer rounded-xl border border-[#14533C]/20 bg-white px-4 py-2 text-xs font-bold text-[#4B6156]"
            >
              取消
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSave()}
              className="cursor-pointer inline-flex items-center gap-1.5 rounded-xl bg-[#0E3B2B] px-5 py-2 text-xs font-extrabold text-[#E5C16C] shadow-sm hover:bg-[#14533C] disabled:opacity-60"
            >
              <Save className="h-3.5 w-3.5" />
              {saving
                ? `保存中 (${dirtyIds.length || 1} 人)...`
                : dirtyIds.length > 1
                  ? `一次保存全部 ${dirtyIds.length} 位球友形象`
                  : `保存 ${targetPlayer.code} 的形象`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
