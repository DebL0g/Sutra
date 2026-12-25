// Bake Shiori-grade High-Render Sobel Edge-Aware Full-RGB Colored ASCII Art
// from authentic Edo-period woodblock prints (Met Museum Open Access CC0)
// and user-curated Pinterest Edo Japan artworks.
//
// Algorithm faithful to Shiori's cutscene.js high-render ASCII pipeline:
//   - Deep sumi-obsidian ink backing (#121018)
//   - Dreamy 36% blurred under-painting wash so real Edo pigments glow beneath
//   - 3rd -> 98th percentile luminance contrast stretch
//   - Sobel directional edge detection (| / - \) for crisp ukiyo-e lineart
//   - Delicate tonal glyph ramp ("  .·:∘;=+*#") in enhanced warm full-RGB color
//   - Per-artwork inset crop to eliminate museum paper scan margins completely

import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';

const ROOT = path.resolve(import.meta.dirname, '..');
const SRC_DIR = path.join(ROOT, '.art-sources');
const OUT_DIR = path.join(ROOT, 'public', 'assets', 'edo-ascii');

const CHROME_CANDIDATES = [
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
];

function findBrowser() {
  for (const p of CHROME_CANDIDATES) {
    if (fs.existsSync(p)) return p;
  }
  throw new Error('Could not locate Chrome or Edge executable');
}

// 15 Curated Edo Japan & Ink Artworks (Met Open Access CC0 + User Pinterest + User pfp Collection)
const ART_SPECS = [
  { id: 'great_wave', insetX: 0.04, insetY: 0.04, focusY: 0.48 },
  { id: 'crimson_cat', insetX: 0.02, insetY: 0.16, focusY: 0.48 },
  { id: 'red_fuji', insetX: 0.06, insetY: 0.06, focusY: 0.45 },
  { id: 'asakusa_cat', insetX: 0.08, insetY: 0.05, focusY: 0.56 },
  { id: 'shin_ohashi_rain', insetX: 0.09, insetY: 0.06, focusY: 0.62 },
  { id: 'rainy_shiba', insetX: 0.02, insetY: 0.06, focusY: 0.42 },
  { id: 'storm_fuji', insetX: 0.05, insetY: 0.06, focusY: 0.50 },
  { id: 'tea_spirit', insetX: 0.08, insetY: 0.08, focusY: 0.36 },
  { id: 'cherry_bullfinch', insetX: 0.05, insetY: 0.05, focusY: 0.52 },
  { id: 'snowy_gorge', insetX: 0.05, insetY: 0.06, focusY: 0.46 },
  // 5 New Curated Additions from D:\Pictures\pfp
  { id: 'kojiro_edo', insetX: 0.02, insetY: 0.02, focusY: 0.38 },
  { id: 'spider_lily', insetX: 0.03, insetY: 0.04, focusY: 0.36 },
  { id: 'onmyoji_masks', insetX: 0.02, insetY: 0.04, focusY: 0.42 },
  { id: 'foxfire_spirit', insetX: 0.02, insetY: 0.04, focusX: 0.24, focusY: 0.40 },
  { id: 'floral_veil', insetX: 0.02, insetY: 0.02, focusY: 0.42 },
];

fs.mkdirSync(OUT_DIR, { recursive: true });

