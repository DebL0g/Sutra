<script lang="ts">
  import { onDestroy, onMount } from 'svelte';
  import type { BookTheme, SumiSceneKind } from '../lib/bridge';
  import { createGpuAsciiRenderer, type GpuAsciiRenderer } from '../lib/gpuAsciiEngine';
  import { BOOK_THEMES } from '../lib/themes';

  interface Props {
    scene: SumiSceneKind;
    theme: BookTheme;
    intensity?: number;
    onDarkCover?: boolean;
    densityScale?: number;
    ariaLabel?: string;
  }

  let {
    scene,
    theme,
    intensity = 0.75,
    onDarkCover = false,
    densityScale = 1.0,
    ariaLabel = 'High-render GPU Sumi-e ASCII artwork',
  }: Props = $props();

  let canvasEl: HTMLCanvasElement | undefined = $state();
  let renderer: GpuAsciiRenderer | null = null;
  let rafId = 0;
  let startTime = 0;
  let active = false;

  function activePalette() {
    if (onDarkCover) {
      return {
        ...BOOK_THEMES.midnight_obsidian,
        paperBase: '#12100e',
      };
    }
    return BOOK_THEMES[theme];
  }

  function loop(nowMs: number) {
    if (!active) return;
    if (renderer) {
      const elapsed = (nowMs - startTime) * 0.001 + 2.4;
      renderer.render(scene, activePalette(), elapsed, intensity, densityScale);
    }
    rafId = requestAnimationFrame(loop);
  }

  onMount(() => {
    active = true;
    startTime = performance.now();
    if (canvasEl) {
      renderer = createGpuAsciiRenderer(canvasEl);
      if (renderer) {
        // Render first frame synchronously so initial paint has zero flicker.
        renderer.render(scene, activePalette(), 2.4, intensity, densityScale);
        rafId = requestAnimationFrame(loop);
      }
    }
  });

  onDestroy(() => {
    active = false;
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    if (renderer) {
      renderer.dispose();
      renderer = null;
    }
  });
</script>

<div class="sumi-gpu-frame" role="img" aria-label={ariaLabel} data-scene={scene}>
  <canvas bind:this={canvasEl} class="sumi-gpu-canvas"></canvas>
</div>

<style>
  .sumi-gpu-frame {
    position: relative;
    width: 100%;
    height: 100%;
    overflow: hidden;
  }

  .sumi-gpu-canvas {
    display: block;
    width: 100%;
    height: 100%;
  }
</style>
