// Shiori-grade High-Render Sobel Edge-Aware Full-RGB Colored ASCII Renderer
// Runs fast in-browser on Canvas2D (no WebGL2 overhead!) so user photos pasted
// or dropped into SUTRA can be toggled 1-click into museum-grade colored ASCII.

const RAMP = '  .·:∘;=+*#';

function enhanceRgb(r: number, g: number, b: number, lumNorm: number): string {
  const avg = (r + g + b) / 3;
  const satBoost = 1.16;
  let nr = avg + (r - avg) * satBoost;
  let ng = avg + (g - avg) * satBoost;
  let nb = avg + (b - avg) * satBoost;
  const lift = 1.03 + (1 - lumNorm) * 0.14;
  nr = Math.min(250, Math.max(28, Math.round(nr * lift + 5)));
  ng = Math.min(244, Math.max(26, Math.round(ng * lift + 3)));
  nb = Math.min(238, Math.max(30, Math.round(nb * lift)));
  return `rgb(${nr},${ng},${nb})`;
}

export function renderShioriAsciiToCanvas(
  canvas: HTMLCanvasElement,
  img: HTMLImageElement,
  maxWidth = 340,
  cellH = 5.6,
): void {
  const srcW = Math.max(1, img.naturalWidth || img.width);
  const srcH = Math.max(1, img.naturalHeight || img.height);
  const ratio = srcW / srcH;

  const targetW = Math.min(maxWidth, Math.max(220, maxWidth));
  const targetH = Math.max(130, Math.min(290, Math.round(targetW / ratio)));

  const fontStr = `600 ${cellH}px "Cascadia Code", Consolas, "Courier New", monospace`;
  const probe = document.createElement('canvas').getContext('2d');
  if (!probe) return;
  probe.font = fontStr;
  const cellW = Math.max(3.4, probe.measureText('M').width * 0.94);

  const cols = Math.min(132, Math.max(46, Math.floor(targetW / cellW)));
  const rows = Math.min(68, Math.max(24, Math.floor(targetH / cellH)));
  const finalW = Math.round(cols * cellW);
  const finalH = Math.round(rows * cellH);

  const sample = document.createElement('canvas');
  sample.width = cols;
  sample.height = rows;
  const sctx = sample.getContext('2d', { willReadFrequently: true });
  if (!sctx) return;
  sctx.imageSmoothingEnabled = true;
  sctx.drawImage(img, 0, 0, cols, rows);
  const pix = sctx.getImageData(0, 0, cols, rows).data;

  const lum = new Float32Array(cols * rows);
  const hist = new Uint32Array(256);
  for (let i = 0; i < cols * rows; i++) {
    const p = i * 4;
    const v = 0.299 * pix[p] + 0.587 * pix[p + 1] + 0.114 * pix[p + 2];
    lum[i] = v;
    hist[Math.min(255, v | 0)]++;
  }
  let acc = 0;
  let lo = 0;
  let hi = 255;
  const total = cols * rows;
  for (let b = 0; b < 256; b++) {
    acc += hist[b];
    if (acc >= total * 0.03) {
      lo = b;
      break;
    }
  }
  acc = 0;
  for (let b = 255; b >= 0; b--) {
    acc += hist[b];
    if (acc >= total * 0.02) {
      hi = b;
      break;
    }
  }
  const span = Math.max(38, hi - lo);

  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.ceil(finalW * dpr);
  canvas.height = Math.ceil(finalH * dpr);
  canvas.style.width = `${finalW}px`;
  canvas.style.height = `${finalH}px`;

  const octx = canvas.getContext('2d');
  if (!octx) return;
  octx.setTransform(dpr, 0, 0, dpr, 0, 0);

  // Sumi-obsidian ink backing
  octx.fillStyle = '#121018';
  octx.fillRect(0, 0, finalW, finalH);

  // Dreamy under-painting wash
  octx.save();
  octx.globalAlpha = 0.36;
  octx.filter = 'blur(2px) saturate(1.12)';
  octx.drawImage(img, 0, 0, finalW, finalH);
  octx.restore();

  // Sobel edge-aware colored ASCII glyphs
  octx.font = fontStr;
  octx.textAlign = 'center';
  octx.textBaseline = 'middle';
  octx.globalAlpha = 0.9;

  const rampLen = RAMP.length - 1;
  for (let y = 0; y < rows; y++) {
    const py = y * cellH + cellH * 0.52;
    for (let x = 0; x < cols; x++) {
      const idx = y * cols + x;
      const p = idx * 4;
      const r = pix[p];
      const g = pix[p + 1];
      const b = pix[p + 2];
      const norm = Math.max(0, Math.min(1, (lum[idx] - lo) / span));

      let ch = '.';
      let isEdge = false;
      if (x > 0 && x < cols - 1 && y > 0 && y < rows - 1) {
        const tl = lum[idx - cols - 1];
        const tc = lum[idx - cols];
        const tr = lum[idx - cols + 1];
        const ml = lum[idx - 1];
        const mr = lum[idx + 1];
        const bl = lum[idx + cols - 1];
        const bc = lum[idx + cols];
        const br = lum[idx + cols + 1];
        const gx = tr + 2 * mr + br - (tl + 2 * ml + bl);
        const gy = bl + 2 * bc + br - (tl + 2 * tc + tr);
        const mag = Math.hypot(gx, gy);
        if (mag > 134) {
          isEdge = true;
          const ang = ((Math.atan2(gy, gx) * 180) / Math.PI + 180) % 180;
          if (ang < 22.5 || ang >= 157.5) ch = '|';
          else if (ang < 67.5) ch = '/';
          else if (ang < 112.5) ch = '-';
          else ch = '\\';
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
}
