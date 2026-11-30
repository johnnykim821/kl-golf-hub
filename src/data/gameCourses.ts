import bukitJalilJson from './bukitJalil.json';

export interface GameHole {
  hole: number;
  par: number;
  si: number;
  yards: number;
  /** Dogleg curve: -1 left, 0 straight, 1 right */
  curve: number;
  /** Water hazard present along hole */
  water: 'none' | 'left' | 'right' | 'front-green' | 'carry';
  /** Bunker placement */
  bunker: 'left' | 'right' | 'both' | 'front';
  /** Fairway width factor (1.0 normal, 0.85 tight, 1.1 wide) */
  fairwayWidth: number;
  tip: string;
}

export interface GameCourse {
  id: string;
  nameZh: string;
  nameEn: string;
  subtitle: string;
  par: number;
  /** Green speed rating (higher = faster, trickier putts) */
  greenSpeed: number;
  greenSpeedLabel: string;
  difficultyLabel: string;
  accentColor: string;
  holes: GameHole[];
}

const bukitJalilHoles: GameHole[] = bukitJalilJson.holes.map((h, idx) => {
  const curves = [0, -0.4, 0.5, 0, -0.6, 0.3, -0.5, 0, 0.6, 0, -0.4, 0.6, 0, -0.3, 0.4, 0, -0.5, 0.2];
  const waters: GameHole['water'][] = [
    'none', 'right', 'left', 'front-green', 'right', 'none', 'left', 'front-green', 'right',
    'none', 'left', 'right', 'front-green', 'none', 'left', 'right', 'carry', 'right',
  ];
  const bunkers: GameHole['bunker'][] = [
    'right', 'front', 'left', 'both', 'both', 'right', 'left', 'both', 'front',
    'left', 'right', 'both', 'front', 'right', 'left', 'both', 'right', 'both',
  ];
  return {
    hole: h.hole,
    par: h.par,
    si: h.si,
    yards: h.whiteYards,
    curve: curves[idx] ?? 0,
    water: waters[idx] ?? 'none',
    bunker: bunkers[idx] ?? 'both',
    fairwayWidth: h.si <= 5 ? 0.88 : 1.02,
    tip: h.strategy,
  };
});

