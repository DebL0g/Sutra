<script lang="ts">
  import type { Book, SumiSceneKind } from '../lib/bridge';
  import { closeWindow, minimizeWindow, startDragWindow } from '../lib/bridge';
  import { playClaspSound } from '../lib/edoAudio';
  import type { AsciiRenderMode } from '../lib/gpuAsciiEngine';
  import { BOOK_THEMES, COVER_FABRICS, SCENE_CATALOG } from '../lib/themes';
  import HankoSeal from './HankoSeal.svelte';
  import SumiAsciiCanvas from './SumiAsciiCanvas.svelte';

  interface Props {
    book: Book;
    entryCount: number;
    coverScene: SumiSceneKind;
    asciiMode: AsciiRenderMode;
    opening: boolean;
    onOpen: () => void;
    onOpenShelf: () => void;
  }

  let {
    book,
    entryCount,
    coverScene,
    asciiMode,
    opening,
    onOpen,
    onOpenShelf,
  }: Props = $props();

  let unclasping = $state(false);

  const fabric = $derived(COVER_FABRICS[book.cover_fabric]);
  const palette = $derived(BOOK_THEMES[book.theme]);
  const sceneMeta = $derived(SCENE_CATALOG[coverScene]);
  const isAnimating = $derived(opening || unclasping);

  function triggerOpen() {
    if (opening || unclasping) return;
    playClaspSound();
    unclasping = true;
    setTimeout(() => {
      onOpen();
      setTimeout(() => {
        unclasping = false;
      }, 620);
    }, 130);
  }

  function handleDrag(e: PointerEvent) {
    if (e.button !== 0) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest('button')) return;
    void startDragWindow();
  }
</script>

