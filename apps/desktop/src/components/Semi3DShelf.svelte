<script lang="ts">
  import type { Book, BookTheme, CoverFabric } from '../lib/bridge';
  import { closeWindow, minimizeWindow, startDragWindow } from '../lib/bridge';
  import { BOOK_THEMES, COVER_FABRICS } from '../lib/themes';
  import {
    EDO_ASCII_ARTWORKS,
    EDO_ASCII_LIST,
    getBookCoverArt,
    type EdoArtId,
  } from '../lib/edoArtCatalog';
  import { playClaspSound, playPaperTurnSound } from '../lib/edoAudio';

  interface Props {
    books: Book[];
    activeBookId: string | null;
    mouseX?: number;
    mouseY?: number;
    onSelectBook: (book: Book, openImmediately?: boolean) => void;
    onCreateBook: (req: {
      title: string;
      subtitle: string;
      theme: BookTheme;
      cover_fabric: CoverFabric;
      seal_inscription: string;
      coverArtId: EdoArtId;
    }) => Promise<void>;
    onBack: () => void;
  }

  let {
    books,
    activeBookId,
    mouseX = 0,
    mouseY = 0,
    onSelectBook,
    onCreateBook,
    onBack,
  }: Props = $props();

  let hoveredBookId = $state<string | null>(null);
  let pullingBookId = $state<string | null>(null);
  let creating = $state(false);
  let submitting = $state(false);

  let newTitle = $state('');
  let newSubtitle = $state('');
  let newTheme = $state<BookTheme>('washi_ink');
  let newFabric = $state<CoverFabric>('indigo_cloth');
  let newSeal = $state('心');
  let newCoverArt = $state<EdoArtId>('great_wave');

  const themes = Object.values(BOOK_THEMES);
  const fabrics = Object.values(COVER_FABRICS);

  const focusedBook = $derived(
    books.find((b) => b.id === hoveredBookId) ?? books.find((b) => b.id === activeBookId) ?? books[0] ?? null,
  );
  const focusedArt = $derived(
    focusedBook
      ? EDO_ASCII_ARTWORKS[getBookCoverArt(focusedBook.id, focusedBook.sort_order)] ?? EDO_ASCII_ARTWORKS.great_wave
      : EDO_ASCII_ARTWORKS.great_wave,
  );

  // Octopath Traveler HD-2D parallax between background shoji window and foreground bookshelf
  const dioramaTilt = $derived(
    `rotateY(${(mouseX * 3.2).toFixed(2)}deg) rotateX(${(1.8 - mouseY * 2.2).toFixed(2)}deg)`,
  );
  const shojiParallax = $derived(
    `translate3d(${(-mouseX * 14).toFixed(1)}px, ${(-mouseY * 8).toFixed(1)}px, 0) scale(1.06)`,
  );

  const shelfBooks = $derived(
    books.map((book, idx) => ({
      book,
      idx,
      fab: COVER_FABRICS[book.cover_fabric] ?? COVER_FABRICS.indigo_cloth,
      th: BOOK_THEMES[book.theme] ?? BOOK_THEMES.washi_ink,
      isActive: book.id === activeBookId,
      isHovered: book.id === hoveredBookId,
      isPulling: book.id === pullingBookId,
    })),
  );

  function grabBookFromShelf(book: Book, openImmediately = false): void {
    if (pullingBookId) return;
    pullingBookId = book.id;
    playClaspSound();
    window.setTimeout(() => {
      pullingBookId = null;
      onSelectBook(book, openImmediately);
    }, 220);
  }

  async function submitNewBook(): Promise<void> {
    if (!newTitle.trim() || submitting) return;
    submitting = true;
    try {
      await onCreateBook({
        title: newTitle.trim(),
        subtitle: newSubtitle.trim() || 'Private Reflections',
        theme: newTheme,
        cover_fabric: newFabric,
        seal_inscription: newSeal.trim() || '経',
        coverArtId: newCoverArt,
      });
      newTitle = '';
      newSubtitle = '';
      creating = false;
    } finally {
      submitting = false;
    }
  }

  function bookHeightPx(index: number): number {
    const heights = [272, 294, 282, 268, 288];
    return heights[index % heights.length];
  }
</script>

