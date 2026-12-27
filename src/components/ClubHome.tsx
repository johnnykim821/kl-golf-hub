import { useState, type ReactNode } from 'react';
import {
  Activity,
  Award,
  BookOpen,
  Briefcase,
  CalendarDays,
  ChartNoAxesCombined,
  ChevronRight,
  CircleUserRound,
  ClipboardPenLine,
  FileText,
  Flag,
  Flame,
  Gamepad2,
  Goal,
  Landmark,
  Map,
  Medal,
  MonitorPlay,
  Heart,
  Tv,
  Pencil,
  Shield,
  Swords,
  Target,
  Trophy,
  Users,
  type LucideIcon,
} from 'lucide-react';
import { ClubShortcuts, type Shortcut } from './ClubShortcuts';
import { clubPages, type ClubPage } from '../utils/clubNavigation';
import type { AuthUser, SquadMember } from '../types';
import { challenge, monday, recent, type archive } from '../utils/club';
import { seasonStatusTag } from '../utils/season';
import type { bookingCycle } from '../utils/bookingDates';

const tools: Record<string, [string, LucideIcon]> = {
  score: ['录成绩', ClipboardPenLine],
  trends: ['战绩趋势', ChartNoAxesCombined],
  leaderboard: ['排行榜', Trophy],
  range: ['练习打卡', Flame],
  duel: ['历史交锋', Swords],
  prediction: ['趣味预测', Goal],
  trophies: ['荣誉殿堂', Medal],
  report: ['每周战报', FileText],
  records: ['战绩中心', Activity],
  booking: ['周六球局', CalendarDays],
  growth: ['成长档案', Target],
  challenge: ['每周挑战', Award],
  year: ['赛季回忆录', BookOpen],
  honors: ['本月荣誉', Award],
  career: ['生涯荣誉', Medal],
  finals: ['历届总决赛', Trophy],
  bag: ['装备库', Briefcase],
  profile: ['个人中心', CircleUserRound],
  courses: ['KL 球场', Map],
  'bukit-jalil': ['主场18洞', Flag],
  gtour: ['室内模拟', MonitorPlay],
  watch: ['观赛中心', Tv],
  following: ['我的关注', Heart],
  players: ['球员资料库', Users],
  game: ['打18洞', Gamepad2],
  pb: ['编辑 PB', Pencil],
  'admin-users': ['用户管理', Shield],
  'admin-analytics': ['访问统计', ChartNoAxesCombined],
  all: ['全部功能', Landmark],
};
export const defaults = [
  'score',
  'trends',
  'leaderboard',
  'range',
  'duel',
  'prediction',
  'trophies',
  'report',
];
const items: Shortcut[] = Object.entries(tools)
  .filter(([id]) => !['pb', 'admin-users', 'admin-analytics', 'all'].includes(id))
  .map(([id, [label, icon]]) => ({ id, label, icon }));
export function readShortcuts(key: string) {
  if (typeof window === 'undefined') return defaults;
  try {
    const saved: unknown = JSON.parse(window.localStorage.getItem(key) ?? 'null');
    if (
      Array.isArray(saved) &&
      saved.length === 8 &&
      new Set(saved).size === 8 &&
      saved.every((id) => items.some((item) => item.id === id))
    )
      return saved as string[];
  } catch {
    /* Storage can be disabled. */
  }
  return defaults;
}

