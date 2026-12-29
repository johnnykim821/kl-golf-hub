import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {createRequire} from 'node:module';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
const {outputFiles} = await build({
  stdin: {resolveDir:process.cwd(), contents:`
    export * from './src/utils/clubExtras';
    export {GrowthArchive} from './src/components/GrowthArchive';
    export {WeeklyGameBoard} from './src/components/WeeklyGameBoard';
    export {FunPrediction} from './src/components/FunPrediction';
  `}, bundle:true, write:false, platform:'node',format:'cjs',jsx:'automatic',external:['react','react/*'],
});
const bundle = {exports:{}};
new Function('module','exports','require',outputFiles[0].text)(bundle,bundle.exports,createRequire(import.meta.url));
const {fixture,standings,GrowthArchive,WeeklyGameBoard,FunPrediction} = bundle.exports;
const render=(Component,props)=>renderToStaticMarkup(createElement(Component,props));
const day='2026-12-26';
const match=fixture(day,[]);
assert.equal(match.time,'07:33');
assert.equal(match.players.length,6);
const rows=match.players.map((playerId,i)=>({
  playerId,date:day,group:'masters',score:88+Math.floor(i/2),id:playerId,front9:43,back9:45+Math.floor(i/2),
  course:'Demo',birdies:1,pars:4,
}));
const picks=[{name:'a',me:true,pick:rows[1].playerId,total:88,day},{name:'b',me:false,pick:rows[0].playerId,total:89,day},
 {name:'c',me:false,pick:rows[2].playerId,total:89,day}];
for(let i=0;i<6;i++){
  assert.deepEqual(standings(day,rows.slice(0,i),[],picks),{board:[],detail:''});
}
const results=standings(day,rows,[],picks);
assert.deepEqual(results.board.map(p=>p.points),[5,4,2]);
assert.match(results.detail,/你本场获得 5 分/);
assert.equal(standings(day,[...rows,rows[0]],[],picks).board.length,0);
const regular='2027-01-02';
const bookings=[{playDate:regular,courseName:'Demo',editStatus:'synced',selectedPartners:['adx'],teeTime:'7:12'}];
assert.equal(fixture(regular,bookings).time,'07:12');
assert(!fixture(regular,[]).players.length);
const cards=['adx','jmh'].map((playerId,i)=>({...rows[i],id:'w'+i,date:regular,group:'slot|adx/jmh',playerId}));
const prediction=[{name:'a',pick:'adx',total:88,day:regular,me:true}];
assert.equal(standings(regular,cards,bookings,prediction).board[0].points,5);
assert.equal(standings(regular,[cards[0],{...cards[1],group:''}],bookings,prediction).board.length,0);
const player={id:'adx',pb:80,target:79};
const props={players:[player],cards:[...rows,...cards],awards:[],me:'adx',year:2027};
const year=render(GrowthArchive,{...props,mode:'year'});
assert.match(year,/2027 赛季/);
assert.match(year,/JMH/);
assert.doesNotMatch(year,/slot\||2026-12/);
assert.match(render(GrowthArchive,{...props,mode:'growth'}),/近2场杆数趋势图/);
assert.match(render(GrowthArchive,{...props,mode:'growth',cards:[]}),/暂无 18 洞/);
assert.match(render(GrowthArchive,{...props,mode:'year',cards:[]}),/暂无比赛记录/);
const locked=render(FunPrediction,{event:'比赛',deadline:match.time,players:match.players,canPlay:true,locked:true,board:results.board,saved:picks[0]});
assert.match(locked,/已封盘/);assert.match(locked,/我的预测/);
const week=render(WeeklyGameBoard,{weeks:[day],week:day,courses:[],holes:9,rows:[{score:35,name:'demo',toPar:-1,me:true}]});
assert.match(week,/demo.*35.*-1/);
console.log('Prediction scoring, sealed finals, tied scores, weekly rosters, annual data and growth render passed.');

