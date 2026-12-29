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
      export { clubCards, archive, report, monday } from './src/utils/club';
      export * from './src/utils/careerMedals';
      export * from './src/utils/scoreExtras';
      export * from './src/utils/season';
      export { artwork } from './src/utils/medalArtwork';
      export { CareerHall } from './src/components/CareerHall';
      export { ClubDirectory } from './src/components/ClubHome';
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

const {
  clubCards, report, monday, careerMedals, medalTitle, medalDate, artwork, CareerHall, ClubDirectory,
  encodeEaglesInNote, parseEaglesFromNote, stripEaglesTag,
  encodeScoreExtrasInNote, parseScoreExtrasFromNote, stripScoreExtrasTags,
  seasonFinalsDate, seasonOpenerDate, seasonOfDate, activeSeason, seasonStatusTag,
} = bundle.exports;
const render = (Component, props) => renderToStaticMarkup(createElement(Component, props));

const members = [
  { id: 'adx', name: 'ADX', role: '', pb: 81, target: 79, avgScore: 84, homeClub: '', motto: '', bagHighlight: '' },
  { id: 'jhm', name: 'JHM', role: '', pb: 86, target: 83, avgScore: 89, homeClub: '', motto: '', bagHighlight: '' },
  { id: 'jmh', name: 'JMH', role: '', pb: 94, target: 89, avgScore: 97, homeClub: '', motto: '', bagHighlight: '' },
  { id: 'csl', name: 'CSL', role: '', pb: 96, target: 90, avgScore: 99, homeClub: '', motto: '', bagHighlight: '' },
  { id: 'clt', name: 'CLT', role: '', pb: 99, target: 94, avgScore: 102, homeClub: '', motto: '', bagHighlight: '' },
  { id: 'lmz', name: 'LMZ', role: '', pb: 103, target: 98, avgScore: 106, homeClub: '', motto: '', bagHighlight: '' },
  { id: 'lj', name: 'LJ', role: '', pb: 108, target: 100, avgScore: 111, homeClub: '', motto: '', bagHighlight: '' },
];
const ids = members.map(m => m.id);
let seq = 0;
const round = (playerId, date, front9, back9, pars = 0, birdies = 0, course = 'Bukit Jalil', note = '') => ({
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
  note,
});

const find = (list, id) => list.find(m => m.id === id);

// 1. Score milestones: 破110 .. 破75 + 独孤求败 (<=72), PB rollout has no date, post-rollout gets card date,
// locked medals report exact remaining stroke gap.
const baseCards = clubCards(
  [
    round('jmh', '2026-12-20', 47, 48, 4, 1, 'Bukit Jalil', '差点老鹰'),
    round('jmh', '2026-12-27', 47, 42, 6, 2, 'KLGCC', '07:30 · 同组: JMH/ADX · 抓鹰'),
    round('adx', '2026-12-27', 45, 45, 5, 1, 'KLGCC', '07:30 · 同组: JMH/ADX'),
    round('lj', '2026-12-20', 50, 50, 2, 0, 'Bukit Jalil'),
    round('lj', '2026-12-27', 49, 50, 3, 1, 'Bukit Jalil'),
  ],
  [],
  [],
  ids,
  '2026-12-31',
);

const jmhHistory = { initialPb: 94, pars: 5, birdies: 2, claimedOn: '2026-12-25', eagle: false, holeInOne: true, rareClaimedOn: '2026-12-25' };
const jmhAll = careerMedals({ id: 'jmh', pb: 89 }, baseCards, jmhHistory, {
  members,
  historyMap: { jmh: jmhHistory, adx: { initialPb: 81, pars: 0, birdies: 0, claimedOn: null } },
  today: '2026-12-31',
});

// Score checks
assert.deepEqual(
  jmhAll.filter(m => m.kind === 'score' && m.unlocked).map(m => [m.title, m.source, m.date]),
  [
    ['初入江湖', 'pb', null],
    ['百杆破壁', 'pb', null],
    ['渐入佳境', 'pb', null],
    ['破九大侠', 'card', '2026-12-27'],
  ],
);
assert.equal(find(jmhAll, 'score-85').unlocked, false);
assert.match(find(jmhAll, 'score-85').progress, /还差 5 杆/);
assert.equal(find(jmhAll, 'score-72').rarity, 'mythic');