const RENDER_PAGE_HTML = `<!doctype html>
<html>
<head><meta charset="utf-8" /></head>
<body style="margin:0;background:#121018;">
<script>
const RAMP = "  .·:∘;=+*#";

function enhanceRgb(r, g, b, lumNorm) {
  const avg = (r + g + b) / 3;
  const satBoost = 1.18;
  let nr = avg + (r - avg) * satBoost;
  let ng = avg + (g - avg) * satBoost;
  let nb = avg + (b - avg) * satBoost;
  const lift = 1.03 + (1 - lumNorm) * 0.14;
  nr = Math.min(250, Math.max(28, Math.round(nr * lift + 5)));
  ng = Math.min(244, Math.max(26, Math.round(ng * lift + 3)));
  nb = Math.min(238, Math.max(30, Math.round(nb * lift)));
  return "rgb(" + nr + "," + ng + "," + nb + ")";
}

window.bakeShioriAscii = async function(dataUrl, targetW, targetH, cellH, edgeThreshold, insetX, insetY, focusX, focusY) {
  const img = await new Promise((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = reject;
    el.src = dataUrl;
  });

  // First trim museum scan borders via insetX/insetY
  const baseX = Math.round(img.naturalWidth * insetX);
  const baseY = Math.round(img.naturalHeight * insetY);
  const baseW = Math.max(10, Math.round(img.naturalWidth * (1 - insetX * 2)));
  const baseH = Math.max(10, Math.round(img.naturalHeight * (1 - insetY * 2)));

  // Smart cover crop to target aspect ratio
  const targetRatio = targetW / targetH;
  const srcRatio = baseW / Math.max(1, baseH);
  let sx = baseX, sy = baseY, sw = baseW, sh = baseH;
  if (srcRatio > targetRatio) {
    sw = Math.round(baseH * targetRatio);
    sx = baseX + Math.round((baseW - sw) * focusX);
  } else {
    sh = Math.round(baseW / targetRatio);
    sy = baseY + Math.round((baseH - sh) * focusY);
  }

  const cropCanvas = document.createElement("canvas");
  cropCanvas.width = targetW;
  cropCanvas.height = targetH;
  const cctx = cropCanvas.getContext("2d");
  cctx.imageSmoothingEnabled = true;
  cctx.imageSmoothingQuality = "high";
  cctx.drawImage(img, sx, sy, sw, sh, 0, 0, targetW, targetH);

  const fontStr = "600 " + cellH + "px 'Cascadia Code', Consolas, 'Courier New', monospace";
  const probe = document.createElement("canvas").getContext("2d");
  probe.font = fontStr;
  const cellW = Math.max(3.6, probe.measureText("M").width * 0.94);

  const cols = Math.min(240, Math.max(52, Math.floor(targetW / cellW)));
  const rows = Math.min(150, Math.max(28, Math.floor(targetH / cellH)));
  const finalW = Math.round(cols * cellW);
  const finalH = Math.round(rows * cellH);

  const sample = document.createElement("canvas");
  sample.width = cols;
  sample.height = rows;
  const sctx = sample.getContext("2d", { willReadFrequently: true });
  sctx.imageSmoothingEnabled = true;
  sctx.imageSmoothingQuality = "high";
  sctx.drawImage(cropCanvas, 0, 0, cols, rows);
  const pix = sctx.getImageData(0, 0, cols, rows).data;

  const lum = new Float32Array(cols * rows);
  const hist = new Uint32Array(256);
  for (let i = 0; i < cols * rows; i++) {
    const p = i * 4;
    const v = 0.299 * pix[p] + 0.587 * pix[p + 1] + 0.114 * pix[p + 2];
    lum[i] = v;
    hist[Math.min(255, v | 0)]++;
  }
  let acc = 0, lo = 0, hi = 255;
  const total = cols * rows;
  for (let b = 0; b < 256; b++) { acc += hist[b]; if (acc >= total * 0.03) { lo = b; break; } }
  acc = 0;
  for (let b = 255; b >= 0; b--) { acc += hist[b]; if (acc >= total * 0.02) { hi = b; break; } }
  const span = Math.max(38, hi - lo);

  const dpr = targetW >= 400 ? 2 : 1.5;
  const off = document.createElement("canvas");
  off.width = Math.ceil(finalW * dpr);
  off.height = Math.ceil(finalH * dpr);
  const octx = off.getContext("2d");
  octx.setTransform(dpr, 0, 0, dpr, 0, 0);

  octx.fillStyle = "#121018";
  octx.fillRect(0, 0, finalW, finalH);

  // Dreamy Shiori under-painting wash
  octx.save();
  octx.globalAlpha = 0.38;
  octx.filter = "blur(2.4px) saturate(1.14)";
  octx.drawImage(cropCanvas, 0, 0, finalW, finalH);
  octx.restore();

  octx.font = fontStr;
  octx.textAlign = "center";
  octx.textBaseline = "middle";
  octx.globalAlpha = 0.9;

  const rampLen = RAMP.length - 1;
  for (let y = 0; y < rows; y++) {
    const py = y * cellH + cellH * 0.52;
    for (let x = 0; x < cols; x++) {
      const idx = y * cols + x;
      const p = idx * 4;
      const r = pix[p], g = pix[p + 1], b = pix[p + 2];
      const norm = Math.max(0, Math.min(1, (lum[idx] - lo) / span));

      let ch;
      let isEdge = false;
      if (x > 0 && x < cols - 1 && y > 0 && y < rows - 1) {
        const tl = lum[idx - cols - 1], tc = lum[idx - cols], tr = lum[idx - cols + 1];
        const ml = lum[idx - 1],                             mr = lum[idx + 1];
        const bl = lum[idx + cols - 1], bc = lum[idx + cols], br = lum[idx + cols + 1];
        const gx = (tr + 2 * mr + br) - (tl + 2 * ml + bl);
        const gy = (bl + 2 * bc + br) - (tl + 2 * tc + tr);
        const mag = Math.hypot(gx, gy);
        if (mag > edgeThreshold) {
          isEdge = true;
          const ang = (Math.atan2(gy, gx) * 180 / Math.PI + 180) % 180;
          if (ang < 22.5 || ang >= 157.5) ch = "|";
          else if (ang < 67.5) ch = "/";
          else if (ang < 112.5) ch = "-";
          else ch = "\\\\";
        }
      }

      if (!isEdge) {
        if (norm < 0.05) continue;
        ch = RAMP[Math.min(rampLen, Math.max(1, Math.round(norm * rampLen)))];
      }

      octx.fillStyle = enhanceRgb(r, g, b, norm);
      octx.fillText(ch, x * cellW + cellW * 0.5, py);
    }
  }

  octx.globalAlpha = 1;
  const vig = octx.createRadialGradient(
    finalW * 0.5, finalH * 0.5, Math.min(finalW, finalH) * 0.38,
    finalW * 0.5, finalH * 0.5, Math.max(finalW, finalH) * 0.72
  );
  vig.addColorStop(0, "rgba(0,0,0,0)");
  vig.addColorStop(1, "rgba(10,8,14,0.34)");
  octx.fillStyle = vig;
  octx.fillRect(0, 0, finalW, finalH);

  return off.toDataURL("image/png");
};
</script>
</body>
</html>`;

