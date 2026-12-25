<script lang="ts">
  /**
   * SUTRA 3D — Unified Three.js WebGL2 Book & Spine-Out Library Stage.
   *
   * One continuous 3D camera & PBR scene drives:
   *   1. Spine-Out 3D Library Shelf (hover slides a book forward; click pulls it out from the middle)
   *   2. Held 3D Book Cover (woven cloth + stitched leather spine + brass clasp + high-render ASCII plate)
   *   3. Real 3D Hinged Cover Unfold (0° -> -176°) into Gently Arched 3D Open Pages
   *   4. Real 3D Cylindrical Curled Page-Flip Animation + Clean Book-Only Writing Layer & Floating Workshop Popup
   */
  import { onDestroy, onMount } from 'svelte';
  import OpenSpreadOverlay from './components/OpenSpreadOverlay.svelte';
  import {
    addAttachment,
    burnSpreadEntry,
    closeWindow,
    createBook,
    createSpreadEntry,
    deleteAttachment,
    isTauriRuntime,
    listBooks,
    listEntriesForBook,
    minimizeWindow,
    saveSpreadEntry,
    searchEntries,
    setBookWindowMode,
    startDragWindow,
    summarizeEmotions,
    toggleEntryBookmark,
    updateBookTheme,
    type AddAttachmentRequest,
    type Book,
    type BookTheme,
    type CoverFabric,
    type CreateBookRequest,
    type SearchHit,
    type SpreadBundle,
    type SpreadEntry,
    type SumiSceneKind,
    type WindowMode,
  } from './lib/bridge';
  import { playClaspSound, playPaperTurnSound } from './lib/edoAudio';
  import type { AsciiRenderMode } from './lib/gpuAsciiEngine';
  import {
    Sutra3DEngine,
    type PageTurnSnapshot,
    type ProjectedSpreadRect,
  } from './lib/sutra3dScene';
  import { BOOK_THEMES, COVER_FABRICS, SCENE_CATALOG } from './lib/themes';

  let mode = $state<WindowMode>('closed');
  let animatingCover = $state(false);
  let books = $state<Book[]>([]);
  let activeBookId = $state<string | null>(null);
  let spreads = $state<SpreadBundle[]>([]);
  let currentSpreadIndex = $state(0);
  let asciiMode = $state<AsciiRenderMode>('braille');
  let saveStatus = $state<'saved' | 'saving' | 'dirty'>('saved');
  let bootError = $state<string | null>(null);
  let booted = $state(false);

  // 3D Stage & Projection state
  let canvasEl = $state<HTMLCanvasElement | null>(null);
  let engine = $state<Sutra3DEngine | null>(null);
  let webglReady = $state(false);
  let projectedSpreadRect = $state<ProjectedSpreadRect | null>(null);
  let isTurningPage = $state(false);
  let pendingFlipIndex = $state<number | null>(null);

  // Shelf Hover & Bind New Volume popup state
  let hoveredShelfBookId = $state<string | null>(null);
  let customCoverScene = $state<SumiSceneKind | null>(null);
  let creatingBook = $state(false);
  let newTitle = $state('');
  let newSubtitle = $state('');
  let newTheme = $state<BookTheme>('washi_ink');
  let newFabric = $state<CoverFabric>('indigo_cloth');
  let newSeal = $state('心');
  let submittingBook = $state(false);

  let saveTimer: ReturnType<typeof setTimeout> | null = null;
  let fallbackAnimTimer: ReturnType<typeof setTimeout> | null = null;

  const isDesktopFrameless = isTauriRuntime();
  const themes = Object.values(BOOK_THEMES);
  const fabrics = Object.values(COVER_FABRICS);

  const activeBook = $derived(books.find((b) => b.id === activeBookId) ?? books[0] ?? null);
  const hoveredShelfBook = $derived(
    hoveredShelfBookId ? (books.find((b) => b.id === hoveredShelfBookId) ?? null) : null,
  );
  const SCENE_CYCLE: SumiSceneKind[] = [
    'temple_lantern', // Edo Bamboo Tiger
    'mist_mountains', // Edo Snow Leopard
    'incense_smoke',  // Kitsune & Foxfire Yokai
    'koi_ripples',    // Hyakki Lantern Yokai
    'bamboo_rain',    // Great Wave & Fuji
    'storm_ink',      // Plum Blossoms in Snow
  ];
  const coverScene = $derived<SumiSceneKind>(
    customCoverScene ?? spreads[spreads.length - 1]?.emotion_summary.scene ?? 'temple_lantern',
  );
  const coverSceneMeta = $derived(SCENE_CATALOG[coverScene]);

  function cycleCoverArtStyle() {
    playPaperTurnSound();
    const idx = SCENE_CYCLE.indexOf(coverScene);
    customCoverScene = SCENE_CYCLE[(idx + 1) % SCENE_CYCLE.length];
  }

  async function loadBookSpreads(bookId: string) {
    let loaded = await listEntriesForBook(bookId);
    if (loaded.length === 0) {
      const created = await createSpreadEntry(bookId);
      loaded = [created];
    }
    spreads = loaded;
    currentSpreadIndex = Math.max(0, loaded.length - 1);
  }

  async function bootstrap() {
    bootError = null;
    try {
      const loadedBooks = await listBooks();
      books = loadedBooks;
      if (loadedBooks.length > 0) {
        activeBookId = loadedBooks[0].id;
        await loadBookSpreads(loadedBooks[0].id);
      }
    } catch (err) {
      bootError = err instanceof Error ? err.message : String(err);
    } finally {
      booted = true;
    }
  }

  function init3DEngine() {
    if (!canvasEl || typeof window === 'undefined') return;
    // Gracefully skip WebGL2 engine inside jsdom / non-WebGL unit test environments
    let probeGl: WebGLRenderingContext | WebGL2RenderingContext | null = null;
    try {
      probeGl = canvasEl.getContext('webgl2') ?? canvasEl.getContext('webgl');
    } catch {
      probeGl = null;
    }
    if (!probeGl) {
      webglReady = false;
      return;
    }

    try {
      const instance = new Sutra3DEngine(canvasEl, {
        onHoverShelfBook: (bookId) => {
          if (bookId && bookId !== hoveredShelfBookId) {
            playPaperTurnSound();
          }
          hoveredShelfBookId = bookId;
        },
        onSelectShelfBook: (bookId) => {
          const picked = books.find((b) => b.id === bookId);
          if (picked) {
            void handleSelectBook(picked, false);
          }
        },
        onClickNewSlot: () => {
          creatingBook = true;
        },
        onClickClosedBook: () => {
          handleOpenBook();
        },
        onModeAnimationDone: (doneMode) => {
          animatingCover = false;
          mode = doneMode;
          void setBookWindowMode(doneMode);
        },
        onPageFlipHalfway: () => {
          if (pendingFlipIndex !== null) {
            currentSpreadIndex = pendingFlipIndex;
            pendingFlipIndex = null;
          }
        },
        onPageFlipComplete: () => {
          if (pendingFlipIndex !== null) {
            currentSpreadIndex = pendingFlipIndex;
            pendingFlipIndex = null;
          }
          isTurningPage = false;
        },
        onSpreadRectChange: (rect) => {
          projectedSpreadRect = rect;
        },
      });
      engine = instance;
      webglReady = true;
    } catch {
      webglReady = false;
    }
  }

  onMount(() => {
    init3DEngine();
    void bootstrap();
  });

  onDestroy(() => {
    if (saveTimer !== null) clearTimeout(saveTimer);
    if (fallbackAnimTimer !== null) clearTimeout(fallbackAnimTimer);
    engine?.dispose();
  });

  // Keep 3D Shelf synchronized with books list
  $effect(() => {
    if (engine && books.length > 0) {
      engine.setShelfBooks(books, activeBookId);
    }
  });

  // Keep 3D Active Book cover, paper palette & ASCII plate synchronized
  $effect(() => {
    if (engine && activeBook) {
      engine.setActiveBook(activeBook, spreads.length, coverScene);
    }
  });

  function handleOpenBook() {
    if (animatingCover || mode === 'open') return;
    playClaspSound();
    animatingCover = true;
    if (engine && webglReady) {
      engine.setMode('opening', true);
    } else {
      fallbackAnimTimer = setTimeout(() => {
        animatingCover = false;
        mode = 'open';
        void setBookWindowMode('open');
      }, 120);
    }
  }

  function handleCloseCover() {
    if (animatingCover) return;
    playClaspSound();
    if (engine && webglReady && mode === 'open') {
      animatingCover = true;
      mode = 'closed';
      engine.setMode('closed', true);
    } else {
      mode = 'closed';
      engine?.setMode('closed', false);
      void setBookWindowMode('closed');
    }
  }

  function handleOpenShelf() {
    playPaperTurnSound();
    animatingCover = false;
    creatingBook = false;
    mode = 'shelf';
    engine?.setMode('shelf', true);
    void setBookWindowMode('shelf');
  }

  async function handleSelectBook(book: Book, openImmediately: boolean) {
    playClaspSound();
    activeBookId = book.id;
    await loadBookSpreads(book.id);
    if (openImmediately) {
      mode = 'open';
      engine?.setMode('open', false);
      await setBookWindowMode('open');
    } else {
      mode = 'closed';
      engine?.setMode('closed', false);
      await setBookWindowMode('closed');
    }
  }

  async function submitNewBook() {
    if (!newTitle.trim() || submittingBook) return;
    submittingBook = true;
    try {
      playClaspSound();
      const req: CreateBookRequest = {
        title: newTitle.trim(),
        subtitle: newSubtitle.trim(),
        theme: newTheme,
        cover_fabric: newFabric,
        seal_inscription: newSeal.trim() || '経',
      };
      const created = await createBook(req);
      books = [...books, created];
      activeBookId = created.id;
      await loadBookSpreads(created.id);
      newTitle = '';
      newSubtitle = '';
      creatingBook = false;
      mode = 'closed';
      engine?.setMode('closed', false);
      await setBookWindowMode('closed');
    } finally {
      submittingBook = false;
    }
  }

  function handleTriggerFlip(dir: 'next' | 'prev', snapshot: PageTurnSnapshot) {
    const targetIdx = dir === 'prev' ? currentSpreadIndex - 1 : currentSpreadIndex + 1;
    if (targetIdx < 0 || targetIdx >= spreads.length) return;

    if (engine && webglReady) {
      isTurningPage = true;
      pendingFlipIndex = targetIdx;
      engine.startPageFlip(dir, snapshot);
    } else {
      currentSpreadIndex = targetIdx;
    }
  }

  function handleDragFlip(dir: 'next' | 'prev', progress: number, snapshot: PageTurnSnapshot) {
    const targetIdx = dir === 'prev' ? currentSpreadIndex - 1 : currentSpreadIndex + 1;
    if (targetIdx < 0 || targetIdx >= spreads.length) return;
    isTurningPage = true;
    pendingFlipIndex = targetIdx;
    engine?.setDragPageFlip(dir, progress, snapshot);
  }

  function handleEndDragFlip(commit: boolean) {
    if (!commit) {
      pendingFlipIndex = null;
    }
    if (engine && webglReady) {
      engine.finishDragPageFlip(commit);
    } else {
      if (commit && pendingFlipIndex !== null) {
        currentSpreadIndex = pendingFlipIndex;
      }
      pendingFlipIndex = null;
      isTurningPage = false;
    }
  }

  function handleUpdateEntry(updated: SpreadEntry) {
    spreads = spreads.map((bundle) =>
      bundle.entry.id === updated.id
        ? {
            ...bundle,
            entry: updated,
            emotion_summary: summarizeEmotions(updated.emotions),
          }
        : bundle,
    );
    saveStatus = 'dirty';

    if (saveTimer !== null) clearTimeout(saveTimer);
    saveTimer = setTimeout(async () => {
      saveStatus = 'saving';
      try {
        const persisted = await saveSpreadEntry(updated);
        spreads = spreads.map((b) => (b.entry.id === persisted.entry.id ? persisted : b));
        saveStatus = 'saved';
      } catch {
        saveStatus = 'dirty';
      }
    }, 280);
  }

  async function handleNewSpread() {
    if (!activeBook) return;
    const created = await createSpreadEntry(activeBook.id);
    spreads = [...spreads, created];
    currentSpreadIndex = spreads.length - 1;
  }

  async function handleToggleBookmark(entryId: string, bookmarked: boolean) {
    await toggleEntryBookmark(entryId, bookmarked);
    spreads = spreads.map((bundle) =>
      bundle.entry.id === entryId
        ? { ...bundle, entry: { ...bundle.entry, is_bookmarked: bookmarked } }
        : bundle,
    );
  }

  async function handleAddAttachment(req: AddAttachmentRequest) {
    const created = await addAttachment(req);
    spreads = spreads.map((bundle) =>
      bundle.entry.id === created.entry_id
        ? { ...bundle, attachments: [...bundle.attachments, created] }
        : bundle,
    );
  }

  async function handleDeleteAttachment(attachmentId: string) {
    await deleteAttachment(attachmentId);
    spreads = spreads.map((bundle) => ({
      ...bundle,
      attachments: bundle.attachments.filter((a) => a.id !== attachmentId),
    }));
  }

  async function handleBurnEntry(entryId: string, hardWipe: boolean) {
    await burnSpreadEntry(entryId, hardWipe);
    if (activeBook) {
      await loadBookSpreads(activeBook.id);
    }
  }

  async function handleSearch(query: string): Promise<SearchHit[]> {
    if (!activeBook) return [];
    return searchEntries(query, activeBook.id);
  }

  async function handleChangeTheme(theme: BookTheme) {
    if (!activeBook) return;
    const updated = await updateBookTheme(activeBook.id, theme);
    books = books.map((b) => (b.id === updated.id ? updated : b));
  }
