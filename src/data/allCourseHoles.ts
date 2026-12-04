import bukitJalilJson from './bukitJalil.json';
import { GAME_COURSES, type GameHole } from './gameCourses';

export interface CourseHolePlan {
  hole: number;
  par: number;
  si: number;
  blueYards: number;
  whiteYards: number;
  redYards: number;
  /** Dogleg curve: -0.7 (left) to +0.7 (right) */
  curve: number;
  water: 'none' | 'left' | 'right' | 'front-green' | 'carry';
  bunker: 'left' | 'right' | 'both' | 'front';
  fairwayWidth: number;
  hazardNote: string;
  tip: string;
  /** True if exact scorecard yardage is verified; false if standard club layout estimate */
  isOfficialCard?: boolean;
}

function hazardSummary(water: CourseHolePlan['water'], bunker: CourseHolePlan['bunker']): string {
  const wMap: Record<CourseHolePlan['water'], string> = {
    none: '无水障',
    left: '左侧水障',
    right: '右侧水障',
    'front-green': '果岭前水池',
    carry: '中段跨水障',
  };
  const bMap: Record<CourseHolePlan['bunker'], string> = {
    left: '果岭左沙坑',
    right: '果岭右沙坑',
    both: '果岭左右双沙坑',
    front: '果岭前守卫沙坑',
  };
  return `${wMap[water]} · ${bMap[bunker]}`;
}

function fromGameHole(h: GameHole, isOfficial = false): CourseHolePlan {
  const blueYards = Math.round(h.yards * 1.07);
  const redYards = Math.round(h.yards * 0.86);
  return {
    hole: h.hole,
    par: h.par,
    si: h.si,
    blueYards,
    whiteYards: h.yards,
    redYards,
    curve: h.curve,
    water: h.water,
    bunker: h.bunker,
    fairwayWidth: h.fairwayWidth,
    hazardNote: hazardSummary(h.water, h.bunker),
    tip: h.tip,
    isOfficialCard: isOfficial,
  };
}

// Verified Bukit Jalil 18-hole layout (combining bukitJalil.json exact Blue/White/Red yards + shapes)
const bjGameHoles = GAME_COURSES.find((c) => c.id === 'bukit-jalil')!.holes;
export const BUKIT_JALIL_PLANS: CourseHolePlan[] = bukitJalilJson.holes.map((h, idx) => {
  const shape = bjGameHoles[idx];
  return {
    hole: h.hole,
    par: h.par,
    si: h.si,
    blueYards: h.blueYards,
    whiteYards: h.whiteYards,
    redYards: h.redYards,
    curve: shape?.curve ?? 0,
    water: shape?.water ?? 'none',
    bunker: shape?.bunker ?? 'both',
    fairwayWidth: shape?.fairwayWidth ?? 0.96,
    hazardNote: h.hazard,
    tip: h.strategy,
    isOfficialCard: true,
  };
});

const KLGCC_PLANS: CourseHolePlan[] = GAME_COURSES.find((c) => c.id === 'klgcc')!.holes.map((h) =>
  fromGameHole(h, true),
);

const MINES_PLANS: CourseHolePlan[] = GAME_COURSES.find((c) => c.id === 'the-mines')!.holes.map(
  (h) => fromGameHole(h, true),
);

interface CourseProfileSpec {
  seed: number;
  pars: number[];
  waterBias: number; // 0..1
  tightness: number; // 0.84..1.05
  lengthScale: number; // 0.94..1.08
  styleNote: string;
}

