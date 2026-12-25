<script lang="ts">
  import type { Book } from '../lib/bridge';
  import { closeWindow, minimizeWindow, startDragWindow } from '../lib/bridge';
  import { BOOK_THEMES, COVER_FABRICS } from '../lib/themes';
  import { EDO_ASCII_ARTWORKS, EDO_ASCII_LIST, type EdoArtId } from '../lib/edoArtCatalog';
  import { playClaspSound, playPaperTurnSound } from '../lib/edoAudio';
  import HankoSeal from './HankoSeal.svelte';

  interface Props {
    book: Book;
    entryCount: number;
    coverArtId: EdoArtId;
    mouseX?: number;
    mouseY?: number;
    syncConnected?: boolean;
    vaultLocked?: boolean;
    onOpen: () => void;
    onOpenShelf: () => void;
    onOpenAlmanac: () => void;
    onOpenSync: () => void;
    onChangeCoverArt: (artId: EdoArtId) => void;
  }

  let {
    book,
    entryCount,
    coverArtId,
    mouseX = 0,
    mouseY = 0,
    syncConnected = false,
    vaultLocked = false,
    onOpen,
    onOpenShelf,
    onOpenAlmanac,
    onOpenSync,
    onChangeCoverArt,
  }: Props = $props();

  let opening = $state(false);
  let artPickerOpen = $state(false);

  const fabric = $derived(COVER_FABRICS[book.cover_fabric] ?? COVER_FABRICS.indigo_cloth);
  const theme = $derived(BOOK_THEMES[book.theme] ?? BOOK_THEMES.washi_ink);
  const coverArt = $derived(EDO_ASCII_ARTWORKS[coverArtId] ?? EDO_ASCII_ARTWORKS.great_wave);

  // Interactive Octopath HD-2D 2.5D diorama perspective tilt following pointer
  const tiltTransform = $derived(
    opening
      ? 'rotateY(0deg) rotateX(0deg)'
      : `rotateY(${(-8 + mouseX * 6.5).toFixed(2)}deg) rotateX(${(3.5 - mouseY * 4.5).toFixed(2)}deg)`,
  );

  function triggerOpen(): void {
    if (opening) return;
    artPickerOpen = false;
    opening = true;
    playClaspSound();
    window.setTimeout(() => {
      onOpen();
      opening = false;
    }, 310);
  }
</script>

