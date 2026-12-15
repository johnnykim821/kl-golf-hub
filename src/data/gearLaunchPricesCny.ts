import type { ClubProductEntry } from './gearCatalogTypes';
import type { ShaftProductEntry } from './gearEncyclopediaShafts';
import type { ShoeProductEntry } from './gearEncyclopediaShoes';

/**
 * 全库发布时参考零售价（人民币 ¥）
 * 说明：按各产品全球/中国大陆/亚太首发官方指导价（MSRP）折算整理；
 * 铁杆默认标注 6–7 支常规套杆首发价，木杆/挖起杆/推杆/杆身/球鞋标注单支或单双首发价。
 */

const CLUB_PRICE_OVERRIDES: Record<string, string> = {
  // --- 圈T Circle T (巡回赛定制) ---
  'scotty-ct-009m-tour': '¥38,000–¥120,000+ (巡回赛抽签/GSS 藏家级)',
  'scotty-ct-timeless-gss': '¥36,000–¥150,000+ (SSS/GSS 巡回赛定制)',
  'scotty-ct-masterful-tour': '¥32,000–¥55,000 (巡回赛抽签价)',
  'scotty-ct-tour-rat-1': '¥34,000–¥68,000 (巡回赛定制)',
  'scotty-ct-concept-2-rat': '¥34,000–¥65,000 (巡回赛定制)',
  'scotty-ct-buttonback-t22': '¥42,000–¥95,000 (泰利铜/GSS 限量)',
  'scotty-ct-squareback-fastback': '¥29,800–¥46,000 (巡回赛定制)',
  'scotty-ct-phantom-t5-5': '¥28,800–¥48,000 (巡回赛焊颈定制)',
  'scotty-ct-phantom-t7-5': '¥28,800–¥48,000 (巡回赛焊颈定制)',
  'scotty-ct-phantom-t9-5': '¥28,800–¥45,000 (巡回赛定制)',
  'scotty-ct-phantom-t11-5': '¥28,800–¥45,000 (巡回赛定制)',
  'scotty-ct-golo-tour': '¥29,800–¥48,000 (巡回赛定制)',

  // --- Scotty Cameron 限量版 ---
  'scotty-b3-triple-black-2024': '¥5,880 (限量发售)',
  'scotty-champions-choice-buttonback-2023': '¥6,280 (泰利铜限量)',
  'scotty-xperimental-golo-6-2-2024': '¥6,580 (古铜限量)',
  'scotty-phantom-black-2025': '¥5,880 (暗黑限量)',
  'scotty-phantom-11-long-2024': '¥3,980',

  // --- 顶级铁杆 / 限量款 ---
  'tm-p730-p7tw-2019': '¥16,800 (P·7TW 7支礼盒) / ¥11,800 (P·730)',
  'tm-spider-tour-x-proto-2024': '¥5,680 (全精铣限量)',
  'tm-spider-tour-x-cb-2025': '¥3,280 (38" 平衡)',
  'tm-brnr-mini-driver-2024': '¥3,680',
  'callaway-ai-smoke-ti-340-mini-2024': '¥3,680',
  'titleist-gt280-mini-driver-2025': '¥3,980',
  'mizuno-jpx925-forged-black-2025': '¥12,800 (7支限量黑)',
  'ping-blueprint-t-2024': '¥13,800 (7支套)',
  'ping-blueprint-s-2024': '¥13,800 (7支套)',
  'callaway-apex-tcb-2024': '¥13,600 (7支套)',
  'callaway-apex-cb-mb-2024': '¥13,600 (7支套)',
  'titleist-t100-2023': '¥12,800 (7支套)',
  'titleist-t150-2023': '¥12,800 (7支套)',
  'titleist-t200-2023': '¥12,800 (7支套)',
  'titleist-t350-2023': '¥12,800 (7支套)',

  // --- L.A.B. Golf 零扭矩 ---
  'lab-golf-df3-2024': '¥3,680 (标准) / ¥4,880+ (定制)',
  'lab-golf-oz1-2025': '¥3,680 (标准) / ¥4,880+ (定制)',
  'lab-golf-oz1i-hs-2025': '¥4,280 (标准) / ¥5,280+ (定制)',
  'lab-golf-mezz1-2022': '¥3,680',
  'lab-golf-mezz1-max-2022': '¥3,880',
  'lab-golf-link1-2023': '¥3,680',
  'lab-golf-b2-2020': '¥3,480',
  'lab-golf-df21-2020': '¥3,480',

  // --- 2026 最新旗舰一号木 ---
  'titleist-gts2-driver-2026': '¥5,280',
  'titleist-gts3-driver-2026': '¥5,280',
  'titleist-gts4-driver-2026': '¥5,280',
  'titleist-gt1-driver-2025': '¥5,180',
  'titleist-gt2-driver-2024': '¥5,180',
  'titleist-gt3-driver-2024': '¥5,180',
  'titleist-gt4-driver-2024': '¥5,180',
  'tm-qi4d-driver-2026': '¥5,180',
  'tm-qi35-driver-2025': '¥4,980',
  'tm-qi10-driver-2024': '¥4,880',
  'ping-g440-k-driver-2026': '¥5,180',
  'ping-g440-driver-2025': '¥4,980',
  'ping-g430-max-10k-2024': '¥4,980',
  'callaway-quantum-driver-2026': '¥5,180',
  'callaway-elyte-driver-2025': '¥4,980',
  'callaway-aismoke-driver-2024': '¥4,880',

  // --- 2020 前经典价格 ---
  'tm-m1-driver-2016': '¥3,980',
  'tm-m2-driver-2016': '¥3,280',
  'tm-m3-driver-2018': '¥3,980',
  'tm-m4-driver-2018': '¥3,380',
  'tm-m5-driver-2019': '¥4,280',
  'tm-m6-driver-2019': '¥3,880',
  'tm-m2-fairway-2016': '¥1,980',
  'tm-m2-m4-m6-irons-2017': '¥6,280 (7支套)',
  'tm-p790-2017-2019': '¥10,200 (7支套)',
  'tm-p760-iron-2018': '¥10,800 (7支套)',
  'tm-p750-p770-2017': '¥10,800 (7支套)',
  'titleist-ts2-ts3-driver-2018': '¥3,980',
  'titleist-917-d2-d3-driver-2016': '¥3,880',
  'titleist-718-ap2-iron-2017': '¥10,200 (7支套)',
  'titleist-718-ap3-ap1-iron-2017': '¥9,600 (7支套)',
  'titleist-718-cb-mb-iron-2017': '¥10,200 (7支套)',
  'callaway-epic-flash-driver-2019': '¥4,180',
  'callaway-rogue-driver-2018': '¥3,880',
  'callaway-gbb-epic-driver-2017': '¥3,880',
  'callaway-apex-19-iron-2019': '¥10,200 (7支套)',
  'callaway-apex-cf16-iron-2016': '¥9,600 (7支套)',
  'ping-g410-plus-lst-driver-2019': '¥3,980',
  'ping-g400-max-driver-2018': '¥3,480',
  'ping-i210-iron-2018': '¥8,800 (7支套)',
  'ping-i500-g400-iron-2018': '¥9,200 (i500) / ¥6,800 (G400)',
  'mizuno-jpx919-tour-forged-hm-2018': '¥9,600 (Tour/Forged) / ¥7,200 (HM)',
  'mizuno-mp20-mb-mmc-hmb-2019': '¥10,800 (7支套)',
  'mizuno-mp18-sc-mb-2017': '¥9,800 (7支套)',
  'srixon-z785-z585-irons-2018': '¥8,600 (7支套)',
};

