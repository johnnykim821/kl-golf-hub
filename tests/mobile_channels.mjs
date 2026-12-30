// Check mobile defaults without a browser, tile requests or real accounts.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { build } from 'esbuild';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const { outputFiles } = await build({
  stdin: {
    contents: `
      export { route } from './src/utils/clubNavigation';
      export { NewsSection } from './src/components/NewsSection';
      export { RankingsSection } from './src/components/RankingsSection';
      export { CoursesSection } from './src/components/CoursesSection';
      export { GearStory } from './src/components/GearStory';
      export { GearEncyclopediaSection } from './src/components/GearEncyclopediaSection';
      export { BukitJalilSection } from './src/components/BukitJalilSection';
      export { GolfGameSection } from './src/components/GolfGameSection';
      export { default as courses } from './src/data/courses.json';
      export { default as home } from './src/data/bukitJalil.json';
      export { default as news } from './src/data/news.json';
      export { default as tours } from './src/data/rankings.json';
    `,
    resolveDir: process.cwd(),
  },
  bundle: true,
  write: false,
  platform: 'node',
  format: 'cjs',
  jsx: 'automatic',
  external: ['react', 'react/*', 'leaflet'],
  define: { 'import.meta.env': '{"BASE_URL":"/"}' },
});
const bundle = { exports: {} };
const req = createRequire(import.meta.url);
new Function('module', 'exports', 'require', outputFiles[0].text)(bundle, bundle.exports, (id) =>
  id === 'leaflet' ? {} : req(id),
);
const api = bundle.exports;
const render = (name, props = {}) => renderToStaticMarkup(createElement(api[name], props));
const news = render('NewsSection', {
  data: {
    ...api.news,
    items: Array.from({ length: 12 }, (_, id) => ({ ...api.news.items[0], id, titleZh: '消息' + id })),
  },
});
assert.match(news, /搜索新闻.*消息0.*消息7.*加载更多/s);
assert.doesNotMatch(news, /消息8|速报详情/);
const tours = render('RankingsSection', {
  data: api.tours,
  onOpenAuth() {},
  onNavigate() {},
});
assert.match(tours, /我的关注.*球员资料库.*观赛中心.*赛事频道.*PGA.*LPGA.*欧巡.*室内模拟.*世界排名.*赛程.*赛果/s);
assert.equal(tours.match(/>室内模拟</g)?.length,1);
const indoor = render('RankingsSection', { data:api.tours, indoor:true, onNavigate() {}, onOpenAuth() {} });
assert.match(indoor, /赛事频道.*aria-pressed="true"[^>]*>室内模拟.*世界排名.*GOLFZON.*TGL/s);
assert.doesNotMatch(indoor,/巡回赛内容|rankings-sec-live/);
assert.doesNotMatch(tours, /搜索世界排名|id="rankings-sec-standings"/);
const release = { titleZh: '样例', summaryZh: '摘要', detailsZh: ['第一段', '第二段', '第三段'],
  brand: 'Demo', categoryLabel: '分类', publishedAt: '2026-12-30', source: '来源站', url: 'https://example.org/' };
const story = render('GearStory', { item: release, photo: null, onClose() {} });
assert.match(story, /<dialog.*样例.*摘要.*装备详读.*第一段.*第二段.*第三段.*来源站.*查看原文/s);
assert.ok(story.includes('href="https://example.org/"'));
assert.doesNotMatch(render('GearStory', {
  item: { ...release, detailsZh: undefined, url: 'javascript:bad' }, photo: null, onClose() {},
}), /装备详读|查看原文|javascript:/);
const gear = render('GearEncyclopediaSection', { onOpenBag() {} });
assert.match(gear, /球具装备百科.*球友球包/s);
assert.match(
  render('GearEncyclopediaSection', { currentUser: { squadMemberId: 'adx' }, onOpenBag() {} }),
  /我的球包/,
);
assert.match(gear, /装备查询.*新品速递.*搜索装备.*筛选.*加载更多装备/s);
assert.doesNotMatch(gear, /gear-releases-section|全部品牌/);
assert.equal((gear.match(/技术详情/g) || []).length, 12);
const list = render('CoursesSection', { data: api.courses });
assert.match(list, /球场列表.*地图.*搜索球场/s);
assert.doesNotMatch(list, /18 洞平面图|地图样式/);
for (const c of api.courses.courses) {
  const { tab, courseId } = api.route('#course-' + c.id);
  assert.equal(tab, 'courses');
  assert.equal(courseId, c.id);
  const detail = render('CoursesSection', { data: api.courses, courseId });
  assert.match(detail, /球场攻略.*18 洞平面图/s);
  assert.doesNotMatch(detail, /搜索球场/);
}
const home = render('BukitJalilSection', { data: api.home });
assert.equal((home.match(/aria-label="第 \d+ 洞"/g) || []).length, 18);
assert.equal((home.match(/编辑球友笔记/g) || []).length, 1);
const game = render('GolfGameSection');
assert.match(game, /人物.*装备.*排行榜.*立即开球.*重新抽签/s);
assert.doesNotMatch(game, /选择开球球场|选择出战人物|当前主战装备库/);
console.log('Mobile channel defaults, pagination, all course routes and hole pickers passed.');
