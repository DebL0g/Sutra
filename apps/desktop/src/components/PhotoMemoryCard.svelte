<script lang="ts">
  /**
   * Analog Photo Memory Card for SUTRA HD-2D.
   * Renders directly onto Washi in 3 instant 1-click styles (zero ASCII!):
   *   - 'polaroid': Warm vintage film held by translucent washi tape strips
   *   - 'woodblock': Crisp Hi-Bit 5-color Okami x Eastward Bayer dithered print
   *   - 'ink_wash': Transparent Sumi-ink sketch soaked straight into the paper
   */
  import type { Attachment } from '../lib/bridge';
  import {
    nextPhotoStyle,
    parsePhotoStyle,
    PHOTO_STYLE_LABELS,
    renderStyledPhotoToCanvas,
    type PhotoMemoryStyle,
  } from '../lib/photoMemories';

  interface Props {
    attachment: Attachment;
    onCycleStyle: (attachment: Attachment, nextStyle: PhotoMemoryStyle) => void;
    onDelete: (attachmentId: string) => void;
    onPreview: (attachment: Attachment) => void;
  }

  let { attachment, onCycleStyle, onDelete, onPreview }: Props = $props();

  let canvasEl = $state<HTMLCanvasElement | null>(null);
  const style = $derived(parsePhotoStyle(attachment.ascii_payload));
  const styleLabel = $derived(PHOTO_STYLE_LABELS[style]);

  $effect(() => {
    const src = attachment.blob_ref;
    const canvas = canvasEl;
    const activeStyle = style;
    if (!src || !canvas) return;

    const img = new Image();
    img.onload = () => {
      renderStyledPhotoToCanvas(img, canvas, activeStyle);
    };
    img.src = src;
  });
</script>

<figure class={['photo-mem', style]}>
  {#if style === 'polaroid'}
    <span class="washi-tape left" aria-hidden="true"></span>
    <span class="washi-tape right" aria-hidden="true"></span>
  {/if}

  <div class="photo-toolbar">
    <button
      type="button"
      class="pt-btn"
      onclick={() => onCycleStyle(attachment, nextPhotoStyle(style))}
      title="Switch between Polaroid, Woodblock Dither, and Sumi Ink Wash"
    >
      {styleLabel.short} ↻
    </button>
    <button type="button" class="pt-btn" onclick={() => onPreview(attachment)} aria-label="Zoom photo" title="View full photo">
      ⤢
    </button>
    <button type="button" class="pt-btn del" onclick={() => onDelete(attachment.id)} aria-label="Remove photo" title="Peel off photo">
      ×
    </button>
  </div>

  <button type="button" class="photo-frame-btn" onclick={() => onPreview(attachment)} aria-label={`Inspect ${attachment.title || 'photo memory'}`}>
    {#if attachment.blob_ref}
      <canvas bind:this={canvasEl} class={['photo-canvas', style === 'woodblock' && 'pixelated']}></canvas>
    {:else if attachment.ascii_payload}
      <!-- Graceful fallback for any legacy entry saved before HD-2D revamp -->
      <pre class="legacy-pre">{attachment.ascii_payload}</pre>
    {/if}
  </button>

  {#if attachment.title}
    <figcaption>{attachment.title}</figcaption>
  {/if}
</figure>

<style>
  .photo-mem {
    position: relative;
    margin: 6px 0 4px;
    max-width: 260px;
    display: flex;
    flex-direction: column;
    align-items: center;
    transition: transform 0.16s ease;
  }

  .photo-mem.polaroid {
    padding: 8px 8px 10px;
    background: #faf5e8;
    border: 1px solid rgba(56, 40, 26, 0.2);
    border-radius: 2px;
    box-shadow: 0 5px 14px rgba(24, 16, 10, 0.16);
    transform: rotate(-0.8deg);
  }

  .photo-mem.woodblock {
    padding: 4px;
    background: rgba(244, 236, 218, 0.55);
    border: 1px solid rgba(46, 33, 22, 0.34);
    border-radius: 2px;
    transform: rotate(0.5deg);
  }

  .photo-mem.ink_wash {
    padding: 2px;
    background: transparent;
    border: none;
  }

  .washi-tape {
    position: absolute;
    top: -7px;
    width: 44px;
    height: 13px;
    background: rgba(212, 182, 128, 0.62);
    border-left: 1px dashed rgba(120, 92, 52, 0.28);
    border-right: 1px dashed rgba(120, 92, 52, 0.28);
    pointer-events: none;
    z-index: 2;
  }

  .washi-tape.left { left: 10px; transform: rotate(-16deg); }
  .washi-tape.right { right: 10px; transform: rotate(14deg); }

  .photo-toolbar {
    position: absolute;
    top: 6px;
    right: 6px;
    z-index: 4;
    display: flex;
    gap: 3px;
    opacity: 0;
    transition: opacity 0.14s ease;
  }

  .photo-mem:hover .photo-toolbar,
  .photo-mem:focus-within .photo-toolbar {
    opacity: 1;
  }

  .pt-btn {
    background: rgba(34, 24, 17, 0.84);
    color: #f6ebd6;
    border: none;
    border-radius: 3px;
    padding: 2px 6px;
    font-family: var(--font-mono);
    font-size: 0.58rem;
    cursor: pointer;
  }

  .pt-btn.del:hover { background: #a63326; }

  .photo-frame-btn {
    appearance: none;
    background: none;
    border: none;
    padding: 0;
    width: 100%;
    cursor: zoom-in;
    display: block;
  }

  .photo-canvas {
    display: block;
    width: 100%;
    height: auto;
    max-height: 180px;
    object-fit: cover;
    border-radius: 1px;
  }

  .photo-canvas.pixelated {
    image-rendering: pixelated;
  }

  .legacy-pre {
    margin: 0;
    font-family: var(--font-mono);
    font-size: 0.42rem;
    line-height: 1;
    max-height: 120px;
    overflow: hidden;
  }

  figcaption {
    margin-top: 5px;
    font-family: var(--font-brush);
    font-size: 0.74rem;
    color: var(--ink-muted);
    text-align: center;
  }
</style>