export function getClubLaunchPriceCny(club: ClubProductEntry): string {
  if (club.launchPriceCny) return club.launchPriceCny;
  if (CLUB_PRICE_OVERRIDES[club.id]) return CLUB_PRICE_OVERRIDES[club.id];

  const b = club.brand;
  const yr = club.year;
  const nameLower = `${club.name} ${club.nameEn}`.toLowerCase();

  if (club.category === 'driver') {
    if (b === 'Titleist') return yr >= 2024 ? '¥5,180' : yr >= 2022 ? '¥4,880' : '¥4,380';
    if (b === 'Cobra' || b === 'Srixon / Cleveland' || b === 'Mizuno') {
      return yr >= 2025 ? '¥4,480' : yr >= 2022 ? '¥4,180' : '¥3,680';
    }
    return yr >= 2025 ? '¥4,980' : yr >= 2023 ? '¥4,680' : yr >= 2020 ? '¥4,280' : '¥3,880';
  }

  if (club.category === 'fairway') {
    if (nameLower.includes('mini')) return '¥3,680';
    if (b === 'Titleist') return yr >= 2024 ? '¥3,180' : '¥2,880';
    if (b === 'Cobra' || b === 'Srixon / Cleveland' || b === 'Mizuno') return yr >= 2024 ? '¥2,580' : '¥2,280';
    return yr >= 2024 ? '¥2,880' : yr >= 2021 ? '¥2,580' : '¥2,280';
  }

  if (club.category === 'hybrid') {
    if (b === 'Titleist') return yr >= 2024 ? '¥2,680' : '¥2,380';
    return yr >= 2024 ? '¥2,380' : yr >= 2021 ? '¥2,180' : '¥1,880';
  }

  if (club.category === 'iron') {
    const isForgedPremium = /forged|pro\s*2|mp-|p7|p·7|p8|t100|t150|t200|apex|blueprint|zx7|zxi7|tour|mb|cb|blade/.test(nameLower);
    if (isForgedPremium) {
      if (b === 'Titleist') return yr >= 2023 ? '¥12,800 (7支套)' : '¥11,200 (7支套)';
      return yr >= 2024 ? '¥11,800 (7支套)' : yr >= 2021 ? '¥10,800 (7支套)' : '¥9,600 (7支套)';
    }
    return yr >= 2024 ? '¥8,600 (7支套)' : yr >= 2021 ? '¥7,800 (7支套)' : '¥6,800 (7支套)';
  }

  if (club.category === 'wedge') {
    if (nameLower.includes('vokey') || b === 'Titleist') return yr >= 2024 ? '¥1,580 (单支)' : '¥1,380 (单支)';
    return yr >= 2024 ? '¥1,480 (单支)' : '¥1,280 (单支)';
  }

  // Putter
  if (b === 'Scotty Cameron') {
    if (nameLower.includes('circle t') || nameLower.includes('圈t')) return '¥32,000–¥88,000+ (巡回赛定制)';
    if (yr >= 2025) return '¥3,980';
    if (yr >= 2022) return '¥3,680';
    return '¥3,280';
  }
  if (b === 'L.A.B. Golf') return '¥3,680 (标准) / ¥4,880+ (定制)';
  if (nameLower.includes('toulon')) return yr >= 2022 ? '¥3,680' : '¥3,380';
  if (nameLower.includes('pld') || nameLower.includes('vault') || nameLower.includes('tp reserve') || nameLower.includes('ai-one milled')) {
    return '¥3,580';
  }
  if (nameLower.includes('m.craft') || nameLower.includes('omoi')) return '¥2,880';
  if (nameLower.includes('2-ball') && yr <= 2015) return '¥1,680–¥1,980';
  if (nameLower.includes('ai-dual') || nameLower.includes('square 2 square')) return '¥2,680';
  if (nameLower.includes('spider tour')) return yr >= 2024 ? '¥2,880' : '¥2,480';
  if (b === 'PING') return yr >= 2023 ? '¥2,480' : yr >= 2019 ? '¥2,180' : '¥1,680';
  if (b === 'Srixon / Cleveland') return '¥1,480';
  return yr >= 2024 ? '¥2,480' : yr >= 2020 ? '¥2,180' : '¥1,780';
}

