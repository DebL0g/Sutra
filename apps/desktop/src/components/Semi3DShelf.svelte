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
    syncConnected?: boolean;
    onSelectBook: (book: Book, openImmediately?: boolean) => void;
    onCreateBook: (req: {
      title: string;
      subtitle: string;
      theme: BookTheme;
      cover_fabric: CoverFabric;
      seal_inscription: string;
      coverArtId: EdoArtId;
    }) => Promise<void>;
    onOpenAlmanac: () => void;
    onOpenSync: () => void;
    onBack: () => void;
  }

  let {
    books,
    activeBookId,
    mouseX = 0,
    mouseY = 0,
    syncConnected = false,
    onSelectBook,
    onCreateBook,
    onOpenAlmanac,
    onOpenSync,
    onBack,
  }: Props = $props();

  let hoveredBookId = $state<string | null>(null);
  let pullingBookId = $state<string | null>(null);
  let creating = $state(false);
  let submitting = $state(false);
  let shelfLighting = $state<'dusk' | 'moonlit'>('dusk');

  let newTitle = $state('');
  let newSubtitle = $state('');
  let newTheme = $state<BookTheme>('washi_ink');
  let newFabric = $state<CoverFabric>('indigo_cloth');
  let newSeal = $state('心');
  let newCoverArt = $state<EdoArtId>('spider_lily');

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

  const shelfBooks = $derived(
    books.map((book, idx) => ({
      book,
      idx,
      fab: COVER_FABRICS[book.cover_fabric] ?? COVER_FABRICS.indigo_cloth,
      th: BOOK_THEMES[book.theme] ?? BOOK_THEMES.washi_ink,
      isActive: book.id === activeBookId,
      isHovered: book.id === hoveredBookId,
      isPulling: book.id === pullingBookId,
      isLeaning: idx === books.length - 1 && books.length >= 2,
    })),
  );

  // Octopath Traveler HD-2D parallax between background shoji window and foreground chigaidana shelves
  const dioramaTilt = $derived(
    `rotateY(${(mouseX * 3.0).toFixed(2)}deg) rotateX(${(1.6 - mouseY * 2.0).toFixed(2)}deg)`,
  );
  const shojiParallax = $derived(
    `translate3d(${(-mouseX * 16).toFixed(1)}px, ${(-mouseY * 9).toFixed(1)}px, 0) scale(1.07)`,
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

  function toggleLighting(): void {
    playPaperTurnSound();
    shelfLighting = shelfLighting === 'dusk' ? 'moonlit' : 'dusk';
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
    const heights = [258, 280, 266, 254, 274];
    return heights[index % heights.length];
  }
</script>

<section class="hd2d-shelf-stage" aria-label="SUTRA Library Shelf">
  <!-- Compact Crisp Header Bar -->
  <header class="shelf-header">
    <div class="shelf-title-pill" role="presentation" onpointerdown={() => void startDragWindow()}>
      <span class="shelf-chop">書</span>
      <div>
        <h1>SUTRA Library</h1>
        <small>Chigaidana Study · Pull any volume</small>
      </div>
    </div>

    <div class="shelf-win-actions">
      <button
        type="button"
        class={['shelf-btn lighting-btn', shelfLighting === 'moonlit' && 'moon']}
        onclick={toggleLighting}
        aria-label="Toggle shelf lighting between Golden Dusk and Moonlit Shoji"
      >
        {shelfLighting === 'dusk' ? '☀ Golden Dusk' : '☾ Moonlit Shoji'}
      </button>
      <button type="button" class="shelf-btn" onclick={onOpenAlmanac} aria-label="Open Koyomi Mood Almanac">
        暦 Almanac
      </button>
      <button type="button" class="shelf-btn" onclick={onOpenSync} aria-label="Open Sync and Vault Lock">
        {syncConnected ? '雲 Synced' : '雲 Sync'}
      </button>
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

  <!-- Two-Tier Chigaidana Edo Tokonoma Alcove (Octopath x Eastward 3-Plane Diorama!) -->
  <div class={['diorama-alcove', shelfLighting]} style="transform: {dioramaTilt};">
    <!-- BACK PLANE: Depth-of-Field Blurred Sunlit / Moonlit Shoji Lattice Window -->
    <div class="shoji-window-backplane" style="transform: {shojiParallax};" aria-hidden="true">
      <div class="shoji-celestial-disc"></div>
      <div class="shoji-lattice-grid"></div>
    </div>

    <!-- Diagonal Sunbeams / Moonlight Shafts & Top Cedar Beam -->
    <div class="alcove-light-shaft" aria-hidden="true"></div>
    <div class="alcove-top-beam" aria-hidden="true"></div>

    <!-- Hanging Edo Glass Wind Chime (Fūrin) with Swaying Crimson Poetry Slip -->
    <div class="furin-chime" aria-hidden="true">
      <span class="furin-string"></span>
      <span class="furin-bell"></span>
      <span class="furin-tanzaku">風</span>
    </div>

    <!-- UPPER STAGGERED CHIGAIDANA MINI-SHELF (Left-Top Floating Cedar Ledge with Tea Service!) -->
    <div class="upper-chigaidana-shelf" aria-hidden="true">
      <div class="tea-set">
        <div class="kyusu-pot">
          <span class="kyusu-handle"></span>
          <span class="kyusu-lid"></span>
          <span class="kyusu-spout"></span>
        </div>
        <div class="matcha-cup">
          <span class="steam-wisp w1"></span>
          <span class="steam-wisp w2"></span>
        </div>
        <div class="incense-tray">
          <span class="incense-ember"></span>
        </div>
      </div>
      <div class="upper-plank"></div>
      <div class="upper-bracket"></div>
    </div>

    <!-- MAIN LOWER DIORAMA STAGE: Natural Book Cluster (Left) + Live ASCII Cover Easel & Andon Lantern (Right) -->
    <div class="alcove-interior">
      <!-- Left: Upright & Slightly Leaning Stitched Volumes -->
      <div class="spines-cluster" role="list" aria-label="Volumes on shelf">
        <div class="brass-bookend" aria-hidden="true"></div>

        {#each shelfBooks as item (item.book.id)}
          <div
            class={[
              'spine-slot',
              item.isActive && 'active',
              item.isHovered && 'hovered',
              item.isPulling && 'pulling',
              item.isLeaning && 'leaning',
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
      </div>

      <!-- Right: Live High-Render ASCII Cover Display Easel + Warm Glowing Andon Paper Lantern -->
      <div class="right-tokonoma-showcase">
        {#if focusedBook}
          <button
            type="button"
            class="live-ascii-easel"
            onclick={() => grabBookFromShelf(focusedBook, true)}
            aria-label={`Open ${focusedBook.title} (${focusedArt.title} ASCII preview)`}
            title={`Click to open ${focusedBook.title}`}
          >
            <div class="easel-frame">
              <img src={focusedArt.coverAsciiUrl} alt="" class="easel-ascii-img" />
              <span class="easel-badge">{focusedArt.kanji}</span>
            </div>
            <div class="easel-plaque">
              <strong>{focusedBook.title}</strong>
              <span>{focusedArt.title} · {focusedArt.artist}</span>
            </div>
          </button>
        {/if}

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
    </div>

    <!-- FOREGROUND PLANE: Thick 2.5D Beveled Cedar Shelf Ledge -->
    <div class="cedar-ledge" aria-hidden="true">
      <div class="ledge-top"></div>
      <div class="ledge-front"></div>
    </div>
  </div>

  <!-- Bind New Volume Dialog with all 15 High-Render Edo ASCII Cover Options -->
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
          <span>Choose High-Render Edo ASCII Cover ({EDO_ASCII_LIST.length} Artworks)</span>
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
    gap: 16px;
    perspective: 1450px;
  }

  .shelf-header {
    position: relative;
    z-index: 8;
    width: min(980px, 96%);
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

  .shelf-btn.lighting-btn.moon {
    background: #1b2236;
    color: #dce8ff;
    border-color: #0e1320;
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

  /* Two-Tier Chigaidana Edo Study Alcove */
  .diorama-alcove {
    position: relative;
    width: min(980px, 95%);
    height: min(512px, 75vh);
    display: flex;
    flex-direction: column;
    justify-content: flex-end;
    background: #231812;
    border: 3px solid #140e0a;
    box-shadow:
      0 30px 64px rgba(10, 6, 4, 0.58),
      inset 0 18px 36px rgba(10, 6, 3, 0.62);
    overflow: hidden;
    transition: transform 0.16s ease-out;
  }

  /* BACK PLANE: Depth-of-Field Blurred Sunlit vs Moonlit Shoji Lattice Window */
  .shoji-window-backplane {
    position: absolute;
    inset: 16px 20px 42px;
    background:
      radial-gradient(ellipse at 72% 24%, rgba(255, 218, 142, 0.72), rgba(212, 148, 82, 0.36) 46%, rgba(56, 36, 22, 0.92) 86%),
      linear-gradient(180deg, #5e4028 0%, #2f1e13 100%);
    filter: blur(2.4px);
    z-index: 1;
    pointer-events: none;
    transition: transform 0.16s ease-out, background 0.4s ease;
  }

  .diorama-alcove.moonlit .shoji-window-backplane {
    background:
      radial-gradient(ellipse at 76% 24%, rgba(196, 218, 255, 0.56), rgba(68, 92, 146, 0.38) 42%, rgba(18, 22, 36, 0.94) 84%),
      linear-gradient(180deg, #1f2942 0%, #111626 100%);
  }

  .shoji-celestial-disc {
    position: absolute;
    top: 20px;
    right: 118px;
    width: 146px;
    height: 146px;
    border-radius: 50%;
    background: radial-gradient(circle, rgba(255, 240, 198, 0.85), rgba(242, 186, 108, 0.22) 64%, transparent 76%);
  }

  .diorama-alcove.moonlit .shoji-celestial-disc {
    width: 112px;
    height: 112px;
    top: 28px;
    right: 136px;
    background: radial-gradient(circle, rgba(240, 246, 255, 0.92), rgba(168, 198, 248, 0.34) 58%, transparent 74%);
  }

  .shoji-lattice-grid {
    position: absolute;
    inset: 0;
    background-image:
      linear-gradient(90deg, rgba(24, 16, 10, 0.82) 4px, transparent 4px),
      linear-gradient(180deg, rgba(24, 16, 10, 0.82) 4px, transparent 4px);
    background-size: 72px 58px;
    opacity: 0.74;
  }

  .alcove-light-shaft {
    position: absolute;
    inset: 0;
    background: linear-gradient(
      118deg,
      rgba(255, 226, 160, 0.02) 10%,
      rgba(255, 224, 154, 0.22) 44%,
      rgba(255, 206, 128, 0.08) 68%,
      rgba(16, 10, 6, 0.54) 100%
    );
    pointer-events: none;
    z-index: 2;
  }

  .diorama-alcove.moonlit .alcove-light-shaft {
    background: linear-gradient(
      118deg,
      rgba(150, 186, 248, 0.02) 10%,
      rgba(166, 198, 255, 0.16) 44%,
      rgba(110, 146, 212, 0.08) 68%,
      rgba(10, 12, 22, 0.58) 100%
    );
  }

  .alcove-top-beam {
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    height: 18px;
    background: linear-gradient(180deg, #4b3422, #261810);
    border-bottom: 2px solid #140d09;
    z-index: 6;
  }

  /* Hanging Edo Glass Wind Chime (Fūrin) */
  .furin-chime {
    position: absolute;
    top: 16px;
    right: 256px;
    z-index: 5;
    display: flex;
    flex-direction: column;
    align-items: center;
    transform-origin: top center;
    animation: chimeSway 4.8s ease-in-out infinite;
    pointer-events: none;
  }

  @keyframes chimeSway {
    0%, 100% { transform: rotate(-2.4deg); }
    50% { transform: rotate(2.6deg); }
  }

  .furin-string {
    width: 1.5px;
    height: 22px;
    background: rgba(242, 224, 192, 0.72);
  }

  .furin-bell {
    width: 24px;
    height: 22px;
    border-radius: 12px 12px 4px 4px;
    background: radial-gradient(circle at 35% 32%, rgba(255, 250, 240, 0.85), rgba(164, 210, 224, 0.45) 55%, rgba(56, 92, 114, 0.65));
    border: 1.5px solid #1a1412;
  }

  .furin-tanzaku {
    margin-top: 4px;
    width: 16px;
    height: 44px;
    background: #a83226;
    color: #faf0dc;
    border: 1.5px solid #17110d;
    font-family: var(--font-brush);
    font-size: 0.66rem;
    display: grid;
    place-items: center;
    box-shadow: 2px 3px 6px rgba(10, 6, 4, 0.45);
  }

  /* Upper Staggered Chigaidana Mini-Shelf (Tea Pot, Steaming Cup & Incense) */
  .upper-chigaidana-shelf {
    position: absolute;
    top: 96px;
    left: 24px;
    width: 228px;
    z-index: 4;
    pointer-events: none;
  }

  .tea-set {
    display: flex;
    align-items: flex-end;
    gap: 16px;
    padding-left: 18px;
    margin-bottom: -1px;
  }

  .kyusu-pot {
    position: relative;
    width: 46px;
    height: 30px;
    background: linear-gradient(135deg, #3e3a38, #1d1a19 70%);
    border: 2px solid #120e0c;
    border-radius: 12px 12px 6px 6px;
    box-shadow: 3px 4px 10px rgba(8, 5, 3, 0.5);
  }

  .kyusu-lid {
    position: absolute;
    top: -6px;
    left: 10px;
    width: 22px;
    height: 6px;
    background: #48423f;
    border: 1.5px solid #120e0c;
  }

  .kyusu-handle {
    position: absolute;
    top: 8px;
    left: -18px;
    width: 18px;
    height: 6px;
    background: #2b2624;
    border: 1.5px solid #120e0c;
    transform: rotate(-16deg);
  }

  .kyusu-spout {
    position: absolute;
    top: 6px;
    right: -11px;
    width: 12px;
    height: 7px;
    background: #2c2826;
    border: 1.5px solid #120e0c;
    transform: rotate(-28deg);
  }

  .matcha-cup {
    position: relative;
    width: 22px;
    height: 22px;
    background: linear-gradient(180deg, #d7c7a4, #a8926d);
    border: 2px solid #17120e;
    border-radius: 2px 2px 6px 6px;
  }

  .steam-wisp {
    position: absolute;
    bottom: 24px;
    width: 4px;
    height: 14px;
    background: rgba(255, 246, 232, 0.45);
    filter: blur(1px);
    animation: teaSteam 3.2s ease-in-out infinite;
  }

  .steam-wisp.w1 { left: 5px; }
  .steam-wisp.w2 { left: 11px; animation-delay: 1.4s; height: 18px; }

  @keyframes teaSteam {
    0% { transform: translateY(2px); opacity: 0; }
    45% { opacity: 0.6; }
    100% { transform: translateY(-16px) translateX(3px); opacity: 0; }
  }

  .incense-tray {
    position: relative;
    width: 44px;
    height: 8px;
    background: #4d3523;
    border: 1.5px solid #140d09;
  }

  .incense-ember {
    position: absolute;
    right: 6px;
    bottom: 6px;
    width: 26px;
    height: 2px;
    background: #7c6e5c;
    transform: rotate(-14deg);
  }

  .incense-ember::after {
    content: '';
    position: absolute;
    right: -2px;
    top: -1px;
    width: 4px;
    height: 4px;
    background: #ff7b47;
    box-shadow: 0 0 8px #ff7b47;
  }

  .upper-plank {
    height: 12px;
    background: linear-gradient(180deg, #5e422d, #362417);
    border: 2px solid #140d09;
    box-shadow: 0 8px 18px rgba(8, 5, 3, 0.56);
  }

  .upper-bracket {
    margin-left: 164px;
    width: 14px;
    height: 18px;
    background: #2b1c12;
    border: 2px solid #140d09;
    border-top: none;
  }

  /* Main Lower Diorama Interior */
  .alcove-interior {
    position: relative;
    z-index: 4;
    flex: 1;
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    padding: 40px 28px 0;
    gap: 20px;
  }

  /* Left: Natural Book Cluster */
  .spines-cluster {
    display: flex;
    align-items: flex-end;
    gap: 14px;
    padding-bottom: 2px;
  }

  .brass-bookend {
    width: 10px;
    height: 174px;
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
    transform-origin: bottom center;
    transition: transform 0.2s cubic-bezier(0.22, 1, 0.36, 1);
  }

  .spine-slot.leaning {
    margin-left: 8px;
    transform: rotate(-5.5deg);
  }

  .spine-slot.hovered {
    transform: translate3d(0, -18px, 0) scale(1.04) rotate(0deg);
    z-index: 6;
  }

  .spine-slot.pulling {
    transform: translate3d(0, -36px, 0) scale(1.1) rotate(0deg);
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

  .vol-num { font-family: var(--font-pixel); font-size: 0.48rem; color: rgba(242, 218, 170, 0.9); letter-spacing: 0.06em; }
  .spine-band { width: 100%; height: 4px; background: linear-gradient(180deg, rgba(255, 232, 194, 0.3), rgba(10, 6, 4, 0.65)); }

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
    margin-left: 10px;
    width: 54px;
    height: 236px;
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

  /* Right Tokonoma Showcase: Live High-Render ASCII Cover Easel + Glowing Andon Lantern */
  .right-tokonoma-showcase {
    display: flex;
    align-items: flex-end;
    gap: 18px;
    flex-shrink: 0;
  }

  .live-ascii-easel {
    appearance: none;
    width: 212px;
    background: #14121a;
    border: 2.5px solid #120d0a;
    outline: 1.5px solid rgba(224, 184, 114, 0.56);
    outline-offset: -4px;
    padding: 7px 7px 8px;
    box-shadow: 6px 10px 22px rgba(8, 5, 3, 0.64);
    display: flex;
    flex-direction: column;
    gap: 6px;
    cursor: pointer;
    text-align: left;
    transform: perspective(650px) rotateY(-8deg);
    transition: transform 0.18s ease, box-shadow 0.18s ease;
  }

  .live-ascii-easel:hover {
    transform: perspective(650px) rotateY(-2deg) translateY(-4px);
    box-shadow:
      0 0 0 1px #e4ba72,
      8px 14px 26px rgba(8, 5, 3, 0.72);
  }

  .easel-frame {
    position: relative;
    width: 100%;
    height: 214px;
    overflow: hidden;
    border: 1px solid rgba(224, 184, 114, 0.36);
    background: #100e16;
  }

  .easel-ascii-img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
  }

  .easel-badge {
    position: absolute;
    top: 6px;
    right: 6px;
    background: #a83226;
    color: #faf0dc;
    border: 1px solid rgba(255, 232, 198, 0.5);
    padding: 1px 5px;
    font-family: var(--font-brush);
    font-size: 0.72rem;
  }

  .easel-plaque {
    padding: 0 2px;
  }

  .easel-plaque strong {
    display: block;
    font-family: var(--font-brush);
    font-size: 0.88rem;
    font-weight: 400;
    color: #f6e1b2;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .easel-plaque span {
    display: block;
    font-family: var(--font-mono);
    font-size: 0.54rem;
    color: #cab898;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  /* Warm Glowing Eastward Wooden Paper Andon Lantern */
  .right-andon-lantern {
    position: relative;
    width: 106px;
    display: flex;
    flex-direction: column;
    align-items: center;
    flex-shrink: 0;
    padding-bottom: 2px;
  }

  .andon-aura {
    position: absolute;
    inset: -44px -38px -12px;
    background: radial-gradient(circle at 50% 52%, rgba(255, 198, 102, 0.48), rgba(236, 146, 62, 0.16) 54%, transparent 74%);
    pointer-events: none;
    animation: lanternPulse 3.6s ease-in-out infinite;
  }

  .diorama-alcove.moonlit .andon-aura {
    background: radial-gradient(circle at 50% 52%, rgba(255, 190, 92, 0.68), rgba(236, 134, 48, 0.24) 56%, transparent 76%);
  }

  @keyframes lanternPulse {
    0%, 100% { opacity: 0.85; transform: scale(1); }
    50% { opacity: 1; transform: scale(1.06); }
  }

  .andon-cap { width: 92px; height: 12px; background: linear-gradient(180deg, #3c291c, #24170f); border: 2px solid #140d09; position: relative; z-index: 2; }
  .andon-frame { width: 78px; height: 124px; background: #2c1d13; border-left: 6px solid #22160e; border-right: 6px solid #22160e; padding: 6px; box-shadow: 0 6px 18px rgba(8, 5, 3, 0.56); position: relative; z-index: 2; }
  .andon-washi-core { position: relative; width: 100%; height: 100%; background: radial-gradient(circle at 50% 54%, #fff3cf 0%, #f5c97a 58%, #d68e42 100%); border: 1.5px solid #1c120c; display: grid; place-items: center; box-shadow: inset 0 0 14px rgba(176, 86, 26, 0.42); }
  .andon-flame { position: absolute; width: 18px; height: 28px; border-radius: 50% 50% 42% 42%; background: radial-gradient(circle, #ffffff, #ffe39a 62%, transparent 80%); filter: blur(2px); opacity: 0.78; }
  .andon-kanji { position: relative; font-family: var(--font-brush); font-size: 1.5rem; color: rgba(74, 34, 14, 0.74); }
  .andon-base { width: 98px; height: 16px; background: linear-gradient(180deg, #3b281b, #1f140d); border: 2px solid #140d09; position: relative; z-index: 2; }

  /* Foreground 2.5D Cedar Shelf Ledge */
  .cedar-ledge { position: relative; z-index: 5; width: 100%; }
  .ledge-top { height: 16px; background: linear-gradient(180deg, #6b4d35, #4d3523); border-top: 2px solid rgba(255, 232, 194, 0.24); }
  .ledge-front { height: 26px; background: linear-gradient(180deg, #3b2719, #22150d); border-top: 2px solid #140d09; }

  /* Bind New Volume Dialog */
  .binder-scrim { position: fixed; inset: 0; z-index: 40; background: rgba(12, 8, 12, 0.48); display: grid; place-items: center; padding: 20px; }
  .binder-dialog { width: min(700px, 92vw); max-height: 90vh; overflow-y: auto; background-color: #f4ecdc; background-image: url('/assets/materials/soft_washi_albedo.jpg'); background-size: cover; border: 2.5px solid #17120e; padding: 16px 18px; box-shadow: 6px 6px 0 rgba(12, 8, 5, 0.48); display: flex; flex-direction: column; gap: 12px; color: #211913; }
  .bd-head { display: flex; justify-content: space-between; align-items: center; }
  .bd-head h2 { margin: 0; font-family: var(--font-brush); font-size: 1.15rem; font-weight: 400; }
  .bd-head button { width: 26px; height: 26px; background: none; border: 1.5px solid #17120e; cursor: pointer; }
  .bd-row { display: flex; gap: 10px; flex-wrap: wrap; }
  .bd-row label { flex: 1; min-width: 150px; display: flex; flex-direction: column; gap: 3px; font-family: var(--font-brush); font-size: 0.76rem; color: #54402e; }
  .bd-row label.narrow { flex: 0 0 68px; min-width: 68px; }
  .bd-row input, .bd-row select { background: rgba(255, 252, 244, 0.9); border: 1.5px solid #2b1f16; padding: 6px 9px; font-family: var(--font-serif); font-size: 0.8rem; color: #211913; user-select: text; }
  .bd-art-pick { display: flex; flex-direction: column; gap: 6px; }
  .bd-art-pick span { font-family: var(--font-brush); font-size: 0.78rem; color: #54402e; }
  .bd-art-grid { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 6px; }
  .bd-art-chip { background: #14121a; border: 1.5px solid #2b2232; padding: 4px; display: flex; flex-direction: column; align-items: stretch; gap: 3px; cursor: pointer; color: #f6ebd4; text-align: left; }
  .bd-art-chip img { width: 100%; height: 46px; object-fit: cover; display: block; }
  .bd-art-chip small { font-size: 0.56rem; font-family: var(--font-serif); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .bd-art-chip.selected { border-color: #d65a4f; box-shadow: 0 0 0 1px #d65a4f; }
  .bd-foot { display: flex; justify-content: flex-end; }
</style>