async function main() {
  const browser = await chromium.launch({ executablePath: findBrowser(), headless: true });
  const page = await browser.newPage();
  await page.setContent(RENDER_PAGE_HTML);

  for (const spec of ART_SPECS) {
    const srcPath = path.join(SRC_DIR, `${spec.id}.jpg`);
    if (!fs.existsSync(srcPath)) {
      throw new Error(`Missing source artwork: ${srcPath}`);
    }
    const b64 = fs.readFileSync(srcPath).toString('base64');
    const dataUrl = `data:image/jpeg;base64,${b64}`;

    const fx = spec.focusX ?? 0.5;
    // 1. Portrait Cover High-Render ASCII (520 x 620 logical -> 1040 x 1240 HiDPI, dense 6.2px cells!)
    const coverPng = await page.evaluate(
      ([u, ix, iy, fxVal, fy]) => window.bakeShioriAscii(u, 520, 620, 6.2, 134, ix, iy, fxVal, fy),
      [dataUrl, spec.insetX, spec.insetY, fx, spec.focusY],
    );
    fs.writeFileSync(
      path.join(OUT_DIR, `${spec.id}-cover.png`),
      Buffer.from(coverPng.replace(/^data:image\/png;base64,/, ''), 'base64'),
    );

    // 2. Wide Spread Header High-Render ASCII (620 x 280 logical -> 1240 x 560 HiDPI, dense 6.0px cells!)
    const bannerPng = await page.evaluate(
      ([u, ix, iy, fxVal, fy]) => window.bakeShioriAscii(u, 620, 280, 6.0, 132, ix, iy, fxVal, fy),
      [dataUrl, spec.insetX, spec.insetY, fx, spec.focusY],
    );
    fs.writeFileSync(
      path.join(OUT_DIR, `${spec.id}-banner.png`),
      Buffer.from(bannerPng.replace(/^data:image\/png;base64,/, ''), 'base64'),
    );

    // 3. Compact Picker Thumb High-Render ASCII (220 x 160)
    const thumbPng = await page.evaluate(
      ([u, ix, iy, fxVal, fy]) => window.bakeShioriAscii(u, 220, 160, 5.2, 128, ix, iy, fxVal, fy),
      [dataUrl, spec.insetX, spec.insetY, fx, spec.focusY],
    );
    fs.writeFileSync(
      path.join(OUT_DIR, `${spec.id}-thumb.png`),
      Buffer.from(thumbPng.replace(/^data:image\/png;base64,/, ''), 'base64'),
    );

    console.log(`✓ Baked High-Render Shiori ASCII: ${spec.id}`);
  }

  // Also bake Keisai Eisen's authentic Edo Study Shelf surimono for the Library alcove backdrop accent!
  const eisenPath = path.join(SRC_DIR, 'eisen_study.jpg');
  if (fs.existsSync(eisenPath)) {
    const eisenUrl = `data:image/jpeg;base64,${fs.readFileSync(eisenPath).toString('base64')}`;
    const eisenPng = await page.evaluate(
      ([u]) => window.bakeShioriAscii(u, 420, 420, 6.0, 132, 0.04, 0.04, 0.5, 0.5),
      [eisenUrl],
    );
    fs.writeFileSync(
      path.join(OUT_DIR, `eisen_study-plaque.png`),
      Buffer.from(eisenPng.replace(/^data:image\/png;base64,/, ''), 'base64'),
    );
    console.log('✓ Baked High-Render Shiori ASCII: eisen_study-plaque');
  }

  await browser.close();
  console.log(`\nALL ${ART_SPECS.length} HIGH-RENDER EDO ASCII ARTWORKS BAKED.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
