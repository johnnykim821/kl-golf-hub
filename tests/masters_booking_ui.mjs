/** Run from the project root with node tests/masters_booking_ui.mjs. No live credentials. */
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { createRequire } from 'node:module';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const { outputFiles } = await build({
  stdin: {
    contents: `
      export { bookingCycle, bookingLineup, weeklyDates } from './src/utils/bookingDates';
      export { upcomingSaturdays } from './src/components/SaturdaySkips';
      export { SquadBookingPanel, weeklyPrefill } from './src/components/SquadBookingPanel';
      export { SquadSection } from './src/components/SquadSection';
      export { default as squad } from './src/data/squad.json';
    `,
    resolveDir: process.cwd(),
  },
  bundle: true, write: false, platform: 'node', format: 'cjs', jsx: 'automatic',
  external: ['react', 'react/*'], define: { 'import.meta.env': '{}' },
});
const bundle = { exports: {} };
new Function('module', 'exports', 'require', outputFiles[0].text)(
  bundle, bundle.exports, createRequire(import.meta.url),
);
const { bookingCycle, bookingLineup, weeklyDates, upcomingSaturdays, squad, SquadSection, SquadBookingPanel, weeklyPrefill } = bundle.exports;
const at = (s, extras=[]) => bookingCycle(Date.parse(s + '+08:00'),extras);
const event = { playDate: '2026-12-26', editStatus: 'pending', bookingId: 'hidden-id', teeTime: '07:33', teeBox: '10' };
const jan = { playDate: '2027-01-02', editStatus: 'idle', bookingId: 'jan-id', teeTime: '07:51',
  teeBox: '1', signups: {}, selectedPartners: [], syncedPlayers: [] };
const pending = { playDate: '2026-12-19', editStatus: 'running' };
assert.equal(at('2026-12-20T23:59').defaultSat, '2026-12-19');
assert.equal(at('2026-12-20T23:59').nextCycleSat, jan.playDate);
for (const time of ['2026-12-21T00:00', '2026-12-26T16:00', '2026-12-27T23:59']) {
  assert.deepEqual(weeklyDates([event, jan, pending], at(time)), [jan.playDate]);
}
const friday = { ...jan, playDate: '2027-01-01', bookingId: '', teeTime: '07:45', teeBox: '10' };
const game={date:friday.playDate,title:'新赛季揭幕战',id:'mock',status:'manual'};
assert.deepEqual(weeklyDates([jan,friday],at('2026-12-28T08:00')), [jan.playDate]);
assert.deepEqual(at('2027-01-02T23:59',[game]).scheduledDates, [jan.playDate]);
assert.deepEqual(at('2027-01-03T00:00',[game]).scheduledDates, [jan.playDate]);
for (const time of ['2026-12-28T00:00', '2027-01-01T15:00', '2027-01-02T23:58']) {
  const cycle = at(time,[game]);
  assert.equal(cycle.defaultSat, jan.playDate);
  assert.deepEqual(weeklyDates([], cycle), [friday.playDate, jan.playDate]);
  assert.deepEqual(weeklyDates([event, jan, friday, pending], cycle), [pending.playDate, friday.playDate, jan.playDate]);
}
assert.deepEqual(weeklyDates([jan, friday], at('2027-01-04T00:00')), ['2027-01-09']);
const renderGame = (chosenDate, cycle) => renderToStaticMarkup(createElement(SquadBookingPanel, {
  members:squad.members, currentUser:{squadMemberId:'jmh'}, weeklyBookings:[friday,jan],
  cycle, chosenDate, eventCheers:[], storageMode:'local',compact:true,open:()=>{},
}));
const before = at('2026-12-28T08:00',[game]);
assert.match(renderGame(friday.playDate,before),/新赛季揭幕战.*周五.*01.01.*07:45.*参加/);
assert.doesNotMatch(renderGame(friday.playDate,before),/07:51|jan-id/);
assert.match(renderGame(friday.playDate,at('2027-01-01T16:00',[game])),/新赛季揭幕战.*已完赛/);
assert.match(renderGame(jan.playDate,before),/周六球局.*01.02.*07:51.*参加/);
assert.doesNotMatch(renderGame(jan.playDate,before),/揭幕战|07:45/);
const fridayFull = renderToStaticMarkup(createElement(SquadBookingPanel, {
  members:squad.members, currentUser:{squadMemberId:'jmh'},
  weeklyBookings:[{...friday, selectedPartners:['adx','jhm'], editStatus:'idle'},jan],
  cycle:before, chosenDate:friday.playDate, eventCheers:[], storageMode:'local',
}));
assert.match(fridayFull,/已订场 · 待确认名单.*确认并提交这 0 位球友/);
assert.doesNotMatch(fridayFull,/待补订单号|补充订单号/);
const fridayPending = renderToStaticMarkup(createElement(SquadBookingPanel, {
  members:squad.members, currentUser:{squadMemberId:'jmh'},
  weeklyBookings:[{...friday, selectedPartners:['adx','jhm'], editStatus:'pending', editMessage:'已预留本场阵容，待订场确认后同步。'},jan],
  cycle:before, chosenDate:friday.playDate, eventCheers:[], storageMode:'local',
}));
assert.match(fridayPending,/名单同步中\.\.\..*名单提交处理中，请稍候\.\.\./);
assert.doesNotMatch(fridayPending,/待补订单号|补充订单号/);
assert.equal(at('2027-01-04T00:00').defaultSat, '2027-01-09');

