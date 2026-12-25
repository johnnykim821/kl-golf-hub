import type { MastersScoreEntry, SquadMember } from '../types';
import { duel, shift, type Card } from './club';
import { calculateFinals, FINAL_CONFIG, publicCards } from './mastersFinals';

export type MedalKind =
  | 'score'
  | 'birdies'
  | 'pars'
  | 'comeback'
  | 'friendship'
  | 'persistence'
  | 'event';

export type MedalRarity = 'common' | 'rare' | 'epic' | 'legendary' | 'mythic';

export type Claim = {
  pars?: number;
  birdies?: number;
  eagle?: boolean;
  holeInOne?: boolean;
};

export type History = {
  initialPb: number;
  pars: number;
  birdies: number;
  claimedOn: string | null;
  eagle?: boolean;
  holeInOne?: boolean;
  rareClaimedOn?: string | null;
};

export type MedalBook = {
  me: string | null;
  members: Record<string, History>;
  supportsRareClaim?: boolean;
};

export type Medal = {
  id: string;
  kind: MedalKind;
  threshold: number;
  title: string;
  subtitle: string;
  badge: string;
  badgeLabel: string;
  rarity: MedalRarity;
  name: string;
  partner?: string;
  unlocked: boolean;
  source: 'pb' | 'card' | 'claim' | 'event' | 'locked';
  date: string | null;
  course?: string;
  detail?: string;
  progress?: string;
  year?: number;
};

export type CareerContext = {
  members?: SquadMember[];
  historyMap?: Record<string, History>;
  finals?: MastersScoreEntry[];
  today?: string;
};

export const RARITY_META: Record<MedalRarity, { label: string; badgeClass: string }> = {
  common: { label: '普通', badgeClass: 'bg-[#7A4A26]/12 text-[#7A4A26] border-[#B87B4B]/40' },
  rare: { label: '稀有', badgeClass: 'bg-slate-600/12 text-slate-700 border-slate-400/50' },
  epic: { label: '史诗', badgeClass: 'bg-[#B67E16]/15 text-[#8A5B06] border-[#D4A53C]/50' },
  legendary: { label: '传说', badgeClass: 'bg-purple-700/12 text-purple-800 border-purple-400/50' },
  mythic: { label: '神话', badgeClass: 'bg-zinc-900 text-[#FFE29C] border-[#D4A53C]/70' },
};

export const SCORE_TIERS = [
  { threshold: 110, title: '初入江湖', subtitle: '破110', rarity: 'common' as MedalRarity, mode: 'lt' as const },
  { threshold: 100, title: '百杆破壁', subtitle: '破100', rarity: 'common' as MedalRarity, mode: 'lt' as const },
  { threshold: 95, title: '渐入佳境', subtitle: '破95', rarity: 'rare' as MedalRarity, mode: 'lt' as const },
  { threshold: 90, title: '破九大侠', subtitle: '破90', rarity: 'rare' as MedalRarity, mode: 'lt' as const },
  { threshold: 85, title: '一流高手', subtitle: '破85', rarity: 'epic' as MedalRarity, mode: 'lt' as const },
  { threshold: 80, title: '破八宗师', subtitle: '破80', rarity: 'legendary' as MedalRarity, mode: 'lt' as const },
  { threshold: 75, title: '登峰造极', subtitle: '破75', rarity: 'legendary' as MedalRarity, mode: 'lt' as const },
  { threshold: 72, title: '独孤求败', subtitle: '72杆及以下', rarity: 'mythic' as MedalRarity, mode: 'lte' as const },
] as const;

export const breaks = SCORE_TIERS.map(t => t.threshold);

const BIRDIE_NAMED: Record<number, { title: string; subtitle: string; rarity: MedalRarity }> = {
  1: { title: '雏鸟展翅', subtitle: '生涯首鸟', rarity: 'common' },
  2: { title: '双燕齐飞', subtitle: '单场 2 鸟', rarity: 'rare' },
  3: { title: '三阳开泰', subtitle: '单场 3 鸟', rarity: 'epic' },
  4: { title: '四海扬名', subtitle: '单场 4 鸟', rarity: 'legendary' },
  5: { title: '五鸟朝凤', subtitle: '单场 5 鸟', rarity: 'mythic' },
};

const PAR_NAMED: Record<number, { title: string; rarity: MedalRarity }> = {
  1: { title: '首帕', rarity: 'common' },
  3: { title: '三花聚顶', rarity: 'common' },
  5: { title: '五气朝元', rarity: 'rare' },
  7: { title: '七星连珠', rarity: 'rare' },
  9: { title: '九阳神功', rarity: 'epic' },
  12: { title: '十二重天', rarity: 'legendary' },
  18: { title: '十八罗汉', rarity: 'mythic' },
};

const PERSISTENCE_COUNTS = [
  { count: 5, title: '初出茅庐', rarity: 'common' as MedalRarity },
  { count: 10, title: '勤学苦练', rarity: 'common' as MedalRarity },
  { count: 30, title: '风雨无阻', rarity: 'rare' as MedalRarity },
  { count: 50, title: '半百征途', rarity: 'epic' as MedalRarity },
  { count: 100, title: '百战老将', rarity: 'legendary' as MedalRarity },
] as const;

