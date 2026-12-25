// Structured eagle & hole-in-one counts encoded cleanly inside scorecard notes so
// existing Supabase RPC signatures remain 100% backward-compatible with zero migration risk.
const EAGLE_TAG = /(?:^|\s*·\s*)老鹰[×xX*](\d{1,2})(?=\s*·\s*|\s*$)/g;
const HIO_TAG = /(?:^|\s*·\s*)一杆进洞[×xX*](\d{1,2})(?=\s*·\s*|\s*$)/g;

export interface NoteScoreExtras {
  eagles: number;
  holeInOnes: number;
}

function parseTagCount(note: string | null | undefined, pattern: RegExp): number {
  if (!note) return 0;
  let match: RegExpExecArray | null;
  let count = 0;
  pattern.lastIndex = 0;
  while ((match = pattern.exec(note)) !== null) {
    const n = Number(match[1]);
    if (Number.isInteger(n) && n > 0 && n <= 18) {
      count = Math.max(count, n);
    }
  }
  return count;
}

export function parseEaglesFromNote(note?: string | null): number {
  return parseTagCount(note, EAGLE_TAG);
}

export function parseHoleInOnesFromNote(note?: string | null): number {
  return parseTagCount(note, HIO_TAG);
}

export function parseScoreExtrasFromNote(note?: string | null): NoteScoreExtras {
  return {
    eagles: parseEaglesFromNote(note),
    holeInOnes: parseHoleInOnesFromNote(note),
  };
}

export function stripScoreExtrasTags(note?: string | null): string {
  if (!note) return '';
  return note
    .replace(EAGLE_TAG, '')
    .replace(HIO_TAG, '')
    .replace(/^\s*·\s*/, '')
    .replace(/\s*·\s*$/, '')
    .replace(/\s*·\s*·\s*/g, ' · ')
    .trim();
}

export const stripEaglesTag = stripScoreExtrasTags;

export function encodeScoreExtrasInNote(
  note: string,
  extras: Partial<NoteScoreExtras>,
  maxLength?: number,
): string {
  const clean = stripScoreExtrasTags(note);
  const eagles = Number.isInteger(extras.eagles) && (extras.eagles ?? 0) > 0 ? Math.min(18, extras.eagles!) : 0;
  const holeInOnes = Number.isInteger(extras.holeInOnes) && (extras.holeInOnes ?? 0) > 0 ? Math.min(18, extras.holeInOnes!) : 0;
  const tags = [
    eagles > 0 ? `老鹰×${eagles}` : '',
    holeInOnes > 0 ? `一杆进洞×${holeInOnes}` : '',
  ].filter(Boolean);
  if (!tags.length) {
    return maxLength ? clean.slice(0, maxLength).trim() : clean;
  }
  const prefix = tags.join(' · ');
  if (!clean) {
    return maxLength ? prefix.slice(0, maxLength).trim() : prefix;
  }
  const combined = `${prefix} · ${clean}`;
  if (!maxLength || combined.length <= maxLength) return combined;
  const remain = maxLength - prefix.length - 3;
  if (remain <= 0) return prefix.slice(0, maxLength).trim();
  return `${prefix} · ${clean.slice(0, remain).trim()}`;
}

export function encodeEaglesInNote(note: string, eagles: number, maxLength?: number): string {
  return encodeScoreExtrasInNote(note, { eagles, holeInOnes: parseHoleInOnesFromNote(note) }, maxLength);
}
