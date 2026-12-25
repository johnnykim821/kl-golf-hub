// Synthetic data only. Run with node tests/career_medals.mjs.
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { createRequire } from 'node:module';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const { outputFiles } = await build({
  stdin: {
    resolveDir: process.cwd(),
    contents: `
      export { clubCards, archive } from './src/utils/club';
      export * from './src/utils/careerMedals';
      export { artwork } from './src/utils/medalArtwork';
      export { CareerHall } from './src/components/CareerHall';
      export { ClubHome } from './src/components/ClubHome';
    `,
  },
  bundle: true,
  write: false,
  platform: 'node',
  format: 'cjs',
  jsx: 'automatic',
  define: { 'import.meta.env': '{}' },
  external: ['react', 'react/*'],
});

const bundle = { exports: {} };
new Function('module', 'exports', 'require', outputFiles[0].text)(
  bundle,
  bundle.exports,
  createRequire(import.meta.url),
);

const { clubCards, careerMedals, medalTitle, medalDate, artwork, CareerHall, ClubHome } = bundle.exports;
const render = (Component, props) => renderToStaticMarkup(createElement(Component, props));

const ids = ['adx', 'jhm', 'jmh', 'csl', 'clt', 'lmz', 'lj'];
let seq = 0;
const round = (playerId, date, front9, back9, pars = 0, birdies = 0, course = 'Bukit Jalil') => ({
  id: 'r' + ++seq,
  playerId,
  date,
  front9,
  back9,
  score: front9 + back9,
  pars,
  birdies,
  putts: 34,
  course,
  note: '',
});

// 1. Score milestones: exact thresholds (< 100, 95, 90...), rollout PB has no date,
// post-rollout new milestone takes earliest verifiable card date.
const cards = clubCards(
  [
    round('jmh', '2026-12-20', 45, 45, 4, 1, 'Bukit Jalil'), // 90 does NOT break 90
    round('jmh', '2026-12-27', 44, 45, 6, 2, 'KLGCC'),       // 89 breaks 90
    round('jmh', '2026-12-29', 43, 44, 5, 1, 'Mines'),       // 87 also breaks 90, later date
    round('lj', '2026-12-20', 50, 50, 2, 0, 'Bukit Jalil'),  // 100 does NOT break 100
    round('lj', '2026-12-27', 49, 50, 3, 1, 'Bukit Jalil'),  // 99 breaks 100
  ],
  [],
  [],
  ids,
  '2026-12-31',
);

const jmhHistory = { initialPb: 94, pars: 5, birdies: 2, claimedOn: '2026-12-25' };
const jmhMedals = careerMedals({ id: 'jmh', pb: 87 }, cards, jmhHistory);

const byKind = (list, kind) => list.filter(m => m.kind === kind);
const jmhScores = byKind(jmhMedals, 'score');
assert.deepEqual(
  jmhScores.map(m => [m.threshold, m.source, m.date]),
  [
    [100, 'pb', null],
    [95, 'pb', null],
    [90, 'card', '2026-12-27'],
  ],
);
assert.equal(jmhScores[2].course, 'KLGCC');
assert.equal(medalDate(jmhScores[0]), '');
assert.equal(medalDate(jmhScores[2]), '球卡日 2026-12-27');

// 2. Pars & birdies: earlier verifiable card wins over later claim; claim fills gaps up to claimed max
// and stays claim even if a later card reaches the same count; higher post-claim card gets card date.
const jmhPars = byKind(jmhMedals, 'pars');
assert.deepEqual(
  jmhPars.map(m => [m.threshold, m.source, m.date]),
  [
    [1, 'card', '2026-12-20'],
    [2, 'card', '2026-12-20'],
    [3, 'card', '2026-12-20'],
    [4, 'card', '2026-12-20'],
    [5, 'claim', '2026-12-25'],
    [6, 'card', '2026-12-27'],
  ],
);
assert.equal(medalDate(jmhPars[4]), '认领日 2026-12-25');

const jmhBirdies = byKind(jmhMedals, 'birdies');
assert.deepEqual(
  jmhBirdies.map(m => [m.threshold, m.source, m.date]),
  [
    [1, 'card', '2026-12-20'],
    [2, 'claim', '2026-12-25'],
  ],
);

// 3. Exact boundary 100 does not earn 破100, 99 earns 破100 with card date when initialPb >= 100.
const ljMedals = careerMedals({ id: 'lj', pb: 99 }, cards, { initialPb: 108, pars: 0, birdies: 0, claimedOn: null });
assert.deepEqual(
  byKind(ljMedals, 'score').map(m => [m.threshold, m.source, m.date]),
  [[100, 'card', '2026-12-27']],
);

