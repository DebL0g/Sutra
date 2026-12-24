<script lang="ts">
  import { onDestroy, onMount } from 'svelte';
  import {
    renderSumiScene,
    type AsciiSceneFrame,
    type BookTheme,
    type SumiSceneKind,
  } from '../lib/bridge';
  import { BOOK_THEMES, resolveInkLayerColor } from '../lib/themes';

  interface Props {
    scene: SumiSceneKind;
    theme: BookTheme;
    cols?: number;
    rows?: number;
    intensity?: number;
    onDarkCover?: boolean;
    fps?: number;
    ariaLabel?: string;
  }

  let {
    scene,
    theme,
    cols = 46,
    rows = 11,
    intensity = 0.72,
    onDarkCover = false,
    fps = 10,
    ariaLabel = 'Living Sumi-e ASCII illustration',
  }: Props = $props();

  let canvasEl: HTMLCanvasElement | undefined = $state();
  let frameIndex = 0;
  let timerId: ReturnType<typeof setInterval> | null = null;
  let lastFrameText = $state('');
  let mounted = false;
  let rendering = false;

  function activePalette() {
    if (onDarkCover) {
      return BOOK_THEMES.midnight_obsidian;
    }
    return BOOK_THEMES[theme];
  }

  function paintFrame(frame: AsciiSceneFrame) {
    lastFrameText = frame.lines.join('\n');
    if (!canvasEl) return;

    let ctx: CanvasRenderingContext2D | null = null;
    try {
      ctx = canvasEl.getContext('2d');
    } catch {
      ctx = null;
    }
    if (!ctx) return;

    const palette = activePalette();
    const dpr = typeof window !== 'undefined' ? Math.min(window.devicePixelRatio || 1, 2) : 1;
    const rect = canvasEl.getBoundingClientRect();
    const cssWidth = rect.width > 10 ? rect.width : cols * 8.4;
    const cssHeight = rect.height > 10 ? rect.height : rows * 15;

    const pixelW = Math.max(1, Math.round(cssWidth * dpr));
    const pixelH = Math.max(1, Math.round(cssHeight * dpr));
    if (canvasEl.width !== pixelW || canvasEl.height !== pixelH) {
      canvasEl.width = pixelW;
      canvasEl.height = pixelH;
    }

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, cssWidth, cssHeight);

    const cellW = cssWidth / frame.width;
    const cellH = cssHeight / frame.height;
    const fontSize = Math.max(8, Math.min(cellH * 0.92, cellW * 1.65));

    ctx.font = `600 ${fontSize.toFixed(1)}px "Cascadia Mono", "JetBrains Mono", Consolas, monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    for (let y = 0; y < frame.height; y++) {
      const line = frame.lines[y];
      for (let x = 0; x < frame.width; x++) {
        const ch = line[x];
        if (!ch || ch === ' ') continue;
        const layer = frame.layers[y * frame.width + x];
        if (layer === 'paper') continue;

        const color = resolveInkLayerColor(layer, palette);
        ctx.fillStyle = color;

        if (layer === 'ember_gold' || layer === 'vermilion_accent') {
          ctx.shadowColor = color;
          ctx.shadowBlur = palette.isDark ? 9 : 4;
        } else {
          ctx.shadowBlur = 0;
        }

        ctx.fillText(ch, (x + 0.5) * cellW, (y + 0.52) * cellH);
      }
    }
    ctx.restore();
  }

  async function step() {
    if (!mounted || rendering) return;
    rendering = true;
    try {
      const data = await renderSumiScene(scene, cols, rows, frameIndex, intensity);
      if (mounted) {
        paintFrame(data);
        frameIndex += 1;
      }
    } finally {
      rendering = false;
    }
  }

  onMount(() => {
    mounted = true;
    void step();
    const intervalMs = Math.max(50, Math.round(1000 / Math.max(1, fps)));
    timerId = setInterval(() => {
      void step();
    }, intervalMs);
  });

  onDestroy(() => {
    mounted = false;
    if (timerId !== null) {
      clearInterval(timerId);
      timerId = null;
    }
  });

  $effect(() => {
    // Re-render immediately when scene or theme changes.
    void scene;
    void theme;
    void intensity;
    if (mounted) {
      void step();
    }
  });
</script>

<div class="sumi-canvas-frame" role="img" aria-label={ariaLabel} data-scene={scene}>
  <canvas bind:this={canvasEl} class="sumi-canvas"></canvas>
  <span class="sr-only">{lastFrameText}</span>
</div>

<style>
  .sumi-canvas-frame {
    position: relative;
    width: 100%;
    height: 100%;
    overflow: hidden;
  }

  .sumi-canvas {
    display: block;
    width: 100%;
    height: 100%;
  }

  .sr-only {
    position: absolute;
    width: 1px;
    height: 1px;
    padding: 0;
    margin: -1px;
    overflow: hidden;
    clip: rect(0, 0, 0, 0);
    white-space: nowrap;
    border: 0;
  }
</style>