function render(records, currentUser = null, page='home', skippedSaturdays = []) {
  return renderToStaticMarkup(createElement(SquadSection, {
    data: squad, currentUser, storageMode: 'local', page, skippedSaturdays,
    syncState: { memberStats: {}, claimedMemberIds: [], rounds: [], weeklyBookings: records },
  }));
}
const originalNow = Date.now;
try {
  Date.now = () => Date.parse('2026-12-27T11:00:00+08:00');
  const member={squadMemberId:'jmh'};
  const home=render([event,jan],member);
  assert.match(home,/01.02.*07:51/);
  assert.match(home,/参加.*待定.*请假/);
  assert.doesNotMatch(home,/出发安排|jan-id|hidden-id|07:33|masters-2026-panel|出发分组|押注|判定依据|本周已完赛/);
  assert.doesNotMatch(render([event,jan]),/>参加<|hidden-id|07:33/);
  const weekly=render([event,jan],member,'booking');
  assert.match(weekly,/2027\/01\/02 周六/);
  assert.match(weekly,/jan-id/);
  assert.doesNotMatch(weekly,/12\/26|hidden-id|07:33|07:39|本周已完赛/);
  Date.now = () => Date.parse('2026-12-28T00:00:00+08:00');
  const normal=render([jan,friday],member);
  assert.doesNotMatch(normal,/新赛季揭幕战|01.01|07:45/);
  assert.match(normal,/<section aria-label="球局安排".*球局安排<\/h2>.*周六休战.*临时加场.*周六球局.*01.02.*07:51/);
  assert.equal(normal.match(/临时加场/g)?.length,1);
  assert.doesNotMatch(render([jan],{squadMemberId:'adx'}),/球局安排|临时加场|周六休战/);
  const upcoming = upcomingSaturdays('2027-01-02');
  assert.equal(upcoming.length, 12);
  assert.equal(upcoming[0], '2027-01-02');
  assert.equal(upcoming[11], '2027-03-20');
  const skippedHome = render([jan], member, 'home', ['2027-01-02', '2027-01-16']);
  assert.match(skippedHome, /周六休战 \(2\).*本周休战.*本周六暂停下场，敬请期待下周。/);
  assert.doesNotMatch(skippedHome, />参加<|>待定<|>请假</);
  const skippedCompactCard = renderToStaticMarkup(createElement(SquadBookingPanel, {
    members:squad.members, currentUser:member, weeklyBookings:[{...jan, editStatus:'synced', selectedPartners:['adx']}],
    cycle:before, chosenDate:jan.playDate, isSkippedSaturday:true,
    eventCheers:[], storageMode:'local', compact:true, open:()=>{},
  }));
  assert.match(skippedCompactCard, /本周休战.*本周六暂停下场，敬请期待下周。/);
  assert.doesNotMatch(skippedCompactCard, />参加<|>待定<|>请假<|趣味预测/);
  const skippedBooking = render([jan], member, 'booking', ['2027-01-02']);
  assert.match(skippedBooking, /周六 18 洞 · 本周休战.*本周六暂停下场，自动抢坑已暂停，敬请期待下周。.*休战不会自动退订球场订单/);
  const skippedMemberHome = render([jan], {squadMemberId:'adx'}, 'home', ['2027-01-02']);
  assert.match(skippedMemberHome, /本周休战.*本周六暂停下场，敬请期待下周。/);
  assert.doesNotMatch(skippedMemberHome, />参加<|周六休战 \(/);
  assert.match(skippedMemberHome, /俱乐部新闻.*本周六休战/);
  const extraStillWorks = renderToStaticMarkup(createElement(SquadBookingPanel, {
    members:squad.members, currentUser:member, weeklyBookings:[friday,jan],
    cycle:before, chosenDate:friday.playDate, isSkippedSaturday:false,
    eventCheers:[], storageMode:'local', compact:true, open:()=>{},
  }));
  assert.match(extraStillWorks, /新赛季揭幕战.*参加/);
  Date.now = () => Date.parse('2027-01-02T16:00:00+08:00');
  const finished = render([jan],member);
  assert.match(finished,/已完赛.*>录成绩<.*每周战报.*更多球友功能.*俱乐部新闻/);
  assert.doesNotMatch(finished,/完赛录成绩|查看战报|战绩中心|俱乐部动态/);
  assert.doesNotMatch(render([jan],member),/>参加</);
} finally {
  Date.now = originalNow;
}
console.log('MYT rollover, isolated weekly roster, guest and admin displays passed.');

const extraDetails=(clock,status)=>renderToStaticMarkup(createElement(SquadBookingPanel,{
  members:squad.members, currentUser:{squadMemberId:'adx'}, onScore(){}, eventCheers:[],storageMode:'local',
  weeklyBookings:[{...friday,editStatus:'synced',selectedPartners:['adx']},jan],
  cycle:at(clock,[{...game,status}]),chosenDate:friday.playDate,isSkippedSaturday:true,
}));
assert.match(extraDetails('2027-01-02T12:00','booked'),/新赛季揭幕战.*已完赛.*提交成绩/);
for(const status of ['booked','manual']) {
  assert.doesNotMatch(extraDetails('2027-01-01T07:44:59',status),/已完赛|提交成绩|修改成绩/);
  assert.match(extraDetails('2027-01-01T07:45',status),/提交成绩/);
  assert.doesNotMatch(extraDetails('2027-01-01T12:14:59',status),/已完赛/);
  assert.match(extraDetails('2027-01-01T12:14:59',status),/提交成绩/);
}
assert.match(extraDetails('2027-01-01T12:15','booked'),/已完赛.*提交成绩/);
assert.doesNotMatch(renderGame(friday.playDate,at('2027-01-01T12:14',[game])),/已完赛/);
assert.match(renderGame(friday.playDate,at('2027-01-01T12:15',[game])),/已完赛/);
assert.doesNotMatch(renderGame(jan.playDate,at('2027-01-02T12:20')),/已完赛/);
assert.match(renderGame(jan.playDate,at('2027-01-02T12:21')),/已完赛/);
for(const status of ['failed','uncertain','scheduled'])assert.doesNotMatch(extraDetails('2027-01-01T16:00',status),/提交成绩|修改成绩/);

// External booking mode (manualOnly): up to 4 players without forcing JMH, never shows auto-edit queue copy
assert.deepEqual(bookingLineup({ selectedPartners: ['adx', 'jhm'], manualOnly: false }), ['jmh', 'adx', 'jhm']);
assert.deepEqual(bookingLineup({ selectedPartners: ['jhm', 'adx', 'csl', 'lmz'], manualOnly: true }), ['jhm', 'adx', 'csl', 'lmz']);
const manualFriday = {
  ...friday,
  teeTime: '07:33',
  teeBox: '1',
  manualOnly: true,
  editStatus: 'synced',
  selectedPartners: ['jhm', 'adx', 'csl', 'lmz'],
  syncedPlayers: ['jhm', 'adx', 'csl', 'lmz'].map((id, i) => ({
    counter: i + 1, guestType: 'Member', name: id.toUpperCase(), squadMemberId: id,
  })),
  editMessage: '✅ 已登记本场名单（外部订场 · 仅网站展示）：JHM / ADX / CSL / LMZ',
};
assert.equal(weeklyPrefill(friday.playDate, manualFriday).note, '07:33 · Tee 1 · 同组: JHM/ADX/CSL/LMZ');
const manualFull = renderToStaticMarkup(createElement(SquadBookingPanel, {
  members: squad.members, currentUser: { squadMemberId: 'jmh' },
  weeklyBookings: [manualFriday, jan],
  cycle: before, chosenDate: friday.playDate, eventCheers: [], storageMode: 'local',
}));
assert.match(manualFull, /aria-haspopup="dialog"[^>]*>.*订单信息/);
assert.match(manualFull, /外部订场 · 不自动改单/);
assert.match(manualFull, /网站展示名单已保存/);
assert.match(manualFull, /仅保存网站阵容/);
assert.match(manualFull, /#1 球友位.*JHM.*#2 球友位.*ADX.*#3 球友位.*CSL.*#4 球友位.*LMZ/);
assert.doesNotMatch(manualFull, /#1 订场人/);
const manualIdle = renderToStaticMarkup(createElement(SquadBookingPanel, {
  members: squad.members, currentUser: { squadMemberId: 'jmh' },
  weeklyBookings: [{ ...manualFriday, editStatus: 'idle', selectedPartners: [], syncedPlayers: [], signups: { jhm: { status: 'in' }, adx: { status: 'in' } } }, jan],
  cycle: before, chosenDate: friday.playDate, eventCheers: [], storageMode: 'local',
}));
assert.match(manualIdle, /7 位任选 1~4 位，不强制含 JMH/);
assert.match(manualIdle, /仅保存网站阵容（0 位 · 不改球场订单）/);
const manualFinishedJhm = renderToStaticMarkup(createElement(SquadBookingPanel, {
  members: squad.members, currentUser: { squadMemberId: 'jhm' }, onScore() {},
  weeklyBookings: [manualFriday, jan],
  cycle: at('2027-01-01T16:00', [{ ...game, status: 'booked', teeTime: '07:33' }]),
  chosenDate: friday.playDate, eventCheers: [], storageMode: 'local',
}));
assert.match(manualFinishedJhm, /提交成绩/);
const manualFinishedJmh = renderToStaticMarkup(createElement(SquadBookingPanel, {
  members: squad.members, currentUser: { squadMemberId: 'jmh' }, onScore() {},
  weeklyBookings: [manualFriday, jan],
  cycle: at('2027-01-01T16:00', [{ ...game, status: 'booked', teeTime: '07:33' }]),
  chosenDate: friday.playDate, eventCheers: [], storageMode: 'local',
}));
assert.doesNotMatch(manualFinishedJmh, /提交成绩|修改成绩/);
console.log('External booking mode (manualOnly, no forced JMH) passed.');

// Trends view merges Masters (including LJ) + extra rounds, keeps Masters read-only, and derives min PB
const originalNowTrends = Date.now;
try {
  Date.now = () => Date.parse('2027-01-02T16:00:00+08:00');
  const finalsScores = ['adx', 'jhm', 'jmh', 'csl', 'clt', 'lmz', 'lj'].map((memberId) => ({
    memberId,
    front9: memberId === 'lj' ? 52 : 45,
    back9: memberId === 'lj' ? 53 : 45,
    pars: 2,
    birdies: 0,
    note: '',
  }));
  const extraRoundCard = {
    id: 'extra-fri-1', playerId: 'jmh', date: '2027-01-01', course: 'Bukit Jalil',
    front9: 44, back9: 44, score: 88, pars: 5, birdies: 1, putts: 0, note: '元旦加场',
  };
  const baseTrendsState = {
    memberStats: { lj: { memberId: 'lj', pb: 108, target: 100, motto: '' } },
    claimedMemberIds: [],
    rounds: [extraRoundCard],
    weeklyBookings: [],
    masters2026: { scores: finalsScores },
  };
  // All-squad view (guest defaults to ALL)
  const allTrendsHtml = renderToStaticMarkup(createElement(SquadSection, {
    data: squad, currentUser: null, storageMode: 'local', page: 'trends',
    skippedSaturdays: [], syncState: baseTrendsState,
  }));
  assert.match(allTrendsHtml, /全队累计 8 场战绩/);
  assert.match(allTrendsHtml, /年终总决赛/);
  assert.match(allTrendsHtml, /Bukit Jalil Masters/);
  assert.match(allTrendsHtml, /2027-01-01/);
  // LJ scored 105 in Masters (< stored profile PB 108) -> displayed PB automatically updates to 105
  assert.match(allTrendsHtml, /LJ<\/span>.*1场.*PB 105/);
  // Personal view (logged in as JMH) shows both 2027-01-01 extra round and 2026-12-26 Masters, with Edit/Delete only on the regular round
  const myTrendsHtml = renderToStaticMarkup(createElement(SquadSection, {
    data: squad, currentUser: { squadMemberId: 'jmh' }, storageMode: 'local', page: 'trends',
    skippedSaturdays: [], syncState: baseTrendsState,
  }));
  assert.match(myTrendsHtml, /全队 7 人汇总.*8场/);
  assert.match(myTrendsHtml, /JMH \(我\) 的近期 18 洞实战流水（共 2 场）/);
  assert.match(myTrendsHtml, /2026-12-26.*Bukit Jalil Masters.*年终总决赛/);
  assert.equal(myTrendsHtml.match(/title="编辑本场"/g)?.length, 1);
  assert.equal(myTrendsHtml.match(/title="删除本场"/g)?.length, 1);
  console.log('Trends unified Masters + extra rounds, read-only Masters cards and effective PB passed.');
} finally {
  Date.now = originalNowTrends;
}
