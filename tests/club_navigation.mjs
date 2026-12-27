/** Offline regression tests for the mobile home and the published, read-only finals view. */
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { build } from 'esbuild';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const { outputFiles } = await build({
  stdin: {
    contents: `
    export {route,clubPages,siteTabs,mobileChannel} from './src/utils/clubNavigation';
    export {clubMenu,moreMenu} from './src/components/ClubMenuGroups';
    export {finalsArchive} from './src/utils/finalsArchive';
    export {FinalsArchive} from './src/components/FinalsArchive';
    export {readShortcuts,defaults,ClubDirectory} from './src/components/ClubHome';
    export {weeklyPrefill,SquadBookingPanel} from './src/components/SquadBookingPanel';
  `,
    resolveDir: process.cwd(),
  },
  bundle: true,
  write: false,
  platform: 'node',
  format: 'cjs',
  jsx: 'automatic',
  external: ['react', 'react/*'],
  define: { 'import.meta.env': '{}' },
});
const bundle = { exports: {} };
new Function('module', 'exports', 'require', outputFiles[0].text)(
  bundle,
  bundle.exports,
  createRequire(import.meta.url),
);
const {
  route,
  clubPages,
  siteTabs,
  mobileChannel,
  clubMenu,
  moreMenu,
  finalsArchive,
  FinalsArchive,
  readShortcuts,
  defaults,
  ClubDirectory,
  weeklyPrefill,
  SquadBookingPanel,
} = bundle.exports;
const render = (component, props) => renderToStaticMarkup(createElement(component, props));
for (const page in clubPages) assert.equal(route('#club-' + page).page, page);
for (const tab of siteTabs) assert.equal(route('#' + tab).tab, tab);
assert.equal(route('#masters-2026-panel').page, 'finals');
assert.equal(route('#report-2026-12-21').week, '2026-12-21');
assert.equal(route('#report-2026-12-22').page, 'home');
assert.equal(route('#club-__proto__').page, 'home');
assert.doesNotMatch(render(ClubDirectory, { page: 'profile', user: null }), /编辑 PB|用户管理|访问统计/);
assert.match(
  render(ClubDirectory, { page: 'profile', user: { squadMemberId: 'jmh' }, profile: {} }),
  /编辑 PB.*用户管理.*访问统计/,
);
assert.equal(clubPages[route('#club-all').page], '球友功能');
const menuIds = (groups) => groups.flatMap(([, ids]) => ids);
const clubIds = menuIds(clubMenu);
const moreIds = menuIds(moreMenu);
assert.deepEqual(clubIds, [
  'booking',
  'score',
  'range',
  'trends',
  'leaderboard',
  'duel',
  'growth',
  'report',
  'challenge',
  'prediction',
  'honors',
  'career',
  'year',
  'finals',
]);
assert.deepEqual(moreIds, ['courses', 'bukit-jalil', 'game', 'gtour', 'profile', 'records']);
assert.equal(new Set([...clubIds, ...moreIds]).size, 20);
for (const [directory, size] of [
  ['all', 14],
  ['more', 6],
]) {
  const html = render(ClubDirectory, { page: directory, user: null });
  assert.equal((html.match(/<button /g) ?? []).length, size);
  assert.doesNotMatch(html, /全部功能|球员资料库|观赛中心|我的关注/);
}
assert.match(render(ClubDirectory, { page: 'more' }), /主场18洞.*打18洞.*室内模拟.*个人中心.*战绩中心/);
const memberProfile = render(ClubDirectory, {
  page: 'profile',
  user: { squadMemberId: 'adx' },
  profile: {},
});
assert.match(memberProfile, /退出登录.*编辑 PB.*我的球包.*成长档案.*战绩中心.*荣誉殿堂.*我的关注/);
assert.doesNotMatch(memberProfile, /球员资料库|观赛中心|全部功能|练习打卡|用户管理|访问统计/);
for (const id of ['gtour', 'following', 'players', 'watch']) assert.equal(mobileChannel(id), 'rankings');
for (const id of ['game', 'courses', 'bukit-jalil']) assert.equal(mobileChannel(id), 'more');
const picked = ['gtour', 'bag', 'courses', 'players', 'watch', 'following', 'profile', 'records'];
globalThis.window = {
  localStorage: {
    getItem: (k) =>
      ({
        first: JSON.stringify(picked),
        bad: '{',
        dup: JSON.stringify(Array(8).fill('year')),
        invalid: JSON.stringify(['admin-users', ...picked.slice(1)]),
      })[k],
  },
};
assert.deepEqual(readShortcuts('first'), picked);
for (const key of ['second', 'bad', 'dup', 'invalid']) assert.deepEqual(readShortcuts(key), defaults);
delete globalThis.window;
const ids = ['adx', 'jhm', 'jmh', 'csl', 'clt', 'lmz'];
const scores = ids.map((memberId, i) => ({ memberId, front9: 42 + i, back9: 46 + i, note: 'hidden' }));
const bets = ids.map((targetMemberId, i) => ({
  targetMemberId,
  bettorUsername: 'mock' + i,
  bettorUserId: 'hidden',
}));
assert.equal(finalsArchive({ scores: scores.slice(1), bets }), null);
assert.equal(finalsArchive({ scores, bets: bets.slice(1) }), null);
const state = { scores: [...scores, { memberId: 'lj', front9: 30, back9: 30 }], bets };
const snapshot = finalsArchive(state);
assert.deepEqual(
  snapshot.players.map((p) => p.id),
  ['lmz', 'clt', 'jmh', 'csl', 'adx', 'jhm'],
);
assert.equal(snapshot.dinner.payerCount, 6);
assert.equal(snapshot.dinner.freeCount, 6);
assert.equal(snapshot.teams.length, 3);
assert.doesNotMatch(JSON.stringify(snapshot), /hidden|explanations|userId|reason/);
const page = render(FinalsArchive, { state });
assert.match(page, /团队总冠军.*团队净杆榜.*个人净杆榜.*买单.*免单/);
assert.doesNotMatch(page, /交卡|判定依据|押注|助威|<button|<form|hidden/);
for (const [i, id] of ids.entries()) assert(page.includes(id.toUpperCase() + '</b> + @mock' + i));
const date = '2027-01-02',
  booking = {
    playDate: date,
    courseName: 'Demo',
    teeTime: '07:33',
    teeBox: '1',
    editStatus: 'synced',
    signups: {},
    selectedPartners: ['adx', 'jhm', 'lmz'],
  };
assert.equal(weeklyPrefill(date, booking).note, '07:33 · Tee 1 · 同组: JMH/ADX/JHM/LMZ');
assert.equal(weeklyPrefill(date, { ...booking, editStatus: 'idle' }).note, '07:33 · Tee 1');
const compact = render(SquadBookingPanel, {
  cycle: { today: date, defaultSat: date, hour: 16 },
  compact: true,
  open: () => {},
  cards: [
    { date, course: 'Demo', playerId: 'jmh', group: 'date|demo||adx/jhm/jmh/lmz' },
    { date, course: 'Demo', playerId: 'adx', group: 'other' },
  ],
  currentUser: { squadMemberId: 'jmh' },
  members: [],
  weeklyBookings: [booking],
  eventCheers: [],
});
assert.match(compact, /已交卡 1\/4/);
console.log('Club routes, shortcuts, permissions, final ranks, dinner pairs and weekly progress passed.');