export const series = [
  { kind: 'score', label: '杆数突破', icon: 'trophy' },
  { kind: 'birdies', label: '抓鸟高光', icon: 'bird' },
  { kind: 'pars', label: '保帕修行', icon: 'flag' },
  { kind: 'comeback', label: '逆袭进步', icon: 'flame' },
  { kind: 'friendship', label: '球友情谊', icon: 'users' },
  { kind: 'persistence', label: '坚持毅力', icon: 'calendar' },
  { kind: 'event', label: '赛事限定', icon: 'crown' },
] as const;

export function parRarity(n: number): MedalRarity {
  if (PAR_NAMED[n]) return PAR_NAMED[n].rarity;
  if (n <= 4) return 'common';
  if (n <= 7) return 'rare';
  if (n <= 11) return 'epic';
  if (n <= 17) return 'legendary';
  return 'mythic';
}

export function birdieRarity(n: number): MedalRarity {
  return BIRDIE_NAMED[n]?.rarity ?? 'mythic';
}

export function medalTitle(kind: 'score' | 'pars' | 'birdies', n: number) {
  if (kind === 'score') {
    return SCORE_TIERS.find(t => t.threshold === n)?.title ?? '破' + n;
  }
  if (kind === 'birdies') {
    return BIRDIE_NAMED[n]?.title ?? '单场 ' + n + ' 鸟';
  }
  return PAR_NAMED[n]?.title ?? '单场 ' + n + ' 帕';
}

const EAGLE_NOTE = /(?:老鹰|抓鹰|\beagle\b)/i;
const EAGLE_NEG = /(?:没|未|无|差点|错失).{0,4}(?:老鹰|抓鹰|eagle)/i;
const HIO_NOTE = /(?:一杆进洞|hole[\s-]*in[\s-]*one|\bhio\b)/i;
const HIO_NEG = /(?:没|未|无|差点|错失).{0,4}(?:一杆进洞|hole[\s-]*in[\s-]*one|hio)/i;

function sortCards(cards: Card[]) {
  return [...cards].sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
}

function buildPbLookup(
  members: SquadMember[],
  cards: Card[],
  historyMap?: Record<string, History>,
) {
  const base = new Map<string, number>();
  for (const m of members) {
    base.set(m.id, historyMap?.[m.id]?.initialPb ?? m.pb);
  }
  const byPlayer = new Map<string, Card[]>();
  for (const c of sortCards(cards)) {
    const list = byPlayer.get(c.playerId) ?? [];
    list.push(c);
    byPlayer.set(c.playerId, list);
  }
  return (playerId: string, beforeDate: string, fallbackPb: number) => {
    let pb = base.get(playerId) ?? fallbackPb;
    for (const c of byPlayer.get(playerId) ?? []) {
      if (c.date >= beforeDate) break;
      if (c.score < pb) pb = c.score;
    }
    return pb;
  };
}

