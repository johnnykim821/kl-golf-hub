import type { CoreMemberId } from '../types';

export type EquipmentSlotId =
  | 'driver'
  | 'fairwayWood'
  | 'hybrid'
  | 'irons'
  | 'wedges'
  | 'putter';

export interface EquipmentItem {
  id: string;
  brand: string;
  brandZh: string;
  model: string;
  tagline: string;
  /** Subtle gameplay flavor modifier (-0.01 .. +0.03) */
  distanceMod?: number;
  forgivenessMod?: number;
}

export interface EquipmentSlotMeta {
  id: EquipmentSlotId;
  labelZh: string;
  labelEn: string;
  icon: string;
  description: string;
}

export interface MemberBagConfig {
  driver: string;
  fairwayWood: string;
  hybrid: string;
  irons: string;
  wedges: string;
  putter: string;
  notes?: Partial<Record<EquipmentSlotId, string>>;
}

export const EQUIPMENT_SLOTS: EquipmentSlotMeta[] = [
  {
    id: 'driver',
    labelZh: '一号木',
    labelEn: 'Driver',
    icon: '🪵',
    description: '开球距离与容错核心（发球台武器）',
  },
  {
    id: 'fairwayWood',
    labelZh: '球道木',
    labelEn: 'Fairway Wood',
    icon: '🔥',
    description: '3W / 5W 长球道进攻与窄洞稳健开球',
  },
  {
    id: 'hybrid',
    labelZh: '小鸡腿',
    labelEn: 'Hybrid / Rescue',
    icon: '🍗',
    description: '铁木杆 / 万能救球杆（长草 & 五杆洞神器）',
  },
  {
    id: 'irons',
    labelZh: '铁杆组',
    labelEn: 'Iron Set',
    icon: '⚔️',
    description: '5I–PW 精准攻果岭主力配置',
  },
  {
    id: 'wedges',
    labelZh: '挖起杆',
    labelEn: 'Wedges',
    icon: '🎯',
    description: '50°/54°/58° 或 52°/56°/60° 果岭边切杆与沙坑脱困',
  },
  {
    id: 'putter',
    labelZh: '推杆',
    labelEn: 'Putter',
    icon: '⛳',
    description: '果岭最后一击，决定破 90 与抓鸟成败',
  },
];

