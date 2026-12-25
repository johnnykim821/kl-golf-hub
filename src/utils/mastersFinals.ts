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

// Public state must never carry a partial card, even in the offline preview.
export function publicCards(scores: MastersScoreEntry[], submittedIds?: CoreMemberId[]) {
  const ids = (['lj', ...COMPETITORS] as CoreMemberId[]).filter((id) => {
    const cards = scores.filter((card) => card.memberId === id);
    return cards.length === 1 && validNine(cards[0].front9) && validNine(cards[0].back9);
  });
  const ready = COMPETITORS.every((id) => ids.includes(id));
  return {
    submittedIds: ready ? ids : (submittedIds ?? ids),
    scores: ready ? scores.filter((card) => ids.includes(card.memberId)) : [],
  };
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

export function calculateFinals(scores: MastersScoreEntry[], submittedIds: CoreMemberId[] = []) {
  const rows = COMPETITORS.map((id) => {
    const cards = scores.filter((s) => s.memberId === id);
    const card = cards.length === 1 && validNine(cards[0].front9) && validNine(cards[0].back9)
      ? cards[0] : null;
    const gross = card ? card.front9 + card.back9 : null;
    const halfHandicap = HANDICAPS[id] / 2;
    return {
      id, handicap: HANDICAPS[id], front: card?.front9 ?? null, back: card?.back9 ?? null,
      frontNet: card ? card.front9 - halfHandicap : null,
      backNet: card ? card.back9 - halfHandicap : null,
      gross, net: gross === null ? null : gross - HANDICAPS[id],
      result: card ? '已交卡' : cards.length ? '需核对' : submittedIds.includes(id) ? '已交卡' : '待交卡',
    };
  });
  const allSubmitted = rows.every((p) => p.net !== null);
  // Status IDs alone never release a board. Do not even compute team totals from partial cards.
  const visible = allSubmitted ? rows : rows.map((row) => ({
    ...row, front: null, back: null, frontNet: null, backNet: null, gross: null, net: null,
  }));
  const players = ranked(visible, allSubmitted,
    (a, b) =>
      a.net! - b.net! ||
      a.backNet! - b.backNet! ||
      a.frontNet! - b.frontNet! ||
      a.handicap - b.handicap);
  const teams = ranked(FINAL_CONFIG.teams.map(({ id, name, members }) => {
    const [a, b] = members.map((member) => players.find((p) => p.id === member)!);
    const total = a.net !== null && b.net !== null ? a.net + b.net : null;
    const back = a.back !== null && b.back !== null ? a.back + b.back : null;
    const frontNet = a.frontNet !== null && b.frontNet !== null ? a.frontNet + b.frontNet : null;
    const backNet = a.backNet !== null && b.backNet !== null ? a.backNet + b.backNet : null;
    const handicap = a.handicap + b.handicap;
    return {
      id, names: name, members, total, back, frontNet, backNet, handicap, champion: false,
      breakdown: total === null
        ? `${a.id.toUpperCase()} 让 ${a.handicap} · ${b.id.toUpperCase()} 让 ${b.handicap} · 已交卡 ${Number(a.result === '已交卡') + Number(b.result === '已交卡')}/2`
        : `${a.net} + ${b.net} · 后九净 ${backNet} · 前九净 ${frontNet}`,
    };
  }), allSubmitted, (a, b) =>
    a.total! - b.total! ||
    a.backNet! - b.backNet! ||
    a.frontNet! - b.frontNet! ||
    a.handicap - b.handicap);

  const board = { players, teams, allSubmitted, complete: false };
  if (!allSubmitted) {
    const missing = players.filter((p) => p.result !== '已交卡');
    const names = missing.map((p) => p.id.toUpperCase()).join('、');
    const progress = names ? `等待 ${names} 交卡。` : '请刷新核对成绩。';
    return { ...board, summary: `已交卡 ${players.length - missing.length}/6 · ${progress}交齐前成绩保密，六人交齐后一次公布成绩和排名。` };
  }
  if (teams[1].rank === 1) {
    return { ...board, summary: '团队榜首的净杆和、后九净杆、前九净杆与让杆合计均相同，冠军及奖罚待裁定。' };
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
  if (!board.allSubmitted) {
    return [
      `Bukit Jalil Masters · ${FINAL_CONFIG.finalDate} · 交卡进度`,
      board.summary,
      ...board.players.map((p) => `${p.id.toUpperCase()} · ${p.result}`),
    ].join('\n');
  }
  const stage = board.complete ? '终榜' : '待裁定';
  const place = (rank: number | null) => rank === null ? '' : `#${rank} `;
  const lines = [
    `Bukit Jalil Masters · ${FINAL_CONFIG.finalDate} · ${stage}`,
    board.summary, '', '团队净杆合计',
    ...board.teams.map((t) => `${place(t.rank)}${t.names} · ${t.total ?? '待交齐'}（${t.breakdown}）`),
    '', '个人净杆',
    ...board.players.map((p) => p.net === null
      ? `${p.id.toUpperCase()} · ${p.result}`
      : `${place(p.rank)}${p.id.toUpperCase()} · ${p.gross} − ${p.handicap} = ${p.net}（后九净 ${p.backNet} / 前九净 ${p.frontNet}）· ${p.result}`),
    '', 'LJ 同场，不计排名与奖罚。',
  ];
  return lines.join('\n');
}