export function careerMedals(
  member: { id: string; pb: number },
  cards: Card[],
  history?: History,
  ctx?: CareerContext,
): Medal[] {
  const name = member.id.toUpperCase();
  const allCards = sortCards(cards);
  const rounds = allCards.filter(c => c.playerId === member.id);
  const members = ctx?.members?.length
    ? ctx.members
    : [{ id: member.id, name, role: '', pb: member.pb, target: member.pb, avgScore: member.pb, homeClub: '', motto: '', bagHighlight: '' }];
  const otherCoreIds = members.map(m => m.id).filter(id => id !== member.id);
  const today = ctx?.today ?? (allCards.at(-1)?.date ?? '2026-12-25');
  const currentYear = Number(today.slice(0, 4));
  const bestCardScore = rounds.length ? Math.min(...rounds.map(r => r.score)) : Infinity;
  const effectivePb = Math.min(member.pb, bestCardScore);
  const baselinePb = history?.initialPb ?? member.pb;
  const rareClaimDate = history?.rareClaimedOn ?? history?.claimedOn ?? null;
  const medals: Medal[] = [];

  // 1. 杆数突破系列
  for (const tier of SCORE_TIERS) {
    const matchesScore = (s: number) => tier.mode === 'lte' ? s <= tier.threshold : s < tier.threshold;
    const card = rounds.find(r => matchesScore(r.score));
    const targetScore = tier.mode === 'lte' ? tier.threshold : tier.threshold - 1;
    const baseMedal = {
      id: `score-${tier.threshold}`,
      kind: 'score' as const,
      threshold: tier.threshold,
      title: tier.title,
      subtitle: tier.subtitle,
      badge: String(tier.threshold),
      badgeLabel: tier.mode === 'lte' ? 'PAR' : 'BREAK',
      rarity: tier.rarity,
      name,
    };
    if (matchesScore(baselinePb) || (!card && matchesScore(member.pb))) {
      medals.push({ ...baseMedal, unlocked: true, source: 'pb', date: null });
    } else if (card) {
      medals.push({ ...baseMedal, unlocked: true, source: 'card', date: card.date, course: card.course, detail: card.score + ' 杆' });
    } else {
      const gap = Math.max(1, effectivePb - targetScore);
      medals.push({
        ...baseMedal,
        unlocked: false,
        source: 'locked',
        date: null,
        progress: `当前 PB ${effectivePb} 杆，距${tier.title}还差 ${gap} 杆`,
      });
    }
  }

  // 2. 抓鸟系列（单场 1-5 必展示 + 超 5 鸟已达成展示 + 百鸟朝凤 + 抓鹰 + 一杆进洞）
  const maxCardBirdies = rounds.reduce((m, r) => Math.max(m, r.birdies), 0);
  const maxEarnedBirdies = Math.max(maxCardBirdies, history?.claimedOn ? history.birdies : 0);
  const birdieCeiling = Math.max(5, Math.min(18, maxEarnedBirdies));
  for (let n = 1; n <= birdieCeiling; n++) {
    const card = rounds.find(r => r.birdies >= n);
    const title = medalTitle('birdies', n);
    const subtitle = BIRDIE_NAMED[n]?.subtitle ?? `单场 ${n} 鸟`;
    const baseMedal = {
      id: `birdies-${n}`,
      kind: 'birdies' as const,
      threshold: n,
      title,
      subtitle,
      badge: String(n),
      badgeLabel: 'BIRDIE',
      rarity: birdieRarity(n),
      name,
    };
    if (history?.claimedOn && history.birdies >= n && (!card || card.date > history.claimedOn)) {
      medals.push({ ...baseMedal, unlocked: true, source: 'claim', date: history.claimedOn });
    } else if (card) {
      medals.push({ ...baseMedal, unlocked: true, source: 'card', date: card.date, course: card.course });
    } else {
      const gap = Math.max(1, n - maxEarnedBirdies);
      medals.push({
        ...baseMedal,
        unlocked: false,
        source: 'locked',
        date: null,
        progress: maxEarnedBirdies > 0
          ? `单场最高 ${maxEarnedBirdies} 鸟，距${title}还差 ${gap} 只`
          : `单场抓到 ${n} 只小鸟即可解锁`,
      });
    }
  }

  // 百鸟朝凤（生涯累计 100 鸟）
  let birdieSum = 0;
  let hundredBirdieCard: Card | undefined;
  for (const r of rounds) {
    birdieSum += r.birdies;
    if (!hundredBirdieCard && birdieSum >= 100) hundredBirdieCard = r;
  }
  medals.push({
    id: 'birdies-total-100',
    kind: 'birdies',
    threshold: 100,
    title: '百鸟朝凤',
    subtitle: '累计 100 鸟',
    badge: '100',
    badgeLabel: 'TOTAL',
    rarity: 'legendary',
    name,
    unlocked: Boolean(hundredBirdieCard),
    source: hundredBirdieCard ? 'card' : 'locked',
    date: hundredBirdieCard?.date ?? null,
    course: hundredBirdieCard?.course,
    detail: hundredBirdieCard ? `已累计 ${birdieSum} 鸟` : undefined,
    progress: hundredBirdieCard ? undefined : `站内已累计 ${birdieSum} 鸟，距离百鸟朝凤还差 ${100 - birdieSum} 鸟`,
  });

  // 神雕大侠（首次抓鹰）
  const eagleCard = rounds.find(
    r => (r.eagles ?? 0) > 0 || (EAGLE_NOTE.test(r.note || '') && !EAGLE_NEG.test(r.note || '')),
  );
  const eagleClaimed = Boolean(history?.eagle && rareClaimDate);
  const eagleUsesClaim = eagleClaimed && (!eagleCard || eagleCard.date > rareClaimDate!);
  medals.push({
    id: 'birdies-eagle',
    kind: 'birdies',
    threshold: 201,
    title: '神雕大侠',
    subtitle: '首次抓鹰',
    badge: 'EAG',
    badgeLabel: 'EAGLE',
    rarity: 'legendary',
    name,
    unlocked: Boolean(eagleUsesClaim || eagleCard),
    source: eagleUsesClaim ? 'claim' : eagleCard ? 'card' : 'locked',
    date: eagleUsesClaim ? rareClaimDate : eagleCard?.date ?? null,
    course: eagleUsesClaim ? undefined : eagleCard?.course,
    detail: !eagleUsesClaim && (eagleCard?.eagles ?? 0) > 0 ? `单场 ${eagleCard!.eagles} 鹰` : undefined,
    progress: eagleUsesClaim || eagleCard ? undefined : '历史抓鹰可一次性补领，新局提交成绩卡填写老鹰数自动解锁',
  });

  // 天选之人（一杆进洞）
  const hioCard = rounds.find(
    r => (r.holeInOnes ?? 0) > 0 || (HIO_NOTE.test(r.note || '') && !HIO_NEG.test(r.note || '')),
  );
  const hioClaimed = Boolean(history?.holeInOne && rareClaimDate);
  const hioUsesClaim = hioClaimed && (!hioCard || hioCard.date > rareClaimDate!);
  medals.push({
    id: 'birdies-hio',
    kind: 'birdies',
    threshold: 202,
    title: '天选之人',
    subtitle: '一杆进洞',
    badge: 'HIO',
    badgeLabel: 'ACE',
    rarity: 'mythic',
    name,
    unlocked: Boolean(hioUsesClaim || hioCard),
    source: hioUsesClaim ? 'claim' : hioCard ? 'card' : 'locked',
    date: hioUsesClaim ? rareClaimDate : hioCard?.date ?? null,
    course: hioUsesClaim ? undefined : hioCard?.course,
    detail: !hioUsesClaim && (hioCard?.holeInOnes ?? 0) > 0 ? `单场 ${hioCard!.holeInOnes} 次一杆进洞` : undefined,
    progress: hioUsesClaim || hioCard ? undefined : '历史一杆进洞可一次性补领，新局提交成绩卡填写一杆进洞数自动解锁',
  });

  // 3. 保帕系列（1..18 逐级颁发，未解锁展示下一枚及所有武林特殊帕奖章）
  const maxCardPars = rounds.reduce((m, r) => Math.max(m, r.pars), 0);
  const maxEarnedPars = Math.max(maxCardPars, history?.claimedOn ? history.pars : 0);
  const nextPar = maxEarnedPars < 18 ? maxEarnedPars + 1 : null;
  for (let n = 1; n <= 18; n++) {
    const card = rounds.find(r => r.pars >= n);
    const claimed = Boolean(history?.claimedOn && history.pars >= n && (!card || card.date > history.claimedOn));
    const unlocked = claimed || Boolean(card);
    if (!unlocked && n !== nextPar && !PAR_NAMED[n]) continue;
    const title = medalTitle('pars', n);
    const subtitle = n === 1 ? '生涯首帕' : `单场 ${n} 帕`;
    medals.push({
      id: `pars-${n}`,
      kind: 'pars',
      threshold: n,
      title,
      subtitle,
      badge: String(n),
      badgeLabel: 'PAR',
      rarity: parRarity(n),
      name,
      unlocked,
      source: claimed ? 'claim' : card ? 'card' : 'locked',
      date: claimed ? history!.claimedOn : card?.date ?? null,
      course: claimed ? undefined : card?.course,
      progress: unlocked
        ? undefined
        : maxEarnedPars > 0
          ? `单场最高 ${maxEarnedPars} 帕，距${title}还差 ${n - maxEarnedPars} 个`
          : `单场保住 ${n} 个标准杆即可解锁`,
    });
  }

  // 4. 逆袭与进步系列
  let runningPb = baselinePb;
  let firstBreakPbCard: Card | undefined;
  let bigJumpCard: { card: Card; drop: number } | undefined;
  let godRoundCard: { card: Card; fieldSize: number } | undefined;

  const groupMap = new Map<string, Card[]>();
  for (const c of allCards) {
    if (!c.group) continue;
    const list = groupMap.get(c.group) ?? [];
    list.push(c);
    groupMap.set(c.group, list);
  }

  for (const r of rounds) {
    if (r.score < runningPb) {
      const drop = runningPb - r.score;
      if (!firstBreakPbCard) firstBreakPbCard = r;
      if (!bigJumpCard && drop >= 5) bigJumpCard = { card: r, drop };
      if (!godRoundCard && r.group) {
        const flight = groupMap.get(r.group) ?? [];
        const uniquePlayers = new Set(flight.map(c => c.playerId));
        if (uniquePlayers.size >= 2 && uniquePlayers.size === flight.length) {
          const minScore = Math.min(...flight.map(c => c.score));
          if (r.score === minScore) godRoundCard = { card: r, fieldSize: uniquePlayers.size };
        }
      }
      runningPb = r.score;
    }
  }

  medals.push({
    id: 'comeback-pb',
    kind: 'comeback',
    threshold: 1,
    title: '突破自我',
    subtitle: '刷新个人 PB',
    badge: 'PB',
    badgeLabel: 'NEW BEST',
    rarity: 'rare',
    name,
    unlocked: Boolean(firstBreakPbCard),
    source: firstBreakPbCard ? 'card' : 'locked',
    date: firstBreakPbCard?.date ?? null,
    course: firstBreakPbCard?.course,
    detail: firstBreakPbCard ? `刷新至 ${firstBreakPbCard.score} 杆` : undefined,
    progress: firstBreakPbCard ? undefined : `当前 PB ${effectivePb} 杆，打出 ${effectivePb - 1} 杆及以下即可解锁`,
  });

  medals.push({
    id: 'comeback-pb-5',
    kind: 'comeback',
    threshold: 2,
    title: '脱胎换骨',
    subtitle: 'PB 一次降 5 杆+',
    badge: '-5',
    badgeLabel: 'LEAP',
    rarity: 'epic',
    name,
    unlocked: Boolean(bigJumpCard),
    source: bigJumpCard ? 'card' : 'locked',
    date: bigJumpCard?.card.date ?? null,
    course: bigJumpCard?.card.course,
    detail: bigJumpCard ? `单场直降 ${bigJumpCard.drop} 杆` : undefined,
    progress: bigJumpCard ? undefined : `当前 PB ${effectivePb} 杆，单场打出 ${effectivePb - 5} 杆及以下即可解锁`,
  });

  const bestSwing = rounds.reduce((m, r) => Math.max(m, r.front9 - r.back9), 0);
  const swing5Card = rounds.find(r => r.front9 - r.back9 >= 5);
  const swing10Card = rounds.find(r => r.front9 - r.back9 >= 10);

  medals.push({
    id: 'comeback-back9-5',
    kind: 'comeback',
    threshold: 3,
    title: '绝地反击',
    subtitle: '后九少 5 杆+',
    badge: '-5',
    badgeLabel: 'BACK 9',
    rarity: 'rare',
    name,
    unlocked: Boolean(swing5Card),
    source: swing5Card ? 'card' : 'locked',
    date: swing5Card?.date ?? null,
    course: swing5Card?.course,
    detail: swing5Card ? `后九比前九少 ${swing5Card.front9 - swing5Card.back9} 杆` : undefined,
    progress: swing5Card ? undefined : bestSwing > 0 ? `目前最佳后九逆转 ${bestSwing} 杆，还差 ${5 - bestSwing} 杆` : '单场后九比前九少 5 杆及以上解锁',
  });

  medals.push({
    id: 'comeback-back9-10',
    kind: 'comeback',
    threshold: 4,
    title: '逆天改命',
    subtitle: '后九少 10 杆+',
    badge: '-10',
    badgeLabel: 'MIRACLE',
    rarity: 'legendary',
    name,
    unlocked: Boolean(swing10Card),
    source: swing10Card ? 'card' : 'locked',
    date: swing10Card?.date ?? null,
    course: swing10Card?.course,
    detail: swing10Card ? `后九比前九少 ${swing10Card.front9 - swing10Card.back9} 杆` : undefined,
    progress: swing10Card ? undefined : bestSwing > 0 ? `目前最佳后九逆转 ${bestSwing} 杆，还差 ${10 - bestSwing} 杆` : '单场后九比前九少 10 杆及以上解锁',
  });

  // 越级挑战（同场总杆战胜 PB 比自己低 10 杆以上的球友）
  const pbBefore = buildPbLookup(members, allCards, ctx?.historyMap);
  const memberPbById = new Map(members.map(m => [m.id, m.pb]));
  let upsetWin: { date: string; course: string; partner: string; detail: string } | undefined;
  for (const oppId of otherCoreIds) {
    const games = [...duel(allCards, member.id, oppId).games].reverse();
    for (const g of games) {
      if (g.diff <= 0) continue;
      const myPb = pbBefore(member.id, g.left.date, member.pb);
      const oppPb = pbBefore(oppId, g.left.date, memberPbById.get(oppId) ?? 999);
      if (myPb - oppPb >= 10) {
        if (!upsetWin || g.left.date < upsetWin.date) {
          upsetWin = {
            date: g.left.date,
            course: g.left.course,
            partner: oppId.toUpperCase(),
            detail: `${g.left.score} ∶ ${g.right.score}（PB 差 ${myPb - oppPb} 杆）`,
          };
        }
        break;
      }
    }
  }
  const strongerTargets = otherCoreIds.filter(id => effectivePb - (memberPbById.get(id) ?? 999) >= 10);
  medals.push({
    id: 'comeback-upset',
    kind: 'comeback',
    threshold: 5,
    title: '越级挑战',
    subtitle: '战胜低10杆PB高手',
    badge: 'UP',
    badgeLabel: 'UPSET',
    rarity: 'epic',
    name,
    partner: upsetWin?.partner,
    unlocked: Boolean(upsetWin),
    source: upsetWin ? 'card' : 'locked',
    date: upsetWin?.date ?? null,
    course: upsetWin?.course,
    detail: upsetWin?.detail,
    progress: upsetWin
      ? undefined
      : strongerTargets.length
        ? `同场总杆战胜 ${strongerTargets.map(id => id.toUpperCase()).join(' / ')} 即可解锁`
        : '同场总杆战胜 PB 比自己低 10 杆以上的核心球友解锁',
  });

  medals.push({
    id: 'comeback-god-round',
    kind: 'comeback',
    threshold: 6,
    title: '一战封神',
    subtitle: '刷新PB且同组最低',
    badge: 'MVP',
    badgeLabel: 'LEGEND',
    rarity: 'legendary',
    name,
    unlocked: Boolean(godRoundCard),
    source: godRoundCard ? 'card' : 'locked',
    date: godRoundCard?.card.date ?? null,
    course: godRoundCard?.card.course,
    detail: godRoundCard ? `${godRoundCard.card.score} 杆 · ${godRoundCard.fieldSize}人同组最低` : undefined,
    progress: godRoundCard ? undefined : '在已核实同组球局中刷新 PB 并打出同组最低杆',
  });

  // 5. 球友情谊系列（按全部 7 位核心球友计算，即其余 6 位）
  const duelStats = otherCoreIds.map(oppId => {
    const games = [...duel(allCards, member.id, oppId).games].reverse();
    const wins = games.filter(g => g.diff > 0);
    return {
      oppId,
      oppName: oppId.toUpperCase(),
      games,
      wins,
    };
  });

  const earliestMeeting = duelStats
    .filter(s => s.games.length > 0)
    .map(s => ({ oppName: s.oppName, game: s.games[0] }))
    .sort((a, b) => a.game.left.date.localeCompare(b.game.left.date) || a.oppName.localeCompare(b.oppName))[0];

  medals.push({
    id: 'friend-first',
    kind: 'friendship',
    threshold: 1,
    title: '江湖初见',
    subtitle: '首次同组完赛',
    badge: '1',
    badgeLabel: 'PAIR',
    rarity: 'common',
    name,
    partner: earliestMeeting?.oppName,
    unlocked: Boolean(earliestMeeting),
    source: earliestMeeting ? 'card' : 'locked',
    date: earliestMeeting?.game.left.date ?? null,
    course: earliestMeeting?.game.left.course,
    detail: earliestMeeting ? `与 ${earliestMeeting.oppName} 同组纪念` : undefined,
    progress: earliestMeeting ? undefined : '完成首场已核实同组比赛即可解锁双人纪念卡',
  });

  const topPartner = [...duelStats].sort((a, b) => b.games.length - a.games.length)[0];
  for (const spec of [
    { count: 10, id: 'friend-10', title: '最佳拍档', subtitle: '同场 10 次', label: 'DUO', rarity: 'rare' as MedalRarity },
    { count: 20, id: 'friend-20', title: '宿命对手', subtitle: '交锋 20 次', label: 'RIVAL', rarity: 'epic' as MedalRarity },
    { count: 30, id: 'friend-30', title: '老友记', subtitle: '同场 30 次', label: 'BOND', rarity: 'legendary' as MedalRarity },
  ]) {
    const winner = duelStats
      .filter(s => s.games.length >= spec.count)
      .map(s => ({ oppName: s.oppName, game: s.games[spec.count - 1] }))
      .sort((a, b) => a.game.left.date.localeCompare(b.game.left.date) || a.oppName.localeCompare(b.oppName))[0];
    const maxCount = topPartner?.games.length ?? 0;
    medals.push({
      id: spec.id,
      kind: 'friendship',
      threshold: spec.count,
      title: spec.title,
      subtitle: spec.subtitle,
      badge: String(spec.count),
      badgeLabel: spec.label,
      rarity: spec.rarity,
      name,
      partner: winner?.oppName,
      unlocked: Boolean(winner),
      source: winner ? 'card' : 'locked',
      date: winner?.game.left.date ?? null,
      course: winner?.game.left.course,
      detail: winner ? `与 ${winner.oppName} 第 ${spec.count} 次同场` : undefined,
      progress: winner
        ? undefined
        : maxCount > 0 && topPartner
          ? `与 ${topPartner.oppName} 已同场 ${maxCount} 次，距${spec.title}还差 ${spec.count - maxCount} 次`
          : `与同一位核心球友同场 ${spec.count} 次解锁双人纪念卡`,
    });
  }

  const playedPartners = duelStats.filter(s => s.games.length > 0);
  const missingPartners = duelStats.filter(s => s.games.length === 0).map(s => s.oppName);
  const allMet = otherCoreIds.length > 0 && missingPartners.length === 0;
  const allMetDate = allMet
    ? playedPartners.map(s => s.games[0].left.date).sort().at(-1) ?? null
    : null;

  medals.push({
    id: 'friend-all-played',
    kind: 'friendship',
    threshold: 50,
    title: '广结善缘',
    subtitle: `与其余${otherCoreIds.length}位都同场`,
    badge: `${otherCoreIds.length}/${otherCoreIds.length}`,
    badgeLabel: 'CIRCLE',
    rarity: 'epic',
    name,
    unlocked: allMet,
    source: allMet ? 'card' : 'locked',
    date: allMetDate,
    detail: allMet ? `已集齐全部 ${otherCoreIds.length} 位核心球友同场` : undefined,
    progress: allMet ? undefined : `已同场 ${playedPartners.length}/${otherCoreIds.length} 位，还差 ${missingPartners.join('、')}`,
  });

  const beatenPartners = duelStats.filter(s => s.wins.length > 0);
  const unbeatenPartners = duelStats.filter(s => s.wins.length === 0).map(s => s.oppName);
  const allBeaten = otherCoreIds.length > 0 && unbeatenPartners.length === 0;
  const allBeatenDate = allBeaten
    ? beatenPartners.map(s => s.wins[0].left.date).sort().at(-1) ?? null
    : null;

  medals.push({
    id: 'friend-master-all',
    kind: 'friendship',
    threshold: 60,
    title: '武林盟主',
    subtitle: `战胜其余${otherCoreIds.length}位球友`,
    badge: 'KING',
    badgeLabel: 'SUPREME',
    rarity: 'mythic',
    name,
    unlocked: allBeaten,
    source: allBeaten ? 'card' : 'locked',
    date: allBeatenDate,
    detail: allBeaten ? `已全部战胜其余 ${otherCoreIds.length} 位核心球友` : undefined,
    progress: allBeaten ? undefined : `已战胜 ${beatenPartners.length}/${otherCoreIds.length} 位，还差 ${unbeatenPartners.join('、')}`,
  });

  // 6. 坚持系列
  for (const spec of PERSISTENCE_COUNTS) {
    const card = rounds[spec.count - 1];
    medals.push({
      id: `persist-count-${spec.count}`,
      kind: 'persistence',
      threshold: spec.count,
      title: spec.title,
      subtitle: `累计 ${spec.count} 场`,
      badge: String(spec.count),
      badgeLabel: 'ROUNDS',
      rarity: spec.rarity,
      name,
      unlocked: Boolean(card),
      source: card ? 'card' : 'locked',
      date: card?.date ?? null,
      course: card?.course,
      progress: card ? undefined : `已累计 ${rounds.length} 场，距离${spec.title}还差 ${spec.count - rounds.length} 场`,
    });
  }

  // 铁杆球魂（连续 4 周下场）
  const uniqueWeeks = [...new Set(rounds.map(r => r.week))].sort();
  let streak = 0;
  let bestStreak = 0;
  let fourWeekDate: string | null = null;
  for (let i = 0; i < uniqueWeeks.length; i++) {
    streak = i > 0 && shift(uniqueWeeks[i - 1], 7) === uniqueWeeks[i] ? streak + 1 : 1;
    if (streak > bestStreak) bestStreak = streak;
    if (streak >= 4 && !fourWeekDate) {
      fourWeekDate = rounds.find(r => r.week === uniqueWeeks[i])?.date ?? null;
    }
  }
  medals.push({
    id: 'persist-streak-4w',
    kind: 'persistence',
    threshold: 201,
    title: '铁杆球魂',
    subtitle: '连续 4 周下场',
    badge: '4W',
    badgeLabel: 'STREAK',
    rarity: 'rare',
    name,
    unlocked: Boolean(fourWeekDate),
    source: fourWeekDate ? 'card' : 'locked',
    date: fourWeekDate,
    progress: fourWeekDate ? undefined : `目前最长连打 ${bestStreak} 周，距离铁杆球魂还差 ${4 - bestStreak} 周`,
  });

  // 四季常青（同一年 12 个月都有下场记录）
  const monthsByYear = new Map<string, Map<string, string>>();
  for (const r of rounds) {
    const y = r.date.slice(0, 4);
    const m = r.date.slice(5, 7);
    const ym = monthsByYear.get(y) ?? new Map<string, string>();
    if (!ym.has(m)) ym.set(m, r.date);
    monthsByYear.set(y, ym);
  }
  let allSeasonYear: number | undefined;
  let allSeasonDate: string | null = null;
  let bestYearStr = String(currentYear);
  let bestYearMonths = 0;
  for (const [y, ym] of [...monthsByYear.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
    if (ym.size >= bestYearMonths) {
      bestYearMonths = ym.size;
      bestYearStr = y;
    }
    if (ym.size === 12 && !allSeasonDate) {
      allSeasonYear = Number(y);
      allSeasonDate = [...ym.values()].sort().at(-1) ?? null;
    }
  }
  medals.push({
    id: 'persist-12m',
    kind: 'persistence',
    threshold: 202,
    title: '四季常青',
    subtitle: '全年 12 月全勤',
    badge: '12M',
    badgeLabel: 'SEASON',
    rarity: 'legendary',
    name,
    year: allSeasonYear,
    unlocked: Boolean(allSeasonDate),
    source: allSeasonDate ? 'card' : 'locked',
    date: allSeasonDate,
    detail: allSeasonYear ? `${allSeasonYear} 年 12 个月全勤` : undefined,
    progress: allSeasonDate ? undefined : `${bestYearStr} 年已打卡 ${bestYearMonths}/12 个月，还差 ${12 - bestYearMonths} 个月`,
  });

  // 7. 赛事限定系列（2026 年终总决赛 + 自然年结束后的年度大奖）
  const sealedFinals = publicCards(ctx?.finals ?? []);
  const finalsBoard = today >= FINAL_CONFIG.finalDate ? calculateFinals(sealedFinals.scores) : null;
  const finalsRevealed = Boolean(finalsBoard?.allSubmitted);
  const inFinals = finalsRevealed && sealedFinals.scores.some(s => s.memberId === member.id);
  const wonIndividual = Boolean(finalsRevealed && finalsBoard?.complete && finalsBoard.players[0]?.id === member.id);
  const champTeam = finalsRevealed && finalsBoard?.teams[0]?.champion ? finalsBoard.teams[0] : null;
  const wonTeam = Boolean(champTeam && champTeam.members.includes(member.id as never));
  const teammate = wonTeam && champTeam
    ? champTeam.members.find(id => id !== member.id)?.toUpperCase()
    : undefined;

  medals.push({
    id: 'event-masters-2026-part',
    kind: 'event',
    threshold: 1,
    title: '2026 总决赛纪念章',
    subtitle: '年终总决赛参赛',
    badge: '2026',
    badgeLabel: 'MASTERS',
    rarity: 'epic',
    name,
    year: 2026,
    unlocked: inFinals,
    source: inFinals ? 'event' : 'locked',
    date: inFinals ? FINAL_CONFIG.finalDate : null,
    course: inFinals ? 'Bukit Jalil Masters' : undefined,
    progress: inFinals ? undefined : '2026-12-26 年终总决赛全员交卡公布后颁发',
  });

  medals.push({
    id: 'event-masters-2026-ind',
    kind: 'event',
    threshold: 2,
    title: '2026 总决赛个人冠军',
    subtitle: '年终总决赛个人王',
    badge: '2026',
    badgeLabel: 'CHAMPION',
    rarity: 'mythic',
    name,
    year: 2026,
    unlocked: wonIndividual,
    source: wonIndividual ? 'event' : 'locked',
    date: wonIndividual ? FINAL_CONFIG.finalDate : null,
    course: wonIndividual ? 'Bukit Jalil Masters' : undefined,
    progress: wonIndividual ? undefined : '2026 年终总决赛个人净杆总冠军专属',
  });

  medals.push({
    id: 'event-masters-2026-team',
    kind: 'event',
    threshold: 3,
    title: '2026 总决赛团队冠军',
    subtitle: '年终总决赛团队王',
    badge: '2026',
    badgeLabel: 'TEAM',
    rarity: 'legendary',
    name,
    partner: teammate,
    year: 2026,
    unlocked: wonTeam,
    source: wonTeam ? 'event' : 'locked',
    date: wonTeam ? FINAL_CONFIG.finalDate : null,
    course: wonTeam ? 'Bukit Jalil Masters' : undefined,
    detail: wonTeam && teammate ? `搭档 ${teammate} 夺冠` : undefined,
    progress: wonTeam ? undefined : '2026 年终总决赛团队净杆冠军组合专属',
  });

  // 年度系列：仅对已结束的自然年（year < currentYear）正式颁发
  const completedYears = [...new Set(allCards.map(c => Number(c.date.slice(0, 4))))]
    .filter(y => y < currentYear)
    .sort((a, b) => a - b);

  const annualSpecs = [
    {
      key: 'improve',
      threshold: 10,
      title: '年度进步之星',
      subtitle: '年度最佳单场进步',
      badgeLabel: 'IMPROVE',
      metric: (rs: Card[]) => Math.max(...rs.map(r => r.improvement ?? -Infinity)),
      min: 0.1,
      format: (v: number) => `单场少 ${v} 杆`,
    },
    {
      key: 'birdie',
      threshold: 11,
      title: '年度抓鸟王',
      subtitle: '年度累计抓鸟最多',
      badgeLabel: 'BIRDIE',
      metric: (rs: Card[]) => rs.reduce((s, r) => s + r.birdies, 0),
      min: 1,
      format: (v: number) => `全年 ${v} 鸟`,
    },
    {
      key: 'par',
      threshold: 12,
      title: '年度保帕王',
      subtitle: '年度累计保帕最多',
      badgeLabel: 'PAR',
      metric: (rs: Card[]) => rs.reduce((s, r) => s + r.pars, 0),
      min: 1,
      format: (v: number) => `全年 ${v} 帕`,
    },
    {
      key: 'active',
      threshold: 13,
      title: '年度出勤王',
      subtitle: '年度完赛场次最多',
      badgeLabel: 'ACTIVE',
      metric: (rs: Card[]) => rs.length,
      min: 1,
      format: (v: number) => `全年 ${v} 场`,
    },
  ] as const;

  const myCurrentYearCards = rounds.filter(r => r.date.startsWith(String(currentYear)));

  for (const spec of annualSpecs) {
    let wonAny = false;
    for (const y of completedYears) {
      const yearCards = allCards.filter(c => c.date.startsWith(String(y)));
      const players = [...new Set(yearCards.map(c => c.playerId))];
      const scores = players.map(id => ({ id, val: spec.metric(yearCards.filter(c => c.playerId === id)) }));
      const best = Math.max(...scores.map(s => s.val));
      if (!Number.isFinite(best) || best < spec.min) continue;
      if (scores.some(s => s.id === member.id && s.val === best)) {
        wonAny = true;
        medals.push({
          id: `event-annual-${spec.key}-${y}`,
          kind: 'event',
          threshold: spec.threshold * 100 + (y % 100),
          title: `${y} ${spec.title}`,
          subtitle: spec.subtitle,
          badge: String(y),
          badgeLabel: spec.badgeLabel,
          rarity: 'epic',
          name,
          year: y,
          unlocked: true,
          source: 'event',
          date: `${y}-12-31`,
          detail: spec.format(best),
        });
      }
    }
    if (!wonAny) {
      const myVal = myCurrentYearCards.length ? spec.metric(myCurrentYearCards) : 0;
      const statText = Number.isFinite(myVal) && myVal > 0 ? `${currentYear} 年当前 ${spec.format(myVal)}，` : '';
      medals.push({
        id: `event-annual-${spec.key}-locked`,
        kind: 'event',
        threshold: spec.threshold,
        title: spec.title,
        subtitle: spec.subtitle,
        badge: String(currentYear),
        badgeLabel: spec.badgeLabel,
        rarity: 'epic',
        name,
        year: currentYear,
        unlocked: false,
        source: 'locked',
        date: null,
        progress: `${statText}${currentYear} 自然年结束后统一结算颁发`,
      });
    }
  }

  return medals;
}

export function medalDate(m: Medal) {
  if (!m.date) return '';
  if (m.source === 'claim') return '认领日 ' + m.date;
  if (m.source === 'event') return '赛事日 ' + m.date;
  return '球卡日 ' + m.date;
}
