<script lang="ts">
  /**
   * Ultra-High-Render Dual-Tone 8-Dot Braille-ASCII Woodblock Stamp Plate.
   * Renders 44×22 Braille cells (88×88 subpixel woodblock dots) directly onto a crisp 2× HiDPI canvas
   * with separate Pine-Soot Sumi & Cinnabar Vermilion ink layers so every detail reads like fine printmaking.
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

  const dims = $derived(size === 'workshop' ? { w: 152, h: 112 } : { w: 118, h: 86 });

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

    const padX = 4;
    const padY = 4;
    const cellW = (w - padX * 2) / (numCols * 2);
    const cellH = (h - padY * 2) / (numRows * 4);
    const dotR = Math.max(0.55, Math.min(cellW, cellH) * 0.62);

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

    // Pass 1: Pine-Soot Sumi ink micro-dots (renders true 8-dot Braille geometry crisply at any size!)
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
            ctx.rect(bx + dx * cellW, by + dy * cellH, dotR * 1.48, dotR * 1.48);
          }
        }
      }
    }
    ctx.fill();

    // Pass 2: Cinnabar Vermilion woodblock accent dots (plum petals, crane crest, embers!)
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
            ctx.rect(bx + dx * cellW, by + dy * cellH, dotR * 1.62, dotR * 1.62);
          }
        }
      }
    }
    ctx.fill();
  });
</script>

<div class={['ascii-plate-wrap', size]} style="width: {dims.w}px; height: {dims.h}px;">
  <canvas bind:this={canvasEl} class="ascii-plate-canvas" aria-hidden="true"></canvas>
  <span class="plate-chop">{sealChar}</span>
</div>

<style>
  .ascii-plate-wrap {
    position: relative;
    background: rgba(244, 236, 218, 0.44);
    border: 1px solid rgba(46, 33, 22, 0.34);
    outline: 1px solid rgba(46, 33, 22, 0.12);
    outline-offset: -3px;
    border-radius: 2px;
    overflow: hidden;
  }

  .ascii-plate-canvas {
    display: block;
    width: 100%;
    height: 100%;
  }

  .plate-chop {
    position: absolute;
    right: 4px;
    bottom: 4px;
    width: 16px;
    height: 16px;
    background: var(--vermilion, #a63326);
    color: #f8eedb;
    font-family: var(--font-brush);
    font-size: 0.64rem;
    display: grid;
    place-items: center;
    border-radius: 1.5px;
    box-shadow: 0 1px 2px rgba(20, 10, 6, 0.25);
  }
</style>
