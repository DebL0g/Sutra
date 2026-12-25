<script lang="ts">
  import { onDestroy, onMount } from 'svelte';
  import type { BookTheme, SumiSceneKind } from '../lib/bridge';
  import {
    createGpuAsciiRenderer,
    type AsciiRenderMode,
    type GpuAsciiRenderer,
  } from '../lib/gpuAsciiEngine';
  import { BOOK_THEMES } from '../lib/themes';

  interface Props {
    scene: SumiSceneKind;
    theme: BookTheme;
    intensity?: number;
    mode?: AsciiRenderMode;
    densityScale?: number;
    ariaLabel?: string;
  }

  let {
    scene,
    theme,
    intensity = 0.75,
    mode = 'braille',
    densityScale = 1.0,
    ariaLabel = 'Museum-grade GPU Sumi-e ASCII artwork',
  }: Props = $props();

  let canvasEl: HTMLCanvasElement | undefined = $state();
  let renderer: GpuAsciiRenderer | null = null;
  let rafId = 0;
  let startTime = 0;
  let active = false;

  function loop(nowMs: number) {
    if (!active) return;
    if (renderer) {
      const elapsed = (nowMs - startTime) * 0.001 + 1.2;
      renderer.render(scene, BOOK_THEMES[theme], elapsed, intensity, mode, densityScale);
    }
    rafId = requestAnimationFrame(loop);
  }

  onMount(() => {
    active = true;
    startTime = performance.now();
    if (canvasEl) {
      renderer = createGpuAsciiRenderer(canvasEl);
      if (renderer) {
        renderer.render(scene, BOOK_THEMES[theme], 1.2, intensity, mode, densityScale);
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

<div
  class="sumi-gpu-frame"
  role="img"
  aria-label={ariaLabel}
  data-scene={scene}
  data-ascii-mode={mode}
>
  <canvas bind:this={canvasEl} class="sumi-gpu-canvas"></canvas>
</div>

<style>
  .sumi-gpu-frame {
    position: relative;
    width: 100%;
    height: 100%;
    overflow: hidden;
    mix-blend-mode: multiply;
  }

  .sumi-gpu-canvas {
    display: block;
    width: 100%;
    height: 100%;
  }
</style>
