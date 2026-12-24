<script lang="ts">
  import type { Book, SumiSceneKind } from '../lib/bridge';
  import { BOOK_THEMES, COVER_FABRICS } from '../lib/themes';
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
</script>

<div class="cover-stage">
  <div class={['book-shell', opening && 'opening']}>
    <!-- Underlying inner Washi page revealed as the silk cover swings open -->
    <div
      class="inner-endpaper"
      style="background: linear-gradient(135deg, {palette.paperBase}, {palette.paperEdge}); color: {palette.inkPrimary};"
      aria-hidden="true"
    >
      <div class="endpaper-watermark">
        <span class="kanji-mark">{book.seal_inscription}</span>
        <span class="endpaper-note">Opening volume...</span>
      </div>
    </div>

    <!-- Physical Fukurotoji Silk-Bound Front Cover -->
    <article
      class={['silk-cover', opening && 'opening']}
      style="--fabric-base: {fabric.base}; --fabric-accent: {fabric.accent}; --fabric-stitch: {fabric.stitch}; --fabric-border: {fabric.border};"
      aria-label="SUTRA Journal Cover"
    >
      <!-- Top subtle drag & window bar -->
      <div class="cover-top-strip" data-tauri-drag-region>
        <button
          type="button"
          class="engraved-btn"
          onclick={onOpenShelf}
          title="Return to Wooden Bookshelf"
        >
          書架 Shelf
        </button>
        <div class="win-controls">
          <button type="button" class="win-glyph" onclick={onMinimize} aria-label="Minimize window">
            ─
          </button>
          <button type="button" class="win-glyph" onclick={onClose} aria-label="Close window">
            ×
          </button>
        </div>
      </div>

      <!-- Authentic four-hole Edo stab-binding spine (Yotsume-toji) -->
      <div class="yotsume-spine" data-tauri-drag-region aria-hidden="true">
        <span class="corner-wrap top"></span>
        <div class="stitch-node"></div>
        <div class="stitch-node"></div>
        <div class="stitch-node"></div>
        <div class="stitch-node"></div>
        <span class="corner-wrap bottom"></span>
      </div>

      <!-- Main woven cloth cover face -->
      <div class="cover-body">
        <div class="cover-header-row">
          <span class="volume-badge">{palette.kanji} · {palette.name}</span>
          <div class="hanko-seal" title="Book Seal">{book.seal_inscription}</div>
        </div>

        <!-- Classical Daisen Washi Title Plaque -->
        <button
          type="button"
          class="daisen-plaque"
          onclick={onOpen}
          aria-label={`Open ${book.title}`}
        >
          <span class="daisen-kicker">SUTRA · सूत्र</span>
          <h1>{book.title}</h1>
          {#if book.subtitle}
            <p class="daisen-sub">{book.subtitle}</p>
          {/if}
        </button>

        <!-- Live High-Render Sumi-e ASCII Cover Engraving -->
        <div class="cover-ascii-box">
          <SumiAsciiCanvas
            scene={coverScene}
            theme={book.theme}
            cols={42}
            rows={10}
            intensity={0.74}
            onDarkCover={true}
            fps={8}
            ariaLabel="Sumi-e cover ASCII engraving"
          />
        </div>

        <footer class="cover-footer">
          <span class="entry-count">{entryCount} {entryCount === 1 ? 'spread' : 'spreads'} inked</span>
          <button type="button" class="unclasp-cta" onclick={onOpen}>
            Unclasp &amp; Open →
          </button>
        </footer>
      </div>

      <!-- Physical bone/brass clasp on the right fore-edge -->
      <button
        type="button"
        class="kohaze-clasp"
        onclick={onOpen}
        aria-label="Unclasp book cover"
        title="Click to unclasp and open book"
      >
        <span class="clasp-pin"></span>
      </button>

      <!-- Subtle stacked Washi page thickness on right fore-edge -->
      <div class="fore-edge-pages" aria-hidden="true"></div>
    </article>
  </div>
</div>

<style>
  .cover-stage {
    width: 100%;
    height: 100%;
    display: grid;
    place-items: center;
    padding: 28px;
    perspective: 1800px;
  }

  .book-shell {
    position: relative;
    width: min(468px, 100%);
    height: min(636px, 100%);
    transform-style: preserve-3d;
  }

  .inner-endpaper {
    position: absolute;
    inset: 4px 2px 4px 12px;
    border-radius: 3px 12px 12px 3px;
    box-shadow: inset 18px 0 34px rgba(0, 0, 0, 0.25);
    display: grid;
    place-items: center;
  }

  .endpaper-watermark {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 12px;
    opacity: 0.65;
  }

  .kanji-mark {
    font-size: 2.6rem;
    border: 2px solid #b5322a;
    color: #b5322a;
    padding: 8px 16px;
    border-radius: 3px;
  }

  .endpaper-note {
    font-size: 0.85rem;
    letter-spacing: 0.14em;
    text-transform: uppercase;
  }

  .silk-cover {
    position: relative;
    width: 100%;
    height: 100%;
    display: grid;
    grid-template-columns: 50px 1fr;
    background:
      repeating-linear-gradient(
        0deg,
        rgba(255, 255, 255, 0.022) 0px,
        rgba(255, 255, 255, 0.022) 1px,
        transparent 1px,
        transparent 4px
      ),
      repeating-linear-gradient(
        90deg,
        rgba(0, 0, 0, 0.08) 0px,
        rgba(0, 0, 0, 0.08) 1px,
        transparent 1px,
        transparent 5px
      ),
      linear-gradient(155deg, var(--fabric-base) 0%, var(--fabric-accent) 100%);
    border-radius: 4px 14px 14px 4px;
    box-shadow:
      0 26px 56px rgba(8, 6, 4, 0.56),
      6px 8px 0 -2px #dfd0b8,
      10px 11px 0 -3px #c6b599,
      inset 0 0 0 1px var(--fabric-border);
    transform-origin: left center;
    transition:
      transform 0.65s cubic-bezier(0.24, 0.82, 0.28, 1),
      box-shadow 0.65s ease;
    backface-visibility: hidden;
  }

  .silk-cover.opening {
    transform: rotateY(-148deg);
    box-shadow: -28px 24px 60px rgba(0, 0, 0, 0.45);
  }

  .cover-top-strip {
    position: absolute;
    top: 12px;
    left: 62px;
    right: 16px;
    display: flex;
    justify-content: space-between;
    align-items: center;
    z-index: 4;
  }

  .engraved-btn {
    background: rgba(255, 255, 255, 0.06);
    border: 1px solid var(--fabric-border);
    color: rgba(245, 237, 224, 0.86);
    font-family: var(--font-serif);
    font-size: 0.76rem;
    letter-spacing: 0.08em;
    padding: 4px 10px;
    border-radius: 3px;
    cursor: pointer;
    transition: background 0.18s ease, transform 0.18s ease;
  }

  .engraved-btn:hover {
    background: rgba(255, 255, 255, 0.14);
    transform: translateY(-1px);
  }

  .win-controls {
    display: flex;
    gap: 6px;
  }

  .win-glyph {
    width: 24px;
    height: 24px;
    border-radius: 3px;
    border: 1px solid rgba(245, 237, 224, 0.18);
    background: rgba(0, 0, 0, 0.22);
    color: rgba(245, 237, 224, 0.78);
    cursor: pointer;
    font-size: 0.85rem;
    line-height: 1;
    display: grid;
    place-items: center;
  }

  .win-glyph:hover {
    background: rgba(181, 50, 42, 0.75);
    color: #fff;
  }

  .yotsume-spine {
    position: relative;
    background: linear-gradient(90deg, rgba(0, 0, 0, 0.45), rgba(0, 0, 0, 0.12) 72%, rgba(0, 0, 0, 0.32));
    border-right: 1px solid var(--fabric-border);
    display: flex;
    flex-direction: column;
    justify-content: space-evenly;
    align-items: center;
    padding: 58px 0;
  }

  .yotsume-spine::before {
    content: '';
    position: absolute;
    top: 44px;
    bottom: 44px;
    left: 28px;
    width: 2px;
    background: var(--fabric-stitch);
    opacity: 0.65;
  }

  .stitch-node {
    position: relative;
    width: 28px;
    height: 3px;
    margin-left: -10px;
    background: var(--fabric-stitch);
    box-shadow: 0 1px 4px rgba(0, 0, 0, 0.6);
    border-radius: 1px;
  }

  .stitch-node::after {
    content: '';
    position: absolute;
    right: -3px;
    top: -2px;
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: #14110f;
    border: 1.5px solid var(--fabric-stitch);
  }

  .corner-wrap {
    position: absolute;
    left: 0;
    width: 30px;
    height: 3px;
    background: var(--fabric-stitch);
    opacity: 0.72;
  }

  .corner-wrap.top {
    top: 44px;
  }

  .corner-wrap.bottom {
    bottom: 44px;
  }

  .cover-body {
    padding: 54px 30px 26px;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    gap: 16px;
    color: #f4ece0;
  }

  .cover-header-row {
    display: flex;
    justify-content: space-between;
    align-items: center;
  }

  .volume-badge {
    font-family: var(--font-mono);
    font-size: 0.7rem;
    letter-spacing: 0.1em;
    color: rgba(244, 236, 224, 0.68);
    text-transform: uppercase;
  }

  .hanko-seal {
    width: 44px;
    height: 44px;
    border: 2px solid #c94037;
    color: #de534a;
    background: rgba(181, 50, 42, 0.16);
    border-radius: 3px;
    display: grid;
    place-items: center;
    font-size: 1.3rem;
    font-weight: 700;
    box-shadow: inset 0 0 8px rgba(181, 50, 42, 0.25);
    transform: rotate(-3deg);
  }

  .daisen-plaque {
    appearance: none;
    width: 100%;
    padding: 20px 22px;
    background: linear-gradient(160deg, #f7f0e4 0%, #eadcc4 100%);
    color: #1e1915;
    border: 1px solid #d4c1a0;
    outline: 1px solid rgba(30, 25, 21, 0.18);
    outline-offset: -6px;
    box-shadow: 0 12px 26px rgba(0, 0, 0, 0.32);
    text-align: center;
    cursor: pointer;
    transition: transform 0.2s ease, box-shadow 0.2s ease;
  }

  .daisen-plaque:hover {
    transform: translateY(-2px);
    box-shadow: 0 16px 32px rgba(0, 0, 0, 0.38);
  }

  .daisen-kicker {
    display: block;
    font-family: var(--font-mono);
    font-size: 0.66rem;
    letter-spacing: 0.26em;
    color: #8b332b;
    margin-bottom: 6px;
  }

  h1 {
    margin: 0;
    font-family: var(--font-serif);
    font-size: 1.65rem;
    letter-spacing: 0.06em;
    font-weight: 600;
  }

  .daisen-sub {
    margin: 6px 0 0;
    font-size: 0.84rem;
    color: #5f5245;
    font-style: italic;
  }

  .cover-ascii-box {
    height: 175px;
    border: 1px solid rgba(201, 163, 93, 0.22);
    border-radius: 4px;
    background: rgba(10, 9, 8, 0.36);
    padding: 8px;
    box-shadow: inset 0 0 22px rgba(0, 0, 0, 0.35);
  }

  .cover-footer {
    display: flex;
    justify-content: space-between;
    align-items: center;
    border-top: 1px solid rgba(201, 163, 93, 0.22);
    padding-top: 14px;
  }

  .entry-count {
    font-family: var(--font-mono);
    font-size: 0.72rem;
    color: rgba(244, 236, 224, 0.66);
  }

  .unclasp-cta {
    background: linear-gradient(180deg, #b5322a, #92231c);
    color: #fdf8f0;
    border: 1px solid rgba(255, 220, 175, 0.34);
    border-radius: 3px;
    padding: 7px 14px;
    font-family: var(--font-serif);
    font-size: 0.84rem;
    letter-spacing: 0.04em;
    cursor: pointer;
    box-shadow: 0 6px 16px rgba(0, 0, 0, 0.35);
    transition: transform 0.16s ease, filter 0.16s ease;
  }

  .unclasp-cta:hover {
    transform: translateY(-1px);
    filter: brightness(1.08);
  }

  .kohaze-clasp {
    position: absolute;
    right: -12px;
    top: 50%;
    transform: translateY(-50%);
    width: 24px;
    height: 76px;
    background: linear-gradient(90deg, #e7dac0, #c8b28a);
    border: 1px solid #7d6746;
    border-radius: 4px 8px 8px 4px;
    box-shadow: 3px 4px 12px rgba(0, 0, 0, 0.45);
    cursor: pointer;
    display: grid;
    place-items: center;
    transition: transform 0.18s ease;
  }

  .kohaze-clasp:hover {
    transform: translateY(-50%) translateX(2px);
  }

  .clasp-pin {
    width: 4px;
    height: 36px;
    border-radius: 2px;
    background: #8f3128;
  }

  .fore-edge-pages {
    position: absolute;
    top: 10px;
    bottom: 10px;
    right: -5px;
    width: 5px;
    background: repeating-linear-gradient(
      90deg,
      #e6d8c0 0px,
      #d1bf9e 1px,
      #f2e8d6 2px
    );
    border-radius: 0 3px 3px 0;
    pointer-events: none;
  }
</style>
