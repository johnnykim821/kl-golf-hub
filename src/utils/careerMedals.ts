import type { Card } from './club';

export type MedalKind = 'score' | 'pars' | 'birdies';
export type Claim = { pars: number; birdies: number };
export type History = Claim & { initialPb: number; claimedOn: string | null };
export type MedalBook = { me: string | null; members: Record<string, History> };
export type Medal = {
  kind: MedalKind;
  threshold: number;
  title: string;
  name: string;
  source: 'pb' | 'card' | 'claim';
  date: string | null;
  course?: string;
};

export const breaks = [100, 95, 90, 85, 80, 75, 70];
const counts = Array.from({ length: 18 }, (_, i) => i + 1);
export const series = [
  { kind: 'score', label: '总杆突破', levels: breaks },
  { kind: 'birdies', label: '单场抓鸟', levels: counts },
  { kind: 'pars', label: '单场保帕', levels: counts },
] as const;

export function medalTitle(kind: MedalKind, n: number) {
  if (kind === 'score') return '破' + n;
  if (kind === 'birdies') return n === 1 ? '首鸟' : '单场 ' + n + ' 鸟';
  return n === 1 ? '首帕' : '单场 ' + n + ' 帕';
}

// Only clubCards are eligible. They already exclude incomplete rounds,
// unrevealed finals, duplicates of the championship and invalid hole counts.
export function careerMedals(member: {id: string; pb: number}, cards: Card[], history?: History) {
  const name = member.id.toUpperCase();
  const rounds = cards
    .filter(c => c.playerId === member.id)
    .sort((a,b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
  const earned: Medal[] = [];
  for (const {kind, levels} of series) {
    for (const threshold of levels) {
      const medal = { kind, threshold, name, title: medalTitle(kind, threshold) };
      const card = rounds.find(r => kind === 'score' ? r.score < threshold : r[kind] >= threshold);
      if (kind === 'score') {
        // An existing PB is proof of the milestone, never proof of its date.
        if ((history?.initialPb ?? member.pb) < threshold || (!card && member.pb < threshold)) {
          earned.push({ ...medal, source: 'pb', date: null });
          continue;
        }
      } else if (history?.claimedOn && history[kind] >= threshold &&
                 (!card || card.date > history.claimedOn)) {
        earned.push({ ...medal, source: 'claim', date: history.claimedOn });
        continue;
      }
      if (card) earned.push({ ...medal, source: 'card', date: card.date, course: card.course });
    }
  }
  return earned;
}

export function medalDate(m: Medal) {
  return !m.date ? '' : (m.source === 'claim' ? '认领日 ' : '球卡日 ') + m.date;
}
