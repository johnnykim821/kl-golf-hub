import { useEffect, useMemo, useRef, useState } from 'react';
import { Briefcase, Check, Lock, RotateCcw, Save, Sparkles, X } from 'lucide-react';
import type { CoreMemberId, MemberStatOverride } from '../types';
import { GAME_PLAYERS } from '../data/players';
import type { CustomAvatarConfig } from '../data/avatarConfig';
import {
  DEFAULT_BAGS,
  EQUIPMENT_CATALOG,
  EQUIPMENT_SLOTS,
  NONE_EQUIPMENT_ID,
  findEquipmentItem,
  findShaftItem,
  groupEquipmentByBrand,
  groupShaftsByBrand,
  resolveMemberBag,
  type EquipmentSlotId,
  type MemberBagConfig,
  type ShaftSlotId,
} from '../data/equipmentCatalog';
import { GolferAvatarPortrait } from './GolfSceneCanvas';
import { acquireDesktopScrollLock } from '../utils/scrollLock';
import { saveMemberBag } from '../services/golfBackend';

interface EquipmentBagModalProps {
  isOpen: boolean;
  initialPlayerId: CoreMemberId;
  loggedInMemberId: CoreMemberId | null;
  memberStats?: Record<string, MemberStatOverride>;
  avatarsMap?: Record<string, Partial<CustomAvatarConfig>>;
  bagsMap?: Record<string, Partial<MemberBagConfig>>;
  onClose: () => void;
  onSaved: (playerId: CoreMemberId, bag: MemberBagConfig, scope: 'cloud' | 'local') => void;
}

const BRAND_PRESETS: { label: string; brandMatch: string }[] = [
  { label: '全套泰勒梅', brandMatch: 'TaylorMade' },
  { label: '全套 Titleist', brandMatch: 'Titleist' },
  { label: '全套卡拉威', brandMatch: 'Callaway' },
  { label: '全套 PING', brandMatch: 'PING' },
  { label: '全套美津浓', brandMatch: 'Mizuno' },
];

