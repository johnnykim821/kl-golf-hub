// Synthetic club rounds only. No credentials or external connections.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {build} from 'esbuild';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {readFileSync} from 'node:fs';
const {outputFiles}=await build({stdin:{contents:`
 export {summarize} from './src/utils/holeScores';
 export {SquadBookingPanel} from './src/components/SquadBookingPanel';
 export {bookingCycle} from './src/utils/bookingDates';
 export {coursePars,scoreCourses} from './src/utils/useHoleScores';
 export {HoleScoreDialog} from './src/components/WeeklyScoreDialog';
 export {HolePad} from './src/components/HolePad';
`,resolveDir:process.cwd()},bundle:true,write:false,platform:'node',format:'cjs',jsx:'automatic',
 external:['react','react/*'],define:{'import.meta.env':'{}'}});
const bundle={exports:{}};
new Function('module','exports','require',outputFiles[0].text)(bundle,bundle.exports,createRequire(import.meta.url));
const {summarize,SquadBookingPanel,bookingCycle,coursePars,scoreCourses,HolePad}=bundle.exports;
const pars=coursePars('Bukit Jalil');
// GolfCore and Number & Line agree on each hole, including the short 13th.
const bukitPar=[4,4,5,3,4,4,4,3,5, 4,5,4,3,4,4,3,5,4];
assert.deepEqual(pars,bukitPar);
assert.deepEqual(JSON.parse(readFileSync('src/data/bukitJalil.json','utf8')).holes.map(h=>[h.hole,h.par]),
  bukitPar.map((par,i)=>[i+1,par]));
const sql=readFileSync('supabase/upgrade_hole_scores.sql','utf8');
for(const name of [...scoreCourses,'Bukit Jalil']) {
  const layout=coursePars(name);
  assert.ok(sql.includes("when '"+name.toLowerCase()+"' then '"+layout.join('')+"'"));
  assert.equal(layout.length,18);
}
assert.equal(coursePars('unknown'),undefined);
const empty=Array(18).fill(null);
assert.deepEqual(summarize(pars,pars),{front:36,back:36,total:72,played:18,relative:0,pars:18,birdies:0,eagles:0,holeInOnes:0});
assert.equal(summarize(pars,pars.map(v=>v*2)).total,144);
assert.deepEqual(summarize(pars,[5,3,3,1,...empty.slice(4)]),{front:12,back:0,total:12,played:4,relative:-4,pars:0,birdies:1,eagles:1,holeInOnes:1});
for (const p of [3,4,5]){
  const index=pars.indexOf(p);
  for (const value of [p-3,p*2+1,1.5]) assert.throws(()=>summarize(pars,empty.with(index,value)));
  const pad=renderToStaticMarkup(createElement(HolePad,{pars,strokes:empty,startHole:index+1}));
  assert.equal((pad.match(/相对标准杆/g)||[]).length,p+3);
  assert.ok(pad.includes('相对标准杆-2') && pad.includes('相对标准杆+'+p));
}
const date='2027-01-02',course='Bukit Jalil';
const game={playDate:date,courseName:course,teeTime:'07:33',teeBox:'1',signups:{},editStatus:'synced',selectedPartners:['adx','lmz']};
const viewer={squadMemberId:null};
const live={pars,rows:[{player:'lmz',strokes:empty.with(0,5)}]};
const render=(time,cards=[],currentUser=viewer,booking=game)=>renderToStaticMarkup(createElement(SquadBookingPanel,{
  cycle:bookingCycle(Date.parse(date+'T'+time+'+08:00')),compact:true,open(){},members:[],weeklyBookings:[booking],
  eventCheers:[],storageMode:'local',currentUser,live,cards
}));
const cards=['jmh','adx','lmz'].map((playerId,i)=>({playerId,date,course,score:88+i,group:''}));
assert.match(render('06:59:59'),/球局详情/);
assert.doesNotMatch(render('06:59:59'),/查看成绩|1洞|进行中/);
assert.match(render('07:00'),/查看成绩.*可记分/);
assert.doesNotMatch(render('07:32'),/球局详情|进行中/);
assert.match(render('07:33',cards.slice(0,2)),/查看成绩.*进行中.*已交卡 2\/3.*88.*89.*\+1.*1洞/);
assert.doesNotMatch(render('07:33',cards.slice(0,2),null),/已交卡|>88<|1洞|>\+1</);
assert.match(render('07:34',cards),/已完赛.*已交卡 3\/3/);
assert.match(render('07:34',cards.slice(1),viewer,{...game,manualOnly:true}),/已完赛.*已交卡 2\/2/);
assert.match(render('07:34',[],viewer,{...game,selectedPartners:[]}),/进行中/);
assert.match(render('12:03',cards.slice(0,1)),/已完赛.*已交卡 1\/3/);
console.log('Relative strokes, totals, course parity, live visibility, confirmed rosters and deadlines passed.');

const detail=(id,booking=game)=>renderToStaticMarkup(createElement(SquadBookingPanel,{
  cycle:bookingCycle(Date.parse(date+'T07:00:00+08:00')),members:[],weeklyBookings:[booking],
  eventCheers:[],storageMode:'supabase',currentUser:{squadMemberId:id},live:{...live,strokes:empty},
  onScore(){},onSubmitHoles(){}
}));
assert.match(detail('jmh'),/>快速录入<.*本场成绩.*aria-label="JMH 暂无成绩 记分".*LMZ .*查看成绩/);
assert.match(detail('jmh',{...game,editStatus:'idle'}),/>快速录入<.*本场成绩.*aria-label="JMH 暂无成绩 记分"/);
assert.match(detail('adx'),/aria-label="ADX 暂无成绩 记分"/);
assert.doesNotMatch(detail('jmh',{...game,manualOnly:true}),/记分"|快速录入/);
assert.doesNotMatch(detail('clt'),/记分"|快速录入/);

assert.match(detail('jmh'), /aria-haspopup="dialog" aria-label="JMH .*我的逐洞记录 · JMH.*已记 0\/18 洞/);
assert.doesNotMatch(detail('jmh'), /<dialog|相对标准杆/);
assert.doesNotMatch(detail('clt'), /我的逐洞记录/);
assert.doesNotMatch(render('07:00',[],{squadMemberId:'jmh'}), /我的逐洞记录/);
const dialog=(strokes,pending=false,saved)=>renderToStaticMarkup(createElement(bundle.exports.HoleScoreDialog,{
  initial:{date,course,note:'',fromBooking:true,saved},holes:{pars,strokes,pending,startHole:1},player:'jmh',
}));
assert.match(dialog(empty),/<dialog.*逐洞记分 · JMH.*稍后继续/);
assert.doesNotMatch(dialog(empty),/提交逐洞成绩/);
assert.match(dialog(pars,true),/同步完成后可交卡.*<button type="button" disabled="".*提交逐洞成绩/);
assert.match(dialog(pars),/总杆 72.*提交逐洞成绩/);
assert.match(dialog(pars,false,{...cards[0],note:'',front9:44,back9:44}),/更新逐洞成绩/);
