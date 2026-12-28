// Offline checks with synthetic practice records only.
import assert from 'node:assert/strict';
import { build } from 'esbuild';

const { outputFiles } = await build({
  entryPoints: ['src/utils/range.ts'], bundle: true, format: 'esm', write: false,
});
const { pendingRangeLogs, rangeStats, queueTap, queuedTaps, confirmTaps, CHECKIN_AMOUNTS } =
  await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].text).toString('base64'));

const storage = new class extends Map {
  get length() { return this.size; }
  key(i) { return [...this.keys()][i]; }
  getItem(key) { return this.get(key) ?? null; }
  setItem(key, value) { this.set(key, value); }
  removeItem(key) { this.delete(key); }
};
const finals = '2026-12-26';
const today = '2026-12-27';
const prior = { date: finals, balls: 150, focus: '切杆', feeling: '好' };
const localKey = 'kl_golf_custom_range_v1';
assert.deepEqual(CHECKIN_AMOUNTS, [50,100,150]);
assert.deepEqual(rangeStats([], today), { season: 2027, seasonBalls: 0, totalBalls: 0, todayBalls: 0 });
assert.deepEqual(rangeStats([prior], finals), {
  season: 2026, seasonBalls: 150, totalBalls: 150, todayBalls: 150,
});
assert.deepEqual(rangeStats([prior], today), {
  season: 2027, seasonBalls: 0, totalBalls: 150, todayBalls: 0,
});
for (const balls of CHECKIN_AMOUNTS) {
  assert.deepEqual(rangeStats([{date:today,balls}], today), {
    season: 2027, seasonBalls: balls, totalBalls: balls, todayBalls: balls,
  });
  const logs = [prior, {date:today,balls:150}, {date:today,balls}];
  assert.deepEqual(rangeStats(logs, today), {
    season: 2027, seasonBalls: 150 + balls, totalBalls: 300 + balls, todayBalls: 150 + balls,
  });
  assert.deepEqual(rangeStats(logs, '2027-01-01'), {
    season: 2027, seasonBalls: 150 + balls, totalBalls: 300 + balls, todayBalls: 0,
  });
}
assert.deepEqual(pendingRangeLogs(storage, []), []);
storage.setItem(localKey, JSON.stringify([prior, prior]));
const legacy = pendingRangeLogs(storage, []);
assert.deepEqual(Object.keys(legacy[0]).sort(), ['balls','date','id']);
assert.notEqual(legacy[0].id, legacy[1].id);
assert.deepEqual(pendingRangeLogs(storage, []), legacy);
assert.deepEqual(pendingRangeLogs(storage, [legacy[1]]), [legacy[0]]);
assert.deepEqual(pendingRangeLogs(storage, []), [legacy[0]]);
assert.deepEqual(pendingRangeLogs(storage, legacy), []);
assert.equal(JSON.parse(storage.getItem(localKey))[0].focus, prior.focus);
for (const value of ['{', '{}', '[null]', '[{"balls":"150"}]']) {
  storage.setItem(localKey, value);
  assert.throws(() => pendingRangeLogs(storage, []));
  assert.equal(storage.getItem(localKey), value);
}
queueTap(storage, 'a', legacy[0]);
queueTap(storage, 'a', legacy[0]);
queueTap(storage, 'b', legacy[1]);
assert.deepEqual(queuedTaps(storage, 'a'), [legacy[0]]);
confirmTaps(storage, 'a', legacy);
assert.deepEqual(queuedTaps(storage, 'a'), []);
assert.deepEqual(queuedTaps(storage, 'b'), [legacy[1]]);
console.log('Personal practice totals, legacy selection, duplicate taps and recovery passed.');