export const EQUIPMENT_CATALOG: Record<EquipmentSlotId, EquipmentItem[]> = {
  driver: [
    // TaylorMade
    { id: 'tm-qi35-max', brand: 'TaylorMade', brandZh: '泰勒梅', model: 'Qi35 MAX', tagline: '10K MOI 碳纤维巅峰容错', distanceMod: 0.015, forgivenessMod: 0.03 },
    { id: 'tm-qi35', brand: 'TaylorMade', brandZh: '泰勒梅', model: 'Qi35', tagline: '低重心全能远距标杆', distanceMod: 0.02, forgivenessMod: 0.02 },
    { id: 'tm-qi35-ls', brand: 'TaylorMade', brandZh: '泰勒梅', model: 'Qi35 LS', tagline: '低倒旋巡回赛炮筒', distanceMod: 0.03, forgivenessMod: 0.0 },
    { id: 'tm-qi10-max', brand: 'TaylorMade', brandZh: '泰勒梅', model: 'Qi10 MAX', tagline: '经典 10K 容错神杆', distanceMod: 0.012, forgivenessMod: 0.03 },
    { id: 'tm-qi10-ls', brand: 'TaylorMade', brandZh: '泰勒梅', model: 'Qi10 LS', tagline: '小麦 / 舍夫勒巡回赛系列', distanceMod: 0.025, forgivenessMod: 0.005 },
    { id: 'tm-stealth2-plus', brand: 'TaylorMade', brandZh: '泰勒梅', model: 'Stealth 2 Plus', tagline: '红面碳木滑块配重', distanceMod: 0.02, forgivenessMod: 0.01 },
    { id: 'tm-sim2-max', brand: 'TaylorMade', brandZh: '泰勒梅', model: 'SIM2 MAX', tagline: '经久不衰神级口碑一代目', distanceMod: 0.012, forgivenessMod: 0.025 },

    // Titleist
    { id: 'ti-gt2', brand: 'Titleist', brandZh: '泰特利斯', model: 'GT2', tagline: '新一代无缝热塑冠部高容错', distanceMod: 0.02, forgivenessMod: 0.025 },
    { id: 'ti-gt3', brand: 'Titleist', brandZh: '泰特利斯', model: 'GT3', tagline: '巡回赛精准控球 + 极致爆速', distanceMod: 0.028, forgivenessMod: 0.012 },
    { id: 'ti-gt4', brand: 'Titleist', brandZh: '泰特利斯', model: 'GT4', tagline: '超低倒旋暴力开球利器', distanceMod: 0.03, forgivenessMod: 0.0 },
    { id: 'ti-tsr2', brand: 'Titleist', brandZh: '泰特利斯', model: 'TSR2', tagline: '颜值手感双绝的稳定之选', distanceMod: 0.015, forgivenessMod: 0.022 },
    { id: 'ti-tsr3', brand: 'Titleist', brandZh: '泰特利斯', model: 'TSR3', tagline: '高水平球手经典做球一号木', distanceMod: 0.024, forgivenessMod: 0.01 },

    // Callaway
    { id: 'cw-elyte-x', brand: 'Callaway', brandZh: '卡拉威', model: 'Elyte X', tagline: '2025 AI 10x 杆面高容错抗右曲', distanceMod: 0.018, forgivenessMod: 0.028 },
    { id: 'cw-elyte-td', brand: 'Callaway', brandZh: '卡拉威', model: 'Elyte Triple Diamond', tagline: '三钻巡回赛低旋小头炮', distanceMod: 0.028, forgivenessMod: 0.006 },
    { id: 'cw-aismoke-max', brand: 'Callaway', brandZh: '卡拉威', model: 'Paradym Ai Smoke MAX', tagline: '全域智能甜点怎么打都直', distanceMod: 0.016, forgivenessMod: 0.026 },
    { id: 'cw-aismoke-maxd', brand: 'Callaway', brandZh: '卡拉威', model: 'Paradym Ai Smoke MAX D', tagline: '专为修正大右曲设计的左曲偏置', distanceMod: 0.012, forgivenessMod: 0.028 },
    { id: 'cw-rogue-st-max', brand: 'Callaway', brandZh: '卡拉威', model: 'Rogue ST MAX', tagline: '钨钢配重稳定扎实', distanceMod: 0.012, forgivenessMod: 0.022 },

    // PING
    { id: 'pg-g440-max', brand: 'PING', brandZh: '乒', model: 'G440 MAX', tagline: '2025 全新碳飞冠 + 极致直线容错', distanceMod: 0.018, forgivenessMod: 0.032 },
    { id: 'pg-g440-lst', brand: 'PING', brandZh: '乒', model: 'G440 LST', tagline: '低旋直道兼具的进阶神器', distanceMod: 0.026, forgivenessMod: 0.018 },
    { id: 'pg-g440-sft', brand: 'PING', brandZh: '乒', model: 'G440 SFT', tagline: '终结 Slice 右曲的稳稳球道机', distanceMod: 0.012, forgivenessMod: 0.03 },
    { id: 'pg-g430-10k', brand: 'PING', brandZh: '乒', model: 'G430 MAX 10K', tagline: '公认地表最直 10K MOI 一号木', distanceMod: 0.014, forgivenessMod: 0.035 },
    { id: 'pg-g430-max', brand: 'PING', brandZh: '乒', model: 'G430 MAX', tagline: '球友圈出场率最高稳健神杆', distanceMod: 0.014, forgivenessMod: 0.028 },
    { id: 'pg-g425-max', brand: 'PING', brandZh: '乒', model: 'G425 MAX', tagline: '经典高容错老牌战神', distanceMod: 0.01, forgivenessMod: 0.026 },

    // Mizuno
    { id: 'mz-stmax-230', brand: 'Mizuno', brandZh: '美津浓', model: 'ST-MAX 230', tagline: 'CORTECH 气室高容错直线开球', distanceMod: 0.014, forgivenessMod: 0.026 },
    { id: 'mz-stz-230', brand: 'Mizuno', brandZh: '美津浓', model: 'ST-Z 230', tagline: '中低倒旋沉稳打感', distanceMod: 0.02, forgivenessMod: 0.018 },
    { id: 'mz-stg-440', brand: 'Mizuno', brandZh: '美津浓', model: 'ST-G 440', tagline: '紧致巡回赛可控杆头', distanceMod: 0.024, forgivenessMod: 0.008 },

    // Other Top Brands
    { id: 'xx-xxio13', brand: 'XXIO', brandZh: '丹禄普 XXIO', model: 'XXIO 13', tagline: '轻量省力清脆脆响，亚洲球手最爱', distanceMod: 0.012, forgivenessMod: 0.028 },
    { id: 'cb-darkspeed-x', brand: 'Cobra', brandZh: '眼镜蛇', model: 'Darkspeed X', tagline: '空气动力超高速暗黑战舰', distanceMod: 0.024, forgivenessMod: 0.016 },
    { id: 'sx-zxi-max', brand: 'Srixon', brandZh: '史力胜', model: 'ZXi MAX', tagline: 'i-FLEX 钛面爆发球速', distanceMod: 0.018, forgivenessMod: 0.024 },
    { id: 'hm-beres-09', brand: 'Honma', brandZh: '本间', model: 'BERES 09 (4星)', tagline: '日系工匠奢华金星碳身', distanceMod: 0.015, forgivenessMod: 0.024 },
    { id: 'px-blackops', brand: 'PXG', brandZh: 'PXG', model: '0311 Black Ops', tagline: 'AMF 钛合金高容错硬核颜值', distanceMod: 0.02, forgivenessMod: 0.024 },
  ],

  fairwayWood: [
    // TaylorMade
    { id: 'tm-fw-qi35', brand: 'TaylorMade', brandZh: '泰勒梅', model: 'Qi35 Fairway (3W/5W)', tagline: 'V-Steel 底部滑顺易起球', distanceMod: 0.018, forgivenessMod: 0.02 },
    { id: 'tm-fw-qi10-max', brand: 'TaylorMade', brandZh: '泰勒梅', model: 'Qi10 MAX Fairway', tagline: '大头容错球道轻松二上', distanceMod: 0.012, forgivenessMod: 0.028 },
    { id: 'tm-fw-qi10-tour', brand: 'TaylorMade', brandZh: '泰勒梅', model: 'Qi10 Tour Titanium', tagline: '钛合金杆头超远距导弹', distanceMod: 0.026, forgivenessMod: 0.008 },
    { id: 'tm-fw-stealth2', brand: 'TaylorMade', brandZh: '泰勒梅', model: 'Stealth 2 Fairway', tagline: '经典高弹道球道木', distanceMod: 0.015, forgivenessMod: 0.02 },
    { id: 'tm-fw-sim2-max', brand: 'TaylorMade', brandZh: '泰勒梅', model: 'SIM2 MAX Fairway', tagline: '超多人珍藏不换的球道神器', distanceMod: 0.014, forgivenessMod: 0.024 },

    // Titleist
    { id: 'ti-fw-gt2', brand: 'Titleist', brandZh: '泰特利斯', model: 'GT2 Fairway', tagline: '高起飞低旋全能球道木', distanceMod: 0.02, forgivenessMod: 0.022 },
    { id: 'ti-fw-gt3', brand: 'Titleist', brandZh: '泰特利斯', model: 'GT3 Fairway', tagline: '滑块重心精准做球', distanceMod: 0.024, forgivenessMod: 0.012 },
    { id: 'ti-fw-tsr2', brand: 'Titleist', brandZh: '泰特利斯', model: 'TSR2 Fairway', tagline: '低重心易打、手感清脆', distanceMod: 0.016, forgivenessMod: 0.022 },
    { id: 'ti-fw-tsr3', brand: 'Titleist', brandZh: '泰特利斯', model: 'TSR3 Fairway', tagline: '美巡赛常客高穿透弹道', distanceMod: 0.022, forgivenessMod: 0.01 },

    // Callaway
    { id: 'cw-fw-elyte', brand: 'Callaway', brandZh: '卡拉威', model: 'Elyte Fairway', tagline: '悬浮钨钢底块高起飞角', distanceMod: 0.018, forgivenessMod: 0.022 },
    { id: 'cw-fw-aismoke-max', brand: 'Callaway', brandZh: '卡拉威', model: 'Paradym Ai Smoke MAX', tagline: '球道薄打也能飞得又高又远', distanceMod: 0.016, forgivenessMod: 0.026 },
    { id: 'cw-fw-heavenwood', brand: 'Callaway', brandZh: '卡拉威', model: 'Ai Smoke Heavenwood (7W)', tagline: '高弹道软着陆 7 号木神器', distanceMod: 0.01, forgivenessMod: 0.032 },
    { id: 'cw-fw-rogue-st', brand: 'Callaway', brandZh: '卡拉威', model: 'Rogue ST MAX Fairway', tagline: '越狱蝙蝠翼极速初速', distanceMod: 0.015, forgivenessMod: 0.02 },

    // PING
    { id: 'pg-fw-g440-max', brand: 'PING', brandZh: '乒', model: 'G440 MAX Fairway', tagline: '极薄杆面低重心一挥即起', distanceMod: 0.016, forgivenessMod: 0.03 },
    { id: 'pg-fw-g430-max', brand: 'PING', brandZh: '乒', model: 'G430 MAX Fairway', tagline: 'Carbonfly 碳冠公认最好打球道木', distanceMod: 0.015, forgivenessMod: 0.03 },
    { id: 'pg-fw-g430-sft', brand: 'PING', brandZh: '乒', model: 'G430 SFT Fairway', tagline: '大头抗右曲稳健二杆', distanceMod: 0.01, forgivenessMod: 0.032 },
    { id: 'pg-fw-g425-max', brand: 'PING', brandZh: '乒', model: 'G425 MAX Fairway', tagline: '扁平杆头球道贴地易起球', distanceMod: 0.012, forgivenessMod: 0.028 },

    // Mizuno
    { id: 'mz-fw-stmax', brand: 'Mizuno', brandZh: '美津浓', model: 'ST-MAX 230 Fairway', tagline: '高容错直线稳定球道木', distanceMod: 0.014, forgivenessMod: 0.024 },
    { id: 'mz-fw-stz', brand: 'Mizuno', brandZh: '美津浓', model: 'ST-Z 230 Fairway', tagline: '扎实日系手感与穿透力', distanceMod: 0.018, forgivenessMod: 0.018 },

    // Other Top Brands
    { id: 'xx-fw-xxio13', brand: 'XXIO', brandZh: '丹禄普 XXIO', model: 'XXIO 13 Fairway', tagline: '轻挥就能打出漂亮高弹道', distanceMod: 0.01, forgivenessMod: 0.03 },
    { id: 'cb-fw-darkspeed', brand: 'Cobra', brandZh: '眼镜蛇', model: 'Darkspeed Fairway', tagline: '高速强攻球道火箭', distanceMod: 0.022, forgivenessMod: 0.014 },
    { id: 'sx-fw-zxi', brand: 'Srixon', brandZh: '史力胜', model: 'ZXi Fairway', tagline: '阶梯冠部高弹道落点稳', distanceMod: 0.016, forgivenessMod: 0.02 },
    { id: 'hm-fw-beres09', brand: 'Honma', brandZh: '本间', model: 'BERES 09 Fairway', tagline: '奢华轻弹高抛物线', distanceMod: 0.012, forgivenessMod: 0.024 },
  ],

  hybrid: [
    // TaylorMade
    { id: 'tm-hy-qi35', brand: 'TaylorMade', brandZh: '泰勒梅', model: 'Qi35 Rescue', tagline: '碳冠可调倾角长草脱困利器', distanceMod: 0.016, forgivenessMod: 0.024 },
    { id: 'tm-hy-qi10', brand: 'TaylorMade', brandZh: '泰勒梅', model: 'Qi10 Rescue', tagline: '易起球中长距离得分手', distanceMod: 0.014, forgivenessMod: 0.026 },
    { id: 'tm-hy-stealth2-plus', brand: 'TaylorMade', brandZh: '泰勒梅', model: 'Stealth 2 Plus Rescue', tagline: '紧致铁木造型精准攻果岭', distanceMod: 0.02, forgivenessMod: 0.014 },
    { id: 'tm-hy-sim2-max', brand: 'TaylorMade', brandZh: '泰勒梅', model: 'SIM2 MAX Rescue', tagline: '经典救球王', distanceMod: 0.012, forgivenessMod: 0.026 },

    // Titleist
    { id: 'ti-hy-gt2', brand: 'Titleist', brandZh: '泰特利斯', model: 'GT2 Hybrid', tagline: '极高 MOI 稳准攻果岭小鸡腿', distanceMod: 0.016, forgivenessMod: 0.024 },
    { id: 'ti-hy-gt3', brand: 'Titleist', brandZh: '泰特利斯', model: 'GT3 Hybrid', tagline: '类铁杆紧凑外观不左扎', distanceMod: 0.022, forgivenessMod: 0.014 },
    { id: 'ti-hy-tsr2', brand: 'Titleist', brandZh: '泰特利斯', model: 'TSR2 Hybrid', tagline: '加长杆面轻松高飞停球', distanceMod: 0.014, forgivenessMod: 0.024 },
    { id: 'ti-hy-u505', brand: 'Titleist', brandZh: '泰特利斯', model: 'U·505 Utility Iron', tagline: '开球铁木炮抗风穿透极强', distanceMod: 0.024, forgivenessMod: 0.012 },

    // Callaway
    { id: 'cw-hy-apex-uw', brand: 'Callaway', brandZh: '卡拉威', model: 'Apex UW (巡回赛神杆)', tagline: '木杆与小鸡腿完美融合，美巡爆款', distanceMod: 0.024, forgivenessMod: 0.022 },
    { id: 'cw-hy-elyte', brand: 'Callaway', brandZh: '卡拉威', model: 'Elyte Hybrid', tagline: '可调配重防左扎万能小鸡腿', distanceMod: 0.016, forgivenessMod: 0.025 },
    { id: 'cw-hy-aismoke', brand: 'Callaway', brandZh: '卡拉威', model: 'Paradym Ai Smoke Hybrid', tagline: 'AI 智能甜点长草切出无压力', distanceMod: 0.014, forgivenessMod: 0.026 },

    // PING
    { id: 'pg-hy-g440', brand: 'PING', brandZh: '乒', model: 'G440 Hybrid', tagline: '全新碳冠小鸡腿，指哪打哪', distanceMod: 0.016, forgivenessMod: 0.032 },
    { id: 'pg-hy-g430', brand: 'PING', brandZh: '乒', model: 'G430 Hybrid (公认神鸡腿)', tagline: '业余与职业都疯狂种草的满分小鸡腿', distanceMod: 0.015, forgivenessMod: 0.034 },
    { id: 'pg-hy-g425', brand: 'PING', brandZh: '乒', model: 'G425 Hybrid', tagline: '超高容错五杆洞铺垫神器', distanceMod: 0.012, forgivenessMod: 0.03 },
    { id: 'pg-hy-icrossover', brand: 'PING', brandZh: '乒', model: 'iCrossover Utility', tagline: '中空开球铁杆抗横风利器', distanceMod: 0.022, forgivenessMod: 0.014 },

    // Mizuno
    { id: 'mz-hy-stmax', brand: 'Mizuno', brandZh: '美津浓', model: 'ST-MAX 230 Hybrid', tagline: '宽大杆底轻松扫击起球', distanceMod: 0.014, forgivenessMod: 0.025 },
    { id: 'mz-hy-flihi', brand: 'Mizuno', brandZh: '美津浓', model: 'Mizuno Pro Fli-Hi', tagline: '黑镍高颜值锻造铁木杆', distanceMod: 0.02, forgivenessMod: 0.016 },

    // Other Top Brands
    { id: 'xx-hy-xxio13', brand: 'XXIO', brandZh: '丹禄普 XXIO', model: 'XXIO 13 Hybrid', tagline: '超轻松起飞长草救星', distanceMod: 0.01, forgivenessMod: 0.032 },
    { id: 'cb-hy-darkspeed', brand: 'Cobra', brandZh: '眼镜蛇', model: 'Darkspeed Hybrid', tagline: 'PWRSHELL 杆面强爆发', distanceMod: 0.018, forgivenessMod: 0.018 },
    { id: 'sx-hy-zxmk2', brand: 'Srixon', brandZh: '史力胜', model: 'ZX Mk II Hybrid', tagline: '紧凑利落不左拉', distanceMod: 0.018, forgivenessMod: 0.02 },
  ],

  irons: [
    // TaylorMade
    { id: 'tm-ir-p790', brand: 'TaylorMade', brandZh: '泰勒梅', model: 'P·790 (锻造中空)', tagline: '高颜值爆距离之王，破 90 必看', distanceMod: 0.022, forgivenessMod: 0.026 },
    { id: 'tm-ir-p770', brand: 'TaylorMade', brandZh: '泰勒梅', model: 'P·770', tagline: '紧凑中空锻造，控球距离兼得', distanceMod: 0.016, forgivenessMod: 0.018 },
    { id: 'tm-ir-p7cb', brand: 'TaylorMade', brandZh: '泰勒梅', model: 'P·7CB', tagline: '纯正单件软铁锻造精准锁旗', distanceMod: 0.01, forgivenessMod: 0.012 },
    { id: 'tm-ir-qi', brand: 'TaylorMade', brandZh: '泰勒梅', model: 'Qi Irons', tagline: '防右曲超直远距容错铁', distanceMod: 0.02, forgivenessMod: 0.032 },

    // Titleist
    { id: 'ti-ir-t100', brand: 'Titleist', brandZh: '泰特利斯', model: 'T100 (美巡第一铁杆)', tagline: '职业赛场使用率第一精准锻造铁', distanceMod: 0.01, forgivenessMod: 0.014 },
    { id: 'ti-ir-t150', brand: 'Titleist', brandZh: '泰特利斯', model: 'T150', tagline: '速度强化版巡回赛铁杆', distanceMod: 0.018, forgivenessMod: 0.018 },
    { id: 'ti-ir-t200', brand: 'Titleist', brandZh: '泰特利斯', model: 'T200', tagline: '刀背外观 + 高容错爆发距离', distanceMod: 0.02, forgivenessMod: 0.026 },
    { id: 'ti-ir-t350', brand: 'Titleist', brandZh: '泰特利斯', model: 'T350', tagline: '中空高起飞轻松打远铁', distanceMod: 0.022, forgivenessMod: 0.032 },

    // Callaway
    { id: 'cw-ir-apex-ai200', brand: 'Callaway', brandZh: '卡拉威', model: 'Apex Ai200', tagline: '中空锻造 AI 杆面软弹爆发', distanceMod: 0.02, forgivenessMod: 0.024 },
    { id: 'cw-ir-apex-ai300', brand: 'Callaway', brandZh: '卡拉威', model: 'Apex Ai300', tagline: '高容错锻造质感大甜点', distanceMod: 0.02, forgivenessMod: 0.03 },
    { id: 'cw-ir-apex-pro', brand: 'Callaway', brandZh: '卡拉威', model: 'Apex Pro 24', tagline: '单差点做球精英配置', distanceMod: 0.014, forgivenessMod: 0.014 },
    { id: 'cw-ir-aismoke', brand: 'Callaway', brandZh: '卡拉威', model: 'Paradym Ai Smoke Irons', tagline: '超高球速轻松多飞一杆', distanceMod: 0.024, forgivenessMod: 0.03 },

    // PING
    { id: 'pg-ir-i230', brand: 'PING', brandZh: '乒', model: 'i230', tagline: '极致稳定落点与巡回赛手感', distanceMod: 0.012, forgivenessMod: 0.022 },
    { id: 'pg-ir-i530', brand: 'PING', brandZh: '乒', model: 'i530', tagline: '刀背颜值的中空远距炮', distanceMod: 0.022, forgivenessMod: 0.024 },
    { id: 'pg-ir-g440', brand: 'PING', brandZh: '乒', model: 'G440 Irons', tagline: '2025 超稳直线高容错铁杆', distanceMod: 0.02, forgivenessMod: 0.032 },
    { id: 'pg-ir-g430', brand: 'PING', brandZh: '乒', model: 'G430 Irons', tagline: '口碑炸裂的破 90/破百常青铁', distanceMod: 0.018, forgivenessMod: 0.032 },
    { id: 'pg-ir-blueprint-s', brand: 'PING', brandZh: '乒', model: 'Blueprint S', tagline: '顶级锻造控球艺术品', distanceMod: 0.01, forgivenessMod: 0.01 },

    // Mizuno (Forged Kings!)
    { id: 'mz-ir-241', brand: 'Mizuno', brandZh: '美津浓', model: 'Mizuno Pro 241 (纯刀背)', tagline: 'Nothing Feels Like a Mizuno 极致奶油打感', distanceMod: 0.008, forgivenessMod: 0.008 },
    { id: 'mz-ir-243', brand: 'Mizuno', brandZh: '美津浓', model: 'Mizuno Pro 243', tagline: '铜底层锻造巡回赛全能铁', distanceMod: 0.014, forgivenessMod: 0.018 },
    { id: 'mz-ir-245', brand: 'Mizuno', brandZh: '美津浓', model: 'Mizuno Pro 245', tagline: '中空锻造神仙手感 + 暴力距离', distanceMod: 0.022, forgivenessMod: 0.026 },
    { id: 'mz-ir-jpx925-forged', brand: 'Mizuno', brandZh: '美津浓', model: 'JPX925 Forged', tagline: '铬钼软铁锻造高颜值万金油', distanceMod: 0.018, forgivenessMod: 0.024 },
    { id: 'mz-ir-jpx925-hm', brand: 'Mizuno', brandZh: '美津浓', model: 'JPX925 Hot Metal', tagline: '镍铬合金超高容错稳准远', distanceMod: 0.022, forgivenessMod: 0.032 },

    // Other Top Brands
    { id: 'sx-ir-zxi7', brand: 'Srixon', brandZh: '史力胜', model: 'ZXi7 / ZX7 Mk II', tagline: 'V 型杆底切草一流的高手神铁', distanceMod: 0.012, forgivenessMod: 0.018 },
    { id: 'sx-ir-zxi5', brand: 'Srixon', brandZh: '史力胜', model: 'ZXi5 / ZX5 Mk II', tagline: '锻造手感与远距完美平衡', distanceMod: 0.02, forgivenessMod: 0.026 },
    { id: 'xx-ir-xxio13', brand: 'XXIO', brandZh: '丹禄普 XXIO', model: 'XXIO 13 Irons', tagline: '轻巧钛面超高弹道轻松停果岭', distanceMod: 0.016, forgivenessMod: 0.032 },
    { id: 'hm-ir-beres09', brand: 'Honma', brandZh: '本间', model: 'BERES 09 (4星铁杆)', tagline: '日系精工奢华顺滑', distanceMod: 0.016, forgivenessMod: 0.028 },
    { id: 'mi-ir-tc201', brand: 'Miura', brandZh: '三浦技研', model: 'TC-201 Forged', tagline: '日本神级手工锻造天花板', distanceMod: 0.012, forgivenessMod: 0.014 },
  ],

  wedges: [
    // Titleist Vokey
    { id: 'ti-wg-sm10', brand: 'Titleist', brandZh: '泰特利斯 Vokey', model: 'Vokey Design SM10 (52/56/60)', tagline: '全球短杆王者，倒旋咬停果岭', forgivenessMod: 0.028 },
    { id: 'ti-wg-sm9', brand: 'Titleist', brandZh: '泰特利斯 Vokey', model: 'Vokey Design SM9', tagline: '经典多磨角全能挖起杆', forgivenessMod: 0.024 },

    // TaylorMade
    { id: 'tm-wg-mg4', brand: 'TaylorMade', brandZh: '泰勒梅', model: 'MG4 (Milled Grind 4)', tagline: '激光生锈杆面雨天照样猛倒旋', forgivenessMod: 0.026 },
    { id: 'tm-wg-hitoe4', brand: 'TaylorMade', brandZh: '泰勒梅', model: 'Hi-Toe 4 Full Face', tagline: '全杆面沟槽沙坑高抛神杆', forgivenessMod: 0.03 },

    // Callaway
    { id: 'cw-wg-opus', brand: 'Callaway', brandZh: '卡拉威', model: 'Opus / Opus Platinum', tagline: '2025 全新巡回赛倒旋杰作', forgivenessMod: 0.026 },
    { id: 'cw-wg-jawsraw', brand: 'Callaway', brandZh: '卡拉威', model: 'JAWS Raw', tagline: '锋利鲨鱼沟槽一落地就急刹', forgivenessMod: 0.024 },

    // PING
    { id: 'pg-wg-s159', brand: 'PING', brandZh: '乒', model: 's159 Wedge', tagline: '6 种磨角疏水涂层湿草也稳', forgivenessMod: 0.028 },
    { id: 'pg-wg-glide4', brand: 'PING', brandZh: '乒', model: 'Glide 4.0', tagline: '高容错不打厚切杆安心之选', forgivenessMod: 0.03 },

    // Mizuno
    { id: 'mz-wg-t1', brand: 'Mizuno', brandZh: '美津浓', model: 'Mizuno Pro T-1', tagline: '水滴形锻造软铁丝滑切击', forgivenessMod: 0.024 },
    { id: 'mz-wg-t24', brand: 'Mizuno', brandZh: '美津浓', model: 'T24 Forged Wedge', tagline: '日系细腻反馈精准控距', forgivenessMod: 0.024 },

    // Cleveland / Fourteen
    { id: 'cl-wg-rtx6', brand: 'Cleveland', brandZh: '克利夫兰', model: 'RTX 6 ZipCore', tagline: '传奇挖起杆世家高倒旋神作', forgivenessMod: 0.028 },
    { id: 'cl-wg-cbx4', brand: 'Cleveland', brandZh: '克利夫兰', model: 'CBX 4 ZipCore (凹背)', tagline: '凹背高容错沙坑切杆防啃地', forgivenessMod: 0.034 },
    { id: 'ft-wg-rma', brand: 'Fourteen', brandZh: '十四号', model: 'RM-α Forged', tagline: '日系专业短杆口碑品牌', forgivenessMod: 0.024 },
  ],

  putter: [
    // Titleist Scotty Cameron
    { id: 'sc-newport2', brand: 'Titleist', brandZh: 'Scotty Cameron', model: 'Super Select Newport 2', tagline: '老虎同款经典条形推杆图腾', forgivenessMod: 0.024 },
    { id: 'sc-phantom55', brand: 'Titleist', brandZh: 'Scotty Cameron', model: 'Phantom 5.5', tagline: '贾斯汀·托马斯最爱半圆小斜颈', forgivenessMod: 0.028 },
    { id: 'sc-phantom75', brand: 'Titleist', brandZh: 'Scotty Cameron', model: 'Phantom 7.5', tagline: '双翼瞄准线超稳直线推', forgivenessMod: 0.03 },
    { id: 'sc-squareback2', brand: 'Titleist', brandZh: 'Scotty Cameron', model: 'Studio Style Squareback 2', tagline: '宽条稳健兼顾颜值与容错', forgivenessMod: 0.026 },

    // TaylorMade
    { id: 'tm-pt-spider-tourx', brand: 'TaylorMade', brandZh: '泰勒梅', model: 'Spider Tour X (舍夫勒同款)', tagline: '世界第一同款大蜘蛛稳推抓鸟', forgivenessMod: 0.032 },
    { id: 'tm-pt-spider-tour', brand: 'TaylorMade', brandZh: '泰勒梅', model: 'Spider Tour', tagline: 'True Path 白色瞄准通道极稳', forgivenessMod: 0.03 },
    { id: 'tm-pt-tpreserve', brand: 'TaylorMade', brandZh: '泰勒梅', model: 'TP Reserve B11', tagline: '303 不锈钢精铣清脆手感', forgivenessMod: 0.022 },

    // Callaway Odyssey
    { id: 'od-aione-jailbird', brand: 'Callaway', brandZh: 'Odyssey', model: 'Ai-ONE Jailbird Mini', tagline: '黑白斑马瞄准 + AI 偏击不减距', forgivenessMod: 0.032 },
    { id: 'od-aione-7', brand: 'Callaway', brandZh: 'Odyssey', model: 'Ai-ONE #7 (经典獠牙)', tagline: '最畅销獠牙大头推杆', forgivenessMod: 0.032 },
    { id: 'od-aione-rossie', brand: 'Callaway', brandZh: 'Odyssey', model: 'Ai-ONE Rossie S', tagline: '琼·拉姆钟爱的紧凑圆头', forgivenessMod: 0.028 },
    { id: 'od-whitehot-versa', brand: 'Callaway', brandZh: 'Odyssey', model: 'White Hot Versa #7', tagline: '经典白热软垫丝滑滚球', forgivenessMod: 0.028 },

    // PING
    { id: 'pg-pt-pld-anser', brand: 'PING', brandZh: '乒', model: 'PLD Milled Anser', tagline: '条形推杆鼻祖精铣尊享版', forgivenessMod: 0.024 },
    { id: 'pg-pt-pld-tyne4', brand: 'PING', brandZh: '乒', model: 'PLD Milled Prime Tyne 4', tagline: '黑武士双翼超高 MOI 稳推', forgivenessMod: 0.03 },
    { id: 'pg-pt-fetch', brand: 'PING', brandZh: '乒', model: 'PING Fetch (可捡球)', tagline: '稳推之余还能直接杆头捞洞杯球', forgivenessMod: 0.03 },

    // Mizuno
    { id: 'mz-pt-omoi01', brand: 'Mizuno', brandZh: '美津浓', model: 'M.CRAFT OMOI #01', tagline: '重头锻造深蓝离子镀稳控节奏', forgivenessMod: 0.026 },
    { id: 'mz-pt-omoi04', brand: 'Mizuno', brandZh: '美津浓', model: 'M.CRAFT OMOI #04', tagline: '宽底软铁锻造柔和滚球', forgivenessMod: 0.028 },

    // L.A.B. Golf / Bettinardi
    { id: 'lab-df3', brand: 'L.A.B. Golf', brandZh: 'L.A.B. 零扭矩', model: 'DF3 Lie Angle Balanced', tagline: '现象级零扭矩黑科技，推杆不晃', forgivenessMod: 0.035 },
    { id: 'lab-mezz1', brand: 'L.A.B. Golf', brandZh: 'L.A.B. 零扭矩', model: 'MEZZ.1 MAX', tagline: '零扭矩大头巡回赛新宠', forgivenessMod: 0.034 },
    { id: 'bt-queenb6', brand: 'Bettinardi', brandZh: '贝蒂纳尔迪', model: 'Queen B #6', tagline: '蜂窝铣面高奢艺术推杆', forgivenessMod: 0.026 },
  ],
};