export function EquipmentBagModal({
  isOpen,
  initialPlayerId,
  loggedInMemberId,
  memberStats,
  avatarsMap,
  bagsMap,
  onClose,
  onSaved,
}: EquipmentBagModalProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = dialog.current;
    if (!isOpen || !el) return;
    const unlock = acquireDesktopScrollLock();
    el.showModal();
    return () => {
      el.close();
      unlock();
    };
  }, [isOpen]);
  const isAdmin = loggedInMemberId === 'jmh';
  const [targetId, setTargetId] = useState<CoreMemberId>(initialPlayerId);
  const [draftsByMember, setDraftsByMember] = useState<
    Partial<Record<CoreMemberId, MemberBagConfig>>
  >({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setTargetId(initialPlayerId);
      setDraftsByMember({});
    }
  }, [isOpen, initialPlayerId]);

  const groupedBySlot = useMemo(() => {
    const out: Record<EquipmentSlotId, ReturnType<typeof groupEquipmentByBrand>> = {
      driver: groupEquipmentByBrand('driver'),
      fairwayWood: groupEquipmentByBrand('fairwayWood'),
      hybrid: groupEquipmentByBrand('hybrid'),
      irons: groupEquipmentByBrand('irons'),
      wedges: groupEquipmentByBrand('wedges'),
      putter: groupEquipmentByBrand('putter'),
    };
    return out;
  }, []);

  const woodShaftGroups = useMemo(() => groupShaftsByBrand('driver'), []);
  const ironShaftGroups = useMemo(() => groupShaftsByBrand('irons'), []);

  if (!isOpen) return null;

  const targetPlayer = GAME_PLAYERS.find((p) => p.id === targetId) ?? GAME_PLAYERS[2];
  const draft = draftsByMember[targetId] ?? resolveMemberBag(targetId, bagsMap);
  const dirtyIds = Object.keys(draftsByMember) as CoreMemberId[];
  const canCloudSave = isAdmin || (loggedInMemberId !== null && loggedInMemberId === targetId);
  const isReadOnlyOther = loggedInMemberId !== null && !canCloudSave;

  const setDraft = (updater: MemberBagConfig | ((prev: MemberBagConfig) => MemberBagConfig)) => {
    setDraftsByMember((prevMap) => {
      const cur = prevMap[targetId] ?? resolveMemberBag(targetId, bagsMap);
      const nextVal = typeof updater === 'function' ? updater(cur) : updater;
      return {
        ...prevMap,
        [targetId]: nextVal,
      };
    });
  };

  const handleSwitchMember = (nextId: CoreMemberId) => {
    setTargetId(nextId);
  };

  const handleSlotChange = (slot: EquipmentSlotId, itemId: string) => {
    setDraft((prev) => ({
      ...prev,
      [slot]: itemId,
    }));
  };

  const handleShaftChange = (slot: ShaftSlotId, shaftId: string) => {
    setDraft((prev) => ({
      ...prev,
      shafts: {
        ...(prev.shafts ?? {}),
        [slot]: shaftId,
      },
    }));
  };

  const handleNoteChange = (slot: EquipmentSlotId, noteVal: string) => {
    setDraft((prev) => ({
      ...prev,
      notes: {
        ...(prev.notes ?? {}),
        [slot]: noteVal,
      },
    }));
  };

  const handleApplyBrandPreset = (brandMatch: string) => {
    const next: MemberBagConfig = { ...draft };
    for (const slot of EQUIPMENT_SLOTS) {
      const found = EQUIPMENT_CATALOG[slot.id].find((item) => item.brand === brandMatch);
      if (found) {
        next[slot.id] = found.id;
      }
    }
    setDraft(next);
  };

  const handleReset = () => {
    setDraft({
      ...DEFAULT_BAGS[targetId],
      shafts: { ...(DEFAULT_BAGS[targetId].shafts ?? {}) },
      notes: { ...(DEFAULT_BAGS[targetId].notes ?? {}) },
    });
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const idsToSave: CoreMemberId[] =
        dirtyIds.length > 0 ? dirtyIds : [targetId];

      const savedResults: { memberId: CoreMemberId; bag: MemberBagConfig; scope: 'cloud' | 'local' }[] = [];
      for (const memberId of idsToSave) {
        const bagToSave = draftsByMember[memberId] ?? resolveMemberBag(memberId, bagsMap);
        const scope = await saveMemberBag(
          memberId,
          bagToSave as unknown as Record<string, unknown>,
        );
        savedResults.push({ memberId, bag: bagToSave, scope });
      }
      for (const item of savedResults) {
        onSaved(item.memberId, item.bag, item.scope);
      }
      onClose();
    } finally {
      setSaving(false);
    }
  };

  // Compute aggregate bag bonus overview for fun golf-RPG feel
  const bagStats = EQUIPMENT_SLOTS.reduce(
    (acc, slot) => {
      const item = findEquipmentItem(slot.id, draft[slot.id]);
      acc.dist += Math.round((item.distanceMod ?? 0) * 100);
      acc.forgive += Math.round((item.forgivenessMod ?? 0) * 100);
      return acc;
    },
    { dist: 0, forgive: 0 },
  );

  return (
    <dialog
      ref={dialog}
      aria-label="球友球包"
      onCancel={(event) => {
        event.preventDefault();
        if (!saving) onClose();
      }}
      className="m-auto max-h-none w-[calc(100%-1.5rem)] max-w-5xl rounded-3xl bg-transparent p-0 text-inherit backdrop:bg-black/65 backdrop:backdrop-blur-xs"
    >
      <div className="flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-3xl border border-[#C59B42]/45 bg-[#F6F4EC] shadow-2xl">
        <div className="flex shrink-0 items-center justify-between gap-2 bg-[#0E3B2B] px-4 py-2 text-white">
          <h3 className="flex items-center gap-2 text-base font-bold">
            <Briefcase className="size-5 text-[#E5C16C]" aria-hidden />
            {loggedInMemberId === targetId ? '我的球包' : '球友球包'}
          </h3>
          <button type="button" onClick={onClose} disabled={saving} aria-label="关闭球包"
            className="grid size-11 place-items-center rounded-full hover:bg-white/10">
            <X className="size-5" />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
          {/* 7-Player Switcher Bar */}
          <div className="border-b border-[#14533C]/12 bg-white px-5 py-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="mr-1 text-xs font-bold text-[#0E3B2B]">切换球友球包：</span>
                {GAME_PLAYERS.map((p) => {
                  const active = p.id === targetId;
                  const isMine = p.id === loggedInMemberId;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => handleSwitchMember(p.id as CoreMemberId)}
                      className={`cursor-pointer inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold transition ${
                        active
                          ? 'bg-[#0E3B2B] text-[#E5C16C] shadow-sm'
                          : 'bg-[#F3F1E8] text-[#35493E] hover:bg-[#E8F0EC]'
                      }`}
                    >
                      <span>{p.code}</span>
                      {isMine && (
                        <span className="rounded bg-[#C59B42] px-1 text-[9px] text-[#0E3B2B]">我</span>
                      )}
                      {Boolean(draftsByMember[p.id as CoreMemberId]) && (
                        <span
                          title="有未保存的修改"
                          className="h-2 w-2 rounded-full bg-amber-400 ring-2 ring-white/60"
                        />
                      )}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-2 text-[11px]">
                {canCloudSave ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-1 font-bold text-emerald-800">
                    <Check className="h-3 w-3" />
                    {isAdmin && targetId !== 'jmh'
                      ? 'JMH 管理员权限 · 可帮其云端保存'
                      : '可编辑并云端同步全队'}
                  </span>
                ) : isReadOnlyOther ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-1 font-bold text-amber-900">
                    <Lock className="h-3 w-3" />
                    正在参观队友装备（可切回自己修改）
                  </span>
                ) : (
                  <span className="rounded-full bg-[#E8F0EC] px-2.5 py-1 font-semibold text-[#35493E]">
                    预览模式（保存至本机浏览器）
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Body */}
          <div className="space-y-4 p-3 sm:p-5">
            {/* Selected Member Summary Banner + One-click Brand Suites */}
            <div className="flex flex-col gap-3 rounded-2xl border border-[#C59B42]/40 bg-[#FAF7EE] p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-3">
                <GolferAvatarPortrait
                  playerId={targetPlayer.id}
                  avatarOverride={avatarsMap?.[targetPlayer.id]}
                  size={52}
                />
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-base font-extrabold text-[#0E3B2B]">
                      {targetPlayer.code} 的 14 支主战球包
                    </span>
                    <span className="rounded bg-[#0E3B2B] px-2 py-0.5 text-[10px] font-bold text-[#E5C16C]">
                      PB {memberStats?.[targetPlayer.id]?.pb ?? targetPlayer.pb}
                    </span>
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-[#4A5E53]">
                    <span>{targetPlayer.title}</span>
                    <span>·</span>
                    <span className="font-semibold text-[#14533C]">
                      游戏手感加成：距离 +{bagStats.dist}% / 容错 +{bagStats.forgive}%
                    </span>
                  </div>
                </div>
              </div>

              {!isReadOnlyOther && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#7A5913]">
                    <Sparkles className="h-3 w-3" />
                    品牌套装：
                  </span>
                  {BRAND_PRESETS.map((preset) => (
                    <button
                      key={preset.brandMatch}
                      type="button"
                      onClick={() => handleApplyBrandPreset(preset.brandMatch)}
                      className="cursor-pointer rounded-lg border border-[#14533C]/20 bg-white px-2 py-1 text-[11px] font-semibold text-[#0E3B2B] transition hover:border-[#C59B42] hover:bg-[#0E3B2B] hover:text-[#E5C16C]"
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* 6 Equipment Slots Grid */}
            <div className="grid gap-3.5 md:grid-cols-2">
              {EQUIPMENT_SLOTS.map((slot) => {
                const selectedItem = findEquipmentItem(slot.id, draft[slot.id]);
                const isNone = selectedItem.id === NONE_EQUIPMENT_ID;
                const brandGroups = groupedBySlot[slot.id];
                const noteVal = draft.notes?.[slot.id] ?? '';
                const shaftSlotId = slot.hasShaft ? (slot.id as ShaftSlotId) : null;
                const selectedShaft = shaftSlotId
                  ? findShaftItem(shaftSlotId, draft.shafts?.[shaftSlotId])
                  : null;
                const shaftGroups = shaftSlotId === 'irons' ? ironShaftGroups : woodShaftGroups;

                return (
                  <div
                    key={slot.id}
                    className="flex flex-col justify-between rounded-2xl border border-[#14533C]/15 bg-white p-4 shadow-xs transition hover:border-[#C59B42]/60"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#F3F1E8] text-lg">
                            {slot.icon}
                          </span>
                          <div>
                            <div className="flex items-center gap-1.5">
                              <span className="text-sm font-extrabold text-[#0E3B2B]">
                                {slot.labelZh}
                              </span>
                              <span className="text-[10px] font-semibold uppercase tracking-wide text-[#7A8C82]">
                                {slot.labelEn}
                              </span>
                            </div>
                            <p className="text-[11px] text-[#5B6E64]">{slot.description}</p>
                          </div>
                        </div>

                        <span
                          className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                            isNone
                              ? 'bg-slate-200 text-slate-600'
                              : 'bg-[#0E3B2B]/8 text-[#0E3B2B]'
                          }`}
                        >
                          {isNone ? '无' : selectedItem.brand}
                        </span>
                      </div>

                      {/* Brand-Grouped Model Dropdown (with "无" option!) */}
                      <div className="mt-3">
                        <label
                          htmlFor={`bag-slot-${slot.id}`}
                          className="mb-1 block text-[10px] font-bold text-[#5B6E64]"
                        >
                          球杆品牌与型号（下拉含「无」及各大品牌）
                        </label>
                        <select
                          id={`bag-slot-${slot.id}`}
                          disabled={isReadOnlyOther}
                          value={selectedItem.id}
                          onChange={(e) => handleSlotChange(slot.id, e.target.value)}
                          className="w-full cursor-pointer rounded-xl border border-[#14533C]/25 bg-[#FCFBF8] px-3 py-2 text-xs font-bold text-[#0E3B2B] focus:border-[#C59B42] focus:outline-none focus:ring-2 focus:ring-[#C59B42]/30 disabled:cursor-not-allowed disabled:opacity-75"
                        >
                          <option value={NONE_EQUIPMENT_ID}>无（未装备此球杆）</option>
                          {brandGroups.map((group) => (
                            <optgroup key={group.brandLabel} label={group.brandLabel}>
                              {group.items.map((item) => (
                                <option key={item.id} value={item.id}>
                                  {item.brand} {item.model}
                                </option>
                              ))}
                            </optgroup>
                          ))}
                        </select>
                      </div>

                      {/* Shaft Dropdown for Driver, Fairway Wood, Hybrid, and Irons (Stock at very bottom!) */}
                      {shaftSlotId && selectedShaft && (
                        <div className="mt-2.5">
                          <label
                            htmlFor={`bag-shaft-${slot.id}`}
                            className="mb-1 block text-[10px] font-bold text-[#7A5913]"
                          >
                            杆身选择 Shaft（{shaftSlotId === 'irons' ? '钢身 / 碳素铁杆身 · 底部含 Stock' : 'Ventus / Tour AD / Diamana / TENSEI 等 · 底部含 Stock'}）
                          </label>
                          <select
                            id={`bag-shaft-${slot.id}`}
                            disabled={isReadOnlyOther || isNone}
                            value={selectedShaft.id}
                            onChange={(e) => handleShaftChange(shaftSlotId, e.target.value)}
                            className="w-full cursor-pointer rounded-xl border border-[#C59B42]/45 bg-[#FAF8F2] px-3 py-1.5 text-xs font-semibold text-[#0E3B2B] focus:border-[#C59B42] focus:outline-none focus:ring-2 focus:ring-[#C59B42]/30 disabled:cursor-not-allowed disabled:opacity-55"
                          >
                            {shaftGroups.map((group) => (
                              <optgroup key={group.brandLabel} label={group.brandLabel}>
                                {group.items.map((s) => (
                                  <option key={s.id} value={s.id}>
                                    {s.model}
                                  </option>
                                ))}
                              </optgroup>
                            ))}
                            <option value="stock">Stock（原厂标配杆身）</option>
                          </select>
                        </div>
                      )}

                      {/* Active Equipment Highlight & Stat Pills */}
                      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-1.5 rounded-xl bg-[#F6F4EC] px-3 py-2 text-[11px]">
                        <span className="font-medium text-[#3C5045]">{selectedItem.tagline}</span>
                        <div className="flex items-center gap-1.5 font-mono-num text-[10px] font-bold">
                          {selectedItem.distanceMod ? (
                            <span className="rounded bg-[#0E3B2B] px-1.5 py-0.5 text-[#E5C16C]">
                              距离 +{Math.round(selectedItem.distanceMod * 100)}%
                            </span>
                          ) : null}
                          {selectedItem.forgivenessMod ? (
                            <span className="rounded bg-emerald-700 px-1.5 py-0.5 text-white">
                              容错 +{Math.round(selectedItem.forgivenessMod * 100)}%
                            </span>
                          ) : null}
                        </div>
                      </div>
                    </div>

                    {/* Optional Flex / Weight / Loft Spec Note */}
                    <div className="mt-2.5">
                      <input
                        type="text"
                        disabled={isReadOnlyOther || isNone}
                        value={noteVal}
                        onChange={(e) => handleNoteChange(slot.id, e.target.value)}
                        placeholder="备注硬度/克重/倾角（选填，例如：10.5° · 6S / 52° 56° 60°）"
                        className="w-full rounded-lg border border-[#14533C]/12 bg-white px-2.5 py-1.5 text-[11px] text-[#18241E] placeholder:text-[#96A69D] focus:border-[#C59B42] focus:outline-none disabled:bg-[#F6F4EC]"
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-[#14533C]/12 bg-white px-3 py-2 sm:px-5 sm:py-3.5">
          <div>
            {!isReadOnlyOther && (
              <button
                type="button"
                onClick={handleReset}
                className="cursor-pointer inline-flex items-center gap-1.5 rounded-xl border border-[#14533C]/20 bg-[#FAF9F4] px-3.5 py-2 text-xs font-bold text-[#3C5045] transition hover:bg-[#E8F0EC]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                恢复默认球包
              </button>
            )}
          </div>

          <div className="flex min-w-0 items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="shrink-0 cursor-pointer rounded-xl border border-[#14533C]/20 px-4 py-2 text-xs font-bold text-[#4A5E53] hover:bg-[#F3F1E8]"
            >
              关闭
            </button>
            {(!isReadOnlyOther || dirtyIds.length > 0) && (
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSave()}
                className="cursor-pointer inline-flex items-center gap-1.5 rounded-xl bg-[#0E3B2B] px-5 py-2 text-xs font-extrabold text-[#E5C16C] shadow-md transition hover:bg-[#14533C] disabled:opacity-60"
              >
                <Save className="h-3.5 w-3.5" />
                {saving
                  ? `保存中 (${dirtyIds.length || 1} 人)...`
                  : dirtyIds.length > 1
                    ? canCloudSave || isAdmin
                      ? `一次保存全部 ${dirtyIds.length} 位球友到云端`
                      : `一次保存全部 ${dirtyIds.length} 位球友（本机）`
                    : canCloudSave
                      ? `保存 ${targetPlayer.code} 装备到云端`
                      : `保存 ${targetPlayer.code} 装备（本机）`}
              </button>
            )}
          </div>
        </div>
      </div>
    </dialog>
  );
}
