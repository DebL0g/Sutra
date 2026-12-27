<script lang="ts">
  import type { Attachment } from '../lib/bridge';
  import { EDO_ASCII_ARTWORKS, type EdoArtId } from '../lib/edoArtCatalog';
  import {
    PHOTO_STYLE_META,
    nextPhotoStyle,
    parsePhotoStyle,
    renderStyledPhotoToCanvas,
    type PhotoRenderStyle,
  } from '../lib/photoMemories';

  interface Props {
    attachment: Attachment;
    onCycleStyle: (attachment: Attachment, nextStyle: PhotoRenderStyle) => void;
    onDelete: (id: string) => void;
    onPreview: (attachment: Attachment) => void;
  }

  let { attachment, onCycleStyle, onDelete, onPreview }: Props = $props();

  let canvasEl: HTMLCanvasElement | undefined = $state();
  let style = $derived(parsePhotoStyle(attachment.ascii_payload));

  function resolveSafePhotoSrc(raw: string | null): string | null {
    if (!raw) return null;
    if (raw.startsWith('data:image/')) return raw;
    if (raw in EDO_ASCII_ARTWORKS) {
      return EDO_ASCII_ARTWORKS[raw as EdoArtId].coverAsciiUrl;
    }
    return null;
  }

  $effect(() => {
    const src = resolveSafePhotoSrc(attachment.blob_ref);
    const currentStyle = style;
    const canvas = canvasEl;
    if (!src || !canvas) return;

    let cancelled = false;
    const img = new Image();
    img.onload = () => {
      if (!cancelled && canvasEl) {
        renderStyledPhotoToCanvas(canvasEl, img, currentStyle);
      }
    };
    img.src = src;

    return () => {
      cancelled = true;
    };
  });
</script>

<figure class={['photo-memory-card', style]}>
  {#if style === 'polaroid'}
    <span class="washi-tape left" aria-hidden="true"></span>
    <span class="washi-tape right" aria-hidden="true"></span>
  {/if}

  <div class="photo-toolbar">
    <button
      type="button"
      class="pt-btn"
      onclick={() => onCycleStyle(attachment, nextPhotoStyle(style))}
      title="Switch between High-Render ASCII, Washi Polaroid, and Sumi Ink Wash"
    >
      {PHOTO_STYLE_META[style].short} ↻
    </button>
    <button
      type="button"
      class="pt-btn"
      onclick={() => onPreview(attachment)}
      aria-label="Zoom photo memory"
      title="View original photo"
    >
      ⤢
    </button>
    <button
      type="button"
      class="pt-btn rm"
      onclick={() => onDelete(attachment.id)}
      aria-label="Remove photo memory"
      title="Remove photo"
    >
      ×
    </button>
  </div>

  <button
    type="button"
    class="photo-frame-btn"
    onclick={() => onPreview(attachment)}
    aria-label={`Open ${attachment.title || 'photo memory'}`}
  >
    <canvas bind:this={canvasEl} class={['photo-canvas', style]}></canvas>
  </button>

  {#if attachment.title && style !== 'ink_wash'}
    <figcaption>{attachment.title}</figcaption>
  {/if}
</figure>

<style>
  .photo-memory-card {
    position: relative;
    margin: 6px 0;
    display: inline-flex;
    flex-direction: column;
    align-items: center;
    max-width: 100%;
    transition: transform 0.16s ease;
  }

  /* Shiori High-Render Colored ASCII Dark Sumi Plate (Okami x Eastward pixel bevel!) */
  .photo-memory-card.ascii {
    background: #14121a;
    border: 2px solid #171210;
    outline: 1px solid rgba(214, 174, 108, 0.48);
    outline-offset: -4px;
    padding: 6px 6px 8px;
    box-shadow:
      4px 4px 0 rgba(18, 12, 8, 0.34),
      0 10px 22px rgba(14, 9, 5, 0.24);
  }

  /* Analog Washi-Taped Polaroid */
  .photo-memory-card.polaroid {
    background: #f9f4e8;
    border: 2px solid #2b2017;
    padding: 7px 7px 14px;
    box-shadow:
      4px 4px 0 rgba(28, 18, 10, 0.26),
      0 10px 18px rgba(24, 16, 10, 0.18);
    transform: rotate(-0.6deg);
  }

  .photo-memory-card.polaroid:hover {
    transform: rotate(0deg) translateY(-2px);
  }

  /* Feathered Transparent Sumi Ink Wash directly on paper */
  .photo-memory-card.ink_wash {
    background: transparent;
    padding: 2px 4px;
  }

  .washi-tape {
    position: absolute;
    top: -8px;
    width: 34px;
    height: 12px;
    background: rgba(214, 184, 128, 0.78);
    border: 1px solid rgba(116, 86, 46, 0.34);
    pointer-events: none;
    z-index: 2;
  }

  .washi-tape.left { left: 12px; transform: rotate(-11deg); }
  .washi-tape.right { right: 12px; transform: rotate(9deg); }

  .photo-toolbar {
    position: absolute;
    top: 8px;
    right: 8px;
    z-index: 4;
    display: flex;
    gap: 3px;
    opacity: 0;
    transition: opacity 0.14s ease;
  }

  .photo-memory-card:hover .photo-toolbar,
  .photo-memory-card:focus-within .photo-toolbar {
    opacity: 1;
  }

  .pt-btn {
    background: rgba(22, 17, 14, 0.9);
    color: #f6ead4;
    border: 1.5px solid rgba(224, 188, 122, 0.56);
    padding: 2px 6px;
    font-family: var(--font-mono);
    font-size: 0.58rem;
    cursor: pointer;
  }

  .pt-btn:hover { background: #a83226; border-color: #f8e5c4; }
  .pt-btn.rm:hover { background: #b42d22; }

  .photo-frame-btn {
    background: none;
    border: none;
    padding: 0;
    cursor: zoom-in;
    display: block;
    max-width: 100%;
  }

  .photo-canvas {
    display: block;
    max-width: 100%;
    max-height: 196px;
    width: auto !important;
    height: auto !important;
    object-fit: contain;
  }

  figcaption {
    margin-top: 6px;
    font-family: var(--font-mono);
    font-size: 0.62rem;
    letter-spacing: 0.04em;
    max-width: 280px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .photo-memory-card.ascii figcaption { color: #d7c39c; }
  .photo-memory-card.polaroid figcaption { color: #4c3b2c; font-family: var(--font-brush); font-size: 0.74rem; }
</style>