</script>

<!-- Unified 3D Transparent Stage: Subtle Warm Atmospheric Backdrop in Browser Preview, Pure Floating 3D in Desktop -->
<main class={['sutra-3d-root', !isDesktopFrameless && 'preview-atmosphere']} data-mode={mode}>
  <!-- Full-Stage 60fps Three.js WebGL2 Canvas -->
  <canvas bind:this={canvasEl} class="stage-3d-canvas" aria-label="SUTRA 3D Book Stage"></canvas>

  {#if bootError}
    <section class="boot-card" role="alert">
      <h2>Could not unbind SUTRA</h2>
      <p>{bootError}</p>
      <button type="button" onclick={() => void bootstrap()}>Retry</button>
    </section>
  {:else if !booted}
    <section class="boot-card" aria-busy="true">
      <p>Preparing ink &amp; paper…</p>
    </section>
  {:else if mode === 'shelf'}
    <!-- SPINE-OUT 3D LIBRARY SHELF FLOATING HUD (Minimal, Non-Overwhelming) -->
    <div class="shelf-hud">
      <header class="hud-top">
        <div class="hud-brand" role="presentation" onpointerdown={() => void startDragWindow()}>
          <span class="brand-chop">書</span>
          <div>
            <h1>SUTRA Library</h1>
            <small>Hover any spine to slide it forward — pull from the middle to read</small>
          </div>
        </div>
        <div class="hud-actions">
          <button type="button" class="pill-btn primary" onclick={() => (creatingBook = !creatingBook)}>
            {creatingBook ? 'Close Binder ×' : '＋ Bind New Volume'}
          </button>
          <button type="button" class="win-dot" onclick={() => void minimizeWindow()} aria-label="Minimize">−</button>
          <button type="button" class="win-dot close" onclick={() => void closeWindow()} aria-label="Close">×</button>
        </div>
      </header>

      {#if hoveredShelfBook}
        <div class="spine-hover-tag" role="status">
          <strong>{hoveredShelfBook.title}</strong>
          <span>{hoveredShelfBook.subtitle || 'Click spine to pull from shelf'}</span>
        </div>
      {/if}

      <!-- Clean Bottom Spine Quick-Grab Strip (Keyboard + Vitest + Direct Open accessibility) -->
      <div class="shelf-quick-strip" aria-label="Volumes on shelf">
        {#each books as book (book.id)}
          <div class={['quick-vol', book.id === activeBookId && 'active']}>
            <button
              type="button"
              class="qv-title"
              onclick={() => void handleSelectBook(book, false)}
            >
              <span class="qv-seal">{book.seal_inscription}</span>
              <span>{book.title}</span>
            </button>
            <button
              type="button"
              class="qv-open"
              onclick={() => void handleSelectBook(book, true)}
            >
              Open →
            </button>
          </div>
        {/each}
      </div>

      {#if creatingBook}
        <div class="binder-scrim" role="presentation" onclick={(e) => e.target === e.currentTarget && (creatingBook = false)}>
          <form
            class="binder-modal"
            onsubmit={(e) => {
              e.preventDefault();
              void submitNewBook();
            }}
          >
            <h2>Bind New Volume</h2>
            <div class="binder-grid">
              <label>
                <span>Volume Title</span>
                <input type="text" bind:value={newTitle} placeholder="e.g. Autumn Reflections" required />
              </label>
              <label>
                <span>Subtitle</span>
                <input type="text" bind:value={newSubtitle} placeholder="e.g. Quiet Mornings & Ink" />
              </label>
              <label class="narrow">
                <span>Seal</span>
                <input type="text" maxlength="2" bind:value={newSeal} />
              </label>
            </div>
            <div class="binder-grid">
              <label>
                <span>Paper Palette</span>
                <select bind:value={newTheme}>
                  {#each themes as t (t.id)}
                    <option value={t.id}>{t.kanji} · {t.name}</option>
                  {/each}
                </select>
              </label>
              <label>
                <span>Woven Cover Cloth</span>
                <select bind:value={newFabric}>
                  {#each fabrics as f (f.id)}
                    <option value={f.id}>{f.name}</option>
                  {/each}
                </select>
              </label>
              <button type="submit" class="pill-btn primary" disabled={submittingBook}>
                {submittingBook ? 'Binding…' : 'Bind Volume onto Shelf'}
              </button>
            </div>
          </form>
        </div>
      {/if}
    </div>
  {:else if mode === 'closed' && activeBook}
    <!-- PURE OPTION A FLOATING BOOK: Compact unobtrusive controls hugging the floating 3D volume (NO full-window bars!) -->
    <div class="cover-hud floating-only">
      <h1 class="sr-only">{activeBook.title}</h1>
      <div class="floating-book-dock">
        <button type="button" class="dock-btn" onclick={handleOpenShelf} aria-label="Library Shelf" title="3D Library Shelf">
          書架 Shelf
        </button>
        <button
          type="button"
          class="dock-btn"
          onclick={cycleCoverArtStyle}
          aria-label="Cycle Edo Cover Art Style"
          title="Switch between Edo Tiger, Snow Leopard, Kitsune & Lantern Yōkai cover art"
        >
          {coverSceneMeta.kanji} · {coverSceneMeta.name} ↻
        </button>
        <button
          type="button"
          class="dock-btn primary"
          disabled={animatingCover}
          onclick={handleOpenBook}
          aria-label="Unclasp & Open"
        >
          {animatingCover ? 'Unfolding…' : 'Unclasp →'}
        </button>
        <button
          type="button"
          class="dock-dot drag"
          onpointerdown={() => void startDragWindow()}
          aria-label="Drag book"
          title="Drag floating book"
        >
          ✥
        </button>
        <button type="button" class="dock-dot" onclick={() => void minimizeWindow()} aria-label="Minimize">−</button>
        <button type="button" class="dock-dot close" onclick={() => void closeWindow()} aria-label="Close">×</button>
      </div>
    </div>
  {:else if mode === 'open' && activeBook}
    <!-- OPEN 3D ARCHED BOOK WRITING OVERLAY + FLOATING WORKSHOP POPUP -->
    <OpenSpreadOverlay
      book={activeBook}
      {spreads}
      currentIndex={currentSpreadIndex}
      {asciiMode}
      {saveStatus}
      projectedRect={projectedSpreadRect}
      isTurning={isTurningPage}
      onChangeAsciiMode={(m) => (asciiMode = m)}
      onSelectIndex={(idx) => (currentSpreadIndex = idx)}
      onTriggerFlip={handleTriggerFlip}
      onDragFlip={handleDragFlip}
      onEndDragFlip={handleEndDragFlip}
      onUpdateEntry={handleUpdateEntry}
      onNewSpread={() => void handleNewSpread()}
      onToggleBookmark={(id, mark) => void handleToggleBookmark(id, mark)}
      onAddAttachment={handleAddAttachment}
      onDeleteAttachment={handleDeleteAttachment}
      onBurnEntry={handleBurnEntry}
      onSearch={handleSearch}
      onChangeTheme={(theme) => void handleChangeTheme(theme)}
      onCloseCover={handleCloseCover}
      onOpenShelf={handleOpenShelf}
    />
  {/if}
</main>

<style>
  .sutra-3d-root {
    position: relative;
    width: 100%;
    height: 100%;
    background: transparent;
    overflow: hidden;
  }

  /* Soft, subtle warm paper-stone atmosphere in browser preview only (never overwhelming!) */
  .sutra-3d-root.preview-atmosphere {
    background: radial-gradient(ellipse at 50% 48%, #ede7dc 0%, #dcd3c2 62%, #c9beaa 100%);
  }

  .stage-3d-canvas {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    display: block;
    z-index: 1;
  }

  .boot-card {
    position: relative;
    z-index: 10;
    width: 100%;
    height: 100%;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 10px;
    font-family: var(--font-brush);
    color: #2b1f16;
  }

  /* Floating Minimal HUDs over the 3D Stage */
  .shelf-hud,
  .cover-hud {
    position: absolute;
    inset: 0;
    z-index: 10;
    pointer-events: none;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    padding: 20px 28px 22px;
  }

  .hud-top {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 12px;
  }

  .hud-brand,
  .hud-actions,
  .shelf-quick-strip,
  .binder-scrim {
    pointer-events: auto;
  }

  .hud-brand {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 7px 14px;
    background: rgba(246, 239, 226, 0.88);
    border: 1px solid rgba(58, 42, 26, 0.28);
    border-radius: 5px;
    box-shadow: 0 8px 22px rgba(20, 14, 9, 0.14);
    cursor: grab;
  }

  .brand-chop {
    width: 30px;
    height: 30px;
    background: #a63326;
    color: #f8eedb;
    font-family: var(--font-brush);
    font-size: 0.94rem;
    display: grid;
    place-items: center;
    border-radius: 3px;
  }

  .hud-brand h1 { margin: 0; font-family: var(--font-brush); font-size: 1.08rem; font-weight: 400; color: #211913; }
  .hud-brand small { display: block; font-size: 0.68rem; color: #5f4b38; }

  .hud-actions { display: flex; align-items: center; gap: 7px; }

  .pill-btn {
    background: rgba(246, 239, 226, 0.9);
    border: 1px solid rgba(58, 42, 26, 0.3);
    border-radius: 5px;
    color: #211913;
    padding: 7px 14px;
    font-family: var(--font-brush);
    font-size: 0.82rem;
    cursor: pointer;
    box-shadow: 0 6px 18px rgba(20, 14, 9, 0.14);
    transition: transform 0.14s ease, background 0.14s ease;
  }

  .pill-btn:hover { transform: translateY(-1px); }
  .pill-btn.primary { background: #2b1f16; color: #f6ebd6; border-color: #2b1f16; }
  .pill-btn.primary:hover { background: #a63326; border-color: #a63326; }

  .win-dot {
    width: 28px;
    height: 28px;
    background: rgba(246, 239, 226, 0.88);
    border: 1px solid rgba(58, 42, 26, 0.28);
    border-radius: 5px;
    color: #211913;
    font-size: 0.84rem;
    display: grid;
    place-items: center;
    cursor: pointer;
    box-shadow: 0 4px 12px rgba(20, 14, 9, 0.12);
  }

  .win-dot.close:hover { background: #a63326; color: #fff; border-color: #a63326; }

  .spine-hover-tag {
    position: absolute;
    top: 76px;
    left: 50%;
    transform: translateX(-50%);
    padding: 7px 16px;
    background: rgba(246, 239, 226, 0.94);
    border: 1px solid rgba(166, 51, 38, 0.4);
    border-radius: 5px;
    text-align: center;
    box-shadow: 0 10px 26px rgba(20, 14, 9, 0.18);
  }

  .spine-hover-tag strong { display: block; font-family: var(--font-brush); font-size: 0.96rem; font-weight: 400; color: #211913; }
  .spine-hover-tag span { font-size: 0.7rem; color: #5e4b38; }

  .shelf-quick-strip {
    align-self: center;
    display: flex;
    gap: 10px;
    flex-wrap: wrap;
    justify-content: center;
  }

  .quick-vol {
    display: flex;
    align-items: center;
    background: rgba(246, 239, 226, 0.9);
    border: 1px solid rgba(58, 42, 26, 0.28);
    border-radius: 5px;
    overflow: hidden;
    box-shadow: 0 8px 20px rgba(20, 14, 9, 0.16);
  }

  .quick-vol.active { border-color: #a63326; }

  .qv-title {
    display: flex;
    align-items: center;
    gap: 7px;
    background: none;
    border: none;
    padding: 6px 11px;
    font-family: var(--font-brush);
    font-size: 0.8rem;
    color: #211913;
    cursor: pointer;
  }

  .qv-seal {
    width: 20px;
    height: 20px;
    background: #a63326;
    color: #f8eedb;
    font-size: 0.68rem;
    display: grid;
    place-items: center;
    border-radius: 2px;
  }

  .qv-open {
    background: #2b1f16;
    color: #f6ebd6;
    border: none;
    padding: 7px 11px;
    font-family: var(--font-brush);
    font-size: 0.76rem;
    cursor: pointer;
  }

  .qv-open:hover { background: #a63326; }

  .cover-hud.floating-only {
    justify-content: flex-end;
    align-items: center;
    padding: 12px 16px 14px;
  }

  .sr-only {
    position: absolute;
    width: 1px;
    height: 1px;
    padding: 0;
    margin: -1px;
    overflow: hidden;
    clip: rect(0, 0, 0, 0);
    border: 0;
  }

  .floating-book-dock {
    pointer-events: auto;
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 5px 8px;
    background: rgba(244, 236, 222, 0.88);
    border: 1px solid rgba(58, 42, 26, 0.28);
    border-radius: 5px;
    box-shadow: 0 8px 24px rgba(18, 12, 8, 0.18);
  }

  .dock-btn {
    background: transparent;
    border: 1px solid rgba(58, 42, 26, 0.24);
    border-radius: 4px;
    color: #211913;
    padding: 4px 10px;
    font-family: var(--font-brush);
    font-size: 0.76rem;
    cursor: pointer;
    white-space: nowrap;
  }

  .dock-btn:hover { border-color: #a63326; color: #a63326; }
  .dock-btn.primary { background: #2b1f16; color: #f6ebd6; border-color: #2b1f16; }
  .dock-btn.primary:hover { background: #a63326; border-color: #a63326; color: #fff; }

  .dock-dot {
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

  .dock-dot.drag { cursor: grab; }
  .dock-dot.close:hover { background: #a63326; color: #fff; border-color: #a63326; }

  /* Binder Popup Modal on Shelf */
  .binder-scrim {
    position: fixed;
    inset: 0;
    z-index: 40;
    background: rgba(20, 14, 9, 0.26);
    display: grid;
    place-items: center;
    padding: 20px;
  }

  .binder-modal {
    width: min(740px, 92vw);
    background-color: #f4ecdc;
    background-image: url('/assets/materials/soft_washi_albedo.jpg');
    background-size: cover;
    border: 1.4px solid #473322;
    border-radius: 6px;
    padding: 18px 20px;
    box-shadow: 0 24px 60px rgba(14, 9, 5, 0.42);
    display: flex;
    flex-direction: column;
    gap: 12px;
    color: #211913;
  }

  .binder-modal h2 { margin: 0; font-family: var(--font-brush); font-size: 1.18rem; font-weight: 400; }

  .binder-grid { display: flex; gap: 12px; align-items: flex-end; flex-wrap: wrap; }
  .binder-grid label { flex: 1; min-width: 160px; display: flex; flex-direction: column; gap: 4px; font-family: var(--font-brush); font-size: 0.76rem; color: #54402e; }
  .binder-grid label.narrow { flex: 0 0 68px; min-width: 68px; }
  .binder-grid input, .binder-grid select {
    background: rgba(255, 252, 244, 0.86);
    border: 1px solid rgba(56, 40, 26, 0.34);
    border-radius: 3px;
    padding: 6px 9px;
    font-family: var(--font-serif);
    font-size: 0.8rem;
    color: #211913;
    user-select: text;
  }
</style>
