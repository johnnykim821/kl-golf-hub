// Offline checks. The model archive is intentionally independent of MSRP and equipment bag data.
import assert from 'node:assert/strict';
import { build } from 'esbuild';

const result = await build({
  entryPoints: ['src/data/gearEncyclopediaClubs.ts'], bundle: true, write: false,
  format: 'esm', platform: 'node',
});
const catalog = await import('data:text/javascript;base64,' + Buffer.from(result.outputFiles[0].contents).toString('base64'));
const { CLUB_BRAND_LIST, CLUB_CATEGORY_META, CLUB_MODELS, CLUB_PRODUCTS_2020_2026, clubSearch } = catalog;
const ids = new Set(CLUB_PRODUCTS_2020_2026.map(item => item.id));
const keys = new Set();
const brands = new Set();
assert.equal(new Set(CLUB_BRAND_LIST).size, CLUB_BRAND_LIST.length);
for (const model of CLUB_MODELS) {
  const {id, brand, category, name, year, reference, referenceLabel} = model;
  assert.ok(CLUB_BRAND_LIST.includes(brand), brand);
  assert.ok(category in CLUB_CATEGORY_META, id);
  assert.ok(name.trim() && name.trim() === name, id);
  assert.ok(year === null || (Number.isInteger(year) && year >= 1900 && year <= new Date().getFullYear()+1), id);
  assert.ok(!ids.has(id), id);
  const key = [brand, category, name.normalize('NFKC').toLowerCase().replace(/[.\s-]/g,''), year].join('|');
  assert.ok(!keys.has(key), key);
  keys.add(key);
  ids.add(id);
  brands.add(brand);
  const url = new URL(reference);
  assert.equal(url.protocol, 'https:');
  if (url.hostname === 'www.golfpartner.jp') assert.match(url.hash, /^#\d+$/);
  if (url.hostname === 'igolfvalueguide.com') assert.match(referenceLabel, /iGolf/);
  assert.ok(!('forgiveness' in model || 'launchPriceCny' in model));
}
const search = clubSearch([...CLUB_PRODUCTS_2020_2026, ...CLUB_MODELS]);
for (const [query,brand,category,model] of [
  ['Sub70 699 Pro v3','Sub 70','iron','699 Pro v3'],
  ['TourEdge C725','Tour Edge','driver','Exotics C725'],
  ['W/S D9','Wilson Staff','iron','D9'],
  ['威尔胜 Dynapower','Wilson Staff','driver','DYNAPWR Carbon'],
  ['Vice VGD01+','Vice Golf','driver','VGD01+'],
  ['Vice VGI02','Vice Golf','iron','VGI02'],
  ['bridge stone 241CB','Bridgestone','iron','241CB'],
  ['普利司通 242CB+','Bridgestone','iron','242CB+'],
  ['Fourteen RM alpha','Fourteen','wedge','RM-α'],
  ['三浦 TC202','Miura','iron','TC-202'],
  ['EPON AF507','EPON','iron','AF-507'],
  ['PRGR 01','PRGR','iron','01 IRON'],
]) {
  assert.ok(search(query).some(c=>c.brand===brand && c.category===category && c.name===model), query);
}
for (const [q,brand] of [['W/S','Wilson Staff'],['B','Bridgestone']]) {
  assert.deepEqual(new Set(search(q).map(c=>c.brand)), new Set([brand]));
}
assert.ok(search('P790').some(c=>c.brand==='TaylorMade'));
assert.ok(search('TC-202').every(c=>c.brand!=='Miura' || c.name.startsWith('TC-202')));
assert.ok(brands.size>=41);
for (const brand of ['Sub 70','Tour Edge','Wilson Staff','Vice Golf','Bridgestone','Fourteen','Miura']) {
  const categories = new Set(CLUB_MODELS.filter(c => c.brand === brand).map(c => c.category));
  assert.deepEqual(categories, new Set(Object.keys(CLUB_CATEGORY_META)), brand);
}
console.log('Verified', CLUB_MODELS.length, 'models across',brands.size,'new brands');