<div class="hd2d-cover-stage">
  <!-- Octopath x Eastward x Okami Floating Semi-3D Book Diorama -->
  <div
    class={['hd2d-book-diorama', opening && 'unfolding']}
    style="
      --cloth-url: url('{fabric.textureUrl}');
      --cloth-base: {fabric.base};
      --spine-tint: {fabric.spineTint};
      --stack-col: {theme.pageStack};
      --art-accent: {coverArt.accent};
      transform: {tiltTransform};
    "
  >
    <!-- Soft Octopath Diorama Contact Shadow & Golden Rim Glow -->
    <div class="diorama-ground-shadow" aria-hidden="true"></div>
    <div class="eastward-rim-glow" aria-hidden="true"></div>

    <!-- Crimson Silk Ribbon Tassel Peeking from Top -->
    <div class="top-tassel" aria-hidden="true"></div>

    <!-- Thick Extruded 2.5D Multi-Leaf Deckle Paper Block (Right & Bottom Depth) -->
    <div class="page-block-right" aria-hidden="true"></div>
    <div class="page-block-bottom" aria-hidden="true"></div>

    <!-- Inner Aged Washi Endpaper Revealed During Snappy 2.5D Unfold -->
    <div class="inner-endpaper" aria-hidden="true">
      <div class="endpaper-seal">
        <HankoSeal glyph={book.seal_inscription || '経'} size={54} />
        <span>Unfolding SUTRA…</span>
      </div>
    </div>

    <!-- Front Stitched Cloth-and-Leather Cover Board (Bold Okami Sumi Ink Outline!) -->
    <div class={['front-cover-board', opening && 'swing-open', fabric.lightCover && 'light-fabric']}>
      <!-- Rounded 2.5D Stitched Leather Spine + 4 Yotsume-toji Hemp Ties -->
      <div class="stitched-spine" aria-hidden="true">
        <div class="spine-stitch-seam"></div>
        {#each [20, 40, 60, 80] as pct (pct)}
          <div class="spine-rib" style="top: {pct}%"></div>
          <div class="hemp-tie" style="top: {pct}%">
            <span class="hemp-eyelet"></span>
          </div>
        {/each}
      </div>

      <!-- Pixel-Stepped Antique Brass Corner Fittings -->
      <span class="brass-corner tr" aria-hidden="true"></span>
      <span class="brass-corner br" aria-hidden="true"></span>

      <!-- Cover Face -->
      <div class="cover-face">
        <!-- Top Title Plaque (Daisen) + Crimson Hanko Seal -->
        <div class="cover-header-row">
          <button
            type="button"
            class="daisen-plaque"
            onclick={triggerOpen}
            aria-label={`Open ${book.title}`}
          >
            <span class="daisen-kicker">SUTRA · 経</span>
            <h1>{book.title}</h1>
            <p>{book.subtitle || 'Ink & Quiet Reflection'}</p>
          </button>

          <div class="cover-hanko-stack">
            <HankoSeal glyph={book.seal_inscription || '経'} size={42} />
            <span class="leaf-count">{entryCount} {entryCount === 1 ? 'leaf' : 'leaves'}</span>
          </div>
        </div>

        <!-- Recessed Dark Sumi-Lacquer High-Render Shiori ASCII Edo Masterpiece Window -->
        <button
          type="button"
          class="ascii-masterpiece-window"
          onclick={triggerOpen}
          aria-label={`Open ${book.title} (${coverArt.title} ASCII cover)`}
        >
          <img
            src={coverArt.coverAsciiUrl}
            alt={`${coverArt.title} by ${coverArt.artist} in high-render colored ASCII`}
            class="ascii-cover-img"
          />
          <div class="ascii-sun-sheen" aria-hidden="true"></div>
          <div class="ascii-credit-plate">
            <span class="acp-kanji">{coverArt.kanji}</span>
            <span class="acp-title">{coverArt.title}</span>
            <span class="acp-artist">{coverArt.artist} · {coverArt.year}</span>
          </div>
        </button>

        <div class="open-whisper">Click cover or brass clasp to unfold</div>
      </div>

      <!-- Fore-Edge Carved Bone & Brass Clasp -->
      <button
        type="button"
        class={['brass-clasp', opening && 'unclasping']}
        onclick={triggerOpen}
        aria-label="Unclasp and open book"
        title="Unclasp to open book"
      >
        <span class="clasp-cord"></span>
        <span class="clasp-pin">
          <span class="clasp-ring"></span>
        </span>
      </button>
    </div>
  </div>

  <!-- Eastward Pixel-Beveled Compact Floating Dock -->
  <div class="floating-cover-dock" role="toolbar" aria-label="Book controls">
    <button type="button" class="dock-pill" onclick={onOpenShelf} aria-label="Open Library Shelf">
      書架 Shelf
    </button>
    <button type="button" class="dock-pill" onclick={onOpenAlmanac} aria-label="Open Koyomi Mood Almanac">
      暦 Almanac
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
      {coverArt.kanji} Edo ASCII Art ▾
    </button>
    <button type="button" class="dock-pill" onclick={onOpenSync} aria-label="Open Sync and Vault Lock">
      {vaultLocked ? '鎖 Unlock' : syncConnected ? '雲 Synced' : '雲 Sync'}
    </button>
    <button type="button" class="dock-pill primary" onclick={triggerOpen} aria-label="Open Book">
      {vaultLocked ? 'Unlock →' : 'Open →'}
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

  <!-- 10-Masterpiece High-Render Edo ASCII Cover Art Picker -->
  {#if artPickerOpen}
    <div class="art-popover" role="dialog" aria-label="Choose Edo Cover Art">
      <div class="ap-head">
        <span>Edo High-Render ASCII Cover Collection</span>
        <button type="button" onclick={() => (artPickerOpen = false)} aria-label="Close Cover Art Picker">×</button>
      </div>
      <div class="ap-grid">
        {#each EDO_ASCII_LIST as item (item.id)}
          <button
            type="button"
            class={['ap-item', item.id === coverArtId && 'selected']}
            onclick={() => {
              playPaperTurnSound();
              onChangeCoverArt(item.id);
              artPickerOpen = false;
            }}
          >
            <img src={item.coverAsciiUrl} alt="" class="ap-thumb" />
            <span class="ap-name">{item.title}</span>
            <small class="ap-artist">{item.artist}</small>
          </button>
        {/each}
      </div>
    </div>
  {/if}
</div>

<style>
  .hd2d-cover-stage {
    position: relative;
    width: 100%;
    height: 100%;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 18px;
    padding: 20px 24px 16px;
    perspective: 1450px;
  }

  .hd2d-book-diorama {
    position: relative;
    width: min(478px, 85vw);
    height: min(636px, 81vh);
    transform-style: preserve-3d;
    transition: transform 0.16s ease-out;
  }

  .hd2d-book-diorama.unfolding {
    transition: transform 0.3s cubic-bezier(0.22, 1, 0.36, 1);
  }

  .diorama-ground-shadow {
    position: absolute;
    inset: 20px -20px -24px 12px;
    background: radial-gradient(ellipse at 50% 58%, rgba(12, 8, 5, 0.56), rgba(12, 8, 5, 0.18) 62%, transparent 78%);
    pointer-events: none;
    z-index: 0;
  }

  .eastward-rim-glow {
    position: absolute;
    inset: -14px;
    background: radial-gradient(ellipse at 25% 18%, rgba(255, 212, 138, 0.24), transparent 62%);
    pointer-events: none;
    z-index: 0;
  }

  .top-tassel {
    position: absolute;
    top: -12px;
    left: 64px;
    width: 24px;
    height: 24px;
    background: linear-gradient(180deg, #bf392a, #822016);
    border: 1.5px solid #17110d;
    border-bottom: none;
    clip-path: polygon(0 0, 100% 0, 100% 100%, 50% 74%, 0 100%);
    z-index: 1;
  }

  /* Deep 2.5D Stepped Deckle Page Stack (Octopath Diorama Thickness!) */
  .page-block-right {
    position: absolute;
    top: 8px;
    right: -18px;
    bottom: 6px;
    width: 20px;
    background: repeating-linear-gradient(
      90deg,
      var(--stack-col) 0px,
      var(--stack-col) 2px,
      rgba(50, 34, 18, 0.28) 3px
    );
    border-top: 2px solid #1a120d;
    border-right: 2px solid #1a120d;
    border-bottom: 2px solid #1a120d;
    box-shadow: inset 4px 0 8px rgba(24, 14, 8, 0.28);
    z-index: 1;
  }

  .page-block-bottom {
    position: absolute;
    left: 12px;
    right: -4px;
    bottom: -14px;
    height: 16px;
    background: repeating-linear-gradient(
      180deg,
      var(--stack-col) 0px,
      var(--stack-col) 2px,
      rgba(50, 34, 18, 0.28) 3px
    );
    border-bottom: 2px solid #1a120d;
    border-right: 2px solid #1a120d;
    transform: skewX(42deg);
    transform-origin: top left;
    z-index: 1;
  }

  .inner-endpaper {
    position: absolute;
    inset: 4px 0 4px 10px;
    background-image: url('/assets/materials/soft_washi_albedo.jpg');
    background-size: cover;
    border: 2px solid #1a120d;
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
    font-size: 0.94rem;
    color: #3d2c1e;
  }

  /* Okami Bold Sumi-Ink Outlined Cover Board + Eastward Bevel */
  .front-cover-board {
    position: relative;
    z-index: 3;
    width: 100%;
    height: 100%;
    background-color: var(--cloth-base);
    background-image:
      linear-gradient(132deg, rgba(255, 232, 184, 0.16) 0%, transparent 40%, rgba(10, 6, 4, 0.38) 100%),
      var(--cloth-url);
    background-size: 100% 100%, cover;
    border: 2.5px solid #16110e;
    box-shadow:
      inset 2px 2px 0 rgba(255, 236, 198, 0.22),
      inset -3px -3px 0 rgba(10, 6, 4, 0.42);
    transform-origin: left center;
    transition: transform 0.34s cubic-bezier(0.32, 0.04, 0.22, 1);
    overflow: visible;
  }

  .front-cover-board.swing-open {
    transform: rotateY(-122deg);
  }

  /* Rounded 2.5D Stitched Leather Spine + 4 Hemp Ties */
  .stitched-spine {
    position: absolute;
    left: 0;
    top: 0;
    bottom: 0;
    width: 44px;
    background: linear-gradient(90deg, #1b120d 0%, var(--spine-tint) 34%, #644732 56%, #2c1e14 90%, #140d09 100%);
    border-right: 2px solid #16110e;
    box-shadow: 4px 0 10px rgba(10, 6, 3, 0.42);
  }

  .spine-stitch-seam {
    position: absolute;
    top: 14px;
    bottom: 14px;
    right: 6px;
    border-right: 2px dashed rgba(242, 224, 188, 0.62);
  }

  .spine-rib {
    position: absolute;
    left: 0;
    right: 2px;
    height: 7px;
    transform: translateY(-50%);
    background: linear-gradient(180deg, rgba(255, 232, 194, 0.22), rgba(10, 6, 4, 0.56));
  }

  .hemp-tie {
    position: absolute;
    left: 0;
    width: 56px;
    height: 3.5px;
    transform: translateY(-50%);
    background: linear-gradient(180deg, #f3e7cf, #c2b090);
    border-top: 1px solid #1c140e;
    border-bottom: 1px solid #1c140e;
  }

  .hemp-eyelet {
    position: absolute;
    right: -3px;
    top: 50%;
    transform: translateY(-50%);
    width: 7px;
    height: 7px;
    background: #140e0a;
    border: 1.5px solid #e2cfa8;
  }

  /* Eastward Pixel-Stepped Brass Corners */
  .brass-corner {
    position: absolute;
    right: -2px;
    width: 26px;
    height: 26px;
    background: linear-gradient(135deg, #d8b267, #967238 62%, #634820);
    border: 2px solid #16110e;
    pointer-events: none;
    z-index: 4;
  }

  .brass-corner.tr { top: -2px; clip-path: polygon(0 0, 100% 0, 100% 100%, 40% 100%, 0 60%); }
  .brass-corner.br { bottom: -2px; clip-path: polygon(40% 0, 100% 0, 100% 100%, 0 100%, 0 40%); }

  .cover-face {
    height: 100%;
    padding: 20px 20px 14px 60px;
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .cover-header-row {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 10px;
  }

  .daisen-plaque {
    flex: 1;
    text-align: left;
    background-color: #f4ead6;
    background-image: url('/assets/materials/soft_washi_albedo.jpg');
    background-size: cover;
    border: 2px solid #17110d;
    outline: 1px solid rgba(168, 50, 38, 0.45);
    outline-offset: -5px;
    padding: 9px 12px;
    color: #1c1510;
    cursor: pointer;
    box-shadow: 3px 3px 0 rgba(16, 10, 6, 0.42);
  }

  .daisen-kicker {
    display: block;
    font-family: var(--font-pixel);
    font-size: 0.54rem;
    color: #a83226;
    letter-spacing: 0.1em;
    font-weight: 700;
  }

  .daisen-plaque h1 {
    margin: 2px 0 0;
    font-family: var(--font-brush);
    font-size: 1.38rem;
    font-weight: 400;
    line-height: 1.12;
  }

  .daisen-plaque p {
    margin: 3px 0 0;
    font-family: var(--font-serif);
    font-size: 0.74rem;
    color: #544232;
  }

  .cover-hanko-stack {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 4px;
  }

  .leaf-count {
    font-family: var(--font-mono);
    font-size: 0.56rem;
    color: rgba(246, 234, 210, 0.9);
    background: rgba(18, 13, 10, 0.55);
    padding: 1px 5px;
    border: 1px solid rgba(226, 190, 128, 0.35);
  }

  .front-cover-board.light-fabric .leaf-count {
    color: #201610;
    background: rgba(246, 236, 218, 0.76);
  }

  /* Recessed Obsidian-Sumi High-Render Shiori ASCII Edo Artwork Plate */
  .ascii-masterpiece-window {
    position: relative;
    flex: 1;
    min-height: 0;
    background: #121018;
    border: 2.5px solid #16110e;
    outline: 1.5px solid rgba(224, 184, 114, 0.52);
    outline-offset: -5px;
    padding: 0;
    overflow: hidden;
    cursor: pointer;
    box-shadow:
      inset 0 0 18px rgba(0, 0, 0, 0.65),
      4px 4px 0 rgba(12, 8, 5, 0.46);
    transition: transform 0.16s ease, box-shadow 0.16s ease;
  }

  .ascii-masterpiece-window:hover {
    transform: translateY(-2px);
    box-shadow:
      inset 0 0 18px rgba(0, 0, 0, 0.55),
      0 0 0 1px var(--art-accent),
      6px 6px 0 rgba(12, 8, 5, 0.52);
  }

  .ascii-cover-img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
  }

  .ascii-sun-sheen {
    position: absolute;
    inset: 0;
    background: linear-gradient(
      125deg,
      rgba(255, 228, 174, 0.14) 0%,
      transparent 36%,
      transparent 74%,
      rgba(12, 8, 14, 0.42) 100%
    );
    pointer-events: none;
  }

  .ascii-credit-plate {
    position: absolute;
    left: 8px;
    right: 8px;
    bottom: 8px;
    background: rgba(18, 15, 22, 0.88);
    border: 1.5px solid rgba(224, 184, 114, 0.56);
    padding: 5px 9px;
    display: flex;
    align-items: center;
    gap: 8px;
    text-align: left;
  }

  .acp-kanji {
    background: #a83226;
    color: #faf0dc;
    font-family: var(--font-brush);
    font-size: 0.78rem;
    padding: 1px 5px;
    border: 1px solid rgba(255, 232, 198, 0.42);
    flex-shrink: 0;
  }

  .acp-title {
    font-family: var(--font-serif);
    font-size: 0.76rem;
    color: #f6ebd4;
    font-weight: 600;
    white-space: nowrap;
  }

  .acp-artist {
    margin-left: auto;
    font-family: var(--font-mono);
    font-size: 0.56rem;
    color: #d6bc8e;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .open-whisper {
    text-align: center;
    font-family: var(--font-mono);
    font-size: 0.62rem;
    letter-spacing: 0.06em;
    color: rgba(246, 234, 210, 0.78);
  }

  .front-cover-board.light-fabric .open-whisper {
    color: rgba(34, 22, 14, 0.78);
  }

  /* Fore-Edge Carved Bone & Brass Clasp */
  .brass-clasp {
    position: absolute;
    right: -22px;
    top: 50%;
    transform: translateY(-50%);
    width: 36px;
    height: 60px;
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
    border: 2.5px solid #a83226;
    border-right: none;
  }

  .clasp-pin {
    position: relative;
    width: 12px;
    height: 46px;
    background: linear-gradient(90deg, #dfd2b6, #fbf4e4 55%, #bfa984);
    border: 2px solid #1a120d;
    display: flex;
    align-items: center;
    justify-content: center;
    box-shadow: 3px 3px 0 rgba(12, 8, 5, 0.42);
  }

  .clasp-ring {
    width: 14px;
    height: 10px;
    background: linear-gradient(90deg, #8f6e3c, #dcb464 50%, #7d5f32);
    border-top: 1.5px solid #1a120d;
    border-bottom: 1.5px solid #1a120d;
  }

  /* Eastward Pixel-Beveled Floating Dock */
  .floating-cover-dock {
    position: relative;
    z-index: 8;
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 6px 8px;
    background: #f5ebd8;
    border: 2px solid #17120e;
    box-shadow:
      inset 2px 2px 0 rgba(255, 252, 244, 0.8),
      4px 4px 0 rgba(18, 12, 8, 0.36);
  }

  .dock-pill {
    background: #fcf6e8;
    border: 1.5px solid #2b1f16;
    color: #1f1712;
    padding: 4px 10px;
    font-family: var(--font-brush);
    font-size: 0.78rem;
    cursor: pointer;
    white-space: nowrap;
    box-shadow: 2px 2px 0 rgba(24, 16, 10, 0.22);
  }

  .dock-pill:hover,
  .dock-pill.active {
    border-color: #a83226;
    color: #a83226;
    transform: translate(-1px, -1px);
  }

  .dock-pill.primary {
    background: #211812;
    color: #f8edd6;
    border-color: #140e0a;
  }

  .dock-pill.primary:hover {
    background: #a83226;
    border-color: #140e0a;
    color: #fff;
  }

  .dock-icon {
    width: 26px;
    height: 26px;
    background: #fcf6e8;
    border: 1.5px solid #2b1f16;
    color: #2b1f16;
    font-size: 0.78rem;
    display: grid;
    place-items: center;
    cursor: pointer;
    box-shadow: 2px 2px 0 rgba(24, 16, 10, 0.22);
  }

  .dock-icon.drag { cursor: grab; }
  .dock-icon.close:hover { background: #a83226; color: #fff; }

  /* 10-Masterpiece High-Render Edo ASCII Cover Picker */
  .art-popover {
    position: absolute;
    bottom: 66px;
    left: 50%;
    transform: translateX(-50%);
    z-index: 25;
    width: min(560px, 92vw);
    background: #17141d;
    border: 2.5px solid #100d14;
    outline: 1.5px solid rgba(224, 184, 114, 0.55);
    outline-offset: -4px;
    padding: 12px 14px;
    box-shadow:
      6px 6px 0 rgba(10, 7, 12, 0.45),
      0 22px 48px rgba(10, 6, 12, 0.48);
    color: #f5ead4;
  }

  .ap-head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 10px;
    font-family: var(--font-brush);
    font-size: 0.92rem;
    color: #f2d9a4;
  }

  .ap-head button {
    background: #241f2d;
    color: #f5ead4;
    border: 1.5px solid rgba(224, 184, 114, 0.48);
    width: 24px;
    height: 24px;
    cursor: pointer;
  }

  .ap-grid {
    display: grid;
    grid-template-columns: repeat(5, minmax(0, 1fr));
    gap: 8px;
  }

  .ap-item {
    background: #110f16;
    border: 1.5px solid rgba(224, 184, 114, 0.28);
    padding: 4px;
    display: flex;
    flex-direction: column;
    align-items: stretch;
    gap: 3px;
    cursor: pointer;
    color: #f5ead4;
    text-align: left;
  }

  .ap-item:hover { border-color: #e4ba72; transform: translateY(-2px); }
  .ap-item.selected { border-color: #d65a4f; box-shadow: 0 0 0 1px #d65a4f; }

  .ap-thumb {
    width: 100%;
    aspect-ratio: 1036 / 1240;
    object-fit: contain;
    background: #110f16;
    display: block;
    border: 1px solid rgba(255, 255, 255, 0.08);
  }

  .ap-name {
    font-family: var(--font-serif);
    font-size: 0.62rem;
    font-weight: 600;
    line-height: 1.15;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .ap-artist {
    font-family: var(--font-mono);
    font-size: 0.5rem;
    color: #c2b090;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
</style>