<!-- Pure Book-Only Floating Stage (Zero square app chrome!) -->
<div class="floating-book-stage" role="presentation" onpointerdown={handleDrag}>
  <div class={['wahon-volume', opening && 'opening']}>
    <!-- Protruding Top Paper Bookmark Slip to jump to the Edo Shodana Bookshelf -->
    <button
      type="button"
      class="top-shelf-slip"
      onclick={onOpenShelf}
      aria-label="Library Shelf"
      title="Open Edo Shodana Bookshelf"
    >
      <span class="slip-kanji">書架</span>
      <span class="slip-text">Shelf</span>
    </button>

    <!-- Discreet Edo lacquer window controls tucked onto the upper-right book rim -->
    <div class="rim-controls" aria-label="Window controls">
      <button
        type="button"
        class="rim-dot drag"
        onpointerdown={(e) => {
          e.stopPropagation();
          void startDragWindow();
        }}
        title="Drag book across desktop"
        aria-label="Drag book"
      >
        ✥
      </button>
      <button
        type="button"
        class="rim-dot"
        onclick={() => void minimizeWindow()}
        title="Minimize book"
        aria-label="Minimize"
      >
        −
      </button>
      <button
        type="button"
        class="rim-dot close"
        onclick={() => void closeWindow()}
        title="Close SUTRA"
        aria-label="Close"
      >
        ×
      </button>
    </div>

    <!-- Authentic Multi-Leaf Fanned Fukurotoji Paper Stack (Right & Bottom Fore-Edges) -->
    <div class="fukurotoji-edge-right" aria-hidden="true"></div>
    <div class="fukurotoji-edge-bottom" aria-hidden="true"></div>

    <!-- Sunlit Cream Kozo Washi Endpaper revealed cleanly as the front cover unfolds in 3D -->
    <div
      class="washi-endpaper"
      style="background-color: {palette.paperBase}; color: {palette.inkPrimary};"
      aria-hidden="true"
    >
      <div class="endpaper-frame">
        <HankoSeal glyph={book.seal_inscription} size={58} title="Endpaper Seal" />
        <span class="endpaper-whisper">सूत्र · Unfolding Washi</span>
      </div>
    </div>

    <!-- Authentic Antique Edo Wahon Front Cover (Inspired by Ref #5 & #6) -->
    <article
      class={['wahon-cover', opening && 'opening', fabric.lightCover && 'light-cover']}
      style="
        --cover-tex: url('{fabric.textureUrl}');
        --cover-tint: {fabric.tintOverlay};
        --cover-base: {fabric.base};
        --thread-color: {fabric.stitch};
      "
      aria-label="SUTRA Journal Cover"
    >
      <!-- Delicate Authentic Thin-Thread Yotsume-toji Stab Stitching Along Left Spine (like Ref #6!) -->
      <svg class="delicate-yotsume" viewBox="0 0 46 640" preserveAspectRatio="none" aria-hidden="true">
        <!-- Subtle vertical folded hinge crease -->
        <line x1="36" y1="0" x2="36" y2="640" stroke="rgba(16, 12, 8, 0.28)" stroke-width="1.4" />
        <line x1="37.5" y1="0" x2="37.5" y2="640" stroke="rgba(255, 250, 238, 0.16)" stroke-width="0.9" />
        <!-- Crisp delicate vertical sewing thread line -->
        <line x1="25" y1="18" x2="25" y2="622" stroke={fabric.stitch} stroke-width="2.1" opacity="0.92" />
        <!-- Top & bottom corner-wrapped silk stitches -->
        <line x1="0" y1="18" x2="26" y2="18" stroke={fabric.stitch} stroke-width="2.1" opacity="0.92" />
        <line x1="0" y1="622" x2="26" y2="622" stroke={fabric.stitch} stroke-width="2.1" opacity="0.92" />
        <!-- Four authentic needle-hole stab ties wrapping tightly around the left edge -->
        {#each [128, 256, 384, 512] as y (y)}
          <line x1="0" y1={y + 1.4} x2="25" y2={y + 1.4} stroke="rgba(12, 8, 5, 0.42)" stroke-width="2.4" />
          <line x1="0" y1={y} x2="25.5" y2={y} stroke={fabric.stitch} stroke-width="2.2" stroke-linecap="round" />
          <circle cx="25" cy={y} r="2.2" fill="#18120d" />
        {/each}
      </svg>

      <!-- Authentic Edo Cover Composition: Vertical Top-Left Daisen Strip + Pasted Ezōshi Washi Plate -->
      <div class="cover-face">
        <!-- Top-Left Traditional Vertical/Tall Pasted Aged-Washi Daisen Title Slip (Ref #5 & #6) -->
        <div class="cover-header-band">
          <button
            type="button"
            class="daisen-strip"
            onclick={triggerOpen}
            aria-label={`Open ${book.title}`}
          >
            <span class="daisen-inner">
              <span class="daisen-kicker">SUTRA · 経</span>
              <h1>{book.title}</h1>
              {#if book.subtitle}
                <p>{book.subtitle}</p>
              {/if}
            </span>
          </button>

          <div class="cover-corner-stamp">
            <HankoSeal glyph={book.seal_inscription} size={46} title="Book Seal" filled={true} />
            <span class="folio-tag">{palette.kanji} · {entryCount} {entryCount === 1 ? 'folio' : 'folios'}</span>
          </div>
        </div>

        <!-- Pasted Cream Washi Ezōshi Woodblock Engraving Plate (Keeping our 60fps WebGL2 ASCII!) -->
        <button
          type="button"
          class="ezoshi-washi-plate"
          onclick={triggerOpen}
          aria-label="Open book from Sumi-e cover engraving"
        >
          <div class="ezoshi-kyokaku-frame">
            <SumiAsciiCanvas
              scene={coverScene}
              theme={book.theme}
              mode={asciiMode}
              intensity={0.82}
              densityScale={1.08}
              paused={isAnimating}
              ariaLabel="Sumi-e cover ASCII engraving"
            />
            <span class="ezoshi-tanzaku">{sceneMeta.kanji} · {sceneMeta.name}</span>
          </div>
        </button>

        <span class="cover-open-whisper">Click clasp or cover to unfold</span>
      </div>

      <!-- Sculpted Ivory Bone Kohaze Toggle Clasp + Crimson Silk Cord (Animates sliding out!) -->
      <button
        type="button"
        class={['kohaze-clasp', unclasping && 'unclasping']}
        onclick={triggerOpen}
        aria-label="Unclasp & Open"
        title="Unclasp ivory toggle to open volume"
      >
        <span class="crimson-cord" aria-hidden="true"></span>
        <span class="ivory-toggle" aria-hidden="true">
          <span class="toggle-band"></span>
        </span>
      </button>
    </article>
  </div>
</div>

<style>
  .floating-book-stage {
    position: relative;
    width: 100%;
    height: 100%;
    display: grid;
    place-items: center;
    padding: 34px 36px 26px 28px;
    perspective: 2200px;
  }

  .wahon-volume {
    position: relative;
    width: min(472px, 88vw);
    height: min(630px, 86vh);
    transform-style: preserve-3d;
    transition: transform 0.28s cubic-bezier(0.22, 0.85, 0.28, 1);
    will-change: transform;
  }

  .wahon-volume:hover:not(.opening) {
    transform: translate3d(0, -3px, 0);
  }

  /* Protruding Cream Washi Bookmark Slip at Top of Book (Zero square navbar!) */
  .top-shelf-slip {
    position: absolute;
    top: -28px;
    left: 62px;
    height: 34px;
    padding: 4px 14px 6px;
    background-color: #f4ecdc;
    background-image: url('/assets/materials/edo_washi_page.jpg');
    background-size: cover;
    border: 1px solid rgba(54, 42, 30, 0.38);
    border-bottom: none;
    border-radius: 3px 3px 0 0;
    color: #241c16;
    font-family: var(--font-serif);
    display: inline-flex;
    align-items: center;
    gap: 6px;
    cursor: pointer;
    box-shadow: 0 -4px 12px rgba(24, 18, 12, 0.16);
    transition: transform 0.18s cubic-bezier(0.22, 0.85, 0.28, 1);
    z-index: 1;
  }

  .top-shelf-slip:hover {
    transform: translate3d(0, -4px, 0);
  }

  .slip-kanji {
    color: #b53a2d;
    font-weight: 700;
    font-size: 0.84rem;
  }

  .slip-text {
    font-size: 0.72rem;
    letter-spacing: 0.06em;
  }

  /* Discreet Edo Wax/Lacquer Window Dots on Upper-Right Cover Rim */
  .rim-controls {
    position: absolute;
    top: -24px;
    right: 6px;
    display: flex;
    gap: 5px;
    z-index: 12;
  }

  .rim-dot {
    width: 22px;
    height: 22px;
    border-radius: 50%;
    border: 1px solid rgba(66, 50, 36, 0.34);
    background: rgba(245, 237, 224, 0.9);
    color: #3a2e24;
    font-size: 0.72rem;
    line-height: 1;
    display: grid;
    place-items: center;
    cursor: pointer;
    transition: background 0.14s ease, color 0.14s ease, transform 0.14s ease;
  }

  .rim-dot.drag {
    cursor: grab;
  }

  .rim-dot:hover {
    background: #2e4c54;
    color: #f6efe2;
    transform: translate3d(0, -1px, 0);
  }

  .rim-dot.close:hover {
    background: #b53a2d;
    color: #fff6eb;
  }

  /* Authentic Thin Fanned Fukurotoji Multi-Leaf Edges */
  .fukurotoji-edge-right {
    position: absolute;
    top: 7px;
    bottom: 5px;
    right: -11px;
    width: 12px;
    background: repeating-linear-gradient(
      90deg,
      #dfd4bf 0px,
      #f6efe2 1.6px,
      #cbbfa7 2.4px,
      #f2e9d8 4px
    );
    border-radius: 0 3px 3px 0;
    box-shadow:
      inset 2px 0 4px rgba(34, 24, 14, 0.22),
      6px 8px 16px rgba(20, 15, 10, 0.26);
  }

  .fukurotoji-edge-bottom {
    position: absolute;
    left: 12px;
    right: -9px;
    bottom: -10px;
    height: 11px;
    background: repeating-linear-gradient(
      180deg,
      #dfd4bf 0px,
      #f6efe2 2px,
      #c9bca4 3.2px
    );
    border-radius: 0 0 4px 2px;
    box-shadow:
      inset 0 2px 4px rgba(34, 24, 14, 0.22),
      0 14px 26px rgba(18, 13, 8, 0.34);
  }

  .washi-endpaper {
    position: absolute;
    inset: 3px 0 2px 6px;
    background-image: url('/assets/materials/edo_washi_page.jpg');
    background-size: cover;
    border-radius: 2px 6px 6px 2px;
    padding: 20px;
    display: flex;
    box-shadow:
      inset 20px 0 32px rgba(48, 34, 18, 0.18),
      0 18px 40px rgba(18, 13, 8, 0.34);
  }

  .endpaper-frame {
    flex: 1;
    border: 1.5px solid rgba(36, 28, 22, 0.55);
    outline: 1px solid rgba(36, 28, 22, 0.24);
    outline-offset: -4px;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 12px;
  }

  .endpaper-whisper {
    font-size: 0.82rem;
    font-style: italic;
    letter-spacing: 0.14em;
    opacity: 0.72;
  }

  .wahon-cover {
    position: relative;
    width: 100%;
    height: 100%;
    display: grid;
    grid-template-columns: 44px 1fr;
    background-color: var(--cover-base);
    background-image:
      linear-gradient(115deg, rgba(255, 250, 238, 0.1) 0%, transparent 45%, rgba(0, 0, 0, 0.2) 100%),
      linear-gradient(0deg, var(--cover-tint), var(--cover-tint)),
      var(--cover-tex);
    background-size: 100% 100%, 100% 100%, cover;
    border-radius: 2px 6px 6px 2px;
    box-shadow:
      0 20px 44px rgba(16, 12, 8, 0.42),
      inset 1px 1px 1px rgba(255, 250, 238, 0.22),
      inset -2px -2px 6px rgba(0, 0, 0, 0.24);
    transform-origin: left center;
    transform: translate3d(0, 0, 0) rotateY(0deg);
    transition: transform 0.54s cubic-bezier(0.22, 0.85, 0.28, 1);
    backface-visibility: hidden;
    will-change: transform;
  }

  .wahon-cover.opening {
    transform: translate3d(0, 0, 0) rotateY(-154deg);
  }

  .delicate-yotsume {
    width: 100%;
    height: 100%;
    display: block;
    background: linear-gradient(90deg, rgba(0, 0, 0, 0.18), transparent 72%, rgba(0, 0, 0, 0.08));
  }

  .cover-face {
    padding: 20px 22px 16px 14px;
    display: flex;
    flex-direction: column;
    gap: 14px;
    min-width: 0;
  }

  .cover-header-band {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    gap: 12px;
  }

  /* Traditional Pasted Aged-Washi Daisen Title Slip */
  .daisen-strip {
    appearance: none;
    flex: 1;
    text-align: left;
    padding: 4px;
    background-color: #f4ecdc;
    background-image: url('/assets/materials/edo_washi_page.jpg');
    background-size: cover;
    border: 1px solid rgba(56, 44, 32, 0.44);
    box-shadow: 0 5px 14px rgba(16, 11, 7, 0.28);
    cursor: pointer;
    transition: transform 0.18s ease;
  }

  .daisen-strip:hover {
    transform: translate3d(0, -1px, 0);
  }

  .daisen-inner {
    display: block;
    padding: 10px 13px;
    border: 1.5px solid #241d17;
    outline: 1px solid rgba(181, 58, 45, 0.38);
    outline-offset: -4px;
    color: #211a15;
  }

  .daisen-kicker {
    display: block;
    font-family: var(--font-mono);
    font-size: 0.58rem;
    letter-spacing: 0.22em;
    color: #b53a2d;
    margin-bottom: 3px;
  }

  h1 {
    margin: 0;
    font-size: 1.38rem;
    line-height: 1.16;
    font-weight: 700;
  }

  .daisen-inner p {
    margin: 3px 0 0;
    font-size: 0.76rem;
    color: #5e5042;
    font-style: italic;
  }

  .cover-corner-stamp {
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    gap: 6px;
  }

  .folio-tag {
    font-family: var(--font-mono);
    font-size: 0.62rem;
    letter-spacing: 0.06em;
    color: rgba(248, 242, 230, 0.9);
    text-shadow: 0 1px 3px rgba(0, 0, 0, 0.55);
  }

  .light-cover .folio-tag,
  .light-cover .cover-open-whisper {
    color: #463a2e;
    text-shadow: none;
  }

  /* Pasted Cream Washi Ezōshi Woodblock Engraving Plate (Zero dark box!) */
  .ezoshi-washi-plate {
    appearance: none;
    position: relative;
    flex: 1;
    width: 100%;
    min-height: 310px;
    padding: 7px;
    background-color: #f5ede0;
    background-image: url('/assets/materials/edo_washi_page.jpg');
    background-size: cover;
    border: 1px solid rgba(58, 46, 34, 0.42);
    box-shadow: 0 6px 18px rgba(16, 11, 7, 0.26);
    cursor: pointer;
    display: flex;
    transition: transform 0.18s ease;
  }

  .ezoshi-washi-plate:hover {
    transform: translate3d(0, -1px, 0);
  }

  .ezoshi-kyokaku-frame {
    position: relative;
    flex: 1;
    border: 1.8px solid #241c16;
    outline: 1px solid rgba(36, 28, 22, 0.36);
    outline-offset: -4px;
    padding: 5px;
    overflow: hidden;
  }

  .ezoshi-tanzaku {
    position: absolute;
    right: 7px;
    bottom: 6px;
    font-family: var(--font-mono);
    font-size: 0.6rem;
    letter-spacing: 0.08em;
    color: #4d3e31;
    background: rgba(245, 237, 224, 0.92);
    padding: 2px 7px;
    border: 1px solid rgba(64, 50, 36, 0.3);
  }

  .cover-open-whisper {
    text-align: center;
    font-size: 0.7rem;
    font-style: italic;
    letter-spacing: 0.08em;
    color: rgba(245, 238, 224, 0.76);
  }

  /* Sculpted Ivory Bone Kohaze Toggle Clasp */
  .kohaze-clasp {
    position: absolute;
    right: -19px;
    top: 50%;
    transform: translateY(-50%);
    width: 36px;
    height: 104px;
    background: transparent;
    border: none;
    padding: 0;
    cursor: pointer;
    display: flex;
    align-items: center;
    justify-content: center;
    z-index: 8;
  }

  .crimson-cord {
    position: absolute;
    left: 2px;
    width: 18px;
    height: 16px;
    border: 3px solid #a83226;
    border-left: none;
    border-radius: 0 9px 9px 0;
  }

  .ivory-toggle {
    position: relative;
    margin-left: 11px;
    width: 14px;
    height: 80px;
    border-radius: 7px;
    background: linear-gradient(90deg, #fcf6e8 0%, #e4d4b3 56%, #b49d74 100%);
    border: 1px solid #756141;
    box-shadow: 3px 5px 10px rgba(18, 12, 6, 0.38);
    display: grid;
    place-items: center;
    transition: transform 0.16s cubic-bezier(0.22, 0.85, 0.28, 1);
    will-change: transform;
  }

  .kohaze-clasp:hover .ivory-toggle {
    transform: translate3d(3px, 0, 0) rotate(3deg);
  }

  .kohaze-clasp.unclasping .ivory-toggle {
    transform: translate3d(14px, -8px, 0) rotate(18deg);
  }

  .toggle-band {
    width: 100%;
    height: 10px;
    background: linear-gradient(90deg, #8e241c, #c43f33, #741c16);
  }
</style>
