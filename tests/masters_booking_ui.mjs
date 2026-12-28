/** Run from the project root with node tests/masters_booking_ui.mjs. No live credentials. */
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { createRequire } from 'node:module';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const { outputFiles } = await build({
  stdin: {
    contents: `
      export { bookingCycle, weeklyDates } from './src/utils/bookingDates';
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
const { bookingCycle, weeklyDates, squad, SquadSection } = bundle.exports;
const at = (s) => bookingCycle(Date.parse(s + '+08:00'));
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
for (const time of ['2026-12-28T00:00', '2027-01-01T15:00', '2027-01-03T23:59']) {
  const cycle = at(time);
  assert.equal(cycle.defaultSat, jan.playDate);
  assert.deepEqual(weeklyDates([], cycle), [friday.playDate, jan.playDate]);
  assert.deepEqual(weeklyDates([event, jan, friday, pending], cycle), [pending.playDate, friday.playDate, jan.playDate]);
}
assert.deepEqual(weeklyDates([jan, friday], at('2027-01-04T00:00')), ['2027-01-09']);
assert.equal(at('2027-01-04T00:00').defaultSat, '2027-01-09');

function render(records, currentUser = null, page='home') {
  return renderToStaticMarkup(createElement(SquadSection, {
    data: squad, currentUser, storageMode: 'local', page,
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
  const both = render([jan, friday],member);
  assert.match(both,/新赛季揭幕战.*周五.*01\/01.*07:45.*周六球局.*01\/02.*07:51/);
  assert.equal(both.match(/>参加</g)?.length, 2);
  assert.doesNotMatch(both,/jan-id|揭幕战 01-02/);
  assert.match(render([jan]),/新赛季揭幕战.*01\/01.*时间待定.*01\/02.*07:51/);
  Date.now = () => Date.parse('2027-01-01T16:00:00+08:00');
  assert.match(render([jan,friday],member),/新赛季揭幕战.*完赛录成绩.*周六球局.*参加/);
  Date.now = () => Date.parse('2027-01-02T16:00:00+08:00');
  assert.match(render([jan],member),/完赛录成绩.*查看战报/);
  assert.doesNotMatch(render([jan],member),/>参加</);
} finally {
  Date.now = originalNow;
}
console.log('MYT rollover, isolated weekly roster, guest and admin displays passed.');
