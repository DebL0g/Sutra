<script lang="ts">
  import { onDestroy, onMount } from 'svelte';
  import type {
    Attachment,
    Book,
    BookTheme,
    CoverFabric,
    SearchHit,
    SpreadBundle,
    SpreadEntry,
    SpreadSide,
    SyncConnectRequest,
    VaultSyncStatus,
  } from './lib/bridge';
  import * as bridge from './lib/bridge';
  import {
    EDO_ASCII_ARTWORKS,
    getBookCoverArt,
    setBookCoverArt,
    type EdoArtId,
  } from './lib/edoArtCatalog';
  import { applyInkFont, getSavedInkFont } from './lib/inkFonts';
  import { LiveSyncWatcher } from './lib/liveSync';
  import Hd2dAtmosphere from './components/Hd2dAtmosphere.svelte';
  import Semi3DCover from './components/Semi3DCover.svelte';
  import Semi3DOpenBook from './components/Semi3DOpenBook.svelte';
  import Semi3DShelf from './components/Semi3DShelf.svelte';
  import VaultSyncModal from './components/VaultSyncModal.svelte';
  import KoyomiAlmanacModal, { type AlmanacItem } from './components/KoyomiAlmanacModal.svelte';

  type StageMode = 'closed' | 'open' | 'shelf';

  let stageMode = $state<StageMode>('closed');
  let loading = $state(true);
  let errorBanner = $state<string | null>(null);
  let books = $state<Book[]>([]);
  let activeBookId = $state<string | null>(null);
  let bundles = $state<SpreadBundle[]>([]);
  let currentIndex = $state(0);
  let coverArtOverrides = $state<Record<string, EdoArtId>>({});
  let saving = $state(false);
  let saveTimer: ReturnType<typeof setTimeout> | null = null;

  let syncModalOpen = $state(false);
  let almanacOpen = $state(false);
  let almanacItems = $state<AlmanacItem[]>([]);
  let syncBusy = $state(false);
  let liveWsOnline = $state(false);
  let autoPushTimer: ReturnType<typeof setTimeout> | null = null;
  let liveSyncWatcher: LiveSyncWatcher | null = null;
  let vaultSyncStatus = $state<VaultSyncStatus>({
    vault_initialized: false,
    vault_unlocked: false,
    sync_connected: false,
    server_url: null,
    account_handle: null,
    device_id: null,
    pending_ops: 0,
    cursor_seq: 0,
    last_sync_at: null,
  });

  // Normalized pointer coordinates (-1..1) for Octopath 2.5D parallax across all modes
  let mouseX = $state(0);
  let mouseY = $state(0);

  const isVaultLocked = $derived(
    vaultSyncStatus.vault_initialized && !vaultSyncStatus.vault_unlocked,
  );
  const activeBook = $derived(books.find((b) => b.id === activeBookId) ?? books[0] ?? null);
  const currentBundle = $derived(bundles[currentIndex] ?? null);
  const currentEntry = $derived(currentBundle?.entry ?? null);
  const activeCoverArtId = $derived.by<EdoArtId>(() => {
    if (!activeBook) return 'great_wave';
    return coverArtOverrides[activeBook.id] ?? getBookCoverArt(activeBook.id, activeBook.sort_order);
  });
  const activeAccent = $derived(
    EDO_ASCII_ARTWORKS[activeCoverArtId]?.accent ?? '#d9a46c',
  );

  function handlePointerMove(e: PointerEvent): void {
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    mouseX = Math.max(-1, Math.min(1, (e.clientX / w) * 2 - 1));
    mouseY = Math.max(-1, Math.min(1, (e.clientY / h) * 2 - 1));
  }

  function handlePointerLeave(): void {
    mouseX = 0;
    mouseY = 0;
  }

  async function refreshAllBooksAndSpreads(): Promise<void> {
    const loadedBooks = await bridge.listBooks();
    books = loadedBooks;
    if (loadedBooks.length > 0) {
      const targetId =
        activeBookId && loadedBooks.some((b) => b.id === activeBookId)
          ? activeBookId
          : loadedBooks[0].id;
      activeBookId = targetId;
      await loadBookSpreads(targetId);
    }
  }

  async function loadBookSpreads(bookId: string): Promise<void> {
    let loaded = await bridge.listEntriesForBook(bookId);
    if (loaded.length === 0) {
      const today = new Date().toISOString().slice(0, 10);
      const created = await bridge.createSpreadEntry(bookId, today);
      loaded = [created];
    }
    bundles = loaded;
    let bestIdx = Math.max(0, loaded.length - 1);
    for (let i = loaded.length - 1; i >= 0; i--) {
      const e = loaded[i].entry;
      const sealed =
        Boolean(e.time_capsule_unlock_at && new Date(e.time_capsule_unlock_at).getTime() > Date.now());
      if (!sealed && !e.burned_at) {
        bestIdx = i;
        break;
      }
    }
    currentIndex = bestIdx;
  }

  async function refreshLiveSyncChannel(): Promise<void> {
    if (!liveSyncWatcher) return;
    if (vaultSyncStatus.sync_connected && vaultSyncStatus.vault_unlocked) {
      const wsUrl = await bridge.getSyncWsUrl();
      liveSyncWatcher.connect(wsUrl);
    } else {
      liveSyncWatcher.disconnect();
    }
  }

  function scheduleAutoPush(): void {
    if (!vaultSyncStatus.sync_connected || !vaultSyncStatus.vault_unlocked) return;
    if (autoPushTimer) clearTimeout(autoPushTimer);
    autoPushTimer = setTimeout(() => {
      if (syncBusy || !vaultSyncStatus.sync_connected || !vaultSyncStatus.vault_unlocked) return;
      void handleSyncNow().catch(() => {});
    }, 1800);
  }

  onMount(async () => {
    applyInkFont(getSavedInkFont());
    liveSyncWatcher = new LiveSyncWatcher(
      () => {
        if (!syncBusy && vaultSyncStatus.sync_connected && vaultSyncStatus.vault_unlocked) {
          void handleSyncNow().catch(() => {});
        }
      },
      (connected) => {
        liveWsOnline = connected;
      },
    );
    try {
      vaultSyncStatus = await bridge.getVaultAndSyncStatus();
      await refreshAllBooksAndSpreads();
      await bridge.setBookWindowMode('closed');
      await refreshLiveSyncChannel();
    } catch (err) {
      errorBanner = err instanceof Error ? err.message : String(err);
    } finally {
      loading = false;
    }
  });

  onDestroy(() => {
    if (autoPushTimer) clearTimeout(autoPushTimer);
    liveSyncWatcher?.dispose();
  });

  async function switchStageMode(next: StageMode): Promise<void> {
    if (isVaultLocked && next === 'open') {
      syncModalOpen = true;
      return;
    }
    stageMode = next;
    await bridge.setBookWindowMode(next);
  }

  async function handleSelectBook(book: Book, openImmediately = false): Promise<void> {
    activeBookId = book.id;
    await loadBookSpreads(book.id);
    await switchStageMode(openImmediately ? 'open' : 'closed');
  }

  async function handleCreateBook(req: {
    title: string;
    subtitle: string;
    theme: BookTheme;
    cover_fabric: CoverFabric;
    seal_inscription: string;
    coverArtId: EdoArtId;
  }): Promise<void> {
    const created = await bridge.createBook({
      title: req.title,
      subtitle: req.subtitle,
      theme: req.theme,
      cover_fabric: req.cover_fabric,
      seal_inscription: req.seal_inscription,
    });
    setBookCoverArt(created.id, req.coverArtId);
    coverArtOverrides = { ...coverArtOverrides, [created.id]: req.coverArtId };
    books = [...books, created];
    activeBookId = created.id;
    await loadBookSpreads(created.id);
    await switchStageMode('closed');
  }

  function handleChangeCoverArt(artId: EdoArtId): void {
    if (!activeBook) return;
    setBookCoverArt(activeBook.id, artId);
    coverArtOverrides = { ...coverArtOverrides, [activeBook.id]: artId };
  }

  function handleUpdateEntry(updated: SpreadEntry): void {
    const plain = $state.snapshot(updated);
    bundles = bundles.map((item) =>
      item.entry.id === plain.id ? { ...item, entry: plain } : item,
    );
    saving = true;
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(async () => {
      try {
        const saved = await bridge.saveSpreadEntry(plain);
        bundles = bundles.map((item) => (item.entry.id === saved.entry.id ? saved : item));
        vaultSyncStatus = await bridge.getVaultAndSyncStatus();
        scheduleAutoPush();
      } catch (err) {
        errorBanner = err instanceof Error ? err.message : String(err);
      } finally {
        saving = false;
      }
    }, 320);
  }

  async function handleNewSpread(): Promise<void> {
    if (!activeBook) return;
    const today = new Date().toISOString().slice(0, 10);
    const created = await bridge.createSpreadEntry(activeBook.id, today);
    bundles = [...bundles, created];
    currentIndex = bundles.length - 1;
  }

  async function handleChangeTheme(nextTheme: BookTheme): Promise<void> {
    if (!activeBook) return;
    const updated = await bridge.updateBookTheme(activeBook.id, nextTheme);
    books = books.map((b) => (b.id === updated.id ? updated : b));
  }

  async function handleAddAttachment(req: {
    kind: Attachment['kind'];
    side: SpreadSide;
    title: string;
    ascii_payload: string | null;
    blob_ref: string | null;
    duration_ms: number | null;
  }): Promise<void> {
    if (!currentEntry) return;
    const created = await bridge.addAttachment({
      entry_id: currentEntry.id,
      ...req,
    });
    bundles = bundles.map((b) =>
      b.entry.id === currentEntry.id
        ? { ...b, attachments: [...b.attachments, created] }
        : b,
    );
  }

  async function handleDeleteAttachment(attachmentId: string): Promise<void> {
    if (!currentEntry) return;
    await bridge.deleteAttachment(attachmentId);
    bundles = bundles.map((b) =>
      b.entry.id === currentEntry.id
        ? { ...b, attachments: b.attachments.filter((a) => a.id !== attachmentId) }
        : b,
    );
  }

  async function handleToggleBookmark(entryId: string, bookmarked: boolean): Promise<void> {
    await bridge.toggleEntryBookmark(entryId, bookmarked);
    bundles = bundles.map((b) =>
      b.entry.id === entryId ? { ...b, entry: { ...b.entry, is_bookmarked: bookmarked } } : b,
    );
  }

  async function handleBurnEntry(entryId: string, hardWipe: boolean): Promise<void> {
    await bridge.burnSpreadEntry(entryId, hardWipe);
    if (activeBook) {
      await loadBookSpreads(activeBook.id);
    }
  }

  async function handleSearch(query: string): Promise<SearchHit[]> {
    return bridge.searchEntries(query, activeBook?.id);
  }

  async function handleSetupVault(passphrase: string): Promise<string> {
    syncBusy = true;
    try {
      const res = await bridge.setupVaultPassphrase(passphrase);
      vaultSyncStatus = res.status;
      return res.recovery_key;
    } finally {
      syncBusy = false;
    }
  }

  async function handleUnlockVault(secret: string, useRecovery: boolean): Promise<void> {
    syncBusy = true;
    try {
      vaultSyncStatus = await bridge.unlockVault(secret, useRecovery);
      syncModalOpen = false;
      await refreshLiveSyncChannel();
      if (vaultSyncStatus.sync_connected) {
        void handleSyncNow().catch(() => {});
      }
    } finally {
      syncBusy = false;
    }
  }

  async function handleLockVault(): Promise<void> {
    syncBusy = true;
    try {
      vaultSyncStatus = await bridge.lockVault();
      liveSyncWatcher?.disconnect();
      syncModalOpen = false;
      await switchStageMode('closed');
    } finally {
      syncBusy = false;
    }
  }

  async function handleConnectSync(req: SyncConnectRequest): Promise<string | null> {
    syncBusy = true;
    try {
      const res = await bridge.connectSyncAccount(req);
      vaultSyncStatus = res.status;
      if (res.applied > 0) {
        await refreshAllBooksAndSpreads();
      }
      await refreshLiveSyncChannel();
      return res.recovery_key;
    } finally {
      syncBusy = false;
    }
  }

  async function handleSyncNow(): Promise<{ pushed: number; applied: number }> {
    syncBusy = true;
    try {
      const res = await bridge.syncNow();
      vaultSyncStatus = res.status;
      if (res.applied > 0) {
        await refreshAllBooksAndSpreads();
      }
      return { pushed: res.pushed, applied: res.applied };
    } finally {
      syncBusy = false;
    }
  }

  async function refreshAlmanac(): Promise<void> {
    const items: AlmanacItem[] = [];
    for (const b of books) {
      const list = await bridge.listEntriesForBook(b.id);
      for (const bundle of list) {
        items.push({ book: b, bundle });
      }
    }
    almanacItems = items;
  }

  async function openAlmanac(): Promise<void> {
    await refreshAlmanac();
    almanacOpen = true;
  }

  async function handleJumpFromAlmanac(bookId: string, entryId: string): Promise<void> {
    const target = books.find((b) => b.id === bookId);
    if (!target) return;
    activeBookId = target.id;
    await loadBookSpreads(target.id);
    const idx = bundles.findIndex((b) => b.entry.id === entryId);
    if (idx >= 0) currentIndex = idx;
    await switchStageMode('open');
  }

  async function handleSealCapsuleFromAlmanac(req: {
    bookId: string;
    title: string;
    body: string;
    daysAhead: number;
  }): Promise<void> {
    const today = new Date().toISOString().slice(0, 10);
    const created = await bridge.createSpreadEntry(req.bookId, today);
    const unlockAt = new Date(Date.now() + req.daysAhead * 86_400_000).toISOString();
    await bridge.saveSpreadEntry({
      ...created.entry,
      title: req.title,
      day_narrative: req.body,
      time_capsule_unlock_at: unlockAt,
      is_bookmarked: true,
    });
    await refreshAlmanac();
    if (activeBookId === req.bookId) {
      await loadBookSpreads(req.bookId);
    }
  }

  async function handleDisconnectSync(): Promise<void> {
    syncBusy = true;
    try {
      vaultSyncStatus = await bridge.disconnectSync();
      liveSyncWatcher?.disconnect();
    } finally {
      syncBusy = false;
    }
  }
