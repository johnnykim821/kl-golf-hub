import { medalDate, type Medal, type MedalKind, type MedalRarity } from './careerMedals';

// Five distinct rarity finishes: bronze relief, silver metal, gold relief,
// amethyst & gold, and obsidian black-gold diamond with exclusive aura.
const rarityPalette: Record<
  MedalRarity,
  { dark: string; jewel: string; mid: string; low: string; light: string; accent: string; tag: string; stars: number }
> = {
  common: {
    dark: '#22150e',
    jewel: '#5a3621',
    mid: '#d99c6b',
    low: '#7c4a27',
    light: '#f7d5b4',
    accent: '#c27b48',
    tag: '普通 · 古铜',
    stars: 1,
  },
  rare: {
    dark: '#0e1929',
    jewel: '#29496e',
    mid: '#ceddec',
    low: '#687e96',
    light: '#f4f9ff',
    accent: '#98c1eb',
    tag: '稀有 · 白银',
    stars: 2,
  },
  epic: {
    dark: '#061d19',
    jewel: '#14614a',
    mid: '#ffe29c',
    low: '#a26522',
    light: '#fff5c6',
    accent: '#f0be59',
    tag: '史诗 · 黄金',
    stars: 3,
  },
  legendary: {
    dark: '#190b2c',
    jewel: '#54237e',
    mid: '#ffd884',
    low: '#8f591c',
    light: '#fff2cc',
    accent: '#d69eff',
    tag: '传说 · 紫晶',
    stars: 4,
  },
  mythic: {
    dark: '#07080d',
    jewel: '#202433',
    mid: '#ffd978',
    low: '#7c5a18',
    light: '#fffaf0',
    accent: '#9eeeff',
    tag: '神话 · 黑金钻石',
    stars: 5,
  },
};

const lockedPalette = {
  dark: '#1c2321',
  jewel: '#333d3a',
  mid: '#87938f',
  low: '#4b5552',
  light: '#b5bfbc',
  accent: '#717d79',
  tag: '待解锁',
  stars: 0,
};

const symbols: Record<MedalKind, string> = {
  score: '<path d="M-39 -21L-20 -7L0 -31L20 -7L39 -21L30 12H-30Z M-29 17H29V23H-29Z"/><circle cy="-35" r="4"/>',
  birdies: '<path d="M-55 -18Q-25 -12 -7 -2Q-25 -19 -26 -38Q4 -15 12 -13Q22 -24 33 -15L49 -12L33 -7Q22 -6 12 7Q-5 22 -36 12L-52 20L-45 5L-27 4Q-50 -6 -55 -18Z"/><circle cx="26" cy="-13" r="2.5" fill="#0c2746"/>',
  pars: '<path d="M-10 -35H-5V20H-10ZM-3 -34Q10 -40 30 -25L-3 -12Z"/><path d="M-16 11C-57 12 -50 31 0 30S48 8 4 11V15C31 17 31 23 0 23S-29 17 -16 15Z"/>',
  comeback: '<path d="M0 -37C16 -19 25 -6 22 10C19 23 9 29 0 29C-11 29 -22 21 -22 8C-22 -4 -14 -14 -7 -21C-7 -12 -3 -8 2 -6C-3 -17 -3 -27 0 -37Z M0 -6C7 2 10 8 9 15C8 20 4 23 0 23C-5 23 -9 19 -9 14C-9 8 -5 2 0 -6Z"/>',
  friendship: '<path d="M-34 -26L22 24L16 30L-40 -20Z M34 -26L-22 24L-16 30L40 -20Z"/><circle cx="-30" cy="-24" r="6"/><circle cx="30" cy="-24" r="6"/><path d="M0 -34L8 -20L0 -6L-8 -20Z"/>',
  persistence: '<path d="M0 -35L28 -23V-2C28 15 16 27 0 33C-16 27 -28 15 -28 -2V-23Z M0 -25L-18 -17V-2C-18 10 -10 19 0 24C10 19 18 10 18 -2V-17Z"/><path d="M0 -14L4 -4L14 -4L6 2L9 12L0 6L-9 12L-6 2L-14 -4L-4 -4Z"/>',
  event: '<path d="M-24 -30H24V-12C24 2 14 12 0 14C-14 12 -24 2 -24 -12Z M-24 -24H-36V-14C-36 -5 -30 0 -22 0V-6C-27 -6 -30 -9 -30 -14V-18H-24Z M24 -24H36V-14C36 -5 30 0 22 0V-6C27 -6 30 -9 30 -14V-18H24Z M-5 14H5V24H18V30H-18V24H-5Z"/>',
};

