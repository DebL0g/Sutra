<script lang="ts">
  /**
   * Ultra-High-Render Dual-Tone 8-Dot Braille-ASCII Woodblock Stamp — NATIVE INK-ON-PAPER BLENDING.
   * ZERO sticker box, ZERO hard rectangle border when stamped on the page!
   * Renders 44×22 Braille cells (88×88 subpixel woodblock dots) with organic mulberry paper-tooth
   * ink absorption & hand-carved weathered red Hanko chop directly onto a transparent HiDPI canvas,
   * so the real 3D lit Washi page shows straight through between every stroke.
   */
  import type { DualToneAsciiStamp } from '../lib/edoAsciiStamps';

  interface Props {
    stamp: DualToneAsciiStamp;
    sealChar: string;
    inkColor?: string;
    accentColor?: string;
    size?: 'page' | 'workshop';
  }

  let {
    stamp,
    sealChar,
    inkColor = '#211913',
    accentColor = '#a63326',
    size = 'page',
  }: Props = $props();

  let canvasEl = $state<HTMLCanvasElement | null>(null);

  const dims = $derived(size === 'workshop' ? { w: 152, h: 112 } : { w: 122, h: 90 });

  function hash2(a: number, b: number): number {
    const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
    return x - Math.floor(x);
  }

  $effect(() => {
    const canvas = canvasEl;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    const w = dims.w;
    const h = dims.h;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    const inkRows = stamp.ink.split('\n');
    const accentRows = stamp.accent.split('\n');
    const numRows = inkRows.length;
    const numCols = inkRows[0]?.length ?? 44;

    const padX = 3;
    const padY = 3;
    const cellW = (w - padX * 2) / (numCols * 2);
    const cellH = (h - padY * 2) / (numRows * 4);
    const dotR = Math.max(0.56, Math.min(cellW, cellH) * 0.64);

    const dotOffsets: Array<[number, number, number]> = [
      [0, 0, 0x01],
      [0, 1, 0x02],
      [0, 2, 0x04],
      [1, 0, 0x08],
      [1, 1, 0x10],
      [1, 2, 0x20],
      [0, 3, 0x40],
      [1, 3, 0x80],
    ];

    // Subtle organic ink-bleed halo (makes sumi ink look absorbed into Washi fibers, not pasted!)
    ctx.globalAlpha = 0.22;
    ctx.fillStyle = inkColor;
    ctx.beginPath();
    for (let r = 0; r < numRows; r++) {
      const row = inkRows[r];
      for (let c = 0; c < row.length; c++) {
        const mask = row.charCodeAt(c) - 0x2800;
        if (mask <= 0) continue;
        const bx = padX + c * 2 * cellW;
        const by = padY + r * 4 * cellH;
        for (const [dx, dy, bit] of dotOffsets) {
          if (mask & bit) {
            ctx.rect(bx + dx * cellW - 0.35, by + dy * cellH - 0.35, dotR * 2.1, dotR * 2.1);
          }
        }
      }
    }
    ctx.fill();

    // Pass 1: Pine-Soot Sumi ink micro-dots with organic dry-press paper tooth absorption
    ctx.globalAlpha = 0.84;
    ctx.fillStyle = inkColor;
    ctx.beginPath();
    for (let r = 0; r < numRows; r++) {
      const row = inkRows[r];
      for (let c = 0; c < row.length; c++) {
        const mask = row.charCodeAt(c) - 0x2800;
        if (mask <= 0) continue;
        const bx = padX + c * 2 * cellW;
        const by = padY + r * 4 * cellH;
        for (const [dx, dy, bit] of dotOffsets) {
          if (mask & bit) {
            // Skip ~6% micro-dots to mimic genuine woodblock press over textured mulberry fibers
            if (hash2(c * 2 + dx, r * 4 + dy) < 0.06) continue;
            ctx.rect(bx + dx * cellW, by + dy * cellH, dotR * 1.46, dotR * 1.46);
          }
        }
      }
    }
    ctx.fill();

    // Pass 2: Cinnabar Vermilion woodblock accent dots (foxfire, plum petals, crane crown, lantern glow)
    ctx.globalAlpha = 0.88;
    ctx.fillStyle = accentColor;
    ctx.beginPath();
    for (let r = 0; r < accentRows.length; r++) {
      const row = accentRows[r];
      for (let c = 0; c < row.length; c++) {
        const mask = row.charCodeAt(c) - 0x2800;
        if (mask <= 0) continue;
        const bx = padX + c * 2 * cellW;
        const by = padY + r * 4 * cellH;
        for (const [dx, dy, bit] of dotOffsets) {
          if (mask & bit) {
            ctx.rect(bx + dx * cellW, by + dy * cellH, dotR * 1.64, dotR * 1.64);
          }
        }
      }
    }
    ctx.fill();

    // Pass 3: Softly weathered hand-carved red Hanko chop pressed directly into the corner (no plastic badge!)
    const chopS = size === 'workshop' ? 17 : 15;
    const chopX = w - chopS - 3;
    const chopY = h - chopS - 3;
    ctx.save();
    ctx.globalAlpha = 0.82;
    ctx.translate(chopX + chopS / 2, chopY + chopS / 2);
    ctx.rotate(-0.05);
    ctx.strokeStyle = accentColor;
    ctx.lineWidth = 1.4;
    ctx.strokeRect(-chopS / 2, -chopS / 2, chopS, chopS);
    ctx.fillStyle = accentColor;
    ctx.font = `400 ${size === 'workshop' ? 11 : 10}px "Yuji Syuku", Georgia, serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(sealChar, 0, 0.5);
    ctx.restore();
    ctx.globalAlpha = 1;
  });
</script>

<div class={['ascii-plate-wrap', size]} style="width: {dims.w}px; height: {dims.h}px;">
  <canvas bind:this={canvasEl} class="ascii-plate-canvas" aria-hidden="true"></canvas>
</div>

<style>
  /* On the live page: 100% transparent ink soaked directly into the 3D Washi — ZERO pasted-on box! */
  .ascii-plate-wrap {
    position: relative;
    background: transparent;
    border: none;
    overflow: hidden;
  }

  /* Inside the Workshop picker tray: subtle quiet ink frame only for tidy browsing */
  .ascii-plate-wrap.workshop {
    background: rgba(244, 236, 218, 0.34);
    border: 1px dashed rgba(56, 40, 26, 0.22);
    border-radius: 2px;
  }

  .ascii-plate-canvas {
    display: block;
    width: 100%;
    height: 100%;
  }
</style>
