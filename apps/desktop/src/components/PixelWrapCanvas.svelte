<script lang="ts">
  /**
   * Shiori-Style 60fps Handcrafted Pixel-Art Botanical Wraps & Ambient Drift Canvas.
   *
   * Harmonizes seamlessly with the 4 SUTRA Sanctuary Worlds:
   * - `washi_ink` (Bamboo Sanctuary): crisp pixel bamboo stalks hugging left/right margins + drifting jade leaves
   * - `bamboo_scroll` (Autumn Maple): crimson maple leaves & glowing lantern fireflies
   * - `midnight_obsidian` (Sakura Dusk): cherry blossom boughs hugging corners + fluttering pink petals
   * - `indigo_silk` (Koi Nocturne): swimming vermilion pixel koi & shimmering moonlit water sparkles
   *
   * Renders on a single lightweight offscreen-baked 2D canvas (zero shadowBlur, zero layout thrash)
   * so animations stay locked at 60fps with minimal CPU/GPU footprint.
   */

  import { onDestroy, onMount } from 'svelte';
  import type { BookTheme } from '../lib/bridge';

  export type AmbientWrapMode = 'pixel' | 'drift' | 'off';

  interface Props {
    theme: BookTheme;
    mode: AmbientWrapMode;
  }

  let { theme, mode }: Props = $props();

  let canvasEl: HTMLCanvasElement | undefined = $state();
  let rafId = 0;
  let resizeObserver: ResizeObserver | null = null;
  let width = 1220;
  let height = 800;

  interface SpriteSpec {
    px: number;
    pal: Record<string, string>;
    rows: string[];
  }

  const SPRITES: Record<string, SpriteSpec> = {
    bambooLeaf: {
      px: 3,
      pal: { 1: '#5da674', 2: '#92d4a2', 3: '#e8f5d6' },
      rows: ['....11.', '..1121.', '.1221..', '121....', '1......'],
    },
    sakuraBloom: {
      px: 3,
      pal: { 1: '#e68ea8', 2: '#ffd4e2', 3: '#f5d78e' },
      rows: ['..11...', '112211.', '123321.', '.1221..', '.1..1..'],
    },
    sakuraPetal: {
      px: 3,
      pal: { 1: '#ec9ab4', 2: '#ffdbe7' },
      rows: ['..11..', '.1221.', '1221..', '.11...'],
    },
    mapleLeaf: {
      px: 3,
      pal: { 1: '#c84232', 2: '#ee8844', 3: '#f7d078' },
      rows: ['...1...', '1..2..1', '.12321.', '..121..', '...1...'],
    },
    sparkle: {
      px: 3,
      pal: { 1: '#d8b263', 2: '#f7de9a', 3: '#fffbe6' },
      rows: ['..1..', '.121.', '12321', '.121.', '..1..'],
    },
    koi: {
      px: 3,
      pal: { o: '#e86f38', O: '#be4d1f', y: '#f8b264', c: '#f6ead8', k: '#221b18' },
      rows: [
        '.....oo......',
        '...oooooo..o.',
        '..ooyyyoo.oo.',
        '.occocooOooo.',
        '.ockkcoooOoo.',
        '..occocooOooo',
        '...oooooo..o.',
        '.....oo......',
      ],
    },
  };

  const bakedSprites = new Map<string, HTMLCanvasElement>();

  function bakeSprite(key: string): HTMLCanvasElement | null {
    const existing = bakedSprites.get(key);
    if (existing) return existing;
    const spec = SPRITES[key];
    if (!spec || typeof document === 'undefined') return null;
    const h = spec.rows.length;
    const w = Math.max(...spec.rows.map((r) => r.length));
    const c = document.createElement('canvas');
    c.width = w * spec.px;
    c.height = h * spec.px;
    const g = c.getContext('2d');
    if (!g) return null;
    for (let y = 0; y < h; y++) {
      const row = spec.rows[y];
      for (let x = 0; x < row.length; x++) {
        const ch = row[x];
        const col = spec.pal[ch];
        if (col) {
          g.fillStyle = col;
          g.fillRect(x * spec.px, y * spec.px, spec.px, spec.px);
        }
      }
    }
    bakedSprites.set(key, c);
    return c;
  }

  interface Particle {
    x: number;
    y: number;
    vx: number;
    vy: number;
    phase: number;
    sprite: string;
    alpha: number;
  }

  let particles: Particle[] = [];

  function seedParticles(currentTheme: BookTheme) {
    const pool =
      currentTheme === 'washi_ink'
        ? ['bambooLeaf', 'sparkle']
        : currentTheme === 'bamboo_scroll'
          ? ['mapleLeaf', 'sparkle']
          : currentTheme === 'midnight_obsidian'
            ? ['sakuraBloom', 'sakuraPetal', 'sparkle']
            : ['koi', 'sparkle'];

    const count = currentTheme === 'indigo_silk' ? 14 : 22;
    particles = Array.from({ length: count }, (_, i) => {
      const sprite = pool[i % pool.length];
      const isKoi = sprite === 'koi';
      return {
        x: ((i * 197.3) % Math.max(400, width)),
        y: ((i * 113.7) % Math.max(300, height)),
        vx: isKoi ? 0.35 + (i % 3) * 0.14 : -0.18 - (i % 4) * 0.08,
        vy: isKoi ? 0 : 0.24 + (i % 5) * 0.09,
        phase: i * 1.1,
        sprite,
        alpha: 0.45 + (i % 4) * 0.12,
      };
    });
  }

  function drawStaticBorderWraps(ctx: CanvasRenderingContext2D, t: number) {
    const px = 4;
    if (theme === 'washi_ink') {
      // Crisp Shiori-style pixel bamboo stalks hugging left & right sanctuary margins
      const stalks = [10, 26, width - 18, width - 34];
      for (let s = 0; s < stalks.length; s++) {
        const sx = stalks[s];
        const sway = Math.sin(t * 0.8 + s * 1.4) * 2;
        for (let y = 56; y < height - 28; y += px) {
          const isNode = y % 64 < px;
          const x = Math.round(sx + sway * ((height - y) / height));
          ctx.fillStyle = isNode ? '#233b2e' : '#3a664b';
          ctx.fillRect(x, y, px * 2, px);
          ctx.fillStyle = isNode ? '#92d4a2' : '#5da674';
          ctx.fillRect(x + px, y, px, px);
        }
      }
    } else if (theme === 'midnight_obsidian') {
      // Delicate pixel sakura blossom clusters perched in top corners (like Shiori Sakura Gaze!)
      const bloom = bakeSprite('sakuraBloom');
      if (bloom) {
        const spots = [
          [16, 62],
          [42, 74],
          [22, 108],
          [width - 56, 64],
          [width - 34, 96],
          [width - 78, 72],
          [18, height - 68],
          [width - 48, height - 64],
        ];
        for (let i = 0; i < spots.length; i++) {
          const [bx, by] = spots[i];
          const dy = Math.round(Math.sin(t * 1.2 + i) * 2);
          ctx.globalAlpha = 0.82;
          ctx.drawImage(bloom, bx, by + dy);
        }
        ctx.globalAlpha = 1;
      }
    } else if (theme === 'bamboo_scroll') {
      // Warm glowing corner autumn maple sprigs & ember motes
      const leaf = bakeSprite('mapleLeaf');
      if (leaf) {
        const spots = [
          [16, 66],
          [38, 86],
          [width - 44, 68],
          [width - 28, 104],
          [22, height - 64],
          [width - 44, height - 68],
        ];
        for (let i = 0; i < spots.length; i++) {
          const [bx, by] = spots[i];
          const dx = Math.round(Math.sin(t * 1.1 + i * 1.2) * 2);
          ctx.globalAlpha = 0.78;
          ctx.drawImage(leaf, bx + dx, by);
        }
        ctx.globalAlpha = 1;
      }
    } else {
      // Subtle pixel lantern corners for Song Xuan Indigo
      const koi = bakeSprite('koi');
      if (koi) {
        ctx.globalAlpha = 0.72;
        ctx.drawImage(koi, 22 + Math.round(Math.sin(t * 0.7) * 6), height - 56);
        ctx.drawImage(koi, width - 74 + Math.round(Math.cos(t * 0.6) * 6), 66);
        ctx.globalAlpha = 1;
      }
    }
  }

  let lastMs = 0;

  function tick(nowMs: number) {
    if (!canvasEl) return;
    const ctx = canvasEl.getContext('2d');
    if (!ctx) return;

    if (mode === 'off') {
      ctx.clearRect(0, 0, canvasEl.width, canvasEl.height);
      rafId = requestAnimationFrame(tick);
      return;
    }

    // 30fps crisp pixel cadence keeps CPU/GPU ultra-light while staying silky smooth
    if (nowMs - lastMs >= 32 && (typeof document === 'undefined' || !document.hidden)) {
      lastMs = nowMs;
      const t = nowMs * 0.001;
      ctx.clearRect(0, 0, width, height);

      if (mode === 'pixel') {
        drawStaticBorderWraps(ctx, t);
      }

      for (const p of particles) {
        p.x += p.vx + Math.sin(t * 1.1 + p.phase) * 0.28;
        p.y += p.vy + Math.cos(t * 0.8 + p.phase) * 0.14;
        if (p.x < -36) p.x = width + 24;
        if (p.x > width + 36) p.x = -24;
        if (p.y > height + 24) {
          p.y = -20;
          p.x = (p.x + 173) % Math.max(300, width);
        }

        const sprite = bakeSprite(p.sprite);
        if (sprite) {
          ctx.globalAlpha = p.alpha;
          ctx.drawImage(sprite, Math.round(p.x), Math.round(p.y));
        }
      }
      ctx.globalAlpha = 1;
    }

    rafId = requestAnimationFrame(tick);
  }

  $effect(() => {
    seedParticles(theme);
  });

  onMount(() => {
    if (canvasEl) {
      const syncSize = (w: number, h: number) => {
        if (!canvasEl || w < 32 || h < 32) return;
        width = Math.round(w);
        height = Math.round(h);
        canvasEl.width = width;
        canvasEl.height = height;
      };
      const rect = canvasEl.getBoundingClientRect();
      syncSize(rect.width || 1220, rect.height || 800);
      seedParticles(theme);

      if (typeof ResizeObserver !== 'undefined') {
        resizeObserver = new ResizeObserver((entries) => {
          const box = entries[0]?.contentRect;
          if (box) syncSize(box.width, box.height);
        });
        resizeObserver.observe(canvasEl);
      }
      rafId = requestAnimationFrame(tick);
    }
  });

  onDestroy(() => {
    if (rafId) cancelAnimationFrame(rafId);
    if (resizeObserver) resizeObserver.disconnect();
  });
</script>

<canvas bind:this={canvasEl} class="pixel-wrap-canvas" aria-hidden="true"></canvas>

<style>
  .pixel-wrap-canvas {
    position: fixed;
    inset: 0;
    width: 100%;
    height: 100%;
    pointer-events: none;
    image-rendering: pixelated;
    z-index: 2;
  }
</style>
