// Structured eagle count encoded cleanly inside scorecard notes so existing
// Supabase RPC signatures remain 100% backward-compatible with zero migration risk.
const EAGLE_TAG = /(?:^|\s*·\s*)老鹰[×xX*](\d{1,2})(?=\s*·\s*|\s*$)/g;

export function parseEaglesFromNote(note?: string | null): number {
  if (!note) return 0;
  let match: RegExpExecArray | null;
  let count = 0;
  EAGLE_TAG.lastIndex = 0;
  while ((match = EAGLE_TAG.exec(note)) !== null) {
    const n = Number(match[1]);
    if (Number.isInteger(n) && n > 0 && n <= 18) {
      count = Math.max(count, n);
    }
  }
  return count;
}

export function stripEaglesTag(note?: string | null): string {
  if (!note) return '';
  return note
    .replace(EAGLE_TAG, '')
    .replace(/^\s*·\s*/, '')
    .replace(/\s*·\s*$/, '')
    .replace(/\s*·\s*·\s*/g, ' · ')
    .trim();
}

export function encodeEaglesInNote(note: string, eagles: number, maxLength?: number): string {
  const clean = stripEaglesTag(note);
  const count = Number.isInteger(eagles) && eagles > 0 ? Math.min(18, eagles) : 0;
  if (!count) {
    return maxLength ? clean.slice(0, maxLength).trim() : clean;
  }
  const tag = `老鹰×${count}`;
  if (!clean) return tag;
  const combined = `${tag} · ${clean}`;
  if (!maxLength || combined.length <= maxLength) return combined;
  const remain = maxLength - tag.length - 3;
  if (remain <= 0) return tag;
  return `${tag} · ${clean.slice(0, remain).trim()}`;
}
