// Offline check-ins using only an in-memory store.
import assert from 'node:assert/strict';
import { build } from 'esbuild';

const { outputFiles } = await build({
  entryPoints: ['src/utils/range.ts'], bundle: true, format: 'esm', write: false,
});
const { checkInRange, readRangeLogs, rangeStats } =
  await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].text).toString('base64'));

const store = (initial = null) => ({
  value: initial,
  getItem(key) {
    assert.equal(key, 'kl_golf_custom_range_v1');
    return this.value;
  },
  setItem(key, value) {
    assert.equal(key, 'kl_golf_custom_range_v1');
    this.value = value;
  },
});
const finals = '2026-12-26';
const today = '2026-12-27';
const prior = { date: finals, balls: 150, focus: '切杆', feeling: '好' };
const history = [{ ...prior, date: '2026-11-10' }];
assert.deepEqual(rangeStats([prior], finals), {
  season: 2026, seasonBalls: 150, totalBalls: 150, todayBalls: 150,
});
assert.deepEqual(rangeStats([prior], today), {
  season: 2027, seasonBalls: 0, totalBalls: 150, todayBalls: 0,
});

for (const balls of [50, 100, 150]) {
  const empty = store();
  checkInRange(empty, today, balls);
  assert.deepEqual(rangeStats(readRangeLogs(empty), today), {
    season: 2027, seasonBalls: balls, totalBalls: balls, todayBalls: balls,
  });
}
for (const extra of [50, 100]) {
  const storage = store(JSON.stringify([prior]));
  checkInRange(storage, today, 150);
  checkInRange(storage, today, extra);
  const logs = readRangeLogs(storage);
  assert.deepEqual(logs.map(log => log.balls), [extra, 150, 150]);
  assert.deepEqual(logs[2], prior);
  assert.deepEqual(rangeStats([...logs, ...history], today), {
    season: 2027, seasonBalls: 150 + extra, totalBalls: 450 + extra, todayBalls: 150 + extra,
  });
  checkInRange(storage, '2027-01-01', 50);
  assert.deepEqual(rangeStats([...readRangeLogs(storage), ...history], '2027-01-01'), {
    season: 2027, seasonBalls: 200 + extra, totalBalls: 500 + extra, todayBalls: 50,
  });
}
for (const value of ['{', '{}', '[null]', '[{"balls":"150"}]']) {
  const broken = store(value);
  assert.throws(() => checkInRange(broken, today, 50));
  assert.equal(broken.value, value);
}
console.log('Range check-ins, additions, season rollover, history and storage passed.');
