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
    paused?: boolean;
    ariaLabel?: string;
  }

  let {
    scene,
    theme,
    intensity = 0.75,
    mode = 'braille',
    densityScale = 1.0,
    paused = false,
    ariaLabel = 'Museum-grade GPU Sumi-e ASCII artwork',
  }: Props = $props();

  let canvasEl: HTMLCanvasElement | undefined = $state();
  let renderer: GpuAsciiRenderer | null = null;
  let resizeObserver: ResizeObserver | null = null;
  let rafId = 0;
  let startTime = 0;
  let lastFrameMs = 0;
  let active = false;

  // 24fps woodblock-cinematic pacing keeps GPU free for silky 60fps page curls & transitions
  const FRAME_INTERVAL_MS = 42;

  function renderImmediate(nowMs: number) {
    if (!renderer) return;
    const elapsed = (nowMs - startTime) * 0.001 + 1.2;
    renderer.render(scene, BOOK_THEMES[theme], elapsed, intensity, mode, densityScale);
    lastFrameMs = nowMs;
  }

  function loop(nowMs: number) {
    if (!active) return;
    if (renderer && !paused && (typeof document === 'undefined' || !document.hidden)) {
      if (nowMs - lastFrameMs >= FRAME_INTERVAL_MS) {
        renderImmediate(nowMs);
      }
    }
    rafId = requestAnimationFrame(loop);
  }

  // Re-render immediately on prop change (scene / mode / theme) so interactions feel instant
  $effect(() => {
    void scene;
    void theme;
    void mode;
    void intensity;
    void densityScale;
    if (renderer && !paused) {
      renderImmediate(performance.now());
    }
  });

  onMount(() => {
    active = true;
    startTime = performance.now();
    if (canvasEl) {
      renderer = createGpuAsciiRenderer(canvasEl);
      if (renderer) {
        const rect = canvasEl.getBoundingClientRect();
        renderer.resize(rect.width, rect.height);
        renderImmediate(startTime);

        if (typeof ResizeObserver !== 'undefined') {
          resizeObserver = new ResizeObserver((entries) => {
            const box = entries[0]?.contentRect;
            if (box && renderer) {
              renderer.resize(box.width, box.height);
              renderImmediate(performance.now());
            }
          });
          resizeObserver.observe(canvasEl);
        }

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
    if (resizeObserver) {
      resizeObserver.disconnect();
      resizeObserver = null;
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
    contain: strict;
  }

  .sumi-gpu-canvas {
    display: block;
    width: 100%;
    height: 100%;
  }
</style>
