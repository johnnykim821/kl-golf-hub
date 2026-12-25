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
