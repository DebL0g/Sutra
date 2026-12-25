/**
 * Instant Analog Photo Memory Engine for SUTRA HD-2D.
 * Zero ASCII walls — turns any pasted (Ctrl+V), dropped, or chosen image into:
 *   1. 'polaroid'  — Warm vintage film photo held down with translucent washi tape
 *   2. 'woodblock' — Crisp Hi-Bit 5-color Okami x Eastward Bayer-dithered woodblock print
 *   3. 'ink_wash'  — Soft transparent Sumi-ink sketch that soaks straight into Washi paper
 */

export type PhotoMemoryStyle = 'polaroid' | 'woodblock' | 'ink_wash';

export const PHOTO_STYLE_LABELS: Record<PhotoMemoryStyle, { name: string; short: string }> = {
  polaroid: { name: 'Washi Polaroid', short: 'Polaroid' },
  woodblock: { name: 'Woodblock Dither', short: 'Woodblock' },
  ink_wash: { name: 'Sumi Ink Wash', short: 'Ink Wash' },
};

export function parsePhotoStyle(payload: string | null | undefined): PhotoMemoryStyle {
  if (payload === 'woodblock' || payload === 'ink_wash' || payload === 'polaroid') {
    return payload;
  }
  return 'polaroid';
}

export function nextPhotoStyle(current: PhotoMemoryStyle): PhotoMemoryStyle {
  if (current === 'polaroid') return 'woodblock';
  if (current === 'woodblock') return 'ink_wash';
  return 'polaroid';
}

/**
 * Downscales an uploaded/pasted image File into a crisp, compact JPEG data URL
 * so SQLite persistence and page flips stay instant (<5ms).
 */
export async function fileToCompactDataUrl(file: File, maxDim = 720): Promise<string> {
  const rawUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error ?? new Error('Failed to read image'));
    reader.readAsDataURL(file);
  });

  if (typeof document === 'undefined') return rawUrl;

  return new Promise<string>((resolve) => {
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, maxDim / Math.max(img.width, img.height, 1));
      const w = Math.max(1, Math.round(img.width * scale));
      const h = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(rawUrl);
        return;
      }
      ctx.drawImage(img, 0, 0, w, h);
      resolve(canvas.toDataURL('image/jpeg', 0.86));
    };
    img.onerror = () => resolve(rawUrl);
    img.src = rawUrl;
  });
}

// 4x4 Bayer ordered dithering matrix for crisp Octopath/Eastward hi-bit woodblock texture
const BAYER_4X4 = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];

// Okami x Eastward 5-color Edo Woodblock Palette (Sumi, Indigo, Ochre, Vermilion, Washi)
const WOODBLOCK_PALETTE: Array<[number, number, number]> = [
  [30, 23, 18],    // Deep pine-soot sumi
  [48, 72, 92],    // Aizome indigo shadow
  [174, 132, 78],  // Warm golden ochre
  [178, 56, 42],   // Cinnabar vermilion
  [242, 233, 214], // Soft handmade Washi
];

function nearestPaletteColor(r: number, g: number, b: number): [number, number, number] {
  let best = WOODBLOCK_PALETTE[0];
  let bestDist = Infinity;
  for (const p of WOODBLOCK_PALETTE) {
    const dr = r - p[0];
    const dg = g - p[1];
    const db = b - p[2];
    const dist = dr * dr * 0.3 + dg * dg * 0.59 + db * db * 0.11;
    if (dist < bestDist) {
      bestDist = dist;
      best = p;
    }
  }
  return best;
}

/**
 * Renders a photo data URL onto a canvas using the selected analog Edo style.
 */
export function renderStyledPhotoToCanvas(
  img: HTMLImageElement,
  canvas: HTMLCanvasElement,
  style: PhotoMemoryStyle,
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  if (style === 'polaroid') {
    const targetW = Math.min(480, img.naturalWidth || 480);
    const ratio = (img.naturalHeight || 320) / Math.max(1, img.naturalWidth || 480);
    const targetH = Math.max(1, Math.round(targetW * ratio));
    canvas.width = targetW;
    canvas.height = targetH;
    ctx.drawImage(img, 0, 0, targetW, targetH);

    // Subtle warm vintage analog film glaze
    const imgData = ctx.getImageData(0, 0, targetW, targetH);
    const d = imgData.data;
    for (let i = 0; i < d.length; i += 4) {
      const r = d[i];
      const g = d[i + 1];
      const b = d[i + 2];
      d[i] = Math.min(255, Math.round(r * 1.03 + 8));
      d[i + 1] = Math.min(255, Math.round(g * 0.99 + 4));
      d[i + 2] = Math.min(255, Math.round(b * 0.89));
    }
    ctx.putImageData(imgData, 0, 0);
    return;
  }

  if (style === 'woodblock') {
    // Crisp hi-bit pixel resolution (200px wide) scaled cleanly with image-rendering: pixelated
    const pw = 200;
    const ratio = (img.naturalHeight || 150) / Math.max(1, img.naturalWidth || 200);
    const ph = Math.max(1, Math.round(pw * ratio));
    canvas.width = pw;
    canvas.height = ph;
    ctx.drawImage(img, 0, 0, pw, ph);

    const imgData = ctx.getImageData(0, 0, pw, ph);
    const d = imgData.data;
    for (let y = 0; y < ph; y++) {
      for (let x = 0; x < pw; x++) {
        const idx = (y * pw + x) * 4;
        const bayer = (BAYER_4X4[y & 3][x & 3] / 16 - 0.5) * 46;
        const r = Math.max(0, Math.min(255, d[idx] + bayer));
        const g = Math.max(0, Math.min(255, d[idx + 1] + bayer));
        const b = Math.max(0, Math.min(255, d[idx + 2] + bayer));
        const [pr, pg, pb] = nearestPaletteColor(r, g, b);
        d[idx] = pr;
        d[idx + 1] = pg;
        d[idx + 2] = pb;
        d[idx + 3] = 255;
      }
    }
    ctx.putImageData(imgData, 0, 0);
    return;
  }

  // 'ink_wash': transparent Sumi-ink sketch that soaks natively into the Washi paper!
  const pw = 240;
  const ratio = (img.naturalHeight || 180) / Math.max(1, img.naturalWidth || 240);
  const ph = Math.max(1, Math.round(pw * ratio));
  canvas.width = pw;
  canvas.height = ph;
  ctx.drawImage(img, 0, 0, pw, ph);

  const imgData = ctx.getImageData(0, 0, pw, ph);
  const d = imgData.data;
  for (let y = 0; y < ph; y++) {
    for (let x = 0; x < pw; x++) {
      const idx = (y * pw + x) * 4;
      const lum = (0.299 * d[idx] + 0.587 * d[idx + 1] + 0.114 * d[idx + 2]) / 255;
      const bayer = (BAYER_4X4[y & 3][x & 3] / 16 - 0.5) * 0.16;
      const ink = Math.max(0, Math.min(1, (1 - lum) * 1.18 + bayer - 0.08));
      // Soft radial edge feather so ink wash blends cleanly with zero hard rectangular border
      const ex = Math.min(x / 18, (pw - 1 - x) / 18, 1);
      const ey = Math.min(y / 18, (ph - 1 - y) / 18, 1);
      const feather = Math.max(0, Math.min(1, ex * ey));
      d[idx] = 33;
      d[idx + 1] = 24;
      d[idx + 2] = 18;
      d[idx + 3] = Math.round(ink * feather * 230);
    }
  }
  ctx.putImageData(imgData, 0, 0);
}
