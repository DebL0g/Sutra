/**
 * SUTRA 3D — Real Three.js WebGL2 Book, Spine-Out Library Shelf & Curved Page-Flip Engine.
 *
 * Blends soft antique Japanese Wahon cloth/Washi with restrained traveler's leather spine
 * & antique brass accents. Renders on a transparent canvas with a soft feathered atmospheric
 * shadow halo so the 3D shelf and 3D book float organically without a hard window frame.
 */
import * as THREE from 'three';
import type { Book, SumiSceneKind } from './bridge';
import { EDO_BRAILLE_STAMPS, type DualToneAsciiStamp } from './edoAsciiStamps';
import { BOOK_THEMES, COVER_FABRICS, SCENE_CATALOG } from './themes';

export type StageMode = 'shelf' | 'closed' | 'opening' | 'open' | 'closing';

export interface ProjectedSpreadRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface PageTurnSnapshot {
  title: string;
  date: string;
  excerpt: string;
  truthExcerpt: string;
  paperHex: string;
  inkHex: string;
  vermilionHex: string;
}

export interface Sutra3DCallbacks {
  onHoverShelfBook?: (bookId: string | null, screenPos?: { x: number; y: number }) => void;
  onSelectShelfBook?: (bookId: string) => void;
  onClickNewSlot?: () => void;
  onClickClosedBook?: () => void;
  onModeAnimationDone?: (nextMode: 'open' | 'closed') => void;
  onPageFlipHalfway?: () => void;
  onPageFlipComplete?: () => void;
  onSpreadRectChange?: (rect: ProjectedSpreadRect) => void;
}

const COVER_CRESTS: DualToneAsciiStamp[] = [
  EDO_BRAILLE_STAMPS.quiet_hope,
  EDO_BRAILLE_STAMPS.joy,
  EDO_BRAILLE_STAMPS.melancholy,
  EDO_BRAILLE_STAMPS.serenity,
  EDO_BRAILLE_STAMPS.clarity,
  EDO_BRAILLE_STAMPS.exhaustion,
];

