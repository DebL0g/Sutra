<script lang="ts">
  /**
   * Zero-Jank 60fps Curved Rice-Paper Page-Curl Overlay.
   *
   * Uses ResizeObserver-cached dimensions and GPU-fast gradient shadows (zero software shadowBlur
   * and zero per-frame layout reflows) so both drag-to-peel and click turns run at locked 60fps.
   */

  import { onDestroy, onMount } from 'svelte';
  import type { ThemePalette } from '../lib/themes';

  interface Props {
    /** Progress in `0..=1` (`0` = resting, `0.5` = arch over center spine, `1` = landed). */
    progress: number;
    direction: 'next' | 'prev' | null;
    palette: ThemePalette;
  }

  let { progress, direction, palette }: Props = $props();

  let canvasEl: HTMLCanvasElement | undefined = $state();
  let resizeObserver: ResizeObserver | null = null;
  let cachedW = 980;
  let cachedH = 620;
  let rafId = 0;

  function syncCanvasSize() {
    if (!canvasEl) return;
    const dpr = typeof window !== 'undefined' ? Math.min(window.devicePixelRatio || 1, 1.5) : 1;
    const pw = Math.max(2, Math.round(cachedW * dpr));
    const ph = Math.max(2, Math.round(cachedH * dpr));
    if (canvasEl.width !== pw || canvasEl.height !== ph) {
      canvasEl.width = pw;
      canvasEl.height = ph;
    }
  }

  function drawCurledPage() {
    if (!canvasEl) return;
    const ctx = canvasEl.getContext('2d');
    if (!ctx) return;

    if (!direction || progress <= 0.001 || progress >= 0.999) {
      ctx.clearRect(0, 0, canvasEl.width, canvasEl.height);
      return;
    }

    syncCanvasSize();
    const dpr = canvasEl.width / Math.max(1, cachedW);
    const w = cachedW;
    const h = cachedH;

    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    const p = Math.max(0, Math.min(1, progress));
    const arch = Math.sin(p * Math.PI);
    const midX = w * 0.5;
    const foldX = direction === 'next' ? w * (1 - p) : w * p;
    const curlWidth = Math.max(24, w * 0.24 * arch + 20 * (1 - Math.abs(p - 0.5) * 2));
    const liftY = arch * 20;

    // 1. Soft GPU-fast gradient shadow cast onto the destination page
    const shadowSpan = 56 + arch * 110;
    const shadowDir = direction === 'next' ? -1 : 1;
    const castGrad = ctx.createLinearGradient(foldX, 0, foldX + shadowDir * shadowSpan, 0);
    castGrad.addColorStop(0, `rgba(28, 18, 10, ${(0.28 * arch + 0.07).toFixed(3)})`);
    castGrad.addColorStop(0.45, `rgba(28, 18, 10, ${(0.11 * arch).toFixed(3)})`);
    castGrad.addColorStop(1, 'rgba(28, 18, 10, 0)');
    ctx.fillStyle = castGrad;
    ctx.fillRect(
      shadowDir > 0 ? foldX : foldX - shadowSpan,
      0,
      shadowSpan,
      h,
    );

    // 2. Sculpted turning Washi leaf anchored at the center spine
    ctx.save();
    if (direction === 'next') {
      const edgeX = Math.max(0, foldX);
      const backX = Math.min(w, edgeX + curlWidth);
      const anchorX = Math.max(midX, backX);

      // Soft ambient reveal shadow trailing behind the peeling leaf
      if (backX < w) {
        const trailSpan = Math.min(72, w - backX);
        const revealGrad = ctx.createLinearGradient(backX, 0, backX + trailSpan, 0);
        revealGrad.addColorStop(0, `rgba(28, 18, 10, ${(0.22 * arch + 0.05).toFixed(3)})`);
        revealGrad.addColorStop(1, 'rgba(28, 18, 10, 0)');
        ctx.fillStyle = revealGrad;
        ctx.fillRect(backX, 0, trailSpan, h);
      }

      ctx.beginPath();
      ctx.moveTo(edgeX, -liftY * 0.16);
      ctx.quadraticCurveTo(edgeX + curlWidth * 0.45, -liftY * 0.42, anchorX, 0);
      ctx.lineTo(anchorX, h);
      ctx.quadraticCurveTo(edgeX + curlWidth * 0.45, h - liftY * 0.68, edgeX, h - liftY * 0.2);
      ctx.closePath();

      const leafGrad = ctx.createLinearGradient(edgeX, 0, anchorX, 0);
      leafGrad.addColorStop(0, palette.paperEdge);
      leafGrad.addColorStop(0.2, '#fffdf7');
      leafGrad.addColorStop(0.54, palette.paperBase);
      leafGrad.addColorStop(0.88, palette.paperEdge);
      leafGrad.addColorStop(1, '#c8b89b');
      ctx.fillStyle = leafGrad;
      ctx.fill();

      // Crisp Kyōkaku woodblock ink border bending across the turning leaf
      ctx.clip();
      ctx.strokeStyle = 'rgba(34, 28, 22, 0.28)';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(edgeX + 14, 18, Math.max(10, anchorX - edgeX - 24), h - 36);
      ctx.strokeStyle = palette.paperRule;
      ctx.lineWidth = 1;
      for (let y = 76; y < h - 44; y += 30) {
        ctx.beginPath();
        ctx.moveTo(edgeX + 18, y - liftY * 0.16);
        ctx.quadraticCurveTo(edgeX + (anchorX - edgeX) * 0.45, y - liftY * 0.36, anchorX - 10, y);
        ctx.stroke();
      }
    } else {
      const edgeX = Math.min(w, foldX);
      const backX = Math.max(0, edgeX - curlWidth);
      const anchorX = Math.min(midX, backX);

      if (backX > 0) {
        const trailSpan = Math.min(72, backX);
        const revealGrad = ctx.createLinearGradient(backX, 0, backX - trailSpan, 0);
        revealGrad.addColorStop(0, `rgba(28, 18, 10, ${(0.22 * arch + 0.05).toFixed(3)})`);
        revealGrad.addColorStop(1, 'rgba(28, 18, 10, 0)');
        ctx.fillStyle = revealGrad;
        ctx.fillRect(backX - trailSpan, 0, trailSpan, h);
      }

      ctx.beginPath();
      ctx.moveTo(edgeX, -liftY * 0.16);
      ctx.quadraticCurveTo(edgeX - curlWidth * 0.45, -liftY * 0.42, anchorX, 0);
      ctx.lineTo(anchorX, h);
      ctx.quadraticCurveTo(edgeX - curlWidth * 0.45, h - liftY * 0.68, edgeX, h - liftY * 0.2);
      ctx.closePath();

      const leafGrad = ctx.createLinearGradient(edgeX, 0, anchorX, 0);
      leafGrad.addColorStop(0, palette.paperEdge);
      leafGrad.addColorStop(0.2, '#fffdf7');
      leafGrad.addColorStop(0.54, palette.paperBase);
      leafGrad.addColorStop(0.88, palette.paperEdge);
      leafGrad.addColorStop(1, '#c8b89b');
      ctx.fillStyle = leafGrad;
      ctx.fill();

      ctx.clip();
      ctx.strokeStyle = 'rgba(34, 28, 22, 0.28)';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(anchorX + 10, 18, Math.max(10, edgeX - anchorX - 24), h - 36);
      ctx.strokeStyle = palette.paperRule;
      ctx.lineWidth = 1;
      for (let y = 76; y < h - 44; y += 30) {
        ctx.beginPath();
        ctx.moveTo(edgeX - 18, y - liftY * 0.16);
        ctx.quadraticCurveTo(edgeX - (edgeX - anchorX) * 0.45, y - liftY * 0.36, anchorX + 10, y);
        ctx.stroke();
      }
    }
    ctx.restore();

    // 3. Soft crease shadow at the spine center as leaf arches over
    const spineShadow = ctx.createLinearGradient(midX - 22, 0, midX + 22, 0);
    spineShadow.addColorStop(0, 'rgba(0,0,0,0)');
    spineShadow.addColorStop(0.5, `rgba(20, 14, 8, ${(0.18 * arch).toFixed(3)})`);
    spineShadow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = spineShadow;
    ctx.fillRect(midX - 22, 0, 44, h);

    ctx.restore();
  }

  onMount(() => {
    if (canvasEl) {
      const rect = canvasEl.getBoundingClientRect();
      if (rect.width > 16 && rect.height > 16) {
        cachedW = rect.width;
        cachedH = rect.height;
      }
      if (typeof ResizeObserver !== 'undefined') {
        resizeObserver = new ResizeObserver((entries) => {
          const box = entries[0]?.contentRect;
          if (box && box.width > 16 && box.height > 16) {
            cachedW = box.width;
            cachedH = box.height;
          }
        });
        resizeObserver.observe(canvasEl);
      }
    }
  });

  $effect(() => {
    void progress;
    void direction;
    void palette;
    if (rafId) cancelAnimationFrame(rafId);
    rafId = requestAnimationFrame(drawCurledPage);
  });

  onDestroy(() => {
    if (rafId) cancelAnimationFrame(rafId);
    if (resizeObserver) {
      resizeObserver.disconnect();
      resizeObserver = null;
    }
  });
</script>

<canvas
  bind:this={canvasEl}
  class={['page-curl-canvas', direction && progress > 0.001 && 'active']}
  aria-hidden="true"
></canvas>

<style>
  .page-curl-canvas {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    pointer-events: none;
    z-index: 25;
    opacity: 0;
    will-change: opacity;
    transition: opacity 0.06s linear;
  }

  .page-curl-canvas.active {
    opacity: 1;
  }
</style>