const {martialProfile,practiceHub}=bundle.exports;
const art=martialProfile(player,[...rows,...cards],regular);
assert.equal(art.count,1);
assert.equal(art.pb,80);
assert.equal(art.stageNum,7);
assert.equal(martialProfile({...player,pb:79},[]).stageNum,8);
assert.match(year,/当前档案 PB 80 杆/);
assert.match(year,/距当前档案 PB 还差 8 杆/);
assert.doesNotMatch(year,/刷新生涯|生涯首次/);
const store = new Map();
Object.defineProperty(globalThis,'localStorage',{value:{getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)},configurable:true});
const user={id:'local',username:'demo'}, other={id:'second',username:'other'};
const cutoff=Date.parse(day+'T07:33:00+08:00');
const forecast={day,pick:'adx',total:82};
assert.equal(practiceHub(user,forecast,[],cutoff-1000).practice,true);
assert.equal(practiceHub(user,{...forecast,total:84},[],cutoff-1).picks.length,1);
assert.equal(practiceHub(other,undefined,[],cutoff-1).picks.length,0);
assert.equal(practiceHub(other,undefined,[],cutoff).picks[0].total,84);
assert.throws(()=>practiceHub(user,forecast,[],cutoff));
assert.throws(()=>practiceHub(null,forecast,[],cutoff-1));
const round={course:'klgcc',holes:9,total:41};
practiceHub(user,round,[],cutoff);
practiceHub(user,{...round,total:38},[],cutoff);
assert.equal(practiceHub(user,round,[],cutoff).games[0].total,38);
assert.equal(practiceHub(user,{...round,holes:18,total:78},[],cutoff).games.length,2);
assert.equal(practiceHub(user,round,[],cutoff+7*86400000).games.length,3);
console.log('Practice privacy, cutoff, weekly best and PB-based martial stages passed.');

const {predictionCalendar}=bundle.exports;
const friday='2027-01-01';
const extra={id:'demo',date:friday,title:'元旦加场',status:'booked',teeTime:'7:20'};
const slots=[...bookings,{...bookings[0],playDate:friday,teeTime:'07:20',selectedPartners:['clt']}];
const preset={extras:[extra],skipped:[]};
const time=Date.parse(friday+'T07:20:00+08:00');
const present=time-1000;
const list=(overrides={},history=[],now=present)=>predictionCalendar(now,{...preset,...overrides},slots,history).options;
assert.deepEqual(list().map(o=>o.day),[friday,regular]);
assert.deepEqual(list()[0].players,['jmh','clt']);
assert.equal(list()[0].time,'07:20');
assert.match(list()[0].label,/周五.*可预测.*元旦加场/);
assert.equal(list({},[],time)[0].day,regular);
assert.equal(list({},[],time)[1].locked,true);
assert.equal(list({skipped:[regular]},prediction).length,1);
assert.equal(list({skipped:[regular],extras:[]},prediction).length,0);
assert.equal(list({extras:[]},[{day:friday}])[0].day,regular);
assert.equal(list({extras:[{...extra,status:'failed'}]}).length,1);
for (const status of ['pending','scheduled','uncertain','running']) {
  assert(list({extras:[{...extra,status}]})[0].waiting);
}
assert.match(predictionCalendar(present,preset,[],[]).options[0].waiting,/等待阵容/);
assert.match(predictionCalendar(present,preset,slots,[],false).options[0].waiting,/升级/);
assert.equal(predictionCalendar(present,{extras:[],skipped:[]},[],[]).options[0].time,'');
assert.deepEqual(list({extras:[]},[{day:friday,title:extra.title}],time+4*86400000).map(o=>o.title),['周六球局','元旦加场']);
const tip={day:friday,pick:'clt',total:90};
const saturdayTip={day:regular,pick:'adx',total:85};
const predict=(entry,schedule=preset,at=present)=>practiceHub(user,entry,slots,at,schedule);
assert.throws(()=>predict(tip,{extras:[],skipped:[]}));
assert.throws(()=>predict(tip,preset,time));
assert.throws(()=>predict({...tip,pick:'adx'}));
assert.throws(()=>predict(saturdayTip,{...preset,skipped:[regular]}));
predict(tip); predict(saturdayTip);
assert.equal(predict({...tip,total:88}).picks.filter(p=>p.day===friday)[0].total,88);
assert.deepEqual(practiceHub(other,undefined,slots,time,preset).picks.filter(p=>p.day>=friday).map(p=>p.day),[friday]);
const extraCards=cards.map((c,i)=>({...c,playerId:i?'jmh':'clt',date:friday,group:'fri|clt/jmh'}));
assert.equal(standings(friday,[...cards,...extraCards],slots,[...prediction,{...prediction[0],day:friday,pick:'clt'}]).board[0].points,10);
const manualSlot = { playDate: friday, courseName: 'Demo', editStatus: 'synced', manualOnly: true, selectedPartners: ['jhm', 'adx', 'csl', 'lmz'], teeTime: '07:33' };
assert.deepEqual(fixture(friday, [manualSlot]).players, ['jhm', 'adx', 'csl', 'lmz']);
assert.equal(predictionCalendar(present, { extras: [{ ...extra, teeTime: '07:51' }], skipped: [] }, [manualSlot], []).options[0].time, '07:33');
assert.throws(() => practiceHub(user, { day: friday, pick: 'jmh', total: 88 }, [manualSlot], present, preset));
assert.equal(practiceHub(user, { day: friday, pick: 'jhm', total: 88 }, [manualSlot], present, preset).picks.filter(p => p.day === friday)[0].pick, 'jhm');
console.log('Dynamic rounds, separate lineups, missing dates, cancellations, tee times and monthly points passed.');