<section class="hd2d-shelf-stage" aria-label="SUTRA Library Shelf">
  <!-- Compact Floating Top Header + Live High-Render ASCII Preview Pill -->
  <header class="shelf-header">
    <div class="shelf-title-pill" role="presentation" onpointerdown={() => void startDragWindow()}>
      <span class="shelf-chop">書</span>
      <div>
        <h1>SUTRA Library</h1>
        <small>Pull any volume from the cedar alcove</small>
      </div>
    </div>

    {#if focusedBook}
      <div class="hover-readout">
        <img src={focusedArt.thumbAsciiUrl} alt="" class="hr-ascii-thumb" />
        <div>
          <strong>{focusedBook.title}</strong>
          <span>{focusedBook.subtitle || 'Ink & Quiet Reflection'} · {focusedArt.title}</span>
        </div>
      </div>
    {/if}

    <div class="shelf-win-actions">
      <button type="button" class="shelf-btn primary" onclick={() => (creating = true)}>
        ＋ Bind New Volume
      </button>
      {#if activeBookId}
        <button type="button" class="shelf-btn" onclick={onBack}>Back to Book</button>
      {/if}
      <button type="button" class="win-btn" onclick={() => void minimizeWindow()} aria-label="Minimize">−</button>
      <button type="button" class="win-btn close" onclick={() => void closeWindow()} aria-label="Close">×</button>
    </div>
  </header>

  <!-- Octopath Traveler x Eastward 3-Plane 2.5D Diorama Library Alcove -->
  <div class="diorama-alcove" style="transform: {dioramaTilt};">
    <!-- BACK PLANE (Octopath Depth-of-Field Blurred Warm Sunlit Edo Shoji Lattice!) -->
    <div class="shoji-window-backplane" style="transform: {shojiParallax};" aria-hidden="true">
      <div class="shoji-sun-disc"></div>
      <div class="shoji-lattice-grid"></div>
    </div>

    <!-- Diagonal Eastward Golden Afternoon Sunbeams -->
    <div class="alcove-sunbeam" aria-hidden="true"></div>
    <div class="alcove-top-beam" aria-hidden="true"></div>

    <!-- MID PLANE (Tack-Sharp Cedar Shelf Interior: Eisen ASCII Study Plaque + Spines + Andon Lantern) -->
    <div class="alcove-interior">
      <!-- Left Alcove Prop: Keisai Eisen High-Render Edo Study ASCII Plaque (Zero AI Stickers!) -->
      <div class="left-ascii-shrine" aria-hidden="true">
        <div class="shrine-stand">
          <img src="/assets/edo-ascii/eisen_study-plaque.png" alt="" class="eisen-ascii-img" />
          <span class="shrine-caption">渓斎英泉 · EDO STUDY</span>
        </div>
      </div>

      <!-- Center: Upright Spine-Out Thread-Bound Volumes ("Grab from the Middle") -->
      <div class="spines-row" role="list" aria-label="Volumes on shelf">
        <div class="brass-bookend left" aria-hidden="true"></div>

        {#each shelfBooks as item (item.book.id)}
          <div
            class={[
              'spine-slot',
              item.isActive && 'active',
              item.isHovered && 'hovered',
              item.isPulling && 'pulling',
            ]}
            role="listitem"
            style="
              --book-h: {bookHeightPx(item.idx)}px;
              --spine-bg: {item.fab.spineTint};
              --cloth-bg: {item.fab.base};
              --stack-bg: {item.th.pageStack};
            "
            onmouseenter={() => {
              hoveredBookId = item.book.id;
              playPaperTurnSound();
            }}
            onmouseleave={() => {
              if (hoveredBookId === item.book.id) hoveredBookId = null;
            }}
          >
            <div class="spine-top-pages" aria-hidden="true"></div>
            <div class="spine-side-cover" aria-hidden="true"></div>

            <button
              type="button"
              class="spine-face"
              onclick={() => grabBookFromShelf(item.book, false)}
              aria-label={`Select ${item.book.title}`}
            >
              <span class="vol-num">VOL·{item.idx + 1}</span>
              <span class="spine-band" aria-hidden="true"></span>
              <span class="spine-daisen">
                <span class="spine-title-text">{item.book.title}</span>
              </span>
              <span class="spine-band" aria-hidden="true"></span>
              <span class="spine-seal">{item.book.seal_inscription || '経'}</span>
            </button>

            <button
              type="button"
              class="quick-open-tag"
              onclick={(e) => {
                e.stopPropagation();
                grabBookFromShelf(item.book, true);
              }}
              aria-label={`Open ${item.book.title} directly`}
            >
              Open →
            </button>
          </div>
        {/each}

        <button
          type="button"
          class="new-slot-spine"
          onclick={() => (creating = true)}
          aria-label="Bind a new journal volume"
          title="Bind a new volume onto the shelf"
        >
          <span>＋</span>
          <small>New</small>
        </button>

        <div class="brass-bookend right" aria-hidden="true"></div>
      </div>

      <!-- Right Alcove Prop: Glowing Eastward Wooden Paper Andon Lantern -->
      <div class="right-andon-lantern" aria-hidden="true">
        <div class="andon-aura"></div>
        <div class="andon-cap"></div>
        <div class="andon-frame">
          <div class="andon-washi-core">
            <span class="andon-flame"></span>
            <span class="andon-kanji">灯</span>
          </div>
        </div>
        <div class="andon-base"></div>
      </div>
    </div>

    <!-- FOREGROUND PLANE: Thick 2.5D Beveled Cedar Shelf Ledge -->
    <div class="cedar-ledge" aria-hidden="true">
      <div class="ledge-top"></div>
      <div class="ledge-front"></div>
    </div>
  </div>

  <!-- Bind New Volume Dialog with 10 High-Render Edo ASCII Cover Options -->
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
          <span>Choose High-Render Edo ASCII Cover</span>
          <div class="bd-art-grid">
            {#each EDO_ASCII_LIST as art (art.id)}
              <button
                type="button"
                class={['bd-art-chip', newCoverArt === art.id && 'selected']}
                onclick={() => (newCoverArt = art.id)}
              >
                <img src={art.thumbAsciiUrl} alt="" />
                <small>{art.title}</small>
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
    perspective: 1450px;
  }

  .shelf-header {
    position: relative;
    z-index: 8;
    width: min(960px, 96%);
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
    background: #f5ebd8;
    border: 2px solid #17120e;
    box-shadow: 4px 4px 0 rgba(16, 10, 6, 0.34);
    cursor: grab;
    flex-shrink: 0;
    white-space: nowrap;
  }

  .shelf-chop {
    width: 30px;
    height: 30px;
    background: #a83226;
    color: #faf0dc;
    border: 1.5px solid #17120e;
    font-family: var(--font-brush);
    font-size: 0.98rem;
    display: grid;
    place-items: center;
  }

  .shelf-title-pill h1 { margin: 0; font-family: var(--font-brush); font-size: 1.08rem; font-weight: 400; color: #1d1510; }
  .shelf-title-pill small { display: block; font-size: 0.66rem; color: #5a4735; }

  .hover-readout {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 5px 12px 5px 6px;
    background: #17141d;
    border: 2px solid #0e0b12;
    outline: 1px solid rgba(224, 184, 114, 0.5);
    outline-offset: -3px;
    box-shadow: 4px 4px 0 rgba(14, 9, 6, 0.36);
    color: #f6ebd4;
    min-width: 0;
    max-width: 340px;
    overflow: hidden;
  }

  .hover-readout > div {
    min-width: 0;
    overflow: hidden;
  }

  .hr-ascii-thumb {
    width: 44px;
    height: 36px;
    object-fit: cover;
    border: 1px solid rgba(224, 184, 114, 0.45);
    display: block;
    flex-shrink: 0;
  }

  .hover-readout strong { display: block; font-family: var(--font-brush); font-size: 0.88rem; font-weight: 400; color: #f6e1b2; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .hover-readout span { display: block; font-family: var(--font-mono); font-size: 0.58rem; color: #cab898; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }

  .shelf-win-actions { display: flex; align-items: center; gap: 7px; flex-shrink: 0; }

  .shelf-btn {
    background: #f5ebd8;
    border: 2px solid #17120e;
    color: #1f1712;
    padding: 7px 12px;
    font-family: var(--font-brush);
    font-size: 0.78rem;
    cursor: pointer;
    box-shadow: 3px 3px 0 rgba(16, 10, 6, 0.32);
    white-space: nowrap;
  }

  .shelf-btn.primary { background: #211812; color: #f8edd6; }
  .shelf-btn.primary:hover { background: #a83226; }

  .win-btn {
    width: 30px;
    height: 30px;
    background: #f5ebd8;
    border: 2px solid #17120e;
    color: #1f1712;
    cursor: pointer;
    box-shadow: 3px 3px 0 rgba(16, 10, 6, 0.32);
  }

  .win-btn.close:hover { background: #a83226; color: #fff; }

  /* Octopath x Eastward 3-Plane 2.5D Diorama Library Alcove */
  .diorama-alcove {
    position: relative;
    width: min(960px, 95%);
    height: min(496px, 74vh);
    display: flex;
    flex-direction: column;
    justify-content: flex-end;
    background: #231812;
    border: 3px solid #140e0a;
    box-shadow:
      0 30px 64px rgba(12, 7, 4, 0.56),
      inset 0 18px 34px rgba(10, 6, 3, 0.62);
    overflow: hidden;
    transition: transform 0.16s ease-out;
  }

  /* BACK PLANE: Softly Out-of-Focus Warm Edo Shoji Lattice Window (Octopath Depth-of-Field!) */
  .shoji-window-backplane {
    position: absolute;
    inset: 14px 20px 42px;
    background:
      radial-gradient(ellipse at 74% 24%, rgba(255, 220, 146, 0.72), rgba(214, 152, 86, 0.36) 46%, rgba(56, 36, 22, 0.92) 86%),
      linear-gradient(180deg, #5e4028 0%, #312014 100%);
    filter: blur(2.4px);
    z-index: 1;
    pointer-events: none;
    transition: transform 0.16s ease-out;
  }

  .shoji-sun-disc {
    position: absolute;
    top: 18px;
    right: 110px;
    width: 150px;
    height: 150px;
    border-radius: 50%;
    background: radial-gradient(circle, rgba(255, 240, 198, 0.85), rgba(242, 186, 108, 0.22) 64%, transparent 76%);
  }

  .shoji-lattice-grid {
    position: absolute;
    inset: 0;
    background-image:
      linear-gradient(90deg, rgba(28, 18, 11, 0.78) 4px, transparent 4px),
      linear-gradient(180deg, rgba(28, 18, 11, 0.78) 4px, transparent 4px);
    background-size: 72px 58px;
    opacity: 0.72;
  }

  .alcove-sunbeam {
    position: absolute;
    inset: 0;
    background: linear-gradient(
      118deg,
      rgba(255, 226, 160, 0.02) 10%,
      rgba(255, 224, 154, 0.22) 44%,
      rgba(255, 206, 128, 0.08) 68%,
      rgba(16, 10, 6, 0.56) 100%
    );
    pointer-events: none;
    z-index: 2;
  }

  .alcove-top-beam {
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    height: 18px;
    background: linear-gradient(180deg, #4b3422, #2b1c12);
    border-bottom: 2px solid #140d09;
    z-index: 5;
  }

  .alcove-interior {
    position: relative;
    z-index: 4;
    flex: 1;
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    padding: 40px 28px 0;
    gap: 18px;
  }

  /* Left Prop: Framed High-Render Shiori ASCII Edo Study Plaque (Keisai Eisen) */
  .left-ascii-shrine {
    flex-shrink: 0;
    padding-bottom: 4px;
  }

  .shrine-stand {
    width: 158px;
    background: #14121a;
    border: 2.5px solid #120d0a;
    outline: 1.5px solid rgba(224, 184, 114, 0.55);
    outline-offset: -4px;
    padding: 5px 5px 6px;
    box-shadow:
      6px 8px 18px rgba(8, 5, 3, 0.62),
      inset 0 0 12px rgba(0, 0, 0, 0.5);
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 4px;
    transform: perspective(600px) rotateY(10deg);
  }

  .eisen-ascii-img {
    width: 144px;
    height: 144px;
    object-fit: cover;
    display: block;
    border: 1px solid rgba(224, 184, 114, 0.3);
  }

  .shrine-caption {
    font-family: var(--font-mono);
    font-size: 0.5rem;
    letter-spacing: 0.08em;
    color: #d8be8e;
  }

  /* Upright Spine-Out Volumes Row */
  .spines-row {
    display: flex;
    align-items: flex-end;
    justify-content: center;
    gap: 14px;
    padding-bottom: 2px;
  }

  .brass-bookend {
    width: 10px;
    height: 178px;
    background: linear-gradient(90deg, #6e5228, #d4af62 52%, #59411e);
    border: 1.5px solid #17110d;
    box-shadow: 3px 4px 10px rgba(8, 5, 3, 0.52);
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
    transform: translate3d(0, -18px, 0) scale(1.04);
    z-index: 6;
  }

  .spine-slot.pulling {
    transform: translate3d(0, -36px, 0) scale(1.1);
    opacity: 0.72;
    z-index: 10;
  }

  .spine-top-pages {
    width: 72px;
    height: 13px;
    background: linear-gradient(180deg, #d7c7a8, var(--stack-bg));
    border: 1.5px solid #17110d;
    border-bottom: none;
    transform: skewX(-28deg) translateX(5px);
  }

  .spine-side-cover {
    position: absolute;
    top: 6px;
    right: -11px;
    width: 11px;
    height: var(--book-h);
    background: linear-gradient(90deg, var(--cloth-bg), #150e09);
    transform: skewY(-48deg);
    transform-origin: top left;
    border-right: 1.5px solid #120c08;
    pointer-events: none;
  }

  .spine-face {
    position: relative;
    width: 76px;
    height: var(--book-h);
    background: linear-gradient(90deg, #1b120d 0%, var(--spine-bg) 28%, #634631 52%, var(--spine-bg) 78%, #160e0a 100%);
    border: 2px solid #140d09;
    padding: 10px 6px 12px;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: space-between;
    gap: 6px;
    cursor: pointer;
    box-shadow: 5px 8px 18px rgba(8, 5, 3, 0.58);
  }

  .spine-slot.active .spine-face {
    box-shadow:
      0 0 0 2px #e0b768,
      5px 10px 20px rgba(8, 5, 3, 0.65);
  }

  .vol-num {
    font-family: var(--font-mono);
    font-size: 0.54rem;
    color: rgba(242, 218, 170, 0.88);
    letter-spacing: 0.08em;
  }

  .spine-band {
    width: 100%;
    height: 4px;
    background: linear-gradient(180deg, rgba(255, 232, 194, 0.3), rgba(10, 6, 4, 0.65));
  }

  .spine-daisen {
    flex: 1;
    width: 44px;
    background: #f4ead6;
    border: 1.5px solid #1b130d;
    outline: 1px solid rgba(168, 50, 38, 0.36);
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
    background: #a83226;
    color: #faf0dc;
    border: 1.5px solid #16100c;
    font-family: var(--font-brush);
    font-size: 0.88rem;
    display: grid;
    place-items: center;
  }

  .quick-open-tag {
    position: absolute;
    top: -30px;
    z-index: 8;
    background: #1a1410;
    color: #f8edd6;
    border: 1.5px solid #e0b768;
    padding: 2px 9px;
    font-family: var(--font-brush);
    font-size: 0.66rem;
    cursor: pointer;
    opacity: 0;
    transition: opacity 0.14s ease;
    white-space: nowrap;
    box-shadow: 3px 3px 0 rgba(8, 5, 3, 0.5);
  }

  .spine-slot:hover .quick-open-tag,
  .spine-slot:focus-within .quick-open-tag,
  .spine-slot.active .quick-open-tag {
    opacity: 1;
  }

  .quick-open-tag:hover { background: #a83226; border-color: #faf0dc; }

  .new-slot-spine {
    width: 56px;
    height: 248px;
    background: rgba(246, 232, 204, 0.08);
    border: 2px dashed rgba(236, 206, 152, 0.42);
    border-bottom: none;
    color: rgba(248, 234, 206, 0.82);
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 4px;
    cursor: pointer;
    font-family: var(--font-brush);
  }

  .new-slot-spine span { font-size: 1.4rem; }
  .new-slot-spine small { font-size: 0.7rem; }
  .new-slot-spine:hover { background: rgba(246, 232, 204, 0.18); border-color: #e4c17a; color: #fff6e4; }

  /* Right Prop: Warm Glowing Eastward Wooden Paper Andon Lantern */
  .right-andon-lantern {
    position: relative;
    width: 112px;
    display: flex;
    flex-direction: column;
    align-items: center;
    flex-shrink: 0;
    padding-bottom: 2px;
  }

  .andon-aura {
    position: absolute;
    inset: -38px -32px -12px;
    background: radial-gradient(circle at 50% 52%, rgba(255, 198, 102, 0.46), rgba(236, 146, 62, 0.14) 54%, transparent 74%);
    pointer-events: none;
    animation: lanternPulse 3.6s ease-in-out infinite;
  }

  @keyframes lanternPulse {
    0%, 100% { opacity: 0.85; transform: scale(1); }
    50% { opacity: 1; transform: scale(1.06); }
  }

  .andon-cap {
    width: 96px;
    height: 12px;
    background: linear-gradient(180deg, #3c291c, #24170f);
    border: 2px solid #140d09;
    position: relative;
    z-index: 2;
  }

  .andon-frame {
    width: 82px;
    height: 128px;
    background: #2c1d13;
    border-left: 6px solid #22160e;
    border-right: 6px solid #22160e;
    padding: 6px;
    box-shadow: 0 6px 18px rgba(8, 5, 3, 0.56);
    position: relative;
    z-index: 2;
  }

  .andon-washi-core {
    position: relative;
    width: 100%;
    height: 100%;
    background: radial-gradient(circle at 50% 54%, #fff3cf 0%, #f5c97a 58%, #d68e42 100%);
    border: 1.5px solid #1c120c;
    display: grid;
    place-items: center;
    box-shadow: inset 0 0 14px rgba(176, 86, 26, 0.42);
  }

  .andon-flame {
    position: absolute;
    width: 18px;
    height: 28px;
    border-radius: 50% 50% 42% 42%;
    background: radial-gradient(circle, #ffffff, #ffe39a 62%, transparent 80%);
    filter: blur(2px);
    opacity: 0.78;
  }

  .andon-kanji {
    position: relative;
    font-family: var(--font-brush);
    font-size: 1.55rem;
    color: rgba(74, 34, 14, 0.74);
  }

  .andon-base {
    width: 102px;
    height: 16px;
    background: linear-gradient(180deg, #3b281b, #1f140d);
    border: 2px solid #140d09;
    position: relative;
    z-index: 2;
  }

  /* 2.5D Cedar Wooden Shelf Ledge */
  .cedar-ledge {
    position: relative;
    z-index: 5;
    width: 100%;
  }

  .ledge-top {
    height: 16px;
    background: linear-gradient(180deg, #6b4d35, #4d3523);
    border-top: 2px solid rgba(255, 232, 194, 0.24);
  }

  .ledge-front {
    height: 26px;
    background: linear-gradient(180deg, #3b2719, #22150d);
    border-top: 2px solid #140d09;
  }

  /* Bind New Volume Dialog */
  .binder-scrim {
    position: fixed;
    inset: 0;
    z-index: 40;
    background: rgba(12, 8, 12, 0.48);
    display: grid;
    place-items: center;
    padding: 20px;
  }

  .binder-dialog {
    width: min(680px, 92vw);
    background-color: #f4ecdc;
    background-image: url('/assets/materials/soft_washi_albedo.jpg');
    background-size: cover;
    border: 2.5px solid #17120e;
    padding: 16px 18px;
    box-shadow: 6px 6px 0 rgba(12, 8, 5, 0.48);
    display: flex;
    flex-direction: column;
    gap: 12px;
    color: #211913;
  }

  .bd-head { display: flex; justify-content: space-between; align-items: center; }
  .bd-head h2 { margin: 0; font-family: var(--font-brush); font-size: 1.15rem; font-weight: 400; }
  .bd-head button { width: 26px; height: 26px; background: none; border: 1.5px solid #17120e; cursor: pointer; }

  .bd-row { display: flex; gap: 10px; flex-wrap: wrap; }
  .bd-row label { flex: 1; min-width: 150px; display: flex; flex-direction: column; gap: 3px; font-family: var(--font-brush); font-size: 0.76rem; color: #54402e; }
  .bd-row label.narrow { flex: 0 0 68px; min-width: 68px; }
  .bd-row input, .bd-row select {
    background: rgba(255, 252, 244, 0.9);
    border: 1.5px solid #2b1f16;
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
    background: #14121a;
    border: 1.5px solid #2b2232;
    padding: 4px;
    display: flex;
    flex-direction: column;
    align-items: stretch;
    gap: 3px;
    cursor: pointer;
    color: #f6ebd4;
    text-align: left;
  }

  .bd-art-chip img { width: 100%; height: 48px; object-fit: cover; display: block; }
  .bd-art-chip small { font-size: 0.56rem; font-family: var(--font-serif); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .bd-art-chip.selected { border-color: #d65a4f; box-shadow: 0 0 0 1px #d65a4f; }

  .bd-foot { display: flex; justify-content: flex-end; }
</style>
