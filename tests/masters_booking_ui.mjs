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
  const masters = after.split('aria-label="年终赛订场"')[1].split('</section>')[0];
  assert.match(weekly, /2027\/01\/02 周六/);
  assert.doesNotMatch(weekly, /12\/26|hidden-id|07:33|07:39|本周已完赛/);
  assert.doesNotMatch(masters, /jan-id|hidden-id|07:51/);
  return { weekly, masters };
}
const originalNow = Date.now;
try {
  Date.now = () => Date.parse('2026-12-26T16:00:00+08:00');
  const empty = render([]);
  assert.match(empty.masters, /待确认/);
  assert.doesNotMatch(empty.masters, /07:33|07:39/);
  assert.match(render([event]).masters, /已确认 1 组/);
  const partial = render([{ ...event, bookingId: '', teeTime: '', syncedPlayers: [second] }]);
  assert.match(partial.masters, /07:39/);
  assert.doesNotMatch(partial.masters, /07:33/);
  const both = render([{ ...event, syncedPlayers: [second, first] }, jan], { squadMemberId: 'jmh' });
  assert.match(both.masters, /同一发球台.*JMH.*07:33.*Tee 10.*LMZ.*07:39.*Tee 10/);
  assert.match(both.weekly, /jan-id/);
  const conflict = render([{ ...event, syncedPlayers: [first, { ...second, flight: { teeTime: '07:45', teeBox: '10' } }] }]);
  assert.match(conflict.masters, /请核对/);
} finally {
  Date.now = originalNow;
}
console.log('MYT date boundaries, weekly roster, guest and admin event displays passed.');
