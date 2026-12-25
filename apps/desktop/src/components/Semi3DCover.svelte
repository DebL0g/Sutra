<script lang="ts">
  /**
   * SUTRA HD-2D Semi-3D Floating Book Cover (Okami x Eastward x Octopath 2.5D depth).
   * Zero Three.js, zero WebGL2 loop -> 0ms click response & locked 60-144fps!
   * Features:
   *  - Authentic 2.5D stitched leather-and-cloth spine + Yotsume-toji hemp ties
   *  - Thick stepped multi-leaf deckle page stack peeking along right & bottom
   *  - Hand-torn Washi cover art plate (pick any Edo Animal / Wave right on the cover!)
   *  - Snappy 320ms 2.5D hinged cover unfold animation into the open spread
   */
  import {
    closeWindow,
    minimizeWindow,
    startDragWindow,
    type Book,
  } from '../lib/bridge';
  import { playClaspSound, playPaperTurnSound } from '../lib/edoAudio';
  import {
    EDO_ARTWORK_LIST,
    EDO_ARTWORKS,
    type EdoArtId,
  } from '../lib/moods';
  import { BOOK_THEMES, COVER_FABRICS } from '../lib/themes';
  import HankoSeal from './HankoSeal.svelte';

  interface Props {
    book: Book;
    entryCount: number;
    coverArtId: EdoArtId;
    opening: boolean;
    onOpen: () => void;
    onOpenShelf: () => void;
    onChangeCoverArt: (artId: EdoArtId) => void;
  }

  let {
    book,
    entryCount,
    coverArtId,
    opening,
    onOpen,
    onOpenShelf,
    onChangeCoverArt,
  }: Props = $props();

  let artPickerOpen = $state(false);
  let unclasping = $state(false);

  const fabric = $derived(COVER_FABRICS[book.cover_fabric]);
  const palette = $derived(BOOK_THEMES[book.theme]);
  const coverArt = $derived(EDO_ARTWORKS[coverArtId] ?? EDO_ARTWORKS.tiger);

  function triggerOpen() {
    if (opening || unclasping) return;
    artPickerOpen = false;
    playClaspSound();
    unclasping = true;
    setTimeout(() => {
      onOpen();
      setTimeout(() => {
        unclasping = false;
      }, 360);
    }, 80);
  }

  function handleDrag(e: PointerEvent) {
    if (e.button !== 0) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest('button')) return;
    void startDragWindow();
  }
</script>

