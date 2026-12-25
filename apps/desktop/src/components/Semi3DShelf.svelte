<script lang="ts">
  /**
   * SUTRA HD-2D Semi-3D Spine-Out Library Shelf ("Grab from the Middle")
   * Cozy Okami x Eastward x Octopath 2.5D cedar wooden shelf featuring:
   *  - Upright spine-facing volumes (hover slides forward smoothly, click pulls out!)
   *  - Potted gnarled Edo Pine Bonsai tree on the left ledge
   *  - Peaceful curled Sleeping Calico Cat napping gently on the right ledge
   *  - Instant 0ms hover/click response with zero 3D lag!
   */
  import {
    closeWindow,
    minimizeWindow,
    startDragWindow,
    type Book,
    type BookTheme,
    type CoverFabric,
    type CreateBookRequest,
  } from '../lib/bridge';
  import { playClaspSound, playPaperTurnSound } from '../lib/edoAudio';
  import { EDO_ARTWORK_LIST, type EdoArtId } from '../lib/moods';
  import { BOOK_THEMES, COVER_FABRICS } from '../lib/themes';

  interface Props {
    books: Book[];
    activeBookId: string | null;
    onSelectBook: (book: Book, openImmediately: boolean) => void;
    onCreateBook: (req: CreateBookRequest, coverArtId: EdoArtId) => Promise<void>;
  }

  let { books, activeBookId, onSelectBook, onCreateBook }: Props = $props();

  let hoveredId = $state<string | null>(null);
  let pullingId = $state<string | null>(null);
  let creating = $state(false);
  let newTitle = $state('');
  let newSubtitle = $state('');
  let newTheme = $state<BookTheme>('washi_ink');
  let newFabric = $state<CoverFabric>('indigo_cloth');
  let newSeal = $state('心');
  let newCoverArt = $state<EdoArtId>('tiger');
  let submitting = $state(false);

  const themes = Object.values(BOOK_THEMES);
  const fabrics = Object.values(COVER_FABRICS);

  const shelfSpines = $derived(
    books.map((book, idx) => ({
      book,
      fabric: COVER_FABRICS[book.cover_fabric],
      palette: BOOK_THEMES[book.theme],
      heightPx: 294 + ((idx * 17) % 4) * 12,
      idx,
    })),
  );

  const hoveredBook = $derived(
    hoveredId ? (books.find((b) => b.id === hoveredId) ?? null) : null,
  );

  function grabBook(book: Book, openImmediately: boolean) {
    if (pullingId) return;
    playClaspSound();
    pullingId = book.id;
    setTimeout(() => {
      pullingId = null;
      onSelectBook(book, openImmediately);
    }, 220);
  }

  async function submitNewBook() {
    if (!newTitle.trim() || submitting) return;
    submitting = true;
    try {
      playClaspSound();
      await onCreateBook(
        {
          title: newTitle.trim(),
          subtitle: newSubtitle.trim(),
          theme: newTheme,
          cover_fabric: newFabric,
          seal_inscription: newSeal.trim() || '経',
        },
        newCoverArt,
      );
      newTitle = '';
      newSubtitle = '';
      creating = false;
    } finally {
      submitting = false;
    }
  }

  function handleDrag(e: PointerEvent) {
    if (e.button !== 0) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest('button, input, select')) return;
    void startDragWindow();
  }
</script>

