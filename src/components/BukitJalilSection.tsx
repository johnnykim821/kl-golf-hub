import { ChannelTabs } from './ChannelControls';
import { useEffect, useState } from 'react';
import { Flag, Target, Flame, Edit3, Check, BookOpen, Satellite } from 'lucide-react';
import type { BukitJalilData } from '../types';
import { BUKIT_JALIL_PLANS } from '../data/allCourseHoles';
import { HoleBlueprintSvg, HoleSatelliteAerialMap } from './HoleBlueprintSvg';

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
  const [spotlightHoleNum, setSpotlightHoleNum] = useState(1);
  const [spotVisualMode, setSpotVisualMode] = useState<'SCORECARD' | 'SATELLITE'>('SCORECARD');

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

  const [view, setView] = useState<'holes' | 'card' | 'guide' | 'range'>('holes');
  return (
    <section className="space-y-3 text-[#0E3B2B]">
      <h2 className="text-lg font-extrabold">主场 18 洞 · Bukit Jalil</h2>
      <ChannelTabs
        label="主场栏目"
        items={
          [
            ['holes', '逐洞攻略'],
            ['card', '标准卡'],
            ['guide', '球场介绍'],
            ['range', '练习场'],
          ] as const
        }
        value={view}
        onChange={setView}
      />
      {view === 'guide' && (
        <>
          {' '}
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

              <div className="grid grid-cols-3 gap-3 rounded-xl bg-black/25 p-4 text-center">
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
                  <div className="font-mono-num mt-0.5 text-2xl font-bold text-emerald-300">150球</div>
                </div>
              </div>
            </div>
          </div>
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
        </>
      )}
      {view === 'range' && (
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
      )}
      {view === 'holes' && (
        <div className="grid grid-cols-6 gap-1.5 md:grid-cols-9">
          {data.holes.map((h) => (
            <button
              key={h.hole}
              type="button"
              aria-label={'第 ' + h.hole + ' 洞'}
              aria-pressed={spotlightHoleNum === h.hole}
              onClick={() => setSpotlightHoleNum(h.hole)}
              className="min-h-11 cursor-pointer rounded-xl border border-emerald-900/15 bg-white font-bold tabular-nums aria-pressed:bg-[#0E3B2B] aria-pressed:text-[#E5C16C]"
            >
              {h.hole}
            </button>
          ))}
        </div>
      )}
      {(view === 'card' || view === 'holes') && (
        <ChannelTabs
          label="发球台"
          items={
            [
              ['blueYards', '蓝梯'],
              ['whiteYards', '白梯'],
              ['redYards', '红梯'],
            ] as const
          }
          value={tee}
          onChange={setTee}
        />
      )}
      {view === 'card' && (
        <>
          <ChannelTabs
            label="洞数"
            items={
              [
                ['ALL', '全部 18 洞'],
                ['OUT', '前 9 洞'],
                ['IN', '后 9 洞'],
              ] as const
            }
            value={nineFilter}
            onChange={setNineFilter}
          />
          <div className="overflow-hidden rounded-xl bg-white text-center text-sm tabular-nums">
            <div className="grid grid-cols-4 bg-[#0E3B2B] py-3 text-white">
              <span>洞号</span>
              <span>Par</span>
              <span>码数</span>
              <span>SI</span>
            </div>
            {holes.map((h) => (
              <button
                type="button"
                key={h.hole}
                onClick={() => {
                  setSpotlightHoleNum(h.hole);
                  setView('holes');
                  window.scrollTo(0, 0);
                }}
                className="grid min-h-11 w-full cursor-pointer grid-cols-4 items-center border-b border-emerald-900/10"
              >
                <b className="underline">{h.hole}</b>
                <span>{h.par}</span>
                <span>{h[tee]}</span>
                <span>{h.si}</span>
              </button>
            ))}
            <div className="grid grid-cols-4 bg-[#FAF7EE] py-3 font-bold">
              <span>合计</span>
              <span>{totalPar}</span>
              <span>{totalYards}</span>
            </div>
          </div>
        </>
      )}
      {view === 'holes' &&
        (() => {
          const spotPlan = BUKIT_JALIL_PLANS.find((p) => p.hole === spotlightHoleNum);
          const spotInfo = data.holes.find((x) => x.hole === spotlightHoleNum);
          if (!spotPlan || !spotInfo) return null;
          const h = spotInfo;
          const noteText = customNotes[h.hole] ?? h.squadNote;
          const isEditing = editingHole === h.hole;
          return (
            <div className="mt-4 rounded-2xl border-2 border-[#C59B42] bg-[#FAF8F2] p-4 shadow-md">
              <div className="mb-3 flex flex-wrap gap-y-2 items-center justify-between">
                <div className="flex flex-wrap gap-y-2 items-center gap-2">
                  <span className="font-mono-num rounded-lg bg-[#0E3B2B] px-2.5 py-1 text-xs font-extrabold text-[#E5C16C]">
                    第 {spotInfo.hole} 洞
                  </span>
                  <span className="text-sm font-bold text-[#0E3B2B]">
                    Par {spotInfo.par} · {spotInfo[tee]} yd · SI {spotInfo.si}
                  </span>
                </div>
                <div className="flex flex-wrap gap-y-2 items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setSpotlightHoleNum((n) => (!n || n <= 1 ? 18 : n - 1))}
                    className="cursor-pointer rounded-lg border border-[#14533C]/20 bg-white px-2.5 min-h-10 text-xs font-bold text-[#0E3B2B] hover:bg-[#E8F0EC]"
                  >
                    ← 上一洞
                  </button>
                  <button
                    type="button"
                    onClick={() => setSpotlightHoleNum((n) => (!n || n >= 18 ? 1 : n + 1))}
                    className="cursor-pointer rounded-lg bg-[#0E3B2B] px-2.5 min-h-10 text-xs font-bold text-[#E5C16C] hover:bg-[#14533C]"
                  >
                    下一洞 →
                  </button>
                </div>
              </div>
              <div className="grid gap-4 lg:grid-cols-12">
                <div className="flex flex-col justify-center space-y-2.5 text-sm lg:order-last lg:col-span-7">
                  <div className="grid grid-cols-3 gap-2 text-center">
                    <div className="rounded-lg border border-blue-200 bg-blue-50/70 py-1.5">
                      <div className="text-[10px] text-blue-700">蓝梯</div>
                      <div className="font-mono-num font-bold text-blue-950">{spotInfo.blueYards} yd</div>
                    </div>
                    <div className="rounded-lg border border-[#14533C]/20 bg-white py-1.5">
                      <div className="text-[10px] text-[#54685D]">白梯</div>
                      <div className="font-mono-num font-bold text-[#0E3B2B]">
                        {spotInfo.whiteYards} yd
                      </div>
                    </div>
                    <div className="rounded-lg border border-rose-200 bg-rose-50/70 py-1.5">
                      <div className="text-[10px] text-rose-700">红梯</div>
                      <div className="font-mono-num font-bold text-rose-950">{spotInfo.redYards} yd</div>
                    </div>
                  </div>
                  <p className="rounded-lg bg-white p-2.5 text-[#695220] border border-[#14533C]/10">
                    <span className="font-bold">障碍提醒：</span>
                    {spotInfo.hazard}
                  </p>
                  <p className="rounded-lg bg-white p-2.5 leading-relaxed text-[#2F4338] border border-[#14533C]/10">
                    <span className="font-bold text-[#0E3B2B]">破 90 攻略：</span>
                    {spotInfo.strategy}
                  </p>
                  {/* Editable Squad Note */}
                  <div className="mt-3 border-t border-[#14533C]/10 pt-2.5">
                    {isEditing ? (
                      <div className="space-y-2">
                        <textarea
                          data-update-draft
                          aria-label="球友笔记"
                          value={draftNote}
                          onChange={(e) => setDraftNote(e.target.value)}
                          rows={2}
                          className="w-full rounded-lg border border-[#14533C]/30 bg-white p-2 text-xs text-[#18241E] focus:outline-none"
                        />
                        <div className="flex justify-end gap-1.5">
                          <button
                            onClick={() => setEditingHole(null)}
                            className="cursor-pointer rounded px-2 py-1 text-sm text-[#55685D] hover:bg-[#EEE]"
                          >
                            取消
                          </button>
                          <button
                            onClick={() => saveHoleNote(h.hole)}
                            className="cursor-pointer inline-flex items-center gap-1 rounded bg-[#0E3B2B] px-2.5 py-1 text-sm font-semibold text-white"
                          >
                            <Check className="h-3 w-3" />
                            保存本机笔记
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-sm italic text-[#5B6E64]">💬 球友笔记：{noteText}</p>
                        <button
                          onClick={() => {
                            setEditingHole(h.hole);
                            setDraftNote(noteText);
                          }}
                          aria-label="编辑球友笔记"
                          className="cursor-pointer shrink-0 rounded p-3 text-[#6C8075] hover:bg-[#E8F0EC] hover:text-[#0E3B2B]"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
                <div className="space-y-2 lg:col-span-5">
                  <div className="inline-flex rounded-lg bg-white p-1 text-xs border border-[#14533C]/15">
                    <button
                      type="button"
                      onClick={() => setSpotVisualMode('SCORECARD')}
                      className={`cursor-pointer inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-bold ${
                        spotVisualMode === 'SCORECARD' ? 'bg-[#0E3B2B] text-[#E5C16C]' : 'text-[#44594E]'
                      }`}
                    >
                      <BookOpen className="h-3.5 w-3.5" />
                      GPS 记分卡图
                    </button>
                    <button
                      type="button"
                      onClick={() => setSpotVisualMode('SATELLITE')}
                      className={`cursor-pointer inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-bold ${
                        spotVisualMode === 'SATELLITE' ? 'bg-[#0E3B2B] text-[#E5C16C]' : 'text-[#44594E]'
                      }`}
                    >
                      <Satellite className="h-3.5 w-3.5" />
                      真实卫星航拍
                    </button>
                  </div>
                  {spotVisualMode === 'SCORECARD' ? (
                    <div className="mx-auto max-w-[270px]">
                      <HoleBlueprintSvg courseId="bukit-jalil" hole={spotPlan} yards={spotInfo[tee]} />
                    </div>
                  ) : (
                    <HoleSatelliteAerialMap courseId="bukit-jalil" holeNumber={spotInfo.hole} />
                  )}
                </div>
              </div>
            </div>
          );
        })()}
    </section>
  );
}
