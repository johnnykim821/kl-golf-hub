// Regression checks use bundled public results, a fixed clock and isolated storage.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { build } from 'esbuild';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const { outputFiles } = await build({
  stdin: {
    contents: `
 export * from './src/services/tourDirectory';
 export * from './src/services/watchSchedule';
 export {toggleFavoritePlayer,fetchMyFavoritePlayers} from './src/services/golfBackend';
 export {WatchCenter} from './src/components/WatchCenter';
 export {FollowingSection} from './src/components/FollowingSection';
 export {default as data} from './src/data/rankings.json';
 export {default as results} from './src/data/golfzonResults.json';
 `,
    resolveDir: process.cwd(),
  },
  bundle: true,
  write: false,
  platform: 'node',
  format: 'cjs',
  jsx: 'automatic',
  external: ['react', 'react/*'],
  define: { 'import.meta.env': '{"BASE_URL":"/"}' },
});
const bundle = { exports: {} };
new Function('module', 'exports', 'require', outputFiles[0].text)(
  bundle,
  bundle.exports,
  createRequire(import.meta.url),
);
const {
  data,
  results,
  buildDirectory,
  playerKey,
  teamKey,
  watchEntries,
  teamFixtures,
  fixtureTime,
  eventWindow,
  mentions,
  relevance,
  matchesName,
  localText,
  toggleFavoritePlayer,
  fetchMyFavoritePlayers,
  WatchCenter,
  FollowingSection,
} = bundle.exports;
const { map, chinaKeys } = buildDirectory(data);
const byId = (id) => map.get(id);
const teams = [...map.values()].filter((p) => p.type === 'team');
const korean = [...map.values()].filter((p) => p.id.startsWith('golfzon '));
assert(korean.length >= 17);
assert.equal(new Set(korean.map((p) => p.id)).size, korean.length);
for (const p of korean) {
  assert(p.ko && p.zh && matchesName(p, p.ko) && matchesName(p, p.zh));
  assert.match(p.zh, /[\u4e00-\u9fff]/);
}
assert.notEqual(teamKey('tgl', 'NY'), teamKey('wtgl', 'NY'));
assert.notEqual(playerKey('이용희1', 'GTOUR'), playerKey('이용희2', 'GTOUR'));
assert.notEqual(playerKey('이용희1', 'GTOUR'), playerKey('이용희1', 'WGTOUR'));
assert.equal(playerKey('Rory McIlroy (麦克罗伊)'), playerKey('Rory McIlroy'));
assert.equal(playerKey('Ludvig Åberg'), playerKey('Ludvig Aberg'));
for (const p of map.values()) assert.match(p.id, /^[a-z0-9 ]{1,120}$/);
for (const team of teams) for (const m of team.roster ?? []) assert(byId(m).teams.includes(team.id));
assert([...map.values()].some((p) => p.tours.includes('OWGR') && p.tours.includes('TGL')));
assert.equal(chinaKeys.size, 61);
assert(matchesName(byId('sungjae im'), '韩国'));
assert(matchesName(byId('bo peng'), '中国'));
assert.equal(
  chinaKeys.get(results.leaderboard.find((r) => r.nameEn === 'IM Sungjae').playerCode),
  playerKey('Sungjae Im'),
);
const archive = JSON.parse(readFileSync('public/data/golfzon-china-open.json', 'utf8'));
assert.deepEqual(
  results.leaderboard,
  archive.leaderboard.map((row) =>
    Object.fromEntries(Object.keys(results.leaderboard[0]).map((k) => [k, row[k]])),
  ),
);
assert.equal(
  chinaKeys.get(archive.leaderboard[0].playerCode),
  playerKey(archive.leaderboard[0].nameKr, 'WGTOUR'),
);
assert.match(localText('赛程', 'ko'), /[가-힣]/);
const translations = JSON.parse(readFileSync('src/data/golfzonLanguages.json', 'utf8'));
const numbers = (value) => value.replaceAll(',', '').match(/\d+/g) ?? [];
for (const [source, display] of Object.entries(translations)) {
  // A numeric multiplier may be expressed in words. Count it only during verification.
  const numericDisplay = source.includes('2배') ? display.replace(/加倍|双倍/, '2') : display;
  assert.deepEqual(numbers(numericDisplay), numbers(source), source);
  if (/[가-힣]/.test(source)) {
    assert.doesNotMatch(display, /[가-힣]/);
    if (source.includes('위안')) {
      assert.match(display, /人民币|CNY|万元|万 元/);
      assert.doesNotMatch(display, /港元|美元|日元/);
    }
    if (source.includes('만 원')) assert.match(display, /万\s*(韩元|₩)/);
    if (source.includes('억 원')) assert.match(display, /亿/);
    assert.equal(localText(source, 'ko'), source);
    assert.equal(localText(source), display);
  } else {
    assert.match(display, /[가-힣]/);
    assert.equal(localText(source), source);
  }
}
const scottie = [byId('scottie scheffler')];
assert(
  relevance({ titleEn: 'Scottie Scheffler wins' }, scottie) >
    relevance({ tags: ['Scottie Scheffler'] }, scottie),
);
assert(mentions({ titleZh: '彭博夺冠' }, [byId('bo peng')]));
assert.equal(localText('Unlisted title', 'ko'), 'Unlisted title');
assert(mentions({ titleEn: 'Scottie Scheffler wins', tags: [] }, [byId('scottie scheffler')]));
assert(!mentions({ titleEn: 'another golfer', tags: [] }, [byId('scottie scheffler')]));
assert.equal(fixtureTime({ start: '2026-12-27T18:00Z' }), '2026-12-28 02:00');
assert.equal(eventWindow('2026-12-30 ~ 01-02').end, '2027-01-02');
const fixture = {
  ...data,
  tours: [],
  wtgl: [],
  tgl: [
    {
      year: 2027,
      teams: [],
      matches: [
        { id: 1, start: '2026-12-27T18:00Z', away: 'A', home: 'B' },
        { id: 2, start: '2026-12-21T10:00Z', away: 'A', home: 'B', score: [3, 2] },
        { id: 3, start: '2026-12-21T12:00Z', away: 'A', home: 'B' },
      ],
    },
  ],
};
assert.equal(eventWindow('2027-02 下旬 ~ 03 月初').end, '2027-03-31');
assert.equal(eventWindow('2028-02').end, '2028-02-29');
assert.equal(eventWindow('2027-01-30 (Sat) ~ 02-01 (Mon)').end, '2027-02-01');
const clock = new Date('2026-12-27T16:01:00Z');
const tbd = {
  ...fixture,
  tgl: [{ year: 2026, teams: [], matches: [{ id: 12, away: 'A', home: 'B', dateET: '2026-12-27' }] }],
};
const pending = teamFixtures(tbd, 'tgl', 'B', clock);
assert.match(pending.next, /美东 · 时间待定/);
assert.doesNotMatch(pending.next, /MYT/);
assert(
  watchEntries(tbd, new Set(), clock).some((r) => r.category === 'upcoming' && r.when.includes('美东')),
);
const rows = watchEntries(fixture, new Set([teamKey('tgl', 'A')]), clock).filter((e) => e.sort);
assert.equal(rows.length, 1);
assert.equal(rows[0].category, 'today');
assert(rows[0].favorite);
const f = teamFixtures(fixture, 'tgl', 'A', clock);
assert.match(f.latest, /3 : 2/);
assert.match(f.next, /02:00/);
const over = { nameZh: 'Completed', dates: '2026-12-28', state: 'FINAL' };
assert(
  !watchEntries(
    { ...fixture, tours: [{ id: 'PGA', liveTournaments: [over], upcomingEvents: [over] }] },
    new Set(),
    clock,
  ).some((e) => e.title === over.nameZh),
);
const real = watchEntries(data, new Set(), new Date('2026-12-27T08:00Z'));
assert.equal(new Set(real.map((e) => e.id)).size, real.length);
assert.equal(real.filter((e) => e.links.some((l) => l.href.includes('/pcw/play/'))).length, 4);
for (const e of real) for (const link of e.links) assert.match(link.href, /^https:\/\//);
const watch = renderToStaticMarkup(
  createElement(WatchCenter, {
    updatedAt: 'MYT',
    entries: [{ ...rows[0], links: [{ label: 'bad-url', href: 'javascript:void(0)' }] }],
  }),
);
assert.doesNotMatch(watch, /bad-url/);
const anon = renderToStaticMarkup(
  createElement(FollowingSection, {
    entries: [{ id: 'secret', name: 'hidden-player', type: 'player' }],
    loggedIn: false,
  }),
);
assert.doesNotMatch(anon, /hidden-player/);
const mem = new Map();
Object.defineProperty(globalThis, 'localStorage', {
  value: { getItem: (k) => mem.get(k), setItem: (k, v) => mem.set(k, v) },
  configurable: true,
});
const user = { id: 'synthetic-one' };
const other = { id: 'synthetic-two' };
for (const p of [korean[0], teams[0]])
  await toggleFavoritePlayer({ currentUser: user, playerName: p.name, subjectKey: p.id });
assert.deepEqual(new Set(await fetchMyFavoritePlayers(user)), new Set([korean[0].id, teams[0].id]));
assert.deepEqual(await fetchMyFavoritePlayers(other), []);
assert.deepEqual(await fetchMyFavoritePlayers(null), []);
await toggleFavoritePlayer({ currentUser: user, playerName: korean[0].ko, subjectKey: korean[0].id });
assert.deepEqual(await fetchMyFavoritePlayers(user), [teams[0].id]);
console.log(
  'Passed directory, aliases, private favorites, archive, MYT dates and replays.',
  map.size,
  'entries,',
  korean.length,
  'tour players,',
  teams.length,
  'teams.',
);
