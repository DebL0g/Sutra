/**
 * Crafts 8 Curated Fine-Art Edo Ink-Wash & Woodblock Medallion Plates (320x320)
 * from our museum Sumi-e masterworks + authentic Edo bokashi pigment washes,
 * gold-leaf lunar glints, and Washi fiber grain — zero cartoon clip-art!
 */
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';

const DESKTOP_DIR = path.resolve(import.meta.dirname, '..');
const SCENE_DIR = path.join(DESKTOP_DIR, 'public', 'assets', 'scenes');
const MAT_DIR = path.join(DESKTOP_DIR, 'public', 'assets', 'materials');
const OUT_DIR = path.join(DESKTOP_DIR, 'public', 'assets', 'medallions');

const CHROME_CANDIDATES = [
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
];

function findBrowser() {
  for (const c of CHROME_CANDIDATES) {
    if (fs.existsSync(c)) return c;
  }
  throw new Error('No Chromium browser found');
}

function readDataUrl(filePath) {
  return `data:image/jpeg;base64,${fs.readFileSync(filePath).toString('base64')}`;
}

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });

  const sources = {
    washi: readDataUrl(path.join(MAT_DIR, 'edo_washi_page.jpg')),
    crane: readDataUrl(path.join(SCENE_DIR, 'crane_pine.jpg')),
    plum: readDataUrl(path.join(SCENE_DIR, 'plum_snow.jpg')),
    wave: readDataUrl(path.join(SCENE_DIR, 'great_wave.jpg')),
    garden: readDataUrl(path.join(SCENE_DIR, 'zen_garden.jpg')),
    enso: readDataUrl(path.join(SCENE_DIR, 'enso_incense.jpg')),
    dragon: readDataUrl(path.join(SCENE_DIR, 'cloud_dragon.jpg')),
  };

  const browser = await chromium.launch({
    executablePath: findBrowser(),
    headless: true,
  });

  try {
    const page = await browser.newPage();
    const outputs = await page.evaluate(async (srcs) => {
      function loadImg(src) {
        return new Promise((resolve, reject) => {
          const img = new Image();
          img.onload = () => resolve(img);
          img.onerror = reject;
          img.src = src;
        });
      }

      const imgs = {};
      for (const [k, v] of Object.entries(srcs)) {
        imgs[k] = await loadImg(v);
      }

      const SIZE = 320;

      // 8 distinct museum ink-wash medallion crops + authentic Edo mineral bokashi glazes
      const SPECS = [
        {
          file: 'medallion_serenity.jpg',
          src: 'enso',
          crop: [0.16, 0.08, 0.68, 0.84],
          bokashiTop: 'rgba(66, 114, 98, 0.24)',
          bokashiBot: 'rgba(196, 162, 102, 0.14)',
          orb: { x: 0.72, y: 0.26, r: 0.15, color: 'rgba(232, 198, 124, 0.42)' },
          seal: '静',
          sealColor: '#b53a2d',
        },
        {
          file: 'medallion_hope.jpg',
          src: 'crane',
          crop: [0.34, 0.06, 0.62, 0.82],
          bokashiTop: 'rgba(218, 178, 96, 0.26)',
          bokashiBot: 'rgba(54, 88, 94, 0.16)',
          orb: { x: 0.26, y: 0.24, r: 0.18, color: 'rgba(235, 196, 112, 0.48)' },
          seal: '望',
          sealColor: '#b83c2e',
        },
        {
          file: 'medallion_joy.jpg',
          src: 'plum',
          crop: [0.22, 0.05, 0.72, 0.86],
          bokashiTop: 'rgba(214, 108, 116, 0.22)',
          bokashiBot: 'rgba(234, 198, 128, 0.18)',
          orb: { x: 0.25, y: 0.72, r: 0.16, color: 'rgba(222, 86, 78, 0.26)' },
          seal: '喜',
          sealColor: '#c23a32',
        },
        {
          file: 'medallion_gratitude.jpg',
          src: 'plum',
          crop: [0.02, 0.16, 0.64, 0.78],
          bokashiTop: 'rgba(198, 86, 74, 0.24)',
          bokashiBot: 'rgba(92, 122, 88, 0.18)',
          orb: { x: 0.76, y: 0.26, r: 0.14, color: 'rgba(236, 202, 126, 0.44)' },
          seal: '謝',
          sealColor: '#b3382c',
        },
        {
          file: 'medallion_melancholy.jpg',
          src: 'wave',
          crop: [0.04, 0.06, 0.68, 0.84],
          bokashiTop: 'rgba(42, 78, 104, 0.30)',
          bokashiBot: 'rgba(28, 48, 66, 0.16)',
          orb: { x: 0.78, y: 0.22, r: 0.12, color: 'rgba(228, 224, 210, 0.5)' },
          seal: '愁',
          sealColor: '#9e342c',
        },
        {
          file: 'medallion_exhaustion.jpg',
          src: 'garden',
          crop: [0.12, 0.10, 0.76, 0.80],
          bokashiTop: 'rgba(134, 116, 94, 0.24)',
          bokashiBot: 'rgba(72, 62, 52, 0.18)',
          orb: { x: 0.24, y: 0.25, r: 0.14, color: 'rgba(228, 202, 152, 0.38)' },
          seal: '休',
          sealColor: '#9e3b2e',
        },
        {
          file: 'medallion_clarity.jpg',
          src: 'dragon',
          crop: [0.18, 0.06, 0.68, 0.84],
          bokashiTop: 'rgba(46, 92, 96, 0.24)',
          bokashiBot: 'rgba(176, 62, 48, 0.16)',
          orb: { x: 0.74, y: 0.26, r: 0.12, color: 'rgba(206, 66, 52, 0.58)' },
          seal: '明',
          sealColor: '#be3428',
        },
        {
          file: 'medallion_longing.jpg',
          src: 'enso',
          crop: [0.36, 0.10, 0.62, 0.84],
          bokashiTop: 'rgba(132, 74, 96, 0.24)',
          bokashiBot: 'rgba(218, 144, 72, 0.22)',
          orb: { x: 0.30, y: 0.28, r: 0.16, color: 'rgba(240, 178, 96, 0.44)' },
          seal: '恋',
          sealColor: '#b8382c',
        },
      ];

      const result = {};
      for (const spec of SPECS) {
        const c = document.createElement('canvas');
        c.width = SIZE;
        c.height = SIZE;
        const g = c.getContext('2d');

        // 1. Warm handmade Washi paper ground
        g.drawImage(imgs.washi, 0, 0, SIZE, SIZE);

        // 2. Soft woodblock Bokashi pigment gradient wash (top & bottom)
        const topGrad = g.createLinearGradient(0, 0, 0, SIZE * 0.52);
        topGrad.addColorStop(0, spec.bokashiTop);
        topGrad.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = topGrad;
        g.fillRect(0, 0, SIZE, SIZE * 0.52);

        const botGrad = g.createLinearGradient(0, SIZE * 0.48, 0, SIZE);
        botGrad.addColorStop(0, 'rgba(0,0,0,0)');
        botGrad.addColorStop(1, spec.bokashiBot);
        g.fillStyle = botGrad;
        g.fillRect(0, SIZE * 0.48, SIZE, SIZE * 0.52);

        // 3. Soft gold/crimson moon or sun orb behind the ink wash
        const orbGrad = g.createRadialGradient(
          SIZE * spec.orb.x,
          SIZE * spec.orb.y,
          4,
          SIZE * spec.orb.x,
          SIZE * spec.orb.y,
          SIZE * spec.orb.r,
        );
        orbGrad.addColorStop(0, spec.orb.color);
        orbGrad.addColorStop(0.75, spec.orb.color);
        orbGrad.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = orbGrad;
        g.beginPath();
        g.arc(SIZE * spec.orb.x, SIZE * spec.orb.y, SIZE * spec.orb.r, 0, Math.PI * 2);
        g.fill();

        // 4. Multiply-blend the Sumi-e masterwork crop straight into the Washi & bokashi wash!
        const plate = imgs[spec.src];
        const sx = plate.naturalWidth * spec.crop[0];
        const sy = plate.naturalHeight * spec.crop[1];
        const sw = plate.naturalWidth * spec.crop[2];
        const sh = plate.naturalHeight * spec.crop[3];
        g.save();
        g.globalCompositeOperation = 'multiply';
        g.globalAlpha = 0.94;
        g.filter = 'contrast(1.18) saturate(1.12)';
        g.drawImage(plate, sx, sy, sw, sh, 12, 12, SIZE - 24, SIZE - 24);
        g.restore();

        // 5. Delicate Kyōkaku double woodblock hairline border
        g.strokeStyle = 'rgba(34, 26, 20, 0.55)';
        g.lineWidth = 2;
        g.strokeRect(8, 8, SIZE - 16, SIZE - 16);
        g.strokeStyle = 'rgba(34, 26, 20, 0.22)';
        g.lineWidth = 1;
        g.strokeRect(13, 13, SIZE - 26, SIZE - 26);

        // 6. Authentic carved vermilion Hanko seal chop in bottom-right corner
        const sealX = SIZE - 56;
        const sealY = SIZE - 56;
        g.fillStyle = spec.sealColor;
        g.fillRect(sealX, sealY, 34, 34);
        g.strokeStyle = 'rgba(248, 240, 224, 0.5)';
        g.lineWidth = 1.4;
        g.strokeRect(sealX + 3, sealY + 3, 28, 28);
        g.fillStyle = '#fbf4e6';
        g.font = '700 20px "Yu Mincho", "MS Mincho", Georgia, serif';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText(spec.seal, sealX + 17, sealY + 18);

        result[spec.file] = c.toDataURL('image/jpeg', 0.92);
      }

      return result;
    }, sources);

    for (const [name, dataUrl] of Object.entries(outputs)) {
      const b64 = dataUrl.replace(/^data:image\/jpeg;base64,/, '');
      fs.writeFileSync(path.join(OUT_DIR, name), Buffer.from(b64, 'base64'));
      console.log('✓ Crafted', name);
    }
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