export const DEFAULT_BAGS: Record<CoreMemberId, MemberBagConfig> = {
  adx: {
    driver: 'ti-gt3',
    fairwayWood: 'ti-fw-tsr2',
    hybrid: 'cw-hy-apex-uw',
    irons: 'mz-ir-243',
    wedges: 'ti-wg-sm10',
    putter: 'sc-newport2',
    notes: { driver: '9° · Ventus Black 6S', irons: '5-PW · Modus 120S' },
  },
  jhm: {
    driver: 'pg-g430-10k',
    fairwayWood: 'pg-fw-g430-max',
    hybrid: 'pg-hy-g430',
    irons: 'ti-ir-t200',
    wedges: 'ti-wg-sm10',
    putter: 'tm-pt-spider-tourx',
    notes: { driver: '10.5° · Alta J CB S' },
  },
  jmh: {
    driver: 'tm-qi10-max',
    fairwayWood: 'tm-fw-qi35',
    hybrid: 'pg-hy-g430',
    irons: 'tm-ir-p790',
    wedges: 'ti-wg-sm10',
    putter: 'od-aione-jailbird',
    notes: { driver: '10.5° · 破 90 主战一号木', irons: '5-PW · NS Pro 950GH Neo' },
  },
  csl: {
    driver: 'cw-aismoke-max',
    fairwayWood: 'cw-fw-aismoke-max',
    hybrid: 'cw-hy-aismoke',
    irons: 'cw-ir-apex-ai200',
    wedges: 'cw-wg-opus',
    putter: 'od-aione-7',
  },
  clt: {
    driver: 'ti-tsr2',
    fairwayWood: 'tm-fw-stealth2',
    hybrid: 'ti-hy-tsr2',
    irons: 'mz-ir-jpx925-forged',
    wedges: 'cl-wg-rtx6',
    putter: 'sc-phantom55',
  },
  lmz: {
    driver: 'tm-qi35-ls',
    fairwayWood: 'tm-fw-qi35',
    hybrid: 'tm-hy-stealth2-plus',
    irons: 'ti-ir-t150',
    wedges: 'tm-wg-mg4',
    putter: 'lab-df3',
  },
  lj: {
    driver: 'pg-g440-max',
    fairwayWood: 'xx-fw-xxio13',
    hybrid: 'xx-hy-xxio13',
    irons: 'mz-ir-jpx925-hm',
    wedges: 'pg-wg-s159',
    putter: 'pg-pt-pld-tyne4',
  },
};

