// Run with node tests/masters_finals.mjs. All state is synthetic and all network access is blocked.
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { createRequire } from 'node:module';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

globalThis.fetch = () => { throw new Error('Unexpected network request'); };
const { outputFiles } = await build({
  stdin: {
    contents: `
      export * from './src/utils/mastersFinals';
      export { ScoreActions } from './src/components/FinalsBoard';
      export { MastersTournamentPanel } from './src/components/MastersTournamentPanel';
      export { upsertMastersScore, deleteMastersScore, getMyMastersScore } from './src/services/golfBackend';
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
const { ScoreActions, calculateFinals, FINAL_CONFIG, finalsReport, MastersTournamentPanel, squad,
  upsertMastersScore, deleteMastersScore, getMyMastersScore, publicCards } = bundle.exports;
const hcp = { adx: 0, jhm: 0, jmh: 5, csl: 7, clt: 12, lmz: 22 };
const ids = Object.keys(hcp);
assert.equal(FINAL_CONFIG.finalDate, '2026-12-26');
assert.deepEqual(FINAL_CONFIG.finalHandicaps, hcp);
assert.deepEqual(FINAL_CONFIG.teams.map((t) => t.members), [['adx','lmz'], ['clt','jhm'], ['jmh','csl']]);

function cards(nets, backs = []) {
  return ids.map((memberId, i) => {
    const back9 = backs[i] ?? 36;
    const gross = nets[i] + hcp[memberId];
    return { memberId, front9: gross - back9, back9, gross };
  });
}
const fixture = cards([63, 72, 73, 75, 76, 80]);
const guest = { memberId: 'lj', front9: 30, back9: 30, gross: 60 };
const board = calculateFinals(fixture);
assert.deepEqual(calculateFinals([...fixture].reverse().concat(guest)), board);
assert.deepEqual(board.teams.map((t) => t.total), [143, 148, 148]);
assert.deepEqual(board.teams.map((t) => t.rank), [1, 2, 2]);
assert.deepEqual(board.players.filter((p) => p.result === '免罚').map((p) => p.id), ['adx', 'lmz']);
assert.deepEqual(board.players.filter((p) => p.result === '受罚').map((p) => p.id), ['jmh', 'csl', 'clt']);
assert.equal(board.players[1].result, '安全');
assert.equal(board.complete, true);
assert.equal(board.allSubmitted, true);
assert.ok(board.explanations.length >= 3);
assert.match(board.explanations[0].detail, /ADX \+ LMZ.*143.*领先第 2 名.*5 杆.*自动免罚/);
assert.match(board.explanations[1].detail, /扣除免罚的 ADX、LMZ.*JHM.*安全过关.*JMH、CSL、CLT/);
assert.match(board.players.find((p) => p.id === 'lmz').reason, /团队第1免罚/);
assert.match(board.players.find((p) => p.id === 'jhm').reason, /余4人第1安全/);
assert.match(finalsReport(board), /免罚.*受罚 JMH、CSL、CLT/);
assert.match(finalsReport(board), /判定依据/);

// Every partial subset, including any number of non-ranking cards, stays provisional.
for (let mask = 0; mask < 63; mask++) {
  const subset = fixture.filter((_, i) => mask & (1 << i));
  const partial = calculateFinals([...subset, guest]);
  assert.equal(partial.complete, false);
  assert.equal(partial.allSubmitted, false);
  assert.deepEqual(partial.explanations, []);
  assert.ok(partial.players.every((p) => p.rank === null && p.reason === '' && p.tieNote === ''));
  assert.deepEqual(partial.players.map((p) => p.id), ids);
  assert.deepEqual(partial.teams.map((t) => t.id), FINAL_CONFIG.teams.map((t) => t.id));
  assert.equal(partial.players.filter((p) => p.result === '已交卡').length, subset.length);
  assert.ok(partial.players.every((p) => [p.front,p.back,p.gross,p.net].every((n) => n === null)));
  const masked = publicCards([...subset, guest]);
  assert.deepEqual(masked.scores, []);
  assert.deepEqual(calculateFinals(masked.scores, masked.submittedIds), partial);
  assert.doesNotMatch(finalsReport(partial), /后九|前九|净杆|总杆|合计|[0-9]+ 杆/);
  assert.doesNotMatch(finalsReport(partial), /#|暂榜|第[0-9]+名/);
  assert.ok(!partial.teams.some((t) => t.champion));
  for (const t of partial.teams) {
    assert.equal(t.total, null);
    assert.equal(t.back, null);
    assert.equal(t.backNet, null);
    assert.equal(t.frontNet, null);
    assert.equal(t.rank, null);
  }
  assert.doesNotMatch(finalsReport(partial).split('LJ')[0], /受罚|免罚|冠军/);
}
for (const front9 of [0, 24, 96, 32.5, null, NaN]) {
  assert.equal(calculateFinals([{...fixture[0], front9}, ...fixture.slice(1)]).complete, false);
}
assert.equal(calculateFinals([...fixture, fixture[0]]).complete, false);

// Team tie-breaker: total net -> back9 net (back9 - hcp/2) -> front9 net -> team handicap.
// clt+jhm (hcp 12) vs jmh+csl (hcp 12) both total 146, backNet 66, frontNet 80, handicap 12 -> genuine tie.
const teamTie = cards([76, 72, 73, 73, 74, 80], [36, 36, 35, 37, 36, 41]);
assert.match(calculateFinals(teamTie).summary, /团队榜首.*待裁定/);
teamTie[1].back9--;
teamTie[1].front9++;
assert.equal(calculateFinals(teamTie).teams[0].id, 'clt-jhm');
// adx+lmz (hcp 22) vs clt+jhm (hcp 12) tied on total (146), backNet (66), frontNet (80): lower team handicap wins.
const teamHcpTie = cards([66, 72, 75, 79, 74, 80], [36, 36, 36, 36, 36, 41]);
assert.equal(calculateFinals(teamHcpTie).teams[0].id, 'clt-jhm');

// Individual tie-breaker: net -> back9 net (half handicap, e.g. JMH 2.5) -> front9 net -> handicap.
// ADX (hcp 0, front 40, back 35 -> net 75, backNet 35) vs JMH (hcp 5, front 43, back 37 -> net 75, backNet 34.5): JMH wins.
const adxVsJmh = calculateFinals(cards([75, 78, 75, 79, 80, 81], [35, 38, 37, 40, 42, 46]));
assert.deepEqual(adxVsJmh.players.slice(0, 2).map((p) => p.id), ['jmh', 'adx']);
assert.equal(adxVsJmh.players[0].backNet, 34.5);
assert.equal(adxVsJmh.players[1].backNet, 35);
assert.equal(adxVsJmh.players[0].tieNote, '同净杆·后九净胜');
assert.match(adxVsJmh.explanations.map((e) => e.detail).join(' '), /34\.5.*35/);

// Tied on net (75), backNet (35), frontNet (40): ADX (hcp 0) beats CLT (hcp 12) on handicap.
const hcpTie = calculateFinals(cards([75, 78, 79, 80, 75, 82], [35, 38, 39, 40, 41, 46]));
assert.deepEqual(hcpTie.players.slice(0, 2).map((p) => p.id), ['adx', 'clt']);
assert.equal(hcpTie.players[0].backNet, 35);
assert.equal(hcpTie.players[1].backNet, 35);
assert.equal(hcpTie.players[0].frontNet, 40);
assert.equal(hcpTie.players[1].frontNet, 40);
assert.equal(hcpTie.players[0].tieNote, '同净杆·让杆数胜');
assert.match(hcpTie.explanations.map((e) => e.detail).join(' '), /比让杆数：ADX 让 0 < CLT 让 12/);

// Three-way net tie broken by half-handicap back9 net: clt (34-6=28) < csl (33-3.5=29.5) < jmh (34-2.5=31.5).
const individual = calculateFinals(cards([75, 78, 74, 74, 74, 79], [38, 38, 34, 33, 34, 40]));
assert.deepEqual(individual.players.slice(0, 3).map((p) => p.id), ['clt', 'csl', 'jmh']);
const cutoff = calculateFinals(cards([73, 73, 68, 70, 78, 79]));
assert.equal(cutoff.complete, false);
assert.deepEqual(cutoff.players.filter((p) => p.result === '待裁定').map((p) => p.id), ['adx','jhm']);
assert.match(cutoff.summary, /受罚分界同分/);
const top = calculateFinals(cards([68, 68, 73, 74, 79, 70]));
assert.match(top.summary, /个人冠军待裁定/);
assert.equal(top.complete, false);
const irrelevantTie = calculateFinals(cards([75, 75, 67, 68, 72, 81]));
assert.equal(irrelevantTie.complete, true);
assert.equal(irrelevantTie.players.filter((p) => p.result === '受罚').length, 3);

// 12-person dinner settlement: 6 competitors + 6 1-to-1 bettors -> 6 payers / 6 free, sealed until all 6 cards arrive.
const sampleBets = [
  { id: 'b1', eventId: 'masters-2026', bettorUserId: 'u1', bettorUsername: 'friend_a', bettorMemberId: null, targetMemberId: 'adx', joinDinner: true, note: '', updatedAt: '' },
  { id: 'b2', eventId: 'masters-2026', bettorUserId: 'u2', bettorUsername: 'friend_b', bettorMemberId: null, targetMemberId: 'jhm', joinDinner: true, note: '', updatedAt: '' },
  { id: 'b3', eventId: 'masters-2026', bettorUserId: 'u3', bettorUsername: 'friend_c', bettorMemberId: null, targetMemberId: 'jmh', joinDinner: true, note: '', updatedAt: '' },
  { id: 'b4', eventId: 'masters-2026', bettorUserId: 'u4', bettorUsername: 'friend_d', bettorMemberId: null, targetMemberId: 'csl', joinDinner: true, note: '', updatedAt: '' },
  { id: 'b5', eventId: 'masters-2026', bettorUserId: 'u5', bettorUsername: 'friend_e', bettorMemberId: null, targetMemberId: 'clt', joinDinner: true, note: '', updatedAt: '' },
  { id: 'b6', eventId: 'masters-2026', bettorUserId: 'u6', bettorUsername: 'lj_user', bettorMemberId: 'lj', targetMemberId: 'lmz', joinDinner: true, note: '', updatedAt: '' },
];
const partialWithBets = calculateFinals(fixture.slice(0, 5), [], sampleBets);
assert.equal(partialWithBets.dinner, null);
assert.ok(partialWithBets.players.every((p) => p.bettor === null));
const boardWithBets = calculateFinals(fixture, [], sampleBets);
assert.equal(boardWithBets.dinner.payerHeadcount, 6);
assert.equal(boardWithBets.dinner.freeHeadcount, 6);
assert.equal(boardWithBets.dinner.pendingHeadcount, 0);
assert.deepEqual(boardWithBets.dinner.payers.map((p) => `${p.playerId}:${p.bettor}`), [
  'jmh:@friend_c', 'csl:@friend_d', 'clt:@friend_e',
]);
assert.deepEqual(boardWithBets.dinner.free.map((p) => `${p.playerId}:${p.bettor}`), [
  'adx:@friend_a', 'jhm:@friend_b', 'lmz:LJ（@lj_user）',
]);
assert.match(finalsReport(boardWithBets), /买单（6人）：JMH \+ @friend_c、CSL \+ @friend_d、CLT \+ @friend_e/);
assert.match(finalsReport(boardWithBets), /免单（6人）：ADX \+ @friend_a、JHM \+ @friend_b、LMZ \+ LJ（@lj_user）/);

function render(scores, id, bets = []) {
  return renderToStaticMarkup(createElement(MastersTournamentPanel, {
    members: squad.members, mastersState: {
      eventId: 'masters-2026', scores, bets, signups: { lj: { status: 'in' } },
      config: { finalDate: '2026-12-25', finalHandicaps: { lmz: 1 }, teams: [] },
    }, currentUser: id ? {squadMemberId: id} : null, eventCheers: [],
  }));
}
const visitor = render([...fixture, guest]);
assert.match(visitor, /团队冠军 ADX \+ LMZ 免罚/);
assert.match(visitor, /LJ · 同场不排名.*总杆 60/);
assert.doesNotMatch(visitor, /<form|12\/25|匿名投票|敲定规则|双榜综合/);
assert.doesNotMatch(visitor, /登录后提交成绩/);
assert.match(visitor, /成绩已锁定/);
assert.doesNotMatch(render(fixture, 'lmz'), /修改成绩|提交成绩|删除成绩/);
assert.match(render(fixture, 'jmh'), /修改成绩/);
assert.match(render([], null), /登录后提交成绩/);
for (const viewer of ['jmh', 'lmz', 'lj']) {
  const page = render([], viewer);
  assert.match(page, /aria-haspopup="dialog"[^>]*>.*提交成绩/);
  assert.doesNotMatch(page, /<dialog|<form|录入球友|删除成绩/);
}
const waiting = render([...fixture.slice(1), guest], 'lmz');
assert.match(waiting, /交卡进度.*等待交齐.*已交卡 5\/6/);
assert.doesNotMatch(waiting, /名次|第[0-9]+名|暂榜|冠军免罚|净杆榜/);
assert.doesNotMatch(waiting, /总杆 60|后九净 [0-9]|前九净 [0-9]|<table|净杆和|<td/);
for (const viewer of ['jmh', 'lj', undefined]) {
  const privatePage = render([...fixture.slice(1), guest], viewer);
  assert.doesNotMatch(privatePage, /总杆 60|<table|<td/);
  assert.match(privatePage, /交齐前成绩保密/);
}
assert.match(waiting, /aria-haspopup="dialog"[^>]*>.*修改成绩/);
assert.doesNotMatch(waiting, /<dialog|<form|删除成绩/);
assert.match(render(cards([73, 73, 68, 70, 78, 79])), /待裁定.*名次/);
assert.match(visitor, /终榜.*为什么是这个结果 · 判定依据.*团队净杆榜.*个人净杆榜.*名次/);
assert.match(visitor, /团队第1免罚/);
assert.doesNotMatch(waiting, /为什么是这个结果|判定依据|团队第1免罚/);
const visitorWithBets = render([...fixture, guest], null, sampleBets);
assert.match(visitorWithBets, /晚饭买单结算.*共 12 人 · 买单 6 人 \/ 免单 6 人/);
assert.match(visitorWithBets, /买单组（6 人 · 共同付饭钱）.*JMH \+ @friend_c/);
assert.match(visitorWithBets, /免单组（6 人 · 本场免单）.*LMZ \+ LJ（@lj_user）/);
const waitingWithBets = render([...fixture.slice(1), guest], 'lmz', sampleBets);
assert.doesNotMatch(waitingWithBets, /晚饭买单结算|买单组|免单组/);

// A cancellation must be a separate button and cannot submit or delete a card.
for (const hasCard of [false, true]) {
  for (const conflict of [false, true]) {
    const calls = [];
    const actions = { hasCard, conflict, dirty: true, busy: false,
      onCancel: () => calls.push('cancel'), onDelete: () => calls.push('delete') };
    const [cancel, submit, remove] = ScoreActions(actions).props.children;
    assert.equal(cancel.props.type, 'button');
    assert.equal(cancel.props.disabled, false);
    assert.equal(submit.props.disabled, conflict);
    assert.equal(remove, null);
    cancel.props.onClick();
    assert.deepEqual(calls, ['cancel']);
    assert.ok(ScoreActions({ ...actions, busy: true }).props.children[0].props.disabled);
    assert.equal(ScoreActions({ ...actions, dirty: false }).props.children[0].props.disabled, false);
  }
}

// Exercise the app's existing local write/update/delete path without touching real accounts.
const memory = new Map([
  ['kl_golf_session_token_v2', 'fixture'],
  ['kl_golf_local_users_v2', JSON.stringify([{ id: 'fixture', squadMemberId: 'jmh' }])],
]);
globalThis.localStorage = { getItem: (k) => memory.get(k) ?? null, setItem: (k,v) => memory.set(k,v) };
const login = (member) => memory.set('kl_golf_local_users_v2', JSON.stringify([{ id: 'fixture', squadMemberId: member }]));
let state;
for (const row of [guest,...fixture.slice(0,5)]) {
  state = await upsertMastersScore({...row, targetMemberId: row.memberId});
  assert.deepEqual(state.scores, []);
}
assert.equal((await getMyMastersScore()).memberId, 'jmh');
await assert.rejects(upsertMastersScore({front9: 41, back9: 40, targetMemberId: 'adx'}));
await assert.rejects(deleteMastersScore('adx'));
login('adx');
await upsertMastersScore({front9: 42, back9: 40});
assert.equal((await getMyMastersScore()).gross, 82);
state = await deleteMastersScore();
assert.equal(state.submittedIds.includes('adx'), false);
assert.equal(await getMyMastersScore(), null);
await upsertMastersScore(fixture[0]);
login('lmz');
assert.equal(await getMyMastersScore(), null);
state = await upsertMastersScore(fixture[5]);
assert.deepEqual(calculateFinals(state.scores), board);
await assert.rejects(upsertMastersScore({front9: 40, back9: 40}));
await assert.rejects(deleteMastersScore());
await assert.rejects(upsertMastersScore({front9: 40, back9: 40, targetMemberId: 'jmh'}));
login('jmh');
await assert.rejects(deleteMastersScore('adx'));
state = await upsertMastersScore({front9: 49, back9: 43, targetMemberId: 'adx'});
assert.equal(state.scores.length, 7);
assert.notEqual(calculateFinals(state.scores).teams[0].id, 'adx-lmz');
console.log('Passed: sealed progress and reports for 63 partial fields, sixth-card reveal, correction permissions, standings.');
