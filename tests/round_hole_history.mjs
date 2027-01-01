/** Offline verification for archived 18-hole scorecards in Trends. Run with node tests/round_hole_history.mjs. */
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { createRequire } from 'node:module';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const { outputFiles } = await build({
  stdin: {
    contents: `
      export { SquadSection } from './src/components/SquadSection';
      export { HoleScoreGrid } from './src/components/LiveScores';
      export { coursePars } from './src/utils/useHoleScores';
      export { default as squad } from './src/data/squad.json';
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

const { SquadSection, HoleScoreGrid, coursePars, squad } = bundle.exports;

const bjPars = coursePars('Bukit Jalil');
// Front9 = 4+5+4+3+4+5+4+3+5 = 37 (1 birdie, 2 bogeys); Back9 = 4+5+4+3+4+4+3+3+4 = 34 (1 eagle on 17th)
const bjStrokes = [4, 5, 4, 3, 4, 5, 4, 3, 5, 4, 5, 4, 3, 4, 4, 3, 3, 4];
assert.equal(bjStrokes.slice(0, 9).reduce((a, b) => a + b, 0), 37);
assert.equal(bjStrokes.slice(9, 18).reduce((a, b) => a + b, 0), 34);

// 1. HoleScoreGrid renders par markers, birdie circle, eagle double circle, bogey box
const gridHtml = renderToStaticMarkup(createElement(HoleScoreGrid, { strokes: bjStrokes, pars: bjPars }));
assert.match(gridHtml, /P5/);
assert.match(gridHtml, /rounded-full border border-red-500/);
assert.match(gridHtml, /border-double border-\[3px\]/);
assert.match(gridHtml, /border-blue-500/);

const validRound = {
  id: 'round-bj-1',
  playerId: 'jmh',
  date: '2027-01-01',
  course: 'Bukit Jalil',
  front9: 37,
  back9: 34,
  score: 71,
  pars: 14,
  birdies: 1,
  putts: 31,
  note: '元旦揭幕战',
};
const mismatchRound = {
  ...validRound,
  id: 'round-bj-mismatch',
  date: '2026-12-19',
  front9: 45,
  back9: 45,
  score: 90,
};
const unknownCourseRound = {
  ...validRound,
  id: 'round-kinrara',
  date: '2026-12-12',
  course: 'Kinrara Golf Club',
};

const baseSyncState = {
  memberStats: {},
  claimedMemberIds: [],
  rounds: [unknownCourseRound, mismatchRound, validRound],
  weeklyBookings: [],
};
const initialRoundHoles = {
  'round-bj-1': bjStrokes,
  'round-bj-mismatch': bjStrokes, // sum 37/34 != 45/45 -> must be suppressed
  'round-kinrara': bjStrokes, // unknown par layout -> must be suppressed
};

// 2. Logged-out visitor NEVER sees 18洞明细 or per-hole strokes (D23 privacy)
const guestHtml = renderToStaticMarkup(
  createElement(SquadSection, {
    data: squad,
    currentUser: null,
    storageMode: 'local',
    page: 'trends',
    skippedSaturdays: [],
    syncState: baseSyncState,
    initialRoundHoles,
    initialExpandedHoleRoundId: 'round-bj-1',
  }),
);
assert.doesNotMatch(guestHtml, /18洞明细|P5/);

// 3. Logged-in user (including non-core user) sees 18洞明细 ONLY on valid matching round, and expanded grid renders
const loggedInHtml = renderToStaticMarkup(
  createElement(SquadSection, {
    data: squad,
    currentUser: { id: 'u-fan', username: 'fan', squadMemberId: null },
    storageMode: 'local',
    page: 'trends',
    skippedSaturdays: [],
    syncState: baseSyncState,
    initialRoundHoles,
    initialExpandedHoleRoundId: 'round-bj-1',
  }),
);
assert.equal(loggedInHtml.match(/18洞明细/g)?.length, 1);
assert.match(loggedInHtml, /aria-expanded="true"/);
assert.match(loggedInHtml, /前九 37　后九 34　总杆 71/);
assert.match(loggedInHtml, /rounded-full border border-red-500/);

// 4. Personal Trends view (logged in as JMH) also renders 18洞明细 for valid round only
const jmhHtml = renderToStaticMarkup(
  createElement(SquadSection, {
    data: squad,
    currentUser: { id: 'u-jmh', username: 'jmh', squadMemberId: 'jmh' },
    storageMode: 'local',
    page: 'trends',
    skippedSaturdays: [],
    syncState: baseSyncState,
    initialRoundHoles,
    initialExpandedHoleRoundId: 'round-bj-1',
  }),
);
assert.equal(jmhHtml.match(/18洞明细/g)?.length, 1);
assert.match(jmhHtml, /前九 37　后九 34　总杆 71/);

console.log('Archived 18-hole scorecards in Trends (login-only privacy, subtotal validation, grid rendering) passed.');
