<script lang="ts">
  import type { Book, SumiSceneKind } from '../lib/bridge';
  import { getAsanohaSilkPattern, getWashiPaperTexture } from '../lib/edoMaterials';
  import { BOOK_THEMES, COVER_FABRICS } from '../lib/themes';
  import HankoSeal from './HankoSeal.svelte';
  import SumiAsciiCanvas from './SumiAsciiCanvas.svelte';

  interface Props {
    book: Book;
    entryCount: number;
    coverScene: SumiSceneKind;
    opening: boolean;
    onOpen: () => void;
    onOpenShelf: () => void;
    onMinimize: () => void;
    onClose: () => void;
  }

  let {
    book,
    entryCount,
    coverScene,
    opening,
    onOpen,
    onOpenShelf,
    onMinimize,
    onClose,
  }: Props = $props();

  const fabric = $derived(COVER_FABRICS[book.cover_fabric]);
  const palette = $derived(BOOK_THEMES[book.theme]);
  const brocadePattern = $derived(getAsanohaSilkPattern(fabric.border));
  const washiTex = $derived(getWashiPaperTexture(palette.isDark));
</script>

<div class="cover-stage">
  <div class={['volume-3d', opening && 'opening']}>
    <!-- 3D Stacked Washi Page Block (Right & Bottom Thickness) -->
    <div class="paper-block-right" aria-hidden="true"></div>
    <div class="paper-block-bottom" aria-hidden="true"></div>

    <!-- Inner Washi Endpaper revealed as the sculpted silk cover hinges open -->
    <div
      class="inner-endpaper"
      style="background-color: {palette.paperBase}; background-image: url('{washiTex}'); color: {palette.inkPrimary};"
      aria-hidden="true"
    >
      <div class="endpaper-frame">
        <HankoSeal glyph={book.seal_inscription} size={58} title="Volume Endpaper Seal" />
        <p class="endpaper-verse">सूत्र · Unfolding the pages...</p>
      </div>
    </div>

    <!-- Sculpted Fukurotoji / Xianzhuang Silk-Bound Front Cover -->
    <article
      class={['wahon-cover', opening && 'opening']}
      style="
        --fabric-base: {fabric.base};
        --fabric-accent: {fabric.accent};
        --fabric-stitch: {fabric.stitch};
        --fabric-border: {fabric.border};
        --brocade-url: {brocadePattern};
      "
      aria-label="SUTRA Journal Cover"
    >
      <!-- Whisper-quiet hover controls embedded along top rim (drag region) -->
      <div class="whisper-rim" data-tauri-drag-region>
        <button
          type="button"
          class="rim-glyph shelf-link"
          onclick={onOpenShelf}
          title="Return to Wooden Bookshelf"
        >
          書架 Shelf
        </button>
        <div class="rim-win">
          <button type="button" class="rim-glyph" onclick={onMinimize} aria-label="Minimize window">
            ─
          </button>
          <button type="button" class="rim-glyph" onclick={onClose} aria-label="Close window">
            ×
          </button>
        </div>
      </div>

      <!-- Embossed Corner Cloth Guards (Kadogire) -->
      <span class="kadogire top-left" aria-hidden="true"></span>
      <span class="kadogire bottom-left" aria-hidden="true"></span>

      <!-- Sculpted 4-Hole Yotsume-toji Braided Silk Stab Binding (SVG with recessed eyelets & 3D cord shading) -->
      <div class="stab-binding" data-tauri-drag-region aria-hidden="true">
        <svg class="binding-svg" viewBox="0 0 68 640" preserveAspectRatio="none">
          <defs>
            <linearGradient id="cordGradH" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#f7e5bc" />
              <stop offset="48%" stop-color={fabric.stitch} />
              <stop offset="100%" stop-color="#694d22" />
            </linearGradient>
            <linearGradient id="cordGradV" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stop-color="#f5e1b4" />
              <stop offset="50%" stop-color={fabric.stitch} />
              <stop offset="100%" stop-color="#6b4e23" />
            </linearGradient>
            <filter id="cordShadow" x="-20%" y="-20%" width="150%" height="150%">
              <feDropShadow dx="1.5" dy="2" stdDeviation="1.8" flood-color="#000" flood-opacity="0.7" />
            </filter>
          </defs>

          <!-- Recessed fold crease along the book hinge -->
          <line x1="60" y1="0" x2="60" y2="640" stroke="rgba(0,0,0,0.65)" stroke-width="2.5" />
          <line x1="62" y1="0" x2="62" y2="640" stroke="rgba(255,240,210,0.12)" stroke-width="1" />

          <!-- Continuous vertical braided silk spine thread -->
          <rect x="42" y="18" width="5.2" height="604" rx="2.6" fill="url(#cordGradV)" filter="url(#cordShadow)" />

          <!-- Top & Bottom Headcap Spine Wraps -->
          <rect x="0" y="18" width="46" height="5.2" rx="2" fill="url(#cordGradH)" filter="url(#cordShadow)" />
          <rect x="0" y="616.8" width="46" height="5.2" rx="2" fill="url(#cordGradH)" filter="url(#cordShadow)" />

          <!-- Four Recessed Punched Needle Eyelets + Braided Horizontal Cord Loops -->
          {#each [128, 256, 384, 512] as y (y)}
            <circle cx="44.6" cy={y} r="7.5" fill="rgba(0,0,0,0.75)" />
            <circle cx="44.6" cy={y} r="5.4" fill="#0d0a08" stroke="rgba(255,230,190,0.15)" stroke-width="0.9" />
            <rect x="0" y={y - 2.8} width="46" height="5.6" rx="2.5" fill="url(#cordGradH)" filter="url(#cordShadow)" />
            <line x1="4" y1={y - 1.2} x2="41" y2={y - 1.2} stroke="rgba(255,250,235,0.4)" stroke-width="0.8" stroke-dasharray="3 3" />
          {/each}
        </svg>
      </div>

      <!-- Main Woven Brocade Cover Composition -->
      <div class="cover-face">
        <!-- Upper row: Traditional Washi Daisen Title Slip + Hand-Carved Hanko -->
        <div class="cover-upper">
          <button
            type="button"
            class="daisen-slip"
            onclick={onOpen}
            aria-label={`Open ${book.title}`}
          >
            <span class="daisen-inner">
              <span class="daisen-sutra">SUTRA · सूत्र</span>
              <h1>{book.title}</h1>
              {#if book.subtitle}
                <p>{book.subtitle}</p>
              {/if}
            </span>
          </button>

          <div class="upper-right-mark">
            <HankoSeal glyph={book.seal_inscription} size={50} title="Book Seal" filled={true} />
            <span class="paper-edition">{palette.kanji} · {entryCount} {entryCount === 1 ? 'folio' : 'folios'}</span>
          </div>
        </div>

        <!-- Centerpiece: Recessed High-Render 60fps WebGL2 Sumi-e ASCII Engraving Plate -->
        <button
          type="button"
          class="engraving-plate"
          onclick={onOpen}
          aria-label="Open book from Sumi-e cover engraving"
        >
          <div class="plate-mat">
            <SumiAsciiCanvas
              scene={coverScene}
              theme={book.theme}
              intensity={0.76}
              onDarkCover={true}
              densityScale={1.08}
              ariaLabel="Sumi-e cover ASCII engraving"
            />
          </div>
          <span class="plate-hint">Unclasp or click cover to open</span>
        </button>
      </div>

      <!-- Sculpted Carved Bone Kohaze Toggle Clasp + Braided Crimson Cord Loop -->
      <button
        type="button"
        class="kohaze-assembly"
        onclick={onOpen}
        aria-label="Unclasp & Open"
        title="Unclasp ivory toggle to open volume"
      >
        <span class="cord-loop" aria-hidden="true"></span>
        <span class="ivory-toggle" aria-hidden="true">
          <span class="toggle-notch"></span>
        </span>
      </button>
    </article>
  </div>
</div>

<style>
  .cover-stage {
    width: 100%;
    height: 100%;
    display: grid;
    place-items: center;
    padding: 26px 34px 32px 26px;
    perspective: 2200px;
  }

  .volume-3d {
    position: relative;
    width: min(492px, 100%);
    height: min(650px, 100%);
    transform-style: preserve-3d;
  }

  /* 3D Stacked Paper Thickness on Right & Bottom Edges */
  .paper-block-right {
    position: absolute;
    top: 10px;
    bottom: 6px;
    right: -11px;
    width: 12px;
    background: repeating-linear-gradient(
      90deg,
      #c6b599 0px,
      #ece0cb 1.5px,
      #d6c4a6 2.5px,
      #f5ebd9 4px
    );
    border-radius: 0 4px 4px 0;
    box-shadow:
      inset 2px 0 5px rgba(0, 0, 0, 0.35),
      4px 6px 14px rgba(0, 0, 0, 0.48);
  }

  .paper-block-bottom {
    position: absolute;
    left: 14px;
    right: -9px;
    bottom: -10px;
    height: 11px;
    background: repeating-linear-gradient(
      180deg,
      #c9b89b 0px,
      #efe3ce 2px,
      #d5c3a4 3.5px
    );
    border-radius: 0 0 6px 3px;
    box-shadow:
      inset 0 2px 4px rgba(0, 0, 0, 0.38),
      0 14px 26px rgba(0, 0, 0, 0.58);
  }

  .inner-endpaper {
    position: absolute;
    inset: 4px 0 2px 10px;
    border-radius: 3px 10px 10px 3px;
    box-shadow:
      inset 24px 0 44px rgba(0, 0, 0, 0.32),
      0 22px 48px rgba(0, 0, 0, 0.55);
    display: grid;
    place-items: center;
  }

  .endpaper-frame {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 14px;
    opacity: 0.78;
  }

  .endpaper-verse {
    margin: 0;
    font-size: 0.84rem;
    letter-spacing: 0.16em;
    font-style: italic;
  }

  .wahon-cover {
    position: relative;
    width: 100%;
    height: 100%;
    display: grid;
    grid-template-columns: 68px 1fr;
    background-color: var(--fabric-base);
    background-image:
      radial-gradient(ellipse at 28% 18%, rgba(255, 240, 210, 0.11), transparent 56%),
      linear-gradient(108deg, rgba(255, 255, 255, 0.06) 0%, transparent 32%, rgba(0, 0, 0, 0.32) 100%),
      var(--brocade-url),
      linear-gradient(160deg, var(--fabric-base) 0%, var(--fabric-accent) 100%);
    border-radius: 5px 11px 11px 5px;
    box-shadow:
      0 30px 68px rgba(5, 3, 2, 0.72),
      inset 2px 2px 1px rgba(255, 240, 215, 0.14),
      inset -3px -3px 6px rgba(0, 0, 0, 0.48),
      inset 0 0 0 1px var(--fabric-border);
    transform-origin: left center;
    transition:
      transform 0.72s cubic-bezier(0.22, 0.84, 0.28, 1),
      box-shadow 0.72s ease;
    backface-visibility: hidden;
  }

  .wahon-cover.opening {
    transform: rotateY(-152deg);
    box-shadow: -34px 28px 66px rgba(0, 0, 0, 0.55);
  }

  .whisper-rim {
    position: absolute;
    top: 10px;
    left: 78px;
    right: 14px;
    display: flex;
    justify-content: space-between;
    align-items: center;
    z-index: 6;
    opacity: 0.58;
    transition: opacity 0.2s ease;
  }

  .wahon-cover:hover .whisper-rim {
    opacity: 1;
  }

  .rim-win {
    display: flex;
    gap: 5px;
  }

  .rim-glyph {
    background: rgba(12, 9, 7, 0.36);
    border: 1px solid rgba(226, 198, 146, 0.24);
    color: rgba(246, 238, 224, 0.88);
    font-family: var(--font-serif);
    font-size: 0.72rem;
    padding: 3px 8px;
    border-radius: 2px;
    cursor: pointer;
    transition: background 0.16s ease, border-color 0.16s ease;
  }

  .rim-glyph:hover {
    background: rgba(181, 50, 42, 0.82);
    border-color: rgba(255, 220, 185, 0.5);
  }

  /* Woven cloth corner reinforcements (Kadogire) */
  .kadogire {
    position: absolute;
    left: 0;
    width: 30px;
    height: 30px;
    background: rgba(0, 0, 0, 0.34);
    border-right: 1px solid var(--fabric-border);
    pointer-events: none;
    z-index: 2;
  }

  .kadogire.top-left {
    top: 0;
    border-bottom: 1px solid var(--fabric-border);
    border-top-left-radius: 5px;
  }

  .kadogire.bottom-left {
    bottom: 0;
    border-top: 1px solid var(--fabric-border);
    border-bottom-left-radius: 5px;
  }

  .stab-binding {
    position: relative;
    height: 100%;
    background: linear-gradient(90deg, rgba(0, 0, 0, 0.45), rgba(0, 0, 0, 0.12) 65%, rgba(0, 0, 0, 0.34));
    z-index: 3;
  }

  .binding-svg {
    display: block;
    width: 100%;
    height: 100%;
  }

  .cover-face {
    padding: 46px 26px 24px 20px;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    gap: 18px;
    min-width: 0;
  }

  .cover-upper {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    gap: 14px;
  }

  /* Traditional Washi Paper Daisen Title Slip */
  .daisen-slip {
    appearance: none;
    flex: 1;
    text-align: left;
    padding: 5px;
    background: linear-gradient(155deg, #f8f1e4 0%, #e7d6b9 100%);
    border: 1px solid #cdb894;
    box-shadow:
      0 10px 24px rgba(0, 0, 0, 0.42),
      inset 0 1px 0 rgba(255, 255, 255, 0.7);
    cursor: pointer;
    transition: transform 0.22s ease, box-shadow 0.22s ease;
  }

  .daisen-slip:hover {
    transform: translateY(-2px);
    box-shadow: 0 14px 30px rgba(0, 0, 0, 0.5);
  }

  .daisen-inner {
    display: block;
    padding: 13px 15px;
    border: 1.5px solid #2b221a;
    outline: 1px solid rgba(181, 50, 42, 0.45);
    outline-offset: -4px;
    color: #1c1713;
  }

  .daisen-sutra {
    display: block;
    font-family: var(--font-mono);
    font-size: 0.62rem;
    letter-spacing: 0.24em;
    color: #9e2d26;
    margin-bottom: 5px;
  }

  h1 {
    margin: 0;
    font-size: 1.48rem;
    line-height: 1.18;
    font-weight: 700;
    letter-spacing: 0.03em;
  }

  .daisen-inner p {
    margin: 5px 0 0;
    font-size: 0.8rem;
    color: #5b4d3f;
    font-style: italic;
  }

  .upper-right-mark {
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    gap: 8px;
  }

  .paper-edition {
    font-family: var(--font-mono);
    font-size: 0.63rem;
    letter-spacing: 0.08em;
    color: rgba(245, 236, 220, 0.62);
    text-align: right;
  }

  /* Recessed High-Render GPU Sumi-e ASCII Woodblock Plate */
  .engraving-plate {
    appearance: none;
    position: relative;
    flex: 1;
    min-height: 290px;
    width: 100%;
    padding: 7px;
    background: linear-gradient(145deg, rgba(10, 8, 7, 0.88), rgba(22, 18, 15, 0.92));
    border: 1px solid rgba(206, 171, 108, 0.42);
    border-radius: 3px;
    box-shadow:
      inset 0 3px 14px rgba(0, 0, 0, 0.82),
      0 2px 0 rgba(255, 240, 210, 0.08);
    cursor: pointer;
    display: flex;
    flex-direction: column;
    overflow: hidden;
    transition: border-color 0.2s ease, transform 0.22s ease;
  }

  .engraving-plate:hover {
    border-color: rgba(236, 198, 128, 0.72);
    transform: translateY(-1px);
  }

  .plate-mat {
    flex: 1;
    width: 100%;
    border: 1px solid rgba(206, 171, 108, 0.22);
    overflow: hidden;
  }

  .plate-hint {
    position: absolute;
    bottom: 11px;
    right: 14px;
    font-family: var(--font-mono);
    font-size: 0.64rem;
    letter-spacing: 0.12em;
    color: rgba(242, 225, 194, 0.62);
    background: rgba(14, 11, 9, 0.72);
    padding: 3px 8px;
    border-radius: 2px;
    border: 1px solid rgba(206, 171, 108, 0.25);
  }

  /* Sculpted Ivory Kohaze Toggle Clasp + Crimson Silk Cord */
  .kohaze-assembly {
    position: absolute;
    right: -19px;
    top: 50%;
    transform: translateY(-50%);
    width: 34px;
    height: 106px;
    background: transparent;
    border: none;
    padding: 0;
    cursor: pointer;
    display: flex;
    align-items: center;
    justify-content: center;
    z-index: 8;
    transition: transform 0.2s ease;
  }

  .kohaze-assembly:hover {
    transform: translateY(-50%) translateX(3px);
  }

  .cord-loop {
    position: absolute;
    left: 2px;
    width: 18px;
    height: 16px;
    border: 3px solid #a82d25;
    border-left: none;
    border-radius: 0 9px 9px 0;
    box-shadow: 0 2px 5px rgba(0, 0, 0, 0.55);
  }

  .ivory-toggle {
    position: relative;
    margin-left: 10px;
    width: 15px;
    height: 82px;
    border-radius: 8px;
    background: linear-gradient(90deg, #f6ebd6 0%, #e1cfa9 52%, #b0986c 100%);
    border: 1px solid #75603e;
    box-shadow:
      3px 6px 14px rgba(0, 0, 0, 0.56),
      inset 1px 0 1px rgba(255, 255, 255, 0.85);
    display: grid;
    place-items: center;
  }

  .toggle-notch {
    width: 100%;
    height: 10px;
    background: linear-gradient(90deg, #98261f, #c93d33, #7a1c16);
    box-shadow: inset 0 1px 2px rgba(0, 0, 0, 0.45);
  }
</style>
