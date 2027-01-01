export interface SortableGearItem {
  id: string;
  brand: string;
  name: string;
  year: number | null;
  releasedAt?: string;
  addedAt?: string;
  reference?: string;
}

export interface AutoAddedGearMeta {
  id: string;
  releasedAt?: string;
  addedAt?: string;
}

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
export const NEW_GEAR_WINDOW_DAYS = 60;

export function normalizeIsoDate(value?: string | null): string {
  if (!value) return '';
  const head = value.trim().slice(0, 10);
  return ISO_DATE_RE.test(head) ? head : '';
}

/**
 * Comparable YYYY-MM-DD key so products with an exact release date always sort
 * ahead of year-only catalog entries from the same year, and newer years/dates
 * always appear at the top.
 */
export function gearReleaseSortKey(item: Pick<SortableGearItem, 'year' | 'releasedAt'>): string {
  const released = normalizeIsoDate(item.releasedAt);
  if (released) return released;
  if (typeof item.year === 'number' && Number.isFinite(item.year) && item.year > 0) {
    return `${String(Math.trunc(item.year)).padStart(4, '0')}-00-00`;
  }
  return '0000-00-00';
}

export function compareGearNewest(a: SortableGearItem, b: SortableGearItem): number {
  const keyDiff = gearReleaseSortKey(b).localeCompare(gearReleaseSortKey(a));
  if (keyDiff !== 0) return keyDiff;

  const addedDiff = normalizeIsoDate(b.addedAt).localeCompare(normalizeIsoDate(a.addedAt));
  if (addedDiff !== 0) return addedDiff;

  const yearDiff = (b.year ?? 0) - (a.year ?? 0);
  if (yearDiff !== 0) return yearDiff;

  const refDiff = Number(Boolean(a.reference)) - Number(Boolean(b.reference));
  if (refDiff !== 0) return refDiff;

  return a.brand.localeCompare(b.brand) || a.name.localeCompare(b.name);
}

export function isWithinNewWindow(
  item: AutoAddedGearMeta,
  fallbackUpdatedAt?: string,
  nowMs = Date.now(),
  windowDays = NEW_GEAR_WINDOW_DAYS
): boolean {
  const dateStr =
    normalizeIsoDate(item.addedAt) ||
    normalizeIsoDate(item.releasedAt) ||
    normalizeIsoDate(fallbackUpdatedAt);
  if (!dateStr) return false;
  const ts = Date.parse(`${dateStr}T00:00:00+08:00`);
  if (!Number.isFinite(ts)) return false;
  const diffDays = (nowMs - ts) / 86_400_000;
  return diffDays >= -2 && diffDays <= windowDays;
}

export function computeUnreadGearIds(
  items: readonly AutoAddedGearMeta[],
  seenIds: ReadonlySet<string>,
  fallbackUpdatedAt?: string,
  nowMs = Date.now(),
  windowDays = NEW_GEAR_WINDOW_DAYS
): Set<string> {
  const unread = new Set<string>();
  for (const item of items) {
    if (!item?.id || seenIds.has(item.id)) continue;
    if (isWithinNewWindow(item, fallbackUpdatedAt, nowMs, windowDays)) {
      unread.add(item.id);
    }
  }
  return unread;
}

export function gearSeenStorageKey(accountId?: string | null): string {
  return `kl_gear_seen_items_v1:${accountId || 'guest'}`;
}

export function loadSeenGearIds(accountId?: string | null): Set<string> {
  try {
    const raw = localStorage.getItem(gearSeenStorageKey(accountId));
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return new Set(parsed.filter((v): v is string => typeof v === 'string' && v.length > 0));
    }
  } catch {
    // Private browsing or blocked storage: fall back to in-memory set.
  }
  return new Set();
}

export function saveSeenGearIds(accountId: string | null | undefined, seen: ReadonlySet<string>): void {
  try {
    localStorage.setItem(gearSeenStorageKey(accountId), JSON.stringify([...seen]));
  } catch {
    // Ignore storage quota / privacy restrictions.
  }
}
