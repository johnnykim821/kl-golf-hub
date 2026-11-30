import { useEffect, useState } from 'react';
import { Flag, Target, Flame, Edit3, Check, Compass } from 'lucide-react';
import type { BukitJalilData } from '../types';

interface BukitJalilSectionProps {
  data: BukitJalilData;
}

type NineFilter = 'ALL' | 'OUT' | 'IN';
type TeeType = 'blueYards' | 'whiteYards' | 'redYards';

const NOTES_STORAGE_KEY = 'kl_golf_bukit_jalil_notes_v1';

export function BukitJalilSection({ data }: BukitJalilSectionProps) {
  const [nineFilter, setNineFilter] = useState<NineFilter>('ALL');
  const [tee, setTee] = useState<TeeType>('whiteYards');
  const [customNotes, setCustomNotes] = useState<Record<number, string>>({});
  const [editingHole, setEditingHole] = useState<number | null>(null);
  const [draftNote, setDraftNote] = useState('');

  useEffect(() => {
    try {
      const saved = localStorage.getItem(NOTES_STORAGE_KEY);
      if (saved) setCustomNotes(JSON.parse(saved));
    } catch {
      // ignore localStorage errors
    }
  }, []);

  const saveHoleNote = (holeNumber: number) => {
    const next = { ...customNotes, [holeNumber]: draftNote.trim() };
    setCustomNotes(next);
    setEditingHole(null);
    try {
      localStorage.setItem(NOTES_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const holes = data.holes.filter((h) => {
    if (nineFilter === 'OUT') return h.hole <= 9;
    if (nineFilter === 'IN') return h.hole >= 10;
    return true;
  });

  const totalYards = holes.reduce((acc, h) => acc + h[tee], 0);
  const totalPar = holes.reduce((acc, h) => acc + h.par, 0);

  return (
    <section className="space-y-6">
      {/* Hero Banner */}
      <div className="rounded-2xl bg-gradient-to-r from-[#0E3B2B] via-[#14533C] to-[#1A6247] p-6 text-white shadow-md md:p-8">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-[#C59B42] px-3 py-1 text-xs font-bold text-[#0E3B2B]">
              <Flag className="h-3.5 w-3.5" />
              <span>主场档案 · HOME COURSE</span>
            </div>
            <h2 className="mt-3 text-2xl font-bold md:text-3xl">{data.clubNameZh}</h2>
            <p className="text-sm text-[#C7DDD1]">
              {data.clubName} · 设计师 {data.designer} · Par {data.par}
            </p>
            <p className="mt-2 text-xs text-[#E5C16C]">📍 {data.distanceFromHome}</p>
          </div>

          <div className="grid grid-cols-3 gap-3 rounded-xl bg-black/20 p-4 text-center backdrop-blur-xs">
            <div>
              <div className="text-[11px] text-[#BBD5C6]">当前 PB</div>
              <div className="font-mono-num mt-0.5 text-2xl font-bold text-[#E5C16C]">
                {data.sub90Blueprint.currentPB}
              </div>
            </div>
            <div className="border-x border-white/15 px-3">
              <div className="text-[11px] text-[#BBD5C6]">破九目标</div>
              <div className="font-mono-num mt-0.5 text-2xl font-bold text-white">
                {data.sub90Blueprint.targetScore}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-[#BBD5C6]">平日练习</div>
              <div className="font-mono-num mt-0.5 text-2xl font-bold text-emerald-300">
                150球
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Strategy + Driving Range 2-Column */}
      <div className="grid gap-5 md:grid-cols-2">
        <div className="rounded-2xl border border-[#C59B42]/35 bg-[#FAF7EE] p-5">
          <h3 className="flex items-center gap-2 text-base font-bold text-[#0E3B2B]">
            <Target className="h-4 w-4 text-[#C59B42]" />
            Bukit Jalil 破 90 策略蓝图
          </h3>
          <p className="mt-2.5 text-sm leading-relaxed text-[#3A4B42]">
            {data.sub90Blueprint.strategySummary}
          </p>
          <div className="mt-4 grid grid-cols-3 gap-2 text-center text-xs">
            <div className="rounded-lg bg-white p-2.5 border border-[#C59B42]/20">
              <div className="font-bold text-rose-700">SI 1-4 魔鬼洞</div>
              <div className="mt-1 text-[#55695E]">#5, #12, #1, #17</div>
              <div className="mt-0.5 font-semibold text-[#0E3B2B]">守住 +1 即胜利</div>
            </div>
            <div className="rounded-lg bg-white p-2.5 border border-[#C59B42]/20">
              <div className="font-bold text-emerald-800">黄金抢分洞</div>
              <div className="mt-1 text-[#55695E]">#3, #8, #13, #14</div>
              <div className="mt-0.5 font-semibold text-[#0E3B2B]">积极争取保 Par</div>
            </div>
            <div className="rounded-lg bg-white p-2.5 border border-[#C59B42]/20">
              <div className="font-bold text-[#9B7218]">核心铁律</div>
              <div className="mt-1 text-[#55695E]">杜绝 +3 爆洞</div>
              <div className="mt-0.5 font-semibold text-[#0E3B2B]">不盲目强攻水障</div>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-[#14533C]/15 bg-white p-5">
          <h3 className="flex items-center gap-2 text-base font-bold text-[#0E3B2B]">
            <Flame className="h-4 w-4 text-orange-600" />
            下班 150 颗球 · 练习场黄金配比
          </h3>
          <p className="mt-1 text-xs text-[#64786D]">
            {data.drivingRange.bays} · {data.drivingRange.routine}
          </p>
          <ul className="mt-3 space-y-2 text-xs leading-relaxed text-[#32463C]">
            {data.drivingRange.focusTips.map((tip, i) => (
              <li key={i} className="flex items-start gap-2 rounded-lg bg-[#F6F4EC] px-3 py-2">
                <span className="font-mono-num font-bold text-[#14533C]">0{i + 1}</span>
                <span>{tip}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* 18-Hole Interactive Scorecard & Notes */}
      <div className="rounded-2xl border border-[#14533C]/15 bg-white p-5 shadow-sm">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div>
            <h3 className="flex items-center gap-2 text-lg font-bold text-[#0E3B2B]">
              <Compass className="h-5 w-5 text-[#C59B42]" />
              Bukit Jalil 18 洞逐洞标准卡与攻略笔记
            </h3>
            <p className="text-xs text-[#64786D]">
              当前视图：{totalPar} 杆 · 总码数{' '}
              <span className="font-mono-num font-bold text-[#0E3B2B]">{totalYards} Yards</span>
              （支持点击每洞“改写球友笔记”记录你们周六的真实踩坑点）
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Nine Filter */}
            <div className="inline-flex rounded-lg bg-[#F3F1E8] p-1 text-xs">
              {(
                [
                  ['ALL', '全场 18 洞'],
                  ['OUT', '前九 OUT'],
                  ['IN', '后九 IN'],
                ] as [NineFilter, string][]
              ).map(([id, label]) => (
                <button
                  key={id}
                  onClick={() => setNineFilter(id)}
                  className={`cursor-pointer rounded-md px-2.5 py-1 font-semibold transition ${
                    nineFilter === id ? 'bg-[#0E3B2B] text-white' : 'text-[#44594E]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {/* Tee Selector */}
            <div className="inline-flex rounded-lg bg-[#F3F1E8] p-1 text-xs">
              {(
                [
                  ['blueYards', '蓝梯'],
                  ['whiteYards', '白梯'],
                  ['redYards', '红梯'],
                ] as [TeeType, string][]
              ).map(([id, label]) => (
                <button
                  key={id}
                  onClick={() => setTee(id)}
                  className={`cursor-pointer rounded-md px-2.5 py-1 font-semibold transition ${
                    tee === id ? 'bg-[#C59B42] text-[#0E3B2B]' : 'text-[#44594E]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="mt-5 grid gap-3.5 md:grid-cols-2 xl:grid-cols-3">
          {holes.map((h) => {
            const isHard = h.si <= 4;
            const isScoring = h.si >= 14;
            const noteText = customNotes[h.hole] ?? h.squadNote;
            const isEditing = editingHole === h.hole;

            return (
              <div
                key={h.hole}
                className="flex flex-col justify-between rounded-xl border border-[#14533C]/12 bg-[#FCFBF8] p-4 transition hover:border-[#14533C]/30"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="font-mono-num flex h-7 w-7 items-center justify-center rounded-lg bg-[#0E3B2B] text-sm font-bold text-[#E5C16C]">
                        {h.hole}
                      </span>
                      <div>
                        <div className="text-xs font-bold text-[#14251D]">
                          Par {h.par} ·{' '}
                          <span className="font-mono-num text-[#14533C]">{h[tee]} yd</span>
                        </div>
                        <div className="text-[11px] text-[#6A7D72]">
                          难度指数 SI {h.si}
                        </div>
                      </div>
                    </div>

                    {isHard && (
                      <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-800">
                        高难防爆
                      </span>
                    )}
                    {isScoring && (
                      <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                        抢分良机
                      </span>
                    )}
                  </div>

                  <p className="mt-2.5 text-xs text-[#695220]">
                    <span className="font-bold">障碍：</span>
                    {h.hazard}
                  </p>
                  <p className="mt-1.5 text-xs leading-relaxed text-[#2F4338]">
                    <span className="font-bold text-[#0E3B2B]">破 90 攻略：</span>
                    {h.strategy}
                  </p>
                </div>

                {/* Editable Squad Note */}
                <div className="mt-3 border-t border-[#14533C]/10 pt-2.5">
                  {isEditing ? (
                    <div className="space-y-2">
                      <textarea
                        value={draftNote}
                        onChange={(e) => setDraftNote(e.target.value)}
                        rows={2}
                        className="w-full rounded-lg border border-[#14533C]/30 bg-white p-2 text-xs text-[#18241E] focus:outline-none"
                      />
                      <div className="flex justify-end gap-1.5">
                        <button
                          onClick={() => setEditingHole(null)}
                          className="cursor-pointer rounded px-2 py-1 text-[11px] text-[#55685D] hover:bg-[#EEE]"
                        >
                          取消
                        </button>
                        <button
                          onClick={() => saveHoleNote(h.hole)}
                          className="cursor-pointer inline-flex items-center gap-1 rounded bg-[#0E3B2B] px-2.5 py-1 text-[11px] font-semibold text-white"
                        >
                          <Check className="h-3 w-3" />
                          保存本机笔记
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-[11px] italic text-[#5B6E64]">
                        💬 球友笔记：{noteText}
                      </p>
                      <button
                        onClick={() => {
                          setEditingHole(h.hole);
                          setDraftNote(noteText);
                        }}
                        title="编辑球友笔记"
                        className="cursor-pointer shrink-0 rounded p-1 text-[#6C8075] hover:bg-[#E8F0EC] hover:text-[#0E3B2B]"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
