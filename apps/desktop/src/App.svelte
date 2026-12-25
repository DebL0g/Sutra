<script lang="ts">
  /**
   * SUTRA HD-2D — Okami x Eastward x Octopath Semi-3D Floating Edo Journal.
   * Zero Three.js, zero ASCII, zero lag -> instant 0ms response & locked 60-144fps!
   */
  import { onDestroy, onMount } from 'svelte';
  import Semi3DCover from './components/Semi3DCover.svelte';
  import Semi3DOpenBook from './components/Semi3DOpenBook.svelte';
  import Semi3DShelf from './components/Semi3DShelf.svelte';
  import {
    addAttachment,
    burnSpreadEntry,
    createBook,
    createSpreadEntry,
    deleteAttachment,
    isTauriRuntime,
    listBooks,
    listEntriesForBook,
    saveSpreadEntry,
    searchEntries,
    setBookWindowMode,
    summarizeEmotions,
    toggleEntryBookmark,
    updateBookTheme,
    type AddAttachmentRequest,
    type Book,
    type BookTheme,
    type CreateBookRequest,
    type SearchHit,
    type SpreadBundle,
    type SpreadEntry,
    type WindowMode,
  } from './lib/bridge';
  import { getBookCoverArt, setBookCoverArt, type EdoArtId } from './lib/moods';

  let mode = $state<WindowMode>('closed');
  let openingCover = $state(false);
  let books = $state<Book[]>([]);
  let activeBookId = $state<string | null>(null);
  let spreads = $state<SpreadBundle[]>([]);
  let currentSpreadIndex = $state(0);
  let saveStatus = $state<'saved' | 'saving' | 'dirty'>('saved');
  let bootError = $state<string | null>(null);
  let booted = $state(false);
  let coverArtTick = $state(0);

  let saveTimer: ReturnType<typeof setTimeout> | null = null;
  let openTimer: ReturnType<typeof setTimeout> | null = null;

  const isDesktopFrameless = isTauriRuntime();
  const activeBookIndex = $derived(Math.max(0, books.findIndex((b) => b.id === activeBookId)));
  const activeBook = $derived(books[activeBookIndex] ?? books[0] ?? null);
  const activeCoverArtId = $derived.by(() => {
    void coverArtTick;
    if (!activeBook) return 'tiger' as EdoArtId;
    return getBookCoverArt(activeBook.id, activeBookIndex);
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
      mode = 'open';
      openingCover = false;
      openTimer = null;
      await setBookWindowMode('open');
    }, 300);
  }

  async function handleCloseCover() {
    mode = 'closed';
    await setBookWindowMode('closed');
  }

  async function handleOpenShelf() {
    mode = 'shelf';
    await setBookWindowMode('shelf');
  }

  async function handleSelectBook(book: Book, openImmediately: boolean) {
    activeBookId = book.id;
    await loadBookSpreads(book.id);
    if (openImmediately) {
      mode = 'open';
      await setBookWindowMode('open');
    } else {
      mode = 'closed';
      await setBookWindowMode('closed');
    }
  }

  async function handleCreateBook(req: CreateBookRequest, coverArtId: EdoArtId) {
    const created = await createBook(req);
    setBookCoverArt(created.id, coverArtId);
    coverArtTick += 1;
    books = [...books, created];
    activeBookId = created.id;
    await loadBookSpreads(created.id);
    mode = 'closed';
    await setBookWindowMode('closed');
  }

  function handleChangeCoverArt(artId: EdoArtId) {
    if (!activeBook) return;
    setBookCoverArt(activeBook.id, artId);
    coverArtTick += 1;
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
    }, 260);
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

<!-- Pure Option A Floating Semi-3D Stage (100% transparent in Tauri Desktop!) -->
<main class={['hd2d-root', !isDesktopFrameless && 'preview-ground']} data-mode={mode}>
  {#if bootError}
    <section class="boot-state" role="alert">
      <h2>Could not open SUTRA</h2>
      <p>{bootError}</p>
      <button type="button" onclick={() => void bootstrap()}>Retry</button>
    </section>
  {:else if !booted}
    <section class="boot-state" aria-busy="true">
      <p>Preparing paper &amp; ink…</p>
    </section>
  {:else if mode === 'shelf'}
    <Semi3DShelf
      {books}
      {activeBookId}
      onSelectBook={(b, open) => void handleSelectBook(b, open)}
      onCreateBook={handleCreateBook}
    />
  {:else if mode === 'open' && activeBook}
    <Semi3DOpenBook
      book={activeBook}
      {spreads}
      currentIndex={currentSpreadIndex}
      {saveStatus}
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
    <Semi3DCover
      book={activeBook}
      entryCount={spreads.length}
      coverArtId={activeCoverArtId}
      opening={openingCover}
      onOpen={handleOpenBook}
      onOpenShelf={() => void handleOpenShelf()}
      onChangeCoverArt={handleChangeCoverArt}
    />
  {/if}
</main>

<style>
  .hd2d-root {
    width: 100%;
    height: 100%;
    background: transparent;
    overflow: hidden;
  }

  /* Browser preview only: soft quiet warm-stone backdrop so the floating book stands alone */
  .hd2d-root.preview-ground {
    background: radial-gradient(ellipse at 50% 48%, #ede7dc 0%, #dcd3c2 64%, #cbc0ac 100%);
  }

  .boot-state {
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

  .boot-state button {
    background: #2b1f16;
    color: #f6ebd6;
    border: none;
    border-radius: 4px;
    padding: 6px 16px;
    font-family: var(--font-brush);
    cursor: pointer;
  }
</style>
