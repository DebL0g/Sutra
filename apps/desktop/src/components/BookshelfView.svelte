<script lang="ts">
  /**
   * 3D-Perspective Edo Bamboo & Cedar Shodana (Surimono Book-Cabinet).
   *
   * Directly inspired by Ref #1 (Edo Surimono bamboo book-shelf with stacked horizontal Wahon books,
   * potted bonsai, lacquered brush box, silk tassels, sliding Kumiko lattice doors, and angled books
   * resting in front) + Ref #5 (patterned Edo Wahon covers with top-left Daisen strips).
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
  import { BOOK_THEMES, COVER_FABRICS } from '../lib/themes';
  import HankoSeal from './HankoSeal.svelte';

  interface Props {
    books: Book[];
    activeBookId: string | null;
    onSelectBook: (book: Book, openImmediately: boolean) => void;
    onCreateBook: (req: CreateBookRequest) => Promise<void>;
  }

  let { books, activeBookId, onSelectBook, onCreateBook }: Props = $props();

  let creating = $state(false);
  let newTitle = $state('');
  let newSubtitle = $state('');
  let newTheme = $state<BookTheme>('washi_ink');
  let newFabric = $state<CoverFabric>('indigo_cloth');
  let newSeal = $state('心');
  let submitting = $state(false);

  const themes = Object.values(BOOK_THEMES);
  const fabrics = Object.values(COVER_FABRICS);

  const featuredBook = $derived(books.find((b) => b.id === activeBookId) ?? books[0] ?? null);
  const featuredFabric = $derived(featuredBook ? COVER_FABRICS[featuredBook.cover_fabric] : null);
  const shelfBooks = $derived(
    books.map((book) => ({
      book,
      fabric: COVER_FABRICS[book.cover_fabric],
      palette: BOOK_THEMES[book.theme],
    })),
  );

  async function submitNewBook() {
    if (!newTitle.trim() || submitting) return;
    submitting = true;
    try {
      playClaspSound();
      await onCreateBook({
        title: newTitle.trim(),
        subtitle: newSubtitle.trim(),
        theme: newTheme,
        cover_fabric: newFabric,
        seal_inscription: newSeal.trim() || '経',
      });
      newTitle = '';
      newSubtitle = '';
      creating = false;
    } finally {
      submitting = false;
    }
  }

  function handleShelfDrag(e: PointerEvent) {
    if (e.button !== 0) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest('button, input, select')) return;
    void startDragWindow();
  }
</script>

<!-- Pure Floating Edo Bamboo & Cedar Shodana Book-Cabinet (Zero dark square backdrop!) -->
<section class="shodana-stage" aria-label="SUTRA Edo Shodana Bookshelf" onpointerdown={handleShelfDrag}>
  <!-- Subtle Top Washi Slip Header & Discreet Rim Controls -->
  <header class="shodana-top-bar">
    <div class="shodana-crest">
      <HankoSeal glyph="書架" size={40} filled={true} />
      <div>
        <h1>SUTRA Library</h1>
        <p>Hand-bound Edo Wahon volumes resting in a bamboo Shodana</p>
      </div>
    </div>

    <div class="shodana-actions">
      <button type="button" class="tanzaku-bind-btn" onclick={() => (creating = !creating)}>
        {creating ? 'Close Binder ×' : '＋ Bind New Volume'}
      </button>
      <button type="button" class="rim-dot" onclick={() => void minimizeWindow()} aria-label="Minimize">−</button>
      <button type="button" class="rim-dot close" onclick={() => void closeWindow()} aria-label="Close">×</button>
    </div>
  </header>

  {#if creating}
    <form
      class="binder-washi-card"
      onsubmit={(e) => {
        e.preventDefault();
        void submitNewBook();
      }}
    >
      <div class="binder-row">
        <label>
          <span>Volume Title</span>
          <input type="text" bind:value={newTitle} placeholder="e.g. Autumn Reflections" required />
        </label>
        <label>
          <span>Subtitle</span>
          <input type="text" bind:value={newSubtitle} placeholder="e.g. Tea Notes & Quiet Days" />
        </label>
        <label class="narrow">
          <span>Hanko</span>
          <input type="text" maxlength="2" bind:value={newSeal} />
        </label>
      </div>

      <div class="binder-row">
        <label>
          <span>Washi Paper Palette</span>
          <select bind:value={newTheme}>
            {#each themes as t (t.id)}
              <option value={t.id}>{t.kanji} · {t.name}</option>
            {/each}
          </select>
        </label>
        <label>
          <span>Woodblock Cover Cloth</span>
          <select bind:value={newFabric}>
            {#each fabrics as f (f.id)}
              <option value={f.id}>{f.name}</option>
            {/each}
          </select>
        </label>
        <button type="submit" class="bind-submit-btn" disabled={submitting}>
          {submitting ? 'Stitching Silk...' : 'Bind Volume onto Shelf'}
        </button>
      </div>
    </form>
  {/if}

  <!-- THE PHYSICAL 3D-PERSPECTIVE EDO BAMBOO SHODANA BOOK-CABINET (Inspired by Ref #1!) -->
  <div class="shodana-cabinet-scene">
    <!-- Top Shelf Objects: Illustrated Potted Pine Bonsai + Ornate Lacquer Brush Chest -->
    <div class="top-shelf-props" aria-hidden="true">
      <!-- Potted Miniature Edo Pine Bonsai -->
      <svg class="bonsai-svg" viewBox="0 0 150 116">
        <g stroke="#2a211b" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
          <!-- Ceramic cobalt pot -->
          <path d="M40 84 L106 84 L100 108 Q73 114 46 108 Z" fill="#3b5a68" />
          <ellipse cx="73" cy="84" rx="33" ry="6" fill="#527482" />
          <path d="M52 109 L50 114 M94 109 L96 114" stroke="#2a211b" stroke-width="3" />
          <!-- Gnarled bonsai trunk -->
          <path d="M72 82 C68 62, 86 52, 74 36 C68 28, 76 20, 86 24" fill="none" stroke="#6e4b34" stroke-width="8" />
          <path d="M74 56 C54 52, 46 44, 38 46" fill="none" stroke="#6e4b34" stroke-width="5" />
          <!-- Soft Edo foliage clouds -->
          <ellipse cx="86" cy="24" rx="28" ry="13" fill="#5b7857" />
          <ellipse cx="42" cy="44" rx="22" ry="11" fill="#698764" />
          <ellipse cx="102" cy="44" rx="18" ry="9" fill="#4f6c4c" />
          <!-- Tiny mossy rock & wildflower -->
          <ellipse cx="56" cy="82" rx="10" ry="6" fill="#8b8273" />
          <circle cx="88" cy="77" r="4" fill="#d96b5b" />
        </g>
      </svg>

      <!-- Ornate Gold-Leaf Bamboo Lacquer Suzuribako Chest on Top Right -->
      <svg class="lacquer-chest-svg" viewBox="0 0 210 106">
        <g stroke="#2a2018" stroke-width="1.8" stroke-linejoin="round">
          <!-- Open shallow tray peeking left -->
          <polygon points="10,74 74,56 96,74 32,92" fill="#8c5a38" />
          <polygon points="10,74 32,92 32,102 10,84" fill="#6b4227" />
          <!-- Main perspective wooden bamboo-painted box -->
          <polygon points="64,34 156,14 202,42 110,64" fill="#d4b07e" />
          <polygon points="64,34 110,64 110,102 64,72" fill="#b88c56" />
          <polygon points="110,64 202,42 202,80 110,102" fill="#9a6e3e" />
          <!-- Painted dark sumi bamboo leaves across the wood box (like Ref #1!) -->
          <path d="M124 88 Q140 62 154 54 M136 86 Q152 70 172 62 M156 80 Q176 58 192 52 M80 62 Q92 48 104 46" fill="none" stroke="#2c2219" stroke-width="3.2" stroke-linecap="round" />
        </g>
      </svg>
    </div>

    <!-- Main Cedar & Bamboo Shodana Cabinet Frame -->
    <div class="shodana-body">
      <!-- Top Perspective Cedar Plank with Swaying Silk Corner Tassels (Ref #1!) -->
      <div class="cedar-top-plank">
        <div class="silk-tassel left" aria-hidden="true">
          <span class="tassel-bow"></span>
          <span class="tassel-skirt"></span>
        </div>
        <div class="silk-tassel right" aria-hidden="true">
          <span class="tassel-bow"></span>
          <span class="tassel-skirt"></span>
        </div>
      </div>

      <!-- Interior 3-Bay Bamboo Structure -->
      <div class="cabinet-interior">
        <!-- Vertical Bamboo Corner Pillars -->
        <div class="bamboo-pillar" aria-hidden="true"></div>

        <!-- Main Book Bays: Interactive Standing & Stacked Edo Wahon Volumes -->
        <div class="shelf-bays-grid">
          <!-- Left Bay: Stacked Horizontal Wahon Archive Spine Pile (Decorative + Clickable!) -->
          <div class="horizontal-stack-bay" aria-label="Stacked archive folios">
            {#each shelfBooks as item (item.book.id)}
              <button
                type="button"
                class={['stacked-folio-slab', item.book.id === activeBookId && 'active']}
                style="--slab-bg: {item.fabric.base}; --slab-stitch: {item.fabric.stitch};"
                onclick={() => {
                  playPaperTurnSound();
                  onSelectBook(item.book, true);
                }}
                title={`Open ${item.book.title}`}
              >
                <span class="slab-cover-strip"></span>
                <span class="slab-pages-edge">
                  <strong>{item.book.title}</strong>
                  <small>{item.book.seal_inscription}</small>
                </span>
              </button>
            {/each}
            <!-- Additional antique folded blue/white filler volumes filling the left bamboo bay like Ref #1 -->
            {#each [1, 2, 3, 4, 5, 6] as n (n)}
              <div class="decorative-stack-slab" aria-hidden="true"></div>
            {/each}
          </div>

          <!-- Center/Upper Showcase Bay: Real Patterned Edo Wahon Books Standing Upright with Hover Pull-Out! -->
          <div class="showcase-books-bay">
            <div class="books-row">
              {#each shelfBooks as item (item.book.id)}
                <div class={['shodana-book-unit', item.book.id === activeBookId && 'selected']}>
                  <button
                    type="button"
                    class={['wahon-shelf-cover', item.fabric.lightCover && 'light']}
                    style="
                      --b-tex: url('{item.fabric.textureUrl}');
                      --b-base: {item.fabric.base};
                      --b-stitch: {item.fabric.stitch};
                    "
                    onclick={() => {
                      playClaspSound();
                      onSelectBook(item.book, false);
                    }}
                    aria-label={`Inspect ${item.book.title} cover`}
                  >
                    <!-- Thin authentic Yotsume-toji thread on spine edge -->
                    <svg class="mini-spine-svg" viewBox="0 0 18 220" preserveAspectRatio="none" aria-hidden="true">
                      <line x1="12" y1="8" x2="12" y2="212" stroke={item.fabric.stitch} stroke-width="1.6" />
                      <line x1="0" y1="8" x2="12" y2="8" stroke={item.fabric.stitch} stroke-width="1.6" />
                      <line x1="0" y1="212" x2="12" y2="212" stroke={item.fabric.stitch} stroke-width="1.6" />
                      {#each [48, 96, 144, 192] as sy (sy)}
                        <line x1="0" y1={sy} x2="12" y2={sy} stroke={item.fabric.stitch} stroke-width="1.6" />
                      {/each}
                    </svg>
                    <span class="mini-hanko">
                      <HankoSeal glyph={item.book.seal_inscription} size={26} filled={true} />
                    </span>
                    <span class="mini-daisen">
                      <strong>{item.book.title}</strong>
                      {#if item.book.subtitle}
                        <em>{item.book.subtitle}</em>
                      {/if}
                    </span>
                    <span class="mini-theme">{item.palette.kanji} · {item.palette.name}</span>
                  </button>

                  <div class="book-quick-bar">
                    <button
                      type="button"
                      class="shelf-act"
                      onclick={() => {
                        playClaspSound();
                        onSelectBook(item.book, false);
                      }}
                    >
                      Cover
                    </button>
                    <button
                      type="button"
                      class="shelf-act open"
                      onclick={() => {
                        playPaperTurnSound();
                        onSelectBook(item.book, true);
                      }}
                    >
                      Open →
                    </button>
                  </div>
                </div>
              {/each}
            </div>

            <!-- Lower Right Traditional Edo Geometric Kumiko Sliding Lattice Cabinet (Ref #1!) -->
            <div class="kumiko-lower-cabinet" aria-hidden="true">
              <div class="kumiko-door">
                <svg viewBox="0 0 180 64" preserveAspectRatio="none">
                  <rect x="3" y="3" width="174" height="58" fill="#e8dfd0" stroke="#9e7b54" stroke-width="3" />
                  <line x1="90" y1="3" x2="90" y2="61" stroke="#8c6943" stroke-width="2.5" />
                  <!-- Traditional Sayagata / Key-fret wooden lattice doors -->
                  <path d="M14 14 H76 V50 H14 Z M26 24 H64 V40 H26 Z M104 14 H166 V50 H104 Z M116 24 H154 V40 H116 Z" fill="none" stroke="#a6865e" stroke-width="2.4" />
                  <circle cx="84" cy="32" r="2.8" fill="#6b5134" />
                  <circle cx="96" cy="32" r="2.8" fill="#6b5134" />
                </svg>
              </div>
              <div class="bamboo-reed-panel"></div>
            </div>
          </div>
        </div>

        <div class="bamboo-pillar" aria-hidden="true"></div>
      </div>

      <!-- Bottom Cedar Base Plinth with Carved Cloud Feet -->
      <div class="cedar-base-plinth" aria-hidden="true">
        <span class="cloud-foot left"></span>
        <span class="cloud-foot right"></span>
      </div>
    </div>

    <!-- Foreground Angled Active Wahon Volume Resting in Front of the Shodana (Exactly like Ref #1!) -->
    {#if featuredBook && featuredFabric}
      <div class="foreground-angled-pair">
        <button
          type="button"
          class="angled-front-book"
          style="--b-tex: url('{featuredFabric.textureUrl}'); --b-base: {featuredFabric.base};"
          onclick={() => {
            playPaperTurnSound();
            onSelectBook(featuredBook, true);
          }}
        >
          <span class="angled-daisen">{featuredBook.title}</span>
          <span class="angled-cta">Resume Reading →</span>
        </button>
      </div>
    {/if}
  </div>
</section>

<style>
  .shodana-stage {
    position: relative;
    width: 100%;
    height: 100%;
    padding: 18px 26px 20px;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 10px;
    color: #241c16;
  }

  .shodana-top-bar {
    width: min(980px, 96%);
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 8px 14px;
    background-color: #f5ede0;
    background-image: url('/assets/materials/edo_washi_page.jpg');
    background-size: cover;
    border: 1.5px solid rgba(72, 52, 34, 0.42);
    border-radius: 4px;
    box-shadow: 0 8px 20px rgba(24, 16, 10, 0.16);
  }

  .shodana-crest {
    display: flex;
    align-items: center;
    gap: 12px;
  }

  .shodana-crest h1 {
    margin: 0;
    font-size: 1.24rem;
    color: #241c16;
  }

  .shodana-crest p {
    margin: 2px 0 0;
    font-size: 0.74rem;
    font-style: italic;
    color: #645340;
  }

  .shodana-actions {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .tanzaku-bind-btn {
    background: #b53a2d;
    border: 1px solid #8a261c;
    color: #fff8ee;
    font-family: var(--font-serif);
    font-size: 0.76rem;
    padding: 6px 14px;
    border-radius: 3px;
    cursor: pointer;
    box-shadow: 0 3px 10px rgba(181, 58, 45, 0.24);
  }

  .rim-dot {
    width: 24px;
    height: 24px;
    border-radius: 50%;
    border: 1px solid rgba(68, 52, 36, 0.35);
    background: #fbf5e9;
    color: #3a2d22;
    font-size: 0.76rem;
    display: grid;
    place-items: center;
    cursor: pointer;
  }

  .rim-dot.close:hover {
    background: #b53a2d;
    color: #fff8ee;
  }

  .binder-washi-card {
    width: min(980px, 96%);
    background-color: #f6efe0;
    background-image: url('/assets/materials/edo_washi_page.jpg');
    background-size: cover;
    border: 2px solid #8c5e38;
    border-radius: 4px;
    padding: 12px 16px;
    display: flex;
    flex-direction: column;
    gap: 10px;
    box-shadow: 0 12px 26px rgba(24, 16, 10, 0.2);
  }

  .binder-row {
    display: flex;
    gap: 12px;
    align-items: flex-end;
    flex-wrap: wrap;
  }

  .binder-row label {
    flex: 1;
    min-width: 160px;
    display: flex;
    flex-direction: column;
    gap: 3px;
    font-size: 0.7rem;
    color: #5a4836;
  }

  .binder-row label.narrow {
    flex: 0 0 68px;
    min-width: 68px;
  }

  .binder-row input,
  .binder-row select {
    background: #fffcf5;
    border: 1px solid rgba(90, 68, 44, 0.42);
    color: #241c16;
    padding: 6px 9px;
    font-family: var(--font-serif);
    font-size: 0.8rem;
    user-select: text;
  }

  .bind-submit-btn {
    background: #2e4c54;
    color: #faf3e5;
    border: 1px solid #1e343a;
    padding: 7px 16px;
    font-family: var(--font-serif);
    font-size: 0.78rem;
    cursor: pointer;
  }

  /* 3D-Perspective Bamboo & Warm Cedar Shodana Cabinet */
  .shodana-cabinet-scene {
    position: relative;
    width: min(980px, 96%);
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
    justify-content: center;
  }

  .top-shelf-props {
    display: flex;
    justify-content: space-between;
    align-items: flex-end;
    padding: 0 58px;
    margin-bottom: -10px;
    z-index: 3;
    pointer-events: none;
  }

  .bonsai-svg {
    width: 126px;
    height: 94px;
    filter: drop-shadow(0 5px 8px rgba(28, 18, 10, 0.2));
  }

  .lacquer-chest-svg {
    width: 184px;
    height: 90px;
    filter: drop-shadow(0 6px 10px rgba(28, 18, 10, 0.22));
  }

  .shodana-body {
    position: relative;
    display: flex;
    flex-direction: column;
    filter: drop-shadow(0 18px 34px rgba(24, 16, 10, 0.26));
  }

  /* Warm Pale-Cedar Top Shelf Plank (Ref #1 salmon-cedar wood tone!) */
  .cedar-top-plank {
    position: relative;
    height: 22px;
    background: linear-gradient(180deg, #e7c5a6 0%, #d4a680 65%, #b27e57 100%);
    border: 1.6px solid #4c3322;
    border-radius: 3px;
    z-index: 4;
  }

  /* Gently Swaying Pale Silk Tassels Hanging From Upper Bamboo Corners */
  .silk-tassel {
    position: absolute;
    top: 16px;
    display: flex;
    flex-direction: column;
    align-items: center;
    transform-origin: top center;
    animation: tasselSway 5.4s ease-in-out infinite;
  }

  .silk-tassel.left { left: 10px; }
  .silk-tassel.right { right: 10px; animation-delay: -2.2s; }

  @keyframes tasselSway {
    0%, 100% { transform: rotate(-2.5deg); }
    50% { transform: rotate(2.5deg); }
  }

  .tassel-bow {
    width: 18px;
    height: 9px;
    border: 2px solid #8c8672;
    border-radius: 9px;
    background: #d9d3bc;
  }

  .tassel-skirt {
    width: 11px;
    height: 30px;
    background: linear-gradient(180deg, #d8d2ba, #b8b094);
    border: 1px solid #6b6452;
    clip-path: polygon(22% 0, 78% 0, 100% 100%, 0 100%);
  }

  .cabinet-interior {
    margin: 0 22px;
    display: grid;
    grid-template-columns: 16px 1fr 16px;
    background: linear-gradient(180deg, #d8c7af 0%, #e7dcc8 45%, #d6c3a8 100%);
    border-left: 1px solid #4c3322;
    border-right: 1px solid #4c3322;
    overflow: hidden;
  }

  /* Segmented Warm Amber Bamboo Pillars */
  .bamboo-pillar {
    background:
      repeating-linear-gradient(
        180deg,
        transparent 0px,
        transparent 62px,
        #5e341e 63px,
        #e8b88c 65px,
        transparent 67px
      ),
      linear-gradient(90deg, #a85e38 0%, #d48c60 45%, #8f4c2a 100%);
    border-left: 1.5px solid #4c3322;
    border-right: 1.5px solid #4c3322;
  }

  .shelf-bays-grid {
    display: grid;
    grid-template-columns: 188px 1fr;
    gap: 14px;
    padding: 14px 16px 12px;
  }

  /* Left Bay: Stacked Horizontal Blue/Cream Wahon Volumes (Exactly like Ref #1!) */
  .horizontal-stack-bay {
    display: flex;
    flex-direction: column;
    justify-content: flex-end;
    gap: 4px;
    padding-right: 12px;
    border-right: 8px solid #b87046;
  }

  .stacked-folio-slab {
    appearance: none;
    width: 100%;
    padding: 0;
    border: 1.4px solid #3c2b1e;
    background: #f5ede0;
    border-radius: 2px;
    overflow: hidden;
    display: flex;
    flex-direction: column;
    cursor: pointer;
    transition: transform 0.18s cubic-bezier(0.22, 0.85, 0.28, 1);
    will-change: transform;
  }

  .stacked-folio-slab:hover,
  .stacked-folio-slab.active {
    transform: translate3d(8px, 0, 0);
  }

  .slab-cover-strip {
    height: 7px;
    background: var(--slab-bg);
    border-bottom: 1px solid rgba(255, 250, 238, 0.4);
  }

  .slab-pages-edge {
    padding: 4px 8px;
    display: flex;
    justify-content: space-between;
    align-items: center;
    background: repeating-linear-gradient(180deg, #f6efe2 0px, #f6efe2 3px, #e3d6be 4px);
    color: #241c16;
    font-family: var(--font-serif);
    font-size: 0.68rem;
  }

  .slab-pages-edge small {
    color: #b53a2d;
    font-weight: 700;
  }

  .decorative-stack-slab {
    height: 16px;
    border: 1.2px solid #423326;
    background: linear-gradient(180deg, #325568 0%, #325568 38%, #f3ebdc 39%, #f3ebdc 100%);
    border-radius: 1px;
  }

  /* Center & Upper Showcase Bay: Real Upright Patterned Edo Wahon Books */
  .showcase-books-bay {
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    gap: 12px;
  }

  .books-row {
    display: flex;
    gap: 16px;
    align-items: flex-end;
    flex-wrap: wrap;
  }

  .shodana-book-unit {
    width: 174px;
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .wahon-shelf-cover {
    position: relative;
    height: 214px;
    padding: 12px 12px 10px 24px;
    text-align: left;
    background-color: var(--b-base);
    background-image: var(--b-tex);
    background-size: cover;
    border: 1.5px solid rgba(36, 26, 18, 0.56);
    border-radius: 2px 5px 5px 2px;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    cursor: pointer;
    overflow: hidden;
    box-shadow:
      6px 0 0 #efe5d2,
      8px 6px 16px rgba(24, 16, 10, 0.24);
    transition: transform 0.22s cubic-bezier(0.22, 0.85, 0.28, 1), box-shadow 0.22s ease;
    will-change: transform;
  }

  .wahon-shelf-cover:hover {
    transform: translate3d(0, -10px, 0) rotate(-1.2deg);
    box-shadow:
      6px 0 0 #efe5d2,
      10px 16px 24px rgba(24, 16, 10, 0.32);
  }

  .shodana-book-unit.selected .wahon-shelf-cover {
    outline: 2px solid #b53a2d;
    outline-offset: 2px;
  }

  .mini-spine-svg {
    position: absolute;
    left: 0;
    top: 0;
    width: 18px;
    height: 100%;
    pointer-events: none;
  }

  .mini-hanko {
    align-self: flex-end;
  }

  .mini-daisen {
    background-color: #f5ede0;
    background-image: url('/assets/materials/edo_washi_page.jpg');
    background-size: cover;
    border: 1.2px solid #261e17;
    padding: 7px 8px;
    color: #221b15;
    font-family: var(--font-serif);
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .mini-daisen strong { font-size: 0.82rem; line-height: 1.15; }
  .mini-daisen em { font-size: 0.64rem; color: #5e4f40; }

  .mini-theme {
    font-family: var(--font-mono);
    font-size: 0.56rem;
    color: rgba(250, 244, 232, 0.9);
    text-shadow: 0 1px 2px rgba(0, 0, 0, 0.55);
  }

  .wahon-shelf-cover.light .mini-theme {
    color: #46392c;
    text-shadow: none;
  }

  .book-quick-bar {
    display: flex;
    justify-content: space-between;
    gap: 6px;
  }

  .shelf-act {
    flex: 1;
    background: #f5ede0;
    border: 1px solid rgba(72, 54, 36, 0.36);
    color: #362a20;
    font-family: var(--font-serif);
    font-size: 0.68rem;
    padding: 4px 6px;
    border-radius: 2px;
    cursor: pointer;
  }

  .shelf-act.open {
    background: #2e4c54;
    border-color: #1f363c;
    color: #faf3e5;
  }

  /* Lower-Right Edo Kumiko Sliding Lattice Cabinet (Ref #1) */
  .kumiko-lower-cabinet {
    display: grid;
    grid-template-columns: 1fr 120px;
    gap: 8px;
    height: 76px;
    padding-top: 8px;
    border-top: 6px solid #d4a680;
    overflow: hidden;
  }

  .kumiko-door {
    height: 62px;
    overflow: hidden;
  }

  .kumiko-door svg {
    width: 100%;
    height: 62px;
    display: block;
  }

  .bamboo-reed-panel {
    height: 62px;
    background: repeating-linear-gradient(
      90deg,
      #ba724c 0px,
      #d6946c 4px,
      #7c462a 6px
    );
    border: 1.5px solid #4c3322;
  }

  .cedar-base-plinth {
    position: relative;
    height: 16px;
    background: linear-gradient(180deg, #deb591, #b37e56);
    border: 1.6px solid #4c3322;
    border-radius: 2px;
  }

  .cloud-foot {
    position: absolute;
    bottom: -10px;
    width: 34px;
    height: 11px;
    background: #c28e64;
    border: 1.5px solid #4c3322;
    border-radius: 0 0 10px 10px;
  }

  .cloud-foot.left { left: 26px; }
  .cloud-foot.right { right: 26px; }

  /* Foreground Angled Book Resting in Front of the Shodana (Ref #1!) */
  .foreground-angled-pair {
    display: flex;
    justify-content: flex-start;
    padding: 12px 0 0 42px;
  }

  .angled-front-book {
    appearance: none;
    background-color: var(--b-base);
    background-image: var(--b-tex);
    background-size: cover;
    border: 1.5px solid #2b2119;
    padding: 8px 18px;
    border-radius: 2px;
    display: inline-flex;
    align-items: center;
    gap: 14px;
    cursor: pointer;
    transform: perspective(600px) rotateX(18deg) rotate(-2.5deg);
    box-shadow:
      0 6px 0 #efe4d0,
      0 12px 22px rgba(24, 16, 10, 0.26);
    transition: transform 0.2s cubic-bezier(0.22, 0.85, 0.28, 1);
  }

  .angled-front-book:hover {
    transform: perspective(600px) rotateX(8deg) rotate(0deg) translate3d(0, -4px, 0);
  }

  .angled-daisen {
    background: #f5ede0;
    border: 1px solid #261d16;
    color: #221b15;
    font-family: var(--font-serif);
    font-size: 0.78rem;
    font-weight: 700;
    padding: 3px 10px;
  }

  .angled-cta {
    font-family: var(--font-serif);
    font-size: 0.74rem;
    color: #fff8ec;
    text-shadow: 0 1px 2px rgba(0, 0, 0, 0.6);
  }
</style>