// 72 exact unlocks 独孤求败 (<=72)
const duguCards = clubCards([round('adx', '2027-01-03', 36, 36, 12, 3, 'KLGCC')], [], [], ids, '2027-01-10');
const adxDugu = careerMedals({ id: 'adx', pb: 72 }, duguCards, { initialPb: 81, pars: 0, birdies: 0, claimedOn: null }, { members, today: '2027-01-10' });
assert.equal(find(adxDugu, 'score-72').unlocked, true);
assert.equal(find(adxDugu, 'score-72').date, '2027-01-03');
assert.equal(find(adxDugu, 'pars-12').title, '十二重天');
assert.equal(find(adxDugu, 'pars-12').unlocked, true);

// 2. Birdies, Eagle (negation guard + card unlock), HIO (claim), Pars (special martial titles + progress)
assert.equal(find(jmhAll, 'birdies-1').title, '雏鸟展翅');
assert.equal(find(jmhAll, 'birdies-1').source, 'card');
assert.equal(find(jmhAll, 'birdies-2').title, '双燕齐飞');
assert.equal(find(jmhAll, 'birdies-2').source, 'claim');
assert.equal(find(jmhAll, 'birdies-eagle').unlocked, true);
assert.equal(find(jmhAll, 'birdies-eagle').source, 'card');
assert.equal(find(jmhAll, 'birdies-eagle').date, '2026-12-27'); // negated 2026-12-20 "差点老鹰" did NOT unlock it!
assert.equal(find(jmhAll, 'birdies-hio').unlocked, true);
assert.equal(find(jmhAll, 'birdies-hio').source, 'claim');
assert.equal(find(jmhAll, 'birdies-total-100').unlocked, false);
assert.match(find(jmhAll, 'birdies-total-100').progress, /已累计 3 鸟.*还差 97 鸟/);

assert.equal(find(jmhAll, 'pars-3').title, '三花聚顶');
assert.equal(find(jmhAll, 'pars-5').title, '五气朝元');
assert.equal(find(jmhAll, 'pars-5').source, 'claim');
assert.equal(find(jmhAll, 'pars-6').source, 'card');
assert.equal(find(jmhAll, 'pars-7').unlocked, false);
assert.match(find(jmhAll, 'pars-7').progress, /还差 1 个/);

// 3. Comeback & progress series: 突破自我, 脱胎换骨 (-5 PB), 绝地反击 (back9 5 less), 越级挑战 (beat PB 10+ lower), 一战封神 (PB + flight low)
assert.equal(find(jmhAll, 'comeback-pb').unlocked, true);
assert.equal(find(jmhAll, 'comeback-pb').date, '2026-12-27');
assert.equal(find(jmhAll, 'comeback-pb-5').unlocked, true); // 94 -> 89 = drop 5!
assert.equal(find(jmhAll, 'comeback-back9-5').unlocked, true); // 47 - 42 = 5!
assert.equal(find(jmhAll, 'comeback-back9-10').unlocked, false);
assert.equal(find(jmhAll, 'comeback-upset').unlocked, true); // jmh (PB 94) beat adx (PB 81), diff 13 >= 10!
assert.equal(find(jmhAll, 'comeback-upset').partner, 'ADX');
assert.equal(find(jmhAll, 'comeback-god-round').unlocked, true); // jmh refreshed PB AND shot 89 < 90 in verified flight!

