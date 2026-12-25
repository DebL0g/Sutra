<script lang="ts">
  import type { Book, SumiSceneKind } from '../lib/bridge';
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

  function triggerOpen() {
    if (opening || unclasping) return;
    playClaspSound();
    unclasping = true;
    setTimeout(() => {
      onOpen();
      setTimeout(() => {
        unclasping = false;
      }, 650);
    }, 150);
  }
</script>

<div class="cover-desk-stage">
  <!-- Quiet wooden desk top-left navigation glyph -->
  <div class="desk-corner-nav">
    <button type="button" class="desk-pill" onclick={onOpenShelf}>
      書架 Library Shelf
    </button>
    <span class="desk-whisper">Click the ivory clasp or cover to open volume</span>
  </div>

  <div class={['volume-sculpture', opening && 'opening']}>
    <!-- Folded Fukurotoji Multi-Leaf Paper Stack (Right & Bottom Fore-Edge) -->
    <div class="fukurotoji-edge-right" aria-hidden="true"></div>
    <div class="fukurotoji-edge-bottom" aria-hidden="true"></div>

    <!-- Real Kozo Washi Inner Endpaper revealed as the cloth cover bends open -->
    <div
      class="kozo-endpaper"
      style="background-color: {palette.paperBase}; color: {palette.inkPrimary};"
      aria-hidden="true"
    >
      <div class="endpaper-seal">
        <HankoSeal glyph={book.seal_inscription} size={56} title="Endpaper Seal" />
        <span>सूत्र · Unfolding Washi...</span>
      </div>
    </div>

    <!-- Authentic Edo Wahon / Chinese Xianzhuang Cloth-Bound Cover -->
    <article
      class={['wahon-antique-cover', opening && 'opening']}
      style="
        --cloth-url: url('{fabric.textureUrl}');
        --cloth-tint: {fabric.tintOverlay};
        --cloth-base: {fabric.base};
        --stitch-color: {fabric.stitch};
      "
      aria-label="SUTRA Journal Cover"
    >
      <!-- Real Woven Corner Protectors (Kadogire) -->
      <span class="kadogire top" aria-hidden="true"></span>
      <span class="kadogire bottom" aria-hidden="true"></span>

      <!-- Sculpted 4-Hole Yotsume-toji Stab Binding with Puncture Dimples & Spine Scallop Notches -->
      <div class="yotsume-binding" aria-hidden="true">
        <svg class="stab-svg" viewBox="0 0 82 650" preserveAspectRatio="none">
          <defs>
            <linearGradient id="silkYarnH" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#faf0d7" />
              <stop offset="45%" stop-color={fabric.stitch} />
              <stop offset="100%" stop-color="#6b512c" />
            </linearGradient>
            <linearGradient id="silkYarnV" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stop-color="#faf0d7" />
              <stop offset="50%" stop-color={fabric.stitch} />
              <stop offset="100%" stop-color="#6b512c" />
            </linearGradient>
            <radialGradient id="punctureDimple">
              <stop offset="0%" stop-color="rgba(0,0,0,0.92)" />
              <stop offset="55%" stop-color="rgba(0,0,0,0.48)" />
              <stop offset="100%" stop-color="rgba(0,0,0,0)" />
            </radialGradient>
            <filter id="yarnShadow" x="-25%" y="-25%" width="160%" height="160%">
              <feDropShadow dx="1.4" dy="2.2" stdDeviation="2" flood-color="#000" flood-opacity="0.72" />
            </filter>
          </defs>

          <!-- Hinged cloth bend crease where front board flexes when opened -->
          <rect x="67" y="0" width="5" height="650" fill="rgba(0,0,0,0.34)" />
          <line x1="72" y1="0" x2="72" y2="650" stroke="rgba(255,244,224,0.16)" stroke-width="1" />

          <!-- Vertical twisted silk spine thread running between the 4 needle holes -->
          <rect x="48" y="20" width="5.5" height="610" rx="2.7" fill="url(#silkYarnV)" filter="url(#yarnShadow)" />
          <line x1="50.5" y1="22" x2="50.5" y2="628" stroke="rgba(255,252,240,0.45)" stroke-width="1" stroke-dasharray="4 4" />

          <!-- Headcap & Tailcap corner-wrapped silk stitches -->
          <rect x="0" y="20" width="53" height="5.5" rx="2.2" fill="url(#silkYarnH)" filter="url(#yarnShadow)" />
          <rect x="0" y="624.5" width="53" height="5.5" rx="2.2" fill="url(#silkYarnH)" filter="url(#yarnShadow)" />

          <!-- Four Puncture-Dimpled Eyelets + Tight Silk Loops Pinching the Spine -->
          {#each [130, 260, 390, 520] as y (y)}
            <!-- Radial fabric pucker shadow around needle hole -->
            <circle cx="50.7" cy={y} r="15" fill="url(#punctureDimple)" />
            <!-- Spine compression notch on far left edge -->
            <ellipse cx="1" cy={y} rx="3.5" ry="7" fill="rgba(0,0,0,0.55)" />
            <!-- Tightly pulled twisted horizontal silk cord -->
            <rect x="0" y={y - 3.2} width="53" height="6.4" rx="2.6" fill="url(#silkYarnH)" filter="url(#yarnShadow)" />
            <!-- Helical silk ply highlight -->
            <line x1="3" y1={y - 1.2} x2="48" y2={y - 1.2} stroke="rgba(255,252,240,0.52)" stroke-width="1" stroke-dasharray="3.5 3.5" />
            <!-- Deep punched needle eyelet -->
            <circle cx="50.7" cy={y} r="4.2" fill="#0d0907" />
          {/each}
        </svg>
      </div>

      <!-- Cloth Cover Face: Pasted Aged Washi Daisen Slip + Woodblock Ezōshi Washi Illustration -->
      <div class="cover-composition">
        <!-- Upper Section: Traditional Pasted Washi Daisen Title Strip + Carved Hanko -->
        <div class="cover-top-row">
          <button
            type="button"
            class="pasted-daisen"
            onclick={triggerOpen}
            aria-label={`Open ${book.title}`}
          >
            <span class="daisen-border">
              <span class="daisen-sub-kicker">SUTRA · सूत्र</span>
              <h1>{book.title}</h1>
              {#if book.subtitle}
                <p>{book.subtitle}</p>
              {/if}
            </span>
          </button>

          <div class="cover-seal-col">
            <HankoSeal glyph={book.seal_inscription} size={50} title="Book Seal" filled={true} />
            <span class="folio-badge">{palette.kanji} · {entryCount} {entryCount === 1 ? 'folio' : 'folios'}</span>
          </div>
        </div>

        <!-- Lower Centerpiece: Authentic Pasted Aged-Washi Ezōshi Woodblock Plate (ZERO black monitor box!) -->
        <button
          type="button"
          class="ezoshi-washi-plate"
          onclick={triggerOpen}
          aria-label="Open book from Sumi-e cover engraving"
        >
          <div class="ezoshi-inner-border">
            <SumiAsciiCanvas
              scene={coverScene}
              theme={book.theme}
              mode={asciiMode}
              intensity={0.78}
              densityScale={1.08}
              ariaLabel="Sumi-e cover ASCII engraving"
            />
            <span class="ezoshi-caption">{sceneMeta.kanji} · {sceneMeta.name}</span>
          </div>
        </button>
      </div>

      <!-- Sculpted Carved Bone Kohaze Toggle Clasp + Crimson Silk Cord (Animates sliding out on click!) -->
      <button
        type="button"
        class={['kohaze-clasp', unclasping && 'unclasping']}
        onclick={triggerOpen}
        aria-label="Unclasp & Open"
        title="Unclasp ivory toggle to open book"
      >
        <span class="silk-cord-loop" aria-hidden="true"></span>
        <span class="bone-pin" aria-hidden="true">
          <span class="pin-wrap"></span>
        </span>
      </button>
    </article>
  </div>
</div>

<style>
  .cover-desk-stage {
    position: relative;
    width: 100%;
    height: 100%;
    display: grid;
    place-items: center;
    padding: 30px 36px;
    perspective: 2400px;
  }

  .desk-corner-nav {
    position: absolute;
    top: 18px;
    left: 24px;
    right: 24px;
    display: flex;
    justify-content: space-between;
    align-items: center;
    pointer-events: none;
  }

  .desk-pill {
    pointer-events: auto;
    background: rgba(24, 15, 9, 0.72);
    border: 1px solid rgba(212, 174, 112, 0.36);
    color: #efe1c6;
    font-family: var(--font-serif);
    font-size: 0.8rem;
    letter-spacing: 0.06em;
    padding: 6px 14px;
    border-radius: 3px;
    cursor: pointer;
    box-shadow: 0 6px 18px rgba(0, 0, 0, 0.45);
    transition: background 0.16s ease;
  }

  .desk-pill:hover {
    background: rgba(158, 43, 34, 0.82);
  }

  .desk-whisper {
    font-size: 0.76rem;
    font-style: italic;
    letter-spacing: 0.08em;
    color: rgba(235, 218, 190, 0.62);
    text-shadow: 0 1px 4px rgba(0, 0, 0, 0.8);
  }

  .volume-sculpture {
    position: relative;
    width: min(504px, 90vw);
    height: min(654px, 84vh);
    transform-style: preserve-3d;
  }

  /* Folded Fukurotoji Double-Leaf Fore-Edge Thickness */
  .fukurotoji-edge-right {
    position: absolute;
    top: 8px;
    bottom: 6px;
    right: -13px;
    width: 14px;
    background: repeating-linear-gradient(
      90deg,
      #c6b28d 0px,
      #efe3ca 1.8px,
      #b59e78 2.6px,
      #e6d6b5 4.4px
    );
    border-radius: 0 5px 5px 0;
    box-shadow:
      inset 3px 0 6px rgba(34, 22, 10, 0.42),
      6px 8px 18px rgba(0, 0, 0, 0.56);
  }

  .fukurotoji-edge-bottom {
    position: absolute;
    left: 16px;
    right: -11px;
    bottom: -12px;
    height: 13px;
    background: repeating-linear-gradient(
      180deg,
      #c5b08a 0px,
      #ede0c6 2.2px,
      #ae9670 3.4px
    );
    border-radius: 0 0 7px 3px;
    box-shadow:
      inset 0 3px 6px rgba(34, 22, 10, 0.44),
      0 18px 34px rgba(0, 0, 0, 0.68);
  }

  .kozo-endpaper {
    position: absolute;
    inset: 4px 0 2px 10px;
    background-image: url('/assets/materials/washi_kozo.jpg');
    background-size: cover;
    border-radius: 3px 10px 10px 3px;
    box-shadow:
      inset 26px 0 44px rgba(42, 26, 12, 0.36),
      0 26px 56px rgba(0, 0, 0, 0.65);
    display: grid;
    place-items: center;
  }

  .endpaper-seal {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 12px;
    font-style: italic;
    font-size: 0.85rem;
    letter-spacing: 0.14em;
    opacity: 0.78;
  }

  .wahon-antique-cover {
    position: relative;
    width: 100%;
    height: 100%;
    display: grid;
    grid-template-columns: 82px 1fr;
    background-color: var(--cloth-base);
    background-image:
      linear-gradient(108deg, rgba(255, 245, 225, 0.12) 0%, transparent 36%, rgba(0, 0, 0, 0.34) 100%),
      linear-gradient(0deg, var(--cloth-tint), var(--cloth-tint)),
      var(--cloth-url);
    background-size: 100% 100%, 100% 100%, cover;
    border-radius: 4px 9px 9px 4px;
    box-shadow:
      0 32px 68px rgba(0, 0, 0, 0.72),
      inset 2px 2px 2px rgba(255, 244, 220, 0.18),
      inset -4px -4px 10px rgba(0, 0, 0, 0.48);
    transform-origin: left center;
    transition:
      transform 0.74s cubic-bezier(0.22, 0.82, 0.26, 1),
      box-shadow 0.74s ease;
    backface-visibility: hidden;
  }

  .wahon-antique-cover.opening {
    transform: rotateY(-150deg) skewY(-1.5deg);
    box-shadow: -36px 26px 64px rgba(0, 0, 0, 0.52);
  }

  /* Woven Cloth Corner Guards (Kadogire) */
  .kadogire {
    position: absolute;
    left: 0;
    width: 34px;
    height: 34px;
    background: rgba(16, 11, 8, 0.42);
    border-right: 1px solid rgba(242, 226, 196, 0.25);
    z-index: 2;
    pointer-events: none;
  }

  .kadogire.top {
    top: 0;
    border-bottom: 1px solid rgba(242, 226, 196, 0.25);
    border-top-left-radius: 4px;
  }

  .kadogire.bottom {
    bottom: 0;
    border-top: 1px solid rgba(242, 226, 196, 0.25);
    border-bottom-left-radius: 4px;
  }

  .yotsume-binding {
    position: relative;
    height: 100%;
    z-index: 3;
    background: linear-gradient(90deg, rgba(0, 0, 0, 0.42), rgba(0, 0, 0, 0.08) 65%, rgba(0, 0, 0, 0.24));
  }

  .stab-svg {
    display: block;
    width: 100%;
    height: 100%;
  }

  .cover-composition {
    padding: 26px 26px 24px 16px;
    display: flex;
    flex-direction: column;
    gap: 18px;
    min-width: 0;
  }

  .cover-top-row {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    gap: 14px;
  }

  /* Pasted Aged Washi Paper Daisen Title Slip */
  .pasted-daisen {
    appearance: none;
    flex: 1;
    text-align: left;
    padding: 5px;
    background-color: #ebe0c9;
    background-image:
      linear-gradient(150deg, rgba(255, 250, 240, 0.22), rgba(140, 108, 68, 0.14)),
      url('/assets/materials/washi_kozo.jpg');
    background-size: cover;
    border: 1px solid #c2aa80;
    box-shadow:
      0 8px 20px rgba(0, 0, 0, 0.45),
      inset 0 1px 0 rgba(255, 252, 242, 0.65);
    cursor: pointer;
    transition: transform 0.2s ease, box-shadow 0.2s ease;
  }

  .pasted-daisen:hover {
    transform: translateY(-2px);
    box-shadow: 0 12px 26px rgba(0, 0, 0, 0.52);
  }

  .daisen-border {
    display: block;
    padding: 12px 14px;
    border: 1.5px solid #2b2016;
    outline: 1px solid rgba(158, 43, 34, 0.48);
    outline-offset: -4px;
    color: #1f1812;
  }

  .daisen-sub-kicker {
    display: block;
    font-family: var(--font-mono);
    font-size: 0.6rem;
    letter-spacing: 0.24em;
    color: #9e2b22;
    margin-bottom: 4px;
  }

  h1 {
    margin: 0;
    font-size: 1.46rem;
    line-height: 1.18;
    font-weight: 700;
  }

  .daisen-border p {
    margin: 4px 0 0;
    font-size: 0.78rem;
    color: #5b4b3b;
    font-style: italic;
  }

  .cover-seal-col {
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    gap: 8px;
  }

  .folio-badge {
    font-family: var(--font-mono);
    font-size: 0.64rem;
    letter-spacing: 0.06em;
    color: rgba(246, 236, 218, 0.85);
    text-shadow: 0 1px 4px rgba(0, 0, 0, 0.85);
  }

  /* Authentic Pasted Aged-Washi Ezōshi Woodblock Plate (Zero Black Screen!) */
  .ezoshi-washi-plate {
    appearance: none;
    position: relative;
    flex: 1;
    width: 100%;
    min-height: 310px;
    padding: 8px;
    background-color: #ebe0c9;
    background-image:
      radial-gradient(ellipse at 50% 45%, transparent 52%, rgba(92, 64, 34, 0.24) 100%),
      url('/assets/materials/washi_kozo.jpg');
    background-size: cover;
    border: 1px solid #bba37a;
    box-shadow:
      0 10px 26px rgba(0, 0, 0, 0.48),
      inset 0 0 18px rgba(74, 52, 26, 0.22);
    cursor: pointer;
    display: flex;
    transition: transform 0.2s ease, box-shadow 0.2s ease;
  }

  .ezoshi-washi-plate:hover {
    transform: translateY(-2px);
    box-shadow: 0 14px 32px rgba(0, 0, 0, 0.56);
  }

  .ezoshi-inner-border {
    position: relative;
    flex: 1;
    border: 1.5px solid #2b2016;
    outline: 1px solid rgba(43, 32, 22, 0.35);
    outline-offset: -4px;
    padding: 6px;
    overflow: hidden;
  }

  .ezoshi-caption {
    position: absolute;
    right: 8px;
    bottom: 6px;
    font-family: var(--font-mono);
    font-size: 0.62rem;
    letter-spacing: 0.08em;
    color: #5b4b3b;
    background: rgba(235, 224, 201, 0.86);
    padding: 2px 7px;
    border: 1px solid rgba(91, 75, 59, 0.3);
  }

  /* Sculpted Bone Kohaze Clasp with Slide-Out Animation */
  .kohaze-clasp {
    position: absolute;
    right: -21px;
    top: 50%;
    transform: translateY(-50%);
    width: 38px;
    height: 112px;
    background: transparent;
    border: none;
    padding: 0;
    cursor: pointer;
    display: flex;
    align-items: center;
    justify-content: center;
    z-index: 8;
  }

  .silk-cord-loop {
    position: absolute;
    left: 2px;
    width: 20px;
    height: 18px;
    border: 3.5px solid #96271f;
    border-left: none;
    border-radius: 0 10px 10px 0;
    box-shadow: 0 2px 6px rgba(0, 0, 0, 0.58);
  }

  .bone-pin {
    position: relative;
    margin-left: 12px;
    width: 16px;
    height: 86px;
    border-radius: 8px;
    background: linear-gradient(90deg, #faf1dd 0%, #e0cca3 54%, #a88f62 100%);
    border: 1px solid #6f5a38;
    box-shadow:
      4px 6px 14px rgba(0, 0, 0, 0.58),
      inset 1px 0 1px rgba(255, 255, 255, 0.9);
    display: grid;
    place-items: center;
    transition: transform 0.16s cubic-bezier(0.22, 0.84, 0.28, 1);
  }

  .kohaze-clasp:hover .bone-pin {
    transform: translateX(3px) rotate(3deg);
  }

  .kohaze-clasp.unclasping .bone-pin {
    transform: translateX(14px) translateY(-10px) rotate(18deg);
  }

  .pin-wrap {
    width: 100%;
    height: 11px;
    background: linear-gradient(90deg, #871f18, #be362c, #6e1712);
  }
</style>
