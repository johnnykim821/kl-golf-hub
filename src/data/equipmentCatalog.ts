import type { CoreMemberId } from '../types';

export type EquipmentSlotId =
  | 'driver'
  | 'fairwayWood'
  | 'hybrid'
  | 'irons'
  | 'wedges'
  | 'putter';

export type ShaftSlotId = 'driver' | 'fairwayWood' | 'hybrid' | 'irons';

export const SHAFT_ENABLED_SLOTS: ShaftSlotId[] = [
  'driver',
  'fairwayWood',
  'hybrid',
  'irons',
];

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

export interface ShaftItem {
  id: string;
  brand: string;
  brandZh: string;
  model: string;
}

export interface EquipmentSlotMeta {
  id: EquipmentSlotId;
  labelZh: string;
  labelEn: string;
  icon: string;
  description: string;
  hasShaft?: boolean;
}

export interface MemberBagConfig {
  driver: string;
  fairwayWood: string;
  hybrid: string;
  irons: string;
  wedges: string;
  putter: string;
  shafts?: Partial<Record<ShaftSlotId, string>>;
  notes?: Partial<Record<EquipmentSlotId, string>>;
}

export const NONE_EQUIPMENT_ID = 'none';

export const NONE_EQUIPMENT_ITEM: EquipmentItem = {
  id: NONE_EQUIPMENT_ID,
  brand: '无',
  brandZh: '未装备',
  model: '无（球包空置）',
  tagline: '当前未携带此类别球杆',
};

