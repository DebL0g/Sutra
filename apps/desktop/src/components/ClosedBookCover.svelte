<script lang="ts">
  /**
   * Rough, Burnt-Edge, Unpolished Antique Edo Wahon Cover — Book-Only Floating UI.
   * ZERO top bar, ZERO outside frame, ZERO pixel art — only the old charred thread-bound book.
   */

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
      }, 520);
    }, 110);
  }

  function handleDrag(e: PointerEvent) {
    if (e.button !== 0) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest('button')) return;
    void startDragWindow();
  }
</script>

<div class="burnt-cover-stage" role="presentation" onpointerdown={handleDrag}>
  <div class={['burnt-wahon-book', opening && 'opening']}>
    <!-- Torn Paper Bookmark Scrap Sticking Out Top Edge to Switch Volumes -->
    <button
      type="button"
      class="torn-top-slip"
      onclick={onOpenShelf}
      aria-label="Library Shelf"
      title="Open Fanned Stack of Edo Volumes"
    >
      <span class="slip-seal">書架</span>
      <span>Books</span>
    </button>

    <!-- Folded Rough Singed Multi-Leaf Fore-Edge Stack -->
    <div class="charred-edge-right" aria-hidden="true"></div>
    <div class="charred-edge-bottom" aria-hidden="true"></div>

    <!-- Smoked Burnt Washi Inner Endpaper Revealed on 3D Unfold -->
    <div
      class="burnt-endpaper"
      style="background-color: {palette.paperBase}; color: {palette.inkPrimary};"
      aria-hidden="true"
    >
      <div class="endpaper-woodblock">
        <HankoSeal glyph={book.seal_inscription} size={58} title="Endpaper Seal" />
        <span>経 · Unfolding Scorched Washi…</span>
      </div>
    </div>

    <!-- Rough Weathered Scorched Edo Wahon Front Cover -->
    <article
      class={['burnt-front-cover', opening && 'opening', fabric.lightCover && 'light-cover']}
      style="
        --cover-tex: url('{fabric.textureUrl}');
        --cover-tint: {fabric.tintOverlay};
        --cover-base: {fabric.base};
      "
      aria-label="SUTRA Journal Cover"
    >
      <!-- Discreet Weathered Ink Marks Stamped on the Upper-Right Cover Margin for Drag/Min/Close -->
      <div class="cover-ink-marks" aria-label="Book window controls">
        <button
          type="button"
          class="ink-mark drag"
          onpointerdown={(e) => {
            e.stopPropagation();
            void startDragWindow();
          }}
          title="Drag book across desktop"
          aria-label="Drag book"
        >
          ✥
        </button>
        <button type="button" class="ink-mark" onclick={() => void minimizeWindow()} aria-label="Minimize">−</button>
        <button type="button" class="ink-mark close" onclick={() => void closeWindow()} aria-label="Close">×</button>
      </div>

      <!-- Coarse Hand-Tied Raw Hemp Yotsume-toji Stab Stitching -->
      <svg class="raw-hemp-binding" viewBox="0 0 48 630" preserveAspectRatio="none" aria-hidden="true">
        <!-- Scorched wear groove along the folding hinge -->
        <rect x="36" y="0" width="3" height="630" fill="rgba(10, 6, 3, 0.42)" />
        <!-- Raw uneven hemp vertical stitch thread -->
        <path d="M26 16 Q25 180 26.5 340 Q25.5 490 26 614" fill="none" stroke={fabric.stitch} stroke-width="2.4" opacity="0.88" />
        <!-- Corner wraps -->
        <line x1="0" y1="16" x2="27" y2="17" stroke={fabric.stitch} stroke-width="2.4" opacity="0.88" />
        <line x1="0" y1="614" x2="27" y2="613" stroke={fabric.stitch} stroke-width="2.4" opacity="0.88" />
        <!-- Four rough needle eyelets & pulled hemp ties -->
        {#each [124, 248, 376, 502] as y (y)}
          <line x1="0" y1={y + 2} x2="26" y2={y + 2} stroke="rgba(8, 4, 2, 0.58)" stroke-width="3" />
          <line x1="0" y1={y} x2="27" y2={y - 0.5} stroke={fabric.stitch} stroke-width="2.4" stroke-linecap="round" />
          <circle cx="26" cy={y} r="3.1" fill="#120b06" />
        {/each}
      </svg>

      <!-- Cover Face: Rough Pasted Burnt-Washi Daisen + Heavy High-Render ASCII Plate -->
      <div class="cover-body">
        <div class="cover-top-band">
          <button
            type="button"
            class="rough-daisen"
            onclick={triggerOpen}
            aria-label={`Open ${book.title}`}
          >
            <span class="daisen-box">
              <span class="daisen-kicker">SUTRA · 古経</span>
              <h1>{book.title}</h1>
              {#if book.subtitle}
                <p>{book.subtitle}</p>
              {/if}
            </span>
          </button>

          <div class="cover-chop-col">
            <HankoSeal glyph={book.seal_inscription} size={46} title="Book Seal" filled={true} />
            <span class="folio-ink">{palette.kanji} · {entryCount} {entryCount === 1 ? 'leaf' : 'leaves'}</span>
          </div>
        </div>

        <!-- Heavy High-Render WebGL2 ASCII Woodblock Plate Pasted onto Charred Cover -->
        <button
          type="button"
          class="ezoshi-washi-plate"
          onclick={triggerOpen}
          aria-label="Open book from Sumi-e cover engraving"
        >
          <div class="woodblock-frame">
            <SumiAsciiCanvas
              scene={coverScene}
              theme={book.theme}
              mode={asciiMode}
              intensity={0.86}
              densityScale={1.1}
              paused={isAnimating}
              ariaLabel="Sumi-e cover ASCII engraving"
            />
            <span class="plate-chop">{sceneMeta.kanji} · {sceneMeta.name}</span>
          </div>
        </button>

        <span class="cover-hint">Click the bone toggle or cover to unfold</span>
      </div>

      <!-- Rough Carved Bone Kohaze Toggle Clasp + Frayed Crimson Cord -->
      <button
        type="button"
        class={['kohaze-clasp', unclasping && 'unclasping']}
        onclick={triggerOpen}
        aria-label="Unclasp & Open"
        title="Unclasp bone toggle to open book"
      >
        <span class="cord-loop" aria-hidden="true"></span>
        <span class="bone-toggle" aria-hidden="true">
          <span class="bone-wrap"></span>
        </span>
      </button>
    </article>
  </div>
</div>

<style>
  .burnt-cover-stage {
    width: 100%;
    height: 100%;
    display: grid;
    place-items: center;
    padding: 30px 34px 24px 24px;
    perspective: 2200px;
  }

  .burnt-wahon-book {
    position: relative;
    width: min(472px, 88vw);
    height: min(624px, 86vh);
    transform-style: preserve-3d;
    will-change: transform;
  }

  /* Torn Burnt Paper Bookmark Slip Protruding from Top of Book */
  .torn-top-slip {
    position: absolute;
    top: -28px;
    left: 56px;
    height: 33px;
    padding: 4px 13px 5px;
    background-color: #dfd0b0;
    background-image: url('/assets/materials/burnt_washi_page.jpg');
    background-size: cover;
    border: 1.4px solid #3c2918;
    border-bottom: none;
    color: #1f160f;
    font-family: var(--font-brush);
    font-size: 0.78rem;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    cursor: pointer;
    box-shadow: 0 -4px 12px rgba(18, 10, 4, 0.28);
    transition: transform 0.16s var(--ease);
    z-index: 1;
  }

  .torn-top-slip:hover {
    transform: translate3d(0, -4px, 0);
  }

  .slip-seal {
    color: #9b291e;
    font-weight: 700;
  }

  .charred-edge-right {
    position: absolute;
    top: 6px;
    bottom: 5px;
    right: -12px;
    width: 13px;
    background: repeating-linear-gradient(
      90deg,
      #8e7450 0px,
      #d8c5a0 1.6px,
      #6b5335 2.4px,
      #cdb78f 4px
    );
    box-shadow:
      inset 3px 0 5px rgba(24, 14, 6, 0.45),
      6px 9px 18px rgba(14, 8, 4, 0.44);
  }

  .charred-edge-bottom {
    position: absolute;
    left: 10px;
    right: -10px;
    bottom: -11px;
    height: 12px;
    background: repeating-linear-gradient(
      180deg,
      #8a6f4c 0px,
      #d6c29b 2px,
      #5f482c 3.2px
    );
    box-shadow:
      inset 0 3px 5px rgba(24, 14, 6, 0.45),
      0 14px 28px rgba(14, 8, 4, 0.48);
  }

  .burnt-endpaper {
    position: absolute;
    inset: 3px 0 2px 6px;
    background-image: url('/assets/materials/burnt_washi_page.jpg');
    background-size: cover;
    padding: 20px;
    display: flex;
    box-shadow: inset 24px 0 36px rgba(32, 18, 8, 0.34);
  }

  .endpaper-woodblock {
    flex: 1;
    border: 2px solid rgba(28, 19, 12, 0.68);
    outline: 1px solid rgba(28, 19, 12, 0.3);
    outline-offset: -4px;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 12px;
    font-family: var(--font-brush);
    font-size: 0.92rem;
  }

  .burnt-front-cover {
    position: relative;
    width: 100%;
    height: 100%;
    display: grid;
    grid-template-columns: 46px 1fr;
    background-color: var(--cover-base);
    background-image:
      radial-gradient(ellipse at 50% 50%, transparent 48%, rgba(16, 9, 4, 0.48) 100%),
      linear-gradient(0deg, var(--cover-tint), var(--cover-tint)),
      var(--cover-tex);
    background-size: 100% 100%, 100% 100%, cover;
    border: 1.5px solid #24170d;
    box-shadow:
      0 20px 44px rgba(12, 7, 3, 0.56),
      inset 0 0 24px rgba(14, 8, 3, 0.55);
    transform-origin: left center;
    transform: translate3d(0, 0, 0) rotateY(0deg);
    transition: transform 0.48s var(--ease);
    backface-visibility: hidden;
    will-change: transform;
  }

  .burnt-front-cover.opening {
    transform: translate3d(0, 0, 0) rotateY(-152deg);
  }

  /* Discreet ink-mark controls embedded on cover's upper-right cloth corner */
  .cover-ink-marks {
    position: absolute;
    top: 6px;
    right: 8px;
    display: flex;
    gap: 4px;
    z-index: 10;
  }

  .ink-mark {
    width: 20px;
    height: 20px;
    border: 1px solid rgba(232, 216, 184, 0.24);
    background: rgba(18, 12, 8, 0.48);
    color: #e6d8bc;
    font-size: 0.72rem;
    line-height: 1;
    display: grid;
    place-items: center;
    cursor: pointer;
  }

  .ink-mark.drag { cursor: grab; }
  .ink-mark:hover { background: rgba(155, 41, 30, 0.85); color: #fff6e8; }

  .raw-hemp-binding {
    width: 100%;
    height: 100%;
    display: block;
    background: linear-gradient(90deg, rgba(12, 6, 3, 0.45), transparent 72%, rgba(12, 6, 3, 0.22));
  }

  .cover-body {
    padding: 32px 20px 14px 12px;
    display: flex;
    flex-direction: column;
    gap: 13px;
    min-width: 0;
  }

  .cover-top-band {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    gap: 12px;
  }

  /* Rough Pasted Burnt-Washi Daisen Title Slip in Yuji Syuku Dry-Brush Calligraphy */
  .rough-daisen {
    appearance: none;
    flex: 1;
    text-align: left;
    padding: 4px;
    background-color: #dfcfa9;
    background-image: url('/assets/materials/burnt_washi_page.jpg');
    background-size: cover;
    border: 1.4px solid #352315;
    box-shadow:
      0 6px 14px rgba(10, 5, 2, 0.42),
      inset 0 0 12px rgba(58, 36, 16, 0.28);
    cursor: pointer;
    transform: rotate(-0.4deg);
    transition: transform 0.16s var(--ease);
  }

  .rough-daisen:hover {
    transform: rotate(0deg) translate3d(0, -1px, 0);
  }

  .daisen-box {
    display: block;
    padding: 9px 12px;
    border: 1.8px solid #1d140d;
    outline: 1px solid rgba(155, 41, 30, 0.48);
    outline-offset: -4px;
    color: #1a120c;
  }

  .daisen-kicker {
    display: block;
    font-family: var(--font-mono);
    font-size: 0.56rem;
    letter-spacing: 0.2em;
    color: #9b291e;
    margin-bottom: 2px;
  }

  h1 {
    margin: 0;
    font-family: var(--font-brush);
    font-size: 1.52rem;
    line-height: 1.15;
    font-weight: 400;
  }

  .daisen-box p {
    margin: 3px 0 0;
    font-family: var(--font-serif);
    font-size: 0.78rem;
    color: #4d3926;
  }

  .cover-chop-col {
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    gap: 6px;
  }

  .folio-ink {
    font-family: var(--font-mono);
    font-size: 0.6rem;
    color: rgba(235, 222, 198, 0.86);
  }

  .light-cover .folio-ink,
  .light-cover .cover-hint {
    color: #2b1e13;
  }

  /* Pasted Burnt-Washi Ezōshi Heavy High-Render ASCII Plate */
  .ezoshi-washi-plate {
    appearance: none;
    position: relative;
    flex: 1;
    width: 100%;
    min-height: 295px;
    padding: 7px;
    background-color: #dfd0ae;
    background-image: url('/assets/materials/burnt_washi_page.jpg');
    background-size: cover;
    border: 1.5px solid #352315;
    box-shadow:
      0 8px 18px rgba(10, 5, 2, 0.44),
      inset 0 0 18px rgba(46, 28, 12, 0.34);
    cursor: pointer;
    display: flex;
  }

  .woodblock-frame {
    position: relative;
    flex: 1;
    border: 2px solid #1c130c;
    outline: 1px solid rgba(28, 19, 12, 0.4);
    outline-offset: -4px;
    padding: 3px;
    overflow: hidden;
  }

  .plate-chop {
    position: absolute;
    right: 6px;
    bottom: 5px;
    font-family: var(--font-brush);
    font-size: 0.68rem;
    color: #2c1f14;
    background: rgba(226, 209, 174, 0.94);
    padding: 1px 7px;
    border: 1px solid rgba(44, 30, 18, 0.5);
  }

  .cover-hint {
    text-align: center;
    font-family: var(--font-brush);
    font-size: 0.74rem;
    letter-spacing: 0.06em;
    color: rgba(232, 218, 192, 0.72);
  }

  .kohaze-clasp {
    position: absolute;
    right: -19px;
    top: 50%;
    transform: translateY(-50%);
    width: 36px;
    height: 102px;
    background: transparent;
    border: none;
    padding: 0;
    cursor: pointer;
    display: flex;
    align-items: center;
    justify-content: center;
    z-index: 8;
  }

  .cord-loop {
    position: absolute;
    left: 2px;
    width: 18px;
    height: 16px;
    border: 3px solid #8a241a;
    border-left: none;
    border-radius: 0 8px 8px 0;
  }

  .bone-toggle {
    position: relative;
    margin-left: 11px;
    width: 14px;
    height: 78px;
    border-radius: 4px;
    background: linear-gradient(90deg, #ede1c6 0%, #cdb88e 56%, #8e7650 100%);
    border: 1.4px solid #4c3922;
    box-shadow: 3px 5px 10px rgba(12, 7, 3, 0.5);
    display: grid;
    place-items: center;
    transition: transform 0.16s var(--ease);
    will-change: transform;
  }

  .kohaze-clasp:hover .bone-toggle {
    transform: translate3d(3px, 0, 0) rotate(3deg);
  }

  .kohaze-clasp.unclasping .bone-toggle {
    transform: translate3d(14px, -8px, 0) rotate(18deg);
  }

  .bone-wrap {
    width: 100%;
    height: 10px;
    background: linear-gradient(90deg, #6e1a12, #a22c21, #5a140e);
  }
</style>
