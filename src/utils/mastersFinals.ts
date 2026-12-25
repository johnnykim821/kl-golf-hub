import type { CoreMemberId, MastersBetEntry, MastersConfig, MastersScoreEntry } from '../types';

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

export interface FinalsExplanation {
  title: string;
  detail: string;
}

export interface DinnerPair {
  playerId: string;
  bettor: string | null;
  status: string;
  reason: string;
}

export interface DinnerSettlement {
  payers: DinnerPair[];
  free: DinnerPair[];
  pending: DinnerPair[];
  payerHeadcount: number;
  freeHeadcount: number;
  pendingHeadcount: number;
  hasBets: boolean;
}

function playerCode(id: string) {
  return id.toUpperCase();
}

function formatBettorName(bet?: MastersBetEntry): string | null {
  if (!bet) return null;
  return bet.bettorMemberId
    ? `${bet.bettorMemberId.toUpperCase()}（@${bet.bettorUsername}）`
    : `@${bet.bettorUsername}`;
}

function formatPairWithBettor(pair: { playerId: string; bettor: string | null }): string {
  const code = playerCode(pair.playerId);
  return pair.bettor ? `${code} + ${pair.bettor}` : code;
}

function countPairHeads(pairs: DinnerPair[]): number {
  return pairs.reduce((sum, p) => sum + 1 + (p.bettor ? 1 : 0), 0);
}

function describePlayerTieBreak(
  a: { id: string; net: number | null; back: number | null; front: number | null; backNet: number | null; frontNet: number | null; handicap: number },
  b: { id: string; net: number | null; back: number | null; front: number | null; backNet: number | null; frontNet: number | null; handicap: number },
): { short: string; detail: string } {
  const nameA = playerCode(a.id);
  const nameB = playerCode(b.id);
  if (a.backNet !== b.backNet) {
    return {
      short: '后九净胜',
      detail: `比后九净杆（后九 − 让杆一半）：${nameA} ${a.backNet}（${a.back} − ${a.handicap / 2}）< ${nameB} ${b.backNet}（${b.back} − ${b.handicap / 2}）`,
    };
  }
  if (a.frontNet !== b.frontNet) {
    return {
      short: '前九净胜',
      detail: `后九净杆同为 ${a.backNet}，比前九净杆：${nameA} ${a.frontNet}（${a.front} − ${a.handicap / 2}）< ${nameB} ${b.frontNet}（${b.front} − ${b.handicap / 2}）`,
    };
  }
  if (a.handicap !== b.handicap) {
    return {
      short: '让杆数胜',
      detail: `后九净杆（${a.backNet}）与前九净杆（${a.frontNet}）均相同，比让杆数：${nameA} 让 ${a.handicap} < ${nameB} 让 ${b.handicap}`,
    };
  }
  return {
    short: '全同并列',
    detail: `后九净杆（${a.backNet}）、前九净杆（${a.frontNet}）与让杆数（${a.handicap}）全部相同，并列排名`,
  };
}

function describeTeamTieBreak(
  a: { names: string; backNet: number | null; frontNet: number | null; handicap: number },
  b: { names: string; backNet: number | null; frontNet: number | null; handicap: number },
): { short: string; detail: string } {
  if (a.backNet !== b.backNet) {
    return {
      short: '后九净胜',
      detail: `比两人后九净杆合计：${a.names}（${a.backNet}）< ${b.names}（${b.backNet}）`,
    };
  }
  if (a.frontNet !== b.frontNet) {
    return {
      short: '前九净胜',
      detail: `后九净杆合计同为 ${a.backNet}，比前九净杆合计：${a.names}（${a.frontNet}）< ${b.names}（${b.frontNet}）`,
    };
  }
  if (a.handicap !== b.handicap) {
    return {
      short: '让杆数胜',
      detail: `后九净杆（${a.backNet}）与前九净杆（${a.frontNet}）均相同，比团队让杆合计：${a.names}（${a.handicap}）< ${b.names}（${b.handicap}）`,
    };
  }
  return {
    short: '全同并列',
    detail: `后九净杆（${a.backNet}）、前九净杆（${a.frontNet}）与团队让杆（${a.handicap}）全部相同，并列排名`,
  };
}

