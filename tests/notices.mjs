// Offline only. All events and scorecards are synthetic.
import assert from 'node:assert/strict';
import {build} from 'esbuild';
const { outputFiles } = await build({
  stdin: { contents: "export * from './src/utils/notices'; export {bookingCycle} from './src/utils/bookingDates';",
    resolveDir: process.cwd() },
  format:'esm',bundle:true,write:false,
});
const { acknowledge, changed, clubSignals, tourSignals, bookingCycle } =
  await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].text).toString('base64'));

const previous = {'news.quiz':'q1','news.bag':'b1','visit.news':'edition1'};
const seen = acknowledge({},previous);
assert.equal(changed(seen,previous,'news'),false);
const next = {...previous, 'news.quiz':'q2','visit.news':'edition2'};
const opened = acknowledge(seen,next,['visit.news']);
assert.equal(changed(opened,next,'visit.news'),false);
assert.equal(changed(opened,next,'news.quiz'),true);
assert.equal(changed(opened,next,'news.bag'),false);
assert.equal(changed(acknowledge(opened,next,['news.quiz']),next,'news'),false);
assert.equal(changed(acknowledge({},next),next,'news'),false);
assert.equal(acknowledge(seen,previous),seen);

const day = '2027-01-02';
const fixture = {playDate:day,courseName:'Demo',teeTime:'07:00',teeBox:'1',editStatus:'idle',selectedPartners:[],signups:{}};
const before=bookingCycle(Date.parse('2027-01-01T12:00:00+08:00'));
const after=bookingCycle(Date.parse(day+'T12:00:00+08:00'));
function signals(member, game=fixture, cycle=before, cards=[], skipped=[]) {
  return clubSignals(cycle,[game],skipped,cards,member);
}
assert.deepEqual(signals(null).tasks,[]);
assert.equal(signals('adx').tasks[0].label,'确认是否参加');
assert.equal(signals('adx',fixture,before,[],[day]).tasks.length,0);
assert.equal(signals('jmh').tasks[0].admin,true);
assert.equal(signals('adx',{...fixture,signups:{adx:{status:'in'}}}).tasks.length,0);
assert.equal(signals('adx',{...fixture,signups:{adx:{status:'out'}}}).tasks.length,0);
assert.equal(signals('adx',{...fixture,signups:{adx:{status:'maybe'}}}).tasks.length,1);
const locked = {...fixture,editStatus:'synced',selectedPartners:['adx']};
assert.equal(signals('adx',locked).tasks.length,0);
const tee=Date.parse(day+'T07:00:00+08:00');
assert.equal(signals('adx',locked,bookingCycle(tee-1)).tasks.length,0);
assert.equal(signals('adx',locked,bookingCycle(tee)).tasks[0].label,'提交成绩');
assert.equal(signals('adx',locked,bookingCycle(tee),[],[day]).tasks.length,0);
assert.equal(signals('adx',locked,bookingCycle(tee),[{date:day,course:'Demo',playerId:'adx',note:'07:00',group:''}]).tasks.length,0);
assert.equal(signals('adx',locked,after).tasks[0].label,'提交成绩');
assert.equal(signals('lj',locked,after).tasks.length,0);
assert.equal(signals('jmh',{...locked,manualOnly:true},after).tasks.length,0);
const card = {date:day,course:'Demo',playerId:'adx',group:'',note:'07:00',score:88};
assert.equal(signals('adx',locked,after,[card]).tasks.length,0);
assert.equal(signals('adx',locked,after,[{...card,note:'09:15'}]).tasks.length,1);
const changedTime={...locked,teeTime:'09:00'};
assert.equal(changed(signals('adx',locked).versions,signals('adx',changedTime).versions,'squad.booking'),true);
assert.equal(changed(signals('lj',locked).versions,signals('lj',changedTime).versions,'squad.booking'),false);
const extra = bookingCycle(before.now,[{date:'2027-01-03',status:'uncertain',title:'Demo'}]);
assert.equal(signals('jmh',locked,extra).tasks[0].label,'核实订场结果');
assert.equal(signals('lj',locked,extra).tasks.length,0);
assert.equal(signals('adx',locked,extra).tasks.length,0);

const event = {id:'demo',state:'LIVE',activeRound:2,leaders:[]};
const versionOf = (board, updatedAt='now') => tourSignals({
  updatedAt,tours:[{id:'PGA',upcomingEvents:[],pastEvents:[],liveTournaments:[board]}],
  menWorldRanking:[],womenWorldRanking:[],
});
assert.deepEqual(versionOf(event),versionOf({...event,activeRound:3,leaders:[{total:'-5'}]},'later'));
assert.ok(changed(versionOf(event),versionOf({...event,activeRound:4}),'rankings.PGA'));
assert.ok(changed(versionOf(event),versionOf({...event,state:'FINAL'}),'rankings'));
console.log('Notice baselines, selective reading, RSVP, score, admin and tournament checks passed');
