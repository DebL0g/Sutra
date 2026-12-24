/**
 * Procedural Edo-period physical book materials:
 * - Organic handmade Kozo-bark Washi rice paper grain (seamless data URL)
 * - Traditional Japanese Asanoha (hemp-leaf) woven silk brocade cover pattern
 */

const cache = new Map<string, string>();

/**
 * Generates a tileable fibrous Washi / Xuan rice paper texture with organic mulberry bark threads.
 */
export function getWashiPaperTexture(isDark: boolean): string {
  const key = isDark ? 'washi-dark' : 'washi-light';
  const cached = cache.get(key);
  if (cached) return cached;
  if (typeof document === 'undefined') return '';

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const img = ctx.createImageData(size, size);
  const data = img.data;

  // Fine organic paper speckle grain
  let seed = isDark ? 918273 : 135791;
  const rand = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 0xffffffff;
  };

  for (let i = 0; i < data.length; i += 4) {
    const n = rand();
    if (isDark) {
      const v = n > 0.5 ? 230 : 20;
      data[i] = v;
      data[i + 1] = Math.round(v * 0.92);
      data[i + 2] = Math.round(v * 0.8);
      data[i + 3] = Math.round(Math.abs(n - 0.5) * 18);
    } else {
      const warm = n > 0.65 ? 120 : 195;
      data[i] = warm;
      data[i + 1] = Math.round(warm * 0.86);
      data[i + 2] = Math.round(warm * 0.68);
      data[i + 3] = Math.round(Math.abs(n - 0.5) * 28);
    }
  }
  ctx.putImageData(img, 0, 0);

  // Subtle curved Kozo mulberry paper fibers woven through the sheet
  ctx.lineWidth = 0.7;
  for (let f = 0; f < 95; f++) {
    const x = rand() * size;
    const y = rand() * size;
    const len = 8 + rand() * 24;
    const ang = rand() * Math.PI * 2;
    const bend = (rand() - 0.5) * 8;
    ctx.strokeStyle = isDark
      ? `rgba(235, 220, 195, ${(0.02 + rand() * 0.04).toFixed(3)})`
      : `rgba(128, 98, 66, ${(0.04 + rand() * 0.06).toFixed(3)})`;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(
      x + Math.cos(ang) * len * 0.5 + bend,
      y + Math.sin(ang) * len * 0.5 - bend,
      x + Math.cos(ang) * len,
      y + Math.sin(ang) * len,
    );
    ctx.stroke();
  }

  const url = canvas.toDataURL('image/png');
  cache.set(key, url);
  return url;
}

/**
 * Generates an SVG data-URL tile of traditional Edo Asanoha (hemp-leaf) woven silk brocade.
 */
export function getAsanohaSilkPattern(strokeColor = 'rgba(218, 186, 128, 0.11)'): string {
  const key = `asanoha-${strokeColor}`;
  const cached = cache.get(key);
  if (cached) return cached;

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="56" height="48" viewBox="0 0 56 48">
    <g fill="none" stroke="${strokeColor}" stroke-width="0.85">
      <path d="M28 0 L56 16 L56 32 L28 48 L0 32 L0 16 Z"/>
      <path d="M28 0 L28 48 M0 16 L56 32 M56 16 L0 32"/>
      <path d="M28 24 L14 8 L28 0 M28 24 L42 8 L28 0 M28 24 L42 40 L28 48 M28 24 L14 40 L28 48"/>
      <path d="M28 24 L0 24 M28 24 L56 24"/>
    </g>
  </svg>`;
  const encoded = `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
  cache.set(key, encoded);
  return encoded;
}
