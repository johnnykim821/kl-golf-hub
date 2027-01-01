// Offline tests for gear newest-release sorting and new-item red dot tracking.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { build } from 'esbuild';

const bundled = await build({
  entryPoints: ['src/utils/gearCatalogSort.ts'],
  bundle: true,
  write: false,
  format: 'esm',
  platform: 'node',
});
const { compareGearNewest, computeUnreadGearIds, gearReleaseSortKey } = await import(
  'data:text/javascript;base64,' + Buffer.from(bundled.outputFiles[0].contents).toString('base64')
);

// 1. Newest release date always wins over alphabetical brand order and year-only static entries.
const sample = [
  { id: 'static-2026-callaway', brand: 'Callaway', name: 'Callaway 2026', year: 2026 },
  { id: 'archive-null', brand: 'Bridgestone', name: 'Old Model', year: null, reference: 'https://example.com' },
  { id: 'static-2025-titleist', brand: 'Titleist', name: 'Titleist 2025', year: 2025 },
  { id: 'new-2026-odyssey', brand: 'Odyssey', name: 'Odyssey Dec 14', year: 2026, releasedAt: '2026-12-14', addedAt: '2027-01-01' },
  { id: 'new-2027-taylormade', brand: 'TaylorMade', name: 'TaylorMade Jan 28', year: 2027, releasedAt: '2027-01-28', addedAt: '2027-01-31' },
  { id: 'new-2026-cobra', brand: 'Cobra', name: 'Cobra Dec 17', year: 2026, releasedAt: '2026-12-17', addedAt: '2027-01-01' },
];
const sorted = [...sample].sort(compareGearNewest);
assert.deepEqual(
  sorted.map((x) => x.id),
  [
    'new-2027-taylormade',
    'new-2026-cobra',
    'new-2026-odyssey',
    'static-2026-callaway',
    'static-2025-titleist',
    'archive-null',
  ]
);
assert.equal(gearReleaseSortKey({ year: 2026 }), '2026-00-00');
assert.equal(gearReleaseSortKey({ year: 2026, releasedAt: '2026-12-17' }), '2026-12-17');
assert.equal(gearReleaseSortKey({ year: null }), '0000-00-00');

// 2. Unread red dots track recent auto-added items, clear once read, and reappear for next month's batch.
const now = Date.parse('2027-01-31T16:00:00+08:00');
const batch = [
  { id: 'old-expired', releasedAt: '2026-09-01', addedAt: '2026-09-30' },
  { id: 'dec-item', releasedAt: '2026-12-17', addedAt: '2027-01-01' },
  { id: 'jan-item', releasedAt: '2027-01-28', addedAt: '2027-01-31' },
];
const initialUnread = computeUnreadGearIds(batch, new Set(), '2027-01-31', now);
assert.deepEqual([...initialUnread].sort(), ['dec-item', 'jan-item']);

const afterReadingDec = computeUnreadGearIds(batch, new Set(['dec-item']), '2027-01-31', now);
assert.deepEqual([...afterReadingDec], ['jan-item']);

const afterReadingAll = computeUnreadGearIds(batch, new Set(['dec-item', 'jan-item']), '2027-01-31', now);
assert.equal(afterReadingAll.size, 0);

// 3. Verify real gearAutoAdded.json items carry valid ISO dates and rank at the very top of clubs & shoes.
const autoAdded = JSON.parse(fs.readFileSync('src/data/gearAutoAdded.json', 'utf-8'));
for (const sec of ['clubs', 'shafts', 'shoes', 'tech']) {
  for (const item of autoAdded[sec] || []) {
    assert.match(item.releasedAt, /^\d{4}-\d{2}-\d{2}$/, `${item.id} missing releasedAt`);
    assert.match(item.addedAt, /^\d{4}-\d{2}-\d{2}$/, `${item.id} missing addedAt`);
  }
}

const clubsBundle = await build({
  entryPoints: ['src/data/gearEncyclopediaClubs.ts'],
  bundle: true,
  write: false,
  format: 'esm',
  platform: 'node',
});
const { CLUB_PRODUCTS_2020_2026, CLUB_MODELS } = await import(
  'data:text/javascript;base64,' + Buffer.from(clubsBundle.outputFiles[0].contents).toString('base64')
);
const allClubsSorted = [...CLUB_PRODUCTS_2020_2026, ...autoAdded.clubs, ...CLUB_MODELS].sort(compareGearNewest);
assert.equal(allClubsSorted[0].id, 'cobra-3dp-x-irons');
assert.equal(allClubsSorted[1].id, 'odyssey-square-2-square-trtl-max-putter');

const shoesBundle = await build({
  entryPoints: ['src/data/gearEncyclopediaShoes.ts'],
  bundle: true,
  write: false,
  format: 'esm',
  platform: 'node',
});
const { SHOE_PRODUCTS_2020_2026 } = await import(
  'data:text/javascript;base64,' + Buffer.from(shoesBundle.outputFiles[0].contents).toString('base64')
);
const allShoesSorted = [...SHOE_PRODUCTS_2020_2026, ...autoAdded.shoes].sort(compareGearNewest);
assert.equal(allShoesSorted[0].id, 'ecco-biom-h6-golf-shoe');
assert.equal(allShoesSorted[1].id, 'payntr-sport-proto-sl-2027');

console.log('Gear newest-release sorting and new-item red dot tests passed');