// 4. Friendship series (ALL 7 core members -> other 6!): 江湖初见, 最佳拍档(10), 宿命对手(20), 老友记(30), 广结善缘(6/6), 武林盟主(beat 6/6)
const others = ids.filter(id => id !== 'jmh');
const friendshipRows = [];
// Beat each of the other 6 core members once across 6 dates
others.forEach((opp, idx) => {
  const day = `2026-0${idx + 1}-10`;
  const note = `07:30 · 同组: JMH/${opp.toUpperCase()}`;
  friendshipRows.push(round('jmh', day, 44, 44, 5, 1, 'Bukit Jalil', note));
  friendshipRows.push(round(opp, day, 46, 46, 3, 0, 'Bukit Jalil', note));
});
// Add 19 more verified games with ADX (total 20 with ADX) and span 4 consecutive weeks + 12 months
for (let i = 0; i < 19; i++) {
  const m = String((i % 12) + 1).padStart(2, '0');
  const d = String(12 + Math.floor(i / 12) * 7).padStart(2, '0');
  const day = `2026-${m}-${d}`;
  const note = `08:00 · 同组: JMH/ADX`;
  friendshipRows.push(round('jmh', day, 45, 45, 4, 1, 'Bukit Jalil', note));
  friendshipRows.push(round('adx', day, 42, 42, 8, 2, 'Bukit Jalil', note));
}
// 4 consecutive Monday weeks in Dec 2026 / Jan 2027
for (const day of ['2026-11-07', '2026-11-14', '2026-11-21', '2026-11-28']) {
  friendshipRows.push(round('jmh', day, 46, 46, 4, 0, 'Bukit Jalil'));
}

const fCards = clubCards(friendshipRows, [], [], ids, '2027-01-15');
const fMedals = careerMedals({ id: 'jmh', pb: 88 }, fCards, jmhHistory, { members, today: '2027-01-15' });
assert.equal(find(fMedals, 'friend-first').unlocked, true);
assert.equal(find(fMedals, 'friend-first').partner, 'ADX');
assert.equal(find(fMedals, 'friend-10').unlocked, true);
assert.equal(find(fMedals, 'friend-10').partner, 'ADX');
assert.equal(find(fMedals, 'friend-20').unlocked, true);
assert.equal(find(fMedals, 'friend-20').partner, 'ADX');
assert.equal(find(fMedals, 'friend-30').unlocked, false);
assert.match(find(fMedals, 'friend-30').progress, /还差 10 次/);
assert.equal(find(fMedals, 'friend-all-played').unlocked, true);
assert.equal(find(fMedals, 'friend-all-played').badge, '6/6');
assert.equal(find(fMedals, 'friend-master-all').unlocked, true);
assert.equal(find(fMedals, 'friend-master-all').rarity, 'mythic');

// 5. Persistence series: 初出茅庐(5), 勤学苦练(10), 铁杆球魂(4W), 四季常青已取消, 单赛季满 20/30/35/40 场
assert.equal(find(fMedals, 'persist-count-5').unlocked, true);
assert.equal(find(fMedals, 'persist-count-10').unlocked, true);
assert.equal(find(fMedals, 'persist-streak-4w').unlocked, true);
assert.equal(find(fMedals, 'persist-12m'), undefined);
// jmh played 6 + 19 + 4 = 29 rounds in 2026 season -> unlocks 20, still locked for 30/35/40
assert.equal(find(fMedals, 'persist-season-20').unlocked, true);
assert.equal(find(fMedals, 'persist-season-20').title, '铁血赛季');
assert.equal(find(fMedals, 'persist-season-20').year, 2026);
assert.equal(find(fMedals, 'persist-season-30').unlocked, false);
assert.match(find(fMedals, 'persist-season-30').progress, /2026 赛季 29\/30 场/);
assert.equal(find(fMedals, 'persist-season-35').title, '全年无休');
assert.equal(find(fMedals, 'persist-season-40').title, '高球劳模');

// Verify 30 / 35 / 40 unlock when reaching 40 rounds in a single season
const busy40Rows = Array.from({ length: 40 }, (_, i) => {
  const d = new Date(Date.UTC(2027, 0, 2 + i * 7)).toISOString().slice(0, 10);
  return round('adx', d, 42, 42, 8, 1, 'Bukit Jalil');
});
const busy40Cards = clubCards(busy40Rows, [], [], ids, '2027-12-20');
const busy40Medals = careerMedals({ id: 'adx', pb: 81 }, busy40Cards, { initialPb: 81, pars: 0, birdies: 0, claimedOn: null }, { members, today: '2027-12-20' });
for (const n of [20, 30, 35, 40]) {
  assert.equal(find(busy40Medals, `persist-season-${n}`).unlocked, true);
  assert.equal(find(busy40Medals, `persist-season-${n}`).year, 2027);
}

