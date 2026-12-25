/**
 * Crafts:
 * 1) Five rough, old, burnt-up, singed-edge antique Edo Wahon paper & cloth cover textures
 *    (smoked margins, foxing spots, ash flecks, frayed fold scars, raw unpolished patina).
 * 2) Eight Heavy High-Render 8-Dot Unicode Braille-ASCII Woodblock Emotion Stamps
 *    etched directly from our 6 Sumi-e masterworks into `src/lib/edoAsciiStamps.ts`.
 */
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';

const DESKTOP_DIR = path.resolve(import.meta.dirname, '..');
const MAT_DIR = path.join(DESKTOP_DIR, 'public', 'assets', 'materials');
const SCENE_DIR = path.join(DESKTOP_DIR, 'public', 'assets', 'scenes');
const STAMPS_TS = path.join(DESKTOP_DIR, 'src', 'lib', 'edoAsciiStamps.ts');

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
  const sources = {
    washi: readDataUrl(path.join(MAT_DIR, 'washi_kozo.jpg')),
    aizome: readDataUrl(path.join(MAT_DIR, 'aizome_cloth.jpg')),
    hemp: readDataUrl(path.join(MAT_DIR, 'hemp_cover.jpg')),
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
    const result = await page.evaluate(async (srcs) => {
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

      let seed = 48271;
      const rand = () => {
        seed = (seed * 16807) % 2147483647;
        return (seed - 1) / 2147483646;
      };

      const SIZE = 1024;
      function makeCanvas(w = SIZE, h = SIZE) {
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        return c;
      }

      function addScorchAndFoxing(g, w, h, burnStrength = 1.0) {
        // Irregular smoky charred edge vignette (like an old temple book saved from fire)
        for (let i = 0; i < 42; i++) {
          const side = i % 4;
          let cx = 0;
          let cy = 0;
          if (side === 0) {
            cx = rand() * w;
            cy = rand() * 54;
          } else if (side === 1) {
            cx = rand() * w;
            cy = h - rand() * 54;
          } else if (side === 2) {
            cx = rand() * 54;
            cy = rand() * h;
          } else {
            cx = w - rand() * 54;
            cy = rand() * h;
          }
          const rad = 58 + rand() * 140;
          const grad = g.createRadialGradient(cx, cy, 4, cx, cy, rad);
          grad.addColorStop(0, `rgba(38, 24, 14, ${(0.34 * burnStrength).toFixed(3)})`);
          grad.addColorStop(0.5, `rgba(74, 48, 24, ${(0.16 * burnStrength).toFixed(3)})`);
          grad.addColorStop(1, 'rgba(0,0,0,0)');
          g.fillStyle = grad;
          g.fillRect(cx - rad, cy - rad, rad * 2, rad * 2);
        }

        // Antique tea/smoke foxing water-stains across the paper
        for (let i = 0; i < 28; i++) {
          const cx = rand() * w;
          const cy = rand() * h;
          const rad = 14 + rand() * 68;
          const grad = g.createRadialGradient(cx, cy, 2, cx, cy, rad);
          grad.addColorStop(0, `rgba(116, 82, 44, ${(0.14 * burnStrength).toFixed(3)})`);
          grad.addColorStop(0.7, `rgba(134, 96, 52, ${(0.06 * burnStrength).toFixed(3)})`);
          grad.addColorStop(1, 'rgba(0,0,0,0)');
          g.fillStyle = grad;
          g.fillRect(cx - rad, cy - rad, rad * 2, rad * 2);
        }

        // Tiny dark soot flecks & coarse mulberry bark specks
        for (let i = 0; i < 900; i++) {
          const x = rand() * w;
          const y = rand() * h;
          const r = 0.5 + rand() * 1.9;
          g.fillStyle =
            i % 3 === 0
              ? `rgba(34, 22, 14, ${(0.14 + rand() * 0.22).toFixed(3)})`
              : `rgba(104, 74, 42, ${(0.12 + rand() * 0.16).toFixed(3)})`;
          g.fillRect(x, y, r, r * (0.7 + rand() * 0.9));
        }

        // Rough aged crease scars & dry fibers
        for (let i = 0; i < 320; i++) {
          const x = rand() * w;
          const y = rand() * h;
          const len = 10 + rand() * 44;
          const ang = rand() * Math.PI * 2;
          g.strokeStyle =
            i % 4 === 0 ? 'rgba(42, 28, 16, 0.16)' : 'rgba(132, 98, 58, 0.14)';
          g.lineWidth = 0.6 + rand() * 1.1;
          g.beginPath();
          g.moveTo(x, y);
          g.quadraticCurveTo(
            x + Math.cos(ang + 0.35) * len * 0.5,
            y + Math.sin(ang + 0.35) * len * 0.5,
            x + Math.cos(ang) * len,
            y + Math.sin(ang) * len,
          );
          g.stroke();
        }
      }

      // 1. Rough Burnt & Smoke-Foxed Antique Edo Washi Paper
      const cWashi = makeCanvas();
      const gW = cWashi.getContext('2d');
      gW.fillStyle = '#e5d4b2';
      gW.fillRect(0, 0, SIZE, SIZE);
      gW.globalAlpha = 0.62;
      gW.filter = 'sepia(28%) contrast(1.14) brightness(0.96)';
      gW.drawImage(imgs.washi, 0, 0, SIZE, SIZE);
      gW.filter = 'none';
      gW.globalAlpha = 1;
      // Horizontal handmade bamboo screen ribs (sunome)
      gW.strokeStyle = 'rgba(72, 50, 26, 0.08)';
      gW.lineWidth = 1;
      for (let y = 0; y < SIZE; y += 5) {
        gW.beginPath();
        gW.moveTo(0, y + 0.5);
        gW.lineTo(SIZE, y + 0.5);
        gW.stroke();
      }
      addScorchAndFoxing(gW, SIZE, SIZE, 0.92);

      // 2. Charred Weathered Aizome Indigo-Soot Cover (Rough, cracked, unpolished!)
      const cAizome = makeCanvas();
      const gA = cAizome.getContext('2d');
      gA.fillStyle = '#24373c';
      gA.fillRect(0, 0, SIZE, SIZE);
      gA.globalAlpha = 0.68;
      gA.filter = 'saturate(0.45) contrast(1.22) brightness(0.84)';
      gA.drawImage(imgs.aizome, 0, 0, SIZE, SIZE);
      gA.filter = 'none';
      gA.globalCompositeOperation = 'overlay';
      gA.globalAlpha = 0.45;
      gA.drawImage(imgs.washi, 0, 0, SIZE, SIZE);
      gA.globalCompositeOperation = 'source-over';
      gA.globalAlpha = 1;
      // Cracked worn pasteboard crease lines & singed corners
      for (let i = 0; i < 48; i++) {
        const x = rand() * SIZE;
        const y = rand() * SIZE;
        const len = 40 + rand() * 180;
        const ang = (rand() - 0.5) * 0.45 + (i % 2 ? Math.PI / 2 : 0);
        gA.strokeStyle = i % 2 ? 'rgba(220, 212, 194, 0.14)' : 'rgba(12, 10, 8, 0.34)';
        gA.lineWidth = 1 + rand() * 1.4;
        gA.beginPath();
        gA.moveTo(x, y);
        gA.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
        gA.stroke();
      }
      addScorchAndFoxing(gA, SIZE, SIZE, 1.35);

      // 3. Scorched Raw Smoked Hemp Cover
      const cHemp = makeCanvas();
      const gH = cHemp.getContext('2d');
      gH.fillStyle = '#a8916d';
      gH.fillRect(0, 0, SIZE, SIZE);
      gH.globalAlpha = 0.72;
      gH.filter = 'sepia(35%) contrast(1.24) brightness(0.88)';
      gH.drawImage(imgs.hemp, 0, 0, SIZE, SIZE);
      gH.filter = 'none';
      gH.globalAlpha = 1;
      addScorchAndFoxing(gH, SIZE, SIZE, 1.3);

      // 4. Soot-Aged Cracked Vermilion Lacquer Cloth Cover
      const cVerm = makeCanvas();
      const gV = cVerm.getContext('2d');
      gV.fillStyle = '#6c2b23';
      gV.fillRect(0, 0, SIZE, SIZE);
      gV.globalAlpha = 0.58;
      gV.globalCompositeOperation = 'multiply';
      gV.drawImage(imgs.hemp, 0, 0, SIZE, SIZE);
      gV.globalCompositeOperation = 'source-over';
      gV.globalAlpha = 0.28;
      gV.drawImage(imgs.washi, 0, 0, SIZE, SIZE);
      gV.globalAlpha = 1;
      addScorchAndFoxing(gV, SIZE, SIZE, 1.45);

      // 5. Charred Smoked Temple Moss Cloth Cover
      const cMoss = makeCanvas();
      const gM = cMoss.getContext('2d');
      gM.fillStyle = '#3c4839';
      gM.fillRect(0, 0, SIZE, SIZE);
      gM.globalAlpha = 0.62;
      gM.globalCompositeOperation = 'multiply';
      gM.drawImage(imgs.hemp, 0, 0, SIZE, SIZE);
      gM.globalCompositeOperation = 'source-over';
      gM.globalAlpha = 0.28;
      gM.drawImage(imgs.washi, 0, 0, SIZE, SIZE);
      gM.globalAlpha = 1;
      addScorchAndFoxing(gM, SIZE, SIZE, 1.4);

      // =========================================================================
      // 6. HEAVY HIGH-RENDER 8-DOT UNICODE BRAILLE-ASCII WOODBLOCK EMOTION STAMPS
      // =========================================================================
      function etchBrailleStamp(img, crop, cols = 22, rows = 11) {
        const subW = cols * 2;
        const subH = rows * 4;
        const c = makeCanvas(subW, subH);
        const g = c.getContext('2d');
        g.fillStyle = '#ffffff';
        g.fillRect(0, 0, subW, subH);
        const sx = img.naturalWidth * crop[0];
        const sy = img.naturalHeight * crop[1];
        const sw = img.naturalWidth * crop[2];
        const sh = img.naturalHeight * crop[3];
        g.filter = 'contrast(1.38)';
        g.drawImage(img, sx, sy, sw, sh, 0, 0, subW, subH);
        const data = g.getImageData(0, 0, subW, subH).data;

        // Luminance -> ink darkness [0..1] + Sobel edge boost
        const ink = new Float32Array(subW * subH);
        for (let y = 0; y < subH; y++) {
          for (let x = 0; x < subW; x++) {
            const i = (y * subW + x) * 4;
            const r = data[i];
            const gr = data[i + 1];
            const b = data[i + 2];
            const luma = (0.2126 * r + 0.7152 * gr + 0.0722 * b) / 255;
            const redDom = Math.max(0, (r - Math.max(gr, b)) / 255) * 1.4;
            ink[y * subW + x] = Math.min(1, Math.max(1 - luma, redDom * 0.88));
          }
        }

        // Atkinson error-diffusion dithering for museum-grade woodblock stipple!
        const buf = new Float32Array(ink);
        const dots = new Uint8Array(subW * subH);
        for (let y = 0; y < subH; y++) {
          for (let x = 0; x < subW; x++) {
            const idx = y * subW + x;
            const oldV = buf[idx];
            const newV = oldV > 0.36 ? 1 : 0;
            dots[idx] = newV;
            const err = (oldV - newV) / 8;
            const spread = [
              [1, 0],
              [2, 0],
              [-1, 1],
              [0, 1],
              [1, 1],
              [0, 2],
            ];
            for (const [dx, dy] of spread) {
              const nx = x + dx;
              const ny = y + dy;
              if (nx >= 0 && nx < subW && ny >= 0 && ny < subH) {
                buf[ny * subW + nx] += err;
              }
            }
          }
        }

        const bitMap = [
          [0, 0, 1],
          [0, 1, 2],
          [0, 2, 4],
          [1, 0, 8],
          [1, 1, 16],
          [1, 2, 32],
          [0, 3, 64],
          [1, 3, 128],
        ];
        const lines = [];
        for (let r = 0; r < rows; r++) {
          let line = '';
          for (let col = 0; col < cols; col++) {
            let bits = 0;
            for (const [dx, dy, bit] of bitMap) {
              const sx2 = col * 2 + dx;
              const sy2 = r * 4 + dy;
              if (dots[sy2 * subW + sx2]) bits |= bit;
            }
            line += String.fromCharCode(0x2800 + bits);
          }
          lines.push(line);
        }
        return lines.join('\n');
      }

      const asciiStamps = {
        serenity: etchBrailleStamp(imgs.enso, [0.16, 0.08, 0.68, 0.84]),
        quiet_hope: etchBrailleStamp(imgs.crane, [0.34, 0.06, 0.62, 0.82]),
        joy: etchBrailleStamp(imgs.plum, [0.2, 0.05, 0.74, 0.86]),
        gratitude: etchBrailleStamp(imgs.plum, [0.02, 0.14, 0.64, 0.8]),
        melancholy: etchBrailleStamp(imgs.wave, [0.04, 0.06, 0.68, 0.84]),
        exhaustion: etchBrailleStamp(imgs.garden, [0.12, 0.1, 0.76, 0.8]),
        clarity: etchBrailleStamp(imgs.dragon, [0.18, 0.06, 0.68, 0.84]),
        longing: etchBrailleStamp(imgs.enso, [0.36, 0.1, 0.62, 0.84]),
      };

      return {
        textures: {
          'burnt_washi_page.jpg': cWashi.toDataURL('image/jpeg', 0.91),
          'charred_aizome_cover.jpg': cAizome.toDataURL('image/jpeg', 0.9),
          'scorched_hemp_cover.jpg': cHemp.toDataURL('image/jpeg', 0.9),
          'soot_vermilion_cover.jpg': cVerm.toDataURL('image/jpeg', 0.9),
          'charred_moss_cover.jpg': cMoss.toDataURL('image/jpeg', 0.9),
        },
        asciiStamps,
      };
    }, sources);

    for (const [name, dataUrl] of Object.entries(result.textures)) {
      const b64 = dataUrl.replace(/^data:image\/jpeg;base64,/, '');
      fs.writeFileSync(path.join(MAT_DIR, name), Buffer.from(b64, 'base64'));
      console.log('✓ Crafted', name);
    }

    const tsOut = `// Auto-generated Heavy High-Render 8-Dot Braille-ASCII Woodblock Stamps (56x44 micro-dots each)
export const EDO_BRAILLE_STAMPS: Record<string, string> = ${JSON.stringify(result.asciiStamps, null, 2)};
`;
    fs.writeFileSync(STAMPS_TS, tsOut, 'utf8');
    console.log('✓ Etched 8 Heavy High-Render Braille-ASCII Woodblock Stamps into src/lib/edoAsciiStamps.ts');
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
