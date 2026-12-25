<script lang="ts">
  import { onDestroy, onMount } from 'svelte';
  import BookshelfView from './components/BookshelfView.svelte';
  import ClosedBookCover from './components/ClosedBookCover.svelte';
  import OpenBookSpread from './components/OpenBookSpread.svelte';
  import PixelWrapCanvas, { type AmbientWrapMode } from './components/PixelWrapCanvas.svelte';
  import {
    addAttachment,
    burnSpreadEntry,
    closeWindow,
    createBook,
    createSpreadEntry,
    deleteAttachment,
    listBooks,
    listEntriesForBook,
    minimizeWindow,
    saveSpreadEntry,
    searchEntries,
    setBookWindowMode,
    startDragWindow,
    summarizeEmotions,
    toggleEntryBookmark,
    toggleMaximizeWindow,
    updateBookTheme,
    type AddAttachmentRequest,
    type Book,
    type BookTheme,
    type CreateBookRequest,
    type SearchHit,
    type SpreadBundle,
    type SpreadEntry,
    type SumiSceneKind,
    type WindowMode,
  } from './lib/bridge';
  import { isSoundEnabled, playPaperTurnSound, setSoundEnabled } from './lib/edoAudio';
  import type { AsciiRenderMode } from './lib/gpuAsciiEngine';
  import { BOOK_THEMES, SCENE_CATALOG, themeCssVars } from './lib/themes';

  type OpenSection = 'spread' | 'index' | 'search' | 'theme';

  let mode = $state<WindowMode>('closed');
  let openSection = $state<OpenSection>('spread');
  let openingCover = $state(false);
  let books = $state<Book[]>([]);
  let activeBookId = $state<string | null>(null);
  let spreads = $state<SpreadBundle[]>([]);
  let currentSpreadIndex = $state(0);
  let asciiMode = $state<AsciiRenderMode>('braille');
  let wrapMode = $state<AmbientWrapMode>('pixel');
  let soundOn = $state(isSoundEnabled());
  let saveStatus = $state<'saved' | 'saving' | 'dirty'>('saved');
  let bootError = $state<string | null>(null);
  let booted = $state(false);

  let saveTimer: ReturnType<typeof setTimeout> | null = null;
  let openTimer: ReturnType<typeof setTimeout> | null = null;

  const activeBook = $derived(books.find((b) => b.id === activeBookId) ?? books[0] ?? null);
  const activePalette = $derived(BOOK_THEMES[activeBook?.theme ?? 'washi_ink']);
  const coverScene = $derived<SumiSceneKind>(
    spreads[spreads.length - 1]?.emotion_summary.scene ?? 'mist_mountains',
  );
  const activeSceneMeta = $derived(SCENE_CATALOG[coverScene]);

  const navIndex = $derived.by(() => {
    if (mode === 'shelf') return 1;
    if (mode === 'open' && openSection === 'theme') return 2;
    if (mode === 'open' && openSection === 'search') return 3;
    return 0;
  });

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

  onMount(() => {
    void bootstrap();
  });

  onDestroy(() => {
    if (saveTimer !== null) clearTimeout(saveTimer);
    if (openTimer !== null) clearTimeout(openTimer);
  });

  function handleOpenBook() {
    if (openingCover) return;
    openingCover = true;
    openTimer = setTimeout(async () => {
      openSection = 'spread';
      mode = 'open';
      openingCover = false;
      openTimer = null;
      await setBookWindowMode('open');
    }, 480);
  }

  async function handleCloseCover() {
    mode = 'closed';
    await setBookWindowMode('closed');
  }

  async function handleOpenShelf() {
    mode = 'shelf';
    await setBookWindowMode('shelf');
  }

  function jumpToTopNav(tab: 'journal' | 'shelf' | 'gallery' | 'search') {
    if (tab === 'shelf') {
      void handleOpenShelf();
      return;
    }
    if (tab === 'journal') {
      if (mode === 'open') {
        openSection = 'spread';
      } else {
        mode = 'open';
        openSection = 'spread';
      }
      return;
    }
    mode = 'open';
    openSection = tab === 'gallery' ? 'theme' : 'search';
  }

  function cycleWrapMode() {
    wrapMode = wrapMode === 'pixel' ? 'drift' : wrapMode === 'drift' ? 'off' : 'pixel';
  }

  function toggleSound() {
    soundOn = !soundOn;
    setSoundEnabled(soundOn);
    if (soundOn) playPaperTurnSound();
  }

  function handleHeaderDrag(e: PointerEvent) {
    if (e.button !== 0) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest('button, input, select')) return;
    void startDragWindow();
  }

  async function handleSelectBook(book: Book, openImmediately: boolean) {
    activeBookId = book.id;
    await loadBookSpreads(book.id);
    if (openImmediately) {
      openSection = 'spread';
      mode = 'open';
      await setBookWindowMode('open');
    } else {
      mode = 'closed';
      await setBookWindowMode('closed');
    }
  }

  async function handleCreateBook(req: CreateBookRequest) {
    const created = await createBook(req);
    books = [...books, created];
    activeBookId = created.id;
    await loadBookSpreads(created.id);
    mode = 'closed';
    await setBookWindowMode('closed');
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

    if (saveTimer !== null) {
      clearTimeout(saveTimer);
    }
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

<main
  class="sanctuary-shell"
  style={themeCssVars(activePalette)}
  data-mode={mode}
>
  <!-- Lantern-Lit Atmospheric Veil + 60fps Shiori Pixel Botanical Wraps -->
  <div class="sanctuary-veil" aria-hidden="true"></div>
  <PixelWrapCanvas theme={activePalette.id} mode={wrapMode} />

  <div class="shell-layer">
    <!-- Floating Shoji Top Bar (Shiori Sanctuary Signature Craft!) -->
    <header class="shoji-bar" role="presentation" onpointerdown={handleHeaderDrag}>
      <div class="bar-pill">
        <button
          type="button"
          class="brand"
          onclick={() => void handleCloseCover()}
          title="Return to closed book cover"
        >
          <span class="brand-kanji">経</span>
          <span class="brand-stack">
            <span class="brand-name">Sutra</span>
            <span class="brand-sub">SANCTUARY</span>
          </span>
        </button>

        <span class="bar-sep" aria-hidden="true">·</span>

        <nav class="nav-tabs" aria-label="Sanctuary Rooms">
          <span
            class="glide-pill"
            style="transform: translate3d({navIndex * 100}%, 0, 0);"
            aria-hidden="true"
          ></span>
          <button
            type="button"
            class={['nav-tab', navIndex === 0 && 'active']}
            onclick={() => jumpToTopNav('journal')}
          >
            <span class="ws-kanji">一</span> Journal
          </button>
          <button
            type="button"
            class={['nav-tab', navIndex === 1 && 'active']}
            onclick={() => jumpToTopNav('shelf')}
          >
            <span class="ws-kanji">二</span> Library
          </button>
          <button
            type="button"
            class={['nav-tab', navIndex === 2 && 'active']}
            onclick={() => jumpToTopNav('gallery')}
          >
            <span class="ws-kanji">三</span> Worlds
          </button>
          <button
            type="button"
            class={['nav-tab', navIndex === 3 && 'active']}
            onclick={() => jumpToTopNav('search')}
          >
            <span class="ws-kanji">四</span> Search
          </button>
        </nav>
      </div>

      <div class="bar-pill bar-center">
        <span class="world-badge">
          <span class="world-dot" aria-hidden="true"></span>
          {activePalette.worldName}
        </span>
        <button
          type="button"
          class="pixel-mode-btn"
          onclick={cycleWrapMode}
          title="Cycle ambient pixel botanical wraps"
        >
          {wrapMode.toUpperCase()}
        </button>
      </div>

      <div class="bar-pill win-controls">
        <button
          type="button"
          class={['win-btn', soundOn && 'active']}
          onclick={toggleSound}
          title={soundOn ? 'Mute tactile Edo sounds' : 'Unmute sounds'}
          aria-label="Toggle sound"
        >
          {soundOn ? '♪' : '✕'}
        </button>
        {#if mode === 'open'}
          <button
            type="button"
            class="win-btn"
            onclick={() => void handleCloseCover()}
            title="Fold book closed"
            aria-label="Fold book cover"
          >
            冊
          </button>
        {/if}
        <button
          type="button"
          class="win-btn"
          onclick={() => void minimizeWindow()}
          aria-label="Minimize"
        >
          −
        </button>
        <button
          type="button"
          class="win-btn"
          onclick={() => void toggleMaximizeWindow()}
          aria-label="Maximize"
        >
          □
        </button>
        <button
          type="button"
          class="win-btn close"
          onclick={() => void closeWindow()}
          aria-label="Close"
        >
          ×
        </button>
      </div>
    </header>

    <!-- Main Sanctuary Workspace -->
    <div class="sanctuary-stage">
      {#if mode === 'shelf'}
        <BookshelfView
          {books}
          {activeBookId}
          onSelectBook={handleSelectBook}
          onCreateBook={handleCreateBook}
        />
      {:else if mode === 'open' && activeBook}
        <OpenBookSpread
          book={activeBook}
          {spreads}
          currentIndex={currentSpreadIndex}
          activeTab={openSection}
          {asciiMode}
          {saveStatus}
          onChangeTab={(t) => (openSection = t)}
          onChangeAsciiMode={(m) => (asciiMode = m)}
          onSelectIndex={(idx) => (currentSpreadIndex = idx)}
          onUpdateEntry={handleUpdateEntry}
          onNewSpread={() => void handleNewSpread()}
          onToggleBookmark={(id, mark) => void handleToggleBookmark(id, mark)}
          onAddAttachment={handleAddAttachment}
          onDeleteAttachment={handleDeleteAttachment}
          onBurnEntry={handleBurnEntry}
          onSearch={handleSearch}
          onChangeTheme={(theme) => void handleChangeTheme(theme)}
          onCloseCover={() => void handleCloseCover()}
          onOpenShelf={() => void handleOpenShelf()}
        />
      {:else if activeBook}
        <ClosedBookCover
          book={activeBook}
          entryCount={spreads.length}
          {coverScene}
          {asciiMode}
          opening={openingCover}
          onOpen={handleOpenBook}
          onOpenShelf={() => void handleOpenShelf()}
        />
      {:else if bootError}
        <section class="boot-fallback" role="alert">
          <h2>Could not open your SUTRA sanctuary</h2>
          <p>{bootError}</p>
          <button type="button" onclick={() => void bootstrap()}>Retry</button>
        </section>
      {:else}
        <section class="boot-fallback" aria-busy={!booted}>
          <p>Preparing sumi ink &amp; Kozo washi…</p>
        </section>
      {/if}
    </div>

    <!-- Subtle Shiori-Style Bottom Whisper Footer -->
    <footer class="sanctuary-foot">
      <span class="foot-left">
        {activeBook?.title ?? 'SUTRA'} · {activePalette.kanji} {activePalette.name}
      </span>
      <span class="foot-mid">
        {activeSceneMeta.kanji} {activeSceneMeta.name} · {saveStatus === 'saving' ? 'Inking…' : saveStatus === 'dirty' ? 'Wet ink' : 'Saved locally'}
      </span>
      <span class="foot-right">
        ← → turn folio · drag edge to curl · local encrypted SQLite
      </span>
    </footer>
  </div>
</main>

<style>
  .sanctuary-shell {
    position: relative;
    width: 100%;
    height: 100%;
    background: var(--sanctuary-bg);
    color: var(--text-light);
    overflow: hidden;
    transition: background-color 0.55s var(--ease);
  }

  /* Warm lantern-lit ambient Shoji glow (identical atmosphere to Shiori!) */
  .sanctuary-veil {
    position: fixed;
    inset: 0;
    z-index: 1;
    pointer-events: none;
    background:
      radial-gradient(circle at 18% 18%, var(--accent-soft), transparent 48%),
      radial-gradient(circle at 82% 82%, color-mix(in srgb, var(--accent-2) 14%, transparent), transparent 46%),
      linear-gradient(180deg, rgba(10, 12, 14, 0.22) 0%, rgba(8, 10, 12, 0.48) 100%);
  }

  .shell-layer {
    position: relative;
    z-index: 3;
    width: 100%;
    height: 100%;
    padding: 10px 16px 7px;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  /* Floating Shoji Header Bar (Shiori Signature Craft) */
  .shoji-bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    flex-shrink: 0;
  }

  .bar-pill {
    height: 40px;
    padding: 0 11px;
    display: flex;
    align-items: center;
    gap: 8px;
    border-radius: 13px;
    background: var(--shoji-bg);
    border: 1px solid var(--shoji-border);
    box-shadow:
      0 8px 22px rgba(0, 0, 0, 0.28),
      inset 0 1px 0 rgba(255, 248, 232, 0.08);
  }

  .brand {
    appearance: none;
    background: none;
    border: none;
    padding: 0;
    display: flex;
    align-items: center;
    gap: 8px;
    cursor: pointer;
    text-align: left;
  }

  .brand-kanji {
    width: 26px;
    height: 26px;
    border-radius: 8px;
    display: grid;
    place-items: center;
    background: linear-gradient(
      135deg,
      var(--accent-soft),
      color-mix(in srgb, var(--accent-2) 22%, transparent)
    );
    border: 1px solid var(--accent-glow);
    color: var(--accent-2);
    font-family: var(--font-display);
    font-size: 13.5px;
    font-weight: 600;
  }

  .brand-stack {
    display: flex;
    flex-direction: column;
    line-height: 1;
    gap: 1px;
  }

  .brand-name {
    font-family: var(--font-brand);
    font-style: italic;
    font-weight: 500;
    font-size: 20px;
    letter-spacing: 0.03em;
    color: var(--text-light);
  }

  .brand-sub {
    font-family: var(--font-mono);
    font-size: 7.5px;
    letter-spacing: 0.24em;
    color: var(--text-light-muted);
  }

  .bar-sep {
    color: var(--accent-2);
    opacity: 0.55;
    font-size: 12px;
  }

  .nav-tabs {
    position: relative;
    display: grid;
    grid-template-columns: repeat(4, 86px);
    align-items: center;
  }

  .glide-pill {
    position: absolute;
    left: 0;
    top: 0;
    width: 86px;
    height: 28px;
    border-radius: 8px;
    background: var(--accent-soft);
    border: 1px solid var(--accent-glow);
    transition: transform 0.28s var(--ease);
    will-change: transform;
    pointer-events: none;
  }

  .nav-tab {
    position: relative;
    z-index: 1;
    height: 28px;
    border: none;
    background: transparent;
    color: var(--text-light-muted);
    font-family: var(--font-sans);
    font-size: 12px;
    font-weight: 500;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 4px;
    cursor: pointer;
    transition: color 0.18s ease;
  }

  .nav-tab:hover,
  .nav-tab.active {
    color: var(--text-light);
  }

  .ws-kanji {
    color: var(--accent-2);
    font-family: var(--font-display);
    font-size: 11px;
  }

  .bar-center {
    font-size: 12px;
    color: var(--text-light-muted);
  }

  .world-badge {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    font-family: var(--font-serif);
    font-size: 12.5px;
    color: var(--text-light);
  }

  .world-dot {
    width: 7px;
    height: 7px;
    border-radius: 50%;
    background: var(--accent);
    box-shadow: 0 0 8px var(--accent-glow);
  }

  .pixel-mode-btn {
    padding: 3px 9px;
    border-radius: 99px;
    border: 1px solid var(--accent-glow);
    background: var(--accent-soft);
    color: var(--accent-2);
    font-family: var(--font-pixel);
    font-size: 9px;
    letter-spacing: 0.06em;
    cursor: pointer;
    transition: border-color 0.16s ease, color 0.16s ease;
  }

  .pixel-mode-btn:hover {
    border-color: var(--accent);
    color: var(--text-light);
  }

  .win-controls {
    gap: 3px;
  }

  .win-btn {
    width: 28px;
    height: 28px;
    border: none;
    border-radius: 8px;
    background: transparent;
    color: var(--text-light-muted);
    font-size: 13px;
    display: grid;
    place-items: center;
    cursor: pointer;
    transition: background 0.15s ease, color 0.15s ease;
  }

  .win-btn:hover {
    background: rgba(246, 232, 206, 0.1);
    color: var(--text-light);
  }

  .win-btn.active {
    color: var(--accent-2);
    background: var(--accent-soft);
  }

  .win-btn.close:hover {
    background: rgba(212, 74, 68, 0.85);
    color: #fff;
  }

  /* Main Sanctuary Workspace */
  .sanctuary-stage {
    position: relative;
    flex: 1;
    min-height: 0;
    display: flex;
    align-items: center;
    justify-content: center;
  }

  /* Subtle Shiori Bottom Whisper Footer */
  .sanctuary-foot {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 4px 12px;
    border-radius: 10px;
    background: rgba(12, 14, 15, 0.42);
    border: 1px solid rgba(246, 232, 206, 0.08);
    font-size: 11px;
    color: var(--text-light-muted);
    flex-shrink: 0;
  }

  .foot-left {
    font-family: var(--font-serif);
    color: var(--accent-2);
  }

  .foot-mid {
    font-family: var(--font-serif);
  }

  .foot-right {
    font-family: var(--font-mono);
    font-size: 10px;
    opacity: 0.72;
  }

  .boot-fallback {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 12px;
    color: var(--text-light);
    font-family: var(--font-serif);
  }

  .boot-fallback button {
    background: var(--accent-soft);
    border: 1px solid var(--accent-glow);
    color: var(--text-light);
    padding: 7px 16px;
    border-radius: 8px;
    cursor: pointer;
  }
</style>