function xml(s: string) {
  return s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}

const repeat = (n: number, draw: (i: number) => string) => Array.from({ length: n }, (_, i) => draw(i)).join('');
const laurel = repeat(11, i => `<g transform="rotate(${i * 9 - 14}) translate(0 195)">
  <path d="M0 1Q10 -15 33 -13Q24 0 0 1M0 1Q14 17 38 17Q24 2 0 1"/>
</g>`);
const facets = repeat(36, i => `<path transform="rotate(${10 * i})" d="M-11 -150L0 -77L11 -150Z" opacity=".06"/>`);
const mythicRays = repeat(16, i => `<path transform="rotate(${22.5 * i})" d="M-6 -225L0 -155L6 -225Z" opacity=".2"/>`);
const greens = repeat(15, i => `<path d="M0 ${505 + i * 13} C190 ${464 + i * 13} 317 ${648 + i * 5} 600 ${450 + i * 13}"/>`);

export function artwork(m: Medal) {
  const p = m.unlocked ? rarityPalette[m.rarity] : lockedPalette;
  const date = medalDate(m);
  const badgeText = m.badge;
  const badgeSize = badgeText.length >= 4 ? 76 : badgeText.length === 3 ? 98 : 122;
  const holder = m.partner ? `${m.name} × ${m.partner}` : m.name;
  const holderSize = holder.length > 8 ? 34 : holder.length > 5 ? 41 : 48;
  const titleSize = m.title.length > 8 ? 36 : m.title.length > 5 ? 44 : 52;
  const subline = [m.subtitle, m.detail].filter(Boolean).join(' · ');
  const showMythicAura = m.unlocked && m.rarity === 'mythic';
  const showLegendaryPrism = m.unlocked && (m.rarity === 'legendary' || m.rarity === 'mythic');

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1440" viewBox="0 0 600 800">
  <defs>
    <linearGradient id="metal" x1="0" y1="0" x2=".82" y2="1">
      <stop stop-color="${p.low}"/><stop offset=".18" stop-color="${p.light}"/>
      <stop offset=".32" stop-color="${p.mid}"/><stop offset=".48" stop-color="${p.low}"/>
      <stop offset=".66" stop-color="${p.mid}"/><stop offset=".78" stop-color="${p.light}"/>
      <stop offset="1" stop-color="${p.low}"/>
    </linearGradient>
    <linearGradient id="foil" x2=".25" y2="1">
      <stop stop-color="${p.light}"/><stop offset=".58" stop-color="${p.mid}"/><stop offset="1" stop-color="${p.low}"/>
    </linearGradient>
    <radialGradient id="enamel" cx=".4" cy=".22" r=".86">
      <stop stop-color="${p.jewel}"/><stop offset="1" stop-color="${p.dark}"/>
    </radialGradient>
    <radialGradient id="aura" cx=".5" cy=".38" r=".52">
      <stop stop-color="${p.accent}" stop-opacity=".35"/>
      <stop offset=".55" stop-color="${p.mid}" stop-opacity=".12"/>
      <stop offset="1" stop-color="${p.dark}" stop-opacity="0"/>
    </radialGradient>
    <path id="star" d="M0 -12L3 -3L12 0L3 3L0 12L-3 3L-12 0L-3 -3Z"/>
    <path id="diamond" d="M0 -14L10 0L0 14L-10 0Z"/>
    <path id="corner" d="M34 94V62Q62 62 62 34H119M42 42H51V51H42Z"/>
    <g id="wreath"><path d="M-48 191Q-238 164 -184 35" fill="none" stroke="${p.mid}" stroke-width="2"/>${laurel}</g>
  </defs>
  <rect width="600" height="800" rx="30" fill="url(#enamel)"/>
  ${showLegendaryPrism ? '<rect width="600" height="800" rx="30" fill="url(#aura)"/>' : ''}
  <g fill="none" stroke="${p.mid}">
    <g opacity=".13" stroke-width="1.5">${greens}</g>
    <rect x="17" y="17" width="566" height="766" rx="19" stroke-width="2"/>
    <rect x="26" y="26" width="548" height="748" rx="12" opacity=".55"/>
    <g stroke-width="2"><use href="#corner"/><use href="#corner" transform="translate(600) scale(-1 1)"/>
    <use href="#corner" transform="translate(0 800) scale(1 -1)"/><use href="#corner" transform="translate(600 800) scale(-1 -1)"/></g>
  </g>
  <g text-anchor="middle" font-family="Arial, PingFang SC, Microsoft YaHei, sans-serif" fill="${p.light}">
    <text x="304" y="72" font-size="22" font-weight="700" letter-spacing="8">KL FAIRWAY</text>
    <g transform="translate(300 100)">
      <rect x="-86" y="-15" width="172" height="28" rx="14" fill="${p.dark}" fill-opacity=".65" stroke="${p.mid}" stroke-width="1.2"/>
      <text y="4" font-size="14" font-weight="700" letter-spacing="2" fill="${p.accent}">${xml(p.tag)}</text>
    </g>
    <g transform="translate(300 315)">
      ${showMythicAura ? `<g fill="${p.accent}">${mythicRays}</g>` : ''}
      <g fill="url(#metal)"><use href="#wreath"/><use href="#wreath" transform="scale(-1 1)"/></g>
      <circle r="168" cy="9" fill="#000" opacity=".4"/>
      <circle r="168" fill="url(#metal)" stroke="${p.light}" stroke-width="2"/>
      <circle r="160" fill="${p.dark}" stroke="${p.low}" stroke-width="2"/>
      <circle r="154" fill="url(#metal)" stroke="${p.mid}" stroke-width="5" stroke-dasharray="2 6"/>
      <circle r="141" fill="url(#enamel)" stroke="${p.low}" stroke-width="4"/>
      ${facets}
      <circle r="134" fill="none" stroke="${showMythicAura ? p.accent : p.mid}" stroke-width="${showMythicAura ? '2' : '1.5'}"/>
      <g fill="url(#foil)" transform="translate(0 -72)">${symbols[m.kind]}</g>
      <text y="38" font-size="${badgeSize}" font-weight="bold" font-family="Georgia,serif" fill="url(#foil)">${xml(badgeText)}</text>
      <text x="2" y="79" font-size="20" letter-spacing="5" font-weight="700" fill="${p.light}">${xml(m.badgeLabel)}</text>
      ${p.stars > 0 ? `<g fill="${showMythicAura ? p.accent : p.mid}">${repeat(p.stars, i => `<use href="${showMythicAura ? '#diamond' : '#star'}" transform="translate(${(i - (p.stars - 1) / 2) * 24} 106) scale(.62)"/>`)}</g>` : ''}
      ${m.unlocked ? `<use href="#star" transform="translate(-118 -118) scale(1.8)" fill="${showMythicAura ? p.accent : p.light}"/>
      <use href="#star" transform="translate(124 102) scale(1.3)" fill="${p.light}"/>
      <use href="${showMythicAura ? '#diamond' : '#star'}" transform="translate(0 194) scale(1.2)" fill="${p.mid}"/>` : ''}
    </g>
    <text x="300" y="576" font-size="${titleSize}" font-weight="bold" letter-spacing="2">${xml(m.title)}</text>
    ${subline ? `<text x="300" y="608" font-size="19" letter-spacing="1" fill="${p.accent}">${xml(subline)}</text>` : ''}
    <path d="M96 642H180M420 642H504" stroke="${p.mid}" stroke-width="2" opacity=".8"/>
    <text x="302" y="657" font-size="${holderSize}" font-weight="bold" letter-spacing="${m.partner ? 3 : 6}" font-family="Georgia,serif" fill="${p.mid}">${xml(holder)}</text>
    ${date ? `<text x="300" y="706" font-size="25" letter-spacing="1">${xml(date)}</text>` : ''}
    <text x="303" y="750" font-size="18" letter-spacing="5" fill="${p.mid}">${m.partner ? '双人专属纪念卡 · 生涯荣誉殿堂' : '生涯荣誉殿堂'}</text>
  </g>
  </svg>`;
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}

export async function renderMedal(medal: Medal): Promise<Blob> {
  const image = new Image();
  image.src = artwork(medal);
  await image.decode();
  const canvas = document.createElement('canvas');
  canvas.width = 1080;
  canvas.height = 1440;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('无法绘制奖章');
  ctx.drawImage(image, 0, 0, 1080, 1440);
  return new Promise((resolve, reject) => {
    canvas.toBlob(blob => (blob ? resolve(blob) : reject(new Error('无法导出图片'))), 'image/png');
  });
}
