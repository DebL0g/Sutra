/**
 * Crafts unified Okami x Eastward x Octopath Hi-Bit Woodblock-Dither transparent PNGs
 * for all 10 Edo animal/nature artworks + Shelf Bonsai & Sleeping Cat sprites.
 *
 * Key properties:
 * - True transparent alpha cutout of the ivory paper background (ZERO white sticker boxes!)
 * - Crisp Hi-Bit resolution + subtle 4x4 Bayer woodblock dithering + Okami ink contrast
 * - Tightly cropped 96x96 mood badges + 360x260 page/cover illustrations + shelf sprites
 */
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';

const DESKTOP_DIR = path.resolve(import.meta.dirname, '..');
const SCENES_DIR = path.join(DESKTOP_DIR, 'public', 'assets', 'scenes');
const OUT_DIR = path.join(DESKTOP_DIR, 'public', 'assets', 'hd2d');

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
  return `data:image/jpeg;base64,${fs.readFileSync(filePath).toString('base64')}`;
}

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });

  const sources = {
    dragon: toDataUrl(path.join(SCENES_DIR, 'cloud_dragon.jpg')),
    dog: toDataUrl(path.join(SCENES_DIR, 'edo_dog.jpg')),
    cat: toDataUrl(path.join(SCENES_DIR, 'edo_cat.jpg')),
    bunny: toDataUrl(path.join(SCENES_DIR, 'edo_bunny.jpg')),
    leopard: toDataUrl(path.join(SCENES_DIR, 'edo_snow_leopard.jpg')),
    wave: toDataUrl(path.join(SCENES_DIR, 'great_wave.jpg')),
    tiger: toDataUrl(path.join(SCENES_DIR, 'edo_tiger.jpg')),
    birds: toDataUrl(path.join(SCENES_DIR, 'crane_pine.jpg')),
    kitsune: toDataUrl(path.join(SCENES_DIR, 'edo_kitsune_yokai.jpg')),
    yokai: toDataUrl(path.join(SCENES_DIR, 'edo_lantern_yokai.jpg')),
    bonsai: toDataUrl(path.join(SCENES_DIR, 'edo_bonsai.jpg')),
  };

  const browser = await chromium.launch({
    executablePath: findBrowser(),
    headless: true,
  });

  try {
    const page = await browser.newPage({ viewport: { width: 512, height: 512 } });

    const outputs = await page.evaluate(async (srcs) => {
      const BAYER = [
        [0, 8, 2, 10],
        [12, 4, 14, 6],
        [3, 11, 1, 9],
        [15, 7, 13, 5],
      ];

      async function loadImg(src) {
        return new Promise((resolve, reject) => {
          const img = new Image();
          img.onload = () => resolve(img);
          img.onerror = reject;
          img.src = src;
        });
      }

      /**
       * Converts a Sumi-e / Okami painting into a crisp, transparent Hi-Bit Woodblock-Dither PNG.
       * - Flood-fills / paper-keys ivory background smoothly to alpha=0 (preserves white fur inside dark outlines!)
       * - Applies delicate Okami x Eastward 4x4 Bayer woodblock quantization for tactile hi-bit charm
       */
      function processWoodblockSprite(img, outW, outH, opts) {
        const c = document.createElement('canvas');
        c.width = outW;
        c.height = outH;
        const ctx = c.getContext('2d');
        ctx.clearRect(0, 0, outW, outH);

        // Fit inside outW x outH preserving aspect ratio
        const crop = opts.crop ?? { x: 0.04, y: 0.04, w: 0.92, h: 0.92 };
        const sx = crop.x * img.width;
        const sy = crop.y * img.height;
        const sw = crop.w * img.width;
        const sh = crop.h * img.height;

        const scale = Math.min(outW / sw, outH / sh);
        const dw = Math.round(sw * scale);
        const dh = Math.round(sh * scale);
        const dx = Math.round((outW - dw) / 2);
        const dy = Math.round((outH - dh) / 2);

        // Fill with sampled corner paper color before drawing so flood-fill works uniformly
        const probe = document.createElement('canvas');
        probe.width = 16;
        probe.height = 16;
        const pctx = probe.getContext('2d');
        pctx.drawImage(img, 0, 0, 16, 16);
        const corner = pctx.getImageData(0, 0, 1, 1).data;
        const bgR = corner[0];
        const bgG = corner[1];
        const bgB = corner[2];

        ctx.fillStyle = `rgb(${bgR},${bgG},${bgB})`;
        ctx.fillRect(0, 0, outW, outH);
        ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);

        const imgData = ctx.getImageData(0, 0, outW, outH);
        const d = imgData.data;

        const isPaperLike = (idx) => {
          const r = d[idx];
          const g = d[idx + 1];
          const b = d[idx + 2];
          const dist = Math.abs(r - bgR) + Math.abs(g - bgG) + Math.abs(b - bgB);
          const lum = 0.299 * r + 0.587 * g + 0.114 * b;
          return dist < opts.bgTolerance && lum > opts.minBgLum;
        };

        // Step 1: Exterior flood-fill from all 4 edges so white fur (bunny, cat, dog) stays opaque!
        const visited = new Uint8Array(outW * outH);
        const bgMask = new Uint8Array(outW * outH);
        const queue = new Int32Array(outW * outH);
        let head = 0;
        let tail = 0;

        const enqueue = (x, y) => {
          const p = y * outW + x;
          if (visited[p]) return;
          visited[p] = 1;
          if (isPaperLike(p * 4)) {
            bgMask[p] = 1;
            queue[tail++] = p;
          }
        };

        for (let x = 0; x < outW; x++) {
          enqueue(x, 0);
          enqueue(x, outH - 1);
        }
        for (let y = 0; y < outH; y++) {
          enqueue(0, y);
          enqueue(outW - 1, y);
        }

        while (head < tail) {
          const cur = queue[head++];
          const cx = cur % outW;
          const cy = (cur - cx) / outW;
          if (cx > 0) enqueue(cx - 1, cy);
          if (cx + 1 < outW) enqueue(cx + 1, cy);
          if (cy > 0) enqueue(cx, cy - 1);
          if (cy + 1 < outH) enqueue(cx, cy + 1);
        }

        // Step 2: For ink-only interior gaps (like between bamboo stalks or wave curls) fade very bright ivory subtly
        for (let y = 0; y < outH; y++) {
          for (let x = 0; x < outW; x++) {
            const p = y * outW + x;
            const i = p * 4;

            if (bgMask[p]) {
              d[i + 3] = 0;
              continue;
            }

            const r = d[i];
            const g = d[i + 1];
            const b = d[i + 2];

            // Subtle Hi-Bit Okami x Eastward woodblock Bayer dither quantization
            const bayer = (BAYER[y & 3][x & 3] / 16 - 0.5) * opts.ditherStrength;
            const steps = opts.colorSteps;
            const q = (v) => {
              const shifted = Math.max(0, Math.min(255, v + bayer));
              return Math.round((shifted / 255) * steps) * (255 / steps);
            };

            const qr = Math.min(255, Math.round(q(r)));
            const qg = Math.min(255, Math.round(q(g)));
            const qb = Math.min(255, Math.round(q(b)));

            d[i] = qr;
            d[i + 1] = qg;
            d[i + 2] = qb;

            // Feather 1px anti-aliased fringe adjacent to background to eliminate white halos!
            let adjBg = false;
            if (x > 0 && bgMask[p - 1]) adjBg = true;
            else if (x + 1 < outW && bgMask[p + 1]) adjBg = true;
            else if (y > 0 && bgMask[p - outW]) adjBg = true;
            else if (y + 1 < outH && bgMask[p + outW]) adjBg = true;

            const distBg = Math.abs(r - bgR) + Math.abs(g - bgG) + Math.abs(b - bgB);
            if (adjBg && distBg < opts.bgTolerance * 1.8) {
              d[i + 3] = Math.round(Math.min(255, (distBg / (opts.bgTolerance * 1.8)) * 220));
            } else if (opts.transparentIvoryInside && distBg < opts.bgTolerance * 0.72) {
              // For wave/tiger/bamboo ink art, let inner paper gaps stay transparent so Washi shows straight through!
              d[i + 3] = Math.round(Math.max(0, (distBg / (opts.bgTolerance * 0.72)) * 180));
            } else {
              d[i + 3] = 255;
            }
          }
        }

        ctx.putImageData(imgData, 0, 0);
        return c.toDataURL('image/png');
      }

      const out = {};
      const artIds = ['dragon', 'dog', 'cat', 'bunny', 'leopard', 'wave', 'tiger', 'birds', 'kitsune', 'yokai'];
      const solidWhiteFur = new Set(['dog', 'cat', 'bunny', 'leopard', 'kitsune', 'yokai']);

      for (const id of artIds) {
        const img = await loadImg(srcs[id]);
        const preserveWhite = solidWhiteFur.has(id);

        // Hi-Bit 320x230 Woodblock Plate (crisp Okami x Eastward pixel-woodblock grain!)
        out[`art_${id}.png`] = processWoodblockSprite(img, 320, 230, {
          bgTolerance: preserveWhite ? 46 : 64,
          minBgLum: 196,
          ditherStrength: 22,
          colorSteps: 10,
          transparentIvoryInside: !preserveWhite,
        });

        // Crisp 88x88 Mood Emblem Badge
        out[`badge_${id}.png`] = processWoodblockSprite(img, 88, 88, {
          bgTolerance: preserveWhite ? 46 : 64,
          minBgLum: 196,
          ditherStrength: 24,
          colorSteps: 9,
          transparentIvoryInside: !preserveWhite,
        });
      }

      // Dedicated Cozy Shelf Companions (Bonsai Tree & Curled Sleeping Cat!)
      const bonsaiImg = await loadImg(srcs.bonsai);
      out['shelf_bonsai.png'] = processWoodblockSprite(bonsaiImg, 210, 210, {
        crop: { x: 0.05, y: 0.04, w: 0.9, h: 0.92 },
        bgTolerance: 48,
        minBgLum: 205,
        ditherStrength: 22,
        colorSteps: 10,
        transparentIvoryInside: true,
      });

      const catImg = await loadImg(srcs.cat);
      out['shelf_cat.png'] = processWoodblockSprite(catImg, 190, 140, {
        crop: { x: 0.14, y: 0.24, w: 0.72, h: 0.54 },
        bgTolerance: 44,
        minBgLum: 204,
        ditherStrength: 22,
        colorSteps: 10,
        transparentIvoryInside: false,
      });

      return out;
    }, sources);

    for (const [name, dataUrl] of Object.entries(outputs)) {
      const base64 = dataUrl.replace(/^data:image\/png;base64,/, '');
      fs.writeFileSync(path.join(OUT_DIR, name), Buffer.from(base64, 'base64'));
      console.log(`✓ Crafted hd2d/${name}`);
    }
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
