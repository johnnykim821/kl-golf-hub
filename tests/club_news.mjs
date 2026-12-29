// Synthetic records only. No account, network or storage needed.
import assert from 'node:assert/strict';
import { build } from 'esbuild';
const {outputFiles} = await build({
  stdin:{contents:`
    export * from './src/utils/clubNews';
    export {clubCards} from './src/utils/club';
    export {bookingCycle} from './src/utils/bookingDates';
  `,resolveDir:process.cwd()},
  bundle:true,format:'esm',write:false,
});
const {clubNews,recentMedals,clubCards,bookingCycle} = await import('data:text/javascript;base64,'+
  Buffer.from(outputFiles[0].text).toString('base64'));
const ids=['adx','jhm','jmh','clt','csl','lmz'];
const members=ids.map(id=>({id,pb:110}));
const cycle=(day, extras=[])=>bookingCycle(Date.parse(day+'T16:00:00+08:00'),extras);
const sat='2027-01-02';
const fri='2027-01-01';
const jan={playDate:sat,courseName:'Demo',teeTime:'07:30',teeBox:'1',signups:{clt:{status:'out',note:'private'}},
  selectedPartners:['adx','jhm'],editStatus:'synced',bookingId:'hidden-ref'};
const game={id:'x',title:'新赛季揭幕战',date:fri,status:'booked',teeTime:'07:45'};
const base={cycle:cycle('2026-12-28',[game]),bookings:[jan],skipped:[],members,cards:[]};
const get=(change={})=>clubNews({...base,...change});
const txt=(change={})=>JSON.stringify(get(change));
const atTime = time => txt({cycle:bookingCycle(Date.parse(time+'+08:00'),[game])});
assert.match(atTime(fri+'T12:14'),/新赛季揭幕战/);
assert.doesNotMatch(atTime(fri+'T12:15'),/新赛季揭幕战/);
assert.match(atTime(sat+'T11:59'),/照常下场/);
assert.doesNotMatch(atTime(sat+'T12:00'),/照常下场/);
assert.match(txt(), /本周五临时加场.*新赛季揭幕战.*07:45.*本周六照常下场.*07:30.*CLT 这场请假/);
assert.doesNotMatch(txt(),/private|hidden-ref|又请假/);
assert.match(txt({skipped:[sat]}),/本周五临时加场.*本周六休战/);
assert.doesNotMatch(txt({skipped:[sat]}),/07:30|照常|请假/);
assert.doesNotMatch(txt({bookings:[]}),/照常|请假/);
assert.match(txt({cycle:cycle('2026-12-30',[{...game,status:'failed'}])}),/抢位未成功/);
assert.doesNotMatch(txt({cycle:cycle('2026-12-30',[{...game,status:'failed'}])}),/07:45/);
assert.match(txt({cycle:cycle('2027-01-04'),bookings:[jan,{...jan,playDate:'2027-01-09'}]}),/CLT 又请假/);
assert.doesNotMatch(txt({bookings:[{...jan,signups:{clt:{status:'maybe'}}}]}),/请假/);
const row=(id,score,note='private')=>({id,playerId:id,date:sat,course:'Demo',front9:44,back9:score-44,score,pars:3,birdies:1,note});
const rows=[row('jmh',88),row('adx',90),row('jhm',94)];
const cardsFor=list=>clubCards(list,[jan],[],ids,sat);
const match=list=>get({cycle:cycle(sat),cards:cardsFor(list)}).filter(n=>n.kind==='result');
assert.equal(match(rows.slice(0,2)).length,0);
assert.equal(match([...rows,rows[0]]).length,0);
assert.equal(match([...rows.slice(0,2),row('jhm',89,'09:00 · Tee 1')]).length,0);
assert.equal(match([row('csl',80),row('clt',82)]).length,0);
assert.match(match(rows)[0].title,/JMH 以 2 杆优势战胜 ADX/);
assert.doesNotMatch(JSON.stringify(match(rows)),/private|hidden-ref/);
assert.match(match([row('jmh',90),...rows.slice(1)])[0].title,/并列最低杆/);
assert.match(match(ids.slice(0,3).map(id=>row(id,90)))[0].title,/握手言和/);
assert.equal(match([row('adx',88,'同组: ADX/CLT'),row('clt',89,'同组: CLT/ADX')]).length,1);
const finals=ids.map((memberId,i)=>({memberId,front9:42+i,back9:46+i,pars:3,birdies:1,note:'private'}));
assert.doesNotMatch(txt({finals:finals.slice(0,5)}), /冠军|private/);
assert.match(txt({finals}),/年终总决赛.*个人冠军.*团队冠军/);
const busyWeek=get({finals,medals:ids.map(id=>({id,kind:'medal',date:'2026-12-27'}))});
assert.deepEqual(busyWeek.slice(0,3).map(n=>n.kind),['extra','weekly','result']);
assert.equal(busyWeek.filter(n=>n.kind==='result').length,1);
assert.doesNotMatch(txt({finals}),/private|押注/);
const medals=recentMedals(members,cardsFor(rows),sat,[]);
assert.match(JSON.stringify(medals),/JMH 解锁.*破九大侠/);
assert.equal(recentMedals(members,cardsFor(rows),'2027-02-04',[]).length,0);
assert.doesNotMatch(JSON.stringify(recentMedals(members,[],sat,[])),/雏鸟展翅/);
assert.equal(recentMedals(members,[],sat,[],{members:{jmh:{initialPb:110,claimedOn:sat,birdies:1,pars:1}}}).some(m=>m.detail.includes('雏鸟展翅')),false);
const manualNews = txt({
  cycle: cycle('2026-12-28', [{ ...game, teeTime: '07:51' }]),
  bookings: [{ ...jan, playDate: fri, teeTime: '07:33', manualOnly: true, selectedPartners: ['jhm', 'adx', 'csl', 'lmz'], signups: {} }],
});
assert.match(manualNews, /07:33 开球/);
assert.doesNotMatch(manualNews, /07:51/);
assert.match(manualNews, /JHM、ADX、CSL、LMZ 已组队/);
assert.doesNotMatch(manualNews, /JMH、JHM/);
console.log('Schedule, skips, confirmed absences, complete flights, ties, finals privacy and medal dates passed.');