</script>

<main
  class="sutra-hd2d-shell"
  onpointermove={handlePointerMove}
  onpointerleave={handlePointerLeave}
>
  <!-- Living Octopath x Eastward x Okami Sunbeam, Dust Mote & Petal Atmospheric Layer -->
  <Hd2dAtmosphere mode={stageMode} accent={activeAccent} {mouseX} {mouseY} />

  {#if loading}
    <div class="boot-card">Opening SUTRA…</div>
  {:else if stageMode === 'shelf'}
    <Semi3DShelf
      {books}
      {activeBookId}
      {mouseX}
      {mouseY}
      syncConnected={vaultSyncStatus.sync_connected || liveWsOnline}
      onSelectBook={handleSelectBook}
      onCreateBook={handleCreateBook}
      onOpenAlmanac={() => void openAlmanac()}
      onOpenSync={() => (syncModalOpen = true)}
      onBack={() => void switchStageMode('closed')}
    />
  {:else if activeBook && stageMode === 'closed'}
    <Semi3DCover
      book={activeBook}
      entryCount={bundles.length}
      coverArtId={activeCoverArtId}
      {mouseX}
      {mouseY}
      syncConnected={vaultSyncStatus.sync_connected || liveWsOnline}
      vaultLocked={isVaultLocked}
      onOpen={() => void switchStageMode('open')}
      onOpenShelf={() => void switchStageMode('shelf')}
      onOpenAlmanac={() => void openAlmanac()}
      onOpenSync={() => (syncModalOpen = true)}
      onChangeCoverArt={handleChangeCoverArt}
    />
  {:else if activeBook && stageMode === 'open'}
    <Semi3DOpenBook
      book={activeBook}
      {bundles}
      {currentIndex}
      coverArtId={activeCoverArtId}
      {saving}
      syncConnected={vaultSyncStatus.sync_connected || liveWsOnline}
      {mouseX}
      {mouseY}
      onSelectIndex={(idx) => (currentIndex = idx)}
      onNewSpread={handleNewSpread}
      onUpdateEntry={handleUpdateEntry}
      onChangeTheme={handleChangeTheme}
      onAddAttachment={handleAddAttachment}
      onDeleteAttachment={handleDeleteAttachment}
      onToggleBookmark={handleToggleBookmark}
      onBurnEntry={handleBurnEntry}
      onSearch={handleSearch}
      onOpenAlmanac={() => void openAlmanac()}
      onOpenSync={() => (syncModalOpen = true)}
      onCloseBook={() => void switchStageMode('closed')}
      onOpenShelf={() => void switchStageMode('shelf')}
    />
  {/if}

  <KoyomiAlmanacModal
    open={almanacOpen}
    {books}
    items={almanacItems}
    onClose={() => (almanacOpen = false)}
    onJumpToEntry={(bookId, entryId) => void handleJumpFromAlmanac(bookId, entryId)}
    onSealTimeCapsule={handleSealCapsuleFromAlmanac}
  />

  <VaultSyncModal
    open={syncModalOpen}
    status={vaultSyncStatus}
    busy={syncBusy}
    onClose={() => (syncModalOpen = false)}
    onSetupVault={handleSetupVault}
    onUnlockVault={handleUnlockVault}
    onLockVault={handleLockVault}
    onConnectSync={handleConnectSync}
    onSyncNow={handleSyncNow}
    onDisconnectSync={handleDisconnectSync}
  />

  {#if errorBanner}
    <div class="error-toast" role="alert">
      <span>{errorBanner}</span>
      <button type="button" onclick={() => (errorBanner = null)}>×</button>
    </div>
  {/if}
</main>

<style>
  .sutra-hd2d-shell {
    position: relative;
    width: 100vw;
    height: 100vh;
    overflow: hidden;
    background: transparent;
  }

  .boot-card {
    position: fixed;
    top: 50%;
    left: 50%;
    transform: translate(-50%, -50%);
    padding: 12px 20px;
    background: #f5ebd8;
    border: 2px solid #17120e;
    font-family: var(--font-brush);
    font-size: 1rem;
    color: #1d1510;
    box-shadow: 4px 4px 0 rgba(16, 10, 6, 0.36);
  }

  .error-toast {
    position: fixed;
    left: 50%;
    bottom: 16px;
    transform: translateX(-50%);
    z-index: 90;
    background: #a83226;
    color: #fff;
    border: 2px solid #17120e;
    padding: 6px 12px;
    display: flex;
    align-items: center;
    gap: 10px;
    font-size: 0.78rem;
    box-shadow: 4px 4px 0 rgba(14, 8, 5, 0.45);
  }

  .error-toast button {
    background: none;
    border: none;
    color: #fff;
    cursor: pointer;
    font-size: 1rem;
  }
</style>
