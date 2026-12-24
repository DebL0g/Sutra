<script lang="ts">
  /**
   * 60fps Sculpted Curved Page-Curl Physics Overlay.
   *
   * Renders a genuinely bending rice-paper leaf sweeping across the two-page spread
   * with cylindrical shading, curved underside paper curl, specular paper highlight,
   * and soft dynamic drop-shadow cast onto the underlying spread.
   */

  import { onDestroy } from 'svelte';
  import type { ThemePalette } from '../lib/themes';

  interface Props {
    /** Progress in `0..=1` (`0` = resting, `0.5` = arch over center spine, `1` = landed). */
    progress: number;
    direction: 'next' | 'prev' | null;
    palette: ThemePalette;
  }

  let { progress, direction, palette }: Props = $props();

  let canvasEl: HTMLCanvasElement | undefined = $state();
  let rafId = 0;

  function drawCurledPage() {
    if (!canvasEl || !direction || progress <= 0.001 || progress >= 0.999) {
      if (canvasEl) {
        const ctx = canvasEl.getContext('2d');
        ctx?.clearRect(0, 0, canvasEl.width, canvasEl.height);
      }
      return;
    }

    const ctx = canvasEl.getContext('2d');
    if (!ctx) return;

    const dpr = typeof window !== 'undefined' ? Math.min(window.devicePixelRatio || 1, 2) : 1;
    const rect = canvasEl.getBoundingClientRect();
    const w = rect.width || 1000;
    const h = rect.height || 640;
    const pw = Math.round(w * dpr);
    const ph = Math.round(h * dpr);
    if (canvasEl.width !== pw || canvasEl.height !== ph) {
      canvasEl.width = pw;
      canvasEl.height = ph;
    }

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, w, h);

    const p = Math.max(0, Math.min(1, progress));
    const arch = Math.sin(p * Math.PI); // peaks at 1.0 when passing over the spine
    const midX = w * 0.5;

    // Fold crest X moves smoothly across the entire spread width
    const foldX = direction === 'next' ? w * (1 - p) : w * p;

    // Width of the visible curved underside flap behind the turning crease
    const curlWidth = Math.max(18, (w * 0.24) * arch + 22 * (1 - Math.abs(p - 0.5) * 2));
    const liftY = arch * 22; // organic corner lift along the bottom edge as paper arcs!

    // 1. Cast dynamic shadow onto the underlying page being uncovered/covered
    const shadowSpan = 60 + arch * 120;
    const shadowDir = direction === 'next' ? 1 : -1;
    const shadowGrad = ctx.createLinearGradient(
      foldX,
      0,
      foldX + shadowDir * shadowSpan,
      0,
    );
    shadowGrad.addColorStop(0, `rgba(12, 8, 5, ${(0.34 * arch + 0.1).toFixed(3)})`);
    shadowGrad.addColorStop(0.45, `rgba(12, 8, 5, ${(0.14 * arch).toFixed(3)})`);
    shadowGrad.addColorStop(1, 'rgba(12, 8, 5, 0)');
    ctx.fillStyle = shadowGrad;
    ctx.fillRect(
      shadowDir > 0 ? foldX : foldX - shadowSpan,
      0,
      shadowSpan,
      h,
    );

    // 2. Sculpted turning sheet anchored smoothly to the center spine crease
    ctx.save();
    ctx.beginPath();
    if (direction === 'next') {
      // Sheet peeling right-to-left: outer edge rolls over while inner spine edge stays bound
      const edgeX = Math.max(0, foldX);
      const backX = Math.min(w, edgeX + curlWidth);
      const anchorX = Math.max(midX, backX);
      // Soft shadow cast over the right half being uncovered
      if (backX < w) {
        const revealGrad = ctx.createLinearGradient(backX, 0, Math.min(w, backX + 90), 0);
        revealGrad.addColorStop(0, `rgba(12, 8, 5, ${(0.28 * arch + 0.06).toFixed(3)})`);
        revealGrad.addColorStop(1, 'rgba(12, 8, 5, 0)');
        ctx.fillStyle = revealGrad;
        ctx.fillRect(backX, 0, Math.min(90, w - backX), h);
      }

      ctx.beginPath();
      ctx.moveTo(edgeX, -liftY * 0.18);
      ctx.quadraticCurveTo(edgeX + curlWidth * 0.45, -liftY * 0.45, anchorX, 0);
      ctx.lineTo(anchorX, h);
      ctx.quadraticCurveTo(edgeX + curlWidth * 0.45, h - liftY * 0.72, edgeX, h - liftY * 0.22);
      ctx.closePath();

      const leafGrad = ctx.createLinearGradient(edgeX, 0, anchorX, 0);
      leafGrad.addColorStop(0, palette.paperEdge);
      leafGrad.addColorStop(0.22, palette.isDark ? '#2a2520' : '#fffbf3');
      leafGrad.addColorStop(0.52, palette.paperBase);
      leafGrad.addColorStop(0.86, palette.paperEdge);
      leafGrad.addColorStop(1, palette.isDark ? '#0b0a09' : '#c6b394');
      ctx.fillStyle = leafGrad;
      ctx.shadowColor = `rgba(10, 6, 4, ${(0.42 * arch + 0.14).toFixed(3)})`;
      ctx.shadowBlur = 26 + arch * 18;
      ctx.shadowOffsetX = -12 * arch;
      ctx.fill();

      // Faint ruled woodblock lines bending across the curved rice-paper leaf
      ctx.clip();
      ctx.strokeStyle = palette.paperRule;
      ctx.lineWidth = 1;
      for (let y = 78; y < h - 48; y += 30) {
        ctx.beginPath();
        ctx.moveTo(edgeX + 10, y - liftY * 0.2);
        ctx.quadraticCurveTo(edgeX + (anchorX - edgeX) * 0.45, y - liftY * 0.42, anchorX - 6, y);
        ctx.stroke();
      }
    } else {
      // Sheet peeling left-to-right: bound to center spine crease
      const edgeX = Math.min(w, foldX);
      const backX = Math.max(0, edgeX - curlWidth);
      const anchorX = Math.min(midX, backX);
      if (backX > 0) {
        const revealGrad = ctx.createLinearGradient(backX, 0, Math.max(0, backX - 90), 0);
        revealGrad.addColorStop(0, `rgba(12, 8, 5, ${(0.28 * arch + 0.06).toFixed(3)})`);
        revealGrad.addColorStop(1, 'rgba(12, 8, 5, 0)');
        ctx.fillStyle = revealGrad;
        ctx.fillRect(Math.max(0, backX - 90), 0, Math.min(90, backX), h);
      }

      ctx.beginPath();
      ctx.moveTo(edgeX, -liftY * 0.18);
      ctx.quadraticCurveTo(edgeX - curlWidth * 0.45, -liftY * 0.45, anchorX, 0);
      ctx.lineTo(anchorX, h);
      ctx.quadraticCurveTo(edgeX - curlWidth * 0.45, h - liftY * 0.72, edgeX, h - liftY * 0.22);
      ctx.closePath();

      const leafGrad = ctx.createLinearGradient(edgeX, 0, anchorX, 0);
      leafGrad.addColorStop(0, palette.paperEdge);
      leafGrad.addColorStop(0.22, palette.isDark ? '#2a2520' : '#fffbf3');
      leafGrad.addColorStop(0.52, palette.paperBase);
      leafGrad.addColorStop(0.86, palette.paperEdge);
      leafGrad.addColorStop(1, palette.isDark ? '#0b0a09' : '#c6b394');
      ctx.fillStyle = leafGrad;
      ctx.shadowColor = `rgba(10, 6, 4, ${(0.42 * arch + 0.14).toFixed(3)})`;
      ctx.shadowBlur = 26 + arch * 18;
      ctx.shadowOffsetX = 12 * arch;
      ctx.fill();

      ctx.clip();
      ctx.strokeStyle = palette.paperRule;
      ctx.lineWidth = 1;
      for (let y = 78; y < h - 48; y += 30) {
        ctx.beginPath();
        ctx.moveTo(edgeX - 10, y - liftY * 0.2);
        ctx.quadraticCurveTo(edgeX - (edgeX - anchorX) * 0.45, y - liftY * 0.42, anchorX + 6, y);
        ctx.stroke();
      }
    }
    ctx.restore();

    // 3. Soft valley shadow near center spine as the curved leaf arches over it
    const spineShadow = ctx.createLinearGradient(midX - 28, 0, midX + 28, 0);
    spineShadow.addColorStop(0, 'rgba(0,0,0,0)');
    spineShadow.addColorStop(0.5, `rgba(15, 10, 6, ${(0.22 * arch).toFixed(3)})`);
    spineShadow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = spineShadow;
    ctx.fillRect(midX - 28, 0, 56, h);

    ctx.restore();
  }

  $effect(() => {
    void progress;
    void direction;
    void palette;
    if (rafId) cancelAnimationFrame(rafId);
    rafId = requestAnimationFrame(drawCurledPage);
  });

  onDestroy(() => {
    if (rafId) cancelAnimationFrame(rafId);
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
    transition: opacity 0.08s linear;
  }

  .page-curl-canvas.active {
    opacity: 1;
  }
</style>
