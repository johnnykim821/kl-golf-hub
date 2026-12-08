import type { CoreMemberId } from '../types';

export interface MemberMartialArt {
  memberId: CoreMemberId;
  skillName: string;
  school: string;
  icon: string;
  flavor: string;
}

export interface CultivationProgress {
  skill: MemberMartialArt;
  stageLabel: string;
  stageNum: number;
  maxStage: number;
  percent: number;
  nextMilestoneText: string;
}

export const MEMBER_MARTIAL_ARTS: Record<CoreMemberId, MemberMartialArt> = {
  adx: {
    memberId: 'adx',
    skillName: '降龙十八洞',
    school: '丐帮刚猛绝学',
    icon: '🐉',
    flavor: '一洞一掌、亢龙有悔，开球如雷铁杆如钉，全队公认的武林盟主！',
  },
  jhm: {
    memberId: 'jhm',
    skillName: '葵花宝典',
    school: '日月神教秘籍',
    icon: '🌺',
    flavor: '挥杆疾如电光、稳得可怕——难怪最近 KTV 唱歌飙高音都变声了，原来是练功练的！',
  },
  jmh: {
    memberId: 'jmh',
    skillName: '独孤九杆',
    school: '风清扬剑宗',
    icon: '⚔️',
    flavor: '每晚闭关 150 球悟破洞总诀，专克 +3 爆洞式，只差临门一剑破九十！',
  },
  csl: {
    memberId: 'csl',
    skillName: '乾坤大挪移',
    school: '明教镇教神功',
    icon: '☯️',
    flavor: '前九埋伏后九乾坤大逆转，大槌推杆手不抖——就是最近偷懒少出关，功力见缓！',
  },
  clt: {
    memberId: 'clt',
    skillName: '六脉神切',
    school: '大理段氏绝技',
    icon: '✨',
    flavor: '56° 挖起杆凌空化气、沙坑一击救帕；酷似段誉之处在于平时不勤练，全靠灵感乍现！',
  },
  lmz: {
    memberId: 'lmz',
    skillName: '黯然销魂挥',
    school: '神雕大侠自创',
    icon: '💥',
    flavor: '一号木刚猛绝伦，心境对了直轰球道中央，心境不对直接进林销魂寻宝！',
  },
  lj: {
    memberId: 'lj',
    skillName: '凌波微步',
    school: '逍遥派轻功',
    icon: '🍃',
    flavor: '脚踏八卦步法、手持 7 号木神器，满场踏青找球不带喘，主打逍遥快乐第一名！',
  },
};

interface StageRule {
  stageNum: number;
  maxPb: number;
  stageLabel: string;
  nextPbTarget: number | null;
  nextStageName: string;
}

const STAGE_RULES: StageRule[] = [
  { stageNum: 10, maxPb: 72, stageLabel: '第十重 · 一代宗师', nextPbTarget: null, nextStageName: '已达化境' },
  { stageNum: 9, maxPb: 76, stageLabel: '第九重 · 登峰造极', nextPbTarget: 72, nextStageName: '第十重（见帕）' },
  { stageNum: 8, maxPb: 79, stageLabel: '第八重 · 破八大成', nextPbTarget: 76, nextStageName: '第九重' },
  { stageNum: 7, maxPb: 84, stageLabel: '第七重 · 融会贯通', nextPbTarget: 79, nextStageName: '第八重（破80）' },
  { stageNum: 6, maxPb: 89, stageLabel: '第六重 · 破九小成', nextPbTarget: 84, nextStageName: '第七重' },
  { stageNum: 5, maxPb: 95, stageLabel: '第五重 · 气冲破九', nextPbTarget: 89, nextStageName: '第六重（破90）' },
  { stageNum: 4, maxPb: 99, stageLabel: '第四重 · 破百筑基', nextPbTarget: 95, nextStageName: '第五重' },
  { stageNum: 3, maxPb: 109, stageLabel: '第三重 · 略有小成', nextPbTarget: 99, nextStageName: '第四重（破100）' },
  { stageNum: 2, maxPb: 119, stageLabel: '第二重 · 初窥门径', nextPbTarget: 109, nextStageName: '第三重（破110）' },
  { stageNum: 1, maxPb: 999, stageLabel: '第一重 · 刚刚入门', nextPbTarget: 119, nextStageName: '第二重（破120）' },
];

/**
 * 根据球友实时 PB 自动计算武功修炼境界与百分比（PB 刷新后立即自动晋级）
 * 映射区间：PB 136 -> 6%，PB 72 -> 100%，每降 1 杆进度条立刻肉眼可见往前推！
 */
export function getMemberCultivation(memberId: string, pb: number): CultivationProgress | null {
  const skill = MEMBER_MARTIAL_ARTS[memberId as CoreMemberId];
  if (!skill) return null;

  const safePb = Math.max(60, Math.min(160, Math.round(pb)));
  const rule = STAGE_RULES.find((r) => safePb <= r.maxPb) ?? STAGE_RULES[STAGE_RULES.length - 1];

  const rawPct = ((136 - safePb) / (136 - 72)) * 94 + 6;
  const percent = Math.max(6, Math.min(100, Math.round(rawPct)));

  const nextMilestoneText =
    rule.nextPbTarget === null
      ? '神功大成，冠绝江湖！'
      : `再降 ${Math.max(1, safePb - rule.nextPbTarget)} 杆晋级${rule.nextStageName}`;

  return {
    skill,
    stageLabel: rule.stageLabel,
    stageNum: rule.stageNum,
    maxStage: 10,
    percent,
    nextMilestoneText,
  };
}
