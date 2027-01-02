import { useState, type ReactNode } from 'react';
import {
  Award,
  BookOpen,
  ChartNoAxesCombined,
  ClipboardPenLine,
  FileText,
  Flag,
  Flame,
  Gamepad2,
  Goal,
  Map,
  Medal,
  Pencil,
  Shield,
  Swords,
  Target,
  Trophy,
  type LucideIcon,
} from 'lucide-react';
import { ClubMenuGroups, clubMenu, moreMenu, clubTools, defaults, type Group } from './ClubMenuGroups';
import { ClubNews } from './ClubNews';
import type { NewsItem } from '../utils/clubNews';
import { ClubShortcuts, type Shortcut } from './ClubShortcuts';
import { clubPages, type ClubPage } from '../utils/clubNavigation';
import type { AuthUser, SquadMember } from '../types';
import { recent, type archive } from '../utils/club';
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
  growth: ['成长档案', Target],
  challenge: ['每周挑战', Award],
  year: ['赛季回忆录', BookOpen],
  honors: [clubPages.honors, Award],
  career: [clubPages.career, Medal],
  finals: [clubPages.finals, Trophy],
  courses: ['KL 球场', Map],
  'bukit-jalil': ['主场18洞', Flag],
  game: ['打18洞', Gamepad2],
  pb: ['编辑 PB', Pencil],
  'admin-users': ['用户管理', Shield],
  'admin-analytics': ['访问统计', ChartNoAxesCombined],
};
const items: Shortcut[] = clubTools.map(id => ({ id, label: tools[id][0], icon: tools[id][1] }));

const previousDefaults = ['score', 'trends', 'leaderboard', 'range', 'duel', 'prediction', 'trophies', 'report'];
export const shortcutKey = (user: AuthUser | null) => 'kl_shortcuts_v2:' + (user?.id ?? 'guest');
export function readShortcuts(key: string) {
  if (typeof window === 'undefined') return defaults;
  try {
    const current = window.localStorage.getItem(key);
    const saved: unknown = JSON.parse(current ?? window.localStorage.getItem(key.replace(/^kl_shortcuts_v2:/, 'kl_shortcuts_v1:')) ?? 'null');
    if (Array.isArray(saved) && saved.length === defaults.length && new Set(saved).size === saved.length) {
      // Only migrate the old preset. A new explicit swap back to it must survive reloads.
      if (current === null && saved.every((id, i) => id === previousDefaults[i])) return defaults;
      // Preserve valid slots when an old shortcut now belongs to a dedicated channel.
      const replacements = defaults.filter(id => !saved.includes(id));
      return saved.map(id => clubTools.includes(id) ? id : replacements.shift()!);
    }
  } catch {
    // Storage can be disabled.
  }
  return defaults;
}

type UserProps = { user: AuthUser | null; profile?: SquadMember | null; open: (id: string) => void };
export function ClubDirectory({
  page,
  user,
  profile,
  open,
  onLogin,
  onLogout,
  selected = defaults,
}: UserProps & {
  selected?: string[];
  page: ClubPage | 'more';
  onLogin: () => void;
  onLogout: () => void;
}) {
  const menus: Partial<Record<typeof page, Group[]>> = {
    all: clubMenu(selected),
    trophies: [['荣誉收藏', ['honors', 'career', 'year', 'finals']]],
    more: moreMenu,
    profile: [
      ...(profile ? [['我的档案', ['pb']] as Group] : []),
      ...(user?.squadMemberId === 'jmh' ? [['管理', ['admin-users', 'admin-analytics']] as Group] : []),
    ],
  };
  const compact = page === 'all';
  const groups = menus[page];
  if (!groups) return null;
  const title = page === 'more' ? '更多' : clubPages[page];
  return (
    <div className="mx-auto max-w-4xl space-y-3">
      <h2 className="py-1 text-xl font-bold text-[#0E3B2B]">{title}</h2>
      {page === 'profile' && (
        <div className="flex items-center justify-between gap-3 rounded-2xl bg-[#0E3B2B] p-4 text-white">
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
            className="shrink-0 rounded-xl border border-white/30 p-3 text-sm"
          >
            {user ? '退出登录' : '登录'}
          </button>
        </div>
      )}
      <ClubMenuGroups
        groups={groups}
        tools={tools}
        compact={compact}
        open={open}
      />
    </div>
  );
}

export function ClubHome({
  user,
  profile,
  open,
  club,
  cycle,
  selected,
  onSelect,
  news,
  ready,
  children,
}: UserProps & {
  selected: string[];
  onSelect: (ids: string[]) => void;
  news: NewsItem[];
  ready: boolean;
  club: ReturnType<typeof archive>;
  cycle: ReturnType<typeof bookingCycle>;
  children: ReactNode;
}) {
  const [failed, setFailed] = useState(false);
  function save(ids: string[]) {
    onSelect(ids);
    try {
      localStorage.setItem(shortcutKey(user), JSON.stringify(ids));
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
  return (
    <div className="grid gap-3 lg:gap-4">
      <div className="space-y-3 lg:space-y-4">
        <section className="rounded-2xl bg-linear-to-br from-[#16583F] to-[#0B3226] px-4 py-3 text-white shadow-sm sm:p-5 lg:grid lg:min-h-24 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:items-center lg:gap-6 lg:px-6">
          <div className="flex flex-wrap items-center justify-between gap-1 lg:min-w-0 lg:flex-col lg:flex-nowrap lg:items-start lg:justify-center">
            <h2 className="break-all text-base font-bold sm:text-xl">
              {user ? '欢迎回来，' + (profile?.id.toUpperCase() ?? user.username) : '周六球友俱乐部'}
            </h2>
            <span className="text-xs font-semibold text-[#F5DC93]">{season}</span>
          </div>
          {profile ? (
            <div className="mt-3 grid w-full grid-cols-3 divide-x divide-white/20 lg:mt-0 lg:text-center lg:border-l lg:border-white/20">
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
            </div>
          ) : (
            <p className="mt-2 text-xs text-[#CFE2D7] lg:mt-0 lg:justify-self-end lg:text-right lg:text-sm">
              {user ? '查看球局，为上场的朋友加油。' : '登录后查看你的报名、战绩与荣誉。'}
            </p>
          )}
        </section>
        {children}
      </div>
      <div className="space-y-3">
        <ClubShortcuts
          items={items}
          selected={selected}
          defaults={defaults}
          onSave={save}
          onOpen={open}
        />
        {failed && <p role="alert">浏览器未允许保存，设置仅本次有效。</p>}
      </div>
      <ClubNews items={news} ready={ready} />
    </div>
  );
}