const klgccWestHoles: GameHole[] = [
  { hole: 1, par: 4, si: 7, yards: 378, curve: -0.4, water: 'left', bunker: 'right', fairwayWidth: 0.92, tip: '西场开局四杆洞，左侧水障虎视眈眈，开球靠右稳妥。' },
  { hole: 2, par: 4, si: 3, yards: 406, curve: 0.5, water: 'right', bunker: 'both', fairwayWidth: 0.86, tip: 'PGA 级别长四杆洞，果岭速度快，宁短勿过旗。' },
  { hole: 3, par: 5, si: 11, yards: 515, curve: -0.5, water: 'left', bunker: 'left', fairwayWidth: 0.95, tip: '经典三上五杆洞，第二杆避开左沙坑留 100 码攻果岭。' },
  { hole: 4, par: 3, si: 15, yards: 168, curve: 0, water: 'front-green', bunker: 'right', fairwayWidth: 0.9, tip: '水前炮台三杆洞，选够杆数打果岭中央。' },
  { hole: 5, par: 5, si: 9, yards: 532, curve: 0.6, water: 'right', bunker: 'both', fairwayWidth: 0.92, tip: 'LPGA 标志性抓鸟五杆洞，右狗腿需精准控制落点。' },
  { hole: 6, par: 4, si: 1, yards: 422, curve: -0.6, water: 'left', bunker: 'both', fairwayWidth: 0.84, tip: '西场头号魔鬼洞（SI 1）！守住 +1 就是大赚。' },
  { hole: 7, par: 4, si: 13, yards: 356, curve: 0.3, water: 'none', bunker: 'front', fairwayWidth: 0.96, tip: '短四杆策略洞，用精准铁木杆放球道中路。' },
  { hole: 8, par: 3, si: 17, yards: 152, curve: 0, water: 'right', bunker: 'left', fairwayWidth: 0.92, tip: '风景优美的短三杆洞，注意右侧水塘与果岭暗坡。' },
  { hole: 9, par: 4, si: 5, yards: 394, curve: -0.3, water: 'right', bunker: 'both', fairwayWidth: 0.88, tip: '前九收官洞，果岭暗线极多，推杆轻柔控制力道。' },
  { hole: 10, par: 5, si: 10, yards: 520, curve: 0.4, water: 'left', bunker: 'right', fairwayWidth: 0.94, tip: '后九开局五杆洞，大胆放手一搏争取保帕。' },
  { hole: 11, par: 3, si: 14, yards: 185, curve: 0, water: 'front-green', bunker: 'both', fairwayWidth: 0.88, tip: '较长跨水三杆洞，逆风务必多加一号铁。' },
  { hole: 12, par: 4, si: 4, yards: 410, curve: -0.5, water: 'left', bunker: 'both', fairwayWidth: 0.85, tip: '高难度四杆洞，攻果岭避免打到右侧深沙坑。' },
  { hole: 13, par: 4, si: 16, yards: 342, curve: 0.5, water: 'right', bunker: 'front', fairwayWidth: 0.95, tip: '风险与回报并存的短四杆，稳健两上抢分。' },
  { hole: 14, par: 4, si: 2, yards: 418, curve: 0.4, water: 'right', bunker: 'both', fairwayWidth: 0.84, tip: '后九最难四杆洞（SI 2），果岭双层起伏极快。' },
  { hole: 15, par: 3, si: 12, yards: 174, curve: 0, water: 'carry', bunker: 'left', fairwayWidth: 0.9, tip: '半岛感三杆洞，克服心理压力流畅挥杆！' },
  { hole: 16, par: 4, si: 8, yards: 382, curve: -0.4, water: 'left', bunker: 'right', fairwayWidth: 0.9, tip: '收官冲刺段，保持球道在握即可稳步前进。' },
  { hole: 17, par: 4, si: 6, yards: 396, curve: 0.3, water: 'right', bunker: 'both', fairwayWidth: 0.88, tip: '倒数第二洞，白沙坑视觉压迫强，瞄果岭中心打。' },
  { hole: 18, par: 5, si: 18, yards: 505, curve: -0.4, water: 'front-green', bunker: 'both', fairwayWidth: 0.92, tip: 'KLGCC 传奇收官五杆洞！果岭前大湖环绕，三上稳保帕或抓鸟封王！' },
];

