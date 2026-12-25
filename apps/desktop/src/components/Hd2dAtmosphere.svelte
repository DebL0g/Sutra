<script lang="ts">
  import { onMount } from 'svelte';

  interface Props {
    mode: 'closed' | 'open' | 'shelf';
    accent?: string;
    mouseX?: number;
    mouseY?: number;
  }

  let { mode, accent = '#d9a46c', mouseX = 0, mouseY = 0 }: Props = $props();

  let canvasEl: HTMLCanvasElement | undefined = $state();

  // Crisp Eastward/Shiori baked pixel sprites (no blurry CSS circles!)
  const PETAL_MAT = ['..11...', '.1221..', '12221..', '.121...', '..1....'];
  const SPARK_MAT = ['..2..', '.212.', '21312', '.212.', '..2..'];

  function bakePixelSprite(mat: string[], pal: Record<string, string>, px: number): HTMLCanvasElement {
    const off = document.createElement('canvas');
    off.width = mat[0].length * px;
    off.height = mat.length * px;
    const c = off.getContext('2d');
    if (!c) return off;
    for (let r = 0; r < mat.length; r++) {
      for (let k = 0; k < mat[r].length; k++) {
        const ch = mat[r][k];
        if (ch !== '.' && pal[ch]) {
          c.fillStyle = pal[ch];
          c.fillRect(k * px, r * px, px, px);
        }
      }
    }
    return off;
  }

  onMount(() => {
    const canvas = canvasEl;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const petalSprite = bakePixelSprite(PETAL_MAT, { '1': '#d88379', '2': '#f8e6dc' }, 2);
    const sparkSprite = bakePixelSprite(SPARK_MAT, { '1': '#e8b96a', '2': '#fff1cc', '3': '#ffffff' }, 2);

    interface Mote {
      x: number;
      y: number;
      vx: number;
      vy: number;
      alpha: number;
      phase: number;
      kind: 'petal' | 'spark';
      depth: number;
    }

    const motes: Mote[] = [];
    let w = window.innerWidth;
    let h = window.innerHeight;

    function resize(): void {
      if (!canvas || !ctx) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = Math.ceil(w * dpr);
      canvas.height = Math.ceil(h * dpr);
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    resize();
    for (let i = 0; i < 28; i++) {
      motes.push({
        x: Math.random() * w,
        y: Math.random() * h,
        vx: 0.16 + Math.random() * 0.34,
        vy: 0.18 + Math.random() * 0.36,
        alpha: 0.32 + Math.random() * 0.52,
        phase: Math.random() * Math.PI * 2,
        kind: i % 3 === 0 ? 'petal' : 'spark',
        depth: 0.4 + Math.random() * 0.9,
      });
    }

    let rafId = 0;
    let start = performance.now();

    function drawFrame(now: number): void {
      if (!ctx) return;
      const t = (now - start) * 0.001;
      ctx.clearRect(0, 0, w, h);

      // 1. Eastward x Octopath Diagonal Volumetric Golden Sunbeams (subtle parallax)
      const shiftX = mouseX * -24;
      const shiftY = mouseY * -12;
      ctx.save();
      ctx.translate(shiftX, shiftY);
      const beamAlpha = mode === 'shelf' ? 0.16 : 0.12;
      for (let b = 0; b < 3; b++) {
        const bx = w * (0.14 + b * 0.28) + Math.sin(t * 0.25 + b * 1.4) * 18;
        const bw = 110 + b * 46;
        const grad = ctx.createLinearGradient(bx, 0, bx + 220, h * 0.95);
        grad.addColorStop(0, `rgba(255, 224, 162, ${beamAlpha})`);
        grad.addColorStop(0.55, `rgba(244, 198, 128, ${beamAlpha * 0.48})`);
        grad.addColorStop(1, 'rgba(244, 198, 128, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(bx, -40);
        ctx.lineTo(bx + bw, -40);
        ctx.lineTo(bx + bw + 260, h + 40);
        ctx.lineTo(bx + 260, h + 40);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();

      // 2. Floating Baked Pixel Sparks & Hand-Brushed Okami Petals
      for (const m of motes) {
        if (!reduced) {
          m.x += m.vx * m.depth;
          m.y += m.vy * m.depth + Math.sin(t * 1.4 + m.phase) * 0.18;
          if (m.x > w + 24) m.x = -18;
          if (m.y > h + 24) {
            m.y = -18;
            m.x = Math.random() * w;
          }
        }
        const px = m.x + mouseX * (-16 * m.depth);
        const py = m.y + mouseY * (-10 * m.depth);
        const twinkle = 0.58 + 0.42 * Math.sin(t * 2.2 + m.phase);
        ctx.save();
        ctx.globalAlpha = m.alpha * twinkle;
        ctx.imageSmoothingEnabled = false;
        if (m.kind === 'petal') {
          ctx.translate(px, py);
          ctx.rotate(Math.sin(t * 1.1 + m.phase) * 0.65);
          ctx.drawImage(petalSprite, -7, -5);
        } else {
          ctx.drawImage(sparkSprite, Math.round(px), Math.round(py));
        }
        ctx.restore();
      }

      if (!reduced) {
        rafId = requestAnimationFrame(drawFrame);
      }
    }

    rafId = requestAnimationFrame(drawFrame);
    window.addEventListener('resize', resize);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  });
</script>

<canvas
  bind:this={canvasEl}
  class="hd2d-atmosphere"
  style="--accent: {accent};"
  aria-hidden="true"
></canvas>

<style>
  .hd2d-atmosphere {
    position: fixed;
    inset: 0;
    z-index: 6;
    pointer-events: none;
  }
</style>
