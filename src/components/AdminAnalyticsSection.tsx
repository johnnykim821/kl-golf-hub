import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  BarChart3,
  Clock,
  Eye,
  Monitor,
  RefreshCw,
  Shield,
  Smartphone,
  Tablet,
  TrendingUp,
  Users,
  AlertCircle,
} from 'lucide-react';
import type { AuthUser, CoreMemberId, SiteAnalyticsSummary, StorageMode } from '../types';
import { CORE_SQUAD_OPTIONS, adminGetAnalytics } from '../services/golfBackend';

interface AdminAnalyticsSectionProps {
  currentUser: AuthUser | null;
  storageMode: StorageMode;
}

const TAB_LABELS: Record<string, string> = {
  news: '每日高球速报',
  rankings: '赛事与世界排名',
  gtour: '韩国 GTOUR',
  gear: '球具与杆身百科',
  courses: '吉隆坡球场地图',
  'bukit-jalil': 'Bukit Jalil 主场',
  squad: '周六球友 & 破90',
  game: '18洞高球小游戏',
};

const RANGE_OPTIONS = [
  { days: 7, label: '近 7 天' },
  { days: 14, label: '近 14 天' },
  { days: 30, label: '近 30 天' },
  { days: 365, label: '近 1 年' },
];

function formatDateTime(iso?: string): string {
  if (!iso) return '暂无访问';
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleString('zh-CN', {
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

function formatReferrer(ref: string): string {
  if (!ref || ref === 'direct') return '直接访问';
  if (ref === 'wechat') return '微信内打开';
  return ref;
}

export function AdminAnalyticsSection({
  currentUser,
  storageMode,
}: AdminAnalyticsSectionProps) {
  const isAdmin = currentUser?.squadMemberId === 'jmh';
  const [days, setDays] = useState<number>(14);
  const [excludeJmh, setExcludeJmh] = useState<boolean>(false);
  const [data, setData] = useState<SiteAnalyticsSummary | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const loadAnalytics = useCallback(async () => {
    if (!isAdmin) return;
    setLoading(true);
    setError(null);
    try {
      const res = await adminGetAnalytics(days, excludeJmh);
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : '加载浏览统计失败');
    } finally {
      setLoading(false);
    }
  }, [isAdmin, days, excludeJmh]);

  useEffect(() => {
    void loadAnalytics();
  }, [loadAnalytics]);

  const squadActivityMap = useMemo(() => {
    const map = new Map<CoreMemberId, { pv: number; daysActive: number; lastSeenAt: string }>();
    for (const item of data?.squadActivity ?? []) {
      map.set(item.memberId, item);
    }
    return map;
  }, [data?.squadActivity]);

  const activeSquadCount = useMemo(() => squadActivityMap.size, [squadActivityMap]);

  if (!isAdmin) {
    return (
      <section className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-center text-sm font-semibold text-rose-800">
        无权访问该页面（仅 JMH 管理员可查看网站浏览统计）。
      </section>
    );
  }

  const dailySeries = data?.daily ?? [];
  const chartPoints = dailySeries.slice(-14); // Show crisp 14 bars at most for clean readability
  const maxDailyPv = Math.max(1, ...chartPoints.map((d) => d.pv));
  const maxTabPv = Math.max(1, ...(data?.byTab ?? []).map((t) => t.pv));

  const mobilePv = data?.byDevice.mobile ?? 0;
  const tabletPv = data?.byDevice.tablet ?? 0;
  const desktopPv = data?.byDevice.desktop ?? 0;
  const deviceTotal = Math.max(1, mobilePv + tabletPv + desktopPv);

  const squadPv = data?.byViewerType.squad ?? 0;
  const regPv = data?.byViewerType.registered ?? 0;
  const guestPv = data?.byViewerType.guest ?? 0;
  const viewerTotal = Math.max(1, squadPv + regPv + guestPv);

  return (
    <section className="space-y-6">
      {/* Header Banner */}
      <div className="overflow-hidden rounded-2xl border border-[#C59B42]/45 bg-white p-4 shadow-sm sm:p-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#0E3B2B] px-3 py-1 text-xs font-bold text-[#E5C16C]">
                <Shield className="h-3.5 w-3.5" />
                仅 JMH 管理员可见
              </span>
              <span className="rounded-full border border-[#14533C]/15 bg-[#FAF8F2] px-2.5 py-0.5 text-[11px] font-semibold text-[#4B6156]">
                {storageMode === 'supabase' ? '☁️ Supabase 云端实时统计' : '💻 本机演示统计'}
              </span>
            </div>
            <h2 className="mt-2 flex items-center gap-2 text-2xl font-bold text-[#0E3B2B]">
              <BarChart3 className="h-6 w-6 text-[#C59B42]" />
              KL Fairway 网站浏览统计
            </h2>
            <p className="mt-1 text-xs text-[#54685D]">
              实时追踪全站 PV / UV、每日访问趋势、各板块热度、7 位核心球友活跃度与最近浏览明细。
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 rounded-xl border border-[#14533C]/15 bg-[#FAF8F2] p-1">
              {RANGE_OPTIONS.map((opt) => (
                <button
                  key={opt.days}
                  type="button"
                  onClick={() => setDays(opt.days)}
                  className={`cursor-pointer rounded-lg px-2.5 py-1 text-xs font-bold transition ${
                    days === opt.days
                      ? 'bg-[#0E3B2B] text-[#E5C16C]'
                      : 'text-[#4B6156] hover:bg-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <label className="cursor-pointer inline-flex items-center gap-1.5 rounded-xl border border-[#14533C]/20 bg-white px-3 py-1.5 text-xs font-bold text-[#0E3B2B]">
              <input
                type="checkbox"
                checked={excludeJmh}
                onChange={(e) => setExcludeJmh(e.target.checked)}
                className="h-3.5 w-3.5 accent-[#0E3B2B]"
              />
              排除我自己 (JMH)
            </label>

            <button
              type="button"
              disabled={loading}
              onClick={() => void loadAnalytics()}
              className="cursor-pointer inline-flex items-center gap-1 rounded-xl bg-[#0E3B2B] px-3.5 py-1.5 text-xs font-bold text-[#E5C16C] transition hover:bg-[#14533C] disabled:opacity-60"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              刷新
            </button>
          </div>
        </div>
      </div>

      {error && (
        <div className="flex items-start gap-2 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-800">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            <div>{error}</div>
            <div className="mt-1 font-normal text-rose-700">
              如果刚部署此页面，请确认已在 Supabase SQL Editor 执行过 <code>supabase/upgrade_analytics.sql</code>。
            </div>
          </div>
        </div>
      )}

      {/* 4 KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-[#14533C]/15 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold text-[#5B6E64]">
            <span>今日浏览量 (PV)</span>
            <Eye className="h-4 w-4 text-[#C59B42]" />
          </div>
          <div className="font-mono-num mt-2 text-3xl font-extrabold text-[#0E3B2B]">
            {data?.todayPv ?? '—'}
          </div>
          <div className="font-mono-num mt-1 text-[11px] text-[#64786D]">
            今日独立访客：{data?.todayUv ?? 0} 人
          </div>
        </div>

        <div className="rounded-2xl border border-[#14533C]/15 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold text-[#5B6E64]">
            <span>近 {days} 天浏览量 (PV)</span>
            <TrendingUp className="h-4 w-4 text-[#14533C]" />
          </div>
          <div className="font-mono-num mt-2 text-3xl font-extrabold text-[#0E3B2B]">
            {data?.rangePv ?? '—'}
          </div>
          <div className="font-mono-num mt-1 text-[11px] text-[#64786D]">
            历史总浏览：{data?.allTimePv ?? 0} 次
          </div>
        </div>

        <div className="rounded-2xl border border-[#14533C]/15 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold text-[#5B6E64]">
            <span>近 {days} 天独立访客 (UV)</span>
            <Users className="h-4 w-4 text-[#C59B42]" />
          </div>
          <div className="font-mono-num mt-2 text-3xl font-extrabold text-[#0E3B2B]">
            {data?.rangeUv ?? '—'}
          </div>
          <div className="font-mono-num mt-1 text-[11px] text-[#64786D]">
            历史独立访客：{data?.allTimeUv ?? 0} 人
          </div>
        </div>

        <div className="rounded-2xl border border-[#14533C]/15 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold text-[#5B6E64]">
            <span>活跃核心球友</span>
            <Activity className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="font-mono-num mt-2 text-3xl font-extrabold text-[#0E3B2B]">
            {activeSquadCount} <span className="text-base font-bold text-[#64786D]">/ 7</span>
          </div>
          <div className="font-mono-num mt-1 text-[11px] text-[#64786D]">
            核心球友浏览占比：{Math.round((squadPv / viewerTotal) * 100)}%
          </div>
        </div>
      </div>

      {/* Daily Trend Bar Chart */}
      <div className="overflow-hidden rounded-2xl border border-[#14533C]/15 bg-white p-4 shadow-sm sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="flex items-center gap-2 text-base font-bold text-[#0E3B2B]">
            <TrendingUp className="h-4 w-4 text-[#14533C]" />
            每日访问趋势（最近 {chartPoints.length} 天 · UTC+8）
          </h3>
          <div className="flex items-center gap-3 text-[11px] text-[#5B6E64]">
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-sm bg-[#0E3B2B]" />
              浏览量 PV
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-sm bg-[#C59B42]" />
              独立访客 UV
            </span>
          </div>
        </div>

        {chartPoints.length > 0 ? (
          <div className="mt-4 overflow-x-auto pb-1">
            <div className="flex min-w-[540px] items-end gap-2 pt-6">
              {chartPoints.map((pt) => {
                const pvHeight = pt.pv > 0 ? Math.max(8, Math.round((pt.pv / maxDailyPv) * 120)) : 2;
                const uvHeight = pt.uv > 0 ? Math.max(6, Math.round((pt.uv / maxDailyPv) * 120)) : 2;
                return (
                  <div key={pt.date} className="flex flex-1 flex-col items-center">
                    <div className="font-mono-num mb-1 text-[10px] font-bold text-[#0E3B2B]">
                      {pt.pv > 0 ? pt.pv : ''}
                    </div>
                    <div className="flex h-[124px] w-full items-end justify-center gap-1">
                      <div
                        title={`${pt.date} PV: ${pt.pv}`}
                        className="w-3.5 rounded-t bg-[#0E3B2B] transition-all sm:w-4"
                        style={{ height: `${pvHeight}px` }}
                      />
                      <div
                        title={`${pt.date} UV: ${pt.uv}`}
                        className="w-2.5 rounded-t bg-[#C59B42] transition-all sm:w-3"
                        style={{ height: `${uvHeight}px` }}
                      />
                    </div>
                    <div className="font-mono-num mt-1.5 text-[10px] text-[#64786D]">
                      {pt.date.slice(5)}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          <p className="mt-4 text-xs text-[#64786D]">暂无趋势数据。</p>
        )}
      </div>

      {/* Middle 2-Column Insights */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left: Tab Popularity + Device/Viewer Breakdown */}
        <div className="space-y-6 lg:col-span-6">
          <div className="rounded-2xl border border-[#14533C]/15 bg-white p-4 shadow-sm sm:p-5">
            <h3 className="text-base font-bold text-[#0E3B2B]">各板块热度排行（近 {days} 天）</h3>
            <div className="mt-3 space-y-2.5">
              {(data?.byTab ?? []).length > 0 ? (
                (data?.byTab ?? []).map((item, idx) => {
                  const pct = Math.max(8, Math.round((item.pv / maxTabPv) * 100));
                  return (
                    <div key={item.tabId} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono-num text-[10px] font-bold text-[#8E640C]">
                            #{idx + 1}
                          </span>
                          <span className="font-bold text-[#0E3B2B]">
                            {TAB_LABELS[item.tabId] ?? item.tabId}
                          </span>
                        </div>
                        <span className="font-mono-num text-[11px] font-bold text-[#0E3B2B]">
                          {item.pv} PV{' '}
                          <span className="font-normal text-[#64786D]">/ {item.uv} UV</span>
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-[#E5ECE7]">
                        <div
                          className={`h-full rounded-full ${
                            idx === 0 ? 'bg-gradient-to-r from-[#C59B42] to-[#E5B84B]' : 'bg-[#14533C]'
                          }`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })
              ) : (
                <p className="text-xs text-[#64786D]">所选时间段暂无板块浏览记录。</p>
              )}
            </div>
          </div>

          {/* Device & Viewer Breakdown */}
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="rounded-2xl border border-[#14533C]/15 bg-white p-4 shadow-sm">
              <h4 className="text-xs font-bold text-[#0E3B2B]">访问设备分布</h4>
              <div className="mt-3 space-y-2 text-xs">
                {[
                  { label: '手机端', icon: Smartphone, pv: mobilePv },
                  { label: '电脑端', icon: Monitor, pv: desktopPv },
                  { label: '平板端', icon: Tablet, pv: tabletPv },
                ].map((d) => {
                  const Icon = d.icon;
                  const share = Math.round((d.pv / deviceTotal) * 100);
                  return (
                    <div key={d.label} className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-1.5 font-semibold text-[#3C5045]">
                        <Icon className="h-3.5 w-3.5 text-[#14533C]" />
                        {d.label}
                      </span>
                      <span className="font-mono-num font-bold text-[#0E3B2B]">
                        {d.pv} 次 ({share}%)
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="rounded-2xl border border-[#14533C]/15 bg-white p-4 shadow-sm">
              <h4 className="text-xs font-bold text-[#0E3B2B]">访客身份构成</h4>
              <div className="mt-3 space-y-2 text-xs">
                {[
                  { label: '7 位核心球友', pv: squadPv, dot: 'bg-[#0E3B2B]' },
                  { label: '其他注册用户', pv: regPv, dot: 'bg-[#C59B42]' },
                  { label: '未登录访客', pv: guestPv, dot: 'bg-stone-400' },
                ].map((v) => {
                  const share = Math.round((v.pv / viewerTotal) * 100);
                  return (
                    <div key={v.label} className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-1.5 font-semibold text-[#3C5045]">
                        <span className={`h-2 w-2 rounded-full ${v.dot}`} />
                        {v.label}
                      </span>
                      <span className="font-mono-num font-bold text-[#0E3B2B]">
                        {v.pv} 次 ({share}%)
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* Right: 7 Core Squad Members Activity Board */}
        <div className="rounded-2xl border border-[#14533C]/15 bg-white p-4 shadow-sm sm:p-5 lg:col-span-6">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold text-[#0E3B2B]">
              7 位核心球友上线活跃榜（近 {days} 天）
            </h3>
            <span className="text-[11px] text-[#64786D]">按访问量排序</span>
          </div>
          <div className="mt-3 space-y-2">
            {[...CORE_SQUAD_OPTIONS]
              .map((opt) => ({
                ...opt,
                stat: squadActivityMap.get(opt.id) ?? null,
              }))
              .sort((a, b) => (b.stat?.pv ?? 0) - (a.stat?.pv ?? 0))
              .map((item, idx) => (
                <div
                  key={item.id}
                  className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-xs ${
                    item.stat
                      ? 'border-emerald-200 bg-emerald-50/40'
                      : 'border-[#14533C]/10 bg-[#FCFBF8]'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <span className="font-mono-num flex h-5 w-5 items-center justify-center rounded-full bg-[#0E3B2B] text-[10px] font-bold text-[#E5C16C]">
                      {idx + 1}
                    </span>
                    <div>
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono-num font-extrabold text-[#0E3B2B]">
                          {item.label}
                        </span>
                        <span className="text-[10px] text-[#64786D]">{item.subtitle}</span>
                      </div>
                      <div className="mt-0.5 text-[10px] text-[#5B6E64]">
                        最近访问：{formatDateTime(item.stat?.lastSeenAt)}
                      </div>
                    </div>
                  </div>
                  <div className="font-mono-num text-right">
                    {item.stat ? (
                      <>
                        <div className="text-sm font-extrabold text-[#0E3B2B]">
                          {item.stat.pv} 次
                        </div>
                        <div className="text-[10px] text-emerald-700">
                          活跃 {item.stat.daysActive} 天
                        </div>
                      </>
                    ) : (
                      <span className="rounded bg-stone-100 px-2 py-0.5 text-[10px] text-stone-400">
                        近期未登录访问
                      </span>
                    )}
                  </div>
                </div>
              ))}
          </div>
        </div>
      </div>

      {/* Recent Visits Live Log */}
      <div className="overflow-hidden rounded-2xl border border-[#14533C]/15 bg-white p-4 shadow-sm sm:p-5">
        <div className="flex items-center justify-between">
          <h3 className="flex items-center gap-2 text-base font-bold text-[#0E3B2B]">
            <Clock className="h-4 w-4 text-[#C59B42]" />
            最近访问流水（最新 40 条）
          </h3>
          <span className="text-[11px] text-[#64786D]">按时间倒序</span>
        </div>

        {(data?.recent ?? []).length > 0 ? (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[560px] text-left text-xs">
              <thead>
                <tr className="border-b border-[#14533C]/10 text-[11px] text-[#64786D]">
                  <th className="py-2 pr-3 font-semibold">时间</th>
                  <th className="py-2 pr-3 font-semibold">访客</th>
                  <th className="py-2 pr-3 font-semibold">浏览板块</th>
                  <th className="py-2 pr-3 font-semibold">设备</th>
                  <th className="py-2 font-semibold">来源</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#14533C]/8">
                {(data?.recent ?? []).map((row) => (
                  <tr key={row.id} className="hover:bg-[#FAF8F2]">
                    <td className="font-mono-num py-2 pr-3 text-[#5B6E64]">
                      {formatDateTime(row.createdAt)}
                    </td>
                    <td className="py-2 pr-3">
                      <span
                        className={`font-mono-num rounded px-1.5 py-0.5 text-[10px] font-bold ${
                          row.viewerType === 'squad'
                            ? 'bg-[#0E3B2B] text-[#E5C16C]'
                            : row.viewerType === 'registered'
                              ? 'bg-[#FAF2DC] text-[#7A5913]'
                              : 'bg-stone-100 text-stone-600'
                        }`}
                      >
                        {row.viewerLabel}
                      </span>
                    </td>
                    <td className="py-2 pr-3 font-semibold text-[#0E3B2B]">
                      {TAB_LABELS[row.tabId] ?? row.tabId}
                    </td>
                    <td className="py-2 pr-3 text-[#4B6156]">
                      {row.deviceType === 'mobile'
                        ? '📱 手机'
                        : row.deviceType === 'tablet'
                          ? '📟 平板'
                          : '💻 电脑'}
                    </td>
                    <td className="py-2 text-[#64786D]">{formatReferrer(row.referrer)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="mt-3 text-xs text-[#64786D]">暂无访问记录。</p>
        )}
      </div>
    </section>
  );
}
