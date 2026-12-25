/**
 * Crafts soft, supple PBR material textures (albedo + bump maps) and
 * 8 Ultra-High-Render Dual-Tone 8-Dot Braille-ASCII Woodblock Stamps (52x26 = 104x104 subpixels each)
 * for SUTRA 3D — blending antique Japanese Wahon softness with subtle traveler's leather-and-brass craft.
 */
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';

const DESKTOP_DIR = path.resolve(import.meta.dirname, '..');
const MAT_DIR = path.join(DESKTOP_DIR, 'public', 'assets', 'materials');
const SCENES_DIR = path.join(DESKTOP_DIR, 'public', 'assets', 'scenes');
const STAMPS_OUT = path.join(DESKTOP_DIR, 'src', 'lib', 'edoAsciiStamps.ts');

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
  throw new Error('No Chromium browser found.');
}

function toDataUrl(filePath) {
  const buf = fs.readFileSync(filePath);
  return `data:image/jpeg;base64,${buf.toString('base64')}`;
}

async function main() {
  fs.mkdirSync(MAT_DIR, { recursive: true });

  const sceneSources = {
    crane_pine: toDataUrl(path.join(SCENES_DIR, 'crane_pine.jpg')),
    plum_snow: toDataUrl(path.join(SCENES_DIR, 'plum_snow.jpg')),
    great_wave: toDataUrl(path.join(SCENES_DIR, 'great_wave.jpg')),
    zen_garden: toDataUrl(path.join(SCENES_DIR, 'zen_garden.jpg')),
    enso_incense: toDataUrl(path.join(SCENES_DIR, 'enso_incense.jpg')),
    edo_tiger: toDataUrl(path.join(SCENES_DIR, 'edo_tiger.jpg')),
    edo_snow_leopard: toDataUrl(path.join(SCENES_DIR, 'edo_snow_leopard.jpg')),
    edo_kitsune_yokai: toDataUrl(path.join(SCENES_DIR, 'edo_kitsune_yokai.jpg')),
    edo_lantern_yokai: toDataUrl(path.join(SCENES_DIR, 'edo_lantern_yokai.jpg')),
  };

  const browser = await chromium.launch({
    executablePath: findBrowser(),
    headless: true,
  });

  try {
    const page = await browser.newPage({ viewport: { width: 1024, height: 1024 } });

    const result = await page.evaluate(async (sources) => {
      function mulberry32(seed) {
        let a = seed >>> 0;
        return () => {
          a |= 0;
          a = (a + 0x6d2b79f5) | 0;
          let t = Math.imul(a ^ (a >>> 15), 1 | a);
          t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
          return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
      }

      async function loadImg(src) {
        return new Promise((resolve, reject) => {
          const img = new Image();
          img.onload = () => resolve(img);
          img.onerror = reject;
          img.src = src;
        });
      }

      // 1. Soft, Supple Cotton-Mulberry Washi Albedo (NO harsh burnt wood blobs!)
      function makeSoftWashiAlbedo() {
        const w = 1024;
        const h = 1024;
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        const ctx = c.getContext('2d');
        const rng = mulberry32(1804);

        // Warm creamy mulberry base
        const baseGrad = ctx.createRadialGradient(w * 0.5, h * 0.48, w * 0.1, w * 0.5, h * 0.5, w * 0.78);
        baseGrad.addColorStop(0, '#f4ecdc');
        baseGrad.addColorStop(0.7, '#ede1cb');
        baseGrad.addColorStop(1, '#e1d1b4');
        ctx.fillStyle = baseGrad;
        ctx.fillRect(0, 0, w, h);

        // Whisper-soft organic warm tea clouds (very gentle, supple paper depth)
        for (let i = 0; i < 28; i++) {
          const cx = rng() * w;
          const cy = rng() * h;
          const r = 90 + rng() * 220;
          const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
          const alpha = 0.02 + rng() * 0.032;
          g.addColorStop(0, `rgba(176, 144, 98, ${alpha})`);
          g.addColorStop(1, 'rgba(176, 144, 98, 0)');
          ctx.fillStyle = g;
          ctx.fillRect(0, 0, w, h);
        }

        // Delicate laid bamboo screen lines (su-me)
        ctx.strokeStyle = 'rgba(130, 108, 76, 0.055)';
        ctx.lineWidth = 1;
        for (let y = 0; y < h; y += 5) {
          ctx.beginPath();
          ctx.moveTo(0, y + (rng() - 0.5) * 0.5);
          ctx.lineTo(w, y + (rng() - 0.5) * 0.5);
          ctx.stroke();
        }

        // Fine silk & kozo bark fibers embedded in the pulp
        for (let i = 0; i < 650; i++) {
          const x = rng() * w;
          const y = rng() * h;
          const len = 8 + rng() * 30;
          const ang = rng() * Math.PI * 2;
          const dark = rng() > 0.45;
          ctx.strokeStyle = dark
            ? `rgba(142, 118, 86, ${0.05 + rng() * 0.08})`
            : `rgba(255, 251, 242, ${0.14 + rng() * 0.16})`;
          ctx.lineWidth = 0.6 + rng() * 0.9;
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.quadraticCurveTo(
            x + Math.cos(ang + 0.35) * len * 0.5,
            y + Math.sin(ang + 0.35) * len * 0.5,
            x + Math.cos(ang) * len,
            y + Math.sin(ang) * len,
          );
          ctx.stroke();
        }

        // Tiny natural botanical paper flecks
        for (let i = 0; i < 220; i++) {
          ctx.fillStyle = `rgba(116, 90, 58, ${0.06 + rng() * 0.11})`;
          ctx.beginPath();
          ctx.arc(rng() * w, rng() * h, 0.5 + rng() * 1.1, 0, Math.PI * 2);
          ctx.fill();
        }

        return c.toDataURL('image/jpeg', 0.92);
      }

      // 2. Handmade Paper Grain & Subtle Cockling Bump Map (authentic antique Washi tooth, never CG-smooth!)
      function makePaperBump() {
        const s = 512;
        const c = document.createElement('canvas');
        c.width = s;
        c.height = s;
        const ctx = c.getContext('2d');
        const rng = mulberry32(4421);

        ctx.fillStyle = '#808080';
        ctx.fillRect(0, 0, s, s);

        // Gentle low-frequency handmade paper cockling undulations
        for (let i = 0; i < 42; i++) {
          const cx = rng() * s;
          const cy = rng() * s;
          const r = 40 + rng() * 110;
          const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
          const v = rng() > 0.5 ? 168 : 92;
          g.addColorStop(0, `rgba(${v},${v},${v},0.22)`);
          g.addColorStop(1, `rgba(${v},${v},${v},0)`);
          ctx.fillStyle = g;
          ctx.fillRect(0, 0, s, s);
        }

        const img = ctx.getImageData(0, 0, s, s);
        const d = img.data;
        for (let i = 0; i < d.length; i += 4) {
          const jitter = Math.floor((rng() - 0.5) * 44);
          const v = Math.max(0, Math.min(255, d[i] + jitter));
          d[i] = d[i + 1] = d[i + 2] = v;
          d[i + 3] = 255;
        }
        ctx.putImageData(img, 0, 0);

        // Prominent embedded kozo mulberry bark fibers in relief
        for (let i = 0; i < 640; i++) {
          const x = rng() * s;
          const y = rng() * s;
          const len = 10 + rng() * 32;
          const ang = rng() * Math.PI * 2;
          ctx.strokeStyle = rng() > 0.48 ? 'rgba(235,235,235,0.34)' : 'rgba(38,38,38,0.28)';
          ctx.lineWidth = 1.0 + rng() * 0.8;
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.quadraticCurveTo(
            x + Math.cos(ang + 0.4) * len * 0.5,
            y + Math.sin(ang + 0.4) * len * 0.5,
            x + Math.cos(ang) * len,
            y + Math.sin(ang) * len,
          );
          ctx.stroke();
        }
        return c.toDataURL('image/jpeg', 0.88);
      }

      // 3. Hand-Loomed Coarse Edo Linen/Hemp Cloth Bump Map (tactile antique weave & hand-pressed creases!)
      function makeClothBump() {
        const s = 512;
        const c = document.createElement('canvas');
        c.width = s;
        c.height = s;
        const ctx = c.getContext('2d');
        const rng = mulberry32(9912);

        ctx.fillStyle = '#7a7a7a';
        ctx.fillRect(0, 0, s, s);

        // Soft organic hand-worn cloth ripples
        for (let i = 0; i < 30; i++) {
          const cx = rng() * s;
          const cy = rng() * s;
          const r = 50 + rng() * 120;
          const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
          const v = rng() > 0.5 ? 175 : 82;
          g.addColorStop(0, `rgba(${v},${v},${v},0.26)`);
          g.addColorStop(1, `rgba(${v},${v},${v},0)`);
          ctx.fillStyle = g;
          ctx.fillRect(0, 0, s, s);
        }

        // Pronounced hand-loomed warp & weft linen threads
        for (let y = 0; y < s; y += 3) {
          const shade = 104 + Math.floor(rng() * 54);
          ctx.fillStyle = `rgb(${shade},${shade},${shade})`;
          ctx.fillRect(0, y, s, 1.6);
        }
        for (let x = 0; x < s; x += 3) {
          const shade = 92 + Math.floor(rng() * 58);
          ctx.fillStyle = `rgba(${shade},${shade},${shade},0.62)`;
          ctx.fillRect(x, 0, 1.6, s);
        }

        // Hand-spun irregular fabric slubs & subtle wear creases
        for (let i = 0; i < 420; i++) {
          const horiz = rng() > 0.5;
          const x = rng() * s;
          const y = rng() * s;
          const len = 12 + rng() * 48;
          ctx.strokeStyle = rng() > 0.48 ? 'rgba(232,232,232,0.34)' : 'rgba(34,34,34,0.3)';
          ctx.lineWidth = 1.4 + rng() * 1.4;
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(horiz ? x + len : x, horiz ? y : y + len);
          ctx.stroke();
        }
        return c.toDataURL('image/jpeg', 0.88);
      }

      // 4. Soft Matte Woven Cloth Cover Albedos (gentle natural aging, NOT harsh dark slabs)
      function makeSoftClothCover(baseRgb, weaveRgb, wearRgb, seed) {
        const s = 768;
        const c = document.createElement('canvas');
        c.width = s;
        c.height = s;
        const ctx = c.getContext('2d');
        const rng = mulberry32(seed);

        const [r, g, b] = baseRgb;
        ctx.fillStyle = `rgb(${r},${g},${b})`;
        ctx.fillRect(0, 0, s, s);

        // Soft organic dye variation (hand-dyed cloth feel)
        for (let i = 0; i < 36; i++) {
          const cx = rng() * s;
          const cy = rng() * s;
          const rad = 80 + rng() * 200;
          const gr = ctx.createRadialGradient(cx, cy, 0, cx, cy, rad);
          const lighter = rng() > 0.48;
          const [tr, tg, tb] = lighter ? wearRgb : weaveRgb;
          gr.addColorStop(0, `rgba(${tr},${tg},${tb},${0.06 + rng() * 0.08})`);
          gr.addColorStop(1, `rgba(${tr},${tg},${tb},0)`);
          ctx.fillStyle = gr;
          ctx.fillRect(0, 0, s, s);
        }

        // Tactile woven linen warp & weft
        for (let y = 0; y < s; y += 3) {
          ctx.fillStyle =
            y % 6 === 0
              ? `rgba(${wearRgb[0]},${wearRgb[1]},${wearRgb[2]},0.08)`
              : `rgba(${weaveRgb[0]},${weaveRgb[1]},${weaveRgb[2]},0.11)`;
          ctx.fillRect(0, y, s, 1.5);
        }
        for (let x = 0; x < s; x += 3) {
          ctx.fillStyle =
            x % 6 === 0
              ? `rgba(${wearRgb[0]},${wearRgb[1]},${wearRgb[2]},0.07)`
              : `rgba(${weaveRgb[0]},${weaveRgb[1]},${weaveRgb[2]},0.09)`;
          ctx.fillRect(x, 0, 1.5, s);
        }

        // Gentle hand-rubbed fabric slubs
        for (let i = 0; i < 320; i++) {
          const horiz = rng() > 0.5;
          const x = rng() * s;
          const y = rng() * s;
          const len = 8 + rng() * 34;
          ctx.strokeStyle =
            rng() > 0.55
              ? `rgba(${wearRgb[0]},${wearRgb[1]},${wearRgb[2]},0.14)`
              : `rgba(${weaveRgb[0]},${weaveRgb[1]},${weaveRgb[2]},0.12)`;
          ctx.lineWidth = 0.8 + rng() * 0.9;
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(horiz ? x + len : x, horiz ? y : y + len);
          ctx.stroke();
        }

        // Very subtle soft edge rubbing (gentle cloth softness, NOT burned wood)
        const edgeGrad = ctx.createRadialGradient(s * 0.5, s * 0.5, s * 0.34, s * 0.5, s * 0.5, s * 0.72);
        edgeGrad.addColorStop(0, 'rgba(0,0,0,0)');
        edgeGrad.addColorStop(1, 'rgba(14,10,8,0.22)');
        ctx.fillStyle = edgeGrad;
        ctx.fillRect(0, 0, s, s);

        return c.toDataURL('image/jpeg', 0.91);
      }

      // 5. Soft Stitched Traveler's Leather Spine (restrained B accent)
      function makeSoftLeatherSpine() {
        const w = 384;
        const h = 768;
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        const ctx = c.getContext('2d');
        const rng = mulberry32(7731);

        const g = ctx.createLinearGradient(0, 0, w, 0);
        g.addColorStop(0, '#3a271c');
        g.addColorStop(0.28, '#533928');
        g.addColorStop(0.5, '#5e422e');
        g.addColorStop(0.75, '#4b3324');
        g.addColorStop(1, '#312016');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);

        // Supple pebble leather grain
        for (let i = 0; i < 4200; i++) {
          const x = rng() * w;
          const y = rng() * h;
          const rad = 0.8 + rng() * 2.1;
          ctx.fillStyle =
            rng() > 0.5
              ? `rgba(128, 92, 62, ${0.04 + rng() * 0.06})`
              : `rgba(22, 12, 6, ${0.05 + rng() * 0.08})`;
          ctx.beginPath();
          ctx.arc(x, y, rad, 0, Math.PI * 2);
          ctx.fill();
        }
        return c.toDataURL('image/jpeg', 0.91);
      }

      // 6. Satin Dark Cedar Library Shelf Wood
      function makeWarmCedarShelf() {
        const w = 1024;
        const h = 512;
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        const ctx = c.getContext('2d');
        const rng = mulberry32(5510);

        const g = ctx.createLinearGradient(0, 0, 0, h);
        g.addColorStop(0, '#4f3826');
        g.addColorStop(0.5, '#3f2b1c');
        g.addColorStop(1, '#2f1f14');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);

        // Flowing organic walnut/cedar woodgrain
        for (let y = 0; y < h; y += 2) {
          const alpha = 0.05 + rng() * 0.1;
          ctx.strokeStyle = rng() > 0.45 ? `rgba(116, 82, 52, ${alpha})` : `rgba(20, 12, 6, ${alpha})`;
          ctx.lineWidth = 1 + rng() * 2;
          ctx.beginPath();
          ctx.moveTo(0, y);
          const wave = (rng() - 0.5) * 14;
          ctx.bezierCurveTo(w * 0.3, y + wave, w * 0.7, y - wave, w, y + (rng() - 0.5) * 6);
          ctx.stroke();
        }
        return c.toDataURL('image/jpeg', 0.9);
      }

      // 7. Ultra-High-Render Dual-Tone 8-Dot Braille-ASCII Woodblock Stamps (44x22 = 88x88 subpixels!)
      //    With Sobel edge enhancement + Atkinson dithering + separate Vermilion accent layer!
      async function craftDualToneBrailleStamp(srcUrl, crop, opts) {
        const img = await loadImg(srcUrl);
        const cols = 44;
        const rows = 22;
        const pw = cols * 2;
        const ph = rows * 4;

        const c = document.createElement('canvas');
        c.width = pw;
        c.height = ph;
        const ctx = c.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, pw, ph);

        const sx = crop.x * img.width;
        const sy = crop.y * img.height;
        const sw = crop.w * img.width;
        const sh = crop.h * img.height;
        ctx.drawImage(img, sx, sy, sw, sh, 0, 0, pw, ph);

        const data = ctx.getImageData(0, 0, pw, ph).data;
        const lum = new Float32Array(pw * ph);
        const redScore = new Float32Array(pw * ph);

        let minL = 1;
        let maxL = 0;
        for (let i = 0; i < pw * ph; i++) {
          const r = data[i * 4] / 255;
          const g = data[i * 4 + 1] / 255;
          const b = data[i * 4 + 2] / 255;
          const l = 0.299 * r + 0.587 * g + 0.114 * b;
          lum[i] = l;
          if (l < minL) minL = l;
          if (l > maxL) maxL = l;
          // Detect vermilion/crimson pigment (red significantly higher than green & blue)
          redScore[i] = Math.max(0, r - Math.max(g, b) * 1.15 - 0.08);
        }

        // Auto-level contrast + gentle Sobel edge boost so fine woodblock strokes pop!
        const span = Math.max(0.18, maxL - minL);
        const norm = new Float32Array(pw * ph);
        for (let i = 0; i < pw * ph; i++) {
          const v = (lum[i] - minL) / span;
          norm[i] = Math.max(0, Math.min(1, Math.pow(v, opts.gamma)));
        }

        const darkness = new Float32Array(pw * ph);
        for (let y = 0; y < ph; y++) {
          for (let x = 0; x < pw; x++) {
            const idx = y * pw + x;
            let dVal = 1 - norm[idx];
            if (x > 0 && x < pw - 1 && y > 0 && y < ph - 1) {
              const gx =
                -norm[(y - 1) * pw + (x - 1)] +
                norm[(y - 1) * pw + (x + 1)] -
                2 * norm[y * pw + (x - 1)] +
                2 * norm[y * pw + (x + 1)] -
                norm[(y + 1) * pw + (x - 1)] +
                norm[(y + 1) * pw + (x + 1)];
              const gy =
                -norm[(y - 1) * pw + (x - 1)] -
                2 * norm[(y - 1) * pw + x] -
                norm[(y - 1) * pw + (x + 1)] +
                norm[(y + 1) * pw + (x - 1)] +
                2 * norm[(y + 1) * pw + x] +
                norm[(y + 1) * pw + (x + 1)];
              const edge = Math.min(1, Math.hypot(gx, gy) * 0.42);
              dVal = Math.min(1, dVal * opts.inkBoost + edge * 0.36);
            }
            // Subtle organic circular/oval woodblock framing vignette fade near outer corners
            const nx = (x / pw - 0.5) * 2;
            const ny = (y / ph - 0.5) * 2;
            const dist = Math.hypot(nx * 0.92, ny * 0.92);
            const fade = dist > 0.88 ? Math.max(0, 1 - (dist - 0.88) / 0.24) : 1;
            darkness[idx] = dVal * fade;
          }
        }

        // Atkinson error diffusion for crisp woodblock print clarity
        const inkBits = new Uint8Array(pw * ph);
        const redBits = new Uint8Array(pw * ph);
        const errBuf = Float32Array.from(darkness);
        for (let y = 0; y < ph; y++) {
          for (let x = 0; x < pw; x++) {
            const idx = y * pw + x;
            const isRed = redScore[idx] > opts.redThreshold;
            const oldVal = errBuf[idx];
            const on = oldVal >= opts.threshold ? 1 : 0;
            if (isRed && (on || oldVal >= opts.threshold * 0.58)) {
              redBits[idx] = 1;
            } else {
              inkBits[idx] = on;
            }
            const err = (oldVal - (on || isRed ? 1 : 0)) / 8;
            const spread = [
              [1, 0],
              [2, 0],
              [-1, 1],
              [0, 1],
              [1, 1],
              [0, 2],
            ];
            for (const [dx, dy] of spread) {
              const xx = x + dx;
              const yy = y + dy;
              if (xx >= 0 && xx < pw && yy >= 0 && yy < ph) {
                errBuf[yy * pw + xx] += err;
              }
            }
          }
        }

        const dotMap = [
          [0, 0, 0x01],
          [0, 1, 0x02],
          [0, 2, 0x04],
          [1, 0, 0x08],
          [1, 1, 0x10],
          [1, 2, 0x20],
          [0, 3, 0x40],
          [1, 3, 0x80],
        ];

        const inkLines = [];
        const redLines = [];
        for (let ry = 0; ry < rows; ry++) {
          let inkRow = '';
          let redRow = '';
          for (let cx = 0; cx < cols; cx++) {
            let inkMask = 0;
            let redMask = 0;
            for (const [dx, dy, bit] of dotMap) {
              const px = cx * 2 + dx;
              const py = ry * 4 + dy;
              if (inkBits[py * pw + px]) inkMask |= bit;
              if (redBits[py * pw + px]) redMask |= bit;
            }
            inkRow += String.fromCharCode(0x2800 + inkMask);
            redRow += String.fromCharCode(0x2800 + redMask);
          }
          inkLines.push(inkRow);
          redLines.push(redRow);
        }

        return {
          ink: inkLines.join('\n'),
          accent: redLines.join('\n'),
        };
      }

      const textures = {
        'soft_washi_albedo.jpg': makeSoftWashiAlbedo(),
        'soft_washi_bump.jpg': makePaperBump(),
        'cloth_weave_bump.jpg': makeClothBump(),
        'soft_indigo_cloth.jpg': makeSoftClothCover([39, 58, 72], [22, 34, 44], [86, 112, 128], 101),
        'soft_hemp_cloth.jpg': makeSoftClothCover([158, 138, 108], [116, 98, 72], [198, 182, 152], 202),
        'soft_vermilion_cloth.jpg': makeSoftClothCover([118, 52, 42], [78, 30, 24], [164, 90, 74], 303),
        'soft_moss_cloth.jpg': makeSoftClothCover([66, 80, 62], [42, 52, 39], [108, 124, 98], 404),
        'soft_charcoal_cloth.jpg': makeSoftClothCover([52, 46, 42], [32, 27, 24], [88, 78, 70], 505),
        'soft_leather_spine.jpg': makeSoftLeatherSpine(),
        'warm_cedar_shelf.jpg': makeWarmCedarShelf(),
      };

      const stamps = {
        serenity: await craftDualToneBrailleStamp(
          sources.enso_incense,
          { x: 0.08, y: 0.06, w: 0.84, h: 0.88 },
          { gamma: 0.92, inkBoost: 1.05, threshold: 0.36, redThreshold: 0.14 },
        ),
        quiet_hope: await craftDualToneBrailleStamp(
          sources.edo_tiger,
          { x: 0.08, y: 0.08, w: 0.84, h: 0.84 },
          { gamma: 0.96, inkBoost: 1.08, threshold: 0.38, redThreshold: 0.12 },
        ),
        joy: await craftDualToneBrailleStamp(
          sources.edo_lantern_yokai,
          { x: 0.08, y: 0.08, w: 0.84, h: 0.84 },
          { gamma: 0.96, inkBoost: 1.08, threshold: 0.38, redThreshold: 0.1 },
        ),
        gratitude: await craftDualToneBrailleStamp(
          sources.plum_snow,
          { x: 0.25, y: 0.05, w: 0.72, h: 0.84 },
          { gamma: 0.94, inkBoost: 1.06, threshold: 0.36, redThreshold: 0.09 },
        ),
        melancholy: await craftDualToneBrailleStamp(
          sources.great_wave,
          { x: 0.04, y: 0.08, w: 0.9, h: 0.84 },
          { gamma: 0.92, inkBoost: 1.05, threshold: 0.38, redThreshold: 0.14 },
        ),
        exhaustion: await craftDualToneBrailleStamp(
          sources.zen_garden,
          { x: 0.06, y: 0.08, w: 0.88, h: 0.84 },
          { gamma: 0.9, inkBoost: 1.08, threshold: 0.36, redThreshold: 0.14 },
        ),
        clarity: await craftDualToneBrailleStamp(
          sources.edo_snow_leopard,
          { x: 0.1, y: 0.08, w: 0.82, h: 0.84 },
          { gamma: 0.96, inkBoost: 1.08, threshold: 0.38, redThreshold: 0.12 },
        ),
        longing: await craftDualToneBrailleStamp(
          sources.edo_kitsune_yokai,
          { x: 0.08, y: 0.06, w: 0.84, h: 0.88 },
          { gamma: 0.96, inkBoost: 1.08, threshold: 0.38, redThreshold: 0.1 },
        ),
      };

      return { textures, stamps };
    }, sceneSources);

    for (const [name, dataUrl] of Object.entries(result.textures)) {
      const base64 = dataUrl.replace(/^data:image\/\w+;base64,/, '');
      fs.writeFileSync(path.join(MAT_DIR, name), Buffer.from(base64, 'base64'));
      console.log(`✓ Crafted ${name}`);
    }

    const tsContent = `/**
 * Auto-generated by scripts/craft-sutra-3d-assets.mjs
 * Eight Ultra-High-Render Dual-Tone 8-Dot Braille-ASCII Woodblock Stamps (44×22 cells = 88×88 subpixel dots each).
 * Separate Pine-Soot Sumi ink layer + Cinnabar Vermilion accent layer for gallery-grade woodblock clarity.
 */
export interface DualToneAsciiStamp {
  ink: string;
  accent: string;
}

export const EDO_BRAILLE_STAMPS: Record<
  'serenity' | 'quiet_hope' | 'joy' | 'gratitude' | 'melancholy' | 'exhaustion' | 'clarity' | 'longing',
  DualToneAsciiStamp
> = ${JSON.stringify(result.stamps, null, 2)} as const;
`;
    fs.writeFileSync(STAMPS_OUT, tsContent, 'utf8');
    console.log(`✓ Generated ultra-high-render dual-tone stamps at ${STAMPS_OUT}`);
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