// 6. Season engine & Event series rollover:
// Season 2026 ends on 2026-12-26. Only 2027 opens on Friday.
assert.equal(seasonFinalsDate(2026), '2026-12-26');
assert.equal(seasonOpenerDate(2027), '2027-01-01');
assert.equal(seasonOpenerDate(2028), '2028-01-01');
assert.equal(seasonOfDate('2026-12-26'), 2026);
assert.equal(seasonOfDate('2026-12-27'), 2027);
assert.equal(seasonOfDate('2027-01-02'), 2027);
assert.equal(activeSeason('2026-12-25', new Set()), 2026);
assert.equal(activeSeason('2026-12-26', new Set([2026])), 2027);
assert.equal(activeSeason('2026-12-27', new Set()), 2027);
assert.match(seasonStatusTag({ today: '2026-12-25', defaultSat: '2027-01-02', mastersWeek: true, finalsRevealed: false, seasonRoundDates: [] }), /2026 赛季 · 收官总决赛/);
assert.match(seasonStatusTag({ today: '2026-12-26', defaultSat: '2027-01-02', mastersWeek: true, finalsRevealed: true, seasonRoundDates: [] }), /2026 赛季已收官.*2027 赛季/);
assert.doesNotMatch(seasonStatusTag({ today: '2026-12-28', defaultSat:'2027-01-02', scheduledDates:['2027-01-02'], mastersWeek:false,seasonRoundDates:[] }),/揭幕战/);
assert.match(seasonStatusTag({ today: '2026-12-28', scheduledDates:['2027-01-01','2027-01-02'], defaultSat: '2027-01-02', mastersWeek: false, finalsRevealed: true, seasonRoundDates: [] }), /2027 赛季 · 揭幕战 01-01/);
assert.match(seasonStatusTag({ today: '2027-01-02', defaultSat: '2027-01-02', mastersWeek: false, finalsRevealed: true, seasonRoundDates: ['2027-01-01'] }), /2027 赛季 · 已战 1 场/);

// Before 2026 finals concludes (today 2026-12-25): 2026 season awards are locked, NO 2027 finals targets yet
const midSeason2026 = careerMedals({ id: 'jmh', pb: 88 }, fCards, jmhHistory, { members, today: '2026-12-25' });
assert.equal(find(midSeason2026, 'event-annual-active-2026'), undefined);
assert.equal(find(midSeason2026, 'event-annual-active-locked').unlocked, false);
assert.match(find(midSeason2026, 'event-annual-active-locked').progress, /2026 赛季年终总决赛结束后/);
assert.equal(find(midSeason2026, 'event-masters-2027-part'), undefined);

// After 2026 finals concludes (today 2027-01-15): 2026 season awards settle on 2026-12-26 AND 2027 targets appear!
assert.equal(find(fMedals, 'event-annual-active-2026').unlocked, true);
assert.equal(find(fMedals, 'event-annual-active-2026').date, '2026-12-26');
assert.equal(find(fMedals, 'event-annual-active-locked').title, '2027 赛季出勤王');
assert.equal(find(fMedals, 'event-masters-2027-part').unlocked, false);
assert.equal(find(fMedals, 'event-masters-2027-ind').unlocked, false);
assert.equal(find(fMedals, 'event-masters-2027-team').unlocked, false);
// Un-won 2026 finals cards are archived away after season ends (no permanently locked 2026 cards!)
assert.equal(find(fMedals, 'event-masters-2026-ind'), undefined);