<div class="semi3d-cover-stage" role="presentation" onpointerdown={handleDrag}>
  <div class={['semi3d-book-wrap', opening && 'unfolding']}>
    <!-- Soft Grounding Shadow directly beneath the floating Semi-3D book -->
    <div class="book-contact-shadow" aria-hidden="true"></div>

    <!-- Hanging Crimson Silk Tassel Bookmark at top -->
    <div class="top-tassel" aria-hidden="true"></div>

    <!-- 2.5D Thick Stepped Multi-Leaf Deckle Paper Block (Right & Bottom Thickness!) -->
    <div class="page-block-right" style="--stack-col: {palette.pageStack};" aria-hidden="true"></div>
    <div class="page-block-bottom" style="--stack-col: {palette.pageStack};" aria-hidden="true"></div>

    <!-- Warm Washi Endpaper Revealed as the 2.5D Front Cover Swings Open -->
    <div class="inner-endpaper" style="background-color: {palette.paperBase};" aria-hidden="true">
      <div class="endpaper-seal">
        <HankoSeal glyph={book.seal_inscription} size={52} />
        <span>Opening…</span>
      </div>
    </div>

    <!-- Hinged Semi-3D Cloth & Stitched Leather Front Cover -->
    <article
      class={['front-cover-board', opening && 'swing-open', fabric.lightCover && 'light-fabric']}
      style="
        --cloth-url: url('{fabric.textureUrl}');
        --cloth-base: {fabric.base};
        --spine-tint: {fabric.spineTint};
      "
      aria-label="SUTRA Journal Cover"
    >
      <!-- Rounded 2.5D Stitched Leather Spine + 4 Raised Ribs + Raw Hemp Yotsume-toji Ties -->
      <div class="stitched-spine" aria-hidden="true">
        <div class="spine-stitch-seam"></div>
        {#each [17, 39, 61, 83] as pct (pct)}
          <div class="spine-rib" style="top: {pct}%;"></div>
          <div class="hemp-tie" style="top: {pct}%;">
            <span class="hemp-eyelet"></span>
          </div>
        {/each}
      </div>

      <!-- Subtle Aged Antique Bronze Corner Tips -->
      <span class="bronze-corner tr" aria-hidden="true"></span>
      <span class="bronze-corner br" aria-hidden="true"></span>

      <!-- Cover Face Content -->
      <div class="cover-content">
        <div class="cover-header-row">
          <button type="button" class="deckle-daisen" onclick={triggerOpen} aria-label={`Open ${book.title}`}>
            <span class="daisen-kicker">SUTRA · 経</span>
            <h1>{book.title}</h1>
            {#if book.subtitle}
              <p>{book.subtitle}</p>
            {/if}
          </button>

          <div class="cover-hanko-stack">
            <HankoSeal glyph={book.seal_inscription} size={44} filled={true} />
            <span class="leaf-count">{entryCount} {entryCount === 1 ? 'leaf' : 'leaves'}</span>
          </div>
        </div>

        <!-- Hand-Torn Washi Woodblock Illustration Plate (Okami x Eastward x Woodblock Dither!) -->
        <button
          type="button"
          class="woodblock-cover-plate"
          onclick={triggerOpen}
          aria-label={`${coverArt.name} woodblock cover illustration — click to open`}
        >
          <img src={coverArt.ditherUrl} alt={coverArt.name} class="hi-bit-art" />
          <span class="art-caption">{coverArt.kanji} · {coverArt.name}</span>
        </button>

        <span class="open-whisper">Click book or brass clasp to unfold</span>
      </div>

      <!-- Tactile Bone & Brass Kohaze Clasp on Fore-Edge -->
      <button
        type="button"
        class={['brass-clasp', unclasping && 'unclasping']}
        onclick={triggerOpen}
        aria-label="Unclasp & Open"
        title="Unclasp to open book"
      >
        <span class="clasp-cord" aria-hidden="true"></span>
        <span class="clasp-pin" aria-hidden="true">
          <span class="clasp-ring"></span>
        </span>
      </button>
    </article>
  </div>

  <!-- Compact Floating Dock Hugging Directly Below the Semi-3D Book (Pure Option A!) -->
  <div class="floating-cover-dock">
    <button type="button" class="dock-pill" onclick={onOpenShelf} aria-label="Library Shelf">
      書架 Shelf
    </button>
    <button
      type="button"
      class={['dock-pill', artPickerOpen && 'active']}
      onclick={() => {
        playPaperTurnSound();
        artPickerOpen = !artPickerOpen;
      }}
      aria-label="Choose Cover Art"
    >
      {coverArt.kanji} Cover Art ▾
    </button>
    <button type="button" class="dock-pill primary" onclick={triggerOpen} aria-label="Open Book">
      Open →
    </button>
    <button
      type="button"
      class="dock-icon drag"
      onpointerdown={() => void startDragWindow()}
      aria-label="Drag book"
      title="Drag floating book"
    >
      ✥
    </button>
    <button type="button" class="dock-icon" onclick={() => void minimizeWindow()} aria-label="Minimize">−</button>
    <button type="button" class="dock-icon close" onclick={() => void closeWindow()} aria-label="Close">×</button>
  </div>

  {#if artPickerOpen}
    <div class="art-popover" role="dialog" aria-label="Choose Edo Cover Art">
      <div class="ap-head">
        <span>Choose Cover Woodblock Art</span>
        <button type="button" onclick={() => (artPickerOpen = false)} aria-label="Close Cover Art Picker">×</button>
      </div>
      <div class="ap-grid">
        {#each EDO_ARTWORK_LIST as item (item.id)}
          <button
            type="button"
            class={['ap-item', item.id === coverArtId && 'selected']}
            onclick={() => {
              playPaperTurnSound();
              onChangeCoverArt(item.id);
              artPickerOpen = false;
            }}
          >
            <img src={item.badgeUrl} alt="" class="hi-bit-art" />
            <span>{item.name}</span>
          </button>
        {/each}
      </div>
    </div>
  {/if}
</div>

<style>
  .semi3d-cover-stage {
    position: relative;
    width: 100%;
    height: 100%;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 16px;
    padding: 20px 24px 16px;
    perspective: 1800px;
  }

  .semi3d-book-wrap {
    position: relative;
    width: min(464px, 84vw);
    height: min(620px, 80vh);
    transform-style: preserve-3d;
    /* Subtle Octopath/Eastward 2.5D tactile angle */
    transform: rotateY(-7deg) rotateX(2.5deg);
    transition: transform 0.24s cubic-bezier(0.22, 1, 0.36, 1);
  }

  .semi3d-book-wrap:hover {
    transform: rotateY(-3deg) rotateX(1deg) translateY(-3px);
  }

  .semi3d-book-wrap.unfolding {
    transform: rotateY(0deg) rotateX(0deg);
  }

  .book-contact-shadow {
    position: absolute;
    inset: 14px -12px -18px 8px;
    background: radial-gradient(ellipse at 50% 54%, rgba(20, 12, 6, 0.42), rgba(20, 12, 6, 0.12) 64%, transparent 78%);
    pointer-events: none;
    z-index: 0;
  }

  .top-tassel {
    position: absolute;
    top: -10px;
    left: 62px;
    width: 22px;
    height: 22px;
    background: linear-gradient(180deg, #b33728, #8a2318);
    clip-path: polygon(0 0, 100% 0, 100% 100%, 50% 76%, 0 100%);
    z-index: 1;
  }

  /* 2.5D Thick Stepped Multi-Leaf Paper Edges */
  .page-block-right {
    position: absolute;
    top: 10px;
    right: -14px;
    bottom: 8px;
    width: 16px;
    background:
      repeating-linear-gradient(
        90deg,
        var(--stack-col) 0px,
        var(--stack-col) 2px,
        rgba(64, 46, 28, 0.2) 3px
      );
    border-top: 1px solid #352417;
    border-right: 2px solid #2b1d12;
    border-bottom: 1px solid #352417;
    border-radius: 0 3px 3px 0;
    box-shadow: inset 3px 0 6px rgba(34, 22, 12, 0.22);
    z-index: 1;
  }

  .page-block-bottom {
    position: absolute;
    left: 10px;
    right: -4px;
    bottom: -12px;
    height: 14px;
    background:
      repeating-linear-gradient(
        180deg,
        var(--stack-col) 0px,
        var(--stack-col) 2px,
        rgba(64, 46, 28, 0.22) 3px
      );
    border-bottom: 2px solid #26190f;
    border-right: 2px solid #26190f;
    border-radius: 0 0 3px 3px;
    transform: skewX(38deg);
    transform-origin: top left;
    z-index: 1;
  }

  .inner-endpaper {
    position: absolute;
    inset: 4px 0 4px 10px;
    background-image: url('/assets/materials/soft_washi_albedo.jpg');
    background-size: cover;
    border: 1px solid rgba(58, 42, 26, 0.3);
    border-radius: 2px 5px 5px 2px;
    display: grid;
    place-items: center;
    z-index: 2;
  }

  .endpaper-seal {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 10px;
    font-family: var(--font-brush);
    font-size: 0.9rem;
    color: #54402d;
  }

  .front-cover-board {
    position: relative;
    z-index: 3;
    width: 100%;
    height: 100%;
    background-color: var(--cloth-base);
    background-image:
      linear-gradient(125deg, rgba(255, 248, 232, 0.08) 0%, transparent 45%, rgba(12, 8, 4, 0.22) 100%),
      var(--cloth-url);
    background-size: 100% 100%, cover;
    border: 1.5px solid rgba(26, 18, 12, 0.78);
    border-radius: 6px 5px 5px 6px;
    box-shadow:
      inset 0 1px 0 rgba(255, 248, 232, 0.18),
      inset -3px 0 8px rgba(10, 6, 3, 0.26);
    transform-origin: left center;
    transition: transform 0.34s cubic-bezier(0.32, 0.04, 0.22, 1);
    overflow: visible;
  }

  .front-cover-board.swing-open {
    transform: rotateY(-122deg);
  }

  /* Rounded 2.5D Stitched Leather Spine + Yotsume-toji Hemp Ties */
  .stitched-spine {
    position: absolute;
    left: 0;
    top: 0;
    bottom: 0;
    width: 44px;
    background: linear-gradient(90deg, #271a12 0%, var(--spine-tint) 36%, #573d2b 58%, #342217 92%, #1d130c 100%);
    border-radius: 5px 0 0 5px;
    box-shadow: 3px 0 8px rgba(10, 6, 3, 0.35);
  }

  .spine-stitch-seam {
    position: absolute;
    top: 16px;
    bottom: 16px;
    right: 6px;
    border-right: 1.5px dashed rgba(232, 214, 178, 0.56);
  }

  .spine-rib {
    position: absolute;
    left: 0;
    right: 2px;
    height: 7px;
    transform: translateY(-50%);
    background: linear-gradient(180deg, rgba(255, 236, 206, 0.18), rgba(14, 8, 4, 0.42));
    border-radius: 2px;
  }

  .hemp-tie {
    position: absolute;
    left: 0;
    width: 56px;
    height: 3px;
    transform: translateY(-50%);
    background: linear-gradient(180deg, #efe4cc, #cbbba0);
    box-shadow: 0 1px 2px rgba(12, 8, 4, 0.5);
  }

  .hemp-eyelet {
    position: absolute;
    right: -3px;
    top: 50%;
    transform: translateY(-50%);
    width: 7px;
    height: 7px;
    border-radius: 50%;
    background: #170f0a;
    border: 1px solid rgba(232, 216, 184, 0.4);
  }

  .bronze-corner {
    position: absolute;
    right: -1px;
    width: 28px;
    height: 28px;
    background: linear-gradient(135deg, #b59254, #846636 62%, #634a24);
    border: 1px solid rgba(40, 28, 14, 0.55);
    pointer-events: none;
  }

  .bronze-corner.tr { top: -1px; border-radius: 0 4px 0 10px; }
  .bronze-corner.br { bottom: -1px; border-radius: 10px 0 4px 0; }

  .cover-content {
    height: 100%;
    padding: 24px 24px 18px 62px;
    display: flex;
    flex-direction: column;
    gap: 16px;
  }

  .cover-header-row {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 12px;
  }

  .deckle-daisen {
    flex: 1;
    text-align: left;
    background-color: #f3ead6;
    background-image: url('/assets/materials/soft_washi_albedo.jpg');
    background-size: cover;
    border: 1px solid rgba(42, 30, 20, 0.52);
    outline: 1px solid rgba(166, 51, 38, 0.3);
    outline-offset: -4px;
    padding: 10px 14px;
    color: #1f1712;
    cursor: pointer;
    box-shadow: 0 5px 14px rgba(10, 6, 3, 0.28);
    clip-path: polygon(
      0% 2%, 14% 0%, 34% 2%, 58% 0%, 82% 2%, 100% 0%,
      99% 35%, 100% 72%, 99% 99%,
      78% 98%, 54% 100%, 28% 98%, 0% 100%,
      1% 65%, 0% 28%
    );
  }

  .daisen-kicker { display: block; font-family: var(--font-mono); font-size: 0.58rem; color: #a63326; letter-spacing: 0.14em; }
  .deckle-daisen h1 { margin: 2px 0 0; font-family: var(--font-brush); font-size: 1.42rem; font-weight: 400; line-height: 1.15; }
  .deckle-daisen p { margin: 3px 0 0; font-family: var(--font-serif); font-size: 0.76rem; color: #5c4937; }

  .cover-hanko-stack {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 5px;
  }

  .leaf-count {
    font-family: var(--font-mono);
    font-size: 0.58rem;
    color: rgba(242, 232, 210, 0.86);
  }

  .front-cover-board.light-fabric .leaf-count { color: rgba(34, 24, 16, 0.8); }

  /* Hand-Torn Washi Plate showcasing Transparent Okami x Eastward Woodblock Art */
  .woodblock-cover-plate {
    position: relative;
    flex: 1;
    min-height: 0;
    background-color: #f3ead6;
    background-image:
      radial-gradient(ellipse at 50% 48%, rgba(255, 252, 244, 0.45), rgba(188, 162, 120, 0.16) 100%),
      url('/assets/materials/soft_washi_albedo.jpg');
    background-size: 100% 100%, cover;
    border: none;
    padding: 16px 14px 28px;
    display: flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
    box-shadow: 0 8px 22px rgba(10, 6, 3, 0.34);
    clip-path: polygon(
      0% 1%, 10% 0%, 24% 1.2%, 41% 0%, 60% 1%, 79% 0%, 93% 1.2%, 100% 0.4%,
      99.2% 20%, 100% 42%, 99% 66%, 100% 88%, 99.4% 99.2%,
      86% 100%, 67% 98.8%, 48% 100%, 26% 99%, 10% 100%, 0.4% 99%,
      0% 80%, 1% 58%, 0% 34%, 0.8% 15%
    );
    transition: transform 0.18s ease;
  }

  .woodblock-cover-plate:hover { transform: scale(1.012); }

  .hi-bit-art {
    max-width: 100%;
    max-height: 100%;
    object-fit: contain;
    image-rendering: pixelated;
  }

  .art-caption {
    position: absolute;
    right: 14px;
    bottom: 8px;
    font-family: var(--font-brush);
    font-size: 0.72rem;
    color: #513e2c;
  }

  .open-whisper {
    text-align: center;
    font-family: var(--font-serif);
    font-size: 0.72rem;
    color: rgba(242, 232, 212, 0.72);
  }

  .front-cover-board.light-fabric .open-whisper { color: rgba(38, 26, 16, 0.72); }

  /* Fore-Edge Bone & Brass Clasp */
  .brass-clasp {
    position: absolute;
    right: -20px;
    top: 50%;
    transform: translateY(-50%);
    width: 34px;
    height: 58px;
    background: none;
    border: none;
    cursor: pointer;
    display: flex;
    align-items: center;
    justify-content: center;
    transition: transform 0.16s ease;
  }

  .brass-clasp:hover { transform: translateY(-50%) translateX(3px); }
  .brass-clasp.unclasping { transform: translateY(-50%) translateX(12px) rotate(16deg); opacity: 0; }

  .clasp-cord {
    position: absolute;
    left: 2px;
    width: 18px;
    height: 16px;
    border: 2.5px solid #a63326;
    border-right: none;
    border-radius: 10px 0 0 10px;
  }

  .clasp-pin {
    position: relative;
    width: 11px;
    height: 46px;
    background: linear-gradient(90deg, #dfd2b6, #f8f2e4 55%, #c7b898);
    border: 1px solid #4a3824;
    border-radius: 6px;
    display: flex;
    align-items: center;
    justify-content: center;
    box-shadow: 2px 3px 6px rgba(10, 6, 3, 0.35);
  }

  .clasp-ring {
    width: 13px;
    height: 10px;
    background: linear-gradient(90deg, #8f6e3c, #c9a45c 50%, #7d5f32);
    border-radius: 2px;
  }

  /* Compact Single-Row Floating Dock Hugging Directly Beneath the Book */
  .floating-cover-dock {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 5px 8px;
    background: rgba(245, 238, 224, 0.92);
    border: 1px solid rgba(58, 42, 26, 0.28);
    border-radius: 6px;
    box-shadow: 0 10px 24px rgba(18, 12, 8, 0.18);
  }

  .dock-pill {
    background: transparent;
    border: 1px solid rgba(58, 42, 26, 0.24);
    border-radius: 4px;
    color: #211913;
    padding: 4px 10px;
    font-family: var(--font-brush);
    font-size: 0.78rem;
    cursor: pointer;
    white-space: nowrap;
  }

  .dock-pill:hover,
  .dock-pill.active { border-color: #a63326; color: #a63326; }
  .dock-pill.primary { background: #2b1f16; color: #f6ebd6; border-color: #2b1f16; }
  .dock-pill.primary:hover { background: #a63326; border-color: #a63326; color: #fff; }

  .dock-icon {
    width: 24px;
    height: 24px;
    background: transparent;
    border: 1px solid rgba(58, 42, 26, 0.22);
    border-radius: 4px;
    color: #3d2e20;
    font-size: 0.76rem;
    display: grid;
    place-items: center;
    cursor: pointer;
  }

  .dock-icon.drag { cursor: grab; }
  .dock-icon.close:hover { background: #a63326; color: #fff; border-color: #a63326; }

  /* Cover Art Picker Popover */
  .art-popover {
    position: absolute;
    bottom: 62px;
    left: 50%;
    transform: translateX(-50%);
    z-index: 25;
    width: min(440px, 90vw);
    background-color: #f4ecdc;
    background-image: url('/assets/materials/soft_washi_albedo.jpg');
    background-size: cover;
    border: 1.4px solid #473322;
    border-radius: 6px;
    padding: 10px 12px;
    box-shadow: 0 18px 44px rgba(14, 9, 5, 0.36);
  }

  .ap-head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 8px;
    font-family: var(--font-brush);
    font-size: 0.86rem;
    color: #2b1f16;
  }

  .ap-head button {
    background: none;
    border: 1px solid rgba(58, 42, 26, 0.28);
    border-radius: 3px;
    width: 22px;
    height: 22px;
    cursor: pointer;
  }

  .ap-grid {
    display: grid;
    grid-template-columns: repeat(5, minmax(0, 1fr));
    gap: 6px;
  }

  .ap-item {
    background: rgba(255, 251, 242, 0.68);
    border: 1px solid rgba(58, 42, 26, 0.22);
    border-radius: 4px;
    padding: 5px 4px;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 3px;
    cursor: pointer;
    color: #211913;
  }

  .ap-item img { width: 46px; height: 46px; object-fit: contain; }
  .ap-item span { font-size: 0.6rem; font-family: var(--font-serif); text-align: center; line-height: 1.1; }
  .ap-item.selected { border-color: #a63326; background: rgba(166, 51, 38, 0.1); }
</style>