<section class="hd2d-shelf-stage" aria-label="SUTRA Library Shelf" role="presentation" onpointerdown={handleDrag}>
  <!-- Top Quiet Header Bar -->
  <header class="shelf-header">
    <div class="shelf-title-pill">
      <span class="shelf-chop">書</span>
      <div>
        <h1>SUTRA Library</h1>
        <small>Pull any volume from the shelf to read</small>
      </div>
    </div>

    {#if hoveredBook}
      <div class="hover-readout" role="status">
        <strong>{hoveredBook.title}</strong>
        <span>{hoveredBook.subtitle || 'Click spine to pull out'}</span>
      </div>
    {/if}

    <div class="shelf-win-actions">
      <button type="button" class="shelf-btn primary" onclick={() => (creating = !creating)}>
        {creating ? 'Close ×' : '＋ Bind New Volume'}
      </button>
      <button type="button" class="win-btn" onclick={() => void minimizeWindow()} aria-label="Minimize">−</button>
      <button type="button" class="win-btn close" onclick={() => void closeWindow()} aria-label="Close">×</button>
    </div>
  </header>

  <!-- HD-2D Semi-3D Cedar Wooden Library Alcove (Octopath x Eastward warm lighting!) -->
  <div class="cedar-alcove">
    <div class="alcove-top-cornice" aria-hidden="true"></div>
    <div class="alcove-warm-beam" aria-hidden="true"></div>

    <div class="alcove-interior">
      <!-- Left Shelf Companion: Gnarled Edo Pine Bonsai Tree -->
      <div class="shelf-companion left-bonsai" aria-hidden="true">
        <img src="/assets/hd2d/shelf_bonsai.png" alt="" class="hi-bit-sprite bonsai-img" />
        <div class="prop-shadow"></div>
      </div>

      <!-- Upright Spine-Out Books ("Grab from the Middle") -->
      <div class="spines-row" aria-label="Volumes on shelf">
        <div class="brass-bookend left" aria-hidden="true"></div>

        {#each shelfSpines as item (item.book.id)}
          <div
            class={[
              'spine-slot',
              item.book.id === activeBookId && 'active',
              hoveredId === item.book.id && 'hovered',
              pullingId === item.book.id && 'pulling',
            ]}
            style="--book-h: {item.heightPx}px; --spine-bg: {item.fabric.spineTint}; --cloth-bg: {item.fabric.base}; --stack-bg: {item.palette.pageStack};"
          >
            <!-- Top 2.5D Page-Edge Reveal -->
            <div class="spine-top-pages" aria-hidden="true"></div>
            <!-- Right 2.5D Side Cloth Cover Peek -->
            <div class="spine-side-cover" aria-hidden="true"></div>

            <!-- Main Interactive Spine Face -->
            <button
              type="button"
              class="spine-face"
              onmouseenter={() => {
                if (hoveredId !== item.book.id) playPaperTurnSound();
                hoveredId = item.book.id;
              }}
              onmouseleave={() => {
                if (hoveredId === item.book.id) hoveredId = null;
              }}
              onclick={() => grabBook(item.book, false)}
              aria-label={`Inspect ${item.book.title}`}
            >
              <span class="vol-num">VOL·{item.idx + 1}</span>
              <span class="spine-band" aria-hidden="true"></span>
              <span class="spine-daisen">
                <span class="spine-title-text">{item.book.title}</span>
              </span>
              <span class="spine-band" aria-hidden="true"></span>
              <span class="spine-seal">{item.book.seal_inscription}</span>
            </button>

            <button
              type="button"
              class="quick-open-tag"
              onclick={() => grabBook(item.book, true)}
              aria-label={`Open ${item.book.title}`}
            >
              Open →
            </button>
          </div>
        {/each}

        <!-- Subtle "+ New Book" Slot right beside the volumes -->
        <button
          type="button"
          class="new-slot-spine"
          onclick={() => (creating = true)}
          title="Bind a new journal volume"
          aria-label="Add new volume slot"
        >
          <span>＋</span>
          <small>New</small>
        </button>

        <div class="brass-bookend right" aria-hidden="true"></div>
      </div>

      <!-- Right Shelf Companion: Peaceful Curled Sleeping Edo Cat -->
      <div class="shelf-companion right-cat" aria-hidden="true">
        <img src="/assets/hd2d/shelf_cat.png" alt="" class="hi-bit-sprite cat-img" />
        <div class="prop-shadow cat-shadow"></div>
      </div>
    </div>

    <!-- Thick 2.5D Satin Cedar Wooden Shelf Ledge -->
    <div class="cedar-ledge" aria-hidden="true">
      <div class="ledge-top"></div>
      <div class="ledge-front"></div>
    </div>
  </div>

  {#if creating}
    <div class="binder-scrim" role="presentation" onclick={(e) => e.target === e.currentTarget && (creating = false)}>
      <form
        class="binder-dialog"
        onsubmit={(e) => {
          e.preventDefault();
          void submitNewBook();
        }}
      >
        <div class="bd-head">
          <h2>Bind New Volume</h2>
          <button type="button" onclick={() => (creating = false)} aria-label="Close Binder">×</button>
        </div>

        <div class="bd-row">
          <label>
            <span>Volume Title</span>
            <input type="text" bind:value={newTitle} placeholder="e.g. Autumn Reflections" required />
          </label>
          <label>
            <span>Subtitle</span>
            <input type="text" bind:value={newSubtitle} placeholder="e.g. Quiet Mornings" />
          </label>
          <label class="narrow">
            <span>Seal</span>
            <input type="text" maxlength="2" bind:value={newSeal} />
          </label>
        </div>

        <div class="bd-row">
          <label>
            <span>Paper Tone</span>
            <select bind:value={newTheme}>
              {#each themes as t (t.id)}
                <option value={t.id}>{t.kanji} · {t.name}</option>
              {/each}
            </select>
          </label>
          <label>
            <span>Cover Cloth</span>
            <select bind:value={newFabric}>
              {#each fabrics as f (f.id)}
                <option value={f.id}>{f.name}</option>
              {/each}
            </select>
          </label>
        </div>

        <div class="bd-art-pick">
          <span>Choose Cover Woodblock Art</span>
          <div class="bd-art-grid">
            {#each EDO_ARTWORK_LIST as art (art.id)}
              <button
                type="button"
                class={['bd-art-chip', newCoverArt === art.id && 'selected']}
                onclick={() => (newCoverArt = art.id)}
              >
                <img src={art.badgeUrl} alt="" />
                <small>{art.name}</small>
              </button>
            {/each}
          </div>
        </div>

        <div class="bd-foot">
          <button type="submit" class="shelf-btn primary" disabled={submitting}>
            {submitting ? 'Binding…' : 'Bind Volume onto Shelf'}
          </button>
        </div>
      </form>
    </div>
  {/if}
</section>

<style>
  .hd2d-shelf-stage {
    position: relative;
    width: 100%;
    height: 100%;
    padding: 18px 26px 20px;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 18px;
  }

  .shelf-header {
    width: min(920px, 96%);
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
  }

  .shelf-title-pill {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 7px 14px;
    background: rgba(246, 239, 226, 0.92);
    border: 1px solid rgba(58, 42, 26, 0.28);
    border-radius: 6px;
    box-shadow: 0 8px 20px rgba(20, 12, 6, 0.16);
  }

  .shelf-chop {
    width: 30px;
    height: 30px;
    background: #a63326;
    color: #f8eedb;
    font-family: var(--font-brush);
    font-size: 0.98rem;
    display: grid;
    place-items: center;
    border-radius: 3px;
  }

  .shelf-title-pill h1 { margin: 0; font-family: var(--font-brush); font-size: 1.08rem; font-weight: 400; color: #211913; }
  .shelf-title-pill small { display: block; font-size: 0.68rem; color: #5f4b38; }

  .hover-readout {
    padding: 6px 14px;
    background: rgba(246, 239, 226, 0.95);
    border: 1px solid rgba(166, 51, 38, 0.42);
    border-radius: 5px;
    text-align: center;
    box-shadow: 0 8px 20px rgba(18, 11, 6, 0.18);
  }

  .hover-readout strong { display: block; font-family: var(--font-brush); font-size: 0.92rem; font-weight: 400; color: #211913; }
  .hover-readout span { font-size: 0.68rem; color: #5e4b38; }

  .shelf-win-actions { display: flex; align-items: center; gap: 7px; }

  .shelf-btn {
    background: rgba(246, 239, 226, 0.92);
    border: 1px solid rgba(58, 42, 26, 0.3);
    border-radius: 5px;
    color: #211913;
    padding: 7px 14px;
    font-family: var(--font-brush);
    font-size: 0.8rem;
    cursor: pointer;
    box-shadow: 0 6px 16px rgba(18, 11, 6, 0.14);
  }

  .shelf-btn.primary { background: #2b1f16; color: #f6ebd6; border-color: #2b1f16; }
  .shelf-btn.primary:hover { background: #a63326; border-color: #a63326; }

  .win-btn {
    width: 28px;
    height: 28px;
    background: rgba(246, 239, 226, 0.9);
    border: 1px solid rgba(58, 42, 26, 0.28);
    border-radius: 5px;
    color: #211913;
    cursor: pointer;
  }

  .win-btn.close:hover { background: #a63326; color: #fff; border-color: #a63326; }

  /* Semi-3D Cedar Wooden Library Alcove (Octopath x Eastward warm lighting!) */
  .cedar-alcove {
    position: relative;
    width: min(920px, 95%);
    flex: 1;
    max-height: 490px;
    display: flex;
    flex-direction: column;
    justify-content: flex-end;
    background:
      linear-gradient(180deg, rgba(22, 14, 9, 0.56) 0%, rgba(44, 30, 19, 0.32) 32%, rgba(28, 18, 11, 0.52) 100%),
      url('/assets/materials/warm_cedar_shelf.jpg');
    background-size: 100% 100%, cover;
    border: 2px solid #2b1c12;
    border-radius: 6px;
    box-shadow:
      0 26px 58px rgba(16, 10, 5, 0.45),
      inset 0 14px 32px rgba(12, 7, 3, 0.52);
    overflow: hidden;
  }

  .alcove-top-cornice {
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    height: 16px;
    background: linear-gradient(180deg, #523a27, #352316);
    border-bottom: 1.5px solid #21150d;
    z-index: 4;
  }

  /* Warm Eastward-style golden afternoon sunbeam across the shelf */
  .alcove-warm-beam {
    position: absolute;
    inset: 0;
    background: radial-gradient(ellipse at 52% 16%, rgba(255, 226, 168, 0.24), transparent 64%);
    pointer-events: none;
    z-index: 2;
  }

  .alcove-interior {
    position: relative;
    z-index: 3;
    flex: 1;
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    padding: 36px 26px 0;
    gap: 16px;
  }

  /* Cozy Shelf Companions (Bonsai Tree + Curled Sleeping Calico Cat) */
  .shelf-companion {
    position: relative;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: flex-end;
    flex-shrink: 0;
    pointer-events: none;
  }

  .hi-bit-sprite {
    image-rendering: pixelated;
    display: block;
    position: relative;
    z-index: 2;
  }

  .bonsai-img {
    width: 178px;
    height: auto;
    margin-bottom: -6px;
    filter: drop-shadow(0 8px 12px rgba(10, 6, 3, 0.45));
  }

  .cat-img {
    width: 162px;
    height: auto;
    margin-bottom: -4px;
    filter: drop-shadow(0 6px 10px rgba(10, 6, 3, 0.45));
    animation: catBreath 4.2s ease-in-out infinite;
  }

  @keyframes catBreath {
    0%, 100% { transform: scaleY(1); }
    50% { transform: scaleY(1.028) translateY(-1px); }
  }

  .prop-shadow {
    width: 136px;
    height: 12px;
    border-radius: 50%;
    background: radial-gradient(ellipse, rgba(12, 7, 3, 0.56), transparent 72%);
    margin-top: -4px;
  }

  .cat-shadow { width: 142px; }

  /* Upright Spine-Out Books Row */
  .spines-row {
    display: flex;
    align-items: flex-end;
    justify-content: center;
    gap: 14px;
    padding-bottom: 2px;
  }

  .brass-bookend {
    width: 10px;
    height: 176px;
    background: linear-gradient(90deg, #7c5e30, #c29e58 55%, #694e25);
    border: 1px solid #3c2a12;
    border-radius: 2px 2px 0 0;
    box-shadow: 0 4px 10px rgba(10, 6, 3, 0.42);
  }

  .spine-slot {
    position: relative;
    width: 78px;
    display: flex;
    flex-direction: column;
    align-items: center;
    transition: transform 0.2s cubic-bezier(0.22, 1, 0.36, 1);
  }

  .spine-slot.hovered {
    transform: translate3d(0, -16px, 0) scale(1.03);
    z-index: 6;
  }

  .spine-slot.pulling {
    transform: translate3d(0, -34px, 0) scale(1.1);
    opacity: 0.72;
    z-index: 10;
  }

  .spine-top-pages {
    width: 72px;
    height: 12px;
    background: linear-gradient(180deg, #d7c7a8, var(--stack-bg));
    border: 1px solid #2b1d12;
    border-bottom: none;
    transform: skewX(-28deg) translateX(5px);
    opacity: 0.92;
  }

  .spine-side-cover {
    position: absolute;
    top: 6px;
    right: -11px;
    width: 11px;
    height: var(--book-h);
    background: linear-gradient(90deg, var(--cloth-bg), #1b130d);
    transform: skewY(-48deg);
    transform-origin: top left;
    border-right: 1px solid rgba(14, 9, 5, 0.65);
    pointer-events: none;
  }

  .spine-face {
    position: relative;
    width: 76px;
    height: var(--book-h);
    background: linear-gradient(90deg, #271a12 0%, var(--spine-bg) 28%, #5b402d 52%, var(--spine-bg) 78%, #21150e 100%);
    border: 1.5px solid #1b110a;
    border-radius: 3px 3px 0 0;
    padding: 10px 6px 12px;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: space-between;
    gap: 6px;
    cursor: pointer;
    box-shadow: 4px 6px 16px rgba(10, 6, 3, 0.48);
  }

  .spine-slot.active .spine-face {
    box-shadow:
      0 0 0 1.5px #d4a65a,
      4px 8px 18px rgba(10, 6, 3, 0.56);
  }

  .vol-num {
    font-family: var(--font-mono);
    font-size: 0.54rem;
    color: rgba(232, 208, 162, 0.85);
    letter-spacing: 0.08em;
  }

  .spine-band {
    width: 100%;
    height: 4px;
    background: linear-gradient(180deg, rgba(255, 232, 194, 0.28), rgba(14, 8, 4, 0.58));
    border-radius: 1px;
  }

  .spine-daisen {
    flex: 1;
    width: 44px;
    background: #f2e8d2;
    border: 1px solid rgba(44, 30, 18, 0.56);
    outline: 1px solid rgba(166, 51, 38, 0.3);
    outline-offset: -3px;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 6px 2px;
    overflow: hidden;
  }

  .spine-title-text {
    writing-mode: vertical-rl;
    font-family: var(--font-serif);
    font-size: 0.74rem;
    font-weight: 700;
    color: #1f1712;
    letter-spacing: 0.05em;
    max-height: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .spine-seal {
    width: 26px;
    height: 26px;
    background: #a63326;
    color: #f8eedb;
    border: 1px solid rgba(255, 240, 215, 0.42);
    border-radius: 2px;
    font-family: var(--font-brush);
    font-size: 0.88rem;
    display: grid;
    place-items: center;
  }

  .quick-open-tag {
    position: absolute;
    top: -28px;
    z-index: 8;
    background: #2b1f16;
    color: #f6ebd6;
    border: 1px solid #d4a65a;
    border-radius: 3px;
    padding: 2px 9px;
    font-family: var(--font-brush);
    font-size: 0.66rem;
    cursor: pointer;
    opacity: 0;
    transition: opacity 0.14s ease;
    white-space: nowrap;
    box-shadow: 0 4px 10px rgba(10, 6, 3, 0.36);
  }

  .spine-slot:hover .quick-open-tag,
  .spine-slot:focus-within .quick-open-tag,
  .spine-slot.active .quick-open-tag {
    opacity: 1;
  }

  .quick-open-tag:hover { background: #a63326; border-color: #a63326; }

  .new-slot-spine {
    width: 56px;
    height: 248px;
    background: rgba(242, 232, 210, 0.08);
    border: 1.5px dashed rgba(232, 210, 168, 0.34);
    border-bottom: none;
    border-radius: 3px 3px 0 0;
    color: rgba(242, 230, 206, 0.75);
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 4px;
    cursor: pointer;
    font-family: var(--font-brush);
    transition: background 0.14s ease, border-color 0.14s ease;
  }

  .new-slot-spine span { font-size: 1.4rem; }
  .new-slot-spine small { font-size: 0.7rem; }
  .new-slot-spine:hover { background: rgba(242, 232, 210, 0.18); border-color: #e4c17a; color: #fff6e4; }

  /* 2.5D Cedar Wooden Shelf Ledge */
  .cedar-ledge {
    position: relative;
    z-index: 4;
    width: 100%;
  }

  .ledge-top {
    height: 16px;
    background: linear-gradient(180deg, #644832, #4d3523);
    border-top: 1px solid rgba(255, 232, 194, 0.22);
  }

  .ledge-front {
    height: 26px;
    background: linear-gradient(180deg, #3c281a, #281a10);
    border-top: 1px solid #1e130c;
  }

  /* Bind New Volume Popover Dialog */
  .binder-scrim {
    position: fixed;
    inset: 0;
    z-index: 40;
    background: rgba(18, 12, 8, 0.34);
    display: grid;
    place-items: center;
    padding: 20px;
  }

  .binder-dialog {
    width: min(680px, 92vw);
    background-color: #f4ecdc;
    background-image: url('/assets/materials/soft_washi_albedo.jpg');
    background-size: cover;
    border: 1.5px solid #473322;
    border-radius: 6px;
    padding: 16px 18px;
    box-shadow: 0 24px 60px rgba(14, 9, 5, 0.45);
    display: flex;
    flex-direction: column;
    gap: 12px;
    color: #211913;
  }

  .bd-head { display: flex; justify-content: space-between; align-items: center; }
  .bd-head h2 { margin: 0; font-family: var(--font-brush); font-size: 1.15rem; font-weight: 400; }
  .bd-head button { width: 26px; height: 26px; background: none; border: 1px solid rgba(56, 40, 26, 0.3); border-radius: 3px; cursor: pointer; }

  .bd-row { display: flex; gap: 10px; flex-wrap: wrap; }
  .bd-row label { flex: 1; min-width: 150px; display: flex; flex-direction: column; gap: 3px; font-family: var(--font-brush); font-size: 0.76rem; color: #54402e; }
  .bd-row label.narrow { flex: 0 0 68px; min-width: 68px; }
  .bd-row input, .bd-row select {
    background: rgba(255, 252, 244, 0.88);
    border: 1px solid rgba(56, 40, 26, 0.32);
    border-radius: 4px;
    padding: 6px 9px;
    font-family: var(--font-serif);
    font-size: 0.8rem;
    color: #211913;
    user-select: text;
  }

  .bd-art-pick { display: flex; flex-direction: column; gap: 6px; }
  .bd-art-pick span { font-family: var(--font-brush); font-size: 0.78rem; color: #54402e; }
  .bd-art-grid { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 6px; }

  .bd-art-chip {
    background: rgba(255, 251, 242, 0.72);
    border: 1px solid rgba(56, 40, 26, 0.24);
    border-radius: 4px;
    padding: 5px 4px;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 2px;
    cursor: pointer;
    color: #211913;
  }

  .bd-art-chip img { width: 42px; height: 42px; object-fit: contain; image-rendering: pixelated; }
  .bd-art-chip small { font-size: 0.6rem; text-align: center; }
  .bd-art-chip.selected { border-color: #a63326; background: rgba(166, 51, 38, 0.1); }

  .bd-foot { display: flex; justify-content: flex-end; }
</style>