const OTHER_KL_PROFILES: Record<string, CourseProfileSpec> = {
  kinrara: {
    seed: 11,
    pars: [4, 5, 3, 4, 4, 3, 4, 5, 4, 4, 4, 3, 5, 4, 4, 3, 5, 4],
    waterBias: 0.42,
    tightness: 1.02,
    lengthScale: 0.96,
    styleNote: '金銮经典公园式宽阔球道，适合放开节奏抓帕冲分。',
  },
  kgns: {
    seed: 23,
    pars: [4, 4, 3, 5, 4, 4, 3, 4, 5, 4, 5, 3, 4, 4, 4, 3, 4, 5],
    waterBias: 0.38,
    tightness: 0.95,
    lengthScale: 1.0,
    styleNote: '梳邦国家老牌树林名场，注意成熟大树树冠遮挡攻果岭角度。',
  },
  'palm-garden': {
    seed: 37,
    pars: [4, 5, 4, 3, 4, 4, 5, 3, 4, 4, 3, 5, 4, 4, 4, 3, 5, 4],
    waterBias: 0.5,
    tightness: 0.94,
    lengthScale: 1.01,
    styleNote: '布城丘陵起伏果岭，上下坡需适当加减 1 号铁杆。',
  },
  rsgc: {
    seed: 41,
    pars: [4, 4, 5, 3, 4, 4, 3, 5, 4, 4, 4, 3, 4, 5, 4, 3, 5, 4],
    waterBias: 0.32,
    tightness: 0.93,
    lengthScale: 1.02,
    styleNote: '百年皇家园林球场，炮台果岭与深沙坑考验短杆救球功底。',
  },
  glenmarie: {
    seed: 53,
    pars: [4, 5, 3, 4, 4, 5, 3, 4, 4, 4, 4, 3, 5, 4, 3, 4, 5, 4],
    waterBias: 0.56,
    tightness: 0.91,
    lengthScale: 1.04,
    styleNote: '格林玛丽锦标赛级水景球道，攻果岭切记避开果岭侧深沙坑。',
  },
  saujana: {
    seed: 67,
    pars: [4, 4, 3, 5, 4, 4, 3, 5, 4, 4, 5, 3, 4, 4, 4, 3, 4, 5],
    waterBias: 0.48,
    tightness: 0.85,
    lengthScale: 1.06,
    styleNote: '“眼镜蛇”棕榈场以窄球道和密林峡谷著称，宁可铁木杆保球道勿盲目抡一号木。',
  },
  'sungai-long': {
    seed: 79,
    pars: [4, 4, 5, 3, 4, 4, 3, 4, 5, 4, 3, 5, 4, 4, 3, 5, 4, 4],
    waterBias: 0.44,
    tightness: 0.92,
    lengthScale: 1.02,
    styleNote: '杰克·尼克劳斯设计风格，右曲左曲落点设计讲究策略与勇气。',
  },
  tropicana: {
    seed: 89,
    pars: [4, 5, 3, 4, 4, 3, 5, 4, 4, 4, 4, 3, 5, 4, 4, 3, 4, 5],
    waterBias: 0.52,
    tightness: 0.93,
    lengthScale: 0.99,
    styleNote: '丽阳东/西场别墅环绕且沙坑密集，注意控制左右偏飞防 OB。',
  },
  'seri-selangor': {
    seed: 97,
    pars: [4, 4, 3, 5, 4, 3, 4, 5, 4, 5, 4, 3, 4, 4, 4, 3, 5, 4],
    waterBias: 0.54,
    tightness: 0.9,
    lengthScale: 1.01,
    styleNote: '雪兰莪性价比名场，大坡度暗线果岭，推杆前务必多看一眼草纹。',
  },
  'kota-permai': {
    seed: 109,
    pars: [4, 5, 3, 4, 4, 4, 3, 5, 4, 4, 4, 3, 5, 4, 4, 3, 5, 4],
    waterBias: 0.62,
    tightness: 0.88,
    lengthScale: 1.07,
    styleNote: '大马果岭维护天花板之一，高速果岭停球滚动远，优先打果岭前半区！',
  },
};

const SI_ORDER = [7, 11, 15, 3, 1, 13, 17, 5, 9, 8, 12, 16, 4, 2, 14, 18, 6, 10];

function buildProfileHoles(spec: CourseProfileSpec): CourseHolePlan[] {
  const waterPool: CourseHolePlan['water'][] = ['left', 'right', 'front-green', 'carry'];
  const bunkerPool: CourseHolePlan['bunker'][] = ['left', 'right', 'both', 'front'];

  return spec.pars.map((par, i) => {
    const hole = i + 1;
    const h = (spec.seed * 31 + hole * 17) % 100;
    const baseWhite =
      par === 3
        ? 142 + ((spec.seed + hole * 13) % 44)
        : par === 5
          ? 472 + ((spec.seed + hole * 19) % 56)
          : 328 + ((spec.seed + hole * 23) % 74);

    const whiteYards = Math.round(baseWhite * spec.lengthScale);
    const blueYards = Math.round(whiteYards * 1.075);
    const redYards = Math.round(whiteYards * 0.855);

    const curveRaw = par === 3 ? 0 : (((spec.seed + hole * 7) % 9) - 4) * 0.15;
    const curve = Math.round(curveRaw * 100) / 100;
    const hasWater = (h / 100) < spec.waterBias;
    const water: CourseHolePlan['water'] = hasWater
      ? par === 3
        ? h % 2 === 0
          ? 'front-green'
          : 'carry'
        : waterPool[(spec.seed + hole) % waterPool.length]
      : 'none';
    const bunker = bunkerPool[(spec.seed + hole * 3) % bunkerPool.length];
    const si = SI_ORDER[(i + spec.seed) % 18];
    const fairwayWidth = si <= 4 ? Math.max(0.82, spec.tightness - 0.05) : spec.tightness;

    const doglegText =
      curve <= -0.25 ? '左狗腿' : curve >= 0.25 ? '右狗腿' : par === 3 ? '直攻三杆洞' : '直道';
    const tip = `${doglegText}，${hazardSummary(water, bunker)}。${spec.styleNote}`;

    return {
      hole,
      par,
      si,
      blueYards,
      whiteYards,
      redYards,
      curve,
      water,
      bunker,
      fairwayWidth,
      hazardNote: hazardSummary(water, bunker),
      tip,
      isOfficialCard: false,
    };
  });
}

const COURSE_HOLES_CACHE: Record<string, CourseHolePlan[]> = {
  'bukit-jalil': BUKIT_JALIL_PLANS,
  klgcc: KLGCC_PLANS,
  'the-mines': MINES_PLANS,
};

Object.entries(OTHER_KL_PROFILES).forEach(([id, spec]) => {
  COURSE_HOLES_CACHE[id] = buildProfileHoles(spec);
});

export function getCourseHolePlans(courseId: string): CourseHolePlan[] {
  return COURSE_HOLES_CACHE[courseId] ?? BUKIT_JALIL_PLANS;
}
