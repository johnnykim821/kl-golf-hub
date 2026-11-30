export interface GamePlayer {
  id: string;
  code: string;
  rank: number; // 1 (strongest) to 7
  title: string;
  isMe?: boolean;
  handicap: number;
  pb: number;
  /** Carry distance multiplier (1.0 = ~220 yd driver) */
  power: number;
  /** Sweet-spot width multiplier (higher = easier timing bar) */
  accuracy: number;
  /** Putting consistency (higher = tighter putting window) */
  putting: number;
  /** Expected average over-par per hole when AI plays */
  aiExpectedOverPar: number;
  /** Variance when AI plays */
  aiVariance: number;
  signatureLine: string;
  avatarBg: string;
}

/**
 * Ordered strictly from highest skill to lowest skill:
 * ADX > JHM > JMH (User) > CSL > CLT > LMZ > LJ
 */
export const GAME_PLAYERS: GamePlayer[] = [
  {
    id: 'adx',
    code: 'ADX',
    rank: 1,
    title: '头号大神 · 抓鸟机器',
    handicap: 10,
    pb: 81,
    power: 1.12,
    accuracy: 1.18,
    putting: 1.15,
    aiExpectedOverPar: 0.42,
    aiVariance: 0.62,
    signatureLine: '发球台一出手，球童已经提前去果岭等了。',
    avatarBg: '#0E3B2B',
  },
  {
    id: 'jhm',
    code: 'JHM',
    rank: 2,
    title: '稳健二当家 · 铁杆精准',
    handicap: 15,
    pb: 86,
    power: 1.06,
    accuracy: 1.1,
    putting: 1.08,
    aiExpectedOverPar: 0.68,
    aiVariance: 0.66,
    signatureLine: '不求最远，但求每一洞都在球道正中央。',
    avatarBg: '#165A42',
  },
  {
    id: 'jmh',
    code: 'JMH',
    rank: 3,
    title: '破90冲刺王 · 每晚150球',
    isMe: true,
    handicap: 21,
    pb: 94,
    power: 1.0,
    accuracy: 1.0,
    putting: 1.02,
    aiExpectedOverPar: 0.96,
    aiVariance: 0.72,
    signatureLine: 'Bukit Jalil 楼下每晚 150 颗球，今天必破 90！',
    avatarBg: '#C59B42',
  },
  {
    id: 'csl',
    code: 'CSL',
    rank: 4,
    title: '中坚战将 · 关键推杆稳',
    handicap: 24,
    pb: 96,
    power: 0.97,
    accuracy: 0.94,
    putting: 0.98,
    aiExpectedOverPar: 1.12,
    aiVariance: 0.78,
    signatureLine: '前九热身慢热，后九经常突然觉醒。',
    avatarBg: '#275D73',
  },
  {
    id: 'clt',
    code: 'CLT',
    rank: 5,
    title: '短杆鬼才 · 沙坑常客',
    handicap: 27,
    pb: 99,
    power: 0.94,
    accuracy: 0.88,
    putting: 0.94,
    aiExpectedOverPar: 1.28,
    aiVariance: 0.84,
    signatureLine: '进沙坑我不怕，一切一推照样救帕！',
    avatarBg: '#5C4D7D',
  },
  {
    id: 'lmz',
    code: 'LMZ',
    rank: 6,
    title: '暴力挥杆 · 惊喜制造者',
    handicap: 30,
    pb: 103,
    power: 0.96,
    accuracy: 0.82,
    putting: 0.88,
    aiExpectedOverPar: 1.46,
    aiVariance: 0.95,
    signatureLine: '大开大合，要么惊艳抓鸟，要么树林寻宝。',
    avatarBg: '#8A5226',
  },
  {
    id: 'lj',
    code: 'LJ',
    rank: 7,
    title: '快乐高球担当 · 氛围组长',
    handicap: 34,
    pb: 108,
    power: 0.89,
    accuracy: 0.76,
    putting: 0.84,
    aiExpectedOverPar: 1.65,
    aiVariance: 1.0,
    signatureLine: '杆数都是浮云，流汗晒太阳加会所冰茶才是真谛！',
    avatarBg: '#7A3B46',
  },
];