// 2026 Masters finals: partial cards stay sealed; full 6-card reveal awards 2026 winners permanently AND rolls out 2027 finals targets!
const finalsScores = [
  { memberId: 'adx', front9: 42, back9: 42, gross: 84, pars: 8, birdies: 1, bonusPoints: 0, note: '' }, // net 84
  { memberId: 'jhm', front9: 44, back9: 44, gross: 88, pars: 6, birdies: 1, bonusPoints: 0, note: '' }, // net 88
  { memberId: 'jmh', front9: 41, back9: 41, gross: 82, pars: 8, birdies: 2, bonusPoints: 0, note: '' }, // net 77 (indiv champ!)
  { memberId: 'csl', front9: 43, back9: 43, gross: 86, pars: 7, birdies: 1, bonusPoints: 0, note: '' }, // net 79 (team jmh+csl champ!)
  { memberId: 'clt', front9: 47, back9: 47, gross: 94, pars: 4, birdies: 0, bonusPoints: 0, note: '' }, // net 82
  { memberId: 'lmz', front9: 52, back9: 52, gross: 104, pars: 2, birdies: 0, bonusPoints: 0, note: '' }, // net 82
];
const partialMasters = careerMedals({ id: 'jmh', pb: 94 }, [], jmhHistory, {
  members,
  finals: finalsScores.slice(0, 5),
  today: '2026-12-26',
});
assert.equal(find(partialMasters, 'event-masters-2026-part').unlocked, false);
assert.equal(find(partialMasters, 'event-masters-2026-ind').unlocked, false);
assert.equal(find(partialMasters, 'event-masters-2027-part'), undefined);

const fullMasters = careerMedals({ id: 'jmh', pb: 82 }, [], jmhHistory, {
  members,
  finals: finalsScores,
  today: '2026-12-26',
});
// Winner JMH keeps all 3 unlocked 2026 finals cards AND gets 2027 finals target cards immediately
assert.equal(find(fullMasters, 'event-masters-2026-part').unlocked, true);
assert.equal(find(fullMasters, 'event-masters-2026-ind').unlocked, true);
assert.equal(find(fullMasters, 'event-masters-2026-team').unlocked, true);
assert.equal(find(fullMasters, 'event-masters-2026-team').partner, 'CSL');
assert.equal(find(fullMasters, 'event-masters-2027-part').unlocked, false);
assert.equal(find(fullMasters, 'event-masters-2027-ind').unlocked, false);
assert.equal(find(fullMasters, 'event-masters-2027-team').unlocked, false);

// Non-winner ADX keeps unlocked 2026 participant card, drops un-won 2026 champ cards, sees 2027 targets
const adxFullMasters = careerMedals({ id: 'adx', pb: 81 }, [], { initialPb: 81, pars: 0, birdies: 0, claimedOn: null }, {
  members,
  finals: finalsScores,
  today: '2026-12-26',
});
assert.equal(find(adxFullMasters, 'event-masters-2026-part').unlocked, true);
assert.equal(find(adxFullMasters, 'event-masters-2026-ind'), undefined);
assert.equal(find(adxFullMasters, 'event-masters-2026-team'), undefined);
assert.equal(find(adxFullMasters, 'event-masters-2027-ind').unlocked, false);

// 7. Artwork SVG checks across all 5 rarities, dual-player cards, and locked silhouettes
const artworkSamples = [
  find(fMedals, 'friend-first'),        // common + dual-player
  find(jmhAll, 'comeback-pb'),          // rare
  find(jmhAll, 'comeback-upset'),       // epic + dual-player
  find(jmhAll, 'birdies-eagle'),        // legendary
  find(fMedals, 'friend-master-all'),   // mythic
  find(jmhAll, 'score-85'),             // locked
];
for (const sample of artworkSamples) {
  const uri = artwork(sample);
  assert(uri.startsWith('data:image/svg+xml;charset=utf-8,'));
  const svg = decodeURIComponent(uri.slice('data:image/svg+xml;charset=utf-8,'.length));
  assert.match(svg, /<svg[^>]+width="1080" height="1440"/);
  assert.match(svg, new RegExp(sample.title));
  if (sample.partner) {
    assert.match(svg, new RegExp(`${sample.name} × ${sample.partner}`));
    assert.match(svg, /双人专属纪念卡/);
  }
}

