// Synthetic rounds only. Run with node tests/club.mjs.
import assert from 'node:assert/strict';
import { build } from 'esbuild';
const { outputFiles } = await build({
  entryPoints: ['src/utils/club.ts'], bundle: true, format: 'esm', write: false,
});
const { archive, reportWeek, monday, shift, clubCards, duel, challenge, honors, report, mergeUnifiedRounds } =
  await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].text).toString('base64'));
const ids = ['adx','jhm','jmh','csl','clt','lmz'];
let n = 0;
const row = (playerId, date, front9, back9, note = '07:30 · Tee 1 · 同组: JMH/ADX · private') => ({
  id: String(++n), playerId, date, front9, back9, score: front9 + back9,
  pars: 4, birdies: 1, course: 'Demo', note,
});
const make = (rows, bookings = [], finals = []) => clubCards(rows, bookings, finals, ids, '2027-01-31');
const a = row('jmh','2026-12-19',48,46);
const b = row('adx',a.date,45,46);
const vs = cards => duel(cards,'jmh','adx');
for (const change of [{date:'2026-12-20'}, {course:'Other'}, {note:''}, {note:'07:31 · Tee 1 · 同组: ADX/JMH'}, {note:'同组: ADX/CSL'}]) {
  assert.equal(vs(make([a,{...b,...change}])).games.length,0);
}
assert.equal(vs(make([a,b,{...a,id:'duplicate'}])).games.length,0);
const booked = {playDate:a.date,courseName:'Demo',teeTime:'07:30',teeBox:'1',selectedPartners:['adx'],editStatus:'synced'};
assert.equal(vs(make([a,{...b,note:''}],[booked])).games.length,1);
assert.equal(vs(make([a,{...b,note:''}],[{...booked,editStatus:'pending'}])).games.length,0);
assert.equal(vs(make([a,{...b,note:'09:00'}],[booked])).games.length,0);
const manualBooked = {playDate:'2027-01-01',courseName:'Demo',teeTime:'07:33',teeBox:'1',manualOnly:true,selectedPartners:['jhm','adx'],editStatus:'synced'};
const manualCards = make([row('jhm','2027-01-01',42,43,''), row('adx','2027-01-01',44,44,'')],[manualBooked]);
assert.equal(duel(manualCards,'jhm','adx').games.length,1);
assert.equal(make([row('jmh','2027-01-01',40,40,'')],[manualBooked])[0].group,'');
assert.equal(make([{...a,score:1},{...a,date:'2026-11-31'},{...a,date:'2028-01-01'}]).length,0);
const latest = row('jmh','2027-01-02',46,41);
const rows = [latest, row('adx',latest.date,47,42),a,b];
const cards = make(rows);
const d = vs(cards);
assert.deepEqual([d.wins,d.losses,d.ties,d.margin,d.best,d.streak],[1,1,0,2.5,2,1]);
assert.equal(vs(make([a,{...a,playerId:'adx',id:'tie'}])).ties,1);
assert.equal(monday('2027-01-03'),'2026-12-28');
assert.equal(monday('2027-01-04'),'2027-01-04');
const week = monday(latest.date);
assert.equal(new Set(Array.from({length:6},(_,i)=>challenge(shift(week,i*7),[]).title)).size,6);
assert.deepEqual(challenge(week,cards).winners.sort(),['adx','jmh']);
assert.equal(challenge(week,cards).table[0].value,'少5杆');
assert.equal(challenge(week,[...cards,...cards]).table.length,2);
assert.equal(challenge('2026-12-21',make([row('jmh','2026-12-22',40,40)])).table.length,0);
const prizes = honors(cards,'2027-01');
assert(prizes.some(h=>h.title==='本月首次破90' && h.ids.includes('jmh')));
assert(!prizes.some(h=>h.title==='本月首次破100'||h.title==='稳定之星'));
assert.equal(prizes.find(h=>h.title==='捕鸟达人').ids.length,2);
assert.equal(prizes.find(h=>h.title==='进步之星').value,'7杆');
assert.doesNotMatch(report(week,cards,week),/揭幕战/);
assert.match(report(week,make([...rows,row('adx','2027-01-01',41,44)]),week),/2027 赛季.*揭幕战/);
assert.match(report(week,cards,week),/暂时领先/);
assert.doesNotMatch(report(week,cards,week),/private|07:30|同组/);
assert.match(report(week,make(rows.slice(1)),'2027-01-04'),/89 杆/);
assert.equal(report(week,[],week),'');
const finals = ids.map(memberId => ({memberId,front9:44,back9:43,pars:3,birdies:1}));
const overlap = row('jmh','2026-12-26',39,39);
for (let count=0;count<6;count++) assert.equal(make([overlap],[],finals.slice(0,count)).length,0);
assert.equal(make([overlap],[],finals).length,6);
assert.equal(vs(make([],[],finals)).ties,1);
assert.equal(reportWeek('#report-2026-12-28'),week);
assert.equal(reportWeek('#report-2026-12-29'),'');
assert.equal(reportWeek('#report-2026-99-99'),'');
assert.equal(reportWeek('#squad'),'');
assert(!archive(cards,week).awards.some(h => h.date === '2027-01-03'));
assert(archive(cards,'2027-01-04').awards.some(h => h.date === '2027-01-03' && h.ids.length === 2));
const comeback = make([row('adx',latest.date,50,38),row('jmh',latest.date,43,46)]);
assert.match(report(week,comeback,week),/前九落后 JMH 7 杆.*最终反超 1 杆/);
console.log('Club weekly archives, challenges, honors, sealed finals, flight identity and sharing passed.');

