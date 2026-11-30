import { useEffect, useMemo, useState } from 'react';
import {
  Trophy,
  TrendingDown,
  PlusCircle,
  Copy,
  Check,
  Flame,
  Calendar,
  Users,
} from 'lucide-react';
import type { RangeLog, RoundRecord, SquadData } from '../types';

interface SquadSectionProps {
  data: SquadData;
}

const ROUNDS_STORAGE_KEY = 'kl_golf_custom_rounds_v1';
const RANGE_STORAGE_KEY = 'kl_golf_custom_range_v1';

export function SquadSection({ data }: SquadSectionProps) {
  const [extraRounds, setExtraRounds] = useState<RoundRecord[]>([]);
  const [extraRange, setExtraRange] = useState<RangeLog[]>([]);
  const [showAddForm, setShowAddForm] = useState(false);

  // Form states for logging a new Saturday round
  const [course, setCourse] = useState('Bukit Jalil');
  const [front9, setFront9] = useState('46');
  const [back9, setBack9] = useState('46');
  const [pars, setPars] = useState('5');
  const [birdies, setBirdies] = useState('0');
  const [putts, setPutts] = useState('33');
  const [note, setNote] = useState('');
  const [copiedCmd, setCopiedCmd] = useState(false);

  useEffect(() => {
    try {
      const r = localStorage.getItem(ROUNDS_STORAGE_KEY);
      if (r) setExtraRounds(JSON.parse(r));
      const l = localStorage.getItem(RANGE_STORAGE_KEY);
      if (l) setExtraRange(JSON.parse(l));
    } catch {
      // ignore
    }
  }, []);

  const allRounds = useMemo(
    () => [...data.rounds, ...extraRounds].sort((a, b) => a.date.localeCompare(b.date)),
    [data.rounds, extraRounds],
  );

  const myRounds = useMemo(
    () => allRounds.filter((r) => r.playerId === data.meId),
    [allRounds, data.meId],
  );

  const myPB = useMemo(
    () => Math.min(...myRounds.map((r) => r.score), 94),
    [myRounds],
  );

  const myAvg = useMemo(() => {
    if (!myRounds.length) return 0;
    const sum = myRounds.reduce((a, b) => a + b.score, 0);
    return Math.round((sum / myRounds.length) * 10) / 10;
  }, [myRounds]);

  const allRangeLogs = useMemo(
    () => [...extraRange, ...data.rangeLogs],
    [extraRange, data.rangeLogs],
  );

  const totalRangeBalls = useMemo(
    () => allRangeLogs.reduce((acc, log) => acc + log.balls, 0),
    [allRangeLogs],
  );

  const handleAddRound = (e: React.FormEvent) => {
    e.preventDefault();
    const f9 = Math.max(30, Math.min(70, Number(front9) || 47));
    const b9 = Math.max(30, Math.min(70, Number(back9) || 47));
    const newRound: RoundRecord = {
      id: `custom-${Date.now()}`,
      date: new Date().toISOString().slice(0, 10),
      course: course.trim() || 'Bukit Jalil',
      playerId: data.meId,
      score: f9 + b9,
      front9: f9,
      back9: b9,
      pars: Number(pars) || 0,
      birdies: Number(birdies) || 0,
      putts: Number(putts) || 34,
      note: note.trim() || '周六早场 18 洞实战记录',
    };
    const next = [...extraRounds, newRound];
    setExtraRounds(next);
    setNote('');
    setShowAddForm(false);
    try {
      localStorage.setItem(ROUNDS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const handleQuickRangeCheckin = () => {
    const today = new Date().toISOString().slice(0, 10);
    const entry: RangeLog = {
      date: today,
      balls: 150,
      focus: '晚饭后固定 150 颗球：挖起杆 + 7号铁 + 一号木',
      feeling: '保持每日手感',
    };
    const next = [entry, ...extraRange];
    setExtraRange(next);
    try {
      localStorage.setItem(RANGE_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const latestScore = myRounds[myRounds.length - 1]?.score ?? 94;
  const openclawCmd = `python3 scripts/log_round.py --course "${course}" --front9 ${front9} --back9 ${back9} --pars ${pars} --birdies ${birdies} --putts ${putts} --note "${note || '周六18洞战绩'}" --push`;

  const handleCopyCmd = async () => {
    try {
      await navigator.clipboard.writeText(openclawCmd);
      setCopiedCmd(true);
      setTimeout(() => setCopiedCmd(false), 2000);
    } catch {
      // ignore
    }
  };

  // Pure SVG Trend Chart dimensions
  const chartW = 640;
  const chartH = 220;
  const padX = 44;
  const padY = 26;
  const minY = 85;
  const maxY = 108;

  const yPos = (score: number) => {
    const clamped = Math.max(minY, Math.min(maxY, score));
    return padY + ((maxY - clamped) / (maxY - minY)) * (chartH - padY * 2);
  };

  const xPos = (index: number, total: number) => {
    if (total <= 1) return chartW / 2;
    return padX + (index / (total - 1)) * (chartW - padX * 2);
  };

  const polylinePoints = myRounds
    .map((r, idx) => `${xPos(idx, myRounds.length)},${yPos(r.score)}`)
    .join(' ');

  return (
    <section className="space-y-6">
      {/* Header Summary */}
      <div className="rounded-2xl border border-[#14533C]/15 bg-white p-5 shadow-sm">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-[#E8F0EC] px-3 py-1 text-xs font-bold text-[#0E3B2B]">
              <Users className="h-3.5 w-3.5" />
              <span>{data.groupName}</span>
            </div>
            <h2 className="mt-2 text-2xl font-bold text-[#0E3B2B]">
              周六球友战绩榜 & 破 90 进化曲线
            </h2>
            <p className="mt-1 text-xs text-[#54685D]">{data.weeklySchedule}</p>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => setShowAddForm((v) => !v)}
              className="cursor-pointer inline-flex items-center gap-1.5 rounded-xl bg-[#0E3B2B] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#14533C]"
            >
              <PlusCircle className="h-4 w-4 text-[#E5C16C]" />
              {showAddForm ? '收起记分卡' : '记录一场 18 洞战绩'}
            </button>
            <button
              onClick={handleQuickRangeCheckin}
              className="cursor-pointer inline-flex items-center gap-1.5 rounded-xl border border-[#C59B42] bg-[#FAF7EE] px-4 py-2 text-xs font-bold text-[#6E4F0E] transition hover:bg-[#F3E9CE]"
            >
              <Flame className="h-4 w-4 text-orange-600" />
              今日 +150 颗球打卡
            </button>
          </div>
        </div>

        {/* Collapsible Add Round Form + OpenClaw Sync Command */}
        {showAddForm && (
          <form
            onSubmit={handleAddRound}
            className="mt-5 rounded-xl border border-[#C59B42]/40 bg-[#FAF8F0] p-4"
          >
            <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-6">
              <div className="md:col-span-2">
                <label className="block text-[11px] font-bold text-[#3C5045]">球场</label>
                <input
                  value={course}
                  onChange={(e) => setCourse(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#14533C]/20 bg-white px-3 py-1.5 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[#3C5045]">前九 OUT</label>
                <input
                  type="number"
                  value={front9}
                  onChange={(e) => setFront9(e.target.value)}
                  className="font-mono-num mt-1 w-full rounded-lg border border-[#14533C]/20 bg-white px-3 py-1.5 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[#3C5045]">后九 IN</label>
                <input
                  type="number"
                  value={back9}
                  onChange={(e) => setBack9(e.target.value)}
                  className="font-mono-num mt-1 w-full rounded-lg border border-[#14533C]/20 bg-white px-3 py-1.5 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[#3C5045]">帕 / 鸟</label>
                <div className="mt-1 flex gap-1">
                  <input
                    type="number"
                    value={pars}
                    onChange={(e) => setPars(e.target.value)}
                    placeholder="Par"
                    className="font-mono-num w-1/2 rounded-lg border border-[#14533C]/20 bg-white px-2 py-1.5 text-xs"
                  />
                  <input
                    type="number"
                    value={birdies}
                    onChange={(e) => setBirdies(e.target.value)}
                    placeholder="鸟"
                    className="font-mono-num w-1/2 rounded-lg border border-[#14533C]/20 bg-white px-2 py-1.5 text-xs"
                  />
                </div>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[#3C5045]">总推杆</label>
                <input
                  type="number"
                  value={putts}
                  onChange={(e) => setPutts(e.target.value)}
                  className="font-mono-num mt-1 w-full rounded-lg border border-[#14533C]/20 bg-white px-3 py-1.5 text-xs"
                />
              </div>
            </div>

            <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-end">
              <div className="flex-1">
                <label className="block text-[11px] font-bold text-[#3C5045]">复盘简记</label>
                <input
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="例如：第 8 洞短三杆抓鸟，零 OB！"
                  className="mt-1 w-full rounded-lg border border-[#14533C]/20 bg-white px-3 py-1.5 text-xs"
                />
              </div>
              <button
                type="submit"
                className="cursor-pointer rounded-lg bg-[#0E3B2B] px-4 py-2 text-xs font-bold text-white hover:bg-[#14533C]"
              >
                写入本地预览（总杆 {(Number(front9) || 0) + (Number(back9) || 0)}）
              </button>
            </div>

            <div className="mt-3 flex flex-col gap-2 rounded-lg bg-[#0E3B2B]/5 p-2.5 sm:flex-row sm:items-center sm:justify-between">
              <code className="overflow-x-auto text-[11px] text-[#0E3B2B]">{openclawCmd}</code>
              <button
                type="button"
                onClick={handleCopyCmd}
                className="cursor-pointer inline-flex shrink-0 items-center gap-1 rounded bg-white px-2.5 py-1 text-[11px] font-semibold text-[#0E3B2B] border border-[#14533C]/20 hover:bg-[#E8F0EC]"
              >
                {copiedCmd ? <Check className="h-3 w-3 text-emerald-700" /> : <Copy className="h-3 w-3" />}
                {copiedCmd ? '已复制同步命令' : '复制 OpenClaw 同步命令'}
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Main Analytics + Leaderboard */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left: Personal Sub-90 Trend Chart */}
        <div className="rounded-2xl border border-[#14533C]/15 bg-white p-5 shadow-sm lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="flex items-center gap-2 text-base font-bold text-[#0E3B2B]">
                <TrendingDown className="h-4 w-4 text-[#14533C]" />
                个人 18 洞杆数趋势（目标：突破 90 杆）
              </h3>
              <p className="text-xs text-[#64786D]">
                历史最佳 PB：<span className="font-mono-num font-bold text-[#0E3B2B]">{myPB} 杆</span> ·
                近期均杆：<span className="font-mono-num font-bold text-[#0E3B2B]">{myAvg} 杆</span> ·
                最近一场：<span className="font-mono-num font-bold text-[#0E3B2B]">{latestScore} 杆</span>
              </p>
            </div>
            <span className="rounded-full bg-[#FAF2DC] px-2.5 py-1 text-[11px] font-bold text-[#7A5913]">
              距破 90 仅差 {Math.max(0, myPB - 89)} 杆
            </span>
          </div>

          <div className="mt-4 overflow-x-auto">
            <svg viewBox={`0 0 ${chartW} ${chartH}`} className="w-full min-w-[420px]">
              {/* Horizontal grid lines */}
              {[105, 100, 95, 90].map((val) => {
                const y = yPos(val);
                const isTarget = val === 90;
                return (
                  <g key={val}>
                    <line
                      x1={padX}
                      x2={chartW - padX}
                      y1={y}
                      y2={y}
                      stroke={isTarget ? '#C59B42' : '#E5ECE7'}
                      strokeWidth={isTarget ? 1.8 : 1}
                      strokeDasharray={isTarget ? '6 5' : undefined}
                    />
                    <text
                      x={padX - 8}
                      y={y + 4}
                      textAnchor="end"
                      fontSize="11"
                      fill={isTarget ? '#9B7218' : '#6A7D72'}
                      fontWeight={isTarget ? 700 : 500}
                    >
                      {val}
                    </text>
                    {isTarget && (
                      <text
                        x={chartW - padX}
                        y={y - 6}
                        textAnchor="end"
                        fontSize="10"
                        fill="#9B7218"
                        fontWeight={700}
                      >
                        ★ 破 90 目标线
                      </text>
                    )}
                  </g>
                );
              })}

              {/* Line path */}
              {myRounds.length > 1 && (
                <polyline
                  fill="none"
                  stroke="#14533C"
                  strokeWidth="2.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  points={polylinePoints}
                />
              )}

              {/* Data nodes */}
              {myRounds.map((r, idx) => {
                const cx = xPos(idx, myRounds.length);
                const cy = yPos(r.score);
                const isPB = r.score === myPB;
                return (
                  <g key={r.id}>
                    <circle
                      cx={cx}
                      cy={cy}
                      r={isPB ? 6.5 : 4.5}
                      fill={isPB ? '#C59B42' : '#0E3B2B'}
                      stroke="#FFFFFF"
                      strokeWidth="2"
                    />
                    <text
                      x={cx}
                      y={cy - 11}
                      textAnchor="middle"
                      fontSize="11"
                      fontWeight={700}
                      fill={isPB ? '#8E640C' : '#0E3B2B'}
                    >
                      {r.score}
                      {isPB ? ' PB' : ''}
                    </text>
                    <text
                      x={cx}
                      y={chartH - 5}
                      textAnchor="middle"
                      fontSize="10"
                      fill="#6A7D72"
                    >
                      {r.date.slice(5)}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          {/* Recent Round Table */}
          <div className="mt-4 space-y-2 border-t border-[#14533C]/10 pt-4">
            <h4 className="text-xs font-bold text-[#0E3B2B]">近期 18 洞实战流水</h4>
            <div className="space-y-2">
              {[...myRounds].reverse().map((r) => (
                <div
                  key={r.id}
                  className="flex flex-col gap-1 rounded-xl bg-[#F9F8F3] px-3.5 py-2.5 text-xs sm:flex-row sm:items-center sm:justify-between"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono-num font-bold text-[#0E3B2B]">{r.date}</span>
                      <span className="font-semibold text-[#1E3328]">{r.course}</span>
                      {r.score === myPB && (
                        <span className="rounded bg-[#C59B42] px-1.5 py-0.5 text-[10px] font-bold text-[#0E3B2B]">
                          PB 最佳
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-[11px] text-[#5B6E64]">{r.note}</p>
                  </div>
                  <div className="flex items-center gap-3 sm:text-right">
                    <span className="font-mono-num text-[11px] text-[#5C7065]">
                      {r.front9}/{r.back9} · {r.pars}帕 {r.birdies}鸟 · {r.putts}推
                    </span>
                    <span className="font-mono-num rounded-lg bg-[#0E3B2B] px-2.5 py-1 text-sm font-bold text-[#E5C16C]">
                      {r.score}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Right: Squad Leaderboard + 150-Ball Driving Range Log */}
        <div className="space-y-6 lg:col-span-5">
          {/* Squad Members */}
          <div className="rounded-2xl border border-[#14533C]/15 bg-white p-5 shadow-sm">
            <h3 className="flex items-center gap-2 text-base font-bold text-[#0E3B2B]">
              <Trophy className="h-4 w-4 text-[#C59B42]" />
              周六球友排行榜（可在 squad.json 随时改名字）
            </h3>
            <div className="mt-3 space-y-2.5">
              {[...data.members]
                .sort((a, b) => a.pb - b.pb)
                .map((m, i) => {
                  const isMe = m.id === data.meId;
                  const displayPB = isMe ? myPB : m.pb;
                  return (
                    <div
                      key={m.id}
                      className={`rounded-xl border p-3.5 ${
                        isMe
                          ? 'border-[#C59B42] bg-[#FAF7EE]'
                          : 'border-[#14533C]/12 bg-[#FCFBF8]'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2.5">
                          <span className="font-mono-num flex h-6 w-6 items-center justify-center rounded-full bg-[#0E3B2B] text-xs font-bold text-[#E5C16C]">
                            {i + 1}
                          </span>
                          <div>
                            <div className="text-sm font-bold text-[#14251D]">
                              {m.name}
                              <span className="ml-2 text-[11px] font-medium text-[#64786D]">
                                {m.role}
                              </span>
                            </div>
                            <div className="text-[11px] text-[#5B6E64]">{m.motto}</div>
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="font-mono-num text-base font-bold text-[#0E3B2B]">
                            PB {displayPB}
                          </div>
                          <div className="font-mono-num text-[10px] text-[#7A5913]">
                            目标 {m.target}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
            </div>
          </div>

          {/* 150-Ball Driving Range Log */}
          <div className="rounded-2xl border border-[#14533C]/15 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-2 text-base font-bold text-[#0E3B2B]">
                <Calendar className="h-4 w-4 text-[#14533C]" />
                下班 150 颗球练习场打卡
              </h3>
              <span className="font-mono-num rounded-full bg-[#E8F0EC] px-2.5 py-0.5 text-xs font-bold text-[#0E3B2B]">
                近期累计 {totalRangeBalls} 颗
              </span>
            </div>
            <div className="mt-3 space-y-2">
              {allRangeLogs.slice(0, 6).map((log, i) => (
                <div
                  key={`${log.date}-${i}`}
                  className="flex items-start justify-between gap-2 rounded-xl bg-[#F6F4EC] px-3 py-2.5 text-xs"
                >
                  <div>
                    <div className="font-mono-num font-bold text-[#0E3B2B]">{log.date}</div>
                    <div className="mt-0.5 text-[#36493F]">{log.focus}</div>
                  </div>
                  <div className="shrink-0 text-right">
                    <span className="font-mono-num rounded bg-[#0E3B2B] px-2 py-0.5 text-[11px] font-bold text-[#E5C16C]">
                      {log.balls} 球
                    </span>
                    <div className="mt-1 text-[10px] text-[#5C7065]">{log.feeling}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