// 8. SSR render checks for upgraded CareerHall and honors directory
assert.equal(medalTitle('score', 90), '破九大侠');
assert.equal(medalTitle('birdies', 1), '雏鸟展翅');
assert.equal(medalTitle('pars', 18), '十八罗汉');
assert.equal(medalDate(find(fullMasters, 'event-masters-2026-ind')), '赛事日 2026-12-26');

const hallHtml = render(CareerHall, { members, cards: baseCards, finals: [], today: '2026-12-25', user: null, onLogin: () => {} });
assert.match(hallHtml, /高尔夫武林榜/);
assert.match(hallHtml, /杆数突破/);
assert.match(hallHtml, /球友情谊/);
assert.match(hallHtml, /赛事限定/);
assert.match(hallHtml, /普通/);
assert.match(hallHtml, /神话/);

const homeHtml = render(ClubDirectory, { page:'trophies',user:null });
assert.match(homeHtml, /本月荣誉殿堂/);
assert.match(homeHtml, /生涯荣誉殿堂/);

// 9. Structured eagle & HIO encoding/decoding, 80-char Masters limit, flight preservation & auto-unlock
assert.equal(encodeEaglesInNote('07:30 · Tee 1 · 同组: JMH/ADX', 0), '07:30 · Tee 1 · 同组: JMH/ADX');
const taggedFlight = encodeScoreExtrasInNote('07:30 · Tee 1 · 同组: JMH/ADX', { eagles: 2, holeInOnes: 1 });
assert.equal(taggedFlight, '老鹰×2 · 一杆进洞×1 · 07:30 · Tee 1 · 同组: JMH/ADX');
assert.deepEqual(parseScoreExtrasFromNote(taggedFlight), { eagles: 2, holeInOnes: 1 });
assert.equal(stripScoreExtrasTags(taggedFlight), '07:30 · Tee 1 · 同组: JMH/ADX');
assert.equal(encodeScoreExtrasInNote(taggedFlight, { eagles: 1, holeInOnes: 0 }), '老鹰×1 · 07:30 · Tee 1 · 同组: JMH/ADX');
assert.equal(encodeScoreExtrasInNote(taggedFlight, { eagles: 0, holeInOnes: 0 }), '07:30 · Tee 1 · 同组: JMH/ADX');
const longTagged = encodeScoreExtrasInNote('A'.repeat(100), { eagles: 1, holeInOnes: 1 }, 80);
assert(longTagged.length <= 80);
assert.deepEqual(parseScoreExtrasFromNote(longTagged), { eagles: 1, holeInOnes: 1 });

const eagleCards = clubCards(
  [
    round('clt', '2026-12-27', 46, 45, 5, 1, 'KLGCC', encodeScoreExtrasInNote('07:30 · Tee 1 · 同组: CLT/ADX', { eagles: 1, holeInOnes: 1 })),
    round('adx', '2026-12-27', 43, 42, 7, 2, 'KLGCC', '07:30 · Tee 1 · 同组: CLT/ADX · 差点一杆进洞'),
    // Over-18 invalid sum should zero out structured extras cleanly
    round('lmz', '2026-12-27', 48, 48, 10, 7, 'KLGCC', encodeScoreExtrasInNote('超18洞校验', { eagles: 1, holeInOnes: 1 })),
  ],
  [],
  [],
  ids,
  '2026-12-31',
);
assert.equal(eagleCards.find(c => c.playerId === 'clt').eagles, 1);
assert.equal(eagleCards.find(c => c.playerId === 'clt').holeInOnes, 1);
assert.equal(eagleCards.find(c => c.playerId === 'clt').group, eagleCards.find(c => c.playerId === 'adx').group);
assert.equal(eagleCards.find(c => c.playerId === 'lmz').eagles, 0);
assert.equal(eagleCards.find(c => c.playerId === 'lmz').holeInOnes, 0);
const cltMedals = careerMedals({ id: 'clt', pb: 91 }, eagleCards, { initialPb: 99, pars: 0, birdies: 0, claimedOn: null }, { members, today: '2026-12-31' });
assert.equal(find(cltMedals, 'birdies-eagle').unlocked, true);
assert.equal(find(cltMedals, 'birdies-eagle').source, 'card');
assert.equal(find(cltMedals, 'birdies-eagle').detail, '单场 1 鹰');
assert.equal(find(cltMedals, 'birdies-hio').unlocked, true);
assert.equal(find(cltMedals, 'birdies-hio').source, 'card');
assert.equal(find(cltMedals, 'birdies-hio').detail, '单场 1 次一杆进洞');
const adxNegMedals = careerMedals({ id: 'adx', pb: 81 }, eagleCards, { initialPb: 81, pars: 0, birdies: 0, claimedOn: null }, { members, today: '2026-12-31' });
assert.equal(find(adxNegMedals, 'birdies-hio').unlocked, false);
const weekText = report(monday('2026-12-27'), eagleCards, monday('2026-12-27'));
assert.match(weekText, /抓鹰 1 只/);
assert.match(weekText, /一杆进洞 1 次/);

