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
assert.deepEqual(weeklyDates([event, jan, pending], at('2026-12-28T00:00')), [pending.playDate, jan.playDate]);
assert.equal(at('2027-01-04T00:00').defaultSat, '2027-01-09');

const first = { squadMemberId: 'jmh', flight: { teeTime: '07:33', teeBox: '10' } };
const second = { squadMemberId: 'lmz', flight: { teeTime: '07:39', teeBox: '10' } };
function render(records, currentUser = null) {
  const content = renderToStaticMarkup(createElement(SquadSection, {
    data: squad, currentUser, storageMode: 'local',
    syncState: { memberStats: {}, claimedMemberIds: [], rounds: [], weeklyBookings: records },
  }));
  const [before, after] = content.split('id="masters-2026-panel"');
  const weekly = before.split('id="squad-sec-booking"')[1];
  const masters = after.split('aria-label="出发安排"')[1].split('</section>')[0];
  assert.match(weekly, /2027\/01\/02 周六/);
  assert.doesNotMatch(weekly, /12\/26|hidden-id|07:33|07:39|本周已完赛/);
  assert.doesNotMatch(masters, /jan-id|hidden-id|待确认|待核实|嘉宾|相隔|请核对/);
  const text = masters.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  assert.deepEqual(text.match(/\d\d:\d\d/g), ['07:10', '07:33']);
  assert.deepEqual(text.match(/Tee \d+/g), ['Tee 10']);
  assert.match(text, /请于 07:10 集合 出发时间 07:33 Tee 10 出发分组/);
  const groups = [...masters.matchAll(/<li\b[^>]*>(.*?)<\/li>/gs)].map(([, html]) =>
    html.replace(/<[^>]+>/g, ' ').trim().split(/\s+/));
  assert.deepEqual(groups, [['第一组', 'ADX', 'LMZ', 'LJ'], ['第二组', 'JMH', 'JHM', 'CLT', 'CSL']]);
  return { weekly, masters };
}
const originalNow = Date.now;
try {
  Date.now = () => Date.parse('2026-12-23T17:00:00+08:00');
  const published = render([]).masters;
  // Neither stale single bookings nor conflicting synced flights can change the announced start.
  const conflict = { ...first, flight: { teeTime: '07:45', teeBox: '1' } };
  for (const syncedPlayers of [[], [second], [second, first], [conflict, second]]) {
    assert.equal(render([{ ...event, syncedPlayers }]).masters, published);
  }
  Date.now = () => Date.parse('2026-12-26T16:00:00+08:00');
  const admin = render([event, jan], { squadMemberId: 'jmh' });
  assert.equal(admin.masters, published);
  assert.match(admin.weekly, /jan-id/);
} finally {
  Date.now = originalNow;
}
console.log('MYT date boundaries, weekly roster, guest and admin event displays passed.');
