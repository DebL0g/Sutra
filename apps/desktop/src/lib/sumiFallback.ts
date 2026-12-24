/**
 * Pure-TypeScript mirror of `sutra_core::ascii_scene` used only when running
 * outside the Tauri native runtime (Vitest / headless visual verification).
 * In Tauri desktop builds, all frames come directly from Rust `render_sumi_scene`.
 */

export type SumiSceneKind =
  | 'mist_mountains'
  | 'bamboo_rain'
  | 'temple_lantern'
  | 'koi_ripples'
  | 'incense_smoke'
  | 'storm_ink';

export type InkLayer =
  | 'paper'
  | 'mist_wash'
  | 'medium_ink'
  | 'deep_sumi'
  | 'vermilion_accent'
  | 'ember_gold';

export interface AsciiSceneFrame {
  width: number;
  height: number;
  lines: string[];
  layers: InkLayer[];
}

function hash3(a: number, b: number, seed: number): number {
  let x = (Math.imul(a | 0, 0x9e3779b1) ^ Math.imul(b | 0, 0x85ebca77) ^ (seed | 0)) >>> 0;
  x = Math.imul(x ^ (x >>> 15), 0x2c1b3c6d) >>> 0;
  x = Math.imul(x ^ (x >>> 12), 0x297a2d39) >>> 0;
  return (x ^ (x >>> 15)) >>> 0;
}

