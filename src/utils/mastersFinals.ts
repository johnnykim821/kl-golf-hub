import type { CoreMemberId, MastersConfig, MastersScoreEntry } from '../types';

type Competitor = Exclude<CoreMemberId, 'lj'>;

export const HANDICAPS = {
  adx: 0, jhm: 0, jmh: 5, csl: 7, clt: 12, lmz: 22,
} as const satisfies Record<Competitor, number>;
export const COMPETITORS = Object.keys(HANDICAPS) as Competitor[];
const PAIRS: [Competitor, Competitor][] = [['adx', 'lmz'], ['clt', 'jhm'], ['jmh', 'csl']];

// The final field and rules supersede all ballot results and earlier editable settings.
export const FINAL_CONFIG: MastersConfig = {
  finalDate: '2026-12-26',
  finalFormat: 'combo-dual',
  finalHandicaps: HANDICAPS,
  rulesLocked: true,
  teams: PAIRS.map(([a, b]) => ({
    id: a + '-' + b, name: [a, b].join(' + ').toUpperCase(), members: [a, b],
    teamHandicap: HANDICAPS[a] + HANDICAPS[b],
  })),
};

export function validNine(n: number) {
  return Number.isInteger(n) && n >= 25 && n <= 95;
}

// Until all six cards are valid, preserve roster order and never compute places.
function ranked<T>(rows: T[], allSubmitted: boolean, compare: (a: T, b: T) => number) {
  if (!allSubmitted) return rows.map((row) => ({ ...row, rank: null }));
  let rank = 0;
  return [...rows].sort(compare).map((row, i, sorted) => {
    if (!i || compare(row, sorted[i - 1]) !== 0) rank = i + 1;
    return { ...row, rank };
  });
}

export function calculateFinals(scores: MastersScoreEntry[]) {
  const rows = COMPETITORS.map((id) => {
    const cards = scores.filter((s) => s.memberId === id);
    const card = cards.length === 1 && validNine(cards[0].front9) && validNine(cards[0].back9)
      ? cards[0] : null;
    const gross = card ? card.front9 + card.back9 : null;
    return {
      id, handicap: HANDICAPS[id], front: card?.front9 ?? null, back: card?.back9 ?? null,
      gross, net: gross === null ? null : gross - HANDICAPS[id],
      result: card ? '已交卡' : cards.length ? '需核对' : '待交卡',
    };
  });
  const missing = rows.filter((p) => p.net === null);
  const allSubmitted = missing.length === 0;
  const players = ranked(rows, allSubmitted,
    (a, b) => a.net! - b.net! || a.back! - b.back! || a.handicap - b.handicap);
  const teams = ranked(FINAL_CONFIG.teams.map(({ id, name, members }) => {
    const [a, b] = members.map((member) => players.find((p) => p.id === member)!);
    const total = a.net !== null && b.net !== null ? a.net + b.net : null;
    const back = a.back !== null && b.back !== null ? a.back + b.back : null;
    return {
      id, names: name, members, total, back, champion: false,
      breakdown: total === null
        ? `${a.id.toUpperCase()} 让 ${a.handicap} · ${b.id.toUpperCase()} 让 ${b.handicap} · 已交卡 ${Number(a.net !== null) + Number(b.net !== null)}/2`
        : `${a.net} + ${b.net} · 后九合计 ${back}`,
    };
  }), allSubmitted, (a, b) => a.total! - b.total! || a.back! - b.back!);

  const board = { players, teams, allSubmitted, complete: false };
  if (!allSubmitted) {
    const names = missing.map((p) => p.id.toUpperCase()).join('、');
    return { ...board, summary: `已交卡 ${players.length - missing.length}/6 · 等待 ${names} 提交有效成绩。六人交齐后公布个人和团队排名。` };
  }
  if (teams[1].rank === 1) {
    return { ...board, summary: '团队榜首的净杆和与后九合计均相同，冠军及奖罚待裁定。' };
  }

  const winner = teams[0];
  winner.champion = true;
  for (const p of players) {
    if (winner.members.includes(p.id)) p.result = '免罚';
  }
  const eligible = players.filter((p) => !winner.members.includes(p.id));
  // Four eligible players. Only the first escapes the bottom three.
  const cutoffTie = eligible[0].rank === eligible[1].rank;
  const winnerTie = players[1].rank === 1;
  for (const p of eligible) {
    if (p.rank !== eligible[0].rank) p.result = '受罚';
    else p.result = cutoffTie ? '待裁定' : '安全';
  }
  const punished = eligible.filter((p) => p.result === '受罚').map((p) => p.id.toUpperCase());
  const summary = [
    winnerTie ? '个人冠军待裁定' : `个人冠军 ${players[0].id.toUpperCase()}`,
    `团队冠军 ${winner.names} 免罚`,
    punished.length ? `受罚 ${punished.join('、')}` : '',
    cutoffTie ? '受罚分界同分，其余名额待裁定' : '',
  ].filter(Boolean).join(' · ');
  return { ...board, summary, complete: !cutoffTie && !winnerTie };
}

export function finalsReport(board: ReturnType<typeof calculateFinals>) {
  const stage = !board.allSubmitted ? '交卡进度' : board.complete ? '终榜' : '待裁定';
  const place = (rank: number | null) => rank === null ? '' : `#${rank} `;
  const lines = [
    `Bukit Jalil Masters · ${FINAL_CONFIG.finalDate} · ${stage}`,
    board.summary, '', '团队净杆合计',
    ...board.teams.map((t) => `${place(t.rank)}${t.names} · ${t.total ?? '待交齐'}（${t.breakdown}）`),
    '', '个人净杆',
    ...board.players.map((p) => p.net === null
      ? `${p.id.toUpperCase()} · ${p.result}`
      : `${place(p.rank)}${p.id.toUpperCase()} · ${p.gross} − ${p.handicap} = ${p.net}（后九 ${p.back}）· ${p.result}`),
    '', 'LJ 同场，不计排名与奖罚。',
  ];
  return lines.join('\n');
}