export function calculateFinals(
  scores: MastersScoreEntry[],
  submittedIds: CoreMemberId[] = [],
  bets: MastersBetEntry[] = [],
) {
  const betByTarget = new Map<CoreMemberId, MastersBetEntry>();
  for (const b of bets) {
    if (!betByTarget.has(b.targetMemberId)) betByTarget.set(b.targetMemberId, b);
  }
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
      reason: '',
      tieNote: '',
      bettor: null as string | null,
    };
  });
  const allSubmitted = rows.every((p) => p.net !== null);
  // Status IDs alone never release a board. Do not even compute team totals from partial cards.
  const visible = allSubmitted
    ? rows.map((row) => ({ ...row, bettor: formatBettorName(betByTarget.get(row.id)) }))
    : rows.map((row) => ({
        ...row, front: null, back: null, frontNet: null, backNet: null, gross: null, net: null, bettor: null,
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
      tieNote: '',
      breakdown: total === null
        ? `${a.id.toUpperCase()} 让 ${a.handicap} · ${b.id.toUpperCase()} 让 ${b.handicap} · 已交卡 ${Number(a.result === '已交卡') + Number(b.result === '已交卡')}/2`
        : `${playerCode(a.id)} ${a.net} + ${playerCode(b.id)} ${b.net} · 后九净 ${backNet} · 前九净 ${frontNet}`,
    };
  }), allSubmitted, (a, b) =>
    a.total! - b.total! ||
    a.backNet! - b.backNet! ||
    a.frontNet! - b.frontNet! ||
    a.handicap - b.handicap);

  const explanations: FinalsExplanation[] = [];
  const board = {
    players, teams, allSubmitted, complete: false, explanations,
    dinner: null as DinnerSettlement | null,
  };
  if (!allSubmitted) {
    const missing = players.filter((p) => p.result !== '已交卡');
    const names = missing.map((p) => p.id.toUpperCase()).join('、');
    const progress = names ? `等待 ${names} 交卡。` : '请刷新核对成绩。';
    return { ...board, summary: `已交卡 ${players.length - missing.length}/6 · ${progress}交齐前成绩保密，六人交齐后一次公布成绩和排名。` };
  }

  const buildDinner = (): DinnerSettlement => {
    const toPair = (p: (typeof players)[number]): DinnerPair => ({
      playerId: p.id, bettor: p.bettor, status: p.result, reason: p.reason,
    });
    const payers = players.filter((p) => p.result === '受罚').map(toPair);
    const free = players.filter((p) => p.result === '免罚' || p.result === '安全').map(toPair);
    const pending = players.filter((p) => p.result === '待裁定').map(toPair);
    return {
      payers,
      free,
      pending,
      payerHeadcount: countPairHeads(payers),
      freeHeadcount: countPairHeads(free),
      pendingHeadcount: countPairHeads(pending),
      hasBets: players.some((p) => p.bettor !== null),
    };
  };

  // Mark tie-break notes for any tied teams and players so everyone sees why tied rows are ordered this way.
  const tieNotes: string[] = [];
  for (let i = 0; i < teams.length - 1; i++) {
    if (teams[i].total === teams[i + 1].total) {
      const tb = describeTeamTieBreak(teams[i], teams[i + 1]);
      if (teams[i].rank === teams[i + 1].rank) {
        teams[i].tieNote = teams[i].tieNote || tb.short;
        teams[i + 1].tieNote = teams[i + 1].tieNote || tb.short;
      } else {
        teams[i].tieNote = teams[i].tieNote || `同分·${tb.short}`;
      }
      tieNotes.push(`团队同净杆和 ${teams[i].total}（${teams[i].names} vs ${teams[i + 1].names}）：${tb.detail}`);
    }
  }
  for (let i = 0; i < players.length - 1; i++) {
    if (players[i].net === players[i + 1].net) {
      const tb = describePlayerTieBreak(players[i], players[i + 1]);
      if (players[i].rank === players[i + 1].rank) {
        players[i].tieNote = players[i].tieNote || tb.short;
        players[i + 1].tieNote = players[i + 1].tieNote || tb.short;
      } else {
        players[i].tieNote = players[i].tieNote || `同净杆·${tb.short}`;
      }
      tieNotes.push(`个人同净杆 ${players[i].net}（${playerCode(players[i].id)} vs ${playerCode(players[i + 1].id)}）：${tb.detail}`);
    }
  }

  if (teams[1].rank === 1) {
    const tiedLeaders = teams.filter((t) => t.rank === 1).map((t) => t.names).join('、');
    for (const p of players) {
      p.result = '待裁定';
      p.reason = '待团队榜首裁定';
    }
    explanations.push({
      title: '① 团队冠军待裁定',
      detail: `${tiedLeaders} 团队净杆和（${teams[0].total}）、后九净杆（${teams[0].backNet}）、前九净杆（${teams[0].frontNet}）与团队让杆（${teams[0].handicap}）全部相同，需先现场裁定团队冠军，再确定免罚与受罚名单。`,
    });
    if (tieNotes.length) {
      explanations.push({ title: '② 同分比较明细', detail: tieNotes.join('；') + '。' });
    }
    return {
      ...board,
      dinner: buildDinner(),
      summary: '团队榜首的净杆和、后九净杆、前九净杆与让杆合计均相同，冠军及奖罚待裁定。',
    };
  }

  const winner = teams[0];
  winner.champion = true;
  const teamSecond = teams[1];
  const teamWinReason = winner.total === teamSecond.total
    ? `${winner.names} 与 ${teamSecond.names} 团队净杆和同为 ${winner.total}，${describeTeamTieBreak(winner, teamSecond).detail}，${winner.names} 夺得团队冠军，两人自动免罚。`
    : `${winner.names} 以团队净杆和 ${winner.total}（${winner.members.map((m) => {
        const p = players.find((x) => x.id === m)!;
        return `${playerCode(m)} ${p.net}`;
      }).join(' + ')}）排名第 1，领先第 2 名 ${teamSecond.names}（${teamSecond.total}）${teamSecond.total! - winner.total!} 杆，两人自动免罚。`;
  explanations.push({ title: '① 团队冠军免罚（2 人）', detail: teamWinReason });

  for (const p of players) {
    if (winner.members.includes(p.id)) {
      p.result = '免罚';
      p.reason = '团队第1免罚';
    }
  }
  const eligible = players.filter((p) => !winner.members.includes(p.id));
  // Four eligible players. Only the first escapes the bottom three.
  const cutoffTie = eligible[0].rank === eligible[1].rank;
  const winnerTie = players[1].rank === 1;
  const cutoffTieBroken = !cutoffTie && eligible[0].net === eligible[1].net;
  const cutoffTb = cutoffTieBroken ? describePlayerTieBreak(eligible[0], eligible[1]) : null;

  for (const p of eligible) {
    if (p.rank !== eligible[0].rank) {
      p.result = '受罚';
      p.reason = '余4人靠后3名';
    } else if (cutoffTie) {
      p.result = '待裁定';
      p.reason = '安全线全同待裁';
    } else {
      p.result = '安全';
      p.reason = cutoffTb ? `余4人第1·${cutoffTb.short}` : '余4人第1安全';
    }
  }

  const winnerNames = winner.members.map(playerCode).join('、');
  const eligibleOrder = eligible.map((p) => `${playerCode(p.id)}(${p.net})`).join(' → ');
  const punished = eligible.filter((p) => p.result === '受罚').map((p) => playerCode(p.id));
  if (cutoffTie) {
    const tiedSafe = eligible.filter((p) => p.result === '待裁定').map((p) => playerCode(p.id)).join('、');
    explanations.push({
      title: '② 其余 4 人奖罚（分界线待裁定）',
      detail: `扣除免罚的 ${winnerNames} 后，其余 4 人排名为 ${eligibleOrder}。${tiedSafe} 净杆（${eligible[0].net}）、后九净杆（${eligible[0].backNet}）、前九净杆（${eligible[0].frontNet}）与让杆数（${eligible[0].handicap}）全同，并列其余 4 人第 1，需裁定 1 人安全；${punished.length ? `${punished.join('、')} 确定受罚。` : '其余受罚名额随之确定。'}`,
    });
  } else if (cutoffTb) {
    explanations.push({
      title: '② 其余 4 人奖罚（1 安全 · 3 受罚）',
      detail: `扣除免罚的 ${winnerNames} 后，其余 4 人排名为 ${eligibleOrder}。${playerCode(eligible[0].id)} 与 ${playerCode(eligible[1].id)} 净杆同为 ${eligible[0].net}，${cutoffTb.detail}，因此 ${playerCode(eligible[0].id)} 排其余 4 人第 1 安全过关，靠后的 ${punished.join('、')} 受罚。`,
    });
  } else {
    explanations.push({
      title: '② 其余 4 人奖罚（1 安全 · 3 受罚）',
      detail: `扣除免罚的 ${winnerNames} 后，其余 4 人按个人净杆排名为 ${eligibleOrder}。排最前的 ${playerCode(eligible[0].id)} 安全过关，靠后的 ${punished.join('、')} 共 3 人受罚。`,
    });
  }

  if (winnerTie) {
    const tiedChamps = players.filter((p) => p.rank === 1).map((p) => playerCode(p.id)).join('、');
    explanations.push({
      title: '③ 个人总冠军（待裁定）',
      detail: `${tiedChamps} 个人净杆（${players[0].net}）、后九净杆（${players[0].backNet}）、前九净杆（${players[0].frontNet}）与让杆数（${players[0].handicap}）全部相同，并列个人第 1，需现场裁定。`,
    });
  } else if (players[0].net === players[1].net) {
    const tb = describePlayerTieBreak(players[0], players[1]);
    explanations.push({
      title: '③ 个人总冠军',
      detail: `${playerCode(players[0].id)} 与 ${playerCode(players[1].id)} 个人净杆同为 ${players[0].net}，${tb.detail}，${playerCode(players[0].id)} 夺得个人总冠军。`,
    });
  } else {
    explanations.push({
      title: '③ 个人总冠军',
      detail: `${playerCode(players[0].id)} 个人净杆 ${players[0].net}（总杆 ${players[0].gross} − 让杆 ${players[0].handicap}），领先第 2 名 ${playerCode(players[1].id)}（${players[1].net}）${players[1].net! - players[0].net!} 杆，夺得个人总冠军。`,
    });
  }

  if (tieNotes.length) {
    explanations.push({
      title: '④ 同分比较明细',
      detail: tieNotes.join('；') + '。',
    });
  }

  const dinner = buildDinner();
  if (dinner.hasBets) {
    const stepNo = tieNotes.length ? '⑤' : '④';
    const payerText = dinner.payers.map(formatPairWithBettor).join('、');
    const freeText = dinner.free.map(formatPairWithBettor).join('、');
    const pendingText = dinner.pending.map(formatPairWithBettor).join('、');
    const detail = dinner.pending.length
      ? `按 1 对 1 押注同享奖惩规则：已确定买单 ${dinner.payerHeadcount} 人（${payerText}），已确定免单 ${dinner.freeHeadcount} 人（${freeText}），另有 ${dinner.pendingHeadcount} 人（${pendingText}）待安全分界线裁定。`
      : `按 1 对 1 押注同享奖惩规则：受罚 3 位球友及各自押注人共 ${dinner.payerHeadcount} 人（${payerText}）共同承担晚饭钱；其余 ${dinner.freeHeadcount} 人（${freeText}）免单。`;
    explanations.push({
      title: `${stepNo} 晚饭买单结算（${dinner.payerHeadcount} 付 · ${dinner.freeHeadcount} 免单）`,
      detail,
    });
  }

  const summary = [
    winnerTie ? '个人冠军待裁定' : `个人冠军 ${players[0].id.toUpperCase()}`,
    `团队冠军 ${winner.names} 免罚`,
    punished.length ? `受罚 ${punished.join('、')}` : '',
    cutoffTie ? '受罚分界同分，其余名额待裁定' : '',
  ].filter(Boolean).join(' · ');
  return { ...board, dinner, summary, complete: !cutoffTie && !winnerTie };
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
  const dinnerLines = board.dinner && board.dinner.hasBets
    ? [
        '',
        `晚饭买单结算（买单 ${board.dinner.payerHeadcount} 人 · 免单 ${board.dinner.freeHeadcount} 人）`,
        ...(board.dinner.payers.length
          ? [`买单（${board.dinner.payerHeadcount}人）：${board.dinner.payers.map(formatPairWithBettor).join('、')}`]
          : []),
        ...(board.dinner.free.length
          ? [`免单（${board.dinner.freeHeadcount}人）：${board.dinner.free.map(formatPairWithBettor).join('、')}`]
          : []),
        ...(board.dinner.pending.length
          ? [`待裁定（${board.dinner.pendingHeadcount}人）：${board.dinner.pending.map(formatPairWithBettor).join('、')}`]
          : []),
      ]
    : [];
  const lines = [
    `Bukit Jalil Masters · ${FINAL_CONFIG.finalDate} · ${stage}`,
    board.summary, '', '团队净杆合计',
    ...board.teams.map((t) => `${place(t.rank)}${t.names} · ${t.total ?? '待交齐'}（${t.breakdown}${t.tieNote ? ` · ${t.tieNote}` : ''}）`),
    '', '个人净杆',
    ...board.players.map((p) => p.net === null
      ? `${p.id.toUpperCase()} · ${p.result}`
      : `${place(p.rank)}${p.id.toUpperCase()}${p.bettor ? `（押注 ${p.bettor}）` : ''} · ${p.gross} − ${p.handicap} = ${p.net}（后九净 ${p.backNet} / 前九净 ${p.frontNet}）· ${p.result}${p.reason ? `（${p.reason}）` : ''}`),
    ...dinnerLines,
    ...(board.explanations.length ? ['', '判定依据', ...board.explanations.map((e) => `${e.title}：${e.detail}`)] : []),
    '', 'LJ 同场，不计排名与奖罚。',
  ];
  return lines.join('\n');
}