const SHAFT_PRICE_OVERRIDES: Record<string, string> = {
  'autoflex-sf-wood-2020': '¥5,880 (单支)',
  'tpt-power-nitro-wood-2023': '¥4,680 (Nitro) / ¥2,980 (Power)',
  'la-golf-a-series-dj-2022': '¥3,680 (单支)',
  'mitsubishi-diamana-gt-wb-2024': '¥2,680 (单支)',
  'fujikura-ventus-black-plus-2024': '¥2,780 (单支)',
  'fujikura-ventus-blue-plus-2024': '¥2,780 (单支)',
  'fujikura-ventus-red-plus-2024': '¥2,780 (单支)',
  'gd-tour-ad-vf-2024': '¥2,880 (单支)',
  'gd-tour-ad-gc-2025': '¥2,880 (单支)',
  'gd-tour-ad-di-2010': '¥2,680 (单支)',
  'aerotech-steelfiber-2024': '¥580 (单支 · 7支约 ¥4,060)',
  'tt-dg-tour-issue-x100': '¥480 (单支 · 7支约 ¥3,360)',
  'px-lz-iron': '¥380 (单支 · 7支约 ¥2,660)',
};

export function getShaftLaunchPriceCny(shaft: ShaftProductEntry): string {
  if (shaft.launchPriceCny) return shaft.launchPriceCny;
  if (SHAFT_PRICE_OVERRIDES[shaft.id]) return SHAFT_PRICE_OVERRIDES[shaft.id];

  const b = shaft.brand;
  const n = `${shaft.name} ${shaft.series}`.toLowerCase();

  if (shaft.clubUse === 'wood') {
    if (n.includes('autoflex')) return '¥5,880 (单支)';
    if (n.includes('tpt')) return '¥3,880–¥4,680 (单支)';
    if (n.includes('la golf')) return '¥3,480 (单支)';
    if (b === 'Graphite Design (Tour AD)') return shaft.year >= 2022 ? '¥2,880 (单支)' : '¥2,680 (单支)';
    if (b === 'Fujikura (藤仓)') {
      if (n.includes('ventus')) return shaft.year >= 2024 ? '¥2,780 (单支)' : '¥2,580 (单支)';
      if (n.includes('speeder nx')) return '¥2,480 (单支)';
      return '¥2,280 (单支)';
    }
    if (b === 'Mitsubishi Chemical (三菱)') {
      if (n.includes('1k') || n.includes('diamana')) return '¥2,580 (单支)';
      return '¥2,180 (单支)';
    }
    if (b === 'Project X / True Temper') {
      if (n.includes('hand crafted') || n.includes('small batch') || n.includes('hulk')) return '¥2,680 (单支)';
      return '¥2,180 (单支)';
    }
    if (b === 'UST Mamiya / AeroTech') return n.includes('attas') ? '¥2,380 (单支)' : '¥1,280 (单支)';
    if (b === 'Aldila (阿迪拉)' || n.includes('aldila')) return '¥1,880 (单支)';
    return '¥2,180 (单支)';
  }

  if (shaft.clubUse === 'hybrid') {
    if (n.includes('ventus') || n.includes('tour ad') || n.includes('1k')) return '¥1,680–¥1,880 (单支)';
    if (n.includes('steelfiber') || n.includes('axiom')) return '¥880–¥1,180 (单支)';
    return '¥1,180 (单支)';
  }

  if (shaft.clubUse === 'putter') {
    if (n.includes('stability') || n.includes('la golf') || n.includes('breakthrough')) return '¥2,280–¥2,980 (单支)';
    return '¥1,180–¥1,680 (单支)';
  }

  // Iron / Wedge shafts
  const isGraphite =
    /steelfiber|recoil|mmt|axiom|tour ad|mci|graphite|碳|复合/.test(n) ||
    b === 'UST Mamiya / AeroTech' ||
    b === 'Graphite Design (Tour AD)' ||
    b === 'Fujikura (藤仓)' ||
    b === 'Mitsubishi Chemical (三菱)';
  if (isGraphite) {
    if (n.includes('axiom')) return '¥980 (单支 · 7支约 ¥6,860)';
    if (n.includes('tour ad')) return '¥880 (单支 · 7支约 ¥6,160)';
    if (n.includes('steelfiber')) return '¥580 (单支 · 7支约 ¥4,060)';
    if (n.includes('mmt') || n.includes('dart') || n.includes('mci')) return '¥520 (单支 · 7支约 ¥3,640)';
    return '¥480 (单支 · 7支约 ¥3,360)';
  }
  // Steel iron shafts
  if (n.includes('tour issue') || n.includes('c-taper') || n.includes('$-taper')) return '¥450 (单支 · 7支约 ¥3,150)';
  if (n.includes('modus') || n.includes('project x')) return '¥360 (单支 · 7支约 ¥2,520)';
  if (n.includes('zelos') || n.includes('750gh') || n.includes('850gh') || n.includes('950gh')) return '¥290 (单支 · 7支约 ¥2,030)';
  return '¥320 (单支 · 7支约 ¥2,240)';
}

