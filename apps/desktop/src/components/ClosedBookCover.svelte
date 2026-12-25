<script lang="ts">
  import type { Book, SumiSceneKind } from '../lib/bridge';
  import { playClaspSound } from '../lib/edoAudio';
  import type { AsciiRenderMode } from '../lib/gpuAsciiEngine';
  import { magnetic, velocityTilt } from '../lib/sutraMotion';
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
      }, 540);
    }, 110);
  }
</script>

<div class="cover-sanctuary-stage">
  <div class={['wahon-volume', opening && 'opening']} {@attach velocityTilt(5)}>
    <!-- Folded Fukurotoji Multi-Leaf Fore-Edge Stack -->
    <div class="fukurotoji-edge-right" aria-hidden="true"></div>
    <div class="fukurotoji-edge-bottom" aria-hidden="true"></div>

    <!-- Sunlit Cream Kozo Washi Endpaper revealed cleanly as cover unfolds in 3D -->
    <div
      class="washi-endpaper"
      style="background-color: {palette.paperBase}; color: {palette.inkPrimary};"
      aria-hidden="true"
    >
      <div class="endpaper-frame">
        <HankoSeal glyph={book.seal_inscription} size={56} title="Endpaper Seal" />
        <span class="endpaper-whisper">सूत्र · Unfolding Washi…</span>
      </div>
    </div>

    <!-- Authentic Antique Edo Wahon Front Cover -->
    <article
      class={['wahon-cover', opening && 'opening', fabric.lightCover && 'light-cover']}
      style="
        --cover-tex: url('{fabric.textureUrl}');
        --cover-tint: {fabric.tintOverlay};
        --cover-base: {fabric.base};
      "
      aria-label="SUTRA Journal Cover"
    >
      <!-- Authentic Delicate Thin-Thread Yotsume-toji Spine Stitching -->
      <svg class="delicate-yotsume" viewBox="0 0 44 620" preserveAspectRatio="none" aria-hidden="true">
        <line x1="35" y1="0" x2="35" y2="620" stroke="rgba(14, 10, 8, 0.28)" stroke-width="1.4" />
        <line x1="36.5" y1="0" x2="36.5" y2="620" stroke="rgba(255, 250, 238, 0.14)" stroke-width="0.9" />
        <line x1="24" y1="18" x2="24" y2="602" stroke={fabric.stitch} stroke-width="2" opacity="0.9" />
        <line x1="0" y1="18" x2="25" y2="18" stroke={fabric.stitch} stroke-width="2" opacity="0.9" />
        <line x1="0" y1="602" x2="25" y2="602" stroke={fabric.stitch} stroke-width="2" opacity="0.9" />
        {#each [124, 248, 372, 496] as y (y)}
          <line x1="0" y1={y + 1.4} x2="24" y2={y + 1.4} stroke="rgba(12, 8, 5, 0.42)" stroke-width="2.4" />
          <line x1="0" y1={y} x2="24.5" y2={y} stroke={fabric.stitch} stroke-width="2.1" stroke-linecap="round" />
          <circle cx="24" cy={y} r="2.1" fill="#18120d" />
        {/each}
      </svg>

      <div class="cover-face">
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

        <!-- Pasted Aged-Washi Ezōshi Woodblock ASCII Art Plate (Zero black screen, locked 60fps!) -->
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

        <div class="cover-foot-row">
          <button type="button" class="cover-ghost-link" onclick={onOpenShelf} {@attach magnetic(0.18)}>
            書架 Switch Volume
          </button>
          <span class="cover-open-whisper">Unclasp ivory toggle to open</span>
        </div>
      </div>

      <!-- Sculpted Ivory Bone Kohaze Toggle Clasp + Crimson Silk Cord -->
      <button
        type="button"
        class={['kohaze-clasp', unclasping && 'unclasping']}
        onclick={triggerOpen}
        {@attach magnetic(0.26)}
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
  .cover-sanctuary-stage {
    width: 100%;
    height: 100%;
    display: grid;
    place-items: center;
    perspective: 2200px;
  }

  .wahon-volume {
    position: relative;
    width: min(468px, 84vw);
    height: min(618px, 76vh);
    transform-style: preserve-3d;
    will-change: transform;
  }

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
    box-shadow: 6px 10px 24px rgba(0, 0, 0, 0.45);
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
    box-shadow: 0 18px 36px rgba(0, 0, 0, 0.56);
  }

  .washi-endpaper {
    position: absolute;
    inset: 3px 0 2px 6px;
    background-image: url('/assets/materials/edo_washi_page.jpg');
    background-size: cover;
    border-radius: 2px 6px 6px 2px;
    padding: 20px;
    display: flex;
    box-shadow: inset 20px 0 32px rgba(48, 34, 18, 0.2);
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
    font-family: var(--font-brand);
    font-size: 1rem;
    font-style: italic;
    letter-spacing: 0.1em;
    opacity: 0.78;
  }

  .wahon-cover {
    position: relative;
    width: 100%;
    height: 100%;
    display: grid;
    grid-template-columns: 42px 1fr;
    background-color: var(--cover-base);
    background-image:
      linear-gradient(118deg, rgba(255, 250, 238, 0.1) 0%, transparent 45%, rgba(0, 0, 0, 0.22) 100%),
      linear-gradient(0deg, var(--cover-tint), var(--cover-tint)),
      var(--cover-tex);
    background-size: 100% 100%, 100% 100%, cover;
    border-radius: 3px 8px 8px 3px;
    border: 1px solid rgba(246, 232, 206, 0.16);
    box-shadow:
      0 26px 58px rgba(0, 0, 0, 0.54),
      inset 1px 1px 1px rgba(255, 250, 238, 0.22);
    transform-origin: left center;
    transform: translate3d(0, 0, 0) rotateY(0deg);
    transition: transform 0.5s var(--ease);
    backface-visibility: hidden;
    will-change: transform;
  }

  .wahon-cover.opening {
    transform: translate3d(0, 0, 0) rotateY(-150deg);
  }

  .delicate-yotsume {
    width: 100%;
    height: 100%;
    display: block;
    background: linear-gradient(90deg, rgba(0, 0, 0, 0.2), transparent 74%, rgba(0, 0, 0, 0.08));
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

  .daisen-strip {
    appearance: none;
    flex: 1;
    text-align: left;
    padding: 4px;
    background-color: #f4ecdc;
    background-image: url('/assets/materials/edo_washi_page.jpg');
    background-size: cover;
    border: 1px solid rgba(56, 44, 32, 0.44);
    box-shadow: 0 6px 16px rgba(0, 0, 0, 0.34);
    cursor: pointer;
    transition: transform 0.18s var(--ease);
  }

  .daisen-strip:hover {
    transform: translate3d(0, -2px, 0);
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
    margin-bottom: 2px;
  }

  h1 {
    margin: 0;
    font-family: var(--font-display);
    font-size: 1.42rem;
    line-height: 1.18;
    font-weight: 600;
  }

  .daisen-inner p {
    margin: 3px 0 0;
    font-family: var(--font-brand);
    font-size: 0.96rem;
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
  }

  .light-cover .folio-tag,
  .light-cover .cover-open-whisper,
  .light-cover .cover-ghost-link {
    color: #3d3126;
  }

  .ezoshi-washi-plate {
    appearance: none;
    position: relative;
    flex: 1;
    width: 100%;
    min-height: 290px;
    padding: 7px;
    background-color: #f5ede0;
    background-image: url('/assets/materials/edo_washi_page.jpg');
    background-size: cover;
    border: 1px solid rgba(58, 46, 34, 0.42);
    box-shadow: 0 8px 20px rgba(0, 0, 0, 0.34);
    cursor: pointer;
    display: flex;
    transition: transform 0.18s var(--ease);
  }

  .ezoshi-washi-plate:hover {
    transform: translate3d(0, -2px, 0);
  }

  .ezoshi-kyokaku-frame {
    position: relative;
    flex: 1;
    border: 1.8px solid #241c16;
    outline: 1px solid rgba(36, 28, 22, 0.36);
    outline-offset: -4px;
    padding: 4px;
    overflow: hidden;
  }

  .ezoshi-tanzaku {
    position: absolute;
    right: 7px;
    bottom: 6px;
    font-family: var(--font-serif);
    font-size: 0.66rem;
    letter-spacing: 0.04em;
    color: #4d3e31;
    background: rgba(245, 237, 224, 0.94);
    padding: 2px 8px;
    border: 1px solid rgba(64, 50, 36, 0.3);
  }

  .cover-foot-row {
    display: flex;
    justify-content: space-between;
    align-items: center;
  }

  .cover-ghost-link {
    background: rgba(255, 250, 240, 0.12);
    border: 1px solid rgba(255, 248, 232, 0.22);
    color: rgba(248, 242, 230, 0.92);
    font-family: var(--font-serif);
    font-size: 0.72rem;
    padding: 4px 10px;
    border-radius: 7px;
    cursor: pointer;
    transition: border-color 0.16s ease, background 0.16s ease;
  }

  .cover-ghost-link:hover {
    border-color: var(--accent-2);
    background: rgba(255, 250, 240, 0.2);
  }

  .cover-open-whisper {
    font-family: var(--font-brand);
    font-size: 0.88rem;
    font-style: italic;
    color: rgba(245, 238, 224, 0.78);
  }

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
    border: 3px solid #b53a2d;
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
    box-shadow: 3px 6px 14px rgba(0, 0, 0, 0.45);
    display: grid;
    place-items: center;
    transition: transform 0.18s var(--ease);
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
