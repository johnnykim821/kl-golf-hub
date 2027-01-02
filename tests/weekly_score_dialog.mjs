// Offline render checks for both weekly layouts. No login or backend requests.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { build } from 'esbuild';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const { outputFiles } = await build({
  stdin: {
    contents: `
      export { SquadSection } from './src/components/SquadSection';
      export { SquadBookingPanel } from './src/components/SquadBookingPanel';
      export { WeeklyScoreDialog } from './src/components/WeeklyScoreDialog';
      export { default as squad } from './src/data/squad.json';
    `, resolveDir: process.cwd(),
  },
  bundle: true, write: false, platform: 'node', format: 'cjs', jsx: 'automatic',
  external: ['react', 'react/*'], define: { 'import.meta.env': '{}' },
});
const bundle = { exports: {} };
new Function('module', 'exports', 'require', outputFiles[0].text)(
  bundle, bundle.exports, createRequire(import.meta.url),
);
const { SquadSection, SquadBookingPanel, WeeklyScoreDialog, squad } = bundle.exports;
const weekly = (currentUser) => renderToStaticMarkup(createElement(SquadBookingPanel, {
  members: squad.members, weeklyBookings: [], eventCheers: [], currentUser, storageMode: 'local', onScore() {},
}));
const now = Date.now;
try {
  for (const time of ['06:59','07:00','14:59', '15:00']) {
    Date.now = () => Date.parse('2027-01-02T' + time + ':00+08:00');
    const member = weekly({ squadMemberId: 'lmz' });
    assert.equal(member.includes('本周已完赛'), time === '15:00');
    assert.equal(member.includes('>快速录入<'),time>='07:00');
    assert.equal(weekly(null).includes('登录后快速录入'),time>='07:00');
    assert.doesNotMatch(weekly({squadMemberId:null}), /快速录入|修改成绩/);
    for (const page of [member, weekly(null), weekly({ squadMemberId: null })])
      assert.doesNotMatch(page, /完赛录成绩|登录后录入本场成绩|<dialog|squad-round-form/);
    const home = renderToStaticMarkup(createElement(SquadSection, {
      data: squad, currentUser: {squadMemberId:'lmz'}, storageMode:'local', page:'home',
      syncState: { memberStats:{}, claimedMemberIds:[], rounds:[], weeklyBookings:[] },
    }));
    assert.equal(home.split('<dialog')[0].match(/>录成绩</g)?.length, 1);
    assert.doesNotMatch(home,/完赛录成绩|查看战报|战绩中心|快速录入|修改成绩/);
  }
} finally { Date.now = now; }

for (const targets of [['lmz'], ['jmh', 'lmz']]) {
  const html = renderToStaticMarkup(createElement(WeeklyScoreDialog, {
    initial: { date: '2027-01-02', course: 'Demo Golf', note: '07:33 · Tee 1' },
    initialTarget: targets[0], targets,
  }));
  assert.match(html, /<dialog.*完赛录成绩/);
  assert.equal(html.includes('<select'), targets.length > 1);
  assert.equal(html.match(/<form/g)?.length, 1);
  assert.match(html, /2027-01-02.*Demo Golf.*name="front".*name="back".*name="pars".*name="birdies".*name="eagles".*name="holeInOnes".*07:33 · Tee 1.*取消.*保存成绩/);
}
console.log('Weekly launcher roles, layouts, prefill and dialog passed.');

const date='2027-01-02';
const slot={playDate:date,courseName:'Demo Golf',teeTime:'07:33',teeBox:'1',editStatus:'synced',
  signups:{},selectedPartners:['lmz','adx'],syncedPlayers:[]};
const card={id:'mine',playerId:'lmz',date,course:'demo golf',front9:41,back9:45,score:86,pars:6,birdies:1,
  putts:31,note:'老鹰×1 · 07:33 · Tee 1 · 同组: JMH/LMZ/ADX · 个人备注'};
const detail=(rounds,player='lmz',skip=false,booking=slot)=>renderToStaticMarkup(createElement(SquadSection, {
  data:squad, currentUser:{squadMemberId:player}, storageMode:'local', page:'booking', skippedSaturdays:skip?[date]:[],
  syncState:{memberStats:{},claimedMemberIds:[],rounds,weeklyBookings:[booking]},
}));
try {
  for (const [teeTime, start] of [
    ['06:45','06:45:00'],
    ['07:33','07:33:00'],
    ['13:40:25','13:40:25'],
    ['20:30','20:30:00'],
  ]) {
    const tee=Date.parse(date+'T'+start+'+08:00');
    const opens=Date.parse(date+'T07:00:00+08:00');
    Date.now=()=>opens-1;
    assert.doesNotMatch(detail([],'lmz',false,{...slot,teeTime}),/已完赛|快速录入/);
    Date.now=()=>opens;
    const started=detail([],'lmz',false,{...slot,teeTime});
    assert.match(started,/>快速录入</);
    assert.doesNotMatch(started,/已完赛/);
    Date.now=()=>tee+270*60_000-1;
    assert.doesNotMatch(detail([],'lmz',false,{...slot,teeTime}),/已完赛/);
    Date.now=()=>tee+270*60_000;
    assert.match(detail([],'lmz',false,{...slot,teeTime}),/已完赛.*快速录入/);
  }
  Date.now=()=>Date.parse(date+'T07:33:00+08:00');
  assert.match(detail([card]),/>快速录入 · 修改成绩</);
  assert.doesNotMatch(detail([],'clt'),/快速录入|修改成绩/);
  assert.doesNotMatch(detail([],'lmz',true),/快速录入|修改成绩/);
  assert.match(detail([],'lmz',false,{...slot,teeTime:'待定'}),/快速录入/);
  Date.now=()=>Date.parse('2027-01-03T10:00:00+08:00');
  assert.match(detail([]),/aria-haspopup="dialog".*快速录入/);
  assert.match(detail([card]),/已交卡 · 86 杆.*修改成绩/);
  assert.match(detail([{...card,note:''}]),/修改成绩/);
  assert.doesNotMatch(detail([card],'clt'),/快速录入|修改成绩|个人备注/);
  assert.doesNotMatch(detail([card],'lmz',true),/快速录入|修改成绩/);
  for(const other of [{playerId:'adx'},{date:'2027-01-01'},{course:'Another'},
    {note:'09:30 · Tee 1 · 同组: JMH/LMZ/ADX'},{note:'07:33 · Tee 10 · 同组: JMH/LMZ/ADX'},
    {note:'07:33 · Tee 1 · 同组: JMH/LMZ/CLT'}]) {
    assert.match(detail([{...card,...other}]),/>快速录入</);
  }
  const duplicate=detail([card,{...card,id:'duplicate'}]);
  assert.match(duplicate,/多张可能属于本场/);
  assert.doesNotMatch(duplicate,/快速录入|修改成绩/);
  const edit=renderToStaticMarkup(createElement(WeeklyScoreDialog,{
    initial:{date,course:'Demo Golf',note:'',fromBooking:true,saved:card},initialTarget:'lmz',targets:['lmz'],
  }));
  assert.match(edit,/修改成绩 · LMZ.*readOnly.*readOnly.*value="41".*value="45".*value="6".*个人备注.*更新成绩/);
} finally { Date.now=now; }
console.log('Finished booking: own card, tee, course, flight, duplicate handling and edit dialog passed.');
