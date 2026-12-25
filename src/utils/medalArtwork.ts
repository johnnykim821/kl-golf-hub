import { medalDate, type Medal } from './careerMedals';

// Standalone artwork. Keep text inside the SVG so the PNG and gallery
// always show the same name, medal level and date.
const palette = {
  score: ['#061d19','#14614a','#ffe29c','#a26522','#fff5c6','BREAK'],
  birdies: ['#091b36','#265c8a','#bddffc','#566e99','#f3fdff','BIRDIE'],
  pars: ['#341524','#813944','#ffc6a0','#9a503a','#fff2dc','PAR'],
};

const symbols = {
  score: '<path d="M-39 -21L-20 -7L0 -31L20 -7L39 -21L30 12H-30Z M-29 17H29V23H-29Z"/><circle cy="-35" r="4"/>',
  birdies: '<path d="M-55 -18Q-25 -12 -7 -2Q-25 -19 -26 -38Q4 -15 12 -13Q22 -24 33 -15L49 -12L33 -7Q22 -6 12 7Q-5 22 -36 12L-52 20L-45 5L-27 4Q-50 -6 -55 -18Z"/><circle cx="26" cy="-13" r="2.5" fill="#0c2746"/>',
  pars: '<path d="M-10 -35H-5V20H-10ZM-3 -34Q10 -40 30 -25L-3 -12Z"/><path d="M-16 11C-57 12 -50 31 0 30S48 8 4 11V15C31 17 31 23 0 23S-29 17 -16 15Z"/>',
};

function xml(s: string) {
  return s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
}
const repeat = (n: number, draw: (i: number) => string) => Array.from({length:n},(_,i)=>draw(i)).join('');
const laurel = repeat(11,i => `<g transform="rotate(${i*9-14}) translate(0 195)">
  <path d="M0 1Q10 -15 33 -13Q24 0 0 1M0 1Q14 17 38 17Q24 2 0 1"/>
</g>`);
const facets = repeat(36,i => `<path transform="rotate(${10*i})" d="M-11 -150L0 -77L11 -150Z" opacity=".045"/>`);
const greens = repeat(15,i => `<path d="M0 ${505+i*13} C190 ${464+i*13} 317 ${648+i*5} 600 ${450+i*13}"/>`);

export function artwork(m: Medal) {
  const [dark, jewel, mid, low, light, label] = palette[m.kind];
  const value = m.threshold;
  const date = medalDate(m);
  const stars = Math.min(5, m.kind === 'score' ? (105-value)/5 : value);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1440" viewBox="0 0 600 800">
  <defs>
    <linearGradient id="metal" x1="0" y1="0" x2=".82" y2="1">
      <stop stop-color="${low}"/><stop offset=".18" stop-color="${light}"/>
      <stop offset=".32" stop-color="${mid}"/><stop offset=".48" stop-color="${low}"/>
      <stop offset=".66" stop-color="${mid}"/><stop offset=".78" stop-color="${light}"/>
      <stop offset="1" stop-color="${low}"/>
    </linearGradient>
    <linearGradient id="foil" x2=".25" y2="1">
      <stop stop-color="${light}"/><stop offset=".6" stop-color="${mid}"/><stop offset="1" stop-color="${low}"/>
    </linearGradient>
    <radialGradient id="enamel" cx=".4" cy=".22" r=".84">
      <stop stop-color="${jewel}"/><stop offset="1" stop-color="${dark}"/>
    </radialGradient>
    <path id="star" d="M0 -12L3 -3L12 0L3 3L0 12L-3 3L-12 0L-3 -3Z"/>
    <path id="corner" d="M34 94V62Q62 62 62 34H119M42 42H51V51H42Z"/>
    <g id="wreath"><path d="M-48 191Q-238 164 -184 35" fill="none" stroke="${mid}" stroke-width="2"/>${laurel}</g>
  </defs>
  <rect width="600" height="800" rx="30" fill="url(#enamel)"/>
  <g fill="none" stroke="${mid}">
    <g opacity=".13" stroke-width="1.5">${greens}</g>
    <rect x="17" y="17" width="566" height="766" rx="19" stroke-width="2"/>
    <rect x="26" y="26" width="548" height="748" rx="12" opacity=".55"/>
    <g stroke-width="2"><use href="#corner"/><use href="#corner" transform="translate(600) scale(-1 1)"/>
    <use href="#corner" transform="translate(0 800) scale(1 -1)"/><use href="#corner" transform="translate(600 800) scale(-1 -1)"/></g>
  </g>
  <g text-anchor="middle" font-family="Arial, PingFang SC, Microsoft YaHei, sans-serif" fill="${light}">
    <text x="304" y="80" font-size="23" font-weight="700" letter-spacing="8">KL FAIRWAY</text>
    <g transform="translate(300 305)">
      <g fill="url(#metal)"><use href="#wreath"/><use href="#wreath" transform="scale(-1 1)"/></g>
      <circle r="169" cy="9" fill="#000" opacity=".38"/>
      <circle r="169" fill="url(#metal)" stroke="${light}" stroke-width="2"/>
      <circle r="161" fill="${dark}" stroke="${low}" stroke-width="2"/>
      <circle r="155" fill="url(#metal)" stroke="${mid}" stroke-width="5" stroke-dasharray="2 6"/>
      <circle r="142" fill="url(#enamel)" stroke="${low}" stroke-width="4"/>
      ${facets}
      <circle r="135" fill="none" stroke="${mid}" stroke-width="1.5"/>
      <g fill="url(#foil)" transform="translate(0 -74)">${symbols[m.kind]}</g>
      <text y="43" font-size="${value===100?111:126}" font-weight="bold" font-family="Georgia,serif" fill="url(#foil)">${value}</text>
      <text x="3" y="82" font-size="22" letter-spacing="5" font-weight="700">${label}</text>
      <g fill="${mid}">${repeat(stars,i=>`<use href="#star" transform="translate(${(i-(stars-1)/2)*22} 107) scale(.65)"/>`)}</g>
      <use href="#star" transform="translate(-115 -120) scale(1.9)"/>
      <use href="#star" transform="translate(125 102) scale(1.3)"/>
      <use href="#star" transform="translate(0 194) scale(1.35)" fill="${mid}"/>
    </g>
    <text x="300" y="588" font-size="54" font-weight="bold" letter-spacing="2">${xml(m.title)}</text>
    <path d="M117 625H214M386 625H483" stroke="${mid}" stroke-width="2"/>
    <text x="304" y="645" font-size="49" font-weight="bold" letter-spacing="7" font-family="Georgia,serif" fill="${mid}">${xml(m.name)}</text>
    ${date ? `<text x="300" y="704" font-size="29" letter-spacing="1">${xml(date)}</text>` : ''}
    <text x="303" y="750" font-size="19" letter-spacing="6" fill="${mid}">生涯荣誉殿堂</text>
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
  ctx.drawImage(image,0,0,1080,1440);
  return new Promise((resolve,reject) => {
    canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('无法导出图片')), 'image/png');
  });
}
