// Offline routing and shared player-profile checks with the published roster.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { build } from 'esbuild';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const { outputFiles } = await build({
  stdin: {
    contents: `
      export { IndoorSection } from './src/components/IndoorSection';
      export { RankingsSection } from './src/components/RankingsSection';
      export { TglLeague, LeagueBoard } from './src/components/TglLeague';
      export { resolveLocalPlayerProfile } from './src/services/playerProfileService';
      export { default as data } from './src/data/rankings.json';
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
const { IndoorSection, RankingsSection, TglLeague, LeagueBoard, resolveLocalPlayerProfile, data } =
  bundle.exports;
const render = (Component, props = {}) =>
  renderToStaticMarkup(
    createElement(Component, {
      data,
      currentUser: null,
      onOpenAuth() {},
      ...props,
    }),
  );
assert.doesNotMatch(render(RankingsSection), /TGL|SoFi Cup/);
const indoor = render(IndoorSection);
assert.match(indoor, /室内模拟/);
assert.match(indoor, /GOLFZON.*TGL/s);
assert.match(indoor, /GTOUR.*WGTOUR.*中国公开赛/s);
assert.match(render(TglLeague), /男子 TGL.*女子 WTGL/s);
for (const key of ['tgl', 'wtgl']) {
  const views = ['matches', 'points', 'teams', 'video'].map((initialView) =>
    render(LeagueBoard, { league: key, initialView }),
  );
  assert.doesNotMatch(views[0], /aria-haspopup="dialog"|常规赛积分榜/);
  const league = views.join('');
  const { year, teams } = data[key + 'Roster'];
  const season = data[key].find((s) => s.year === year);
  assert.ok(league.includes('https://' + key + 'golf.com/standings'));
  assert.match(league, /www.spotvnow.com.*sports.iqiyi.com.*youtube.com\/@TGL/s);
  for (const match of season.matches) {
    if (match.score) assert.equal(match.score.length, 2);
    assert.ok(league.includes(`https://${key}golf.com/match/${year}/${match.id}`));
  }
  if (key === 'wtgl' && year === 2026) {
    assert.equal(season.matches.length, 14);
    assert.equal(new Set(league.match(/resource\/pcw\/play\/\w+/g)).size, 4);
    assert.doesNotMatch(league, /Tiger Woods/);
  } else {
    assert.doesNotMatch(league, /resource\/pcw\/play\//);
  }
  assert.deepEqual(Object.keys(teams).sort(), season.teams.map((t) => t.code).sort());
  const members = Object.values(teams).flat();
  assert.equal(new Set(members.map((p) => p.name)).size, members.length);
  assert.equal(league.match(/aria-haspopup="dialog"/g)?.length, members.length);
  for (const member of members) {
    const profile = resolveLocalPlayerProfile(member);
    assert.ok(profile?.bioZh && profile.photoUrl, member.name);
    assert.ok(existsSync('public' + profile.photoUrl), member.name);
    assert.equal(profile.country, member.country);
    const normalize = (name) => name.normalize('NFD').replace(/\p{Diacritic}/gu, '');
    assert.equal(normalize(profile.nameEn), normalize(member.name));
  }
  console.log('Indoor navigation, current roster and', members.length, 'local player profiles passed.');
}