export function renderFallbackSumiScene(
  scene: SumiSceneKind,
  width: number,
  height: number,
  frame: number,
  intensity: number,
): AsciiSceneFrame {
  const w = Math.max(12, Math.min(160, Math.floor(width)));
  const h = Math.max(6, Math.min(64, Math.floor(height)));
  const clamped = Math.max(0.15, Math.min(1.0, intensity));
  const t = (frame % 10000) * (0.06 + clamped * 0.05);

  const chars: string[] = new Array<string>(w * h).fill(' ');
  const layers: InkLayer[] = new Array<InkLayer>(w * h).fill('paper');

  const plot = (x: number, y: number, ch: string, layer: InkLayer) => {
    const ix = Math.round(x);
    const iy = Math.round(y);
    if (ix >= 0 && ix < w && iy >= 0 && iy < h) {
      const idx = iy * w + ix;
      chars[idx] = ch;
      layers[idx] = layer;
    }
  };

  if (scene === 'mist_mountains') {
    const mx = Math.floor(w * 0.82);
    const my = Math.floor(h * 0.22);
    plot(mx, my, 'O', 'ember_gold');
    plot(mx - 1, my, '(', 'mist_wash');
    plot(mx + 1, my, ')', 'mist_wash');

    for (let x = 0; x < w; x++) {
      const nx = x / w;
      const farY = Math.max(1, Math.min(h - 1, Math.floor((Math.sin(nx * 7.5 + 0.6) * 0.22 + Math.cos(nx * 14) * 0.08 + 0.56) * h)));
      const midY = Math.max(1, Math.min(h - 1, Math.floor((Math.sin(nx * 5.2 + 2.1) * 0.24 + Math.sin(nx * 11) * 0.07 + 0.66) * h)));
      const nearY = Math.max(1, Math.min(h - 1, Math.floor((Math.sin(nx * 3.8 + 4.0) * 0.2 + 0.78) * h)));

      for (let y = farY; y < h; y++) plot(x, y, y === farY ? '^' : ':', 'mist_wash');
      for (let y = midY; y < h; y++) plot(x, y, y === midY ? '/' : ';', 'medium_ink');
      for (let y = nearY; y < h; y++) plot(x, y, y === nearY ? '#' : '@', 'deep_sumi');

      const mistY = Math.floor(h * 0.68 + Math.sin(nx * Math.PI * 2 + t * 0.7) * 1.3);
      const phase = (Math.sin(x * 0.35 - t * 1.4) + 1) * 0.5;
      if (phase > 0.55 - clamped * 0.2) {
        plot(x, mistY, phase > 0.8 ? '~' : '-', 'mist_wash');
      }
    }
  } else if (scene === 'bamboo_rain') {
    const density = Math.max(2, Math.round(6 - clamped * 3));
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const hv = hash3(x + Math.floor(frame / 2), y - frame, 91);
        if (hv % (density * 7) === 0) {
          plot(x, y, '/', hv % 2 === 0 ? 'mist_wash' : 'medium_ink');
        }
      }
    }
    const anchors = [0.16, 0.25, 0.84];
    anchors.forEach((anchor, idx) => {
      const baseX = anchor * w;
      const phase = idx * 1.4;
      for (let y = 0; y < h; y++) {
        const hr = 1 - y / h;
        const sx = baseX + Math.sin(t * 0.9 + phase) * hr * hr * 2.2;
        plot(sx, y, y % 3 === 0 ? '+' : '|', 'deep_sumi');
        if (y % 3 === 1 && y < h - 1) {
          const dir = (y + idx) % 2 === 0 ? 1 : -1;
          plot(sx + dir, y, '-', 'medium_ink');
          plot(sx + dir * 2, y, dir > 0 ? '>' : '<', 'medium_ink');
        }
      }
    });
    for (let x = 0; x < w; x++) {
      if ((x + frame) % 7 < 2) plot(x, h - 1, '~', 'mist_wash');
    }
  } else if (scene === 'temple_lantern') {
    const cx = w * 0.5 + Math.sin(t * 0.8) * 1.5;
    const cy = h * 0.48;
    for (let y = 0; y < Math.floor(cy) - 2; y++) plot(cx, y, '|', 'deep_sumi');
    for (let dx = -2; dx <= 2; dx++) {
      plot(cx + dx, cy - 2, '=', 'deep_sumi');
      plot(cx + dx, cy + 2, '=', 'deep_sumi');
    }
    plot(cx, cy + 3, '|', 'vermilion_accent');
    for (let dy = -1; dy <= 1; dy++) {
      plot(cx - 2, cy + dy, '(', 'deep_sumi');
      plot(cx + 2, cy + dy, ')', 'deep_sumi');
      plot(cx - 1, cy + dy, ':', 'vermilion_accent');
      plot(cx + 1, cy + dy, ':', 'vermilion_accent');
    }
    plot(cx, cy, Math.sin(t * 3.1) > -0.2 ? '*' : '+', 'ember_gold');
    plot(cx, cy - 1, '^', 'vermilion_accent');
    plot(cx, cy + 1, 'v', 'vermilion_accent');

    const count = Math.floor(4 + clamped * 6);
    for (let i = 0; i < count; i++) {
      const fx = w * 0.5 + Math.cos(t * (0.45 + i * 0.07) + i * 2.1) * (w * 0.36);
      const fy = h * 0.52 + Math.sin(t * (0.62 + i * 0.05) + i * 1.7) * (h * 0.34);
      const bright = Math.sin(t * 2 + i) > 0.1;
      plot(fx, fy, bright ? '*' : '.', bright ? 'ember_gold' : 'mist_wash');
    }
  } else if (scene === 'koi_ripples') {
    const cx = w * 0.5;
    const cy = h * 0.52;
    const radius = (t * (1.8 + clamped)) % Math.max(4, w * 0.45);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const dx = (x - cx) * 0.55;
        const dy = y - cy;
        const dist = Math.hypot(dx, dy);
        if (Math.abs(dist - radius) < 0.65 || Math.abs(dist - radius * 0.55) < 0.5) {
          plot(x, y, (x + y) % 2 === 0 ? '~' : '.', 'mist_wash');
        }
      }
    }
    const segs: [string, InkLayer][] = [
      ['@', 'vermilion_accent'],
      ['O', 'vermilion_accent'],
      ['o', 'deep_sumi'],
      ['~', 'medium_ink'],
      ['-', 'mist_wash'],
    ];
    segs.forEach(([ch, layer], idx) => {
      const phase = t * 0.7 - idx * 0.22;
      plot(cx + Math.cos(phase) * w * 0.28, cy + Math.sin(phase * 2) * h * 0.22, ch, layer);
    });
  } else if (scene === 'incense_smoke') {
    const cx = Math.floor(w / 2);
    const by = h - 1;
    for (let dx = -3; dx <= 3; dx++) plot(cx + dx, by, Math.abs(dx) === 3 ? '_' : '=', 'deep_sumi');
    if (by > 0) plot(cx, by - 1, '*', 'vermilion_accent');
    for (let y = 0; y < h - 2; y++) {
      const rise = h - 2 - y;
      const sx = cx + Math.sin(rise * 0.48 - t * 1.1) * (1.2 + rise * 0.16 * clamped);
      const [ch, layer]: [string, InkLayer] =
        y < h / 3 ? ['.', 'mist_wash'] : y < (h * 2) / 3 ? ['~', 'mist_wash'] : ['S', 'medium_ink'];
      plot(sx, y, ch, layer);
      if (y < (h * 2) / 3) plot(sx + 1, y, "'", 'mist_wash');
    }
  } else {
    const cloudRows = Math.max(2, Math.floor(h / 3));
    for (let y = 0; y < cloudRows; y++) {
      for (let x = 0; x < w; x++) {
        const wave = (Math.sin(x * 0.25 + t * 1.3) + Math.cos(y * 0.9)) * 0.5;
        if (wave > -0.15) {
          plot(x, y, wave > 0.45 ? '#' : '=', wave > 0.45 ? 'deep_sumi' : 'medium_ink');
        }
      }
    }
    const stride = Math.max(2, Math.round(5 - clamped * 2.5));
    for (let y = cloudRows; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (hash3(x + frame * 2, y - frame, 313) % (stride * 4) === 0) {
          plot(x, y, '/', 'medium_ink');
        }
      }
    }
    if (frame % 19 === 0) {
      let bx = Math.floor((w * 2) / 3);
      for (let y = Math.floor(h / 4); y < h - 1; y++) {
        plot(bx, y, '/', 'ember_gold');
        bx += y % 2 === 0 ? -1 : 1;
      }
    }
  }

  const lines: string[] = [];
  for (let y = 0; y < h; y++) {
    lines.push(chars.slice(y * w, (y + 1) * w).join(''));
  }

  return { width: w, height: h, lines, layers };
}