export const EQUIPMENT_SLOTS: EquipmentSlotMeta[] = [
  {
    id: 'driver',
    labelZh: '一号木',
    labelEn: 'Driver',
    icon: '🪵',
    description: '开球距离与容错核心（支持选配杆身）',
    hasShaft: true,
  },
  {
    id: 'fairwayWood',
    labelZh: '球道木',
    labelEn: 'Fairway Wood',
    icon: '🔥',
    description: '3W / 5W 长球道进攻与窄洞稳健开球（支持选配杆身）',
    hasShaft: true,
  },
  {
    id: 'hybrid',
    labelZh: '小鸡腿',
    labelEn: 'Hybrid / Rescue',
    icon: '🍗',
    description: '铁木杆 / 万能救球杆（支持选配杆身）',
    hasShaft: true,
  },
  {
    id: 'irons',
    labelZh: '铁杆组',
    labelEn: 'Iron Set',
    icon: '⚔️',
    description: '5I–PW 精准攻果岭主力配置（支持选配铁杆杆身）',
    hasShaft: true,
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
    { id: 'tm-qi10', brand: 'TaylorMade', brandZh: '泰勒梅', model: 'Qi10', tagline: '平衡距离与高容错标准版，舍夫勒巡回赛主力', distanceMod: 0.02, forgivenessMod: 0.024 },
    { id: 'tm-qi10-max', brand: 'TaylorMade', brandZh: '泰勒梅', model: 'Qi10 MAX', tagline: '经典 10K 容错神杆', distanceMod: 0.012, forgivenessMod: 0.03 },
    { id: 'tm-qi10-ls', brand: 'TaylorMade', brandZh: '泰勒梅', model: 'Qi10 LS', tagline: '低倒旋滑块配重暴力远程炮', distanceMod: 0.026, forgivenessMod: 0.008 },
    { id: 'tm-stealth2-plus', brand: 'TaylorMade', brandZh: '泰勒梅', model: 'Stealth 2 Plus', tagline: '二代红面碳木滑块配重', distanceMod: 0.02, forgivenessMod: 0.012 },
    { id: 'tm-stealth', brand: 'TaylorMade', brandZh: '泰勒梅', model: 'Stealth', tagline: '初代 60 层红面碳木经典之作', distanceMod: 0.018, forgivenessMod: 0.018 },
    { id: 'tm-sim2', brand: 'TaylorMade', brandZh: '泰勒梅', model: 'SIM2', tagline: '经典锻造铝环低旋神杆，无数球手珍藏', distanceMod: 0.022, forgivenessMod: 0.018 },
    { id: 'tm-sim2-max', brand: 'TaylorMade', brandZh: '泰勒梅', model: 'SIM2 MAX', tagline: '经久不衰神级口碑一代目', distanceMod: 0.012, forgivenessMod: 0.026 },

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
    { id: 'tm-fw-stealth2', brand: 'TaylorMade', brandZh: '泰勒梅', model: 'Stealth 2 Fairway', tagline: '二代红面高弹道球道木', distanceMod: 0.015, forgivenessMod: 0.02 },
    { id: 'tm-fw-stealth-3w', brand: 'TaylorMade', brandZh: '泰勒梅', model: 'Stealth 3号木 (3W)', tagline: '3D 碳冠低重心初代爆远 3 号木', distanceMod: 0.02, forgivenessMod: 0.02 },
    { id: 'tm-fw-sim2-5w', brand: 'TaylorMade', brandZh: '泰勒梅', model: 'SIM2 5号木 (5W · Titanium)', tagline: '钛合金 ZATECH 杆面暴力 5 号木神杆', distanceMod: 0.024, forgivenessMod: 0.018 },
    { id: 'tm-fw-sim2-max-3w', brand: 'TaylorMade', brandZh: '泰勒梅', model: 'SIM2 MAX 3号木 (3W)', tagline: '经典 V-Steel 大头超稳 3 号木', distanceMod: 0.018, forgivenessMod: 0.026 },
    { id: 'tm-fw-sim2-max-5w', brand: 'TaylorMade', brandZh: '泰勒梅', model: 'SIM2 MAX 5号木 (5W)', tagline: '球友口耳相传最好打的 5 号木', distanceMod: 0.014, forgivenessMod: 0.028 },
    { id: 'tm-fw-m5-5w', brand: 'TaylorMade', brandZh: '泰勒梅', model: 'M5 5号木 (5W · Titanium)', tagline: '65g 滑块配重双曲杆面，一代传奇钛木', distanceMod: 0.022, forgivenessMod: 0.016 },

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
    { id: 'cw-hy-paradym-4h', brand: 'Callaway', brandZh: '卡拉威', model: 'Paradym 4号 (4H · 21°)', tagline: '钨钢 Speed Cartridge 经典爆款 4 号小鸡腿', distanceMod: 0.018, forgivenessMod: 0.028 },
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
    { id: 'tm-ir-p8cb', brand: 'TaylorMade', brandZh: '泰勒梅', model: 'P·8CB (日版软铁锻造)', tagline: '亚洲限定软铁锻造凹背，丝滑手感与容错兼得', distanceMod: 0.014, forgivenessMod: 0.022 },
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
    { id: 'mz-ir-jpx921-forged', brand: 'Mizuno', brandZh: '美津浓', model: 'JPX 921 Forged', tagline: 'Chromoly 4120 一代神级锻造铁，手感与初速典范', distanceMod: 0.018, forgivenessMod: 0.024 },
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
    { id: 'ti-wg-sm10', brand: 'Titleist', brandZh: '泰特利斯 Vokey', model: 'Vokey Design SM10', tagline: '全球短杆王者，倒旋咬停果岭', forgivenessMod: 0.028 },
    { id: 'ti-wg-sm9', brand: 'Titleist', brandZh: '泰特利斯 Vokey', model: 'Vokey Design SM9', tagline: '经典多磨角全能挖起杆', forgivenessMod: 0.024 },
    { id: 'ti-wg-sm8', brand: 'Titleist', brandZh: '泰特利斯 Vokey', model: 'Vokey Design SM8', tagline: '前移重心扎实击球，经典口碑神杆', forgivenessMod: 0.024 },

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
    { id: 'sc-newport2', brand: 'Titleist', brandZh: 'Scotty Cameron', model: 'Scotty Cameron Super Select Newport 2', tagline: '老虎同款经典条形推杆图腾', forgivenessMod: 0.024 },
    { id: 'sc-phantom55', brand: 'Titleist', brandZh: 'Scotty Cameron', model: 'Scotty Cameron Phantom 5.5', tagline: '贾斯汀·托马斯最爱半圆小斜颈', forgivenessMod: 0.028 },
    { id: 'sc-phantom75', brand: 'Titleist', brandZh: 'Scotty Cameron', model: 'Scotty Cameron Phantom 7.5 (2024/2026)', tagline: '双翼瞄准线 + 小斜颈，超高 MOI 稳推', forgivenessMod: 0.03 },
    { id: 'sc-phantomx75-2022', brand: 'Titleist', brandZh: 'Scotty Cameron', model: 'Scotty Cameron Phantom X 7.5 (2022 实心钢面)', tagline: '2022–2023 经典实心 303 钢面双翼 + Jet Neck 短斜颈', forgivenessMod: 0.03 },
    { id: 'sc-phantomx75-2019', brand: 'Titleist', brandZh: 'Scotty Cameron', model: 'Scotty Cameron Phantom X 7.5 (2019 初代黑铝面)', tagline: '2019–2021 初代黑铝面 + 荧光黄双长轨 + 小斜颈', forgivenessMod: 0.03 },
    { id: 'sc-squareback2', brand: 'Titleist', brandZh: 'Scotty Cameron', model: 'Scotty Cameron Studio Style Squareback 2', tagline: '宽条稳健兼顾颜值与容错', forgivenessMod: 0.026 },

    // TaylorMade
    { id: 'tm-pt-spider-tourx', brand: 'TaylorMade', brandZh: '泰勒梅', model: 'Spider Tour X (舍夫勒同款)', tagline: '世界第一同款大蜘蛛稳推抓鸟', forgivenessMod: 0.032 },
    { id: 'tm-pt-spider-tour', brand: 'TaylorMade', brandZh: '泰勒梅', model: 'Spider Tour', tagline: 'True Path 白色瞄准通道极稳', forgivenessMod: 0.03 },
    { id: 'tm-pt-tpreserve', brand: 'TaylorMade', brandZh: '泰勒梅', model: 'TP Reserve B11', tagline: '303 不锈钢精铣清脆手感', forgivenessMod: 0.022 },

    // Callaway Odyssey
    { id: 'od-2ball', brand: 'Callaway', brandZh: 'Odyssey 奥德赛', model: 'Odyssey 2-Ball 双球推杆 (经典 White Hot / OG)', tagline: '高尔夫史上最经典双白球视觉瞄准神器', forgivenessMod: 0.032 },
    { id: 'od-aid-2ball-2026', brand: 'Callaway', brandZh: 'Odyssey 奥德赛', model: 'Odyssey Ai-DUAL 2-Ball DB (2026 双球)', tagline: '2026 最新双层聚氨酯 AI 杆面 + 19° 前滚沟槽双球', forgivenessMod: 0.035 },
    { id: 'od-aione-2ball', brand: 'Callaway', brandZh: 'Odyssey 奥德赛', model: 'Odyssey Ai-ONE 2-Ball / 2-Ball Jailbird', tagline: 'AI 变厚杆面偏心不丢距，含双球斑马合体版', forgivenessMod: 0.034 },
    { id: 'od-2ball-eleven-ten', brand: 'Callaway', brandZh: 'Odyssey 奥德赛', model: 'Odyssey 2-Ball Eleven / 2-Ball Ten (含 Triple Track)', tagline: '超高 MOI 大头双球 + 前移重心与三线瞄准', forgivenessMod: 0.034 },
    { id: 'od-2ball-fang-classic', brand: 'Callaway', brandZh: 'Odyssey 奥德赛', model: 'Odyssey 2-Ball Fang / O-Works / EXO / 2-Ball Blade', tagline: '獠牙双球、铰链面、红黑 EXO 及大满贯 2-Ball Blade', forgivenessMod: 0.033 },
    { id: 'od-aione-jailbird-std', brand: 'Callaway', brandZh: 'Odyssey 奥德赛', model: 'Ai-ONE Jailbird (标准/Cruiser)', tagline: '美巡赛大爆款斑马纹 Ai-ONE 杆面稳如磐石', forgivenessMod: 0.034 },
    { id: 'od-aione-jailbird', brand: 'Callaway', brandZh: 'Odyssey 奥德赛', model: 'Ai-ONE Jailbird Mini', tagline: '紧凑斑马瞄准 + AI 偏击不减距', forgivenessMod: 0.032 },
    { id: 'od-aione-7', brand: 'Callaway', brandZh: 'Odyssey 奥德赛', model: 'Ai-ONE #7 (经典獠牙)', tagline: '最畅销獠牙大头推杆', forgivenessMod: 0.032 },
    { id: 'od-aione-rossie', brand: 'Callaway', brandZh: 'Odyssey 奥德赛', model: 'Ai-ONE Rossie S', tagline: '琼·拉姆钟爱的紧凑圆头', forgivenessMod: 0.028 },
    { id: 'od-whitehot-versa', brand: 'Callaway', brandZh: 'Odyssey 奥德赛', model: 'White Hot Versa #7', tagline: '经典白热软垫丝滑滚球', forgivenessMod: 0.028 },

    // Odyssey Toulon Design (Premium Milled — Blade / 一字条形 + Mallet Lineup)
    { id: 'od-toulon-madison', brand: 'Odyssey', brandZh: 'Toulon 精铣系列', model: 'Toulon Design Madison (一字条形)', tagline: '经典圆润一字条形，深菱形精铣清脆手感', forgivenessMod: 0.025 },
    { id: 'od-toulon-sandiego', brand: 'Odyssey', brandZh: 'Toulon 精铣系列', model: 'Toulon Design San Diego (一字条形)', tagline: '利落方正 Newport 2 风格一字条形，精准控线', forgivenessMod: 0.025 },
    { id: 'od-toulon-austin', brand: 'Odyssey', brandZh: 'Toulon 精铣系列', model: 'Toulon Design Austin (一字条形)', tagline: '经典复古圆角一字刀背，细腻柔和推击反馈', forgivenessMod: 0.024 },
    { id: 'od-toulon-chicago', brand: 'Odyssey', brandZh: 'Toulon 精铣系列', model: 'Toulon Design Chicago (宽底一字条形)', tagline: '宽底高容错一字条形，颜值与稳定度兼得', forgivenessMod: 0.028 },
    { id: 'od-toulon-rochester', brand: 'Odyssey', brandZh: 'Toulon 精铣系列', model: 'Toulon Design Rochester (流颈一字条形)', tagline: '流颈设计经典一字条形，适合带弧度推击节奏', forgivenessMod: 0.024 },
    { id: 'od-toulon-azalea', brand: 'Odyssey', brandZh: 'Toulon 精铣系列', model: 'Toulon Design Azalea (杜鹃花流颈条形)', tagline: '致敬奥古斯塔，优雅流颈微宽背一字条形', forgivenessMod: 0.026 },
    { id: 'od-toulon-longisland', brand: 'Odyssey', brandZh: 'Toulon 精铣系列', model: 'Toulon Design Long Island (经典一字条形)', tagline: '修长经典鹅颈全精铣屠龙条形', forgivenessMod: 0.025 },
    { id: 'od-toulon-sf', brand: 'Odyssey', brandZh: 'Toulon 精铣系列', model: 'Toulon Design San Francisco (经典条形)', tagline: '纤巧流畅轮廓，职业级敏锐距离手感', forgivenessMod: 0.024 },
    { id: 'od-toulon-lasvegas', brand: 'Odyssey', brandZh: 'Toulon 精铣系列', model: 'Toulon Design Las Vegas (双翼獠牙)', tagline: '谢奥菲勒同款双翼獠牙，超高 MOI 稳推', forgivenessMod: 0.032 },
    { id: 'od-toulon-atlanta', brand: 'Odyssey', brandZh: 'Toulon 精铣系列', model: 'Toulon Design Atlanta (紧凑半圆)', tagline: '小斜颈紧凑半圆槌头，巡回赛热门之选', forgivenessMod: 0.03 },
    { id: 'od-toulon-memphis', brand: 'Odyssey', brandZh: 'Toulon 精铣系列', model: 'Toulon Design Memphis (半圆槌头)', tagline: '经典圆弧稳重槌头，顺直滚球极稳', forgivenessMod: 0.03 },
    { id: 'od-toulon-daytona', brand: 'Odyssey', brandZh: 'Toulon 精铣系列', model: 'Toulon Design Daytona Beach (高MOI獠牙)', tagline: '加长双翼视觉瞄准通道，抗偏击出色', forgivenessMod: 0.032 },
    { id: 'od-toulon-lemans', brand: 'Odyssey', brandZh: 'Toulon 精铣系列', model: 'Toulon Design Le Mans (大头槌头)', tagline: '现代高 MOI 精铣大槌头，稳如磐石', forgivenessMod: 0.032 },

    // PING
    { id: 'pg-pt-pld-anser', brand: 'PING', brandZh: '乒', model: 'PLD Milled Anser', tagline: '条形推杆鼻祖精铣尊享版', forgivenessMod: 0.024 },
    { id: 'pg-pt-2021-anser', brand: 'PING', brandZh: '乒', model: 'PING 2021 Anser / Anser 2 (条形)', tagline: '黑红双密度软面 + 钨钢跟趾配重经典条形', forgivenessMod: 0.028 },
    { id: 'pg-pt-heppler-anser2', brand: 'PING', brandZh: '乒', model: 'PING Heppler Anser 2 (铜黑实心面条形)', tagline: '铜黑撞色全实心金属面，清脆硬朗可调杆长', forgivenessMod: 0.026 },
    { id: 'pg-pt-sigma2-anser', brand: 'PING', brandZh: '乒', model: 'PING Sigma 2 Anser (蓝/红软面可调长)', tagline: '双层超软 Pebax TR 沟槽 + 一键调长经典爆款', forgivenessMod: 0.029 },
    { id: 'pg-pt-vault2-anser', brand: 'PING', brandZh: '乒', model: 'PING Vault 2.0 Dale Anser / Voss (全精铣)', tagline: '303 全 CNC 精铣 TR 变深沟槽，PLD 直系前身', forgivenessMod: 0.026 },
    { id: 'pg-pt-sigmag-anser', brand: 'PING', brandZh: '乒', model: 'PING Sigma G / Cadence TR / Karsten TR Anser', tagline: '经典老款 PING TR 沟槽条形常青系列', forgivenessMod: 0.027 },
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

// ============================================================================
// WOOD / HYBRID SHAFTS (Driver, Fairway Wood, Hybrid) — "Stock" at very bottom
// ============================================================================
export const WOOD_SHAFTS: ShaftItem[] = [
  // Fujikura Ventus VeloCore+ / VeloCore / Speeder
  { id: 'fj-ventus-black-plus', brand: 'Fujikura', brandZh: '藤仓 Ventus', model: 'Ventus Black VeloCore+' },
  { id: 'fj-ventus-blue-plus', brand: 'Fujikura', brandZh: '藤仓 Ventus', model: 'Ventus Blue VeloCore+' },
  { id: 'fj-ventus-red-plus', brand: 'Fujikura', brandZh: '藤仓 Ventus', model: 'Ventus Red VeloCore+' },
  { id: 'fj-ventus-tr-black', brand: 'Fujikura', brandZh: '藤仓 Ventus', model: 'Ventus TR Black (VeloCore)' },
  { id: 'fj-ventus-tr-blue', brand: 'Fujikura', brandZh: '藤仓 Ventus', model: 'Ventus TR Blue (VeloCore)' },
  { id: 'fj-ventus-tr-red', brand: 'Fujikura', brandZh: '藤仓 Ventus', model: 'Ventus TR Red (VeloCore)' },
  { id: 'fj-ventus-hb-blue', brand: 'Fujikura', brandZh: '藤仓 Ventus', model: 'Ventus HB Blue / Black VeloCore (小鸡腿)' },
  { id: 'fj-speeder-nx-blue', brand: 'Fujikura', brandZh: '藤仓 Speeder', model: 'Speeder NX Blue' },
  { id: 'fj-speeder-nx-green', brand: 'Fujikura', brandZh: '藤仓 Speeder', model: 'Speeder NX Green' },
  { id: 'fj-speeder-nx-black', brand: 'Fujikura', brandZh: '藤仓 Speeder', model: 'Speeder NX Black / Violet' },

  // Graphite Design Tour AD — Full Lineup (UB & VR highlighted!)
  { id: 'gd-tourad-ub', brand: 'Graphite Design', brandZh: 'Tour AD 全系', model: 'Tour AD UB' },
  { id: 'gd-tourad-vr', brand: 'Graphite Design', brandZh: 'Tour AD 全系', model: 'Tour AD VR' },
  { id: 'gd-tourad-gc', brand: 'Graphite Design', brandZh: 'Tour AD 全系', model: 'Tour AD GC (2025新款)' },
  { id: 'gd-tourad-vf', brand: 'Graphite Design', brandZh: 'Tour AD 全系', model: 'Tour AD VF (老虎同款)' },
  { id: 'gd-tourad-cq', brand: 'Graphite Design', brandZh: 'Tour AD 全系', model: 'Tour AD CQ' },
  { id: 'gd-tourad-hd', brand: 'Graphite Design', brandZh: 'Tour AD 全系', model: 'Tour AD HD' },
  { id: 'gd-tourad-xc', brand: 'Graphite Design', brandZh: 'Tour AD 全系', model: 'Tour AD XC' },
  { id: 'gd-tourad-iz', brand: 'Graphite Design', brandZh: 'Tour AD 全系', model: 'Tour AD IZ' },
  { id: 'gd-tourad-tp', brand: 'Graphite Design', brandZh: 'Tour AD 全系', model: 'Tour AD TP' },
  { id: 'gd-tourad-di', brand: 'Graphite Design', brandZh: 'Tour AD 全系', model: 'Tour AD DI (传奇橙杆)' },
  { id: 'gd-tourad-bb', brand: 'Graphite Design', brandZh: 'Tour AD 全系', model: 'Tour AD BB' },
  { id: 'gd-tourad-gp', brand: 'Graphite Design', brandZh: 'Tour AD 全系', model: 'Tour AD GP' },
  { id: 'gd-tourad-mj', brand: 'Graphite Design', brandZh: 'Tour AD 全系', model: 'Tour AD MJ' },
  { id: 'gd-tourad-mt', brand: 'Graphite Design', brandZh: 'Tour AD 全系', model: 'Tour AD MT' },
  { id: 'gd-tourad-gt', brand: 'Graphite Design', brandZh: 'Tour AD 全系', model: 'Tour AD GT' },
  { id: 'gd-tourad-dj', brand: 'Graphite Design', brandZh: 'Tour AD 全系', model: 'Tour AD DJ' },
  { id: 'gd-tourad-pt', brand: 'Graphite Design', brandZh: 'Tour AD 全系', model: 'Tour AD PT' },
  { id: 'gd-tourad-ev', brand: 'Graphite Design', brandZh: 'Tour AD 全系', model: 'Tour AD EV' },
  { id: 'gd-tourad-md', brand: 'Graphite Design', brandZh: 'Tour AD 全系', model: 'Tour AD QuattroTech (MD)' },
  { id: 'gd-tourad-hy', brand: 'Graphite Design', brandZh: 'Tour AD 全系', model: 'Tour AD HY / DI Hybrid (小鸡腿)' },

  // Mitsubishi Diamana — Full Lineup (PD highlighted!)
  { id: 'mc-diamana-pd', brand: 'Mitsubishi', brandZh: '三菱 Diamana', model: 'Diamana PD' },
  { id: 'mc-diamana-wb', brand: 'Mitsubishi', brandZh: '三菱 Diamana', model: 'Diamana WB (White Board)' },
  { id: 'mc-diamana-bb', brand: 'Mitsubishi', brandZh: '三菱 Diamana', model: 'Diamana BB (Blue Board)' },
  { id: 'mc-diamana-rb', brand: 'Mitsubishi', brandZh: '三菱 Diamana', model: 'Diamana RB (Red Board)' },
  { id: 'mc-diamana-gt', brand: 'Mitsubishi', brandZh: '三菱 Diamana', model: 'Diamana GT' },
  { id: 'mc-diamana-ws', brand: 'Mitsubishi', brandZh: '三菱 Diamana', model: 'Diamana WS' },
  { id: 'mc-diamana-tb', brand: 'Mitsubishi', brandZh: '三菱 Diamana', model: 'Diamana TB' },
  { id: 'mc-diamana-zf', brand: 'Mitsubishi', brandZh: '三菱 Diamana', model: 'Diamana ZF' },
  { id: 'mc-diamana-df', brand: 'Mitsubishi', brandZh: '三菱 Diamana', model: 'Diamana DF' },
  { id: 'mc-diamana-bf', brand: 'Mitsubishi', brandZh: '三菱 Diamana', model: 'Diamana BF' },
  { id: 'mc-diamana-rf', brand: 'Mitsubishi', brandZh: '三菱 Diamana', model: 'Diamana RF' },
  { id: 'mc-diamana-dlim', brand: 'Mitsubishi', brandZh: '三菱 Diamana', model: 'Diamana D-Limited' },
  { id: 'mc-diamana-thump', brand: 'Mitsubishi', brandZh: '三菱 Diamana', model: 'Diamana Thump Hybrid (小鸡腿)' },

  // Mitsubishi TENSEI — Full Lineup (Orange CK Series highlighted!)
  { id: 'mc-tensei-ck-pro-orange', brand: 'Mitsubishi', brandZh: '三菱 TENSEI', model: 'TENSEI CK Pro Orange (Orange CK Series)' },
  { id: 'mc-tensei-ck-orange', brand: 'Mitsubishi', brandZh: '三菱 TENSEI', model: 'TENSEI CK Series Orange' },
  { id: 'mc-tensei-ck-pro-white', brand: 'Mitsubishi', brandZh: '三菱 TENSEI', model: 'TENSEI CK Pro White' },
  { id: 'mc-tensei-ck-pro-blue', brand: 'Mitsubishi', brandZh: '三菱 TENSEI', model: 'TENSEI CK Pro Blue' },
  { id: 'mc-tensei-1k-pro-orange', brand: 'Mitsubishi', brandZh: '三菱 TENSEI', model: 'TENSEI 1K Pro Orange' },
  { id: 'mc-tensei-1k-pro-white', brand: 'Mitsubishi', brandZh: '三菱 TENSEI', model: 'TENSEI 1K Pro White' },
  { id: 'mc-tensei-1k-pro-blue', brand: 'Mitsubishi', brandZh: '三菱 TENSEI', model: 'TENSEI 1K Pro Blue' },
  { id: 'mc-tensei-1k-pro-red', brand: 'Mitsubishi', brandZh: '三菱 TENSEI', model: 'TENSEI 1K Pro Red' },
  { id: 'mc-tensei-1k-black', brand: 'Mitsubishi', brandZh: '三菱 TENSEI', model: 'TENSEI 1K Black' },
  { id: 'mc-tensei-av-white', brand: 'Mitsubishi', brandZh: '三菱 TENSEI', model: 'TENSEI AV Raw White / Blue / Orange' },

  // Other Major Wood Shaft Brands
  { id: 'px-hzrdus-black-rdx', brand: 'Project X', brandZh: 'Project X / HZRDUS', model: 'HZRDUS Smoke Black RDX' },
  { id: 'px-hzrdus-gen4-black', brand: 'Project X', brandZh: 'Project X / HZRDUS', model: 'HZRDUS Black Gen 4 / Gen 5' },
  { id: 'px-denali-blue', brand: 'Project X', brandZh: 'Project X / HZRDUS', model: 'Denali Blue / Black' },
  { id: 'ust-attas-king', brand: 'UST Mamiya', brandZh: 'UST Mamiya', model: 'ATTAS KING / RX SUNRISE' },
  { id: 'ust-attas-daaas', brand: 'UST Mamiya', brandZh: 'UST Mamiya', model: 'ATTAS DAAAS / THE ATTAS V2' },
  { id: 'ust-linq-blue', brand: 'UST Mamiya', brandZh: 'UST Mamiya', model: 'LIN-Q M40X Blue / Black' },
  { id: 'af-sf505', brand: 'AutoFlex', brandZh: 'AutoFlex 韩国黑科技', model: 'AutoFlex SF505 / SF505X' },
  { id: 'la-aseries', brand: 'LA Golf', brandZh: 'LA Golf', model: 'LA Golf A-Series / DJ Series' },
  { id: 'al-rogue-white', brand: 'Aldila', brandZh: 'Aldila', model: 'Rogue White 130 MSI / Ascent' },
  { id: 'kbs-td', brand: 'KBS', brandZh: 'KBS', model: 'KBS TD / Tour Hybrid Prototype' },

  // MUST BE AT VERY BOTTOM: Stock
  { id: 'stock', brand: 'Stock', brandZh: '原厂标配', model: 'Stock（原厂标配杆身）' },
];

// ============================================================================
// IRON SHAFTS — NS PRO 950, MODUS 105 & all major steel/graphite shafts + Stock at bottom
// ============================================================================
export const IRON_SHAFTS: ShaftItem[] = [
  // Nippon Shaft (N.S.PRO / MODUS3)
  { id: 'np-950gh', brand: 'Nippon Shaft', brandZh: '日本杆身 N.S.PRO', model: 'N.S.PRO 950GH' },
  { id: 'np-950gh-neo', brand: 'Nippon Shaft', brandZh: '日本杆身 N.S.PRO', model: 'N.S.PRO 950GH neo' },
  { id: 'np-modus-105', brand: 'Nippon Shaft', brandZh: '日本杆身 N.S.PRO', model: 'N.S.PRO MODUS³ Tour 105' },
  { id: 'np-modus-115', brand: 'Nippon Shaft', brandZh: '日本杆身 N.S.PRO', model: 'N.S.PRO MODUS³ Tour 115' },
  { id: 'np-modus-120', brand: 'Nippon Shaft', brandZh: '日本杆身 N.S.PRO', model: 'N.S.PRO MODUS³ Tour 120' },
  { id: 'np-modus-125', brand: 'Nippon Shaft', brandZh: '日本杆身 N.S.PRO', model: 'N.S.PRO MODUS³ System3 Tour 125' },
  { id: 'np-modus-130', brand: 'Nippon Shaft', brandZh: '日本杆身 N.S.PRO', model: 'N.S.PRO MODUS³ Tour 130' },
  { id: 'np-850gh-neo', brand: 'Nippon Shaft', brandZh: '日本杆身 N.S.PRO', model: 'N.S.PRO 850GH / 850GH neo' },
  { id: 'np-zelos-7-8', brand: 'Nippon Shaft', brandZh: '日本杆身 N.S.PRO', model: 'N.S.PRO Zelos 7 / Zelos 8 (超轻钢)' },

  // True Temper Dynamic Gold
  { id: 'tt-dg-s200', brand: 'True Temper', brandZh: 'Dynamic Gold', model: 'Dynamic Gold S200 / S300' },
  { id: 'tt-dg-x100', brand: 'True Temper', brandZh: 'Dynamic Gold', model: 'Dynamic Gold X100 (Tour Issue)' },
  { id: 'tt-dg-120', brand: 'True Temper', brandZh: 'Dynamic Gold', model: 'Dynamic Gold 120 (S200 / S300)' },
  { id: 'tt-dg-105', brand: 'True Temper', brandZh: 'Dynamic Gold', model: 'Dynamic Gold 105 (S200 / R300)' },
  { id: 'tt-dg-95', brand: 'True Temper', brandZh: 'Dynamic Gold', model: 'Dynamic Gold 95 (S200 / R300)' },
  { id: 'tt-dg-mid115', brand: 'True Temper', brandZh: 'Dynamic Gold', model: 'Dynamic Gold MID 115' },
  { id: 'tt-elevate-95', brand: 'True Temper', brandZh: 'Dynamic Gold', model: 'Elevate MPH 95 / Tour' },

  // Project X
  { id: 'px-ir-std', brand: 'Project X', brandZh: 'Project X 铁杆', model: 'Project X (5.5 / 6.0 / 6.5)' },
  { id: 'px-ir-lz', brand: 'Project X', brandZh: 'Project X 铁杆', model: 'Project X LZ (5.5 / 6.0 / 6.5)' },
  { id: 'px-ir-io', brand: 'Project X', brandZh: 'Project X 铁杆', model: 'Project X IO (5.5 / 6.0)' },

  // KBS
  { id: 'kbs-tour', brand: 'KBS', brandZh: 'KBS 铁杆', model: 'KBS Tour' },
  { id: 'kbs-tour-lite', brand: 'KBS', brandZh: 'KBS 铁杆', model: 'KBS Tour Lite' },
  { id: 'kbs-staper', brand: 'KBS', brandZh: 'KBS 铁杆', model: 'KBS $-Taper / $-Taper Lite' },
  { id: 'kbs-ctaper', brand: 'KBS', brandZh: 'KBS 铁杆', model: 'KBS C-Taper / C-Taper Lite' },
  { id: 'kbs-max85', brand: 'KBS', brandZh: 'KBS 铁杆', model: 'KBS MAX MT 85' },

  // Premium Graphite Iron Shafts
  { id: 'at-steelfiber', brand: 'Aerotech', brandZh: '碳素铁杆身', model: 'SteelFiber i80 / i95 / i110' },
  { id: 'fj-axiom', brand: 'Fujikura', brandZh: '碳素铁杆身', model: 'Fujikura Axiom 75 / 105 / 125 (VeloCore)' },
  { id: 'fj-mci', brand: 'Fujikura', brandZh: '碳素铁杆身', model: 'Fujikura MCI 60 / 80 / 100' },
  { id: 'mc-mmt', brand: 'Mitsubishi', brandZh: '碳素铁杆身', model: 'Mitsubishi MMT 85 / 105 / 125' },
  { id: 'mc-oti', brand: 'Mitsubishi', brandZh: '碳素铁杆身', model: 'Mitsubishi OT Iron (OTI)' },
  { id: 'ust-recoil', brand: 'UST Mamiya', brandZh: '碳素铁杆身', model: 'UST Recoil 95 / 110 / Dart' },
  { id: 'gd-tourad-iron', brand: 'Graphite Design', brandZh: '碳素铁杆身', model: 'Tour AD Iron (AD-75 / AD-85 / AD-95)' },
  { id: 'la-lseries', brand: 'LA Golf', brandZh: '碳素铁杆身', model: 'LA Golf L-Series' },

  // MUST BE AT VERY BOTTOM: Stock
  { id: 'stock', brand: 'Stock', brandZh: '原厂标配', model: 'Stock（原厂标配杆身）' },
];

export const DEFAULT_BAGS: Record<CoreMemberId, MemberBagConfig> = {
  adx: {
    driver: 'ti-gt3',
    fairwayWood: 'ti-fw-tsr2',
    hybrid: 'cw-hy-apex-uw',
    irons: 'mz-ir-243',
    wedges: 'ti-wg-sm10',
    putter: 'sc-newport2',
    shafts: {
      driver: 'fj-ventus-black-plus',
      fairwayWood: 'gd-tourad-ub',
      hybrid: 'gd-tourad-hy',
      irons: 'np-modus-120',
    },
    notes: { driver: '9° · 6S', irons: '5-PW' },
  },
  jhm: {
    driver: 'pg-g430-10k',
    fairwayWood: 'pg-fw-g430-max',
    hybrid: 'pg-hy-g430',
    irons: 'ti-ir-t200',
    wedges: 'ti-wg-sm10',
    putter: 'tm-pt-spider-tourx',
    shafts: {
      driver: 'gd-tourad-vr',
      fairwayWood: 'gd-tourad-vr',
      hybrid: 'stock',
      irons: 'np-modus-105',
    },
    notes: { driver: '10.5°' },
  },
  jmh: {
    driver: 'tm-qi10-max',
    fairwayWood: 'tm-fw-sim2-max-5w',
    hybrid: 'pg-hy-g430',
    irons: 'tm-ir-p790',
    wedges: 'ti-wg-sm10',
    putter: 'od-aione-jailbird',
    shafts: {
      driver: 'fj-ventus-blue-plus',
      fairwayWood: 'mc-diamana-pd',
      hybrid: 'stock',
      irons: 'np-950gh-neo',
    },
    notes: { driver: '10.5° · 破 90 主战一号木' },
  },
  csl: {
    driver: 'cw-aismoke-max',
    fairwayWood: 'cw-fw-aismoke-max',
    hybrid: 'cw-hy-paradym-4h',
    irons: 'cw-ir-apex-ai200',
    wedges: 'cw-wg-opus',
    putter: 'od-aione-7',
    shafts: {
      driver: 'mc-tensei-ck-pro-orange',
      fairwayWood: 'stock',
      hybrid: 'stock',
      irons: 'np-950gh',
    },
  },
  clt: {
    driver: 'ti-tsr2',
    fairwayWood: 'tm-fw-stealth-3w',
    hybrid: 'ti-hy-tsr2',
    irons: 'mz-ir-jpx921-forged',
    wedges: 'ti-wg-sm8',
    putter: 'sc-phantom75',
    shafts: {
      driver: 'gd-tourad-ub',
      fairwayWood: 'stock',
      hybrid: 'stock',
      irons: 'np-modus-105',
    },
  },
  lmz: {
    driver: 'tm-qi10-ls',
    fairwayWood: 'tm-fw-sim2-5w',
    hybrid: 'tm-hy-stealth2-plus',
    irons: 'tm-ir-p8cb',
    wedges: 'tm-wg-mg4',
    putter: 'od-2ball',
    shafts: {
      driver: 'fj-ventus-black-plus',
      fairwayWood: 'mc-tensei-ck-pro-orange',
      hybrid: 'stock',
      irons: 'tt-dg-s200',
    },
  },
  lj: {
    driver: 'pg-g440-max',
    fairwayWood: 'xx-fw-xxio13',
    hybrid: 'xx-hy-xxio13',
    irons: 'mz-ir-jpx925-hm',
    wedges: 'pg-wg-s159',
    putter: 'od-aione-jailbird-std',
    shafts: {
      driver: 'stock',
      fairwayWood: 'stock',
      hybrid: 'stock',
      irons: 'np-950gh',
    },
  },
};

export function findEquipmentItem(slot: EquipmentSlotId, itemId?: string): EquipmentItem {
  if (itemId === NONE_EQUIPMENT_ID) return NONE_EQUIPMENT_ITEM;
  const list = EQUIPMENT_CATALOG[slot];
  return list.find((item) => item.id === itemId) ?? list[0];
}

export function getShaftCatalogForSlot(slot: ShaftSlotId): ShaftItem[] {
  return slot === 'irons' ? IRON_SHAFTS : WOOD_SHAFTS;
}

export function findShaftItem(slot: ShaftSlotId, shaftId?: string): ShaftItem {
  const list = getShaftCatalogForSlot(slot);
  return list.find((s) => s.id === shaftId) ?? list[list.length - 1]; // default: Stock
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

export function groupShaftsByBrand(slot: ShaftSlotId): { brandLabel: string; items: ShaftItem[] }[] {
  const map = new Map<string, ShaftItem[]>();
  for (const item of getShaftCatalogForSlot(slot)) {
    // Keep Stock separate at very bottom outside grouped brands
    if (item.id === 'stock') continue;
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
    shafts: { ...(base.shafts ?? {}), ...(ov?.shafts ?? {}) },
    notes: { ...(base.notes ?? {}), ...(ov?.notes ?? {}) },
  };
}

/**
 * Maps an in-game club ID (1W, 3W, HY, 5I, 7I, 9I, PW, SW, PT) to the player's equipped gear!
 */
export function getEquippedClubForGame(
  clubId: string,
  bag: MemberBagConfig,
): { slot: EquipmentSlotId; item: EquipmentItem; shaft?: ShaftItem } {
  if (clubId === '1W') {
    return {
      slot: 'driver',
      item: findEquipmentItem('driver', bag.driver),
      shaft: findShaftItem('driver', bag.shafts?.driver),
    };
  }
  if (clubId === '3W') {
    return {
      slot: 'fairwayWood',
      item: findEquipmentItem('fairwayWood', bag.fairwayWood),
      shaft: findShaftItem('fairwayWood', bag.shafts?.fairwayWood),
    };
  }
  if (clubId === '7W' || clubId === 'HY') {
    return {
      slot: 'hybrid',
      item: findEquipmentItem('hybrid', bag.hybrid),
      shaft: findShaftItem('hybrid', bag.shafts?.hybrid),
    };
  }
  if (clubId === 'PW' || clubId === 'SW') {
    return { slot: 'wedges', item: findEquipmentItem('wedges', bag.wedges) };
  }
  if (clubId === 'PT') {
    return { slot: 'putter', item: findEquipmentItem('putter', bag.putter) };
  }
  return {
    slot: 'irons',
    item: findEquipmentItem('irons', bag.irons),
    shaft: findShaftItem('irons', bag.shafts?.irons),
  };
}