type Group = [string, string[]];
const results: Group[] = [
  ['球友战绩', ['trends', 'leaderboard', 'duel', 'growth']],
  ['本周看点', ['report', 'challenge', 'prediction']],
  ['荣誉与回忆', ['honors', 'career', 'year', 'finals']],
];
const extras: Group[] = [
  ['球场与攻略', ['courses', 'bukit-jalil']],
  ['职业赛事', ['following', 'players', 'watch']],
  ['模拟与娱乐', ['gtour', 'game']],
];
type UserProps = { user: AuthUser | null; profile?: SquadMember | null; open: (id: string) => void };
export function ClubDirectory({
  page,
  user,
  profile,
  open,
  onLogin,
  onLogout,
}: UserProps & {
  page: ClubPage | 'more';
  onLogin: () => void;
  onLogout: () => void;
}) {
  const personal: Group = ['个人与设置', ['profile', 'records', 'all']];
  const menus: Partial<Record<typeof page, Group[]>> = {
    all: [
      ['球局与练习', ['booking', 'score', 'range', 'bag']],
      ['常用中心', ['records', 'profile', 'trophies']],
      ...results,
      ['职业赛事', ['following', 'players', 'watch']],
      ['球场与娱乐', ['courses', 'bukit-jalil', 'gtour', 'game']],
    ],
    records: [['下场记录', ['score', 'booking']], ...results],
    trophies: [['荣誉收藏', ['honors', 'career', 'year', 'finals']]],
    more: [...extras, personal],
    profile: [
      ['职业赛事', ['following', 'players', 'watch']],
      ['我的档案', profile ? ['pb', 'growth', 'bag', 'range'] : ['bag', 'range']],
      ['查看战绩', ['records', 'trophies', 'year', 'all']],
      ...(user?.squadMemberId === 'jmh' ? [['管理', ['admin-users', 'admin-analytics']] as Group] : []),
    ],
  };
  const compact = page === 'all' || page === 'records';
  const groups = menus[page];
  if (!groups) return null;
  const title = page === 'more' ? '更多' : clubPages[page];
  return (
    <div className="mx-auto max-w-4xl space-y-3">
      <h2 className="py-1 text-xl font-bold text-[#0E3B2B]">{title}</h2>
      {page === 'profile' && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[#0E3B2B] p-4 text-white">
          <div className="min-w-0 break-all">
            <h3 className="text-lg font-bold">{profile?.name ?? user?.username ?? '访客'}</h3>
            <p className="mt-1 text-sm text-[#F5DC93]">
              {profile
                ? 'PB ' + profile.pb + ' 杆 · 目标 ' + profile.target + ' 杆'
                : user
                  ? '普通球友 · 观赛与助威'
                  : '登录后查看个人战绩与荣誉'}
            </p>
            {profile?.motto && <p className="mt-1 text-xs">{profile.motto}</p>}
          </div>
          <button
            type="button"
            onClick={user ? onLogout : onLogin}
            className="rounded-xl border border-white/30 p-3 text-sm"
          >
            {user ? '退出登录' : '登录'}
          </button>
        </div>
      )}
      <div className="grid items-start gap-3 sm:grid-cols-2">
        {groups.map(([name, ids]) => (
          <section key={name} className="rounded-2xl border border-[#0E3B2B]/10 bg-white px-4 py-2">
            <h3 className="py-2 text-sm font-bold text-[#85601C]">{name}</h3>
            <div className={compact ? 'grid grid-cols-2 gap-x-2' : ''}>
              {ids.map((id) => {
                const [label, Icon] = tools[id];
                return (
                  <button
                    type="button"
                    key={id}
                    onClick={() => open(id)}
                    className={
                      'flex min-h-11 w-full items-center border-t border-[#0E3B2B]/8 text-left font-semibold text-[#0E3B2B] hover:bg-green-50 ' +
                      (compact ? 'gap-1.5 text-[13px]' : 'gap-3 text-sm')
                    }
                  >
                    <Icon size={18} />
                    {compact
                      ? label
                      : id === 'honors'
                        ? '本月荣誉殿堂'
                        : id === 'career'
                          ? '生涯荣誉殿堂'
                          : id === 'finals'
                            ? '2026 年终总决赛'
                            : label}
                    {!compact && <ChevronRight size={16} className="ml-auto text-[#83958C]" />}
                  </button>
                );
              })}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}

export function ClubHome({
  user,
  profile,
  open,
  club,
  cycle,
  children,
}: UserProps & {
  club: ReturnType<typeof archive>;
  cycle: ReturnType<typeof bookingCycle>;
  children: ReactNode;
}) {
  const key = 'kl_shortcuts_v1:' + (user?.id ?? 'guest');
  const [selected, setSelected] = useState(() => readShortcuts(key));
  const [failed, setFailed] = useState(false);
  function save(ids: string[]) {
    setSelected(ids);
    try {
      localStorage.setItem(key, JSON.stringify(ids));
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }
  const mine = club.cards.filter((c) => c.playerId === profile?.id);
  const season = seasonStatusTag({
    ...cycle,
    mastersWeek: false,
    finalsRevealed: false,
    seasonRoundDates: club.cards.map((c) => c.date),
  });
  const latest = club.cards.at(-1);
  const latestGroup = club.cards.filter((c) => c.date === latest?.date);
  const lowest = Math.min(...latestGroup.map((c) => c.score));
  const thisWeek = challenge(monday(cycle.today), club.cards);
  const updates = [
    ['challenge', thisWeek.title],
    ...(latest ? [['report', latest.date.slice(5) + ' · 当日最低 ' + lowest + ' 杆']] : []),
    ...(cycle.today > '2027-01-01' || latest?.date !== '2026-12-26'
      ? [['year', '回顾赛季表现']]
      : [['finals', '2026 赛季收官']]),
  ];
  return (
    <div className="grid gap-3 lg:grid-cols-2 lg:items-start lg:gap-5">
      <div className="space-y-3 lg:space-y-5">
        <section className="rounded-2xl bg-linear-to-br from-[#16583F] to-[#0B3226] px-4 py-3 text-white shadow-sm sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-1">
            <h2 className="break-all text-base font-bold sm:text-xl">
              {user ? '欢迎回来，' + (profile?.id.toUpperCase() ?? user.username) : '周六球友俱乐部'}
            </h2>
            <span className="text-xs font-semibold text-[#F5DC93]">{season}</span>
          </div>
          {profile ? (
            <button
              type="button"
              onClick={() => open('growth')}
              aria-label="查看成长档案"
              className="mt-3 grid w-full grid-cols-3 divide-x divide-white/20"
            >
              {[
                ['个人最佳', profile.pb],
                ['近' + Math.min(5, mine.length || 5) + '场均杆', recent(mine) ?? '—'],
                ['目标', profile.target],
              ].map(([name, value]) => (
                <span key={name} className="text-xs text-[#CFE2D7]">
                  {name}
                  <b className="mt-0.5 block text-xl tabular-nums text-white">{value}</b>
                </span>
              ))}
            </button>
          ) : (
            <p className="mt-2 text-xs text-[#CFE2D7]">
              {user ? '查看球局，为上场的朋友加油。' : '登录后查看你的报名、战绩与荣誉。'}
            </p>
          )}
        </section>
        {children}
      </div>
      <div className="space-y-3 lg:row-span-1">
        <ClubShortcuts
          items={items}
          selected={selected}
          defaults={defaults}
          onSave={save}
          onOpen={open}
        />
        {failed && <p role="alert">浏览器未允许保存，设置仅本次有效。</p>}
      </div>
      <section className="rounded-2xl border border-green-950/10 bg-white px-4 py-2 lg:col-span-2">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-[#0E3B2B]">俱乐部动态</h3>
          <button
            type="button"
            onClick={() => open('records')}
            className="flex min-h-9 items-center text-xs font-semibold text-[#85601C]"
          >
            战绩中心
            <ChevronRight size={14} />
          </button>
        </div>
        {updates.map(([id, text]) => {
          const [label, Icon] = tools[id];
          return (
            <button
              type="button"
              key={id}
              onClick={() => open(id)}
              className="flex min-h-11 w-full items-center gap-2 border-t border-green-950/10 text-left text-xs"
            >
              <Icon size={16} className="shrink-0 text-[#A27A2A]" />
              <b className="shrink-0">{label}</b>
              <span className="truncate text-[#52695D]">{text}</span>
              <ChevronRight className="ml-auto shrink-0" size={14} />
            </button>
          );
        })}
      </section>
    </div>
  );
}
