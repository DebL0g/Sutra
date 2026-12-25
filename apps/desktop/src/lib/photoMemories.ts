import { renderShioriAsciiToCanvas } from './highRenderAscii';

export type PhotoRenderStyle = 'ascii' | 'polaroid' | 'ink_wash';

export const PHOTO_STYLE_META: Record<
  PhotoRenderStyle,
  { id: PhotoRenderStyle; label: string; short: string }
> = {
  ascii: { id: 'ascii', label: 'High-Render ASCII', short: 'ASCII' },
  polaroid: { id: 'polaroid', label: 'Washi Polaroid', short: 'Polaroid' },
  ink_wash: { id: 'ink_wash', label: 'Sumi Ink Wash', short: 'Ink Wash' },
};

export const PHOTO_STYLE_ORDER: PhotoRenderStyle[] = ['ascii', 'polaroid', 'ink_wash'];

export function parsePhotoStyle(raw: string | null | undefined): PhotoRenderStyle {
  if (raw === 'polaroid' || raw === 'ink_wash' || raw === 'ascii') return raw;
  return 'ascii';
}

export function nextPhotoStyle(current: PhotoRenderStyle): PhotoRenderStyle {
  const idx = PHOTO_STYLE_ORDER.indexOf(current);
  return PHOTO_STYLE_ORDER[(idx + 1) % PHOTO_STYLE_ORDER.length];
}

export async function fileToCompactDataUrl(file: File, maxDim = 960): Promise<string> {
  const rawUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error ?? new Error('Failed to read image file'));
    reader.readAsDataURL(file);
  });

  if (typeof document === 'undefined' || !('createElement' in document)) {
    return rawUrl;
  }

  return await new Promise<string>((resolve) => {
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

export function renderStyledPhotoToCanvas(
  canvas: HTMLCanvasElement,
  img: HTMLImageElement,
  style: PhotoRenderStyle,
): void {
  if (style === 'ascii') {
    renderShioriAsciiToCanvas(canvas, img, 320, 5.4);
    return;
  }

  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return;

  const aspect = img.naturalWidth / Math.max(1, img.naturalHeight);
  const w = Math.min(340, Math.max(180, Math.round(aspect >= 1 ? 290 : 230)));
  const h = Math.max(120, Math.round(w / Math.max(0.55, Math.min(1.85, aspect))));

  canvas.width = w;
  canvas.height = h;
  canvas.style.width = `${w}px`;
  canvas.style.height = `${h}px`;

  if (style === 'polaroid') {
    ctx.drawImage(img, 0, 0, w, h);
    const frame = ctx.getImageData(0, 0, w, h);
    const data = frame.data;
    for (let i = 0; i < data.length; i += 4) {
      data[i] = Math.min(255, data[i] * 1.04 + 6);
      data[i + 1] = Math.min(255, data[i + 1] * 1.01 + 3);
      data[i + 2] = Math.max(0, data[i + 2] * 0.94);
    }
    ctx.putImageData(frame, 0, 0);
    return;
  }

  // Sumi Ink Wash — soft monochrome charcoal wash feathered into Washi paper
  ctx.drawImage(img, 0, 0, w, h);
  const frame = ctx.getImageData(0, 0, w, h);
  const data = frame.data;
  for (let y = 0; y < h; y++) {
    const ny = (y / h - 0.5) * 2;
    for (let x = 0; x < w; x++) {
      const nx = (x / w - 0.5) * 2;
      const edgeFade = Math.max(0, Math.min(1, 1.18 - Math.hypot(nx * 0.92, ny * 0.92)));
      const idx = (y * w + x) * 4;
      const luma = 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
      const inkStrength = Math.max(0, Math.min(1, (242 - luma) / 215));
      data[idx] = 28;
      data[idx + 1] = 23;
      data[idx + 2] = 19;
      data[idx + 3] = Math.round(inkStrength * edgeFade * 238);
    }
  }
  ctx.putImageData(frame, 0, 0);
}