function stampForScene(scene: SumiSceneKind): DualToneAsciiStamp {
  switch (scene) {
    case 'mist_mountains':
      return EDO_BRAILLE_STAMPS.quiet_hope;
    case 'temple_lantern':
      return EDO_BRAILLE_STAMPS.joy;
    case 'bamboo_rain':
      return EDO_BRAILLE_STAMPS.melancholy;
    case 'koi_ripples':
      return EDO_BRAILLE_STAMPS.exhaustion;
    case 'incense_smoke':
      return EDO_BRAILLE_STAMPS.serenity;
    case 'storm_ink':
      return EDO_BRAILLE_STAMPS.clarity;
  }
}

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function createRadialShadowHaloTexture(): THREE.CanvasTexture {
  const s = 512;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d');
  if (ctx) {
    const g = ctx.createRadialGradient(s * 0.5, s * 0.5, s * 0.08, s * 0.5, s * 0.5, s * 0.5);
    g.addColorStop(0, 'rgba(28, 19, 12, 0.34)');
    g.addColorStop(0.42, 'rgba(38, 26, 16, 0.16)');
    g.addColorStop(0.75, 'rgba(46, 32, 20, 0.05)');
    g.addColorStop(1, 'rgba(46, 32, 20, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, s, s);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createPageEdgeTexture(baseHex: string): THREE.CanvasTexture {
  const w = 128;
  const h = 256;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 3) {
      const dark = x % 6 === 0;
      ctx.fillStyle = dark ? 'rgba(64, 46, 28, 0.16)' : 'rgba(255, 250, 238, 0.22)';
      ctx.fillRect(x, 0, 1.5, h);
    }
    const g = ctx.createLinearGradient(0, 0, w, 0);
    g.addColorStop(0, 'rgba(34, 22, 12, 0.2)');
    g.addColorStop(0.5, 'rgba(0, 0, 0, 0)');
    g.addColorStop(1, 'rgba(34, 22, 12, 0.24)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSpineLabelTexture(book: Book, indexNum: number): THREE.CanvasTexture {
  const w = 256;
  const h = 768;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (ctx) {
    const fabric = COVER_FABRICS[book.cover_fabric];
    // Supple leather-cloth spine background
    const g = ctx.createLinearGradient(0, 0, w, 0);
    g.addColorStop(0, '#2a1c13');
    g.addColorStop(0.25, fabric.spineTint);
    g.addColorStop(0.5, '#593f2d');
    g.addColorStop(0.75, fabric.spineTint);
    g.addColorStop(1, '#24170f');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    // Subtle antique gold blind-tooled double bands
    ctx.strokeStyle = 'rgba(218, 186, 126, 0.45)';
    ctx.lineWidth = 3;
    for (const y of [86, 100, 668, 682]) {
      ctx.beginPath();
      ctx.moveTo(18, y);
      ctx.lineTo(w - 18, y);
      ctx.stroke();
    }

    // Pasted soft Washi vertical spine slip (Daisen)
    const slipX = 48;
    const slipY = 148;
    const slipW = w - 96;
    const slipH = 380;
    ctx.fillStyle = '#efe5d0';
    ctx.fillRect(slipX, slipY, slipW, slipH);
    ctx.strokeStyle = 'rgba(42, 28, 16, 0.55)';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(slipX, slipY, slipW, slipH);
    ctx.strokeStyle = 'rgba(166, 51, 38, 0.35)';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(slipX + 6, slipY + 6, slipW - 12, slipH - 12);

    // Rotated legible title down the spine slip
    ctx.save();
    ctx.translate(w / 2, slipY + slipH / 2);
    ctx.rotate(Math.PI / 2);
    ctx.fillStyle = '#201711';
    ctx.font = '600 28px "Kaisei Tokumin", Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const title = book.title.length > 22 ? `${book.title.slice(0, 21)}…` : book.title;
    ctx.fillText(title, 0, 0);
    ctx.restore();

    // Carved crimson Hanko chop below title slip
    const sealSize = 68;
    const sealX = (w - sealSize) / 2;
    const sealY = 562;
    ctx.fillStyle = '#a63326';
    ctx.fillRect(sealX, sealY, sealSize, sealSize);
    ctx.strokeStyle = 'rgba(248, 236, 214, 0.55)';
    ctx.lineWidth = 2;
    ctx.strokeRect(sealX + 4, sealY + 4, sealSize - 8, sealSize - 8);
    ctx.fillStyle = '#f8ecd6';
    ctx.font = '400 40px "Yuji Syuku", Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(book.seal_inscription || '経', w / 2, sealY + sealSize / 2 + 2);

    // Roman/Kanji volume index at top
    ctx.fillStyle = 'rgba(228, 204, 158, 0.85)';
    ctx.font = '600 22px "Kaisei Tokumin", Georgia, serif';
    ctx.fillText(`VOL · ${indexNum + 1}`, w / 2, 52);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function drawBrailleStampOnCtx(
  ctx: CanvasRenderingContext2D,
  stamp: DualToneAsciiStamp,
  x: number,
  y: number,
  w: number,
  h: number,
  inkColor: string,
  accentColor: string,
) {
  const inkRows = stamp.ink.split('\n');
  const accentRows = stamp.accent.split('\n');
  const numRows = inkRows.length;
  const numCols = inkRows[0]?.length ?? 44;

  const cellW = w / (numCols * 2);
  const cellH = h / (numRows * 4);
  const dotW = Math.max(1.1, cellW * 0.9);
  const dotH = Math.max(1.1, cellH * 0.9);

  const offsets: Array<[number, number, number]> = [
    [0, 0, 0x01],
    [0, 1, 0x02],
    [0, 2, 0x04],
    [1, 0, 0x08],
    [1, 1, 0x10],
    [1, 2, 0x20],
    [0, 3, 0x40],
    [1, 3, 0x80],
  ];

  ctx.fillStyle = inkColor;
  for (let r = 0; r < numRows; r++) {
    const row = inkRows[r];
    for (let c = 0; c < row.length; c++) {
      const mask = row.charCodeAt(c) - 0x2800;
      if (mask <= 0) continue;
      const bx = x + c * 2 * cellW;
      const by = y + r * 4 * cellH;
      for (const [dx, dy, bit] of offsets) {
        if (mask & bit) ctx.fillRect(bx + dx * cellW, by + dy * cellH, dotW, dotH);
      }
    }
  }

  ctx.fillStyle = accentColor;
  for (let r = 0; r < accentRows.length; r++) {
    const row = accentRows[r];
    for (let c = 0; c < row.length; c++) {
      const mask = row.charCodeAt(c) - 0x2800;
      if (mask <= 0) continue;
      const bx = x + c * 2 * cellW;
      const by = y + r * 4 * cellH;
      for (const [dx, dy, bit] of offsets) {
        if (mask & bit) ctx.fillRect(bx + dx * cellW, by + dy * cellH, dotW * 1.15, dotH * 1.15);
      }
    }
  }
}

function drawUltraHiResCoverAscii(
  ctx: CanvasRenderingContext2D,
  sceneImg: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number,
  inkColor: string,
  accentColor: string,
) {
  // 184x184 subpixel Atkinson-dithered dual-tone woodblock ASCII right onto the 3D cover!
  const pw = 184;
  const ph = 184;
  const off = document.createElement('canvas');
  off.width = pw;
  off.height = ph;
  const octx = off.getContext('2d');
  if (!octx) return;
  octx.fillStyle = '#ffffff';
  octx.fillRect(0, 0, pw, ph);
  octx.drawImage(sceneImg, 0, 0, pw, ph);
  const data = octx.getImageData(0, 0, pw, ph).data;

  const lum = new Float32Array(pw * ph);
  const red = new Float32Array(pw * ph);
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
    red[i] = Math.max(0, r - Math.max(g, b) * 1.15 - 0.08);
  }
  const span = Math.max(0.2, maxL - minL);
  const errBuf = new Float32Array(pw * ph);
  for (let i = 0; i < pw * ph; i++) {
    const norm = (lum[i] - minL) / span;
    errBuf[i] = Math.max(0, Math.min(1, 1 - Math.pow(norm, 0.86)));
  }

  const dx = w / pw;
  const dy = h / ph;
  const dw = Math.max(1.3, dx * 0.88);
  const dh = Math.max(1.3, dy * 0.88);

  const inkRects: Array<[number, number]> = [];
  const redRects: Array<[number, number]> = [];

  for (let py = 0; py < ph; py++) {
    for (let px = 0; px < pw; px++) {
      const idx = py * pw + px;
      const oldV = errBuf[idx];
      const isRed = red[idx] > 0.075;
      const on = oldV >= 0.33;
      if (isRed && (on || oldV >= 0.18)) {
        redRects.push([x + px * dx, y + py * dy]);
      } else if (on) {
        inkRects.push([x + px * dx, y + py * dy]);
      }
      const err = (oldV - (on || isRed ? 1 : 0)) / 8;
      if (px + 1 < pw) errBuf[idx + 1] += err;
      if (px + 2 < pw) errBuf[idx + 2] += err;
      if (py + 1 < ph) {
        if (px > 0) errBuf[idx + pw - 1] += err;
        errBuf[idx + pw] += err;
        if (px + 1 < pw) errBuf[idx + pw + 1] += err;
      }
      if (py + 2 < ph) errBuf[idx + pw * 2] += err;
    }
  }

  ctx.fillStyle = inkColor;
  for (const [rx, ry] of inkRects) ctx.fillRect(rx, ry, dw, dh);
  ctx.fillStyle = accentColor;
  for (const [rx, ry] of redRects) ctx.fillRect(rx, ry, dw * 1.12, dh * 1.12);
}

function traceHandTornDecklePath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  amp: number,
  seed: number,
) {
  const step = 18;
  const jitter = (n: number) => {
    const s = Math.sin(n * 12.9898 + seed * 78.233) * 43758.5453;
    return (s - Math.floor(s) - 0.5) * 2 * amp;
  };
  ctx.beginPath();
  let k = 1;
  ctx.moveTo(x + jitter(k++), y + jitter(k++));
  for (let px = x + step; px < x + w; px += step) {
    ctx.lineTo(px, y + jitter(k++));
  }
  ctx.lineTo(x + w + jitter(k++), y + jitter(k++));
  for (let py = y + step; py < y + h; py += step) {
    ctx.lineTo(x + w + jitter(k++), py);
  }
  ctx.lineTo(x + w + jitter(k++), y + h + jitter(k++));
  for (let px = x + w - step; px > x; px -= step) {
    ctx.lineTo(px, y + h + jitter(k++));
  }
  ctx.lineTo(x + jitter(k++), y + h + jitter(k++));
  for (let py = y + h - step; py > y; py -= step) {
    ctx.lineTo(x + jitter(k++), py);
  }
  ctx.closePath();
}

function createFrontCoverOverlayTexture(
  book: Book,
  entryCount: number,
  sceneKind: SumiSceneKind,
  clothImg: HTMLImageElement | null,
  sceneImg: HTMLImageElement | null = null,
): THREE.CanvasTexture {
  const w = 1024;
  const h = 1360;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (ctx) {
    const fabric = COVER_FABRICS[book.cover_fabric];
    const palette = BOOK_THEMES[book.theme];
    const sceneMeta = SCENE_CATALOG[sceneKind];
    const stamp = stampForScene(sceneKind);

    // Base woven cloth
    ctx.fillStyle = fabric.base;
    ctx.fillRect(0, 0, w, h);
    if (clothImg) {
      ctx.drawImage(clothImg, 0, 0, w, h);
    }

    // Subtle leather-to-cloth stitched hinge strip along left side (restrained B accent)
    const hingeW = 92;
    const lg = ctx.createLinearGradient(0, 0, hingeW, 0);
    lg.addColorStop(0, '#3a271b');
    lg.addColorStop(0.7, fabric.spineTint);
    lg.addColorStop(1, 'rgba(42, 28, 18, 0.92)');
    ctx.fillStyle = lg;
    ctx.fillRect(0, 0, hingeW, h);

    // Fine gold-tan saddle stitch line along the leather-cloth seam
    ctx.strokeStyle = 'rgba(226, 204, 162, 0.6)';
    ctx.lineWidth = 2.4;
    ctx.setLineDash([12, 9]);
    ctx.beginPath();
    ctx.moveTo(hingeW - 12, 28);
    ctx.lineTo(hingeW - 12, h - 28);
    ctx.stroke();
    ctx.setLineDash([]);

    // Delicate debossed border frame on cloth
    ctx.strokeStyle = fabric.lightCover ? 'rgba(54, 40, 26, 0.24)' : 'rgba(232, 218, 190, 0.22)';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(hingeW + 34, 42, w - hingeW - 76, h - 84);

    // Pasted Hand-Torn Deckle Washi Daisen Title Slip (organic torn edges, never a CAD sticker!)
    const dX = hingeW + 66;
    const dY = 92;
    const dW = 588;
    const dH = 224;
    ctx.save();
    ctx.shadowColor = 'rgba(12, 8, 4, 0.3)';
    ctx.shadowBlur = 14;
    ctx.shadowOffsetY = 5;
    traceHandTornDecklePath(ctx, dX, dY, dW, dH, 3.6, 17);
    ctx.fillStyle = '#efe5cf';
    ctx.fill();
    ctx.restore();

    ctx.strokeStyle = 'rgba(42, 30, 20, 0.42)';
    ctx.lineWidth = 1.6;
    ctx.strokeRect(dX + 10, dY + 10, dW - 20, dH - 20);
    ctx.strokeStyle = 'rgba(166, 51, 38, 0.28)';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(dX + 16, dY + 16, dW - 32, dH - 32);

    ctx.fillStyle = '#9c3024';
    ctx.font = '600 22px monospace';
    ctx.fillText('SUTRA · 経', dX + 34, dY + 52);

    ctx.fillStyle = '#1f1712';
    ctx.font = '400 56px "Yuji Syuku", Georgia, serif';
    const title = book.title.length > 20 ? `${book.title.slice(0, 19)}…` : book.title;
    ctx.fillText(title, dX + 34, dY + 124);

    ctx.fillStyle = '#5c4937';
    ctx.font = '400 28px "Kaisei Tokumin", Georgia, serif';
    ctx.fillText(book.subtitle || 'Private Ink & Quiet Reflection', dX + 34, dY + 178);

    // Crimson Hanko Seal Stamp (top right)
    const sSize = 114;
    const sX = w - 182;
    const sY = 98;
    ctx.fillStyle = '#a63326';
    ctx.fillRect(sX, sY, sSize, sSize);
    ctx.strokeStyle = 'rgba(248, 238, 218, 0.52)';
    ctx.lineWidth = 3;
    ctx.strokeRect(sX + 7, sY + 7, sSize - 14, sSize - 14);
    ctx.fillStyle = '#f8eedb';
    ctx.font = '400 66px "Yuji Syuku", Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(book.seal_inscription || '経', sX + sSize / 2, sY + sSize / 2 + 3);

    ctx.fillStyle = fabric.lightCover ? 'rgba(34, 24, 16, 0.78)' : 'rgba(236, 224, 200, 0.85)';
    ctx.font = '500 22px "Kaisei Tokumin", Georgia, serif';
    ctx.fillText(`${palette.kanji} · ${entryCount} ${entryCount === 1 ? 'leaf' : 'leaves'}`, sX + sSize / 2, sY + sSize + 36);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';

    // Inset Recessed High-Render Dual-Tone Braille-ASCII Woodblock Plate
    const pX = hingeW + 66;
    const pY = 374;
    const pW = w - hingeW - 134;
    const pH = 824;

    // Hand-Torn Deckle Washi Woodblock Print (organic torn mulberry paper fibers — blends natively into cover!)
    ctx.save();
    ctx.shadowColor = 'rgba(10, 6, 3, 0.36)';
    ctx.shadowBlur = 18;
    ctx.shadowOffsetY = 7;
    traceHandTornDecklePath(ctx, pX, pY, pW, pH, 5.2, 43);
    const pg = ctx.createRadialGradient(pX + pW / 2, pY + pH / 2, pW * 0.1, pX + pW / 2, pY + pH / 2, pW * 0.68);
    pg.addColorStop(0, '#f3ead6');
    pg.addColorStop(0.75, '#e8dbc0');
    pg.addColorStop(1, '#dac8a4');
    ctx.fillStyle = pg;
    ctx.fill();
    ctx.restore();

    // Subtle soft torn paper fiber fringe along deckle perimeter
    ctx.save();
    traceHandTornDecklePath(ctx, pX, pY, pW, pH, 5.2, 43);
    ctx.strokeStyle = 'rgba(246, 238, 220, 0.55)';
    ctx.lineWidth = 2.6;
    ctx.stroke();
    ctx.clip();

    // Subtle aged mulberry paper fibers across the print
    ctx.strokeStyle = 'rgba(126, 98, 66, 0.08)';
    ctx.lineWidth = 1.2;
    for (let fy = pY; fy < pY + pH; fy += 7) {
      ctx.beginPath();
      ctx.moveTo(pX, fy);
      ctx.lineTo(pX + pW, fy);
      ctx.stroke();
    }

    // Ultra-High-Render Dual-Tone Braille-ASCII Woodblock Engraving soaked straight into the torn Washi!
    if (sceneImg) {
      drawUltraHiResCoverAscii(ctx, sceneImg, pX + 26, pY + 26, pW - 52, pH - 96, '#231a14', '#a83326');
    } else {
      drawBrailleStampOnCtx(ctx, stamp, pX + 34, pY + 38, pW - 68, pH - 118, '#231a14', '#a83326');
    }

    // Whisper-soft hand-brushed caption directly in the lower margin (ZERO sticker box!)
    const capText = `${sceneMeta.kanji} · ${sceneMeta.name}`;
    ctx.font = '400 24px "Yuji Syuku", Georgia, serif';
    ctx.fillStyle = 'rgba(58, 42, 28, 0.84)';
    ctx.textAlign = 'right';
    ctx.fillText(capText, pX + pW - 26, pY + pH - 26);
    ctx.textAlign = 'left';
    ctx.restore();

    // Quiet prompt below plate
    ctx.fillStyle = fabric.lightCover ? 'rgba(38, 26, 16, 0.68)' : 'rgba(238, 226, 202, 0.72)';
    ctx.font = '400 22px "Kaisei Tokumin", Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('Click book or brass clasp to open', hingeW + (w - hingeW) / 2, h - 56);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createTurningPageTexture(snap: PageTurnSnapshot | null): THREE.CanvasTexture {
  const w = 768;
  const h = 1024;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (ctx) {
    const paper = snap?.paperHex ?? '#f1e8d6';
    const ink = snap?.inkHex ?? '#211913';
    const red = snap?.vermilionHex ?? '#a63326';

    const g = ctx.createLinearGradient(0, 0, w, 0);
    g.addColorStop(0, '#dfd1b6');
    g.addColorStop(0.14, paper);
    g.addColorStop(0.92, paper);
    g.addColorStop(1, '#e5d8be');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    // Soft ink rules
    ctx.strokeStyle = 'rgba(66, 50, 34, 0.14)';
    ctx.lineWidth = 1.5;
    for (let y = 140; y < h - 80; y += 44) {
      ctx.beginPath();
      ctx.moveTo(56, y);
      ctx.lineTo(w - 56, y);
      ctx.stroke();
    }

    // Subtle Kyokaku border
    ctx.strokeStyle = 'rgba(42, 30, 20, 0.36)';
    ctx.lineWidth = 2;
    ctx.strokeRect(36, 36, w - 72, h - 72);

    if (snap) {
      ctx.fillStyle = red;
      ctx.font = '600 22px monospace';
      ctx.fillText(snap.date || 'SUTRA FOLIO', 62, 86);

      ctx.fillStyle = ink;
      ctx.font = '400 40px "Yuji Syuku", Georgia, serif';
      ctx.fillText((snap.title || 'Untitled Leaf').slice(0, 26), 62, 168);

      ctx.font = '400 24px "Kaisei Tokumin", Georgia, serif';
      const words = (snap.excerpt || snap.truthExcerpt || '').split(/\s+/);
      let line = '';
      let ly = 248;
      for (const word of words) {
        const test = line ? `${line} ${word}` : word;
        if (ctx.measureText(test).width > w - 130) {
          ctx.fillText(line, 62, ly);
          line = word;
          ly += 44;
          if (ly > h - 120) break;
        } else {
          line = test;
        }
      }
      if (line && ly <= h - 120) ctx.fillText(line, 62, ly);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Builds a handcrafted antique Edo cloth cover board with soft beveled edges,
 * slight organic paperboard bow, and a hand-pressed hinge crease near the spine (never CAD-sharp!).
 */
function createHandmadeBoardGeometry(bw: number, bh: number, thick: number): THREE.BoxGeometry {
  const geo = new THREE.BoxGeometry(bw, bh, thick, 20, 26, 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i); // -bw/2 .. +bw/2
    const y = pos.getY(i); // -bh/2 .. +bh/2
    let z = pos.getZ(i);
    const nx = x / (bw / 2); // -1 .. +1
    const ny = y / (bh / 2); // -1 .. +1

    // Soften outer edges & corners organically so board looks cloth-wrapped, not sharp metal
    const edgeDist = Math.max(Math.abs(nx), Math.abs(ny));
    if (edgeDist > 0.88) {
      const bevel = Math.min(1, (edgeDist - 0.88) / 0.12);
      z *= 1 - bevel * 0.24;
    }

    // Subtle hand-pressed vertical hinge groove near the left spine seam
    const u = (nx + 1) * 0.5;
    const groove = Math.exp(-Math.pow((u - 0.095) / 0.018, 2)) * 0.018;
    // Whisper-gentle antique board warp & organic unevenness
    const warp =
      Math.sin(nx * 2.1 + ny * 1.4) * 0.012 +
      Math.cos(ny * 4.2) * 0.006 * Math.abs(nx);

    pos.setZ(i, z - groove + warp);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a hand-deckled, gently arched & subtly cockled open-book page mesh (NEVER smooth CG geometry!).
 * Left page arches from x = -pageW .. 0; Right page arches from x = 0 .. +pageW.
 */
function createArchedPageGeometry(side: 'left' | 'right', pageW: number, pageH: number): THREE.PlaneGeometry {
  const segX = 32;
  const segY = 20;
  const geo = new THREE.PlaneGeometry(pageW, pageH, segX, segY);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const localX = pos.getX(i);
    const localY = pos.getY(i);
    const u = Math.max(0, Math.min(1, (localX + pageW / 2) / pageW)); // 0 .. 1 clamped against -0 float
    const v = Math.max(0, Math.min(1, (localY + pageH / 2) / pageH)); // 0 .. 1
    const distFromGutter = Math.max(0, Math.min(1, side === 'left' ? 1 - u : u)); // 0 at gutter, 1 at outer edge

    // Smooth open-book arch + gentle handmade paper cockling waves!
    const archZ = Math.sin(Math.pow(distFromGutter, 0.72) * Math.PI) * 0.23 + distFromGutter * 0.04;
    const cockle =
      (Math.sin(u * 11.0 + v * 7.5) * 0.012 + Math.cos(u * 6.5 - v * 13.0) * 0.009) *
      Math.sin(distFromGutter * Math.PI);

    // Organic hand-deckled outer paper edge wobble (subtle irregular tear contour!)
    let nextX = localX;
    let nextY = localY;
    if (distFromGutter > 0.96) {
      const deckleX = (Math.sin(v * 37.0 + (side === 'left' ? 1.3 : 4.1)) * 0.018 + Math.cos(v * 73.0) * 0.01);
      nextX += side === 'left' ? -Math.abs(deckleX) : Math.abs(deckleX);
    }
    if (v < 0.03 || v > 0.97) {
      const deckleY = Math.sin(u * 31.0 + v * 19.0) * 0.014;
      nextY += v > 0.5 ? deckleY : -deckleY;
    }

    pos.setXYZ(i, nextX, nextY, archZ + cockle);
  }
  geo.computeVertexNormals();
  return geo;
}

interface ShelfBookEntry {
  bookId: string;
  group: THREE.Group;
  baseX: number;
  baseZ: number;
  baseRotY: number;
  currentPull: number;
  targetPull: number;
  hitMesh: THREE.Mesh;
}

export class Sutra3DEngine {
  private canvas: HTMLCanvasElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private callbacks: Sutra3DCallbacks;

  private texLoader = new THREE.TextureLoader();
  private washiAlbedo: THREE.Texture;
  private washiBump: THREE.Texture;
  private clothBump: THREE.Texture;
  private leatherSpineTex: THREE.Texture;
  private cedarShelfTex: THREE.Texture;
  private clothCache = new Map<string, HTMLImageElement>();
  private sceneImgCache = new Map<string, HTMLImageElement>();

  // Scene Roots
  private haloMesh: THREE.Mesh;
  private shelfGroup = new THREE.Group();
  private activeBookRoot = new THREE.Group();
  private coverPivot = new THREE.Group();
  private closedBlockGroup = new THREE.Group();
  private openBookGroup = new THREE.Group();
  private turningLeafMesh: THREE.Mesh;
  private turningLeafGeo: THREE.PlaneGeometry;
  private turningLeafMat: THREE.MeshStandardMaterial;

  // Dynamic Meshes & Materials
  private frontCoverMat: THREE.MeshStandardMaterial;
  private backCoverMat: THREE.MeshStandardMaterial;
  private leftPageMat: THREE.MeshStandardMaterial;
  private rightPageMat: THREE.MeshStandardMaterial;
  private pageStackMat: THREE.MeshStandardMaterial;
  private claspGroup = new THREE.Group();
  private ribbonMesh: THREE.Mesh;

  // Shelf state
  private shelfEntries: ShelfBookEntry[] = [];
  private newSlotHitMesh: THREE.Mesh | null = null;
  private hoveredShelfId: string | null = null;
  private pullingBookId: string | null = null;
  private pullProgress = 0;

  // Animation state
  private mode: StageMode = 'closed';
  private coverOpenAngle = 0; // 0 = closed, 1 = fully unfolded open
  private modeAnimStart = 0;
  private modeAnimDuration = 820;
  private modeAnimFrom = 0;
  private modeAnimTo = 0;

  // Page flip state
  private flipDirection: 'next' | 'prev' | null = null;
  private flipProgress = 0;
  private flipTarget = 0;
  private flipAnimating = false;
  private flipStart = 0;
  private flipDuration = 540;
  private flipFrom = 0;
  private flipHalfwayFired = false;

  // Camera smooth targets
  private camPosTarget = new THREE.Vector3(0, -0.35, 9.4);
  private camLookTarget = new THREE.Vector3(0, 0, 0);
  private camCurrentLook = new THREE.Vector3(0, 0, 0);

  // Parallax & raycaster
  private pointerNdc = new THREE.Vector2(0, 0);
  private raycaster = new THREE.Raycaster();
  private resizeObs: ResizeObserver | null = null;
  private rafId = 0;
  private disposed = false;
  private lastProjected = '';

  // Active book metadata
  private currentBook: Book | null = null;
  private currentEntryCount = 2;
  private currentSceneKind: SumiSceneKind = 'temple_lantern';

  // Dimensions (world units)
  private readonly pageW = 3.25;
  private readonly pageH = 4.35;

  constructor(canvas: HTMLCanvasElement, callbacks: Sutra3DCallbacks) {
    this.canvas = canvas;
    this.callbacks = callbacks;

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      alpha: true,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(34, 16 / 10, 0.1, 60);
    this.camera.position.set(0, -0.35, 9.4);

    // Load soft PBR textures
    this.washiAlbedo = this.loadTex('/assets/materials/soft_washi_albedo.jpg', true);
    this.washiBump = this.loadTex('/assets/materials/soft_washi_bump.jpg', false);
    this.clothBump = this.loadTex('/assets/materials/cloth_weave_bump.jpg', false);
    this.leatherSpineTex = this.loadTex('/assets/materials/soft_leather_spine.jpg', true);
    this.cedarShelfTex = this.loadTex('/assets/materials/warm_cedar_shelf.jpg', true);

    // Warm tactile studio lighting (soft grazing light reveals cloth weave & paper arch!)
    const hemi = new THREE.HemisphereLight('#fff7e8', '#7d6854', 1.15);
    this.scene.add(hemi);

    const keyLight = new THREE.DirectionalLight('#fff2da', 1.55);
    keyLight.position.set(4.5, 6.5, 8.5);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.radius = 4;
    this.scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight('#d7e2ec', 0.52);
    rimLight.position.set(-6.0, 2.5, 5.0);
    this.scene.add(rimLight);

    const warmUnder = new THREE.PointLight('#f3cfa0', 0.45, 16);
    warmUnder.position.set(0, -3.5, 4.5);
    this.scene.add(warmUnder);

    // Pure Option A Floating Contact Shadow (tight, natural shadow directly under the floating book — NO giant backdrop disc!)
    const haloGeo = new THREE.PlaneGeometry(5.8, 6.0);
    const haloMat = new THREE.MeshBasicMaterial({
      map: createRadialShadowHaloTexture(),
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    });
    this.haloMesh = new THREE.Mesh(haloGeo, haloMat);
    this.haloMesh.position.set(0.08, -0.22, -0.78);
    this.scene.add(this.haloMesh);

    // High-relief antique handmade Edo cloth & mulberry paper materials (ZERO CG plastic sheen!)
    this.frontCoverMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      bumpMap: this.clothBump,
      bumpScale: 0.056,
      roughness: 0.96,
      metalness: 0.0,
    });
    this.backCoverMat = new THREE.MeshStandardMaterial({
      color: '#273a48',
      bumpMap: this.clothBump,
      bumpScale: 0.056,
      roughness: 0.96,
      metalness: 0.0,
    });
    this.leftPageMat = new THREE.MeshStandardMaterial({
      map: this.washiAlbedo,
      bumpMap: this.washiBump,
      bumpScale: 0.032,
      color: '#f5edd9',
      roughness: 0.96,
      metalness: 0.0,
    });
    this.rightPageMat = new THREE.MeshStandardMaterial({
      map: this.washiAlbedo,
      bumpMap: this.washiBump,
      bumpScale: 0.032,
      color: '#f5edd9',
      roughness: 0.96,
      metalness: 0.0,
    });
    this.pageStackMat = new THREE.MeshStandardMaterial({
      map: createPageEdgeTexture('#e4d8c0'),
      roughness: 0.92,
      metalness: 0.0,
    });

    // Build active 3D book + turning leaf + shelf root
    this.ribbonMesh = this.buildRibbonMesh();
    const { mesh, geo, mat } = this.buildTurningLeaf();
    this.turningLeafMesh = mesh;
    this.turningLeafGeo = geo;
    this.turningLeafMat = mat;

    this.buildActiveBookRig();
    this.scene.add(this.activeBookRoot);
    this.scene.add(this.shelfGroup);
    this.shelfGroup.visible = false;

    this.preloadClothImages();
    this.setupResize();
    this.bindPointerEvents();
    this.tick();
  }

  private loadTex(url: string, srgb: boolean): THREE.Texture {
    const tex = this.texLoader.load(url);
    if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  }

  private preloadClothImages() {
    for (const fabric of Object.values(COVER_FABRICS)) {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        this.clothCache.set(fabric.textureUrl, img);
        if (this.currentBook && COVER_FABRICS[this.currentBook.cover_fabric].textureUrl === fabric.textureUrl) {
          this.refreshCoverTexture();
        }
      };
      img.src = fabric.textureUrl;
    }
    for (const sc of Object.values(SCENE_CATALOG)) {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        this.sceneImgCache.set(sc.plateUrl, img);
        if (this.currentBook && SCENE_CATALOG[this.currentSceneKind].plateUrl === sc.plateUrl) {
          this.refreshCoverTexture();
        }
      };
      img.src = sc.plateUrl;
    }
  }

  private buildRibbonMesh(): THREE.Mesh {
    const geo = new THREE.PlaneGeometry(0.18, 0.72, 2, 6);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      const t = (0.36 - y) / 0.72;
      pos.setZ(i, Math.sin(t * Math.PI) * 0.06);
    }
    geo.computeVertexNormals();
    const mat = new THREE.MeshStandardMaterial({
      color: '#9c2d22',
      roughness: 0.72,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(0, this.pageH / 2 + 0.14, 0.12);
    return mesh;
  }

  private buildTurningLeaf() {
    const geo = new THREE.PlaneGeometry(this.pageW, this.pageH, 32, 16);
    const mat = new THREE.MeshStandardMaterial({
      map: createTurningPageTexture(null),
      bumpMap: this.washiBump,
      bumpScale: 0.012,
      roughness: 0.9,
      metalness: 0.0,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.visible = false;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return { mesh, geo, mat };
  }

  private buildActiveBookRig() {
    const bw = this.pageW + 0.2;
    const bh = this.pageH + 0.24;
    const boardThick = 0.08;
    const blockThick = 0.42;

    const leatherMat = new THREE.MeshStandardMaterial({
      map: this.leatherSpineTex,
      bumpMap: this.clothBump,
      bumpScale: 0.042,
      roughness: 0.86,
      metalness: 0.02,
    });

    const brassMat = new THREE.MeshStandardMaterial({
      color: '#917444',
      bumpMap: this.washiBump,
      bumpScale: 0.018,
      roughness: 0.56,
      metalness: 0.54,
    });

    const hempCordMat = new THREE.MeshStandardMaterial({
      color: '#dfd3b5',
      roughness: 0.94,
      metalness: 0.0,
    });

    const boneMat = new THREE.MeshStandardMaterial({
      color: '#f1e7d2',
      roughness: 0.55,
      metalness: 0.05,
    });

    // --- CLOSED / HINGED 3D BOOK STRUCTURE ---
    // Rounded Leather Spine wrapping seamlessly from back cover (-Z) around left spine (-X) to front cover (+Z)!
    const spineRad = (blockThick + boardThick * 2) / 2;
    const spineGeo = new THREE.CylinderGeometry(
      spineRad,
      spineRad,
      bh,
      24,
      1,
      false,
      Math.PI,
      Math.PI,
    );
    const spineMesh = new THREE.Mesh(spineGeo, leatherMat);
    spineMesh.position.set(0.02, 0, -blockThick / 2);
    spineMesh.castShadow = true;
    this.closedBlockGroup.add(spineMesh);

    // 4 subtle flush raised traveler's binding ribs hugging the exact rounded leather spine!
    for (const ry of [-1.52, -0.52, 0.52, 1.52]) {
      const ribGeo = new THREE.CylinderGeometry(
        spineRad + 0.018,
        spineRad + 0.018,
        0.075,
        24,
        1,
        false,
        Math.PI,
        Math.PI,
      );
      const rib = new THREE.Mesh(ribGeo, leatherMat);
      rib.position.set(0.02, ry, -blockThick / 2);
      this.closedBlockGroup.add(rib);
    }

    // Back board (handcrafted organically warped cloth board)
    const backBoardGeo = createHandmadeBoardGeometry(bw, bh, boardThick);
    const backBoard = new THREE.Mesh(backBoardGeo, this.backCoverMat);
    backBoard.position.set(bw / 2, 0, -blockThick - boardThick / 2);
    backBoard.castShadow = true;
    backBoard.receiveShadow = true;
    this.closedBlockGroup.add(backBoard);

    // Layered 3D Cream Paper Block (visible on top, right, and bottom!)
    const blockGeo = new THREE.BoxGeometry(this.pageW, this.pageH, blockThick);
    const blockMats = [
      this.pageStackMat, // +x fore-edge
      this.pageStackMat,
      this.pageStackMat, // +y top
      this.pageStackMat, // -y bottom
      this.rightPageMat, // +z top page surface (revealed as front cover opens!)
      this.pageStackMat,
    ];
    const pageBlock = new THREE.Mesh(blockGeo, blockMats);
    pageBlock.position.set(this.pageW / 2 + 0.05, 0, -blockThick / 2);
    pageBlock.receiveShadow = true;
    this.closedBlockGroup.add(pageBlock);

    // Front Cover Pivot Group (hinges smoothly around x = 0 from 0° -> -176°!)
    this.coverPivot.position.set(0, 0, 0.02);
    const frontBoardGeo = createHandmadeBoardGeometry(bw, bh, boardThick);
    const frontMats = [
      this.backCoverMat,
      leatherMat,
      this.backCoverMat,
      this.backCoverMat,
      this.frontCoverMat, // +z outer decorated cover!
      this.leftPageMat,   // -z inner endpaper!
    ];
    const frontBoard = new THREE.Mesh(frontBoardGeo, frontMats);
    frontBoard.position.set(bw / 2, 0, boardThick / 2);
    frontBoard.castShadow = true;
    frontBoard.receiveShadow = true;
    this.coverPivot.add(frontBoard);

    // Real 3D Hand-Stitched Yotsume-toji Hemp Binding Ties & Punched Eyelets along the spine hinge!
    const eyeletMat = new THREE.MeshStandardMaterial({ color: '#1b120c', roughness: 0.95 });
    for (const sy of [-1.52, -0.52, 0.52, 1.52]) {
      const stitchTie = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.34, 8), hempCordMat);
      stitchTie.rotation.z = Math.PI / 2;
      stitchTie.position.set(0.15, sy, boardThick + 0.012);
      this.coverPivot.add(stitchTie);

      const eyelet = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.018, 12), eyeletMat);
      eyelet.rotation.x = Math.PI / 2;
      eyelet.position.set(0.32, sy, boardThick + 0.008);
      this.coverPivot.add(eyelet);
    }
    const vertThread = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, bh - 0.36, 8), hempCordMat);
    vertThread.position.set(0.32, 0, boardThick + 0.014);
    this.coverPivot.add(vertThread);

    // Subtle brushed antique brass corner tips on outer cover corners (restrained B touch!)
    for (const cy of [bh / 2 - 0.14, -bh / 2 + 0.14]) {
      const tipGeo = new THREE.BoxGeometry(0.28, 0.28, boardThick + 0.02);
      const tip = new THREE.Mesh(tipGeo, brassMat);
      tip.position.set(bw - 0.14, cy, boardThick / 2);
      this.coverPivot.add(tip);
    }

    // 3D Carved Bone & Brass Kohaze Toggle Clasp + Crimson Cord on fore-edge
    this.claspGroup.position.set(bw + 0.02, 0, boardThick / 2);
    const cordMesh = new THREE.Mesh(
      new THREE.TorusGeometry(0.14, 0.022, 8, 16, Math.PI * 1.4),
      new THREE.MeshStandardMaterial({ color: '#9c2d22', roughness: 0.75 }),
    );
    cordMesh.rotation.z = -Math.PI * 0.7;
    cordMesh.position.set(-0.08, 0, 0.03);
    this.claspGroup.add(cordMesh);

    const togglePin = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.36, 6, 12), boneMat);
    togglePin.position.set(0.05, 0, 0.05);
    this.claspGroup.add(togglePin);

    const brassBand = new THREE.Mesh(new THREE.CylinderGeometry(0.064, 0.064, 0.09, 12), brassMat);
    brassBand.position.set(0.05, 0, 0.05);
    this.claspGroup.add(brassBand);

    this.coverPivot.add(this.claspGroup);
    this.closedBlockGroup.add(this.coverPivot);
    this.activeBookRoot.add(this.closedBlockGroup);

    // --- OPEN 3D ARCHED SPREAD STRUCTURE ---
    // Full double-wide cloth + leather cover board beneath the open arched pages
    const fullBoardW = this.pageW * 2 + 0.44;
    const openBoard = new THREE.Mesh(new THREE.BoxGeometry(fullBoardW, bh, boardThick), this.backCoverMat);
    openBoard.position.set(0, 0, -0.28);
    openBoard.castShadow = true;
    openBoard.receiveShadow = true;
    this.openBookGroup.add(openBoard);

    // Subtle brass corner protectors peeking from all 4 outer corners of open book
    for (const sx of [-1, 1]) {
      for (const sy of [-1, 1]) {
        const corner = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.28, boardThick + 0.02), brassMat);
        corner.position.set(sx * (fullBoardW / 2 - 0.14), sy * (bh / 2 - 0.14), -0.28);
        this.openBookGroup.add(corner);
      }
    }

    // Left & Right thick layered page stacks underneath the arched top leaves
    const stackH = 0.22;
    const leftStack = new THREE.Mesh(
      new THREE.BoxGeometry(this.pageW, this.pageH, stackH),
      this.pageStackMat,
    );
    leftStack.position.set(-this.pageW / 2 - 0.02, 0, -0.13);
    leftStack.castShadow = true;
    leftStack.receiveShadow = true;
    this.openBookGroup.add(leftStack);

    const rightStack = new THREE.Mesh(
      new THREE.BoxGeometry(this.pageW, this.pageH, stackH),
      this.pageStackMat,
    );
    rightStack.position.set(this.pageW / 2 + 0.02, 0, -0.13);
    rightStack.castShadow = true;
    rightStack.receiveShadow = true;
    this.openBookGroup.add(rightStack);

    // Stepped ragged outer deckle sheets peeking beneath the arched top leaves (shared material for 60fps!)
    const deckleStepMat = new THREE.MeshStandardMaterial({
      map: this.washiAlbedo,
      color: '#e5d8bc',
      roughness: 0.96,
    });
    for (let layer = 1; layer <= 2; layer++) {
      const zOff = -0.05 * layer;
      const xShift = 0.032 * layer;
      const leftStep = new THREE.Mesh(
        createArchedPageGeometry('left', this.pageW + xShift, this.pageH + 0.018 * layer),
        deckleStepMat,
      );
      leftStep.position.set(-this.pageW / 2 - 0.01 - xShift * 0.45, 0, zOff);
      this.openBookGroup.add(leftStep);

      const rightStep = new THREE.Mesh(
        createArchedPageGeometry('right', this.pageW + xShift, this.pageH + 0.018 * layer),
        deckleStepMat,
      );
      rightStep.position.set(this.pageW / 2 + 0.01 + xShift * 0.45, 0, zOff);
      this.openBookGroup.add(rightStep);
    }

    // Gently Arched & Hand-Deckled 3D Left & Right Open Pages (NEVER smooth CG geometry!)
    const leftArchGeo = createArchedPageGeometry('left', this.pageW, this.pageH);
    const leftPageMesh = new THREE.Mesh(leftArchGeo, this.leftPageMat);
    leftPageMesh.position.set(-this.pageW / 2 - 0.01, 0, -0.01);
    leftPageMesh.receiveShadow = true;
    this.openBookGroup.add(leftPageMesh);

    const rightArchGeo = createArchedPageGeometry('right', this.pageW, this.pageH);
    const rightPageMesh = new THREE.Mesh(rightArchGeo, this.rightPageMat);
    rightPageMesh.position.set(this.pageW / 2 + 0.01, 0, -0.01);
    rightPageMesh.receiveShadow = true;
    this.openBookGroup.add(rightPageMesh);

    // Soft recessed spine crease shadow rod in the gutter
    const gutterRod = new THREE.Mesh(
      new THREE.CylinderGeometry(0.055, 0.055, this.pageH, 12),
      new THREE.MeshStandardMaterial({ color: '#3b2b1d', roughness: 0.96 }),
    );
    gutterRod.position.set(0, 0, -0.04);
    this.openBookGroup.add(gutterRod);

    // Hanging Crimson Silk Bookmark Ribbon + Turning 3D Page Mesh
    this.openBookGroup.add(this.ribbonMesh);
    this.openBookGroup.add(this.turningLeafMesh);

    this.openBookGroup.visible = false;
    this.activeBookRoot.add(this.openBookGroup);
  }

  public setShelfBooks(books: Book[], activeBookId: string | null) {
    // Clear previous shelf children safely
    while (this.shelfGroup.children.length > 0) {
      this.shelfGroup.remove(this.shelfGroup.children[0]);
    }
    this.shelfEntries = [];
    this.newSlotHitMesh = null;

    const shelfMat = new THREE.MeshStandardMaterial({
      map: this.cedarShelfTex,
      roughness: 0.68,
      metalness: 0.05,
    });
    const brassMat = new THREE.MeshStandardMaterial({
      color: '#c4a05c',
      roughness: 0.34,
      metalness: 0.72,
    });

    const totalSlots = books.length + 1; // +1 for the subtle brass "+" bind slot
    const spacing = 0.84;
    const shelfWidth = Math.max(6.2, totalSlots * spacing + 2.4);

    // Satin dark cedar wooden library shelf plank + soft back rail
    const plank = new THREE.Mesh(new THREE.BoxGeometry(shelfWidth, 0.24, 3.1), shelfMat);
    plank.position.set(0, -1.96, 0);
    plank.receiveShadow = true;
    plank.castShadow = true;
    this.shelfGroup.add(plank);

    const backPanel = new THREE.Mesh(new THREE.BoxGeometry(shelfWidth - 0.1, 4.4, 0.16), shelfMat);
    backPanel.position.set(0, 0.18, -1.52);
    backPanel.receiveShadow = true;
    this.shelfGroup.add(backPanel);

    // Subtle top shelf cornice lip
    const topLip = new THREE.Mesh(new THREE.BoxGeometry(shelfWidth, 0.18, 2.7), shelfMat);
    topLip.position.set(0, 2.38, -0.2);
    topLip.castShadow = true;
    this.shelfGroup.add(topLip);

    // Left & Right antique brass bookends
    const startX = -((totalSlots - 1) * spacing) / 2;
    for (const bx of [startX - 0.68, startX + (totalSlots - 1) * spacing + 0.68]) {
      const endStand = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.2, 1.8), brassMat);
      endStand.position.set(bx, -0.74, 0);
      endStand.castShadow = true;
      this.shelfGroup.add(endStand);
    }

    // Stand every journal upright SPINE-OUT ("grab from the middle"!)
    books.forEach((book, idx) => {
      const fabric = COVER_FABRICS[book.cover_fabric];
      const bookH = 3.55 + ((idx * 17) % 5) * 0.07; // organic varied antique heights!
      const spineW = 0.62;
      const depth = 2.55;

      const group = new THREE.Group();
      const x = startX + idx * spacing;
      const y = -1.84 + bookH / 2;
      group.position.set(x, y, 0.05);

      const spineTex = createSpineLabelTexture(book, idx);
      const spineMat = new THREE.MeshStandardMaterial({
        map: spineTex,
        bumpMap: this.clothBump,
        bumpScale: 0.018,
        roughness: 0.78,
        metalness: 0.04,
      });
      const sideMat = new THREE.MeshStandardMaterial({
        color: fabric.base,
        bumpMap: this.clothBump,
        bumpScale: 0.024,
        roughness: 0.9,
      });
      const topPagesMat = new THREE.MeshStandardMaterial({
        map: createPageEdgeTexture(BOOK_THEMES[book.theme].pageStack),
        roughness: 0.92,
      });

      const body = new THREE.Mesh(new THREE.BoxGeometry(spineW, bookH, depth), [
        sideMat, // +x right cover
        sideMat, // -x left cover
        topPagesMat, // +y top page edges
        topPagesMat,
        spineMat, // +z SPINE FACING USER!
        topPagesMat,
      ]);
      body.castShadow = true;
      body.receiveShadow = true;
      body.userData = { shelfBookId: book.id };
      group.add(body);

      // 4 subtle raised binding ribs cleanly framing the title slip & crimson Hanko (never crossing text!)
      const ribMat = new THREE.MeshStandardMaterial({
        color: fabric.spineTint,
        roughness: 0.72,
      });
      for (const ry of [bookH * 0.36, bookH * 0.31, -bookH * 0.21, -bookH * 0.4]) {
        const rib = new THREE.Mesh(new THREE.BoxGeometry(spineW + 0.03, 0.052, 0.042), ribMat);
        rib.position.set(0, ry, depth / 2 + 0.012);
        group.add(rib);
      }

      // Highlight active book with a slight natural forward nudge (like it was recently read!)
      const isActive = book.id === activeBookId;
      const baseZ = isActive ? 0.24 : 0.05;
      const baseRotY = isActive ? 0.025 : ((idx % 3) - 1) * 0.012;
      group.position.z = baseZ;
      group.rotation.y = baseRotY;

      this.shelfGroup.add(group);
      this.shelfEntries.push({
        bookId: book.id,
        group,
        baseX: x,
        baseZ,
        baseRotY,
        currentPull: 0,
        targetPull: 0,
        hitMesh: body,
      });
    });

    // Subtle Brass & Paper "+ Bind New Volume" slot on right end of shelf
    const slotX = startX + books.length * spacing + 0.04;
    const slotGeo = new THREE.BoxGeometry(0.56, 3.25, 2.2);
    const slotMat = new THREE.MeshStandardMaterial({
      color: '#4e3b2b',
      roughness: 0.8,
      transparent: true,
      opacity: 0.55,
    });
    const slotMesh = new THREE.Mesh(slotGeo, slotMat);
    slotMesh.position.set(slotX, -1.84 + 3.25 / 2, -0.05);
    slotMesh.userData = { newSlot: true };
    this.shelfGroup.add(slotMesh);
    this.newSlotHitMesh = slotMesh;
  }

  public setActiveBook(book: Book, entryCount: number, sceneKind: SumiSceneKind) {
    this.currentBook = book;
    this.currentEntryCount = entryCount;
    this.currentSceneKind = sceneKind;

    const fabric = COVER_FABRICS[book.cover_fabric];
    const palette = BOOK_THEMES[book.theme];
    this.backCoverMat.color.set(fabric.base);
    this.leftPageMat.color.set(palette.paperBase);
    this.rightPageMat.color.set(palette.paperBase);
    this.pageStackMat.map?.dispose();
    this.pageStackMat.map = createPageEdgeTexture(palette.pageStack);
    this.pageStackMat.needsUpdate = true;

    this.refreshCoverTexture();
  }

  private refreshCoverTexture() {
    if (!this.currentBook) return;
    const fabric = COVER_FABRICS[this.currentBook.cover_fabric];
    const clothImg = this.clothCache.get(fabric.textureUrl) ?? null;
    const sceneImg = this.sceneImgCache.get(SCENE_CATALOG[this.currentSceneKind].plateUrl) ?? null;
    const nextTex = createFrontCoverOverlayTexture(
      this.currentBook,
      this.currentEntryCount,
      this.currentSceneKind,
      clothImg,
      sceneImg,
    );
    this.frontCoverMat.map?.dispose();
    this.frontCoverMat.map = nextTex;
    this.frontCoverMat.needsUpdate = true;
  }

  public setMode(next: StageMode, animate = true) {
    if (next === 'shelf') {
      this.mode = 'shelf';
      this.pullingBookId = null;
      this.pullProgress = 0;
      this.shelfGroup.visible = true;
      this.activeBookRoot.visible = false;
      this.haloMesh.scale.set(1.45, 0.9, 1);
      this.camPosTarget.set(0, 0.36, 10.35);
      this.camLookTarget.set(0, -0.05, 0);
      return;
    }

    this.shelfGroup.visible = false;
    this.activeBookRoot.visible = true;

    if (next === 'closed') {
      if (animate && (this.mode === 'open' || this.mode === 'opening')) {
        this.mode = 'closing';
        this.modeAnimStart = performance.now();
        this.modeAnimFrom = 1;
        this.modeAnimTo = 0;
        this.modeAnimDuration = 640;
        this.openBookGroup.visible = false;
        this.closedBlockGroup.visible = true;
      } else {
        this.mode = 'closed';
        this.coverOpenAngle = 0;
        this.openBookGroup.visible = false;
        this.closedBlockGroup.visible = true;
      }
      this.haloMesh.scale.set(0.95, 1.0, 1);
      this.camPosTarget.set(0, -0.1, 8.35);
      this.camLookTarget.set(0, -0.05, 0);
      return;
    }

    if (next === 'opening' || (next === 'open' && animate && this.mode === 'closed')) {
      this.mode = 'opening';
      this.modeAnimStart = performance.now();
      this.modeAnimFrom = 0;
      this.modeAnimTo = 1;
      this.modeAnimDuration = 780;
      this.openBookGroup.visible = false;
      this.closedBlockGroup.visible = true;
      this.haloMesh.scale.set(1.42, 0.96, 1);
      this.camPosTarget.set(0, -0.1, 8.2);
      this.camLookTarget.set(0, 0, 0);
      return;
    }

    if (next === 'open') {
      this.mode = 'open';
      this.coverOpenAngle = 1;
      this.closedBlockGroup.visible = false;
      this.openBookGroup.visible = true;
      this.haloMesh.scale.set(1.42, 0.96, 1);
      this.camPosTarget.set(0, -0.06, 8.05);
      this.camLookTarget.set(0, 0, 0);
    }
  }

  public startPageFlip(direction: 'next' | 'prev', snapshot: PageTurnSnapshot | null) {
    if (this.mode !== 'open') return;
    this.flipDirection = direction;
    this.flipAnimating = true;
    this.flipStart = performance.now();
    this.flipFrom = 0.02;
    this.flipTarget = 1;
    this.flipDuration = 540;
    this.flipProgress = 0.02;
    this.flipHalfwayFired = false;

    this.turningLeafMat.map?.dispose();
    this.turningLeafMat.map = createTurningPageTexture(snapshot);
    this.turningLeafMat.needsUpdate = true;
    this.turningLeafMesh.visible = true;
  }

  public setDragPageFlip(direction: 'next' | 'prev', progress: number, snapshot: PageTurnSnapshot | null) {
    if (this.mode !== 'open') return;
    if (!this.turningLeafMesh.visible) {
      this.turningLeafMat.map?.dispose();
      this.turningLeafMat.map = createTurningPageTexture(snapshot);
      this.turningLeafMat.needsUpdate = true;
      this.turningLeafMesh.visible = true;
    }
    this.flipDirection = direction;
    this.flipAnimating = false;
    this.flipProgress = Math.max(0.01, Math.min(0.98, progress));
  }

  public finishDragPageFlip(commit: boolean) {
    if (!this.flipDirection) return;
    this.flipAnimating = true;
    this.flipStart = performance.now();
    this.flipFrom = this.flipProgress;
    this.flipTarget = commit ? 1 : 0;
    this.flipDuration = Math.max(180, Math.abs(this.flipTarget - this.flipFrom) * 440);
    this.flipHalfwayFired = !commit;
  }

  private deformTurningLeaf(direction: 'next' | 'prev', p: number) {
    // True 3D cylindrical curl deformation!
    // p = 0..1:
    //   direction === 'next': lifts from right (+x) and arcs over to left (-x)
    //   direction === 'prev': lifts from left (-x) and arcs over to right (+x)
    const theta = direction === 'next' ? p * Math.PI : (1 - p) * Math.PI;
    const curlLift = Math.sin(p * Math.PI);
    const pos = this.turningLeafGeo.attributes.position;
    const origW = this.pageW;

    for (let i = 0; i < pos.count; i++) {
      const uvX = this.turningLeafGeo.attributes.uv.getX(i); // 0..1
      const uvY = this.turningLeafGeo.attributes.uv.getY(i); // 0..1
      // r = distance from center spine (0 at spine, origW at outer edge)
      const r = uvX * origW;
      const y = (uvY - 0.5) * this.pageH;

      // Progressive bend lag toward the outer edge creates supple curved paper motion!
      const localLag = curlLift * Math.pow(uvX, 1.55) * 0.42 * (direction === 'next' ? -1 : 1);
      const a = Math.max(0, Math.min(Math.PI, theta + localLag));

      // Gentle vertical corner droop while peeling
      const cornerCurl = curlLift * Math.pow(uvX, 2) * (0.5 - uvY) * 0.14;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r + 0.14 + Math.sin(uvX * Math.PI) * 0.14 * (1 - curlLift * 0.5);

      pos.setXYZ(i, x, y + cornerCurl, z);
    }
    pos.needsUpdate = true;
    this.turningLeafGeo.computeVertexNormals();
  }

  private projectOpenSpreadRect() {
    if (this.mode !== 'open' || !this.callbacks.onSpreadRectChange) return;
    const w = this.canvas.clientWidth;
    const h = this.canvas.clientHeight;
    if (w <= 0 || h <= 0) return;

    const padX = this.pageW - 0.08;
    const padY = this.pageH / 2 - 0.08;
    const tl = new THREE.Vector3(-padX, padY, 0.14).project(this.camera);
    const br = new THREE.Vector3(padX, -padY, 0.14).project(this.camera);

    const left = Math.round(((tl.x + 1) * 0.5) * w);
    const top = Math.round(((-tl.y + 1) * 0.5) * h);
    const right = Math.round(((br.x + 1) * 0.5) * w);
    const bottom = Math.round(((-br.y + 1) * 0.5) * h);

    const rect: ProjectedSpreadRect = {
      left,
      top,
      width: Math.max(320, right - left),
      height: Math.max(240, bottom - top),
    };
    const key = `${rect.left},${rect.top},${rect.width},${rect.height}`;
    if (key !== this.lastProjected) {
      this.lastProjected = key;
      this.callbacks.onSpreadRectChange(rect);
    }
  }

  private setupResize() {
    const updateSize = () => {
      const w = this.canvas.clientWidth || 1240;
      const h = this.canvas.clientHeight || 820;
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h, false);
      this.lastProjected = '';
    };
    updateSize();
    this.resizeObs = new ResizeObserver(updateSize);
    this.resizeObs.observe(this.canvas);
  }

  private onPointerMove = (e: PointerEvent) => {
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    this.pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

    if (this.mode === 'shelf' && !this.pullingBookId) {
      this.raycaster.setFromCamera(this.pointerNdc, this.camera);
      const targets = [
        ...this.shelfEntries.map((s) => s.hitMesh),
        ...(this.newSlotHitMesh ? [this.newSlotHitMesh] : []),
      ];
      const hits = this.raycaster.intersectObjects(targets, false);
      const first = hits[0]?.object;
      const hitBookId = (first?.userData?.shelfBookId as string | undefined) ?? null;
      const isNewSlot = Boolean(first?.userData?.newSlot);

      this.canvas.style.cursor = hitBookId || isNewSlot ? 'pointer' : 'default';

      for (const entry of this.shelfEntries) {
        entry.targetPull = entry.bookId === hitBookId ? 1 : 0;
      }

      if (hitBookId !== this.hoveredShelfId) {
        this.hoveredShelfId = hitBookId;
        this.callbacks.onHoverShelfBook?.(hitBookId, { x: e.clientX, y: e.clientY });
      }
    } else if (this.mode === 'closed') {
      this.canvas.style.cursor = 'pointer';
    } else {
      this.canvas.style.cursor = 'default';
    }
  };

  private onPointerClick = (e: MouseEvent) => {
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    this.pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

    if (this.mode === 'shelf' && !this.pullingBookId) {
      this.raycaster.setFromCamera(this.pointerNdc, this.camera);
      const targets = [
        ...this.shelfEntries.map((s) => s.hitMesh),
        ...(this.newSlotHitMesh ? [this.newSlotHitMesh] : []),
      ];
      const hits = this.raycaster.intersectObjects(targets, false);
      const first = hits[0]?.object;
      if (first?.userData?.newSlot) {
        this.callbacks.onClickNewSlot?.();
        return;
      }
      const bookId = first?.userData?.shelfBookId as string | undefined;
      if (bookId) {
        // Trigger smooth 3D "pull from middle of shelf" animation!
        this.pullingBookId = bookId;
        this.pullProgress = 0;
      }
    } else if (this.mode === 'closed') {
      this.raycaster.setFromCamera(this.pointerNdc, this.camera);
      const hits = this.raycaster.intersectObjects(this.closedBlockGroup.children, true);
      if (hits.length > 0) {
        this.callbacks.onClickClosedBook?.();
      }
    }
  };

  private bindPointerEvents() {
    this.canvas.addEventListener('pointermove', this.onPointerMove);
    this.canvas.addEventListener('click', this.onPointerClick);
  }

  private tick = () => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.tick);
    const now = performance.now();

    // Smooth camera interpolation
    this.camera.position.lerp(this.camPosTarget, 0.12);
    this.camCurrentLook.lerp(this.camLookTarget, 0.12);
    this.camera.lookAt(this.camCurrentLook);

    if (this.mode === 'shelf') {
      // Gentle tactile camera sway on the 3D spine-out library shelf
      this.shelfGroup.rotation.y = THREE.MathUtils.lerp(
        this.shelfGroup.rotation.y,
        this.pointerNdc.x * 0.08,
        0.06,
      );
      this.shelfGroup.rotation.x = THREE.MathUtils.lerp(
        this.shelfGroup.rotation.x,
        0.04 - this.pointerNdc.y * 0.03,
        0.06,
      );

      for (const entry of this.shelfEntries) {
        if (this.pullingBookId === entry.bookId) {
          this.pullProgress = Math.min(1, this.pullProgress + 0.045);
          const e = easeInOutCubic(this.pullProgress);
          entry.group.position.z = THREE.MathUtils.lerp(entry.baseZ + 0.9, 3.8, e);
          entry.group.position.x = THREE.MathUtils.lerp(entry.baseX, 0, e);
          entry.group.rotation.y = THREE.MathUtils.lerp(entry.baseRotY + 0.08, -Math.PI * 0.48, e);
          entry.group.rotation.x = THREE.MathUtils.lerp(-0.05, 0.02, e);
          if (this.pullProgress >= 1) {
            const picked = this.pullingBookId;
            this.pullingBookId = null;
            this.callbacks.onSelectShelfBook?.(picked);
          }
        } else {
          entry.currentPull = THREE.MathUtils.lerp(entry.currentPull, entry.targetPull, 0.14);
          entry.group.position.z = entry.baseZ + entry.currentPull * 0.92;
          entry.group.rotation.x = -entry.currentPull * 0.055;
          entry.group.rotation.y = entry.baseRotY + entry.currentPull * 0.085;
        }
      }
    } else if (this.mode === 'closed') {
      // Center the closed volume cleanly & give gentle tactile 3D mouse-tilt!
      this.closedBlockGroup.position.x = THREE.MathUtils.lerp(this.closedBlockGroup.position.x, -this.pageW / 2 - 0.1, 0.14);
      this.activeBookRoot.rotation.y = THREE.MathUtils.lerp(
        this.activeBookRoot.rotation.y,
        -0.16 + this.pointerNdc.x * 0.12,
        0.08,
      );
      this.activeBookRoot.rotation.x = THREE.MathUtils.lerp(
        this.activeBookRoot.rotation.x,
        0.06 - this.pointerNdc.y * 0.07,
        0.08,
      );
      this.coverPivot.rotation.y = 0;
      this.claspGroup.position.x = this.pageW + 0.22;
      this.claspGroup.visible = true;
    } else if (this.mode === 'opening' || this.mode === 'closing') {
      const t = Math.min(1, (now - this.modeAnimStart) / this.modeAnimDuration);
      const eased = easeInOutCubic(t);
      this.coverOpenAngle = THREE.MathUtils.lerp(this.modeAnimFrom, this.modeAnimTo, eased);

      // Slide book spine from left-offset (-pageW/2) into exact center (0) as front cover hinges open 0 -> -176°!
      this.closedBlockGroup.position.x = THREE.MathUtils.lerp(-this.pageW / 2 - 0.1, 0, this.coverOpenAngle);
      this.coverPivot.rotation.y = -this.coverOpenAngle * Math.PI * 0.98;
      this.claspGroup.visible = this.coverOpenAngle < 0.18;
      this.claspGroup.position.x = this.pageW + 0.22 + this.coverOpenAngle * 0.35;

      this.activeBookRoot.rotation.y = THREE.MathUtils.lerp(-0.16, 0, this.coverOpenAngle);
      this.activeBookRoot.rotation.x = THREE.MathUtils.lerp(0.06, -0.02, this.coverOpenAngle);

      if (t >= 1) {
        if (this.mode === 'opening') {
          this.mode = 'open';
          this.closedBlockGroup.visible = false;
          this.openBookGroup.visible = true;
          this.callbacks.onModeAnimationDone?.('open');
        } else {
          this.mode = 'closed';
          this.callbacks.onModeAnimationDone?.('closed');
        }
      }
    } else if (this.mode === 'open') {
      // Steady ergonomic reading angle (tiny 0.015 breath on idle)
      this.activeBookRoot.rotation.y = THREE.MathUtils.lerp(this.activeBookRoot.rotation.y, 0, 0.14);
      this.activeBookRoot.rotation.x = THREE.MathUtils.lerp(this.activeBookRoot.rotation.x, -0.02, 0.14);

      if (this.flipDirection) {
        if (this.flipAnimating) {
          const t = Math.min(1, (now - this.flipStart) / Math.max(1, this.flipDuration));
          const eased = easeOutCubic(t);
          this.flipProgress = this.flipFrom + (this.flipTarget - this.flipFrom) * eased;

          if (this.flipTarget >= 1 && !this.flipHalfwayFired && this.flipProgress >= 0.5) {
            this.flipHalfwayFired = true;
            this.callbacks.onPageFlipHalfway?.();
          }

          if (t >= 1) {
            this.flipAnimating = false;
            this.turningLeafMesh.visible = false;
            this.flipDirection = null;
            this.flipProgress = 0;
            this.callbacks.onPageFlipComplete?.();
          }
        }
        if (this.flipDirection && this.turningLeafMesh.visible) {
          this.deformTurningLeaf(this.flipDirection, this.flipProgress);
        }
      }

      this.projectOpenSpreadRect();
    }

    this.renderer.render(this.scene, this.camera);
  };

  public dispose() {
    this.disposed = true;
    if (this.rafId) cancelAnimationFrame(this.rafId);
    this.resizeObs?.disconnect();
    this.canvas.removeEventListener('pointermove', this.onPointerMove);
    this.canvas.removeEventListener('click', this.onPointerClick);
    this.renderer.dispose();
  }
}

export function getBookCoverCrest(index: number): DualToneAsciiStamp {
  return COVER_CRESTS[index % COVER_CRESTS.length];
}
