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
    export {clubMenu,moreMenu,defaults,clubTools} from './src/components/ClubMenuGroups';
    export {finalsArchive} from './src/utils/finalsArchive';
    export {FinalsArchive} from './src/components/FinalsArchive';
    export {ShortcutPicker} from './src/components/ShortcutPicker';
    export {readShortcuts,shortcutKey,ClubDirectory} from './src/components/ClubHome';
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
  clubTools,
  moreMenu,
  finalsArchive,
  FinalsArchive,
  ShortcutPicker,
  readShortcuts,
  shortcutKey,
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
assert.equal(clubPages[route('#club-all').page], '更多球友功能');
assert.equal(route('#club-records').page, 'home');
assert(!('records' in clubPages));
const menuIds = groups => groups.flatMap(([, ids]) => ids);
assert.deepEqual(defaults,['score','trends','leaderboard','range','duel','growth','trophies','report']);
assert.deepEqual(menuIds(clubMenu(defaults)), ['prediction','challenge']);
assert.deepEqual(menuIds(moreMenu), ['courses','bukit-jalil','game']);
const all = render(ClubDirectory,{page:'all',user:null});
assert.match(all, /更多球友功能.*趣味预测.*每周挑战/);
assert.doesNotMatch(all,/周六球局|录成绩|练习打卡|战绩中心|荣誉殿堂|每周战报|成长档案/);
assert.equal((all.match(/<button /g) ?? []).length,2);
const asItem = id => ({ id, label: id, icon: () => null });
const picker = render(ShortcutPicker, {
  home: defaults.map(asItem), more: menuIds(clubMenu(defaults)).map(asItem), selected: 'challenge',
});
assert.equal((picker.match(/aria-pressed=/g) ?? []).length, 10);
assert.equal((picker.match(/aria-pressed="true"/g) ?? []).length, 1);
assert.match(picker, /首页常用.*growth.*更多球友功能.*prediction.*challenge/);
const more = render(ClubDirectory,{page:'more',user:null});
assert.match(more,/KL 球场.*主场18洞.*打18洞/);
assert.doesNotMatch(more,/室内模拟|战绩中心|个人中心/);
const memberProfile = render(ClubDirectory, {
  page: 'profile', user: { squadMemberId: 'adx' }, profile: {},
});
assert.match(memberProfile, /退出登录.*编辑 PB/);
assert.doesNotMatch(memberProfile, /战绩中心|荣誉殿堂|成长档案|我的关注|用户管理|访问统计/);
for (const id of ['gtour', 'following', 'players', 'watch']) assert.equal(mobileChannel(id), 'rankings');
for (const id of ['game', 'courses', 'bukit-jalil']) assert.equal(mobileChannel(id), 'more');
// Every valid choice of eight shortcuts partitions the same set.
for (const first of clubTools) for (const second of clubTools) {
  if (first === second) continue;
  const selected = clubTools.filter(id => id !== first && id !== second);
  const rest = menuIds(clubMenu(selected));
  assert.deepEqual([...rest].sort(),[first,second].sort());
  assert.equal(new Set([...selected,...rest]).size,clubTools.length);
}
const picked = ['challenge','range',...defaults.filter(id=>id!=='score' && id!=='range')];
const custom = render(ClubDirectory,{page:'all',user:null,selected:picked});
assert.match(custom,/录成绩.*趣味预测/);
assert.doesNotMatch(custom,/每周挑战|练习打卡/);
const oldPreset = defaults.map(id => id === 'growth' ? 'prediction' : id);
const bothOutside = ['prediction','challenge',...defaults.slice(2)];
const oldCustom = [...oldPreset].reverse();
assert.deepEqual(menuIds(clubMenu(bothOutside)), ['score','trends']);
globalThis.window = {
  localStorage: {
    getItem: (k) => ({
      'kl_shortcuts_v1:guest': JSON.stringify(oldPreset),
      'kl_shortcuts_v1:custom': JSON.stringify(oldCustom),
      'kl_shortcuts_v2:swapped': JSON.stringify(oldPreset),
      'kl_shortcuts_v2:both': JSON.stringify(bothOutside),
      first: JSON.stringify(picked), bad: '{', dup: JSON.stringify(Array(8).fill('year')),
      legacy: JSON.stringify(['gtour','challenge','booking','records','range','players','growth','bag']),
    })[k] ?? null,
  },
};
assert.deepEqual(readShortcuts('first'), picked);
assert.deepEqual(readShortcuts(shortcutKey(null)),defaults);
assert.deepEqual(readShortcuts(shortcutKey({id:'custom'})),oldCustom);
assert.deepEqual(readShortcuts(shortcutKey({id:'swapped'})),oldPreset);
assert.deepEqual(readShortcuts(shortcutKey({id:'both'})),bothOutside);
const migrated = readShortcuts('legacy');
assert.equal(new Set(migrated).size,8);
assert(migrated.every(id => clubTools.includes(id)));
assert.deepEqual([migrated[1],migrated[4],migrated[6]], ['challenge','range','growth']);
for (const key of ['second','bad','dup']) assert.deepEqual(readShortcuts(key),defaults);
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
  cycle: { today: date, defaultSat: date, hour: 16, now: Date.parse(date+'T16:00:00+08:00') },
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