const minesHoles: GameHole[] = [
  { hole: 1, par: 4, si: 9, yards: 360, curve: 0.3, water: 'right', bunker: 'left', fairwayWidth: 0.95, tip: '矿湖畔起手洞，感受 Robert Trent Jones Jr. 的大气开局。' },
  { hole: 2, par: 5, si: 13, yards: 495, curve: -0.5, water: 'left', bunker: 'right', fairwayWidth: 0.98, tip: '沿湖左狗腿五杆洞，别切太狠避开左湖。' },
  { hole: 3, par: 3, si: 15, yards: 158, curve: 0, water: 'carry', bunker: 'right', fairwayWidth: 0.92, tip: '跨矿湖三杆洞，信心挥杆直接过水！' },
  { hole: 4, par: 4, si: 3, yards: 402, curve: 0.5, water: 'right', bunker: 'both', fairwayWidth: 0.88, tip: '矿湖长四杆，湖风明显需提前修风。' },
  { hole: 5, par: 4, si: 7, yards: 375, curve: -0.3, water: 'none', bunker: 'front', fairwayWidth: 0.94, tip: '林荫过渡洞，果岭前大沙坑需打足码数。' },
  { hole: 6, par: 3, si: 17, yards: 142, curve: 0, water: 'left', bunker: 'right', fairwayWidth: 0.94, tip: '短三杆抓鸟好机会。' },
  { hole: 7, par: 4, si: 1, yards: 416, curve: -0.6, water: 'left', bunker: 'both', fairwayWidth: 0.85, tip: 'The Mines 全场 SI 1 难洞，稳扎稳打。' },
  { hole: 8, par: 5, si: 11, yards: 512, curve: 0.4, water: 'right', bunker: 'left', fairwayWidth: 0.94, tip: '三上五杆洞，第二杆放宽阔球道左侧。' },
  { hole: 9, par: 4, si: 5, yards: 388, curve: 0.3, water: 'front-green', bunker: 'both', fairwayWidth: 0.9, tip: '前九收官水前果岭，精准铁杆决胜负。' },
  { hole: 10, par: 4, si: 12, yards: 358, curve: -0.4, water: 'none', bunker: 'right', fairwayWidth: 0.96, tip: '后九热身四杆，顺畅起杆。' },
  { hole: 11, par: 3, si: 14, yards: 176, curve: 0, water: 'right', bunker: 'left', fairwayWidth: 0.9, tip: '湖风侧吹三杆洞，宁偏左不偏右下水。' },
  { hole: 12, par: 4, si: 4, yards: 404, curve: 0.5, water: 'right', bunker: 'both', fairwayWidth: 0.88, tip: '紧贴水岸的右狗腿，第二杆最见真章。' },
  { hole: 13, par: 5, si: 8, yards: 508, curve: -0.4, water: 'left', bunker: 'both', fairwayWidth: 0.94, tip: '风景绝美的矿湖五杆洞，稳健三上保帕。' },
  { hole: 14, par: 4, si: 16, yards: 335, curve: 0.2, water: 'none', bunker: 'front', fairwayWidth: 0.98, tip: '短四杆得分洞，争取标上两推。' },
  { hole: 15, par: 4, si: 2, yards: 412, curve: -0.5, water: 'left', bunker: 'both', fairwayWidth: 0.86, tip: '后九核心考验，避开左侧大湖区。' },
  { hole: 16, par: 3, si: 18, yards: 148, curve: 0, water: 'front-green', bunker: 'both', fairwayWidth: 0.92, tip: '精致岛感三杆洞，果断上果岭。' },
  { hole: 17, par: 4, si: 6, yards: 392, curve: 0.4, water: 'right', bunker: 'left', fairwayWidth: 0.9, tip: '倒数第二洞，控制好开球节奏。' },
  { hole: 18, par: 4, si: 10, yards: 384, curve: -0.3, water: 'front-green', bunker: 'both', fairwayWidth: 0.9, tip: 'Par 71 经典收官洞，跨水攻果岭冲刺会所！' },
];

export const GAME_COURSES: GameCourse[] = [
  {
    id: 'bukit-jalil',
    nameZh: 'Bukit Jalil 主场',
    nameEn: 'Bukit Jalil Golf & Country Resort',
    subtitle: '楼下主场 · 18洞真实标准卡 · 破90主战场',
    par: 72,
    greenSpeed: 1.0,
    greenSpeedLabel: '中速 Stimp 9.0',
    difficultyLabel: '★★★☆☆ 经典主场',
    accentColor: '#14533C',
    holes: bukitJalilHoles,
  },
  {
    id: 'klgcc',
    nameZh: 'KLGCC 旗舰西场',
    nameEn: 'Kuala Lumpur Golf & Country Club (West)',
    subtitle: 'PGA / LPGA 锦标赛级 · 球道窄 · 丝滑快果岭',
    par: 72,
    greenSpeed: 1.24,
    greenSpeedLabel: '极快 Stimp 11.2',
    difficultyLabel: '★★★★★ 锦标赛魔鬼级',
    accentColor: '#9B7218',
    holes: klgccWestHoles,
  },
  {
    id: 'the-mines',
    nameZh: 'The Mines 矿湖名场',
    nameEn: 'The Mines Resort & Golf Club',
    subtitle: 'Par 71 · 震撼露天矿湖水障 · 湖风多变',
    par: 71,
    greenSpeed: 1.12,
    greenSpeedLabel: '较快 Stimp 10.0',
    difficultyLabel: '★★★★☆ 矿湖挑战',
    accentColor: '#1D5E73',
    holes: minesHoles,
  },
];
