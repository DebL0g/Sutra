<script lang="ts">
  /**
   * Authentic hand-carved Vermilion Hanko / Yinzhang stone seal stamp.
   * Uses subtle SVG turbulence displacement so edges look pressed into fibrous Washi paper.
   */

  interface Props {
    glyph: string;
    size?: number;
    title?: string;
    filled?: boolean;
  }

  let { glyph, size = 46, title = 'Hanko Seal', filled = false }: Props = $props();
  const filterId = `hanko-rough-${Math.random().toString(36).slice(2, 8)}`;
</script>

<svg
  class="hanko-svg"
  width={size}
  height={size}
  viewBox="0 0 64 64"
  role="img"
  aria-label={title}
>
  <defs>
    <filter id={filterId} x="-10%" y="-10%" width="120%" height="120%">
      <feTurbulence type="fractalNoise" baseFrequency="0.16" numOctaves="2" result="noise" />
      <feDisplacementMap in="SourceGraphic" in2="noise" scale="1.9" xChannelSelector="R" yChannelSelector="G" />
    </filter>
  </defs>
  <g filter="url(#{filterId})" transform="rotate(-3.5 32 32)">
    <rect
      x="6"
      y="6"
      width="52"
      height="52"
      rx="5"
      fill={filled ? '#b5322a' : 'rgba(181, 50, 42, 0.07)'}
      stroke="#b5322a"
      stroke-width="3.6"
    />
    <rect
      x="11"
      y="11"
      width="42"
      height="42"
      rx="2"
      fill="none"
      stroke={filled ? 'rgba(248, 240, 224, 0.55)' : 'rgba(181, 50, 42, 0.45)'}
      stroke-width="1"
    />
    <text
      x="32"
      y="43"
      text-anchor="middle"
      font-size={glyph.length > 1 ? '21' : '31'}
      font-weight="700"
      font-family="'Yu Mincho', 'Hiragino Mincho ProN', 'Noto Serif JP', Georgia, serif"
      fill={filled ? '#f6eee0' : '#b5322a'}
    >
      {glyph}
    </text>
  </g>
</svg>

<style>
  .hanko-svg {
    display: block;
    flex-shrink: 0;
    filter: drop-shadow(0 1px 1px rgba(130, 28, 22, 0.2));
  }
</style>