export function findEquipmentItem(slot: EquipmentSlotId, itemId?: string): EquipmentItem {
  const list = EQUIPMENT_CATALOG[slot];
  return list.find((item) => item.id === itemId) ?? list[0];
}

export function groupEquipmentByBrand(slot: EquipmentSlotId): { brandLabel: string; items: EquipmentItem[] }[] {
  const map = new Map<string, EquipmentItem[]>();
  for (const item of EQUIPMENT_CATALOG[slot]) {
    const key = `${item.brand} · ${item.brandZh}`;
    const arr = map.get(key) ?? [];
    arr.push(item);
    map.set(key, arr);
  }
  return Array.from(map.entries()).map(([brandLabel, items]) => ({ brandLabel, items }));
}

export function resolveMemberBag(
  memberId: string,
  bagsMap?: Record<string, Partial<MemberBagConfig>>,
): MemberBagConfig {
  const key = (memberId in DEFAULT_BAGS ? memberId : 'jmh') as CoreMemberId;
  const base = DEFAULT_BAGS[key];
  const ov = bagsMap?.[memberId];
  return {
    driver: ov?.driver || base.driver,
    fairwayWood: ov?.fairwayWood || base.fairwayWood,
    hybrid: ov?.hybrid || base.hybrid,
    irons: ov?.irons || base.irons,
    wedges: ov?.wedges || base.wedges,
    putter: ov?.putter || base.putter,
    notes: { ...(base.notes ?? {}), ...(ov?.notes ?? {}) },
  };
}

/**
 * Maps an in-game club ID (1W, 3W, 7W, 5I, 7I, 9I, PW, SW, PT) to the player's equipped gear!
 */
export function getEquippedClubForGame(
  clubId: string,
  bag: MemberBagConfig,
): { slot: EquipmentSlotId; item: EquipmentItem } {
  if (clubId === '1W') return { slot: 'driver', item: findEquipmentItem('driver', bag.driver) };
  if (clubId === '3W') return { slot: 'fairwayWood', item: findEquipmentItem('fairwayWood', bag.fairwayWood) };
  if (clubId === '7W' || clubId === 'HY') return { slot: 'hybrid', item: findEquipmentItem('hybrid', bag.hybrid) };
  if (clubId === 'PW' || clubId === 'SW') return { slot: 'wedges', item: findEquipmentItem('wedges', bag.wedges) };
  if (clubId === 'PT') return { slot: 'putter', item: findEquipmentItem('putter', bag.putter) };
  return { slot: 'irons', item: findEquipmentItem('irons', bag.irons) };
}