const SHOE_PRICE_OVERRIDES: Record<string, string> = {
  // FootJoy
  'fj-premiere-packard-2024': '¥1,899',
  'fj-premiere-tarlow-2023': '¥1,899',
  'fj-premiere-wilcox-2024': '¥1,899',
  'fj-premiere-field-2023': '¥1,799',
  'fj-premiere-flint-2022': '¥1,799',
  'fj-hyperflex-carbon-2025': '¥1,799 (Carbon) / ¥1,499',
  'fj-hyperflex-boa-2023': '¥1,499',
  'fj-pro-slx-2024': '¥1,499',
  'fj-pro-slx-carbon-2024': '¥1,799',
  'fj-pro-sl-2022': '¥1,399',
  'fj-pro-sl-sport-2022': '¥1,399',
  'fj-tour-alpha-2022': '¥1,899 (双 BOA)',
  'fj-fuel-2024': '¥1,099',
  'fj-quantum-2024': '¥1,499',
  'fj-traditions-2023': '¥1,199',
  'fj-flex-xp-2022': '¥899',
  'fj-contour-casual-2022': '¥1,199',
  'fj-dryjoys-tour-2019': '¥1,699',

  // adidas
  'adidas-tour360-24-2024': '¥1,699',
  'adidas-tour360-24-boa-2024': '¥1,899',
  'adidas-tour360-25-sl-2025': '¥1,699',
  'adidas-tour360-22-2022': '¥1,699',
  'adidas-tour360-xt-sl-2020': '¥1,499',
  'adidas-tour360-xt-2019': '¥1,599',
  'adidas-codechaos-25-2024': '¥1,499',
  'adidas-codechaos-25-boa-2024': '¥1,699',
  'adidas-codechaos-22-2022': '¥1,399 (系带) / ¥1,599 (BOA)',
  'adidas-codechaos-21-2021': '¥1,299',
  'adidas-codechaos-og-2020': '¥1,299',
  'adidas-zg23-2023': '¥1,599',
  'adidas-s2g-sl-2024': '¥899',
  'adidas-samba-mc80-golf-2023': '¥999 (Samba) / ¥1,499 (MC80)',

  // Nike / Jordan
  'nike-victory-tour-4-2025': '¥1,599',
  'nike-victory-tour-3-4-2025': '¥1,499',
  'nike-infinity-tour-next-2-2024': '¥1,399',
  'nike-infinity-tour-boa-2023': '¥1,399 (系带) / ¥1,599 (BOA)',
  'nike-victory-pro-3-4-2024': '¥1,099',
  'nike-free-golf-nn-2024': '¥999',
  'nike-air-max-90-g-2022': '¥1,099',
  'nike-air-max-1-86-og-g-2023': '¥1,199',
  'nike-air-max-270-g-2021': '¥1,199',
  'nike-pegasus-89-g-2024': '¥999',
  'nike-jordan-1-low-g-2024': '¥1,099',
  'nike-jordan-1-high-6-g-2023': '¥1,499 (AJ6 G) / ¥1,399 (AJ1 High G)',
  'nike-jordan-9-11-14-g-2024': '¥1,699 (正代限量)',

  // ECCO
  'ecco-biom-c4-2023': '¥2,399',
  'ecco-biom-h4-h5-2025': '¥2,299',
  'ecco-biom-h4-2021': '¥2,099',
  'ecco-lt1-2024': '¥1,999',
  'ecco-biom-tour-2024': '¥2,299',
  'ecco-s-three-2023': '¥1,999',
  'ecco-classic-hybrid-2023': '¥2,199',

  // G/FORE & Others
  'gfore-mg4-plus-2024': '¥1,899',
  'gfore-gallivanter-2024': '¥1,999',
  'gfore-g112-2023': '¥1,799',
  'payntr-x-004-eightyseven-2024': '¥1,599',
  'puma-phantomcat-nitro-2024': '¥1,399',
  'puma-ignite-avant-2023': '¥1,199',
  'ua-drive-pro-2024': '¥1,399',
  'ua-hovr-drive-spieth-2022': '¥1,299',
  'nb-574-greens-v2-2024': '¥799',
  'skechers-go-golf-pro5-2023': '¥1,199',
};

export function getShoeLaunchPriceCny(shoe: ShoeProductEntry): string {
  if (shoe.launchPriceCny) return shoe.launchPriceCny;
  if (SHOE_PRICE_OVERRIDES[shoe.id]) return SHOE_PRICE_OVERRIDES[shoe.id];
  if (shoe.brand === 'ECCO (爱步)') return '¥2,099';
  if (shoe.brand === 'G/FORE') return '¥1,899';
  if (shoe.brand === 'FootJoy (FJ)') return '¥1,499';
  if (shoe.brand === 'adidas Golf') return '¥1,499';
  if (shoe.brand === 'Nike / Jordan') return '¥1,299';
  return '¥1,199';
}