// Each month is independent of career PB. Never credit a single 79 with three awards.
const records = make([
  row('adx','2026-11-30',37,38),row('adx','2026-12-01',50,50),
  row('adx','2026-12-02',50,49),row('adx','2026-12-03',45,45),
  row('adx','2026-12-04',44,45),row('adx','2026-12-05',44,45),
  row('adx','2027-01-01',40,39),row('adx','2027-01-02',41,40),
]);
const achievements = month => honors(records,month).filter(h => h.title.includes('本月'));
assert.deepEqual(achievements('2026-12').filter(h => h.title.startsWith('本月首次')).map(h => h.date),
  ['2026-12-02','2026-12-04']);
assert.deepEqual(achievements('2026-12').filter(h => h.title==='刷新本月最佳').map(h => h.date),
  ['2026-12-02','2026-12-03','2026-12-04']);
assert.deepEqual(achievements('2027-01').map(h => h.title), ['本月首次破80']);
assert.match(report('2026-11-30',records,week), /刷新本月最佳/);
assert.doesNotMatch(report('2026-11-30',records,week), /刷新个人实战纪录/);
console.log('Monthly milestones, exact thresholds, ties and cross-year resets passed.');

// Unified rounds & LJ guest isolation on 2026 Masters Finals
const sevenIds = [...ids, 'lj'];
const sevenFinals = [...finals, { memberId: 'lj', front9: 66, back9: 65, pars: 0, birdies: 0, note: 'guest' }];
const ljDup = row('lj', '2026-12-26', 66, 65, '');
const extraFri = row('jmh', '2027-01-01', 45, 44, '');
const unifiedCards = clubCards([overlap, ljDup, extraFri], [], sevenFinals, sevenIds, '2027-01-31');
assert.equal(unifiedCards.filter(c => c.date === '2026-12-26').length, 7);
const ljFinalCard = unifiedCards.find(c => c.playerId === 'lj' && c.date === '2026-12-26');
assert.equal(ljFinalCard.score, 131);
assert.equal(ljFinalCard.group, '');
assert.equal(duel(unifiedCards, 'lj', 'jmh').games.length, 0);
assert.equal(duel(unifiedCards, 'adx', 'jmh').games.length, 1);
const merged = mergeUnifiedRounds([overlap, ljDup, extraFri], sevenFinals, sevenIds, '2027-01-31');
assert.equal(merged.rounds.length, 8);
assert.equal(merged.mastersIds.size, 7);
assert.equal(merged.mastersIds.has('masters-lj'), true);
assert.equal(merged.mastersIds.has(extraFri.id), false);
console.log('Unified rounds (extra + Masters + LJ guest isolation) passed.');