const finalsWithEagleAndHio = clubCards(
  [],
  [],
  ['adx', 'jhm', 'jmh', 'csl', 'clt', 'lmz'].map(memberId => ({
    memberId,
    front9: 42,
    back9: 42,
    pars: 6,
    birdies: 1,
    note: memberId === 'csl'
      ? encodeScoreExtrasInNote('第14洞五杆洞推进', { eagles: 1, holeInOnes: 1 }, 80)
      : '',
  })),
  ids,
  '2026-12-26',
);
const cslFinalsMedals = careerMedals({ id: 'csl', pb: 84 }, finalsWithEagleAndHio, { initialPb: 96, pars: 0, birdies: 0, claimedOn: null }, { members, today: '2026-12-26' });
assert.equal(find(cslFinalsMedals, 'birdies-eagle').unlocked, true);
assert.equal(find(cslFinalsMedals, 'birdies-eagle').date, '2026-12-26');
assert.equal(find(cslFinalsMedals, 'birdies-eagle').detail, '单场 1 鹰');
assert.equal(find(cslFinalsMedals, 'birdies-hio').unlocked, true);
assert.equal(find(cslFinalsMedals, 'birdies-hio').date, '2026-12-26');
assert.equal(find(cslFinalsMedals, 'birdies-hio').detail, '单场 1 次一杆进洞');

// LJ guest Masters card enters LJ's career medals & triggers PB breakthrough when beating initialPb, while staying isolated from 6-player Masters duel
const finalsWithLjBreakPb = clubCards(
  [],
  [],
  [
    ...['adx', 'jhm', 'jmh', 'csl', 'clt', 'lmz'].map(memberId => ({
      memberId, front9: 45, back9: 45, pars: 4, birdies: 0, note: '',
    })),
    { memberId: 'lj', front9: 52, back9: 53, pars: 2, birdies: 0, note: '' },
  ],
  ids,
  '2026-12-26',
);
const ljFinalsMedals = careerMedals(
  { id: 'lj', pb: 105 },
  finalsWithLjBreakPb,
  { initialPb: 108, pars: 0, birdies: 0, claimedOn: null },
  { members, today: '2026-12-26', finals: ['adx', 'jhm', 'jmh', 'csl', 'clt', 'lmz', 'lj'].map(memberId => ({ memberId, front9: 52, back9: 53, pars: 2, birdies: 0 })) },
);
assert.equal(find(ljFinalsMedals, 'comeback-pb').unlocked, true);
assert.equal(find(ljFinalsMedals, 'comeback-pb').date, '2026-12-26');
assert.equal(find(ljFinalsMedals, 'comeback-pb').detail, '刷新至 105 杆');
assert.equal(find(ljFinalsMedals, 'score-110').unlocked, true);
assert.equal(find(ljFinalsMedals, 'friend-first').unlocked, false);

console.log('7-series martial medals, 5 rarities, dual-player cards, 7-member friendship, sealed finals, structured eagles/HIO & annual settlement passed.');
