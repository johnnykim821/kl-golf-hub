/** Offline verification for external-course extra rounds. Run with node tests/external_round.mjs. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { build } from 'esbuild';
import { createRequire } from 'node:module';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const { outputFiles } = await build({
  stdin: {
    contents: `
      export { externalProblem } from './src/utils/externalRound';
      export { ExternalRoundFields } from './src/components/ExternalRoundFields';
      export { ExtraRoundDialog } from './src/components/ExtraRoundDialog';
      export { ExtraStatus } from './src/components/ExtraRounds';
      export { coursePars, scoreCourses } from './src/utils/useHoleScores';
      export { default as courseDirectory } from './src/data/courses.json';
    `,
    resolveDir: process.cwd(),
  },
  bundle: true,
  write: false,
  platform: 'node',
  format: 'cjs',
  jsx: 'automatic',
  external: ['react', 'react/*'],
  define: { 'import.meta.env': '{}' },
});

const bundle = { exports: {} };
new Function('module', 'exports', 'require', outputFiles[0].text)(
  bundle,
  bundle.exports,
  createRequire(import.meta.url),
);

const {
  externalProblem,
  ExternalRoundFields,
  ExtraRoundDialog,
  ExtraStatus,
  coursePars,
  scoreCourses,
  courseDirectory,
} = bundle.exports;

const members = ['adx', 'jhm', 'jmh', 'csl', 'clt', 'lmz', 'lj'];
const awayNames = [
  ...scoreCourses.filter((name) => !name.startsWith('Bukit Jalil')),
  ...courseDirectory.courses
    .filter((c) => !['bukit-jalil', 'the-mines', 'klgcc'].includes(c.id))
    .map((c) => c.nameEn),
];
const awayCourses = awayNames.map((name) => ({ name, scoring: !!coursePars(name) }));

// 1. SQL whitelist parity: every away course in UI must exist in upgrade_external_round.sql
const extSql = readFileSync('supabase/upgrade_external_round.sql', 'utf8');
const holeSql = readFileSync('supabase/upgrade_hole_scores.sql', 'utf8');
assert.equal(awayNames.length, 12);
for (const name of awayNames) {
  assert(extSql.includes(`'${name}'`), `Missing away course in upgrade_external_round.sql: ${name}`);
}
assert.equal(Boolean(coursePars('The Mines Resort & Golf Club')), true);
assert.equal(Boolean(coursePars('Kuala Lumpur Golf & Country Club (West)')), true);
assert.equal(Boolean(coursePars('Kinrara Golf Club')), false);
assert(holeSql.includes("'the mines resort & golf club'"));
assert(holeSql.includes("'kuala lumpur golf & country club (west)'"));

// 2. Validation rules for default Bukit Jalil vs external courses
assert.equal(externalProblem({ course: '', time: '', tee: '1', players: [] }, awayNames, members), '');
assert.equal(
  externalProblem({ course: 'Unknown Club', time: '08:00', tee: '1', players: ['jmh'] }, awayNames, members),
  '请选择有效外场',
);
assert.equal(
  externalProblem(
    { course: 'The Mines Resort & Golf Club', time: '', tee: '1', players: ['jmh'] },
    awayNames,
    members,
  ),
  '请填写开球时间',
);
assert.equal(
  externalProblem(
    { course: 'The Mines Resort & Golf Club', time: '25:00', tee: '1', players: ['jmh'] },
    awayNames,
    members,
  ),
  '开球时间须为24小时制HH:mm',
);
assert.equal(
  externalProblem(
    { course: 'The Mines Resort & Golf Club', time: '08:00', tee: '9', players: ['jmh'] },
    awayNames,
    members,
  ),
  '发球台仅支持1号洞或10号洞',
);
assert.equal(
  externalProblem(
    { course: 'The Mines Resort & Golf Club', time: '08:00', tee: '1', players: [] },
    awayNames,
    members,
  ),
  '请至少选择1位参与球友',
);
assert.equal(
  externalProblem(
    { course: 'The Mines Resort & Golf Club', time: '08:00', tee: '1', players: ['adx', 'jhm', 'jmh', 'csl', 'clt'] },
    awayNames,
    members,
  ),
  '参与球友最多选择4位',
);
assert.equal(
  externalProblem(
    { course: 'The Mines Resort & Golf Club', time: '08:00', tee: '1', players: ['adx', 'adx'] },
    awayNames,
    members,
  ),
  '参与球友不能重复',
);
// Valid external round WITHOUT JMH (1..4 core members)
assert.equal(
  externalProblem(
    { course: 'The Mines Resort & Golf Club', time: '08:15', tee: '10', players: ['adx', 'jhm', 'csl', 'lmz'] },
    awayNames,
    members,
  ),
  '',
);

// 3. UI rendering: Bukit Jalil default preserves auto-booking completely untouched
const defaultFields = createElement(ExternalRoundFields, {
  draft: { course: '', time: '', tee: '1', players: [] },
  courses: awayCourses,
  members,
  disabled: false,
  onChange: () => {},
});
const defaultDialogHtml = renderToStaticMarkup(
  createElement(ExtraRoundDialog, {
    courseFields: defaultFields,
    external: false,
    date: '2027-01-08',
    title: '',
    auto: true,
    min: '2027-01-01',
    preview: '2027-01-04 23:58 预登录\n2027-01-05 00:00 开抢（吉隆坡时间）',
    late: false,
    problem: '',
    offline: false,
    busy: false,
    onDate: () => {},
    onTitle: () => {},
    onAuto: () => {},
    onDismiss: () => {},
    onConfirm: () => {},
  }),
);
assert.match(defaultDialogHtml, /Bukit Jalil（默认）/);
assert.match(defaultDialogHtml, /开启自动抢位/);
assert.match(defaultDialogHtml, /确认加场并抢位/);
assert.doesNotMatch(defaultDialogHtml, /创建外场球局|支持逐洞记分|不支持逐洞记分/);

// 4. UI rendering: selecting The Mines hides auto-booking and shows hole-scoring badge + fields
const minesFields = createElement(ExternalRoundFields, {
  draft: { course: 'The Mines Resort & Golf Club', time: '08:00', tee: '10', players: ['jhm', 'adx'] },
  courses: awayCourses,
  members,
  disabled: false,
  onChange: () => {},
});
const minesDialogHtml = renderToStaticMarkup(
  createElement(ExtraRoundDialog, {
    courseFields: minesFields,
    external: true,
    date: '2027-01-08',
    title: '矿湖约战',
    auto: false,
    min: '2027-01-01',
    preview: '2027-01-09 23:59 从首页下架',
    late: false,
    problem: '',
    offline: true,
    busy: false,
    onDate: () => {},
    onTitle: () => {},
    onAuto: () => {},
    onDismiss: () => {},
    onConfirm: () => {},
  }),
);
assert.match(minesDialogHtml, /仅网站登记/);
assert.match(minesDialogHtml, /支持逐洞记分/);
assert.match(minesDialogHtml, /开球时间/);
assert.match(minesDialogHtml, /1号洞.*10号洞/);
assert.match(minesDialogHtml, /已选 2\/4/);
assert.match(minesDialogHtml, /创建外场球局/);
assert.doesNotMatch(minesDialogHtml, /开启自动抢位|Mac 当前未在线|确认加场并抢位/);

// 5. UI rendering: non-scoring away course shows 不支持逐洞记分
const kinraraHtml = renderToStaticMarkup(
  createElement(ExternalRoundFields, {
    draft: { course: 'Kinrara Golf Club', time: '07:45', tee: '1', players: ['jmh'] },
    courses: awayCourses,
    members,
    disabled: false,
    onChange: () => {},
  }),
);
assert.match(kinraraHtml, /不支持逐洞记分/);

// 6. ExtraStatus renders external label and allows captain (only) to cancel
const externalStatusAdminHtml = renderToStaticMarkup(
  createElement(ExtraStatus, {
    game: { id: 'ext-1', date: '2027-01-08', title: '矿湖约战', status: 'manual', teeTime: '08:00', teeBox: '10' },
    external: true,
    manager: { busy: false, failed: false, data: { online: true, rounds: [] }, load: async () => {} },
    admin: true,
    flash: () => {},
  }),
);
assert.match(externalStatusAdminHtml, /外部订场 · 仅网站登记/);
assert.match(externalStatusAdminHtml, /取消加场/);
const externalStatusMemberHtml = renderToStaticMarkup(
  createElement(ExtraStatus, {
    game: { id: 'ext-1', date: '2027-01-08', title: '矿湖约战', status: 'manual', teeTime: '08:00', teeBox: '10' },
    external: true,
    manager: { busy: false, failed: false, data: { online: true, rounds: [] }, load: async () => {} },
    admin: false,
    flash: () => {},
  }),
);
assert.doesNotMatch(externalStatusMemberHtml, /取消加场/);

console.log('External-course extra round validation, SQL whitelist parity, Bukit Jalil isolation and UI passed.');