// 4. Manual PB update with no matching card still awards PB medal without date.
const pbOnly = careerMedals({ id: 'adx', pb: 79 }, [], { initialPb: 81, pars: 0, birdies: 0, claimedOn: null });
assert.deepEqual(
  byKind(pbOnly, 'score').map(m => [m.threshold, m.source, m.date]),
  [
    [100, 'pb', null],
    [95, 'pb', null],
    [90, 'pb', null],
    [85, 'pb', null],
    [80, 'pb', null],
  ],
);

// 5. Unrevealed Masters finals cards are excluded by clubCards; revealed 6-card finals unlock medals.
const partialFinals = clubCards(
  [],
  [],
  [{ memberId: 'jmh', front9: 39, back9: 39, pars: 10, birdies: 3 }],
  ids,
  '2026-12-26',
);
assert.equal(careerMedals({ id: 'jmh', pb: 94 }, partialFinals, jmhHistory).filter(m => m.threshold === 80).length, 0);

const fullFinals = clubCards(
  [],
  [],
  ['adx', 'jhm', 'jmh', 'csl', 'clt', 'lmz'].map(memberId => ({
    memberId,
    front9: memberId === 'jmh' ? 39 : 44,
    back9: memberId === 'jmh' ? 39 : 44,
    pars: 7,
    birdies: 3,
  })),
  ids,
  '2026-12-26',
);
const finalsJmhScores = byKind(careerMedals({ id: 'jmh', pb: 78 }, fullFinals, jmhHistory), 'score');
assert.deepEqual(
  finalsJmhScores.map(m => [m.threshold, m.source, m.date]),
  [
    [100, 'pb', null],
    [95, 'pb', null],
    [90, 'card', '2026-12-26'],
    [85, 'card', '2026-12-26'],
    [80, 'card', '2026-12-26'],
  ],
);

// 6. Medal titles and SVG artwork output are well-formed and include expected labels.
assert.equal(medalTitle('score', 90), '破90');
assert.equal(medalTitle('birdies', 1), '首鸟');
assert.equal(medalTitle('birdies', 3), '单场 3 鸟');
assert.equal(medalTitle('pars', 1), '首帕');
assert.equal(medalTitle('pars', 12), '单场 12 帕');

for (const sample of [jmhScores[0], jmhScores[2], jmhPars[4], jmhBirdies[0]]) {
  const uri = artwork(sample);
  assert(uri.startsWith('data:image/svg+xml;charset=utf-8,'));
  const svg = decodeURIComponent(uri.slice('data:image/svg+xml;charset=utf-8,'.length));
  assert.match(svg, /<svg[^>]+width="1080" height="1440"/);
  assert.match(svg, new RegExp(sample.title));
  assert.match(svg, new RegExp(sample.name));
  if (sample.date) assert.match(svg, new RegExp(sample.date));
  else assert.doesNotMatch(svg, /球卡日|认领日/);
}

// 7. SSR render checks for CareerHall and 8-entry ClubHome.
const members = [
  { id: 'adx', name: 'ADX', role: '', pb: 81, target: 79, avgScore: 84, homeClub: '', motto: '', bagHighlight: '' },
  { id: 'jmh', name: 'JMH', role: '', pb: 94, target: 89, avgScore: 97, homeClub: '', motto: '', bagHighlight: '' },
];
const hallHtml = render(CareerHall, { members, cards, user: null, onLogin: () => {} });
assert.match(hallHtml, /生涯荣誉殿堂/);
assert.match(hallHtml, /登录后补领我的奖章/);

const homeHtml = render(ClubHome, {
  greeting: '欢迎',
  summary: '测试',
  booking: '周六',
  action: '查看',
  onBooking: () => {},
  teasers: {
    growth: 'a', prediction: 'b', year: 'c', challenge: 'd',
    duel: 'e', report: 'f', honors: 'g', career: '破杆 · 保帕 · 抓鸟',
  },
  active: null,
  onTab: () => {},
});
assert.match(homeHtml, /本月荣誉殿堂/);
assert.match(homeHtml, /生涯荣誉殿堂/);
assert.doesNotMatch(homeHtml, /last:col-span-2/);

console.log('Career medals rules, PB baseline, historical claims, artwork SVG and UI render passed.');
