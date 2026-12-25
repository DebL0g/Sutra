<script lang="ts">
  import { onDestroy, onMount } from 'svelte';
  import BookshelfView from './components/BookshelfView.svelte';
  import ClosedBookCover from './components/ClosedBookCover.svelte';
  import OpenBookSpread from './components/OpenBookSpread.svelte';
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
    type SumiSceneKind,
    type WindowMode,
  } from './lib/bridge';
  import type { AsciiRenderMode } from './lib/gpuAsciiEngine';

  let mode = $state<WindowMode>('closed');
  let openingCover = $state(false);
  let books = $state<Book[]>([]);
  let activeBookId = $state<string | null>(null);
  let spreads = $state<SpreadBundle[]>([]);
  let currentSpreadIndex = $state(0);
  let asciiMode = $state<AsciiRenderMode>('braille');
  let saveStatus = $state<'saved' | 'saving' | 'dirty'>('saved');
  let bootError = $state<string | null>(null);
  let booted = $state(false);

  let saveTimer: ReturnType<typeof setTimeout> | null = null;
  let openTimer: ReturnType<typeof setTimeout> | null = null;

  const isDesktopFrameless = isTauriRuntime();
  const activeBook = $derived(books.find((b) => b.id === activeBookId) ?? books[0] ?? null);
  const coverScene = $derived<SumiSceneKind>(
    spreads[spreads.length - 1]?.emotion_summary.scene ?? 'mist_mountains',
  );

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
    }, 460);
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

<!-- Pure Book-Only Stage: 100% Transparent in Tauri Desktop (ZERO outside box or chrome!) -->
<main class={['book-only-root', !isDesktopFrameless && 'preview-table']} data-mode={mode}>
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
      {asciiMode}
      {saveStatus}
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
    <section class="boot-scrap" role="alert">
      <h2>Could not unbind SUTRA</h2>
      <p>{bootError}</p>
      <button type="button" onclick={() => void bootstrap()}>Retry</button>
    </section>
  {:else}
    <section class="boot-scrap" aria-busy={!booted}>
      <p>Grinding pine-soot ink…</p>
    </section>
  {/if}
</main>

<style>
  .book-only-root {
    width: 100%;
    height: 100%;
    background: transparent;
    overflow: hidden;
  }

  /* Browser preview / Playwright E2E only: raw neutral ash-stone ground so the floating book stands alone */
  .book-only-root.preview-table {
    background: radial-gradient(ellipse at 50% 48%, #e4dfd4 0%, #cdc5b5 100%);
  }

  .boot-scrap {
    width: 100%;
    height: 100%;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 10px;
    font-family: var(--font-brush);
    color: #261b12;
  }

  .boot-scrap button {
    background: #8f261b;
    color: #efe2c6;
    border: 1px solid #3c2214;
    padding: 6px 16px;
    font-family: var(--font-brush);
    cursor: pointer;
  }
</style>
